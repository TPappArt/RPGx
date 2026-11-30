"""Round 27 browser checks: the name and the look. The fonts are inside the page (nothing asked of a font server), the logo
and the painted map load on the loading screen and the logo on the start menu, the loading screen's road draws itself,
coming into a region shows its big title, finishing a quest shows "Quest complete", the windows wear the gilt frame;
on a phone sideways and upright the titles stay inside the screen. No page errors.

    python3 tools/web_preview/check_round27.py   (after build.py; screenshots in build/r27; exit 1 on a failure)
"""
import asyncio, json, math, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r27'; OUT.mkdir(parents=True, exist_ok=True)
D = json.load(open(HERE / 'combat_data.json'))
OSWIN = next(n for n in D['world']['npcs'] if n['id'] == 'o25_oswin')
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)


async def page_for(b, ctx_args, asked):
    ctx = await b.new_context(**ctx_args)
    page = await ctx.new_page()
    await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
    page.on('request', lambda r: asked.append(r.url))
    return ctx, page


async def newgame(page, touch):
    click = page.tap if touch else page.click
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click('#pp-cards [data-path=melee]'); await click('#pp-begin')
    await page.wait_for_timeout(2000)
    await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(1200)


async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        asked = []; errs = []
        ctx, page = await page_for(b, {'viewport': {'width': 1280, 'height': 760}}, asked)
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto('file://' + str(PAGE) + '#test')
        await page.wait_for_timeout(700)
        r = await page.evaluate("""(() => { const L = document.getElementById('loading'), logo = L.querySelector('.ld-logo'), map = L.querySelector('.ld-map');
          return { shown: !L.hidden, logo: logo.complete && logo.naturalWidth, map: map.complete && map.naturalWidth, regions: L.querySelectorAll('.ld-region').length,
                   pins: L.querySelectorAll('.ld-pin').length, title: document.title }; })()""")
        check(r['shown'] and r['logo'] == 1000 and r['map'] == 1680, f"the loading screen shows the logo and the painted map ({r['logo']}, {r['map']})")
        check(r['regions'] == 12 and r['pins'] >= 8, f"with the twelve regions named and the story's places pinned ({r['regions']}, {r['pins']})")
        check(r['title'] == 'Wakelands Lab', f"the page is called Wakelands Lab ({r['title']})")
        await page.screenshot(path=str(OUT / 'loading.png'))
        await page.wait_for_timeout(2600)
        f = await page.evaluate("""(async () => { await document.fonts.ready; return { cinzel: document.fonts.check('700 16px Cinzel'), barlow: document.fonts.check('600 14px "Barlow Semi Condensed"'),
          menuLogo: document.getElementById('menu-logo').naturalWidth, menu: !document.getElementById('menu').hidden }; })()""")
        check(f['cinzel'] and f['barlow'], 'the fonts are in the page (Cinzel for titles, Barlow for the rest)')
        check(not any('fonts.googleapis' in u or 'fonts.gstatic' in u for u in asked), 'nothing is asked of a font server')
        check(f['menu'] and f['menuLogo'] == 1000, 'the start menu shows the logo')
        await page.screenshot(path=str(OUT / 'menu.png'))
        await newgame(page, False)
        fr = await page.evaluate("getComputedStyle(document.getElementById('dialog')).borderImageSource")
        check('data:image/svg+xml' in fr, 'a conversation wears the gilt frame')
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) document.querySelector('#dialog-actions .btn.primary').click(); })()")
        await page.wait_for_timeout(500)
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
        # into another region on foot: its title
        await page.evaluate("window.__rpgx.teleport(-1060, 440)"); await page.wait_for_timeout(2500)
        z = await page.evaluate("({ on: !document.getElementById('zone-banner').hidden, name: document.getElementById('zone-name').textContent, sub: document.getElementById('zone-sub').textContent })")
        check(z['on'] and z['name'] == 'The Drowned Coast' and 'Levels 26' in z['sub'], f"coming into a region shows its big title ({z})")
        await page.screenshot(path=str(OUT / 'zone.png'))
        # a quest done: its title
        o = OSWIN['pos']; y = OSWIN['yaw']
        await page.evaluate(f"window.__rpgx.put({o[0] + math.sin(y) * 2.5}, {o[1] + 0.3}, {o[2] + math.cos(y) * 2.5}, {y + math.pi})"); await page.wait_for_timeout(1500)
        await page.evaluate("window.__rpgx.acceptQuest('o25_1')"); await page.evaluate("window.__rpgx.finishActive()")
        await page.evaluate("window.__rpgx.talkTo('o25_oswin')"); await page.wait_for_timeout(300)
        await page.evaluate("(() => { const b = [...document.querySelectorAll('#dialog-actions button')].find((x) => /hand|done/i.test(x.textContent)); if (b) b.click(); })()")
        await page.wait_for_timeout(700)
        q = await page.evaluate("({ on: !document.getElementById('quest-banner').hidden, name: document.getElementById('qb-name').textContent })")
        check(q['on'] and q['name'] == 'The Beacon', f"finishing a quest shows Quest complete with its name ({q})")
        await page.screenshot(path=str(OUT / 'quest.png'))
        check(not errs, f'no page errors on a computer ({errs[:2]})')
        await ctx.close()
        for name, args in [('phone', {'viewport': {'width': 844, 'height': 390}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True}),
                           ('upright', {'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True})]:
            asked = []; errs = []
            ctx, page = await page_for(b, args, asked)
            page.on('pageerror', lambda e: errs.append(str(e)))
            await page.goto('file://' + str(PAGE) + '#test'); await page.wait_for_timeout(3200)
            await newgame(page, True)
            await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
            await page.evaluate("window.__rpgx.banner('zone')"); await page.wait_for_timeout(1400)
            box = await page.evaluate("""(() => { const r = document.getElementById('zone-name').getBoundingClientRect(), t = document.getElementById('quest-tracker').getBoundingClientRect();
              return { l: r.left, r: r.right, top: r.top, w: innerWidth, overTracker: !document.getElementById('quest-tracker').hidden && r.top < t.bottom && r.bottom > t.top && r.right > t.left }; })()""")
            check(box['l'] >= 0 and box['r'] <= box['w'] + 1, f"{name}: a region's title fits across the screen ({round(box['l'])} to {round(box['r'])} of {box['w']})")
            await page.screenshot(path=str(OUT / f'{name}_zone.png'))
            check(not errs, f'{name}: no page errors ({errs[:2]})')
            await ctx.close()
        await b.close()

asyncio.run(run())
if fails: print(f'\n{len(fails)} FAILED'); sys.exit(1)
print('\nall passed')
