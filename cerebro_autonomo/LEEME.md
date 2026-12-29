# CEREBRO AUTÓNOMO · Fresas de Costa Rica

Este directorio no es un documento: es un motor que **mide, decide y ejecuta**.
Nació de una auditoría que encontró 8 huecos, todos abiertos:

| Hueco | Medición inicial |
|---|---|
| Correos B2B enviados | 0 de 21 |
| Prospectos contactados | 0 de 22 |
| Consultas registradas | 0 |
| Fotos de producto en el sitio | 0 de 30 imágenes (todas el logo) |
| Precio en la portada | no |
| Prueba social | 0 |
| Schema de producto | no |
| Medición (analytics) | no |

---

## Uso

```bash
python3 motor.py auditar          # mide los 8 huecos contra el sitio y escribe informe
python3 motor.py plan             # las 3 acciones de hoy, y solo 3
python3 motor.py estado           # embudo: enviados, contactados, consultas, huecos
python3 motor.py informes         # informe diario completo
python3 motor.py emails --generar # escribe 21 archivos .eml listos para enviar
python3 motor.py emails --enviar 5
python3 motor.py marcar r-XXXX --estado respondido
```

---

## El seguro de autorización

El motor **no envía nada** hasta que exista `datos/.autorizado`. Eso se crea una sola vez,
cuando el propietario aprueba el texto:

```bash
python3 motor.py autorizar --nota "aprobado por el dueño el 29-dic"
```

A partir de ahí, el envío es automático y para siempre. Sin ese archivo, el motor genera
los `.eml` y se detiene. No hay forma de que dispare correos por accidente.

---

## Envío real (SMTP)

Sin `.env`, el motor genera `.eml` y no envía. Para que envíe solo, crear
`cerebro_autonomo/.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=fresasdecostarica@gmail.com
SMTP_PASS=contraseña-de-aplicación-de-google
```

La contraseña de aplicación se crea en la cuenta de Google (Seguridad → Verificación en
dos pasos → Contraseñas de aplicaciones). **Nunca** la contraseña normal. El archivo
`.env` no se comparte ni se sube a ningún lado.

---

## Autonomía sin servidor

`instalar_cron.sh` deja el motor corriendo todos los días a las 7:00 en la máquina donde
se ejecute. Dos líneas de cron, nada más.

Además, el repositorio incluye el **Vigía** (`.github/workflows/vigia.yml`): corre en los
servidores de GitHub todos los días a las 13:00 UTC, revisa que el sitio responda, que los
precios sigan en ₡14.500 / ₡13.500, que el sitemap declare 15 URL y que las 13 herramientas
existan. Si algo se rompe, **abre una incidencia solo**. Ese no necesita ni servidor ni
credenciales.

---

## Reglas que el motor respeta (heredadas de la biblia)

- No inventa datos: el cuerpo del correo solo usa precios aprobados (DEC-002).
- No publica precio de pulpa en las herramientas del sitio (DEC-003).
- Nunca menciona ₡200/km ni verificación térmica (DEC-004).
- Pago 50/50, condición única (DEC-005).
- Cada envío queda escrito en el CSV antes del siguiente: si el proceso muere, no repite.

---

## Archivos

```
motor.py            el motor
datos/cola_envio.csv      21 borradores B2B con estado
datos/prospeccion.csv     22 fichas con teléfono y calificación
datos/seguimiento.csv     embudo de consultas (vacío al nacer)
datos/huecos.json         última medición de los 8 huecos
salida/*.eml              21 correos listos para enviar
informes/AUDITORIA_*.md   historial de mediciones
registro.log              todo lo que hizo, con fecha
INFORME_DIA.md            el parte de hoy
```

---

## Comandos agregados en la revisión de ingeniería

```bash
python3 motor.py revisar              # correos detenidos por dirección dudosa
python3 motor.py seguimiento --dias 3  # segundo correo para quien no respondió
```

`seguimiento` escribe los `.eml` en `salida/seguimiento/` con un texto corto que cierra
la puerta: «si hoy no es el momento, dígamelo y no le escribo más por este canal».
Nunca insiste más de una vez por prospecto.
