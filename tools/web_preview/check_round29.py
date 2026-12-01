"""Round 29 browser checks (owner, 2026-12-01: "furry weight finishers sounds good what about rangers?"): each path's bar
under your life (Fury red, Focus green, Arcana blue) fills in a fight; a staggered foe shows the Finish button and a
marker over it; F (or a tap on a phone) finishes it: it falls, and you get health back. On a phone held sideways the
Finish button is on the screen, clear of the touch buttons. No page errors.

    python3 tools/web_preview/check_round29.py   (after build.py; screenshots in build/r29; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r29'; OUT.mkdir(parents=True, exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def start(b, args, path):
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

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for path, name, colour in [('melee', 'Fury', 'rgb(224, 80, 58)'), ('ranged', 'Focus', 'rgb(111, 211, 95)'), ('magic', 'Arcana', 'rgb(90, 168, 255)')]:
            ctx, page, errs = await start(b, {'viewport': {'width': 1100, 'height': 680}}, path)
            bar = await page.evaluate("(() => { const b = document.getElementById('res-bar'); return { on: !b.hidden, text: document.getElementById('res-text').textContent, colour: getComputedStyle(b).getPropertyValue('--res').trim() }; })()")
            check(bar['on'] and bar['text'].startswith(name), f"{path}: {name} under your life ({bar['text']}, {bar['colour']})")
            await page.evaluate("window.__rpgx.teleport(-30, 40)"); await page.wait_for_timeout(1500)
            await page.evaluate("document.getElementById('lab29-foes').click()"); await page.wait_for_timeout(300)
            r0 = (await page.evaluate("window.__rpgx.res()"))['res']
            for _ in range(10):
                await page.wait_for_timeout(500)
                if (await page.evaluate("window.__rpgx.res()"))['res'] > r0: break
            r1 = (await page.evaluate("window.__rpgx.res()"))['res']
            check(r1 > r0, f"{path}: it fills as you fight ({r0} -> {r1})")
            await page.evaluate("window.__rpgx.stagger(20)"); await page.wait_for_timeout(400)
            f = await page.evaluate("({ btn: !document.getElementById('finish-btn').hidden, frame: (document.getElementById('target-extra') || {}).textContent || '' })")
            check(f['btn'] and 'Staggered' in f['frame'], f"{path}: a staggered foe: the Finish button, and the target frame says so ({f['frame']})")
            await page.screenshot(path=str(OUT / f'{path}_stagger.png'))
            hp0 = (await page.evaluate("window.__rpgx.hp()"))['hp']
            await page.keyboard.press('KeyF')
            dead = False
            for _ in range(12):
                await page.wait_for_timeout(250)
                foe = await page.evaluate("window.__rpgx.foe()")
                if not foe or foe['dead'] or not foe['staggered']: dead = True; break
            hp1 = (await page.evaluate("window.__rpgx.hp()"))['hp']
            check(dead and hp1 > hp0 - 40, f"{path}: F finishes it, and you get health back ({hp0} -> {hp1})")
            await page.screenshot(path=str(OUT / f'{path}_finish.png'))
            check(not errs, f'{path}: no page errors ({errs[:2]})')
            await ctx.close()
        # a phone held sideways: the Finish button on the screen, clear of the touch buttons; a tap finishes
        ctx, page, errs = await start(b, {'viewport': {'width': 780, 'height': 360}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True}, 'ranged')
        await page.evaluate("window.__rpgx.teleport(-30, 40)"); await page.wait_for_timeout(1500)
        await page.evaluate("document.getElementById('lab29-foes').click()"); await page.wait_for_timeout(1500)
        await page.evaluate("window.__rpgx.stagger(20)"); await page.wait_for_timeout(500)
        g = await page.evaluate("""(() => { const R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
          const f = R(document.getElementById('finish-btn'));
          const hit = [...document.querySelectorAll('#touch .tbtn, #touch .t-abil, .me-frame, #quest-tracker')].filter((e) => e.getClientRects().length).map(R)
            .some((o) => !(f.r <= o.l || o.r <= f.l || f.b <= o.t || o.b <= f.t));
          return { f, hit, w: innerWidth, h: innerHeight, on: !document.getElementById('finish-btn').hidden }; })()""")
        check(g['on'] and g['f']['l'] >= 0 and g['f']['r'] <= g['w'] and g['f']['b'] <= g['h'] and not g['hit'],
              f"phone: the Finish button is on the screen, clear of the buttons ({[round(v) for v in g['f'].values()]})")
        await page.screenshot(path=str(OUT / 'phone_stagger.png'))
        box = g['f']
        await page.touchscreen.tap((box['l'] + box['r']) / 2, (box['t'] + box['b']) / 2)
        done = False
        for _ in range(12):
            await page.wait_for_timeout(250)
            foe = await page.evaluate("window.__rpgx.foe()")
            if not foe or foe['dead'] or not foe['staggered']: done = True; break
        check(done, "phone: a tap on Finish ends it")
        check(not errs, f'phone: no page errors ({errs[:2]})')
        await ctx.close()
        await b.close()

asyncio.run(run())
if fails: print(f'\n{len(fails)} FAILED'); sys.exit(1)
print('\nall passed')
