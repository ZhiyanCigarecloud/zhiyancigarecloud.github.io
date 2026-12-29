"""Audit built HTML and local assets. Use --external for a live outbound link report."""
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from xml.etree import ElementTree
import json, re, sys, subprocess

root = Path("build").resolve()
site = "https://zhiyancigarecloud.github.io/"
external, broken, pages = {}, set(), {}

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids, self.links = set(), set()
        self.feed(path.read_text())
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel") in ("preconnect", "dns-prefetch"):
            return
        self.ids.update([attrs.get("id"), attrs.get("name")])
        for key in ("href", "src", "poster"):
            if attrs.get(key):
                self.links.add(attrs[key])
        if attrs.get("srcset") and "data:" not in attrs["srcset"]:
            self.links.update(s.strip().split()[0] for s in attrs["srcset"].split(",") if s.strip())

for path in root.rglob("*.html"):
    pages[path] = Page(path)
if not pages:
    sys.exit("Run npm run build first")
for path, page in pages.items():
    source = str(path.relative_to(root))
    for link in page.links:
        url = urlsplit(urljoin(site + source, link))
        if url.scheme not in ("http", "https"):
            continue
        if url.hostname != urlsplit(site).hostname:
            external.setdefault(url._replace(fragment="").geturl(), source)
            continue
        target = (root / unquote(url.path).lstrip("/")).resolve()
        if target.is_dir():
            target /= "index.html"
        if not target.is_relative_to(root) or not target.is_file():
            broken.add((source, link))
        elif target in pages and url.fragment and unquote(url.fragment) not in pages[target].ids:
            broken.add((source, link))
# Check links generated outside article HTML.

if "Sitemap: " + site + "sitemap.xml" not in (root / "robots.txt").read_text():
    broken.add(("robots.txt", "sitemap.xml"))
locations = {element.text for element in ElementTree.parse(root / "sitemap.xml").iterfind(".//{*}loc")}
for path in (root / "collection").glob("*/index.html"):
    location = site + str(path.parent.relative_to(root)) + "/"
    if location not in locations and "noindex" not in path.read_text():
        broken.add(("sitemap.xml missing", location))
for url in locations:
    route = urlsplit(url).path
    if not url.startswith(site) or route.strip("/") in {"admin","about","courses","field","literature"}:
        broken.add(("unexpected sitemap entry", url))
    elif not (root / unquote(route).lstrip("/") / "index.html").is_file():
        broken.add(("sitemap.xml", url))
# Keep public URLs, category order, the sitemap and historical aliases in sync.
catalog = json.loads((root / "admin/catalog.json").read_text())
sequences = {}
for entry in catalog["entries"]:
    key = entry["hall"] + "/" + entry["category"]
    sequences.setdefault(key, []).append(entry)
for key, group in sequences.items():
    group.sort(key=lambda e: int(e["number"]))
    for i, entry in enumerate(group, 1):
        code = catalog["categoryCodes"].get(key, "general")
        expected = f'{entry["hall"]}-{code}-{i:03}'
        url = f"collection/{expected}/"
        if entry["slug"] != expected or site + url not in locations:
            broken.add(("collection numbering", expected))
        if i > 1 and entry["date"] < group[i-2]["date"]:
            broken.add(("collection ordering", expected))
        original = entry["sourceSlug"]
        if original != expected:
            previous = root / "collection" / original / "index.html"
            if previous not in pages or "/" + url not in pages[previous].links:
                broken.add(("missing redirect", original))

print(len(locations), "sitemap URLs")

catalog = root / "projects/running-shoes/catalog.js"
for photo in re.findall(r'"(photos/[^"]+)"', catalog.read_text()):
    if not (catalog.parent / photo).is_file():
        broken.add(("catalog.js", photo))
for css in root.rglob("*.css"):
    for quoted, value, bare in re.findall(r"""url\(\s*(?:(["'])(.*?)\1|([^"'()]*))\s*\)""", css.read_text(), re.S):
        link = (value or bare).strip()
        if link.startswith(("#","data:")):
            continue
        url = urlsplit(urljoin(site + str(css.relative_to(root)), link))
        if url.hostname == urlsplit(site).hostname and not (root / unquote(url.path).lstrip("/")).is_file():
            broken.add((str(css.relative_to(root)), link))

for item in sorted(broken):
    print("BROKEN", *item)
print(len(pages), "pages,", len(broken), "broken local links,", len(external), "external URLs")

def check(url):
    for method in ("-I", "-G"):
        result = subprocess.run(["curl", "-sL", "--proto", "=https,http", "--max-time", "12",
                                 method, "-o", "/dev/null", "-w", "%{http_code}", url],
                                capture_output=True, text=True)
        if not result.returncode and result.stdout.startswith(("2","3")):
            return
    print("::warning::Verify external link", result.stdout, external[url], url)

if "--external" in sys.argv:
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(check, external))
sys.exit(bool(broken))
