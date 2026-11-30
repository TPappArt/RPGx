"""Round 27 (owner, 2026-11-30: "we need a game name and a logo. ispired from new games wow combined with mu and gta"):
the game's logo and app icon, drawn as SVG and photographed by the browser.

    python3 tools/web_preview/art/make_logo.py

The name (a proposal): WAKELANDS, The Returning Kingdom. Change NAME / TAG below and run it again: logo.webp (the page),
logo.png (a full-size copy for documents), icon-<size>.png (the Android app's icon, 48 to 512).
The look: carved gold capitals with a bevel and a dark rim (WoW's and MU's metal logos), a ring of the Ancients' marks
with a door ajar and a light behind it, a small crown (the Returning Kingdom), and glints (MU).
"""
import asyncio, base64, pathlib, sys
from PIL import Image
from playwright.async_api import async_playwright

NAME, TAG = 'WAKELANDS', 'THE RETURNING KINGDOM'
HERE = pathlib.Path(__file__).resolve().parent
FONT = base64.b64encode((HERE.parent / 'fonts' / 'cinzel.woff').read_bytes()).decode()

DEFS = """
<defs>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff6cf"/><stop offset="0.18" stop-color="#ffd981"/><stop offset="0.47" stop-color="#d49c45"/>
    <stop offset="0.5" stop-color="#8d5a1d"/><stop offset="0.62" stop-color="#b8802f"/><stop offset="0.86" stop-color="#f3c76d"/>
    <stop offset="1" stop-color="#ffe7a6"/>
  </linearGradient>
  <linearGradient id="goldSoft" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffe9b0"/><stop offset="0.5" stop-color="#d9a24e"/><stop offset="1" stop-color="#9c6524"/>
  </linearGradient>
  <linearGradient id="lit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffeab0"/><stop offset="1" stop-color="#d9a04a"/></linearGradient>
  <linearGradient id="shade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a86f27"/><stop offset="1" stop-color="#5e3810"/></linearGradient>
  <radialGradient id="rune" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e9fffb"/><stop offset="0.35" stop-color="#6ff2e0"/><stop offset="1" stop-color="#1aa79a" stop-opacity="0"/></radialGradient>
  <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3536"/><stop offset="1" stop-color="#0a1517"/></linearGradient>
  <filter id="bevel" x="-10%" y="-20%" width="120%" height="140%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="b"/>
    <feSpecularLighting in="b" surfaceScale="5" specularConstant="0.9" specularExponent="22" lighting-color="#fff7da" result="s">
      <feDistantLight azimuth="235" elevation="48"/></feSpecularLighting>
    <feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/>
    <feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k1="0" k2="1" k3="0.85" k4="0"/>
  </filter>
  <filter id="glow" x="-20%" y="-40%" width="140%" height="180%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="14" result="g"/>
    <feFlood flood-color="#3fd9c8" flood-opacity="0.42"/><feComposite in2="g" operator="in" result="tg"/>
    <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="g2"/>
    <feFlood flood-color="#000" flood-opacity="0.75"/><feComposite in2="g2" operator="in" result="sh"/>
    <feMerge><feMergeNode in="tg"/><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="soft"><feGaussianBlur stdDeviation="3"/></filter>
  <symbol id="glint" viewBox="-10 -10 20 20"><path d="M0-10L1.4-1.4 10 0 1.4 1.4 0 10-1.4 1.4-10 0-1.4-1.4z" fill="#fffbe8"/><circle r="2.2" fill="#fff"/></symbol>
</defs>"""

# the sigil: a ring of the Ancients' marks, a door ajar with light behind it, a small crown over the ring
def sigil(cx, cy, s, glow=True):
    out = [f'<g transform="translate({cx} {cy}) scale({s})">']
    if glow:
        out.append('<circle r="70" fill="url(#rune)" opacity="0.55"/>')
    # the crown
    out.append('<path d="M-34-58 L-36-82 -19-70 0-94 19-70 36-82 34-58 Z" fill="url(#gold)" stroke="#2a1606" stroke-width="3" stroke-linejoin="round"/>')
    out.append('<path d="M0-94 L19-70 36-82 34-58 0-58 Z" fill="#000" opacity="0.18"/>')
    for x, y in [(-36, -84), (0, -97), (36, -84)]:
        out.append(f'<path d="M{x} {y - 5} l4 5 -4 5 -4 -5z" fill="#7ff5e6" stroke="#2a1606" stroke-width="1.5"/>')
    # the ring: faceted, an outer and an inner edge, twelve marks
    out.append('<circle r="56" fill="none" stroke="#2a1606" stroke-width="18"/>')
    out.append('<circle r="56" fill="none" stroke="url(#gold)" stroke-width="12"/>')
    out.append('<circle r="56" fill="none" stroke="#fff3c8" stroke-width="1.6" stroke-dasharray="44 132" transform="rotate(200)" opacity="0.85"/>')
    import math
    for k in range(12):
        a = k * math.pi / 6
        x, y = math.sin(a) * 56, -math.cos(a) * 56
        out.append(f'<path d="M0-5 L3.6 0 0 5 -3.6 0Z" transform="translate({x:.1f} {y:.1f}) rotate({k * 30})" fill="{"#7ff5e6" if k % 3 == 0 else "#2a1606"}"/>')
    # the door: a pointed arch, its two leaves a little apart, light in the gap
    out.append('<path d="M-30 40 L-30 0 L-22-22 L0-44 L22-22 L30 0 L30 40 Z" fill="#0b1a1b" stroke="#2a1606" stroke-width="4" stroke-linejoin="round"/>')
    out.append('<path d="M-7 40 L-7-30 L0-38 L7-30 L7 40 Z" fill="url(#rune)"/>')
    out.append('<path d="M-1.6 40 L-1.6-32 L0-34 L1.6-32 L1.6 40 Z" fill="#effffc"/>')
    out.append('<path d="M-27 40 L-27 0 L-20-20 L-4-36 L-6 40 Z" fill="url(#lit)" stroke="#2a1606" stroke-width="2.5" stroke-linejoin="round"/>')
    out.append('<path d="M27 40 L27 0 L20-20 L4-36 L6 40 Z" fill="url(#shade)" stroke="#2a1606" stroke-width="2.5" stroke-linejoin="round"/>')
    out.append('<path d="M-8-44 L0-54 L8-44 L0-38 Z" fill="url(#gold)" stroke="#2a1606" stroke-width="2.5" stroke-linejoin="round"/>')
    out.append('<path d="M-34 40 L34 40 L28 50 L-28 50 Z" fill="url(#gold)" stroke="#2a1606" stroke-width="3" stroke-linejoin="round"/>')
    out.append('</g>')
    return ''.join(out)


def logo_svg():
    W, H = 1600, 640
    # the letters: one text, rimmed (a thick dark stroke under), gold with a bevel, a teal under-glow
    span = lambda: (f'<tspan font-size="252">{NAME[0]}</tspan>{NAME[1:-1]}<tspan font-size="252">{NAME[-1]}</tspan>')
    attrs = 'x="800" y="448" text-anchor="middle" font-family="Cinzel" font-weight="900" font-size="204" letter-spacing="8"'
    letters = (f'<text {attrs} paint-order="stroke" stroke="#160b03" stroke-width="24" stroke-linejoin="round" fill="#160b03">{span()}</text>'
               f'<text {attrs} fill="url(#gold)" filter="url(#bevel)">{span()}</text>')
    plate = ('<path d="M300 486 L1300 486 L1340 524 L1300 562 L300 562 L260 524 Z" fill="url(#plate)" stroke="#2a1606" stroke-width="5"/>'
             '<path d="M306 494 L1294 494 L1326 524 L1294 554 L306 554 L274 524 Z" fill="none" stroke="url(#goldSoft)" stroke-width="3"/>'
             '<path d="M246 524 l14-12 14 12-14 12z M1326 524 l14-12 14 12-14 12z" fill="url(#gold)" stroke="#2a1606" stroke-width="2.5"/>'
             f'<text x="800" y="537" text-anchor="middle" font-family="Cinzel" font-weight="700" font-size="36" letter-spacing="14" fill="url(#goldSoft)">{TAG}</text>')
    glints = ''.join(f'<use href="#glint" x="{x - s / 2}" y="{y - s / 2}" width="{s}" height="{s}" opacity="{o}"/>' for x, y, s, o in
                     [(300, 262, 46, 0.95), (1212, 270, 34, 0.9), (930, 458, 26, 0.8), (612, 300, 22, 0.7)])
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{DEFS}'
            f'<g filter="url(#glow)">{sigil(800, 186, 1.32)}{letters}</g>{plate}{glints}</svg>')


def icon_svg():
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">{DEFS}'
            '<radialGradient id="bg" cx="0.5" cy="0.42" r="0.7"><stop offset="0" stop-color="#1f4a4a"/><stop offset="0.6" stop-color="#0d2224"/><stop offset="1" stop-color="#050c0d"/></radialGradient>'
            '<path d="M60 8 H452 L504 60 V452 L452 504 H60 L8 452 V60 Z" fill="url(#bg)"/>'
            '<path d="M64 22 H448 L490 64 V448 L448 490 H64 L22 448 V64 Z" fill="none" stroke="url(#gold)" stroke-width="10"/>'
            '<path d="M70 36 H442 L476 70 V442 L442 476 H70 L36 442 V70 Z" fill="none" stroke="#e8b866" stroke-width="2" opacity="0.6"/>'
            f'<g filter="url(#glow)">{sigil(256, 286, 2.45)}</g>'
            '<use href="#glint" x="352" y="108" width="40" height="40" opacity="0.9"/></svg>')


async def shoot(svg, w, h, out):
    html = (f'<html><head><style>@font-face{{font-family:Cinzel;src:url(data:font/woff;base64,{FONT}) format("woff");font-weight:400 900}}'
            f'html,body{{margin:0;background:transparent}}</style></head><body>{svg}</body></html>')
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': w, 'height': h})
        await pg.set_content(html)
        await pg.evaluate('document.fonts.ready')
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(out), omit_background=True, clip={'x': 0, 'y': 0, 'width': w, 'height': h})
        await b.close()


async def main():
    await shoot(logo_svg(), 1600, 640, HERE / 'logo.png')
    im = Image.open(HERE / 'logo.png').convert('RGBA')
    bb = im.getbbox(); im = im.crop((max(0, bb[0] - 8), max(0, bb[1] - 8), min(im.width, bb[2] + 8), min(im.height, bb[3] + 8)))
    im.save(HERE / 'logo.png')
    im.resize((im.width * 1000 // im.width, im.height * 1000 // im.width), Image.LANCZOS).save(HERE / 'logo.webp', 'WEBP', quality=88, method=6)
    await shoot(icon_svg(), 512, 512, HERE / 'icon-512.png')
    ic = Image.open(HERE / 'icon-512.png').convert('RGBA')
    for s in (48, 72, 96, 144, 192):
        ic.resize((s, s), Image.LANCZOS).save(HERE / f'icon-{s}.png')
    for f in ['logo.webp', 'logo.png', 'icon-512.png']:
        print(f, (HERE / f).stat().st_size // 1024, 'KB')

asyncio.run(main())
