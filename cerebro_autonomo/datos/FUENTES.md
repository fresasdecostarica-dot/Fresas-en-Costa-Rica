# Fuentes de datos y licencias

Toda ficha de `prospeccion_alajuela.csv` viene de una fuente abierta y lleva su
identificador. No hay datos inventados ni comprados.

## OpenStreetMap
- Consulta: Overpass API, área ISO3166-2 = CR-A (provincia de Alajuela).
- Licencia: **ODbL 1.0** (Open Data Commons Open Database License).
- Atribución obligatoria: © OpenStreetMap contributors.
- Qué trae: nombre, categoría, coordenadas, y a veces teléfono, correo y web.

## Overture Maps
- Consulta: `s3://overturemaps-us-west-2/release/<versión>/theme=places/type=place/`
  leída con DuckDB. Sin cuenta, sin factura.
- Licencia: **CDLA-Permissive-2.0** (permite uso comercial).
- Qué trae: nombre, categoría, teléfono, correo, web, dirección y localidad.

## Lo que NO se usa
- **Google Maps / Places API:** sus términos (sección 3.2.3 "No Scraping") prohíben
  exportar, extraer o guardar nombres, direcciones o teléfonos para armar una base
  de prospectos. Usarlo así incumpliría el contrato, aunque se pague la API.
- **Scraping de Facebook / Instagram:** sus términos también lo prohíben.

## Reglas del proyecto
- Si un negocio no tiene teléfono, se marca `sin_contacto`. No se rellena a mano.
- Un teléfono que no empieza en +506 se marca `telefono_dudoso` y no se usa.
- Antes de escribir: se descarta el duplicado por teléfono, correo y nombre+zona.
