# CÓMO ACTIVAR EL ENVÍO — 3 pasos, todo desde el navegador

No hace falta terminal ni instalar nada. Son 5 minutos.

---

## Paso 1 · Crear la contraseña de aplicación de Gmail

Esta contraseña es un código de 16 caracteres que solo sirve para que un programa
envíe correos. **No es la contraseña de tu cuenta** y no da acceso a nada más.

1. Entrar a **myaccount.google.com** con la cuenta **fresasdecostarica@gmail.com**.
2. Menú izquierdo → **Seguridad**.
3. En «Cómo inicias sesión en Google» → **Verificación en dos pasos**.
   - Si no está activada, activarla primero. Sin esto no existen las contraseñas
     de aplicación.
4. Buscar en esa misma página **«Contraseñas de aplicaciones»**
   (o entrar directo a **myaccount.google.com/apppasswords**).
5. Escribir un nombre: `Fresas B2B GitHub` → **Crear**.
6. Aparece un código en cuatro bloques: `abcd efgh ijkl mnop`.
   **Copiarlo sin espacios**: `abcdefghijklmnop`.

> ⚠️ Importante:
> - **No pegues esta contraseña en el chat.** No la mandes por WhatsApp ni la
>   guardes en un archivo del repositorio.
> - Solo se muestra una vez. Si la perdés, se borra y se crea otra.
> - Si la cuenta fuera de Google Workspace (con dominio propio), el administrador
>   puede tener esta función desactivada.

---

## Paso 2 · Pegarla en GitHub como secreto

1. Abrir **github.com/fresasdecostarica-dot/Fresas-en-Costa-Rica**
2. Pestaña **Settings** (arriba, a la derecha).
3. Menú izquierdo → **Secrets and variables** → **Actions**.
4. Botón verde **New repository secret**. Crear tres, uno por uno:

| Nombre | Valor |
|---|---|
| `SMTP_USER` | `fresasdecostarica@gmail.com` |
| `SMTP_PASS` | el código de 16 caracteres del paso 1 |
| `FCR_AUTORIZADO` | `si` |

El tercero es el seguro: mientras no exista o no diga `si`, **no sale ni un correo**.
Para parar todo en cualquier momento, se borra ese secreto o se le pone `no`.

Los secretos quedan cifrados. GitHub no los vuelve a mostrar después de guardarlos,
y el motor borra el archivo temporal al terminar cada corrida.

---

## Paso 3 · Probar sin esperar al lunes

1. Pestaña **Actions** del repositorio.
2. En la lista izquierda, elegir **Enviar cola B2B**.
3. Botón **Run workflow** → en «Cuantos correos enviar» poner **2** (para la prueba).
4. **Run workflow**.
5. Abrir la corrida y leer el registro. Debe decir:
   - `Configuracion completa. Se procede a enviar.`
   - `ENVIADO → 360 Café <360cafecr@gmail.com>`
   - `ENVIADO → Heladísimo <comercial@heladisimocr.com>`
   - y al final el resumen del embudo.

Si en cambio dice `En pausa: faltan los secretos`, revisar el paso 2.

---

## Qué pasa después, sin que hagas nada

- **Lunes a viernes, 12:00 UTC (6:00 a. m. en Costa Rica):** salen hasta 5 correos.
- Cuando no queden pendientes, el motor no envía nada y lo deja escrito.
- Cada envío se guarda en `datos/cola_envio.csv` **antes** del siguiente: si una
  corrida falla a la mitad, no repite lo ya enviado.
- **Todos los días 13:00 UTC (7:00 a. m.):** el Vigía revisa que el sitio siga bien
  (precios, sitemap y las 13 herramientas). Si algo se rompe, abre una incidencia solo.

---

## Cómo ver cómo va

- **Actions → Enviar cola B2B → última corrida → «Resumen del embudo»**:
  cuántos enviados, cuántos pendientes, cuántos contactados.
- **`cerebro_autonomo/datos/cola_envio.csv`**: el estado de los 21, uno por uno.
- **`cerebro_autonomo/INFORME_DIA.md`**: el parte diario que genera el motor.

---

## Cuando respondan

El motor no lee respuestas todavía. Cuando alguien conteste:

1. Abrir `datos/cola_envio.csv`.
2. Cambiar `pendiente` o `enviado` por `respondido`, `reunion`, `cliente` o `descartado`.
3. Anotar la consulta en `datos/seguimiento.csv` (ese hueco del embudo también está abierto).

---

## Errores típicos y qué significan

| Mensaje | Causa | Solución |
|---|---|---|
| `535 Authentication failed` | contraseña mal copiada (con espacios) o sin verificación en dos pasos | repetir paso 1, copiar los 16 caracteres seguidos |
| `En pausa: faltan los secretos` | no se crearon `SMTP_USER` / `SMTP_PASS` | paso 2 |
| `En pausa: falta FCR_AUTORIZADO` | el seguro sigue puesto | crear el secreto `FCR_AUTORIZADO` = `si` |
| `550 ... user unknown` | la dirección del prospecto no existe | marcar ese prospecto como `descartado` |
| Límite alcanzado | Gmail permite ~500 correos/día; nosotros enviamos 5 | no aplica |

---

## Lo que este sistema NO hace

- No lee las respuestas ni las contesta solo.
- No inventa precios ni condiciones: el texto usa solo los precios aprobados
  (₡14.500 estándar / ₡13.500 cliente frecuente).
- No envía a quien no esté en la lista.
- No funciona sin las credenciales del propietario, por diseño.
