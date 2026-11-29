"""Put the Lab page together: page.html with every script and data file written into it.

    python3 tools/web_preview/build.py            -> build/rpgx_movement_lab.html (three.js from cdnjs, as published)
    python3 tools/web_preview/build.py --offline  -> also build/RPGx_Lab_offline.html (three.js inside, runs without a network)

page.html is the template:
- `<script src="x.js"></script>` (a local file) is replaced by the file's text;
- `<script data-json="data/world.json" data-name="const WORLD"></script>` becomes `<script>const WORLD = {...};</script>`;
- anything else (the cdnjs three.js tag, small inline scripts) stays as it is.

Rebuilt on 2026-11-30 after the original build script was lost with the old workspace; the Lab's files were recovered
from the published page (docs/sessions/2026-11-30-claude-lab-restored.md).
"""
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "build"
THREE_CDN = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
THREE_LOCAL = HERE / "vendor" / "three.min.js"


def _inline_js(text):
    # a script's text must not close its own tag early
    return text.replace("</script", "<\\/script")


def build(offline=False):
    page = (HERE / "page.html").read_text(encoding="utf-8")

    def script(m):
        attrs = m.group(1)
        src = re.search(r'\bsrc="([^"]+)"', attrs)
        data = re.search(r'\bdata-json="([^"]+)"', attrs)
        if data:
            name = re.search(r'\bdata-name="([^"]+)"', attrs).group(1)
            obj = json.loads((HERE / data.group(1)).read_text(encoding="utf-8"))
            return "<script>" + name + " = " + _inline_js(json.dumps(obj, separators=(",", ":"), ensure_ascii=False)) + ";</script>"
        if src and not src.group(1).startswith(("http:", "https:")):
            return "<script>" + _inline_js((HERE / src.group(1)).read_text(encoding="utf-8")) + "</script>"
        return m.group(0)

    html = re.sub(r"<script([^>]*)></script>", script, page)
    OUT.mkdir(exist_ok=True)
    (OUT / "rpgx_movement_lab.html").write_text(html, encoding="utf-8")
    print(f"build/rpgx_movement_lab.html  {len(html.encode('utf-8')) // 1024} KB")
    if offline:
        if not THREE_LOCAL.exists():
            sys.exit("vendor/three.min.js is missing (three.js r128)")
        assert html.count(THREE_CDN) == 1
        off = html.replace(THREE_CDN, "<script>" + _inline_js(THREE_LOCAL.read_text(encoding="utf-8")) + "</script>")
        (OUT / "RPGx_Lab_offline.html").write_text(off, encoding="utf-8")
        print(f"build/RPGx_Lab_offline.html  {len(off.encode('utf-8')) // 1024} KB")
    return OUT / "rpgx_movement_lab.html"


if __name__ == "__main__":
    build(offline="--offline" in sys.argv)
