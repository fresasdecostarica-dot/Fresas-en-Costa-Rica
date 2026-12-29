# Fresas de Costa Rica · Suite de herramientas

Sitio estático en español para GitHub Pages: **13 herramientas** para cocina en casa y operación profesional. Las calculadoras usan los datos que introduce la persona; la suite no afirma volúmenes de búsqueda ni promete posiciones en Google.

## Herramientas

### Las 3 herramientas principales

1. **Planificador de demanda**: calcula consumo desde gramajes, porciones, stock y colchón ingresados.
2. **Costeo de receta**: estima costo directo por lote y porción con tus precios, cantidades y unidades.
3. **Lista de compra / solicitud**: arma una lista para casa o un mensaje B2B que puede recibir contexto del planificador o el costeo.

### 10 utilidades adicionales

4. **Escalador de recetas con fresa**: ajusta cantidades al cambiar el número de porciones y conserva las unidades originales.
5. **Merma y rendimiento medidos**: calcula pérdida, rendimiento y costo por kg útil a partir de dos pesajes y, opcionalmente, el costo del lote.
6. **Comparador de precio por kg útil**: compara hasta tres opciones con precio, peso neto y rendimiento medido por la persona.
7. **Calculadora de fresa para eventos**: estima kg para invitados a partir de porciones, gramaje, stock y tamaño de pack ingresados.
8. **Porcentaje de fresa por masa**: calcula la proporción de fresa en una mezcla con gramos medidos; no valida etiquetas comerciales.
9. **Generador de etiquetas internas por lote**: crea e imprime copias con datos y fechas que escribe la persona; no inventa vencimientos ni instrucciones de conservación.
10. **Inventario local de fresa congelada**: registra lotes, ubicaciones, stock y retiros; persiste solo en el `localStorage` de ese navegador.
11. **Planificador de preparación desde la hora de servicio**: resta el plazo indicado por el procedimiento interno y estima cantidades desde porciones y gramajes ingresados.
12. **Registro local de temperatura**: guarda lecturas y las compara únicamente con el intervalo definido por la persona.
13. **Estimador nutricional por receta**: multiplica cantidades por valores por 100 g transcritos de etiquetas o fichas técnicas; no trae una base nutricional propia.

Cada una de las 13 herramientas tiene su propia página con instrucciones, fórmula visible, alcance/limitaciones, preguntas frecuentes y metadatos; además, la portada y el directorio enlazan al proveedor. Las páginas terminan con un CTA a Fresas de Costa Rica y enlaces de WhatsApp, correo, teléfono, catálogo y contacto para confirmar presentación, precio, disponibilidad y condiciones. Contactos verificados: WhatsApp **+506 6065 1612** (`https://wa.me/50660651612`), correo `fresasdecostarica@gmail.com` y sitio `https://fresas-costa-rica.vercel.app/`.

## Abrir localmente

Como sitio estático, no requiere compilación:

```bash
python3 -m http.server 8000
```

Visita `http://localhost:8000/` desde el directorio raíz del proyecto.

## Publicar en GitHub Pages

1. Extrae el paquete y sube el **contenido de esta carpeta** a la raíz de `fresasdecostarica-dot/Fresas-en-Costa-Rica` (no dejes el sitio dentro de una carpeta anidada).
2. Reemplaza los archivos antiguos del sitio y retira las guías estáticas que ya no forman parte de la experiencia: `index.md`, `aplicaciones-en-menu.md`, `costeo-porciones.md`, `planificar-abastecimiento.md`, `preguntas-para-cotizar.md` y `_config.yml`. Conserva las cuatro carpetas de redirección incluidas en este paquete (`aplicaciones-en-menu/`, `costeo-porciones/`, `planificar-abastecimiento/`, `preguntas-para-cotizar/`) para llevar enlaces antiguos a la herramienta nueva; conserva también cualquier otro archivo del repositorio ajeno al sitio que quieras mantener.
3. En GitHub, deja Pages en `Deploy from a branch` → `main` → `/(root)`.
4. Espera el despliegue y prueba la portada, `herramientas/`, las tres rutas principales, las diez rutas adicionales, las cuatro redirecciones y `sitemap.xml`.

`.nojekyll` evita el procesamiento de Jekyll; los archivos se sirven directamente.

## Generar y validar

Las páginas de las diez utilidades y el directorio se mantienen desde `scripts/generate_extra_tools.py`. Si editas su contenido o marcado base, vuelve a generarlas antes de publicar:

```bash
python3 scripts/generate_extra_tools.py
python3 -m pip install -r requirements-dev.txt
python3 tests/validate_site.py
node tests/test_math.js
for f in assets/js/*.js; do node --check "$f"; done
```

Las pruebas de cálculo de `assets/js/math.js` cubren la suite y operaciones puras de las utilidades. La validación HTML/SEO comprueba las 15 páginas indexables, enlaces locales, canonical, JSON-LD, CTA y sitemap. Las lecturas visuales y controles interactivos deben probarse también en navegador.

## Principios de cálculo y datos

- Fresa congelada: presentación de referencia **5 kg por pack**; precio estándar **₡14.500** y referencia de cliente frecuente **₡13.500**, alineados al catálogo principal y confirmados el **29-dic-2026**. Son datos editables y se solicita confirmar vigencia y condiciones en el sitio principal. Son datos editables y se solicita confirmar vigencia y condiciones en el sitio principal.
- Criterios B2B mostrados para consulta: primer pedido consolidado de al menos **3 packs / 15 kg**, o compra recurrente programada de al menos **1 pack semanal**. El indicador no es una aprobación comercial.
- No se publican precios de pulpa ni jalea.
- No se inventan porciones, rendimiento, merma, temperatura segura, vida útil, plazo de preparación, valores nutricionales, inventario de proveedor, disponibilidad, entrega, ahorro ni precio de venta recomendado.
- El registro de inventario y las lecturas de temperatura se guardan en almacenamiento local del navegador; no se sincronizan ni se envían al servidor. Exporta CSV para conservar un respaldo. Los demás formularios no persisten datos salvo el traspaso temporal de contexto existente entre el planificador/costeo y la solicitud mediante `sessionStorage`.
- El CSV protege las celdas de texto que podrían interpretarse como fórmulas al abrirse en hojas de cálculo.

## SEO y alcance editorial

- Cada página indexable tiene `title`, description, canonical, Open Graph, Twitter Card y datos estructurados acordes con su contenido visible.
- Los temas de búsqueda de cola larga incluyen, por ejemplo, escalar una receta de fresa a más porciones, medir rendimiento de fresa con pesajes propios, comparar precio por kg útil, calcular fresa para invitados, porcentaje de fresa por masa, imprimir etiquetas internas por lote, inventario local de fresa congelada, planificar preparación desde hora de servicio, registrar temperaturas con límites propios y estimar nutrientes con valores de etiqueta.
- Los temas se eligieron para orientar el contenido y diferenciarlo por uso de fresa y contexto de Costa Rica. **No se consultaron volúmenes de Keyword Planner/Search Console ni se prometen rankings, tráfico o resultados SEO.**
- Mantén `canonical`, Open Graph, JSON-LD y `sitemap.xml` consistentes con GitHub Pages. El sitemap contiene las 15 URL indexables: portada, directorio, 13 herramientas.
- El contenido estructurado describe herramientas y respuestas visibles; no añadir `Product`, stock u ofertas no confirmadas.

## Estructura

- `index.html` — portada de la suite.
- `herramientas/index.html` — directorio buscable de las 13 herramientas.
- `herramientas/planificador/`, `costeo/`, `solicitud/` — 3 herramientas principales.
- `herramientas/escalar-receta-fresas/`, `merma-rendimiento-fresa/`, `comparar-precio-fresa/`, `calcular-fresa-evento/`, `porcentaje-fresa-receta/`, `etiquetas-lote-fresa/`, `inventario-fresa-congelada/`, `plan-preparacion-fresa/`, `registro-temperatura-fresa/`, `nutricion-receta-fresa/` — 10 herramientas adicionales.
- `assets/css/site.css` — diseño responsive, accesibilidad y estilos de impresión.
- `assets/js/` — cálculos puros, utilidades e interacciones sin dependencias externas.
- `scripts/generate_extra_tools.py` — generador de las páginas adicionales y su directorio.
- `assets/img/og-suite.png` — imagen social 1200 × 630.
- Cuatro carpetas de rutas antiguas — redirecciones sin contenido duplicado.
- `robots.txt`, `sitemap.xml` — rastreo de buscadores.
- `tests/` — comprobaciones del marcado y cálculos.
