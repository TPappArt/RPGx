"""Round 31 browser checks (owner, 2026-12-01: icons on the merchants; aggressive and passive foes; new building things in
Wood, Stone and Misc tabs; a campfire to cook meat at (food gives buffs); a bed to get up at after a fall, up to three):
  - a market: a badge over each trader near you (weapons, armour, tools), each its own;
  - a passive herd: walking among them they stay calm (yellow names); hit one and the herd fights back;
  - the build bar: Wood, Stone, Misc down its side, each with its pieces; a little house: walls, a floor on them, stairs,
    crenellations, a campfire, a bed, a torch, a banner, a table;
  - cooking: by a fire, G cooks the raw meat; eating it gives its buff;
  - falling with a home: a choice where to get up; Home 1 puts you by the bed;
  - phones (sideways and upright): the build bar's tabs and pieces on the screen. No page errors.

    python3 tools/web_preview/check_round31.py   (after build.py; screenshots in build/r31; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r31'; OUT.mkdir(parents=True, exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def start(b, args, path='melee'):
    ctx = await b.new_context(**args)
    page = await ctx.new_page()
    await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto('file://' + str(PAGE) + '#test'); await page.wait_for_timeout(3200)
    click = page.tap if args.get('has_touch') else page.click
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click(f'#pp-cards [data-path={path}]'); await click('#pp-begin')
    await page.wait_for_timeout(1800)
    await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(900)
    for _ in range(3):
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
        await page.wait_for_timeout(300)
    return ctx, page, errs

async def lab(page, id, wait=2500):
    await page.evaluate(f"document.getElementById('{id}').click()"); await page.wait_for_timeout(wait)

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx, page, errs = await start(b, {'viewport': {'width': 1280, 'height': 800}})
        R = lambda js: page.evaluate(js)
        # ---- the market's badges
        await lab(page, 'lab31-town', 3500)
        bd = await R("window.__rpgx.badges()")
        roles = sorted(set(x['role'] for x in bd))
        check(len(bd) >= 3 and {'weapons', 'tools'} <= set(roles) and ('armour' in roles or 'smith' in roles) and all(x['up'] > 2.4 for x in bd),
              f"a market: a badge over each trader, by what they sell ({[(x['name'], x['role']) for x in bd][:4]})")
        await page.screenshot(path=str(OUT / 'market.png'))
        # ---- the build bar and a little house (on flat ground by the dig camp's road: a known open field)
        await R("window.__rpgx.teleport(60, -60)"); await page.wait_for_timeout(2500)
        await lab(page, 'lab31-kit', 400)
        await page.keyboard.press('KeyB'); await page.wait_for_timeout(500)
        tabs = await R("window.__rpgx.buildTabs()")
        check(len(tabs['tabs']) >= 3 and tabs['open'] in ('wood', 'stone', 'misc', 'metal', 'home') and len(tabs['pieces']) >= 8, f"the build bar: Wood, Stone, Misc down the side ({tabs['tabs']}; {tabs['pieces'][:4]}...)")
        await page.keyboard.press('KeyR'); await page.wait_for_timeout(300)
        tabs2 = await R("window.__rpgx.buildTabs()")
        check(tabs2['open'] != tabs['open'] and tabs2['pieces'] != tabs['pieces'], f"R opens the next kind ({tabs['open']} -> {tabs2['open']}: {tabs2['pieces'][:3]})")
        await page.screenshot(path=str(OUT / 'buildbar.png'))
        # a little house on the square (64..66, -60..-58): four walls, a floor on them, crenellations, stairs beside it;
        # out front a campfire, a bed, a torch, a table, a banner, a ground tile
        import math
        steps = [('wood_wall', 65, -61.6, 0), ('wood_wall', 65, -55.4, math.pi), ('stone_wall', 62.4, -59, math.pi / 2), ('wood_window', 67.6, -59, -math.pi / 2),
                 ('wood_floor', 65, -61.6, 0), ('crenellations', 65, -61.6, 0), ('wood_stairs', 69, -62, 0),
                 ('campfire', 60, -66, 0), ('bed', 56, -66, 0), ('torch', 63, -66, 0), ('table', 52, -66, 0), ('banner', 49, -66, 0), ('stone_tile', 45, -66, 0)]
        made, why = [], []
        for type_, x, z, yaw in steps:
            await R(f"window.__rpgx.teleport({x}, {z}, {yaw})"); await page.wait_for_timeout(350)
            r = await R(f"window.__rpgx.tryBuild('{type_}')")
            if r['why']: why.append((type_, r['why'])); continue
            n = await R("window.__rpgx.buildNow()")
            if n: made.append(type_)
            else: why.append((type_, 'not placed'))
        check(len(made) == len(steps), f"a little house and its yard: {len(made)} of {len(steps)} pieces ({why[:3]})")
        pcs = await R("window.__rpgx.pieces()")
        fl = next((x for x in pcs if x['type'] == 'wood_floor'), None); wl = next((x for x in pcs if x['type'] == 'wood_wall'), None)
        check(fl and wl and abs(fl['y'] - (wl['y'] + 2.6)) < 0.01, f"the floor rests on the walls' top ({fl and fl['y']}, walls from {wl and wl['y']})")
        await page.keyboard.press('KeyB'); await page.wait_for_timeout(300)
        await R("window.__rpgx.teleport(58, -75, 0.4)"); await page.wait_for_timeout(1800)
        await page.screenshot(path=str(OUT / 'house.png'))
        # cooking at your own campfire
        await lab(page, 'lab31-meat', 300)
        await R("window.__rpgx.teleport(60, -65.6, 0)"); await page.wait_for_timeout(900)
        near = await R("window.__rpgx.fire()")
        raw0 = await R("window.__rpgx.count('raw_meat')")
        await page.keyboard.press('KeyG'); await page.wait_for_timeout(500)
        cooked = await R("[window.__rpgx.count('raw_meat'), window.__rpgx.count('roast_meat'), window.__rpgx.count('drake_steak')]")
        check(near and raw0 >= 5 and cooked[0] == 0 and cooked[1] >= 5 and cooked[2] >= 5, f"by your campfire, G cooks all the raw meat ({raw0} raw -> {cooked})")
        await R("window.__rpgx.eat('drake_steak')"); await page.wait_for_timeout(300)
        fed = await R("window.__rpgx.fed()")
        buff = await R("!!document.querySelector('#buffs .buff.fed')")
        check(fed and fed['effect'] == 'fire' and fed['left'] > 500 and buff, f"eating the steak: its buff, shown by your potions ({fed})")
        await page.screenshot(path=str(OUT / 'cooked.png'))
        # homes: the bed you built is Home 1; fall, and choose it
        homes = await R("window.__rpgx.homes()")
        await R("window.__rpgx.teleport(140, -40, 0)"); await page.wait_for_timeout(1500)
        await lab(page, 'lab31-fall', 2200)
        f = await R("window.__rpgx.fallen()")
        check(bool(homes) and f['shown'] and f['dead'] and f['hold'] and any(r.startswith('Home 1') for r in f['rows']) and f['rows'][0].startswith('Here'),
              f"you fall with a home: where to get up ({f['rows']})")
        await page.screenshot(path=str(OUT / 'fallen.png'))
        await page.wait_for_timeout(3500)
        still = await R("window.__rpgx.fallen()")
        check(still['dead'], 'and you stay down until you choose')
        await R("[...document.querySelectorAll('#fallen-list .fallen-row')].find((b) => b.textContent.startsWith('Home 1')).click()"); await page.wait_for_timeout(2500)
        w = await R("window.__rpgx.where()")
        bed = homes[0] if homes else {'x': 0, 'z': 0}
        check(not (await R("window.__rpgx.fallen()"))['dead'] and abs(w['x'] - bed['x']) < 3 and abs(w['z'] - bed['z']) < 3, f"Home 1: you get up by your bed ({round(w['x'],1)}, {round(w['z'],1)} by {bed})")
        # ---- a passive herd
        await lab(page, 'lab31-passive', 3500)
        for _ in range(6):
            await page.wait_for_timeout(500)
            t = await R("window.__rpgx.temper()")
            if any(x['id'] == 'mossback' for x in t): break
        moss = [x for x in t if x['id'] == 'mossback']
        await page.keyboard.down('KeyW'); await page.wait_for_timeout(1600); await page.keyboard.up('KeyW')
        t2 = [x for x in await R("window.__rpgx.temper()") if x['id'] == 'mossback']
        check(moss and all(x['calm'] and x['state'] != 'hostile' for x in t2), f"walking among passive Mossbacks: they stay calm ({[(x['d'], x['state']) for x in t2][:4]})")
        names = await R("[...document.querySelectorAll('.nameplate.passive')].length")
        await page.screenshot(path=str(OUT / 'passive.png'))
        await R("window.__rpgx.hitNearest('mossback')"); await page.wait_for_timeout(600)
        t3 = [x for x in await R("window.__rpgx.temper()") if x['id'] == 'mossback']
        check(any(x['state'] == 'hostile' for x in t3) and sum(1 for x in t3 if x['state'] == 'hostile') >= min(2, len(t3)), f"hit one and the herd fights back ({[(x['d'], x['state']) for x in t3][:4]}); {names} yellow names before")
        check(not errs, f'no page errors ({errs[:2]})')
        await ctx.close()
        for name, args in [('phone_sideways', {'viewport': {'width': 780, 'height': 360}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True}),
                           ('phone_upright', {'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True})]:
            ctx, page, errs = await start(b, args)
            await page.evaluate("window.__rpgx.teleport(60, -60, 0)"); await page.wait_for_timeout(2000)
            await lab(page, 'lab31-kit', 400)
            await page.evaluate("document.getElementById('build-btn').click()"); await page.wait_for_timeout(600)
            g = await page.evaluate("""(() => { const R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
              const tabs = [...document.querySelectorAll('#build-tabs .btab')].map(R), bar = R(document.getElementById('buildbar')), pcs = [...document.querySelectorAll('#build-pieces .bp')].map(R);
              const inside = (o) => o.l >= -0.5 && o.t >= -0.5 && o.r <= innerWidth + 0.5 && o.b <= innerHeight + 0.5;
              return { n: tabs.length, tabsIn: tabs.every(inside), barIn: inside(bar), pcs: pcs.length, firstIn: !!pcs.length && inside(pcs[0]) }; })()""")
            check(g['n'] >= 3 and g['tabsIn'] and g['barIn'] and g['pcs'] >= 8 and g['firstIn'], f'{name}: the build bar with its three tabs on the screen ({g})')
            await page.evaluate("document.querySelectorAll('#build-tabs .btab')[2].click()"); await page.wait_for_timeout(300)
            await page.screenshot(path=str(OUT / f'{name}_build.png'))
            check(not errs, f'{name}: no page errors ({errs[:2]})')
            await ctx.close()
        await b.close()

asyncio.run(run())
if fails: print(f'\n{len(fails)} FAILED'); sys.exit(1)
print('\nall passed')
