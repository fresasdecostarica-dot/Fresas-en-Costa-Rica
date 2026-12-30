#!/usr/bin/env python3
"""Cazador de clientes B2B en Alajuela · Fresas de Costa Rica

Fuente: OpenStreetMap (Overpass API), datos abiertos ODbL.
Busca hoteles, restaurantes, sodas, cafeterías, heladerías, bares, pulperías,
supermercados y revendedores en la provincia de Alajuela, los depura, los
puntúa y arma la cola de contacto por WhatsApp.

No inventa empresas ni contactos: todo sale de OSM con su identificador.
Si un negocio no tiene teléfono en OSM, se guarda igual pero marcado
`sin_contacto` para que una persona lo busque a mano.

Uso:
    python3 cazador.py --osm                 # descarga e ingiere toda la provincia
    python3 cazador.py --desde-json f.json   # ingiere un JSON ya descargado
    python3 cazador.py --resumen             # cuántos hay, por cantón y segmento
    python3 cazador.py --whatsapp 10         # mensajes listos para los 10 mejores
"""

import argparse
import csv
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime, timezone

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATOS = os.path.join(RAIZ, "cerebro_autonomo", "datos")
CACHE = os.path.join(DATOS, "cache")
SALIDA = os.path.join(RAIZ, "cerebro_autonomo", "salida")

PROSPECCION = os.path.join(DATOS, "prospeccion.csv")
COLA = os.path.join(DATOS, "cola_envio.csv")
ALAJUELA = os.path.join(DATOS, "prospeccion_alajuela.csv")
ESTADO = os.path.join(DATOS, "cazador_estado.json")

OVERTURE_RELEASE = "2026-12-16.0"   # última publicada; se puede sobrescribir
OVERTURE_BASE = ("s3://overturemaps-us-west-2/release/{rel}/"
                 "theme=places/type=place/*.parquet")

MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

# tag de OSM -> (segmento legible, prioridad 1-5)
SEGMENTOS = {
    ("amenity", "ice_cream"): ("Heladería", 5),
    ("shop", "frozen_food"): ("Congelados", 5),
    ("amenity", "cafe"): ("Cafetería", 4),
    ("amenity", "juice_bar"): ("Batidos", 5),
    ("amenity", "restaurant"): ("Restaurante", 4),
    ("amenity", "fast_food"): ("Comida rápida", 3),
    ("amenity", "food_court"): ("Food court", 3),
    ("amenity", "bar"): ("Bar", 3),
    ("amenity", "pub"): ("Bar", 3),
    ("amenity", "biergarten"): ("Bar", 3),
    ("tourism", "hotel"): ("Hotel", 5),
    ("tourism", "resort"): ("Hotel", 5),
    ("tourism", "guest_house"): ("Hospedaje", 3),
    ("tourism", "hostel"): ("Hospedaje", 3),
    ("tourism", "apartment"): ("Hospedaje", 2),
    ("shop", "supermarket"): ("Supermercado", 4),
    ("shop", "convenience"): ("Pulpería", 3),
    ("shop", "greengrocer"): ("Verdulería", 4),
    ("shop", "bakery"): ("Panadería", 4),
    ("shop", "butcher"): ("Carnicería", 2),
    ("shop", "deli"): ("Deli", 3),
    ("shop", "beverages"): ("Bebidas", 4),
    ("shop", "farm"): ("Finca", 3),
}

AMENITIES = "restaurant|cafe|fast_food|bar|pub|food_court|ice_cream|biergarten"
TOURISM = "hotel|guest_house|hostel|resort|apartment"
SHOPS = "supermarket|convenience|greengrocer|bakery|butcher|deli|beverages|frozen_food|farm"

# Precios canónicos (Vercel = biblia). Base, sin IVA.
PACK5 = 14500
PACK5_FREC = 13500
COMBO12 = 33800
COMBO12_FREC = 27900

# Flete por zona. Lo que no esté aquí se confirma al coordinar: no se inventa.
FLETES = {
    "poas": 0, "poás": 0,
    "grecia": 2500, "naranjo": 2500, "san ramon": 2500, "san ramón": 2500,
    "alajuela": 2500,
    "heredia": 4500, "san jose": 4500, "san josé": 4500, "cartago": 4500,
    "bagaces": 8500, "liberia": 9500,
}

CAMPOS = ["id", "empresa", "segmento", "zona", "contacto", "calificacion",
          "contactado", "fecha_contacto", "canal", "resultado",
          "telefono", "email", "web", "osm", "prioridad", "estado_ficha"]


def log(msg):
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {msg}", file=sys.stderr)


def sin_tildes(txt):
    txt = unicodedata.normalize("NFKD", txt or "")
    return "".join(c for c in txt if not unicodedata.combining(c))


def norm(txt):
    """Clave de comparación: sin tildes, sin signos, minúsculas."""
    return re.sub(r"[^a-z0-9]", "", sin_tildes(txt).lower())


def telefono_limpio(tags):
    raw = (tags.get("phone") or tags.get("contact:phone")
           or tags.get("mobile") or tags.get("contact:mobile") or "")
    if not raw:
        return ""
    digitos = re.sub(r"\D", "", raw)
    if len(digitos) == 8:                      # 8888-7777 -> +506 8888 7777
        return f"+506 {digitos[:4]} {digitos[4:]}"
    if len(digitos) == 11 and digitos.startswith("506"):
        digitos = digitos[3:]
        return f"+506 {digitos[:4]} {digitos[4:]}"
    return raw.strip()


def wa_link(telefono):
    """Enlace de WhatsApp listo para abrir el chat."""
    d = re.sub(r"\D", "", telefono or "")
    if len(d) == 8:
        d = "506" + d
    return f"https://wa.me/{d}" if len(d) >= 11 else ""


def leer_csv(ruta):
    if not os.path.exists(ruta):
        return []
    with open(ruta, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def consulta_provincia():
    return f"""[out:json][timeout:300];
area["ISO3166-2"="CR-A"]->.a;
(
  nwr["amenity"~"^({AMENITIES})$"](area.a);
  nwr["tourism"~"^({TOURISM})$"](area.a);
  nwr["shop"~"^({SHOPS})$"](area.a);
);
out tags center;"""


def descargar(consulta, intentos=3):
    """Pide el JSON a Overpass, probando espejos. Devuelve el dict o None."""
    cuerpo = urllib.parse.urlencode({"data": consulta}).encode()
    for ronda in range(intentos):
        for espejo in MIRRORS:
            try:
                req = urllib.request.Request(
                    espejo, data=cuerpo,
                    headers={"User-Agent": "FresasCR-cazador/1.0 (contacto: fresasdecostarica@gmail.com)"})
                with urllib.request.urlopen(req, timeout=180) as r:
                    datos = json.loads(r.read().decode("utf-8"))
                log(f"Overpass respondió desde {espejo.split('/')[2]}: "
                    f"{len(datos.get('elements', []))} elementos")
                return datos
            except Exception as e:                      # noqa: BLE001
                log(f"falló {espejo.split('/')[2]}: {type(e).__name__}: {e}")
        espera = 10 * (ronda + 1)
        log(f"reintento en {espera}s")
        time.sleep(espera)
    return None


def segmento_de(tags):
    for (clave, valor), (nombre, prio) in SEGMENTOS.items():
        if tags.get(clave) == valor:
            return nombre, prio
    return "", 0


def normalizar(datos):
    """Convierte elementos de OSM en fichas. Descarta lo que no sirve."""
    fichas, descartes = [], {"sin_nombre": 0, "cerrado": 0, "sin_segmento": 0}
    for el in datos.get("elements", []):
        tags = el.get("tags") or {}
        nombre = (tags.get("name") or "").strip()
        if not nombre:
            descartes["sin_nombre"] += 1
            continue
        if tags.get("disused") or tags.get("abandoned") or tags.get("was:amenity"):
            descartes["cerrado"] += 1
            continue
        segmento, prio = segmento_de(tags)
        if not segmento:
            descartes["sin_segmento"] += 1
            continue
        centro = el.get("center") or {}
        lat = el.get("lat") or centro.get("lat") or ""
        lon = el.get("lon") or centro.get("lon") or ""
        zona = (tags.get("addr:city") or tags.get("addr:district")
                or tags.get("addr:town") or tags.get("addr:village") or "")
        tel = telefono_limpio(tags)
        mail = (tags.get("email") or tags.get("contact:email") or "").strip()
        web = (tags.get("website") or tags.get("contact:website") or "").strip()
        # Pulpería sin marca propia suele ser nombre genérico: baja prioridad
        if segmento == "Pulpería" and norm(nombre) in {"pulperia", "super", "minisuper", "abastecedor"}:
            prio = max(1, prio - 2)
        fichas.append({
            "empresa": nombre,
            "segmento": segmento,
            "zona": zona,
            "contacto": tel or mail,
            "telefono": tel,
            "email": mail,
            "web": web,
            "osm": f"{el.get('type','node')}/{el.get('id','')}",
            "lat": lat, "lon": lon,
            "prioridad": prio,
            "calificacion": "alta" if prio >= 5 else ("media" if prio >= 3 else "baja"),
            "estado_ficha": ("telefono_dudoso" if (tel and tel.startswith("+") and not tel.startswith("+506"))
                             else ("con_telefono" if tel else ("con_email" if mail else "sin_contacto"))),
        })
    return fichas, descartes


def claves_existentes():
    """Huellas de lo ya registrado, para no duplicar ni volver a escribir."""
    tels, correos, nombres = set(), set(), set()
    for ruta in (PROSPECCION, COLA, ALAJUELA):
        for f in leer_csv(ruta):
            for campo, destino in (("telefono", tels), ("contacto", tels)):
                d = re.sub(r"\D", "", (f.get(campo) or ""))
                if len(d) >= 8:
                    destino.add(d[-8:])
            for campo in ("email", "contacto"):
                v = (f.get(campo) or "").strip().lower()
                if "@" in v:
                    correos.add(v)
            nombre = f.get("empresa") or f.get("prospecto") or ""
            if nombre:
                nombres.add(norm(nombre) + "|" + norm(f.get("zona") or ""))
    return tels, correos, nombres


def siguiente_id(fichas_previas):
    mayor = 0
    for f in fichas_previas:
        m = re.match(r"CR-(\d+)", f.get("id") or "")
        if m:
            mayor = max(mayor, int(m.group(1)))
    if mayor == 0:
        for f in leer_csv(PROSPECCION):
            m = re.match(r"CR-(\d+)", f.get("id") or "")
            if m:
                mayor = max(mayor, int(m.group(1)))
    return mayor


def ingerir(fichas, descartes):
    previas = leer_csv(ALAJUELA)
    tels, correos, nombres = claves_existentes()
    nid = siguiente_id(previas)
    nuevas, repetidas = [], 0
    for f in fichas:
        td = re.sub(r"\D", "", f["telefono"])
        if td and td[-8:] in tels:
            repetidas += 1
            continue
        if f["email"] and f["email"].lower() in correos:
            repetidas += 1
            continue
        clave = norm(f["empresa"]) + "|" + norm(f["zona"])
        if clave in nombres:
            repetidas += 1
            continue
        nid += 1
        f["id"] = f"CR-{nid:04d}"
        f["contactado"] = "no"
        f["fecha_contacto"] = ""
        f["canal"] = ""
        f["resultado"] = ""
        nuevas.append(f)
        nombres.add(clave)
        if td:
            tels.add(td[-8:])
        if f["email"]:
            correos.add(f["email"].lower())

    os.makedirs(DATOS, exist_ok=True)
    todas = previas + nuevas
    with open(ALAJUELA, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=CAMPOS, extrasaction="ignore")
        w.writeheader()
        for f in todas:
            w.writerow(f)

    con_tel = sum(1 for f in todas if (f.get("telefono") or "").strip())
    estado = {
        "actualizado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "fuente": "OpenStreetMap / Overpass (ODbL)",
        "total_fichas": len(todas),
        "nuevas_esta_corrida": len(nuevas),
        "repetidas_descartadas": repetidas,
        "con_telefono": con_tel,
        "sin_contacto": sum(1 for f in todas if f.get("estado_ficha") == "sin_contacto"),
        "descartes": descartes,
        "meta": 1000,
    }
    os.makedirs(DATOS, exist_ok=True)
    with open(ESTADO, "w", encoding="utf-8") as fh:
        json.dump(estado, fh, ensure_ascii=False, indent=2)

    log(f"ingeridas {len(nuevas)} fichas nuevas · {repetidas} repetidas descartadas · "
        f"total {len(todas)} · con teléfono {con_tel}")
    return estado


CUERPO_SQL = """
        SELECT names.primary            AS nombre,
               COALESCE(taxonomy.primary, basic_category) AS categoria,
               phones[1]                AS tel,
               emails[1]                AS mail,
               websites[1]              AS web,
               bbox.xmin                AS lon,
               bbox.ymin                AS lat,
               addresses[1].locality    AS localidad,
               addresses[1].region      AS region
        FROM read_parquet('{ruta}')
        WHERE bbox.xmin BETWEEN -85.95 AND -84.05
          AND bbox.ymin BETWEEN   9.85 AND  11.25
          AND names.primary IS NOT NULL
          AND (operating_status IS NULL OR operating_status <> 'permanently_closed')
"""

DIAG = os.path.join(DATOS, "overture_ultimo.json")


def diag(**datos):
    """Deja constancia del intento en un archivo, para leerlo sin depender de los logs.

    Se acumula: cada llamada suma datos al archivo en vez de borrarlo.
    """
    acumulado = {}
    if os.path.exists(DIAG):
        try:
            with open(DIAG, encoding="utf-8") as fh:
                acumulado = json.load(fh)
        except (json.JSONDecodeError, OSError):
            acumulado = {}
    acumulado.update(datos)
    acumulado["cuando"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    os.makedirs(DATOS, exist_ok=True)
    with open(DIAG, "w", encoding="utf-8") as fh:
        json.dump(acumulado, fh, ensure_ascii=False, indent=2)


SEGMENTOS_OVERTURE = {
    "ice_cream": ("Heladería", 5),
    "frozen": ("Congelados", 5),
    "juice": ("Batidos", 5),
    "hotel": ("Hotel", 5),
    "resort": ("Hotel", 5),
    "motel": ("Hospedaje", 3),
    "bed_and_breakfast": ("Hospedaje", 3),
    "hostel": ("Hospedaje", 3),
    "guest_house": ("Hospedaje", 3),
    "cafe": ("Cafetería", 4),
    "coffee": ("Cafetería", 4),
    "strawberry": ("Heladería", 5),
    "bakery": ("Panadería", 4),
    "restaurant": ("Restaurante", 4),
    "fast_food": ("Comida rápida", 3),
    "food_court": ("Food court", 3),
    "bar": ("Bar", 3),
    "pub": ("Bar", 3),
    "brewery": ("Bar", 3),
    "supermarket": ("Supermercado", 4),
    "grocery": ("Pulpería", 3),
    "convenience": ("Pulpería", 3),
    "greengrocer": ("Verdulería", 4),
    "butcher": ("Carnicería", 2),
    "deli": ("Deli", 3),
    "beverage": ("Bebidas", 4),
    "farm": ("Finca", 3),
}


def segmento_overture(categoria):
    cat = (categoria or "").lower()
    for clave, valor in SEGMENTOS_OVERTURE.items():
        if clave in cat:
            return valor
    return "", 0


LIMITE = os.path.join(CACHE, "alajuela_limite.json")


def coser(segmentos, tolerancia=5):
    """Une los tramos del límite en anillos cerrados comparando sus extremos."""
    def clave(pt):
        return (round(pt[0], tolerancia), round(pt[1], tolerancia))

    pendientes = [seg[:] for seg in segmentos if len(seg) >= 2]
    anillos = []
    while pendientes:
        actual = pendientes.pop(0)
        avance = True
        while avance and pendientes:
            avance = False
            for i, seg in enumerate(pendientes):
                if clave(seg[0]) == clave(actual[-1]):
                    actual += seg[1:]
                elif clave(seg[-1]) == clave(actual[-1]):
                    actual += seg[::-1][1:]
                elif clave(seg[-1]) == clave(actual[0]):
                    actual = seg[:-1] + actual
                elif clave(seg[0]) == clave(actual[0]):
                    actual = seg[::-1][:-1] + actual
                else:
                    continue
                pendientes.pop(i)
                avance = True
                break
        if len(actual) >= 4:
            anillos.append(actual)
    return anillos


def descargar_limite():
    """Anillos del límite provincial de Alajuela, según OSM. Se cachea."""
    if os.path.exists(LIMITE):
        with open(LIMITE, encoding="utf-8") as fh:
            return json.load(fh)
    datos = descargar('[out:json][timeout:120];rel["ISO3166-2"="CR-A"];out geom;', intentos=2)
    if not datos:
        return None
    segmentos = []
    for el in datos.get("elements", []):
        for m in el.get("members", []):
            geo = m.get("geometry") or []
            if len(geo) >= 2:
                segmentos.append([[p["lon"], p["lat"]] for p in geo])
    anillos = coser(segmentos)
    if not anillos:
        return None
    os.makedirs(CACHE, exist_ok=True)
    with open(LIMITE, "w", encoding="utf-8") as fh:
        json.dump(anillos, fh)
    prueba = dentro_de_anillo(-84.2142, 10.0162, anillos[0]) or any(
        dentro_de_anillo(-84.2142, 10.0162, a) for a in anillos)
    diag(limite_anillos=len(anillos),
         limite_puntos=sum(len(a) for a in anillos),
         limite_segmentos=len(segmentos),
         alajuela_centro_dentro=prueba)
    log(f"límite de Alajuela: {len(anillos)} anillos cosidos de {len(segmentos)} "
        f"segmentos, {sum(len(a) for a in anillos)} puntos · centro dentro: {prueba}")
    return anillos


def dentro_de_anillo(x, y, anillo):
    """Ray casting: ¿el punto (lon, lat) cae dentro del anillo?"""
    adentro = False
    j = len(anillo) - 1
    for i in range(len(anillo)):
        xi, yi = anillo[i]
        xj, yj = anillo[j]
        if (yi > y) != (yj > y):
            if x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                adentro = not adentro
        j = i
    return adentro


def en_alajuela(lat, lon, anillos):
    if not anillos or lat in ("", None) or lon in ("", None):
        return True                                  # sin límite, no se filtra
    try:
        x, y = float(lon), float(lat)
    except (TypeError, ValueError):
        return True
    return any(dentro_de_anillo(x, y, a) for a in anillos)


def ingerir_overture(release=None, solo_con_contacto=True):
    """Trae lugares de Overture Maps: abierto, sin cuenta y sin factura.

    Overture publica su base en S3 público. DuckDB la lee en remoto y solo baja
    los bloques del área pedida. Se prueban dos vías (s3 y https) y el resultado
    queda anotado en datos/overture_ultimo.json.
    """
    try:
        import duckdb
    except ImportError:
        log("falta duckdb: pip install duckdb")
        diag(ok=False, errores=["duckdb no instalado"])
        return 1

    rel = release or OVERTURE_RELEASE
    sql_base = ("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; "
                "SET allow_asterisks_in_http_paths=true;\n") + CUERPO_SQL
    if solo_con_contacto:
        sql_base += "\n          AND (phones IS NOT NULL OR emails IS NOT NULL)\n"

    rutas = [
        ("s3", OVERTURE_BASE.format(rel=rel)),
        ("https", "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"
                  f"release/{rel}/theme=places/type=place/*.parquet"),
    ]
    filas, errores = None, []
    for etiqueta, ruta in rutas:
        try:
            con = duckdb.connect()
            filas = con.execute(sql_base.format(ruta=ruta)).fetchall()
            con.close()
            diag(ok=True, via=etiqueta, filas=len(filas), release=rel)
            log(f"Overture respondió por {etiqueta}: {len(filas)} lugares")
            break
        except Exception as e:                          # noqa: BLE001
            errores.append(f"{etiqueta}: {type(e).__name__}: {str(e)[:300]}")
            log(f"intento {etiqueta} falló: {type(e).__name__}: {str(e)[:160]}")

    if filas is None:
        diag(ok=False, errores=errores, release=rel)
        log("Overture no respondió por ninguna vía")
        return 1

    anillos = descargar_limite()
    if anillos is None:
        log("sin límite provincial: se filtra solo por el campo región")
    fichas, sin_segmento, fuera = [], 0, 0
    for nombre, cat, tel, mail, web, lon, lat, loc, region in filas:
        if anillos is not None:
            if not en_alajuela(lat, lon, anillos):
                fuera += 1
                continue                                # fuera de la provincia de verdad
        elif region and "alajuela" not in norm(region) and "alajuela" not in norm(loc or ""):
            fuera += 1
            continue
        segmento, prio = segmento_overture(cat)
        if not segmento:
            sin_segmento += 1
            continue
        tel = (tel or "").strip()
        mail = (mail or "").strip()
        fichas.append({
            "empresa": nombre.strip(),
            "segmento": segmento,
            "zona": (loc or region or "").strip(),
            "contacto": tel or mail,
            "telefono": tel,
            "email": mail,
            "web": (web or "").strip(),
            "osm": "overture",
            "lat": lat, "lon": lon,
            "prioridad": prio,
            "calificacion": "alta" if prio >= 5 else ("media" if prio >= 3 else "baja"),
            "estado_ficha": ("telefono_dudoso" if (tel and tel.startswith("+") and not tel.startswith("+506"))
                             else ("con_telefono" if tel else ("con_email" if mail else "sin_contacto"))),
        })
    log(f"útiles {len(fichas)} · fuera de Alajuela {fuera} · descartadas por categoría {sin_segmento}")
    ingerir(fichas, {"fuente": "overture", "sin_segmento": sin_segmento})
    return 0


def resumen():
    fichas = leer_csv(ALAJUELA)
    if not fichas:
        print("Sin fichas todavía. Corré: python3 cazador.py --osm")
        return
    from collections import Counter
    print(f"Total de fichas: {len(fichas)}")
    con_tel = sum(1 for f in fichas if (f.get("telefono") or "").strip())
    print(f"Con teléfono    : {con_tel}")
    print(f"Sin contacto    : {sum(1 for f in fichas if f.get('estado_ficha')=='sin_contacto')}")
    con_mail = sum(1 for f in fichas if (f.get("email") or "").strip())
    contactables = con_tel + sum(1 for f in fichas
                                 if not (f.get("telefono") or "").strip()
                                 and (f.get("email") or "").strip())
    meta = 1000
    print("")
    print(f"Contactables    : {contactables} (teléfono {con_tel} · correo {con_mail})")
    print(f"Meta contactables: {meta} · faltan {max(0, meta - contactables)}")
    print(f"Fichas totales  : {len(fichas)} (identificadas, con o sin contacto)")
    print("\nPor segmento:")
    for seg, n in Counter(f["segmento"] for f in fichas).most_common():
        print(f"  {seg:16} {n}")
    print("\nPor zona (top 15):")
    for zona, n in Counter((f.get("zona") or "sin zona") for f in fichas).most_common(15):
        print(f"  {zona:22} {n}")


def mensaje_whatsapp(ficha):
    zona = (ficha.get("zona") or "").strip()
    flete = FLETES.get(norm(zona).replace(" ", ""), None) if zona else None
    if not zona:
        entrega = "para calcularte el flete necesito saber tu cantón"
    elif flete is None:
        entrega = f"el flete a {zona} lo confirmo al coordinar"
    elif flete == 0:
        entrega = "en tu zona la entrega va sin costo"
    else:
        entrega = f"el flete a {zona} es ₡{flete:,}".replace(",", ".")

    diez_kg = f"{PACK5 * 2:,}".replace(",", ".")
    frecuente = f"{PACK5_FREC * 2:,}".replace(",", ".")
    return (
        f"Hola, ¿hablo con {ficha['empresa']}?\n\n"
        "Le escribo de Fresas de Costa Rica, productor de fresa en Poás. "
        "Vendemos fresa congelada por volumen: desde 10 kg (dos packs de 5 kg) "
        f"a ₡{diez_kg}, o ₡{frecuente} si la compra es recurrente.\n\n"
        f"Sobre la entrega: {entrega}. Pago 50% de anticipo por SINPE Móvil y "
        "50% contra entrega, con factura electrónica.\n\n"
        "¿Le interesa que le mande el detalle por volumen?\n\n"
        "Fresas de Costa Rica · WhatsApp +506 6065 1612"
    )


def generar_whatsapp(cantidad, solo_con_telefono=True):
    fichas = leer_csv(ALAJUELA)
    if not fichas:
        print("Sin fichas. Corré primero: python3 cazador.py --osm")
        return []
    candidatas = [f for f in fichas if f.get("contactado") == "no"]
    if solo_con_telefono:
        candidatas = [f for f in candidatas
                      if (f.get("telefono") or "").strip()
                      and f.get("estado_ficha") != "telefono_dudoso"]
    candidatas.sort(key=lambda f: (-int(f.get("prioridad") or 0), f.get("zona") or ""))
    elegidas = candidatas[:cantidad]
    os.makedirs(SALIDA, exist_ok=True)
    ruta = os.path.join(SALIDA, "whatsapp_alajuela.md")
    with open(ruta, "w", encoding="utf-8") as fh:
        fh.write(f"# Mensajes de WhatsApp · Alajuela · {datetime.now().strftime('%d-%m-%Y')}\n\n")
        for f in elegidas:
            fh.write(f"## {f['empresa']} · {f['segmento']} · {f.get('zona') or 'sin zona'}\n")
            enlace = wa_link(f["telefono"])
            extra = f" · [abrir chat]({enlace})" if enlace else ""
            fh.write(f"**{f['telefono']}** · prioridad {f['prioridad']}{extra}\n\n")
            fh.write("```\n" + mensaje_whatsapp(f) + "\n```\n\n")
    log(f"{len(elegidas)} mensajes escritos en {os.path.relpath(ruta, RAIZ)}")
    return elegidas


def main():
    p = argparse.ArgumentParser(description="Cazador de clientes B2B en Alajuela")
    p.add_argument("--osm", action="store_true", help="descargar de Overpass e ingerir")
    p.add_argument("--desde-json", metavar="RUTA", help="ingerir un JSON ya descargado")
    p.add_argument("--overture", action="store_true",
                   help="traer lugares de Overture Maps (abierto, sin cuenta)")
    p.add_argument("--release", metavar="AAAA-MM-DD.N", help="versión de Overture a usar")
    p.add_argument("--reconstruir", action="store_true",
                   help="borrar la lista de Alajuela y rehacerla desde cero")
    p.add_argument("--resumen", action="store_true", help="estadísticas de lo acumulado")
    p.add_argument("--whatsapp", type=int, metavar="N", help="generar N mensajes de WhatsApp")
    a = p.parse_args()

    if a.reconstruir and os.path.exists(ALAJUELA):
        os.remove(ALAJUELA)
        log("lista de Alajuela borrada: se reconstruye desde cero")
    if a.osm:
        datos = descargar(consulta_provincia())
        if not datos:
            log("No se pudo descargar. Se conserva lo que ya estaba.")
            return 1
        os.makedirs(CACHE, exist_ok=True)
        with open(os.path.join(CACHE, "osm_alajuela.json"), "w", encoding="utf-8") as fh:
            json.dump(datos, fh)
        fichas, descartes = normalizar(datos)
        ingerir(fichas, descartes)
    if a.desde_json:
        with open(a.desde_json, encoding="utf-8") as fh:
            datos = json.load(fh)
        fichas, descartes = normalizar(datos)
        ingerir(fichas, descartes)
    if a.overture:
        ingerir_overture(a.release)
    if a.resumen or not any([a.osm, a.desde_json, a.whatsapp, a.overture]):
        resumen()
    if a.whatsapp:
        generar_whatsapp(a.whatsapp)
    return 0


if __name__ == "__main__":
    sys.exit(main())
