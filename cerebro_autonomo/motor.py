#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CEREBRO AUTÓNOMO — Fresas de Costa Rica
=======================================
No pide permiso: ejecuta, mide y deja registro. Sin dependencias externas.

Comandos:
  auditar              revisa los 8 huecos contra el sitio real y escribe informe
  plan                 devuelve las 3 acciones de hoy (y solo 3)
  estado               contadores del embudo
  emails --generar     escribe los .eml pendientes en salida/
  emails --enviar N    envía N correos por SMTP (requiere .env) y marca estado
  marcar ID --estado X cambia el estado de un prospecto
  informe              escribe INFORME_DIA.md con todo junto

Uso típico por cron:  python3 motor.py informe && python3 motor.py emails --enviar 5
"""

import argparse
import csv
import glob
import json
import os
import re
import smtplib
import ssl
import sys
import datetime
from email.message import EmailMessage

BASE = os.path.dirname(os.path.abspath(__file__))
SITIO = os.path.dirname(BASE)
D = lambda *p: os.path.join(BASE, *p)

COLA = D("datos", "cola_envio.csv")
PROS = D("datos", "prospeccion.csv")
SEG = D("datos", "seguimiento.csv")
HUECOS = D("datos", "huecos.json")
REGISTRO = D("registro.log")
SALIDA = D("salida")
INFORMES = D("informes")

HOY = datetime.date.today().isoformat()
AHORA = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


# --------------------------------------------------------------------------- io
def log(msg):
    linea = f"[{AHORA}] {msg}"
    print(linea, file=sys.stderr)
    os.makedirs(os.path.dirname(REGISTRO), exist_ok=True)
    with open(REGISTRO, "a", encoding="utf-8") as f:
        f.write(linea + "\n")


def leer_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def escribir_csv(path, filas, campos):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=campos)
        w.writeheader()
        w.writerows(filas)
    os.replace(tmp, path)


def leer_json(path, defecto):
    if not os.path.exists(path):
        return defecto
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def escribir_json(path, datos):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)


# ------------------------------------------------------------------- auditoría
def _htmls():
    return sorted(glob.glob(os.path.join(SITIO, "**", "*.html"), recursive=True))


def auditar():
    """Mide los 8 huecos contra el sitio tal como está en disco."""
    htmls = _htmls()
    portada = os.path.join(SITIO, "index.html")
    txt_portada = open(portada, encoding="utf-8").read() if os.path.exists(portada) else ""
    todo = ""
    for h in htmls:
        todo += open(h, encoding="utf-8", errors="ignore").read()

    imgs = re.findall(r"<img [^>]*>", todo)
    imgs_logo = [i for i in imgs if "logo" in i]
    metas = sum(1 for h in htmls if 'name="description"' in open(h, encoding="utf-8", errors="ignore").read())
    canon = sum(1 for h in htmls if 'rel="canonical"' in open(h, encoding="utf-8", errors="ignore").read())
    jsonld = todo.count('application/ld+json')

    cola = leer_csv(COLA)
    pros = leer_csv(PROS)
    seg = leer_csv(SEG)

    m = {
        "correos_enviados": {
            "valor": f"{sum(1 for c in cola if c.get('estado') == 'enviado')}/{len(cola)}",
            "ok": any(c.get("estado") == "enviado" for c in cola),
            "meta": "enviar los borradores de la cola B2B",
        },
        "prospectos_contactados": {
            "valor": f"{sum(1 for p in pros if p.get('contactado') == 'si')}/{len(pros)}",
            "ok": any(p.get("contactado") == "si" for p in pros),
            "meta": "contactar al menos el primer bloque de prospección",
        },
        "seguimiento_con_filas": {
            "valor": str(len(seg)),
            "ok": len(seg) > 0,
            "meta": "registrar cada consulta que entra",
        },
        "fotos_de_producto": {
            "valor": f"{len(imgs) - len(imgs_logo)} de {len(imgs)} imágenes",
            "ok": (len(imgs) - len(imgs_logo)) > 0,
            "meta": "mostrar producto real, no solo el logo",
        },
        "precio_en_portada": {
            "valor": "sí" if "₡" in txt_portada else "no",
            "ok": "₡" in txt_portada,
            "meta": "publicar el precio aprobado de congelada",
        },
        "prueba_social": {
            "valor": str(len(re.findall(r"testimonio|reseña|opinión de cliente", todo, re.I))),
            "ok": bool(re.search(r"testimonio|reseña|opinión de cliente", todo, re.I)),
            "meta": "tres frases de clientes reales",
        },
        "schema_de_producto": {
            "valor": "Product" if '"Product"' in todo else "no",
            "ok": '"Product"' in todo,
            "meta": "marcar producto y oferta para resultados enriquecidos",
        },
        "medicion": {
            "valor": "sí" if re.search(r"googletagmanager|gtag\(|plausible|umami", todo) else "no",
            "ok": bool(re.search(r"googletagmanager|gtag\(|plausible|umami", todo)),
            "meta": "saber si el problema es tráfico o conversión",
        },
    }
    estado_previo = leer_json(HUECOS, {})
    for k, v in m.items():
        v["meta_descripcion"] = sum(1 for h in htmls if 'name="description"' in open(h, encoding="utf-8", errors="ignore").read())
        v["primera_medicion"] = estado_previo.get(k, {}).get("primera_medicion", HOY)
        v["ultima_medicion"] = HOY
    escribir_json(HUECOS, m)

    abiertos = [k for k, v in m.items() if not v["ok"]]
    os.makedirs(INFORMES, exist_ok=True)
    ruta = os.path.join(INFORMES, f"AUDITORIA_{HOY}.md")
    with open(ruta, "w", encoding="utf-8") as f:
        f.write(f"# Auditoría automática · {HOY}\n\n")
        f.write(f"Páginas HTML revisadas: {len(htmls)} · meta description: {metas} · canonical: {canon} · bloques JSON-LD: {jsonld}\n\n")
        f.write("| Hueco | Medición | Estado | Meta |\n|---|---|---|---|\n")
        for k, v in m.items():
            f.write(f"| {k} | {v['valor']} | {'CERRADO' if v['ok'] else 'ABIERTO'} | {v['meta']} |\n")
        f.write(f"\n**Huecos abiertos: {len(abiertos)} de {len(m)}**\n")
    log(f"auditoría: {len(abiertos)}/{len(m)} huecos abiertos → {os.path.relpath(ruta, BASE)}")
    return m


# ------------------------------------------------------------------------ plan
def plan():
    """Tres acciones, no más. Orden: dinero primero, luego el resto."""
    m = auditar()
    cola = leer_csv(COLA)
    pros = leer_csv(PROS)
    pend = [c for c in cola if c.get("estado") == "pendiente"]
    acciones = []

    if pend:
        lote = min(5, len(pend))
        sustantivo = "correo" if lote == 1 else "correos"
        acciones.append((
            f"Enviar {lote} {sustantivo} de la cola B2B ({len(pend)} pendiente{'s' if len(pend) != 1 else ''})",
            f"python3 {os.path.relpath(__file__, SITIO)} emails --enviar {lote}",
        ))
    sin_tocar = [p for p in pros if p.get("contactado") != "si"]
    if sin_tocar:
        acciones.append((
            f"Contactar {min(5, len(sin_tocar))} prospectos sin tocar ({len(sin_tocar)} en lista)",
            "whatsapp/correo del bloque siguiente en datos/prospeccion.csv",
        ))
    if not m["precio_en_portada"]["ok"]:
        acciones.append(("Publicar el precio aprobado de congelada en la portada", "editar index.html (precio aprobado DEC-002)"))
    if not m["fotos_de_producto"]["ok"]:
        acciones.append(("Poner fotos reales de producto en la portada", "descargar del catálogo en Drive"))
    if not m["medicion"]["ok"]:
        acciones.append(("Instalar medición en el sitio", "una etiqueta, 10 minutos"))
    return acciones[:3]


# ----------------------------------------------------------------------- emails
CUERPO = """Hola, equipo de {empresa}:

Le escribo de Fresas de Costa Rica. Trabajamos fresa congelada, pulpa 100% natural de fresa y mermelada artesanal con trozos, desde Poás.

El motivo de este mensaje es concreto: {asunto}

Lo que ofrecemos, sin adornos:
- Fresa congelada en pack de 5 kg: ₡14.500 (₡13.500 para cliente frecuente).
- Pulpa natural y mermelada en presentaciones de 5 kg y 2 kg; el precio se cotiza según volumen y zona.
- Entrega con tarifa plana por zona; se confirma al coordinar el pedido.
- Pago: 50% de anticipo por SINPE Móvil y 50% contra entrega, con factura electrónica.

Si les sirve, respondame este correo o escribame al WhatsApp +506 6065 1612 y coordinamos una muestra.

Gracias por el tiempo.

Fresas de Costa Rica
fresasdecostarica@gmail.com · WhatsApp +506 6065 1612
https://fresas-costa-rica.vercel.app
"""


def generar_emls():
    os.makedirs(SALIDA, exist_ok=True)
    cola = leer_csv(COLA)
    n = 0
    for c in cola:
        if c.get("estado") != "pendiente":
            continue
        msg = EmailMessage()
        msg["From"] = os.environ.get("FCR_FROM", "fresasdecostarica@gmail.com")
        msg["To"] = c["email"]
        msg["Subject"] = c["asunto"]
        msg.set_content(CUERPO.format(empresa=c["prospecto"], asunto=c["asunto"]))
        ruta = os.path.join(SALIDA, f"{c['id']}.eml")
        with open(ruta, "wb") as f:
            f.write(bytes(msg))
        n += 1
    log(f"generados {n} archivos .eml en salida/")
    return n


def _credenciales():
    # 1) Variables de entorno: nunca tocan el disco
    if os.environ.get("SMTP_USER") and os.environ.get("SMTP_PASS"):
        return {
            "SMTP_USER": os.environ["SMTP_USER"],
            "SMTP_PASS": os.environ["SMTP_PASS"],
            "SMTP_HOST": os.environ.get("SMTP_HOST", "smtp.gmail.com"),
            "SMTP_PORT": os.environ.get("SMTP_PORT", "587"),
        }
    # 2) Archivo .env local (ignorado por git)
    ruta = D(".env")
    if not os.path.exists(ruta):
        return None
    cfg = {}
    for linea in open(ruta, encoding="utf-8"):
        linea = linea.strip()
        if linea and not linea.startswith("#") and "=" in linea:
            k, v = linea.split("=", 1)
            cfg[k.strip()] = v.strip()
    return cfg if cfg.get("SMTP_USER") and cfg.get("SMTP_PASS") else None


AUTORIZACION = D("datos", ".autorizado")


def autorizar(nota=""):
    """Deja constancia de que el propietario aprobó el texto y el envío."""
    os.makedirs(os.path.dirname(AUTORIZACION), exist_ok=True)
    with open(AUTORIZACION, "w", encoding="utf-8") as f:
        f.write(f"autorizado {AHORA}\n{nota}\n")
    log("AUTORIZACIÓN registrada: el cerebro puede enviar.")


def enviar(cantidad):
    if not os.path.exists(AUTORIZACION):
        log("BLOQUEADO: no hay autorización. El propietario debe aprobar el texto una vez "
            "(python3 motor.py autorizar --nota \"ok\"). Sin eso no sale ningún correo.")
        return 0
    cfg = _credenciales()
    if not cfg:
        log("SIN CREDENCIAL: falta cerebro_autonomo/.env con SMTP_USER y SMTP_PASS. Genero .eml en su lugar.")
        return generar_emls()
    cola = leer_csv(COLA)
    campos = list(cola[0].keys())
    enviados = 0
    ctx = ssl.create_default_context()
    with smtplib.SMTP(cfg.get("SMTP_HOST", "smtp.gmail.com"), int(cfg.get("SMTP_PORT", 587))) as s:
        s.starttls(context=ctx)
        s.login(cfg["SMTP_USER"], cfg["SMTP_PASS"])
        for c in cola:
            if enviados >= cantidad:
                break
            if c.get("estado") != "pendiente":
                continue
            msg = EmailMessage()
            msg["From"] = cfg["SMTP_USER"]
            msg["To"] = c["email"]
            msg["Subject"] = c["asunto"]
            msg.set_content(CUERPO.format(empresa=c["prospecto"], asunto=c["asunto"]))
            try:
                s.send_message(msg)
                c["estado"] = "enviado"
                c["intentos"] = str(int(c.get("intentos") or 0) + 1)
                c["fecha_envio"] = AHORA
                enviados += 1
                log(f"ENVIADO → {c['prospecto']} <{c['email']}>")
            except Exception as e:  # noqa: BLE001
                c["intentos"] = str(int(c.get("intentos") or 0) + 1)
                c["ultimo_error"] = str(e)[:200]
                log(f"FALLO → {c['prospecto']}: {e}")
            escribir_csv(COLA, cola, campos)  # guarda tras cada envío: nunca duplica
    log(f"total enviados ahora: {enviados}")
    return enviados


def marcar(pid, estado):
    cola = leer_csv(COLA)
    campos = list(cola[0].keys())
    hit = False
    for c in cola:
        if c["id"] == pid:
            c["estado"] = estado
            hit = True
            log(f"{pid} → {estado}")
    escribir_csv(COLA, cola, campos)
    return hit


# ---------------------------------------------------------------------- estado
CUERPO_SEGUIMIENTO = """Hola, equipo de {empresa}:

Le escribo de nuevo, breve, por si el correo anterior quedó entre los pendientes.

Solo dos datos por si sirven para decidir:
- Pack de 5 kg de fresa congelada: ₡14.500, o ₡13.500 si son cliente frecuente.
- Pago 50% de anticipo por SINPE y 50% contra entrega, con factura electrónica.

Si hoy no es el momento, dígamelo y no le escribo más por este canal. Si sí, respondo
con disponibilidad y fecha de entrega en cuanto me confirme la zona.

Gracias.

Fresas de Costa Rica
fresasdecostarica@gmail.com · WhatsApp +506 6065 1612
"""


def revisar():
    """Lista los correos detenidos por dirección dudosa."""
    cola = leer_csv(COLA)
    pend = [c for c in cola if c.get("estado") == "revisar_direccion"]
    print(f"{len(pend)} direcciones por verificar antes de escribir:")
    for c in pend:
        print(f"  {c['prospecto']:22} {c['email']:34} {c.get('notas','')}")
    return pend


def seguimiento(dias=3):
    """Prepara el segundo correo para quien no respondió tras N días."""
    cola = leer_csv(COLA)
    hoy = datetime.date.today()
    objetivos = []
    for c in cola:
        if c.get("estado") != "enviado":
            continue
        try:
            f = datetime.datetime.strptime(c["fecha_envio"][:10], "%Y-%m-%d").date()
        except Exception:  # noqa: BLE001
            continue
        if (hoy - f).days >= dias:
            objetivos.append(c)
    if not objetivos:
        print(f"Sin seguimientos: nadie lleva {dias} días desde el envío.")
        return []
    os.makedirs(D("salida", "seguimiento"), exist_ok=True)
    for c in objetivos:
        msg = EmailMessage()
        msg["From"] = os.environ.get("FCR_FROM", "fresasdecostarica@gmail.com")
        msg["To"] = c["email"]
        msg["Subject"] = "Re: " + c["asunto"]
        msg.set_content(CUERPO_SEGUIMIENTO.format(empresa=c["prospecto"]))
        with open(D("salida", "seguimiento", f"{c['id']}.eml"), "wb") as f:
            f.write(bytes(msg))
    log(f"seguimiento: {len(objetivos)} correos preparados en salida/seguimiento/")
    for c in objetivos:
        print(f"  preparado: {c['prospecto']} <{c['email']}>")
    return objetivos


def estado():
    cola = leer_csv(COLA)
    pros = leer_csv(PROS)
    seg = leer_csv(SEG)
    from collections import Counter
    cc = Counter(c.get("estado") for c in cola)
    print("=== EMBUDO ===")
    print(f"Cola B2B      : {dict(cc)}")
    print(f"Prospectos    : {len(pros)} fichas · contactados {sum(1 for p in pros if p.get('contactado')=='si')}")
    print(f"Consultas     : {len(seg)} registradas")
    rev = sum(1 for c in cola if c.get("estado") == "revisar_direccion")
    if rev:
        print(f"Por revisar   : {rev} direcciones dudosas (comando: revisar)")
    m = leer_json(HUECOS, {})
    if m:
        abiertos = [k for k, v in m.items() if not v.get("ok")]
        print(f"Huecos abiertos: {len(abiertos)} de {len(m)} → {', '.join(abiertos) if abiertos else 'ninguno'}")


def informe():
    m = auditar()
    acc = plan()
    os.makedirs(BASE, exist_ok=True)
    with open(D("INFORME_DIA.md"), "w", encoding="utf-8") as f:
        f.write(f"# Informe del día · {HOY}\n\n## Las 3 acciones de hoy\n\n")
        for i, (a, cmd) in enumerate(acc, 1):
            f.write(f"{i}. **{a}**\n   - `{cmd}`\n")
        f.write("\n## Estado de los 8 huecos\n\n| Hueco | Medición | Estado |\n|---|---|---|\n")
        for k, v in m.items():
            f.write(f"| {k} | {v['valor']} | {'CERRADO' if v['ok'] else 'ABIERTO'} |\n")
        f.write(f"\nGenerado automáticamente a las {AHORA}.\n")
    log("informe del día escrito en INFORME_DIA.md")
    print(open(D("INFORME_DIA.md"), encoding="utf-8").read())


# ------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description="Cerebro autónomo · Fresas de Costa Rica")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("auditar")
    sub.add_parser("plan")
    sub.add_parser("estado")
    sub.add_parser("informe")
    sub.add_parser("revisar")
    ps = sub.add_parser("seguimiento")
    ps.add_argument("--dias", type=int, default=3)

    pe = sub.add_parser("emails")
    pe.add_argument("--generar", action="store_true")
    pe.add_argument("--enviar", type=int, metavar="N")

    pa = sub.add_parser("autorizar")
    pa.add_argument("--nota", default="")

    pm = sub.add_parser("marcar")
    pm.add_argument("id")
    pm.add_argument("--estado", required=True)

    a = ap.parse_args()
    if a.cmd == "auditar":
        m = auditar()
        print(json.dumps(m, ensure_ascii=False, indent=2))
    elif a.cmd == "plan":
        for i, (accion, cmd) in enumerate(plan(), 1):
            print(f"{i}. {accion}\n   → {cmd}")
    elif a.cmd == "estado":
        estado()
    elif a.cmd == "revisar":
        revisar()
    elif a.cmd == "seguimiento":
        seguimiento(a.dias)
    elif a.cmd == "informe":
        informe()
    elif a.cmd == "emails":
        if a.enviar:
            enviar(a.enviar)
        else:
            generar_emls()
    elif a.cmd == "autorizar":
        autorizar(a.nota)
    elif a.cmd == "marcar":
        marcar(a.id, a.estado)


if __name__ == "__main__":
    main()
