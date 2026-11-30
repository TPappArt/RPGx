"""Bug sweep (round 25): play through many parts of the Lab page in a real browser and list every page error and logged problem.

    python3 tools/web_preview/sweep_check.py [desk] [phone] [upright]   (after build.py; exit 1 on any error)
"""
import asyncio, json, math, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE/'build'/'rpgx_movement_lab.html'; THREE = HERE/'vendor'/'three.min.js'
OUT = HERE / 'build' / 'sweep'; OUT.mkdir(parents=True, exist_ok=True)
D = json.load(open(HERE/'combat_data.json'))

async def sweep(b, mode):
    touch = mode != 'desk'
    if touch:
        ctx = await b.new_context(viewport={'width': 844, 'height': 390} if mode == 'phone' else {'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    else:
        ctx = await b.new_context(viewport={'width': 1280, 'height': 760})
    page = await ctx.new_page()
    await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
    await page.route('https://fonts.**/**', lambda r: r.fulfill(body='', content_type='text/css'))
    errs, cons = [], []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: cons.append(m.text) if m.type == 'error' else None)
    click = page.tap if touch else page.click
    await page.goto('file://' + str(PAGE) + '#test'); await page.wait_for_timeout(2500)
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click('#pp-cards [data-path=ranged]'); await click('#pp-begin')
    await page.wait_for_timeout(2000)
    await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(1500)
    steps = []
    async def step(name, js=None, wait=1200, keys=()):
        try:
            if js: await page.evaluate(js)
            for k in keys: await page.keyboard.press(k); await page.wait_for_timeout(250)
            await page.wait_for_timeout(wait)
        except Exception as e:
            errs.append(f'{name}: {e}')
        steps.append((name, len(errs)))
    E = "document.querySelector"
    # the opening's quests one after another (by the hooks), the dialog's buttons
    await step('accept beacon', f"{E}('#dialog-actions .btn.primary') && {E}('#dialog-actions .btn.primary').click()")
    await step('escape', None, 300, ['Escape'])
    for q in ['o25_1', 'o25_2', 'o25_3']:
        await step('done ' + q, f"window.__rpgx.questDone('{q}')", 300)
    await step('accept escort', "window.__rpgx.acceptQuest('o25_4')", 1500)
    sp = D['world']['quest_spots']['o25_4']['pos']
    await step('to Lissa', f"window.__rpgx.teleport({sp[0] + 1.5}, {sp[2] + 1.5})", 2000)
    await step('meet Lissa', "window.__rpgx.interact()", 1000)
    await step('to the camp', "window.__rpgx.teleport(10, 20)", 4000)
    st = await page.evaluate("window.__rpgx.q23('o25_4')")
    steps.append((f"escort at the camp: {st['stage']}", len(errs)))
    await step('teren', "window.__rpgx.teleport(-20, 15)", 1500)
    # panels
    if not touch:
        for k in ['KeyI', 'KeyC', 'KeyK', 'KeyM']:
            await step('panel ' + k, None, 700, [k, 'Escape'])
        await step('menu', None, 600, ['Escape'])
        for tab in ['saves', 'sound', 'game', 'controls', 'weapons', 'travel', 'tune']:
            await step('tab ' + tab, f"{E}('[data-tab={tab}]') && {E}('[data-tab={tab}]').click()", 400)
        await step('power smooth', f"[...document.querySelectorAll('#power-picks .pick')][1].click()", 600)
        await step('power saver', f"[...document.querySelectorAll('#power-picks .pick')][0].click()", 600)
        await step('menu close', None, 400, ['Escape'])
    else:
        for sel in ['#map-btn', '#map-btn']:
            await step('tap ' + sel, f"{E}('{sel}') && {E}('{sel}').click()", 700)
    # a shop, the arena, a fight, a dungeon, a castle, a town
    await step('shop', "window.__rpgx.openShopOf('home') || window.__rpgx.openShopOf('dig_weapons')", 900)
    await step('shop close', None, 300, ['Escape'])
    await step('arena gate', "window.__rpgx.teleport(27, 0, 1.57)", 1500)
    hx, hy, hz = next(pk['pos'] for pk in D['world']['pockets'] if pk.get('o25'))
    await step('to the hounds', f"window.__rpgx.teleport({hx + 8}, {hz})", 2500)
    await step('target', "window.__rpgx.target()", 6000)
    await page.screenshot(path=str(OUT / f'{mode}_fight.png'))
    await step('castle', "(() => { const p = RPGX_COMBAT.world.places.find((x) => x.id === 'c24_briarhold'); window.__rpgx.teleport(p.pos[0], p.pos[1] + 28); })()", 3500)
    await step('town', "(() => { const p = RPGX_COMBAT.world.places.find((x) => x.id === 'fr_millford'); window.__rpgx.teleport(p.pos[0], p.pos[1]); })()", 3500)
    await step('dungeon', "window.__rpgx.den('sandscar_den')", 4500)
    await page.screenshot(path=str(OUT / f'{mode}_den.png'))
    await step('dungeon 2', "window.__rpgx.den('mirewater_grotto')", 4000)
    await step('save', "document.dispatchEvent(new Event('visibilitychange'))", 500)
    probs = await page.evaluate("[...document.querySelectorAll('#problems-list li')].map((l) => l.textContent)")
    await page.screenshot(path=str(OUT / f'{mode}_end.png'))
    await ctx.close()
    return steps, errs, cons, probs

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        bad = 0
        for mode in (sys.argv[1:] or ['desk', 'phone']):
            steps, errs, cons, probs = await sweep(b, mode)
            print(f"== {mode}: {len(steps)} steps, {len(errs)} page errors, {len(cons)} console errors, {len(probs)} problems")
            for s in steps:
                if 'escort' in s[0]: print('   ' + s[0])
            for e in errs[:10]: print('   ERR ' + e[:300])
            for c in cons[:10]: print('   CONSOLE ' + c[:300])
            for pr in probs[:10]: print('   PROBLEM ' + pr[:300])
            bad += len(errs) + len(probs)
        await b.close()
        sys.exit(1 if bad else 0)
asyncio.run(run())
