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


def _b64(path):
    import base64
    return base64.b64encode(pathlib.Path(path).read_bytes()).decode()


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
    # (round 27) the fonts and the pictures (art/*.webp, *.png) go inside the page as data
    FONTS = [("Cinzel", "cinzel.woff", "400 900"), ("Grenze", "grenze-700.woff", "400 900"), ("Barlow Semi Condensed", "barlow-500.woff", "500"),
             ("Barlow Semi Condensed", "barlow-600.woff", "600"), ("Barlow Semi Condensed", "barlow-700.woff", "700"),
             ("JetBrains Mono", "mono-500.woff", "500")]
    faces = "".join(f'@font-face{{font-family:"{fam}";src:url(data:font/woff;base64,{_b64(HERE / "fonts" / f)}) format("woff");'
                    f'font-weight:{w};font-style:normal;font-display:block}}' for fam, f, w in FONTS)
    html = html.replace("<style data-fonts></style>", "<style>" + faces + "</style>")
    html = re.sub(r'src="(art/[\w.-]+\.(webp|png))"', lambda m: f'src="data:image/{m.group(2)};base64,{_b64(HERE / m.group(1))}"', html)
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
