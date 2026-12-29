"""Audit built HTML and local assets. Use --external for a live outbound link report."""
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
import sys, subprocess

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
    print("VERIFY", result.stdout, external[url], url)

if "--external" in sys.argv:
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(check, external))
sys.exit(bool(broken))
