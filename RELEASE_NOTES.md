# Actualización de datos · 29 de diciembre de 2026

## Motivo

El catálogo principal publicado registraba **₡14.500** estándar y **₡13.500** de cliente frecuente para el pack de 5 kg de fresa congelada, mientras estas herramientas seguían precargando **₡13.000 / ₡11.000** y el aviso del costeo los presentaba como «valores autorizados». El propietario confirmó el 29-dic-2026 que rige el precio del catálogo principal.

## Cambios

- `herramientas/costeo/`: presets y aviso actualizados a ₡14.500 estándar y ₡13.500 cliente frecuente, con fecha de confirmación visible.
- `herramientas/solicitud/`: presets, valores iniciales de resultado y mensaje de referencia actualizados al mismo precio.
- `assets/js/costing.js` y `assets/js/request.js`: presets, fila inicial y valores de reinicio alineados.
- `README.md`: dato de referencia actualizado y fechado.
- `tests/validate_site.py`: la guarda ahora exige el precio vigente y **falla** si reaparece ₡13.000 / ₡11.000 en una página con fresa congelada.

## Decisiones registradas del propietario

1. Fresa congelada, pack de 5 kg: **₡14.500** estándar y **₡13.500** cliente frecuente (prevalece el catálogo principal).
2. Pulpa, pack de 5 kg: **₡12.000 desde el 1-ene-2027**. El precio de pulpa no se publica en estas herramientas; solo aplica al catálogo principal y a la atención humana.
3. Logística: rigen las **tarifas planas por zona** del catálogo principal; el esquema de ₡200/km del acta interna queda como antecedente y no se comunica al cliente.

## Alcance

Los precios siguen siendo referencias editables: las páginas no confirman disponibilidad, elegibilidad ni condiciones. Este paquete **no se publicó**; queda listo en la rama de trabajo para revisión y autorización expresa antes de fusionar a `main`.

## Validaciones

```bash
python3 tests/validate_site.py
node tests/test_math.js
for f in assets/js/*.js; do node --check "$f"; done
```

Resultado: `PASS · 754 static integrity checks across 15 indexable pages plus 404`, pruebas de cálculo en verde y sintaxis JavaScript correcta.

---

# Release 1.1 · Diez herramientas adicionales

## Entrega

La suite pasa de 3 a **13 herramientas** y suma un directorio en `herramientas/` con búsqueda local. Se conservaron las tres herramientas principales y sus flujos anteriores.

### Utilidades nuevas

1. Escalador de receta de fresa por porciones y unidades.
2. Cálculo de merma y rendimiento medidos, más costo por kg útil opcional.
3. Comparación de hasta tres precios por kg útil con pesajes ingresados.
4. Fresa necesaria para eventos, con porción, stock y tamaño de pack editables.
5. Porcentaje de fresa por masa en una receta.
6. Etiquetas imprimibles de control interno por lote.
7. Inventario local de fresa congelada por lote, con retiros y exportación CSV.
8. Planificación de inicio desde la hora del servicio y el plazo del procedimiento propio.
9. Registro local de temperaturas comparado con límites escritos por la persona.
10. Estimación nutricional a partir de valores por 100 g transcritos por la persona.

Cada herramienta cuenta con una ruta y contenido SEO propios: propósito, fórmula, limitaciones, preguntas frecuentes, `title`, descripción, canonical, Open Graph, JSON-LD y una promoción final de Fresas de Costa Rica con enlaces verificados al catálogo, WhatsApp **+506 6065 1612**, correo `fresasdecostarica@gmail.com`, teléfono y página de contacto. Se actualizan portada, navegación, directorio, sitemap y documentación.

## Límites explícitos

- Las páginas orientan contenido a búsquedas de cola larga como calcular fresa para invitados, comparar costo por kg útil o imprimir etiquetas internas por lote. No se consultaron volúmenes de búsqueda de Keyword Planner/Search Console y no se prometen ranking ni tráfico.
- No se afirma que las ideas sean inéditas.
- No se precargan rendimientos, porcentajes de merma, porciones estándar, límites de temperatura, tiempos de descongelación, vencimientos ni valores nutricionales. Las operaciones dependientes de esos datos exigen la medición o valor aportado por quien usa la página.
- Las etiquetas son internas y no certifican cumplimiento comercial; el estimador nutricional no es análisis de laboratorio ni validación de rotulado.
- Inventario y bitácora de temperatura se guardan en `localStorage` del navegador actual y no se sincronizan. Las exportaciones son locales.
- La promoción remite a oferta y contacto existentes, sin inventar precios de pulpa/jalea, existencia ni entrega. Las condiciones comerciales se confirman con la empresa.

## Validaciones

Ejecutar desde la raíz del proyecto:

```bash
python3 scripts/generate_extra_tools.py
python3 tests/validate_site.py
node tests/test_math.js
for f in assets/js/*.js; do node --check "$f"; done
```

La validación estática verifica las 15 URL indexables, metadatos, canonical, JSON-LD, enlaces locales, CTA y sitemap. Las pruebas Node cubren los cálculos centrales y los cálculos puros de las herramientas adicionales. Aun así, se recomienda revisar interacciones, impresión y distribución responsive en navegador antes de hacer el reemplazo público.

## Publicación

Este paquete está preparado para GitHub Pages (`main` / `/(root)` y `.nojekyll`), pero **no se publica desde esta sesión**. El repositorio debe actualizarse manualmente según `README.md`.

---

# Historial · Release 1.0

- Portada responsive y tres herramientas: planificador de demanda, costeo de receta/porción y lista/solicitud.
- Precios de referencia y criterios B2B verificados, editables y acompañados por una nota para confirmar condiciones.
- Metadatos, cuatro redirecciones históricas, sitemap, robots, página 404, documentación y pruebas de cálculo.
