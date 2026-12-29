"""Report changed assets without blocking publication of full-resolution originals."""
import os
from pathlib import Path
import subprocess
import sys

base = sys.argv[1]
if base == "0" * 40:
    base = subprocess.check_output(["git", "hash-object", "-t", "tree", "--stdin"], input=b"").decode().strip()
paths = subprocess.check_output(["git", "diff", "--name-only", "--diff-filter=ACMRT",
                                 "-z", base, "HEAD", "--", "static", "src"]).split(b"\0")
count = warnings = 0
for raw in filter(None, paths):
    path = Path(os.fsdecode(raw))
    if path.is_symlink() or not path.is_file():
        continue
    ext = path.suffix.lower()
    limit = 512
    if ext in (".js", ".css", ".html", ".json", ".mjs"):
        limit = 256
    elif ext in (".ttf", ".otf", ".woff", ".woff2"):
        limit = 1024
    elif path.parent == Path("static/img/entries"):
        limit = 2048
    count += 1
    size = path.stat().st_size / 1024
    if size > limit:
        warnings += 1
        name = str(path).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
        print(f"::warning::{name} {size:.1f} KiB exceeds {limit} KiB")
print(f"{count} changed files, {warnings} size warnings")
