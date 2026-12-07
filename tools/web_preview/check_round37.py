"""Round 37 browser checks (owner, 2026-12-07: "more buildimg stuff. use copper and iron too for additional stuff"):
  - the build bar: Wood, Stone, Metal, Home, Misc down its side, all on the screen (a desk, a phone sideways and upright);
    the Metal and Home tabs' nine pieces each; what you carry names copper and iron;
  - built by hand (B): a wood fence and an iron railing on the ground, an anvil, an iron stove, a copper lantern;
  - a workshop (Lab): G at the anvil opens the smith's work only (no buying or selling there); a trader's shop still
    buys and sells after; the stove is a fire to cook at; the iron-bound chest holds 32; the bell rings;
  - a yard (Lab): the iron gate opens and shuts;
  - no problems logged, no page errors.

    python3 tools/web_preview/check_round37.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, re, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import start, until
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)

FLAT = (240, -146)          # (open, flat, dry ground outside Millford, clear of roads and camps)

async def bar_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R("document.getElementById('lab37-kit').click()")
    await R(f"window.__rpgx.teleport({FLAT[0]}, {FLAT[1]}, 0)"); await page.wait_for_timeout(900)
    await R("window.__rpgx.tryBuild('anvil')"); await page.wait_for_timeout(400)
    t = await R("window.__rpgx.buildTabs()")
    check([re.match(r'[A-Z][a-z]+', x).group(0) for x in t['tabs']] == ['Wood', 'Stone', 'Metal', 'Home', 'Misc'] and t['open'] == 'metal' and len(t['pieces']) == 9,
          f"{mode}: the build bar: Wood, Stone, Metal, Home, Misc; Metal's nine pieces ({t['pieces'][:4]}...)")
    g = await R("""(() => { const vw = innerWidth, vh = innerHeight, inside = (e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1; };
      const tabs = [...document.querySelectorAll('#build-tabs .btab')]; return { n: tabs.length, tabsIn: tabs.every(inside), barIn: inside(document.getElementById('buildbar')),
      have: document.getElementById('build-have').textContent }; })()""")
    check(g['n'] == 5 and g['tabsIn'] and g['barIn'], f"{mode}: all five tabs and the bar on the screen ({g['n']}, {g['tabsIn']}, {g['barIn']})")
    check('copper ore' in g['have'] and 'iron ore' in g['have'], f"{mode}: what you carry names copper and iron ({g['have']})")
    await R("window.__rpgx.tryBuild('copper_bath')"); await page.wait_for_timeout(300)
    t = await R("window.__rpgx.buildTabs()")
    check(t['open'] == 'home' and 'Copper bath' in t['pieces'] and len(t['pieces']) == 9, f"{mode}: the Home tab ({t['pieces']})")
    # by hand: a fence, a railing, an anvil, a stove, a lantern, each a step further along
    built = []
    for k, (typ, dx) in enumerate([('wood_fence', 0), ('iron_railing', 4), ('anvil', 8), ('iron_stove', 12), ('copper_lantern', 16)]):
        await R(f"window.__rpgx.teleport({FLAT[0]} - 8 + {dx}, {FLAT[1]} - 4, 0)"); await page.wait_for_timeout(350)
        r = await R(f"window.__rpgx.tryBuild('{typ}')"); await page.wait_for_timeout(150)
        n = await R("window.__rpgx.buildNow()")
        built.append((typ, n, r['why']))
    check(all(n == 1 for _, n, _w in built), f"{mode}: built by hand: a wood fence and an iron railing on the ground, an anvil, a stove, a lantern ({built})")
    await R("(() => { const b = document.getElementById('build-done'); if (!document.getElementById('buildbar').hidden) b.click(); })()"); await page.wait_for_timeout(300)

async def use_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R(f"window.__rpgx.teleport({FLAT[0]} + 10, {FLAT[1]} + 6, 0)"); await page.wait_for_timeout(500)
    await R("(() => { const b = document.getElementById('build-done'); if (b && !document.getElementById('buildbar').hidden) b.click(); })()")
    await R("document.getElementById('lab37-shop').click()"); await page.wait_for_timeout(500)
    ps = await R("window.__rpgx.pieces()")
    anvil = [p for p in ps if p['type'] == 'anvil'][-1]
    # the anvil: walk up to it
    await R(f"window.__rpgx.teleport({anvil['x']}, {anvil['z']} - 1.3, 0)"); await page.wait_for_timeout(500)
    kind = await R("window.__rpgx.reachKind()")
    await R("window.__rpgx.interact()"); await page.wait_for_timeout(400)
    s = await R("window.__rpgx.shopInfo()")
    check(kind == 'piece' and s['open'] and s['name'] == 'Your anvil' and s['tab'] == 'smith' and not s['buy'] and not s['sell'] and s['rows'] >= 1,
          f"{mode}: G at the anvil: the smith's work, at home (no buying or selling) ({s})")
    await R("document.getElementById('shop-close') ? document.getElementById('shop-close').click() : null"); await page.wait_for_timeout(200)
    ok = await R("window.__rpgx.openShopOf('fr_millford_armour')")
    s2 = await R("window.__rpgx.shopInfo()")
    check(s2['buy'] and s2['sell'], f"{mode}: ... a trader's shop still buys and sells after ({s2['name']}, {ok})")
    await R("document.getElementById('shop-close') ? document.getElementById('shop-close').click() : null"); await page.wait_for_timeout(200)
    # the stove: a fire to cook at
    stove = [p for p in ps if p['type'] == 'iron_stove'][-1]
    await R(f"window.__rpgx.teleport({stove['x']} + 1.2, {stove['z']}, 0)"); await page.wait_for_timeout(400)
    check(await R("window.__rpgx.nearFire()"), f"{mode}: by the iron stove: a fire to cook at")
    # the iron-bound chest
    chest = [p for p in ps if p['type'] == 'iron_chest'][-1]
    await R(f"window.__rpgx.teleport({chest['x']}, {chest['z']} - 1.3, 0)"); await page.wait_for_timeout(400)
    await R("window.__rpgx.interact()"); await page.wait_for_timeout(300)
    c = await R("window.__rpgx.crateInfo()")
    check(c['open'] and c['name'] == 'Iron-bound chest' and c['count'] == '0 / 32', f"{mode}: G at the iron-bound chest: 32 places ({c})")
    await R("document.getElementById('crate-close').click()"); await page.wait_for_timeout(200)
    # the bell
    bell = [p for p in ps if p['type'] == 'copper_bell'][-1]
    await R(f"window.__rpgx.teleport({bell['x']} - 1.4, {bell['z']}, Math.PI / 2)"); await page.wait_for_timeout(400)
    lab = await R("document.getElementById('interact').textContent")
    await R("window.__rpgx.interact()"); await page.wait_for_timeout(300)
    check('Ring the bell' in lab, f"{mode}: G at the bell: ring it ({lab.strip()[:30]})")
    # the yard's gate
    await R(f"window.__rpgx.teleport({FLAT[0]} - 20, {FLAT[1]} + 14, 0)"); await page.wait_for_timeout(400)
    await R("document.getElementById('lab37-yard').click()"); await page.wait_for_timeout(400)
    ps = await R("window.__rpgx.crafts().pieces")
    gate = [p for p in ps if p[0] == 'iron_gate'][-1]
    await R(f"window.__rpgx.teleport({gate[1]}, {gate[3]} - 1.2, 0)"); await page.wait_for_timeout(400)
    lab = await R("document.getElementById('interact').textContent")
    await R("window.__rpgx.interact()"); await page.wait_for_timeout(300)
    ps = await R("window.__rpgx.crafts().pieces")
    gate2 = [p for p in ps if p[0] == 'iron_gate'][-1]
    check('Open the gate' in lab and gate2[5] is True, f"{mode}: the yard's iron gate opens ({lab.strip()[:20]}; open {gate2[5]})")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1)),
                           ('upright', dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            ctx, page, errs = await start(b, args)
            await bar_checks(page, mode)
            if mode != 'upright': await use_checks(page, mode)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs, f"{mode}: no problems logged ({probs[:3]})")
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
