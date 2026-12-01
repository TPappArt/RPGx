"""Round 30 browser checks (owner, 2026-12-01: "show on map cities, travel stones, dungeons and quests you already took,
and where to go. put fog of war on the map ... water bodies have a shore deep whater inaccessible. Add ruins poking out
here and there in the water bodies"):
  - the map: a new game shows the dig camp's land, Where to go (the story's next step) and the regions' names and levels;
    no marks in the fog (Tidemark is not shown until you have seen it); camps only with "Show everything";
  - the fog clears where you walk; picking Where to go tracks it;
  - the water: walking out from a shore by the ruins, you wade, then the water is too deep and you go no further;
  - on a phone (sideways and upright) the map's header fits, with Show everything on it. No page errors.

    python3 tools/web_preview/check_round30.py   (after build.py; screenshots in build/r30; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r30'; OUT.mkdir(parents=True, exist_ok=True)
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

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx, page, errs = await start(b, {'viewport': {'width': 1280, 'height': 800}})
        fog = await page.evaluate("window.__rpgx.fog().share")
        check(0 < fog < 0.06, f'a new game: fog over all but the start ({fog * 100:.1f}% seen)')
        await page.evaluate("document.getElementById('lab30-map').click()"); await page.wait_for_timeout(1200)
        marks = await page.evaluate("window.__rpgx.mapMarks()")
        rows = await page.evaluate("[...document.querySelectorAll('#wm-list .wm-row.go')].map((r) => r.textContent)")
        check(any('Story' in r for r in rows), f"Where to go lists the story's next step ({rows[:2]})")
        check('dig_camp' in marks and 'fr_tidemark' not in marks and not any(m.startswith('fr_v_') or 'camp_' in m for m in marks),
              f'the map shows the dig camp, not Tidemark in the fog, and no camps ({len(marks)} marks)')
        await page.screenshot(path=str(OUT / 'map_new.png'))
        # the fog clears where you go
        await page.evaluate("document.getElementById('wm-close').click()"); await page.wait_for_timeout(300)
        await page.evaluate("window.__rpgx.teleport(-1215, 175)"); await page.wait_for_timeout(2500)
        # (part 2: the regions in a loop) the Drowned Coast's plate says its levels now
        z = await page.evaluate("({ name: document.getElementById('zone-name').textContent, sub: document.getElementById('zone-sub').textContent })")
        check('13 to 20' in z['sub'], f"the regions in a loop: walking into the Drowned Coast, its plate says levels 13 to 20 ({z['name']}: {z['sub']})")
        seen = await page.evaluate("window.__rpgx.seen(-1215, 175)")
        fog2 = await page.evaluate("window.__rpgx.fog().share")
        check(seen and fog2 > fog, f'walking somewhere clears the fog there ({fog * 100:.1f}% -> {fog2 * 100:.1f}%)')
        await page.evaluate("document.getElementById('lab30-map').click()"); await page.wait_for_timeout(1000)
        marks = await page.evaluate("window.__rpgx.mapMarks()")
        check('fr_tidemark' in marks, 'once seen, Tidemark is on the map')
        await page.evaluate("window.__rpgx.mapAll(true)"); await page.wait_for_timeout(400)
        all_marks = await page.evaluate("window.__rpgx.mapMarks()")
        check(len(all_marks) >= len(marks), f'Show everything adds the rest ({len(marks)} -> {len(all_marks)})')
        await page.evaluate("window.__rpgx.mapAll(false)")
        first = await page.evaluate("(() => { const r = document.querySelector('#wm-list .wm-row.go'); r.click(); return r.querySelector('b').textContent; })()")
        await page.wait_for_timeout(300)
        tr = await page.evaluate("window.__rpgx.tracked()")
        check(bool(tr), f'picking a Where to go row tracks it ({first} -> {tr})')
        await page.screenshot(path=str(OUT / 'map_tidemark.png'))
        await page.evaluate("document.getElementById('wm-close').click()"); await page.wait_for_timeout(300)
        # the water: wade out toward the ruins until it is too deep
        await page.evaluate("document.getElementById('lab30-ruins').click()"); await page.wait_for_timeout(4000)
        await page.screenshot(path=str(OUT / 'shore.png'))
        deepest, wet = 0, False
        await page.keyboard.down('KeyW')
        for _ in range(28):
            await page.wait_for_timeout(250)
            st = await page.evaluate("window.__rpgx.where()")
            x, z = st['x'], st['z']
            d = await page.evaluate(f"window.__rpgx.water({x}, {z})")
            if d and d['level'] is not None: wet = True
            deepest = max(deepest, d['depth'] if d else 0)
        await page.keyboard.up('KeyW')
        toast = await page.evaluate("document.getElementById('toast').textContent")
        check(wet and deepest < 1.4, f'you wade out from the shore, and go no deeper than wading depth ({deepest:.2f} m deepest)')
        check('too deep' in toast, f'... where it gets deep, you are told ("{toast}")')
        await page.screenshot(path=str(OUT / 'wade.png'))
        # (part 2) at level 15, Where to go points to the region for it; the story's step 10 is Back to the Dig
        await page.evaluate("window.__rpgx.setLevel(15)"); await page.wait_for_timeout(300)
        go = await page.evaluate("window.__rpgx.whereToGo()")
        lvl = [g for g in go if g['kind'] == 'level']
        check(lvl and 'Drowned Coast' in lvl[0]['title'], f"at level 15 Where to go says the Drowned Coast fits ({[g['title'] for g in go]})")
        opt = await page.evaluate("[...document.querySelectorAll('#story-pick option')].map((o) => o.textContent)")
        check(len(opt) == 30 and opt[9].startswith('10. Back to the Dig') and opt[11].startswith('12. Word to the Crown'), f"the story in the loop's order ({opt[9]}; {opt[11]}; {opt[16]})")
        check(not errs, f'no page errors ({errs[:2]})')
        await ctx.close()
        # phones: the map's header fits, with Show everything
        for name, args in [('phone_sideways', {'viewport': {'width': 780, 'height': 360}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True}),
                           ('phone_upright', {'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True})]:
            ctx, page, errs = await start(b, args)
            await page.evaluate("document.getElementById('lab30-map').click()"); await page.wait_for_timeout(1200)
            g = await page.evaluate("""(() => { const R = (e) => e.getBoundingClientRect();
              const a = R(document.getElementById('wm-all')), x = R(document.getElementById('wm-close'));
              return { on: !document.getElementById('wm-all').hidden && a.width > 0, inside: a.left >= 0 && a.right <= innerWidth + 0.5, clear: a.right <= x.left + 0.5 || a.bottom <= x.top }; })()""")
            check(g['on'] and g['inside'] and g['clear'], f'{name}: Show everything fits in the map header ({g})')
            await page.screenshot(path=str(OUT / f'{name}_map.png'))
            check(not errs, f'{name}: no page errors ({errs[:2]})')
            await ctx.close()
        await b.close()

asyncio.run(run())
if fails: print(f'\n{len(fails)} FAILED'); sys.exit(1)
print('\nall passed')
