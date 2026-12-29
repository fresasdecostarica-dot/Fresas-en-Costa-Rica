#!/usr/bin/env python3
"""Static integrity checks for the GitHub Pages suite; no network required."""
from __future__ import annotations
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://fresasdecostarica-dot.github.io/Fresas-en-Costa-Rica/"
CORE_SLUGS = ["planificador", "costeo", "solicitud"]
EXTRA_SLUGS = [
    "escalar-receta-fresas",
    "merma-rendimiento-fresa",
    "comparar-precio-fresa",
    "calcular-fresa-evento",
    "porcentaje-fresa-receta",
    "etiquetas-lote-fresa",
    "inventario-fresa-congelada",
    "plan-preparacion-fresa",
    "registro-temperatura-fresa",
    "nutricion-receta-fresa",
]
INDEXABLE = [
    "index.html",
    "herramientas/index.html",
    *(f"herramientas/{slug}/index.html" for slug in CORE_SLUGS + EXTRA_SLUGS),
]
PAGES = [*INDEXABLE, "404.html"]
EXPECTED_APP = {
    "escalar-receta-fresas": "escalar-receta-fresas",
    "merma-rendimiento-fresa": "merma-rendimiento-fresa",
    "comparar-precio-fresa": "comparar-precio-fresa",
    "calcular-fresa-evento": "calcular-fresa-evento",
    "porcentaje-fresa-receta": "porcentaje-fresa-receta",
    "etiquetas-lote-fresa": "etiquetas-lote-fresa",
    "inventario-fresa-congelada": "inventario-fresa-congelada",
    "plan-preparacion-fresa": "plan-preparacion-fresa",
    "registro-temperatura-fresa": "registro-temperatura-fresa",
    "nutricion-receta-fresa": "nutricion-receta-fresa",
}
REDIRECTS = {
    "aplicaciones-en-menu/index.html": "herramientas/planificador/",
    "planificar-abastecimiento/index.html": "herramientas/planificador/",
    "costeo-porciones/index.html": "herramientas/costeo/",
    "preguntas-para-cotizar/index.html": "herramientas/solicitud/",
}
errors: list[str] = []
checks = 0
canonicals: set[str] = set()
parsed_pages: dict[str, BeautifulSoup] = {}


def fail(message: str) -> None:
    errors.append(message)


def local_target(page: Path, raw: str) -> Path | None:
    parsed = urlsplit(raw)
    if parsed.scheme or parsed.netloc or not parsed.path:
        return None
    path = parsed.path
    if path.startswith("/Fresas-en-Costa-Rica/"):
        rel = path.removeprefix("/Fresas-en-Costa-Rica/")
        target = ROOT / rel
    elif path.startswith("/"):
        target = ROOT / path.lstrip("/")
    else:
        target = page.parent / path
    if target.is_dir() or parsed.path.endswith("/"):
        target = target / "index.html"
    return target.resolve()


for relative in PAGES:
    path = ROOT / relative
    if not path.is_file():
        fail(f"Missing page: {relative}")
        continue
    soup = BeautifulSoup(path.read_text(encoding="utf-8"), "lxml")
    parsed_pages[relative] = soup
    title = soup.title.get_text(strip=True) if soup.title else ""
    if not title:
        fail(f"{relative}: missing title")
    else:
        checks += 1
    if relative != "404.html":
        desc = soup.find("meta", attrs={"name": "description"})
        canonical = soup.find("link", rel=lambda value: value and "canonical" in value)
        if not desc or not desc.get("content", "").strip():
            fail(f"{relative}: missing description")
        else:
            checks += 1
        if not canonical or not canonical.get("href", "").startswith(SITE):
            fail(f"{relative}: missing or incorrect canonical")
        else:
            url = canonical["href"]
            if url in canonicals:
                fail(f"{relative}: duplicate canonical {url}")
            canonicals.add(url)
            checks += 1
        for prop in ("og:title", "og:description", "og:url", "og:image"):
            if not soup.find("meta", property=prop):
                fail(f"{relative}: missing {prop}")
            else:
                checks += 1
        if soup.find("html").get("lang") != "es-CR":
            fail(f"{relative}: expected lang=es-CR")
        else:
            checks += 1
    ids = [tag.get("id") for tag in soup.select("[id]")]
    if len(ids) != len(set(ids)):
        fail(f"{relative}: duplicate HTML id")
    else:
        checks += 1
    for tag in soup.find_all("script", attrs={"type": "application/ld+json"}):
        try:
            data = json.loads(tag.string or tag.get_text())
            if not isinstance(data, (dict, list)):
                fail(f"{relative}: JSON-LD root is not an object or array")
            else:
                checks += 1
        except json.JSONDecodeError as exc:
            fail(f"{relative}: invalid JSON-LD ({exc})")
    for image in soup.find_all("img"):
        if image.get("alt") is None:
            fail(f"{relative}: image missing alt attribute: {image.get('src', '')}")
        else:
            checks += 1
    for tag in soup.find_all(["a", "link", "script", "img"]):
        attr = "href" if tag.name in {"a", "link"} else "src"
        raw = tag.get(attr)
        if not raw or raw.startswith(("mailto:", "tel:", "data:", "javascript:")):
            continue
        target = local_target(path, raw)
        if target is not None:
            if not target.is_file():
                fail(f"{relative}: broken local {attr}={raw}")
            else:
                checks += 1
        if tag.name == "a" and raw.startswith("#") and raw != "#":
            fragment = urlsplit(raw).fragment
            if fragment not in set(ids):
                fail(f"{relative}: broken in-page link {raw}")

# Every additional tool must have a matching runtime handler, SEO content and real contact links.
for slug, app_id in EXPECTED_APP.items():
    relative = f"herramientas/{slug}/index.html"
    soup = parsed_pages.get(relative)
    if soup is None:
        continue
    app = soup.find(attrs={"data-extra-tool": True})
    if not app or app.get("data-extra-tool") != app_id:
        fail(f"{relative}: missing or mismatched data-extra-tool id")
    else:
        checks += 1
    runtime = ROOT / "assets/js/more-tools.js"
    runtime_text = runtime.read_text(encoding="utf-8") if runtime.is_file() else ""
    if f"'{app_id}':" not in runtime_text:
        fail(f"{relative}: runtime handler missing for {app_id}")
    else:
        checks += 1
    for src in ("../../assets/js/math.js", "../../assets/js/site.js", "../../assets/js/more-tools.js"):
        if not soup.find("script", src=src):
            fail(f"{relative}: missing required script {src}")
        else:
            checks += 1
    h1 = soup.find("h1")
    if not h1 or not h1.get_text(" ", strip=True):
        fail(f"{relative}: missing explanatory H1")
    else:
        checks += 1
    if len(soup.select(".faq-item")) < 3:
        fail(f"{relative}: expected at least three visible FAQs")
    else:
        checks += 1
    hrefs = [tag.get("href", "") for tag in soup.find_all("a")]
    required_links = [
        "https://wa.me/50660651612",
        "mailto:fresasdecostarica@gmail.com",
        "tel:+50660651612",
    ]
    for fragment in required_links:
        if not any(fragment in href for href in hrefs):
            fail(f"{relative}: missing verified contact link {fragment}")
        else:
            checks += 1
    if not any("fresas-costa-rica.vercel.app/productos.html" in href for href in hrefs):
        fail(f"{relative}: missing company catalog link")
    else:
        checks += 1
    if not any("fresas-costa-rica.vercel.app/contacto.html" in href for href in hrefs):
        fail(f"{relative}: missing company contact-page link")
    else:
        checks += 1

# The provider/contact promotion is present at the end of every indexable page.
for relative in INDEXABLE:
    soup = parsed_pages.get(relative)
    if not soup:
        continue
    if not soup.select_one("main .provider-cta"):
        fail(f"{relative}: missing provider promotion before the page footer")
    else:
        checks += 1
    hrefs = [tag.get("href", "") for tag in soup.find_all("a")]
    for fragment in ("https://wa.me/50660651612", "mailto:fresasdecostarica@gmail.com", "tel:+50660651612"):
        if not any(fragment in href for href in hrefs):
            fail(f"{relative}: missing verified contact link {fragment}")
        else:
            checks += 1
    if not any("fresas-costa-rica.vercel.app/productos.html" in href for href in hrefs):
        fail(f"{relative}: missing company catalog link")
    else:
        checks += 1
    if not any("fresas-costa-rica.vercel.app/contacto.html" in href for href in hrefs):
        fail(f"{relative}: missing company contact-page link")
    else:
        checks += 1

# Check that the homepage and directory both advertise all 13 tools.
for relative in ("index.html", "herramientas/index.html"): 
    soup = parsed_pages.get(relative)
    if not soup:
        continue
    scripts = [tag.get_text() for tag in soup.find_all("script", attrs={"type": "application/ld+json"})]
    graph = []
    for raw in scripts:
        try:
            schema = json.loads(raw)
            graph.extend(schema.get("@graph", []))
        except (json.JSONDecodeError, AttributeError):
            pass
    lists = [item for item in graph if item.get("@type") == "ItemList"]
    if not any(item.get("numberOfItems") == 13 for item in lists):
        fail(f"{relative}: JSON-LD ItemList should declare 13 tools")
    else:
        checks += 1
    if relative == "herramientas/index.html":
        cards = soup.select("[data-directory-card]")
        if len(cards) != 13:
            fail("herramientas/index.html: expected 13 tool directory cards")
        else:
            checks += 1
        if not soup.find("script", src="../assets/js/tool-directory.js"):
            fail("herramientas/index.html: missing directory search script")
        else:
            checks += 1
        card_hrefs = {card.get("href") for card in cards}
        for slug in CORE_SLUGS + EXTRA_SLUGS:
            if f"{slug}/" not in card_hrefs:
                fail(f"herramientas/index.html: missing directory link for {slug}")
            else:
                checks += 1

# Preserve older published slugs without retaining duplicate editorial pages.
for relative, target_slug in REDIRECTS.items():
    page = ROOT / relative
    if not page.is_file():
        fail(f"Missing legacy redirect: {relative}")
        continue
    soup = BeautifulSoup(page.read_text(encoding="utf-8"), "lxml")
    target = (ROOT / target_slug / "index.html").resolve()
    refresh = soup.find("meta", attrs={"http-equiv": lambda value: value and value.lower() == "refresh"})
    canonical = soup.find("link", rel=lambda value: value and "canonical" in value)
    if not target.is_file() or not refresh or not canonical:
        fail(f"{relative}: incomplete legacy redirect")
    else:
        checks += 1
    link = soup.find("a", href=True)
    resolved = local_target(page, link["href"]) if link else None
    if not link or resolved != target:
        fail(f"{relative}: fallback link does not point to {target_slug}")
    else:
        checks += 1

# The sitemap should exactly match all indexable canonicals; robots must point to it.
sitemap = ROOT / "sitemap.xml"
if sitemap.is_file():
    try:
        tree = ET.parse(sitemap)
        urls = [node.text for node in tree.findall(".//{*}loc")]
        if len(urls) != 15 or len(set(urls)) != 15:
            fail("sitemap.xml: expected 15 unique public URLs (home, directory, 13 tools)")
        else:
            checks += 1
        if set(urls) != canonicals:
            missing = sorted(canonicals - set(urls))
            extra = sorted(set(urls) - canonicals)
            fail(f"sitemap.xml: does not match canonical URLs; missing={missing}, extra={extra}")
        else:
            checks += len(urls)
    except ET.ParseError as exc:
        fail(f"sitemap.xml: invalid XML ({exc})")
else:
    fail("Missing sitemap.xml")
robots = ROOT / "robots.txt"
if not robots.is_file() or f"Sitemap: {SITE}sitemap.xml" not in robots.read_text(encoding="utf-8"):
    fail("robots.txt: missing canonical sitemap declaration")
else:
    checks += 1

# Guardrails: no unapproved pulp/jam prices or stale frozen-strawberry price references.
for relative in INDEXABLE:
    text = (ROOT / relative).read_text(encoding="utf-8").lower()
    if re.search(r"(?:₡|crc\s*)\s?[\d,.]+.{0,35}(?:pulpa|jalea)|(?:pulpa|jalea).{0,35}(?:₡|crc\s*)\s?[\d,.]+", text):
        fail(f"{relative}: unapproved pulp/jam price detected")
    if "fresa congelada" in text and ("14500" in text or "14.500" in text) and ("13500" not in text and "13.500" not in text):
        fail(f"{relative}: standard price present without frequent-customer reference")
    if "fresa congelada" in text and ("13000" in text or "13.000" in text or "11000" in text or "11.000" in text):
        fail(f"{relative}: stale frozen-strawberry price present (expected the catalog price)")
    checks += 1

if errors:
    print(f"FAIL · {len(errors)} issue(s); {checks} checks passed")
    for error in errors:
        print(" -", error)
    sys.exit(1)
print(f"PASS · {checks} static integrity checks across {len(INDEXABLE)} indexable pages plus 404")
