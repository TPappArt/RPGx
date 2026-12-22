"""Round 43 browser checks (owner, 2026-12-22: "can we use a shader like this in the whole game ... make it light on the
phone", "lets use soft"): the painted look.
  - on by default, at Soft; Settings → Game → Picture turns it off at once and it stays off after a reload;
  - the picture really changes with it, on the land and in a dungeon; every shader compiles; no problems, no page errors;
  - the tile of strokes is drawn quickly at the start.

    python3 tools/web_preview/check_round43.py   (after build.py; exit 1 on a failure)
"""
import asyncio, io, pathlib, sys
from PIL import Image, ImageChops, ImageStat
from playwright.async_api import async_playwright
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from check_round36 import start
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)

GRAB = """() => [0, 0, 0.6].map((v) => { window.RPGxPaint.u[0] = v; window.__rpgx.time43(1); return document.getElementById('view').toDataURL('image/png').split(',')[1]; })"""
async def differ(page):                                      # (all three in one go: nothing moves between them)
    import base64
    im = [Image.open(io.BytesIO(base64.b64decode(x))).convert('RGB') for x in await page.evaluate(GRAB)]
    d = lambda a, b: sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3
    return d(im[0], im[1]), d(im[1], im[2])

async def main():
    async with async_playwright() as p:
        for mode, args in [('desk', {'viewport': {'width': 1000, 'height': 640}}), ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
            ctx, page, errs = await start(b, args); shader = []
            page.on('console', lambda c: shader.append(c.text[:200]) if 'shader' in c.text.lower() and c.type == 'error' else None)
            R = page.evaluate
            s = await R("window.__rpgx.paint43()"); ms = await R("window.RPGxPaint.tileMs")
            check(s['setting'] and abs(s['u'][0] - 0.6) < 0.01, f"{mode}: on by default, at Soft ({s['u']})")
            check(ms < 1500, f"{mode}: the strokes are drawn in {ms} ms")
            await R("window.__rpgx.teleport(214, -108, 3.9)"); await page.wait_for_timeout(3000)
            same, land = await differ(page); check(land > 3 and land > same * 3, f"{mode}: the land is painted ({same:.1f} between two alike, {land:.1f} with the paint)")
            await R("window.__rpgx.den('buried_stair')"); await page.wait_for_timeout(4000)
            same, den = await differ(page); check(den > 1.5 and den > same * 3, f"{mode}: and a dungeon ({same:.1f}, {den:.1f})")
            await R("(() => { const c = document.getElementById('opt-painted'); c.checked = false; c.dispatchEvent(new Event('change')); })()")
            off = await R("window.__rpgx.paint43()"); check(off['u'][0] == 0 and not off['setting'], f"{mode}: the setting turns it off at once")
            await page.reload(); await page.wait_for_timeout(4000)
            again = await R("window.__rpgx.paint43()"); check(again['u'][0] == 0 and not (await R("document.getElementById('opt-painted').checked")), f"{mode}: and it stays off the next time")
            probs = await R("window.__rpgx.problemsLog()"); check(not probs and not errs and not shader, f"{mode}: no problems, every shader compiles ({probs[:2]}, {errs[:2]}, {shader[:2]})")
            await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails)); sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main())
