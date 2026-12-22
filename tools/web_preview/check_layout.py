"""The screen's layout, every round (owner, 2026-12-05: "fix the ui distribution. especially chech on portrait on mobile.
Check every time you would get overlaps. no overlaps of the mwnu anywhere"): on six screens (a phone sideways, a small phone
sideways, a phone upright, a small phone upright, a desk, a tablet) and in many states (idle, a message, a fight with a
target, the G button, a chapter's banner with loot, each card open: menu, bag, character, talents, the map, a notice board,
a trader with a weapon picked; a region's banner, a quest's banner, the hammer out, a staggered foe, a dungeon), every
visible piece of the screen's furniture is measured and no two may overlap (the hook overlaps() in app.js says which may:
the ring round your portrait, the map button on the minimap, and anything wholly under an open card) or leave the screen.

    python3 tools/web_preview/check_layout.py [phone|small|upright|upsmall|desk|tablet ...]
    (after build.py; screenshots in build/layout; exit 1 on an overlap)
"""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'layout'; OUT.mkdir(parents=True, exist_ok=True)
SIZES = [('phone', 844, 390), ('small', 740, 360), ('upright', 390, 844), ('upsmall', 360, 740), ('desk', 1280, 800), ('tablet', 1024, 768)]
only = sys.argv[1:]
fails = []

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

async def audit(page, name, mode, shot=True):
    o = await page.evaluate("window.__rpgx.overlaps()")
    bad = o['overlaps'] + ['OFF ' + x for x in o['offscreen']]
    for _ in range(2):                                        # (round 42: the page moves its pop-ups four times a second of its own time; drawn by the processor it is slow: only what stays counts)
        if not bad: break
        await page.wait_for_timeout(1100); o = await page.evaluate("window.__rpgx.overlaps()"); bad = o['overlaps'] + ['OFF ' + x for x in o['offscreen']]
    print(('PASS ' if not bad else 'FAIL ') + f"{mode} {name}: " + ('; '.join(bad) if bad else f"{o['n']} pieces, no overlaps"), flush=True)
    if bad: fails.append(f"{mode} {name}")
    if shot: await page.screenshot(path=str(OUT / f'{mode}_{name}.png'))
    return bad

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, w, h in SIZES:
            if only and mode not in only: continue
            touch = mode not in ('desk',)
            ctx, page, errs = await start(b, dict(viewport={'width': w, 'height': h}, is_mobile=touch, has_touch=touch, device_scale_factor=1))
            R = page.evaluate
            close = "(() => { for (const el of document.querySelectorAll('[data-close]')) { const t = document.getElementById(el.dataset.close); if (t && !t.hidden) el.click(); } const wm = document.getElementById('worldmap'); if (!wm.hidden) { const x = wm.querySelector('.x-close, [data-close]'); if (x) x.click(); } })()"
            await R("window.__rpgx.teleport(203, -100, 3.14)"); await page.wait_for_timeout(2500)
            await audit(page, 'idle', mode)
            await R("window.__rpgx.toastNow('Lichen Lea: Mossbacks graze here among the trees and rocks: slow, but they butt back hard when you strike. Old Lichen, its eldest, keeps the middle.')"); await page.wait_for_timeout(500)
            await audit(page, 'toast', mode)
            await R("window.__rpgx.labRoadEvent('caravan')"); await page.wait_for_timeout(500)
            await R("(() => { const e = window.__rpgx.roadEvent(), w = window.__rpgx.where(); const dx = e.x - w.x, dz = e.z - w.z, d = Math.hypot(dx, dz); window.__rpgx.teleport(e.x - dx / d * 8, e.z - dz / d * 8, Math.atan2(dx, dz)); })()")
            await page.wait_for_timeout(2000)
            await R("window.__rpgx.toastNow('Shouts on the road ahead: a caravan is under attack! Drive the bandits off.')"); await page.wait_for_timeout(400)
            await audit(page, 'fight', mode)
            await R("window.__rpgx.endRoadEvent()")
            await R("document.getElementById('lab33-board').click()"); await page.wait_for_timeout(1500)
            await audit(page, 'interact', mode)
            await R("document.getElementById('lab33-finish').click()"); await page.wait_for_timeout(700)
            await audit(page, 'chapter', mode)
            await page.wait_for_timeout(4000)
            for panel, js in [('menu', "document.getElementById('menu-btn').click()"), ('bag', "document.getElementById('me-face').click()"),
                              ('char', "document.getElementById('look-btn').click()"), ('talents', "document.getElementById('talent-btn').click()"),
                              ('map', "document.getElementById('map-btn').click()"), ('board', "window.__rpgx.openBoard('board_fr_millford')")]:
                await R(js); await page.wait_for_timeout(700)
                await audit(page, panel, mode)
                await R(close); await page.wait_for_timeout(500)
            # more: the banners, a trader, the hammer out, a staggered foe, a dungeon
            await R("window.__rpgx.teleport(203, -100, 3.14)"); await page.wait_for_timeout(1500)
            await R("window.__rpgx.banner('zone')"); await R("window.__rpgx.toastNow('You come into the Drowned Coast: levels 33 to 40, wreckers on the shore.')"); await page.wait_for_timeout(900)
            await audit(page, 'zone', mode)
            await page.wait_for_timeout(5000)
            await R("window.__rpgx.banner('quest')"); await R("window.__rpgx.toastNow('Story: Thinning the Pack is done. Go back to Teren Vosk.')"); await page.wait_for_timeout(700)
            await audit(page, 'questbanner', mode)
            await page.wait_for_timeout(3500)
            await R("window.__rpgx.give('sword', 1)"); await R("window.__rpgx.teleport(196.5 + Math.sin(2.604) * 2.2, -103.48 + Math.cos(2.604) * 2.2, 2.604 + Math.PI)"); await page.wait_for_timeout(2000)
            await R("window.__rpgx.openShopOf('fr_millford_weapons')"); await page.wait_for_timeout(500)
            await R("document.getElementById('tab-sell').click()"); await page.wait_for_timeout(300)
            await R("(() => { const r = [...document.querySelectorAll('#wares .ware')].pop(); if (r) r.querySelector('span').click(); })()"); await page.wait_for_timeout(400)
            await audit(page, 'shop', mode)
            await R(close); await R("(() => { const x = document.querySelector('#shop [data-close], #shop .x-close'); if (x && !document.getElementById('shop').hidden) x.click(); })()"); await page.wait_for_timeout(400)
            await R("window.__rpgx.give('hammer', 1)"); await R("window.__rpgx.tryBuild('wood_wall')"); await page.wait_for_timeout(700)
            await R("window.__rpgx.toastNow('Pick a piece and a spot: green builds, red says why not.')"); await page.wait_for_timeout(300)
            await audit(page, 'build', mode)
            await page.keyboard.press('b'); await page.wait_for_timeout(300)
            await R("(() => { const b = document.getElementById('build-btn'); if (document.getElementById('app').classList.contains('building')) b.click(); })()"); await page.wait_for_timeout(500)
            await R("window.__rpgx.labRoadEvent('caravan')"); await page.wait_for_timeout(400)
            await R("(() => { const e = window.__rpgx.roadEvent(), w = window.__rpgx.where(); const dx = e.x - w.x, dz = e.z - w.z, d = Math.hypot(dx, dz); window.__rpgx.teleport(e.x - dx / d * 4, e.z - dz / d * 4, Math.atan2(dx, dz)); })()")
            await page.wait_for_timeout(1500)
            await R("window.__rpgx.target && window.__rpgx.target()"); await R("window.__rpgx.stagger(4)"); await page.wait_for_timeout(600)
            await audit(page, 'stagger', mode)
            await R("window.__rpgx.endRoadEvent()")
            await R("window.__rpgx.den('sandscar_den')"); await page.wait_for_timeout(3500)
            await R("window.__rpgx.toastNow('Sandscar Den: the bandits\u2019 hideout. Clear every chamber.')"); await page.wait_for_timeout(400)
            await audit(page, 'dungeon', mode)
            print(('PASS ' if not errs else 'FAIL ') + f'{mode}: no page errors {errs[:3]}', flush=True)
            if errs: fails.append(f'{mode} errors')
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
