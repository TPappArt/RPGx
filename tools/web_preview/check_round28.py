"""Round 28 browser checks. 28a (owner, 2026-12-01): the region's name comes up small on a framed plate at the top, in
the strip between the minimap and your frame (and on an upright phone clear of the buttons and the quest list); on a
phone held sideways the quest list ends above Target, Dash and Jump, the menu sits between the minimap's ring and your
frame, and the bag has the whole height; the bag's item details come in parts (the price and what to do in a small line
at the foot); a dungeon's way out is offered at its portal and walking into the portal takes you out. No page errors.

    python3 tools/web_preview/check_round28.py   (after build.py; screenshots in build/r28; exit 1 on a failure)
"""
import asyncio, json, math, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r28'; OUT.mkdir(parents=True, exist_ok=True)
D = json.load(open(HERE / 'combat_data.json'))
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

RECT = "((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })"
def apart(a, b, pad=0):
    return a is None or b is None or a['r'] <= b['l'] + pad or b['r'] <= a['l'] + pad or a['b'] <= b['t'] + pad or b['b'] <= a['t'] + pad

async def page_for(b, ctx_args):
    ctx = await b.new_context(**ctx_args)
    page = await ctx.new_page()
    await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto('file://' + str(PAGE) + '#test'); await page.wait_for_timeout(3200)
    touch = ctx_args.get('has_touch')
    click = page.tap if touch else page.click
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click('#pp-cards [data-path=melee]'); await click('#pp-begin')
    await page.wait_for_timeout(1800)
    await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(900)
    for _ in range(3):
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
        await page.wait_for_timeout(300)
    return ctx, page, errs

async def zone(page):
    await page.evaluate("window.__rpgx.banner('zone')"); await page.wait_for_timeout(900)
    return await page.evaluate(f"""(() => {{ const R = {RECT}; const b = document.querySelector('#zone-name');
      return {{ plate: R('#zone-banner .zb-plate'), nav: R('.minimap'), rail: R('.rail'), me: R('.me-frame'), quests: R('#quest-tracker'),
        size: parseFloat(getComputedStyle(b).fontSize), frame: getComputedStyle(document.querySelector('#zone-banner .zb-plate')).borderImageSource }}; }})()""")

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        # ---- a computer
        ctx, page, errs = await page_for(b, {'viewport': {'width': 1280, 'height': 760}})
        z = await zone(page)
        check(z['plate'] and apart(z['plate'], z['nav']) and apart(z['plate'], z['me']) and z['plate']['t'] < 60,
              f"a region's name comes up at the top, between the minimap and your frame ({z['plate']})")
        check(z['size'] <= 20 and 'svg' in z['frame'], f"... small ({z['size']} px) and on a framed plate")
        await page.screenshot(path=str(OUT / 'zone_desk.png'))
        await page.evaluate("window.__rpgx.give({ id: 'staff', r: 'orange', leg: 'cinderwake', u: 2 })")
        await page.evaluate("document.querySelector('.me-face').click()"); await page.wait_for_timeout(600)
        await page.hover('#bag .grid .tile:nth-child(2)'); await page.evaluate("(() => { const t = [...document.querySelectorAll('#bag .grid .tile')].find((x) => /Cinderwake/.test(x.textContent)); t.dispatchEvent(new MouseEvent('mouseenter')); })()")
        await page.wait_for_timeout(400)
        det = await page.evaluate("(() => { const d = document.getElementById('item-detail'); return { foot: !!d.querySelector('.foot'), desc: !!d.querySelector('.desc'), stats: !!d.querySelector('.wstats'), size: parseFloat(getComputedStyle(d).fontSize), text: d.querySelector('.foot') ? d.querySelector('.foot').textContent : '' }; })()")
        check(det['foot'] and det['desc'] and det['stats'] and det['size'] <= 13,
              f"the bag's item details come in parts, smaller ({det['size']} px; foot: {det['text'][:40]})")
        await page.screenshot(path=str(OUT / 'bag_desk.png'))
        await page.evaluate("document.querySelector('[data-close=bag]') && document.querySelector('[data-close=bag]').click()")
        # a dungeon's way out
        dd = D['dungeons']['sandscar_den']; o = dd['origin']; e = dd['exits'][0]
        await page.evaluate("window.__rpgx.den('sandscar_den')"); await page.wait_for_timeout(5000)
        yaw = math.atan2(e['end'][0] - e['pos'][0], e['end'][2] - e['pos'][2])
        await page.evaluate(f"window.__rpgx.put({o[0] + e['pos'][0]}, {o[1] + 0.2}, {o[2] + e['pos'][2]}, {yaw})"); await page.wait_for_timeout(700)
        mouth = await page.evaluate("({ btn: !document.getElementById('interact').hidden, den: window.__rpgx.where().den })")
        check(mouth['den'] == 'sandscar_den' and not mouth['btn'], "in a dungeon, no Leave button at the passage's mouth, away from the portal")
        await page.keyboard.down('w'); seen = False; out = False
        for _ in range(45):
            await page.wait_for_timeout(150)
            s = await page.evaluate("({ btn: !document.getElementById('interact').hidden && /Leave/.test(document.getElementById('interact').textContent), travel: !document.getElementById('travel').hidden })")
            seen = seen or s['btn']
            if s['travel']: out = True; break
        await page.keyboard.up('w'); await page.wait_for_timeout(4500)
        left = await page.evaluate("window.__rpgx.where().den")
        check(seen, "... the Leave button comes up at the portal")
        check(out and left is None, "... and walking into the portal takes you out")
        check(not errs, f'no page errors on a computer ({errs[:2]})')
        await ctx.close()
        # ---- a phone held sideways, then upright
        for name, args in [('phone', {'viewport': {'width': 780, 'height': 360}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True}),
                           ('upright', {'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True})]:
            ctx, page, errs = await page_for(b, args)
            await page.evaluate("['thinning_the_pack', 'fq_jory_1', 'bounty_dig_hunter', 'bounty_dig_watch'].forEach((q) => window.__rpgx.acceptQuest(q))")
            await page.wait_for_timeout(1200)
            q = await page.evaluate(f"""(() => {{ const R = {RECT}; const t = R('#quest-tracker');
              const btns = [...document.querySelectorAll('#touch .tbtn, #touch .t-abil')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect())
                .filter((r) => r.width && r.bottom > t.t && r.right >= t.l && r.left <= t.r);
              return {{ t, top: btns.length ? Math.min(...btns.map((r) => r.top)) : null }}; }})()""")
            check(q['top'] is None or q['t']['b'] <= q['top'] + 1, f"{name}: the quest list (4 quests) ends above the buttons under it ({round(q['t']['b'])} / {q['top'] and round(q['top'])})")
            await page.screenshot(path=str(OUT / f'{name}_quests.png'))
            z = await zone(page)
            check(z['plate'] and apart(z['plate'], z['nav']) and apart(z['plate'], z['me']) and apart(z['plate'], z['rail']) and apart(z['plate'], z['quests']),
                  f"{name}: the region's plate clears the minimap, the buttons, your frame and the quest list ({z['plate'] and {k: round(v) for k, v in z['plate'].items()}})")
            await page.screenshot(path=str(OUT / f'{name}_zone.png'))
            await page.wait_for_timeout(5000)
            if name == 'phone':
                await page.evaluate("document.getElementById('menu-btn').click()"); await page.wait_for_timeout(600)
                m = await page.evaluate(f"(() => {{ const R = {RECT}; return {{ menu: R('#settings'), nav: R('.minimap'), me: R('.me-frame') }}; }})()")
                check(m['menu'] and apart(m['menu'], m['nav']) and apart(m['menu'], m['me']), f"{name}: the menu sits between the minimap's ring and your frame ({m['menu'] and round(m['menu']['l'])}-{m['menu'] and round(m['menu']['r'])})")
                await page.screenshot(path=str(OUT / f'{name}_menu.png'))
                await page.evaluate("document.querySelector('[data-close=settings]').click()"); await page.wait_for_timeout(400)
                await page.evaluate("document.querySelector('.me-face').click()"); await page.wait_for_timeout(600)
                bg = await page.evaluate(f"(() => {{ const R = {RECT}; return R('#bag'); }})()")
                check(bg and bg['t'] <= 12 and bg['b'] >= 360 - 12, f"{name}: the bag has the whole height ({bg and round(bg['t'])} to {bg and round(bg['b'])})")
            check(not errs, f'{name}: no page errors ({errs[:2]})')
            await ctx.close()
        await b.close()

asyncio.run(run())
if fails: print(f'\n{len(fails)} FAILED'); sys.exit(1)
print('\nall passed')
