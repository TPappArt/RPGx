"""Round 32 browser checks (owner, 2026-12-01 and 2026-12-04):
  - the HUD: your health, your path's bar and experience over the ability bar (desktop) or over the four ability buttons
    (phones), your frame at the top smaller; the morale ring round your portrait (grey at noon, blue to the right as it
    rises, red to the left as it falls);
  - a persuasion quest the kind way (all three kind answers: morale up, a gift, done there and then) and the hard way
    (a pushing answer: morale down, back to the giver for the coins);
  - a field by Millford: a crop gathered by hand goes into the bag;
  - Tidemark from where its black shapes showed: the sky is drawn there now;
  - the Lab's loot-by-level and balance tables;
  - messages smaller (a one-line message is one short ribbon). No page errors, on a desk, a phone sideways and upright.

    python3 tools/web_preview/check_round32.py   (after build.py; screenshots in build/r32; exit 1 on a failure)
"""
import asyncio, pathlib, sys, io
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r32'; OUT.mkdir(parents=True, exist_ok=True)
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

def over(a, b):
    return a and b and a['l'] < b['r'] and b['l'] < a['r'] and a['t'] < b['b'] and b['t'] < a['b']

async def hud_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R("window.__rpgx.teleport(203, -100, 3.14)"); await page.wait_for_timeout(2500)
    h = await R("window.__rpgx.hud()")
    under = h['tabil'] if mode != 'desk' else h['abil']
    mid = (under['l'] + under['r']) / 2 if under else 0
    check(h['vitals'] and under and h['vitals']['b'] <= under['t'] + 1 and under['t'] - h['vitals']['b'] < 14 and h['vitals']['l'] < mid < h['vitals']['r'],
          f"{mode}: health, path bar and experience sit right over the abilities ({h['vitals']}, abilities {under})")
    check(h['vitals']['w'] >= 200, f"{mode}: the bars are wide enough to read ({h['vitals']['w']} px)")
    check(h['frame']['h'] <= 100 and h['ring'] and h['ring']['w'] > h['face']['w'], f"{mode}: your frame at the top is smaller ({h['frame']['h']} px tall) with the ring round your portrait")
    await R("window.__rpgx.setMorale(0)"); await page.wait_for_timeout(400)
    m0 = await R("window.__rpgx.morale()")
    await R("window.__rpgx.setMorale(40)"); await page.wait_for_timeout(400)
    m1 = await R("window.__rpgx.morale()")
    await R("window.__rpgx.setMorale(-60)"); await page.wait_for_timeout(400)
    m2 = await R("window.__rpgx.morale()")
    check(m0['arc'] in ('', None) and 'up' in m1['ring'] and ' 1 ' in m1['arc'] and 'down' in m2['ring'] and ' 0 ' in m2['arc'] and m2['lean'] == 'fall',
          f"{mode}: the ring: nothing at 0, blue clockwise at +40, red the other way at -60 (the fall) ({m1['arc'][:40]} / {m2['arc'][:40]})")
    await page.screenshot(path=str(OUT / f'{mode}_hud.png'))
    await R("window.__rpgx.setMorale(0)")
    # a message: one small ribbon, clear of the bars
    await page.evaluate("document.getElementById('lab32-food').click()"); await page.wait_for_timeout(400)
    h2 = await R("window.__rpgx.hud()")
    check(h2['toast'] and h2['toast']['h'] <= (60 if mode == 'upright' else 46) and not over(h2['toast'], h2['vitals']), f"{mode}: a message is a small ribbon, clear of the bars ({h2['toast']})")
    await page.screenshot(path=str(OUT / f'{mode}_message.png'))

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx, page, errs = await start(b, {'viewport': {'width': 1280, 'height': 800}})
        R = lambda js: page.evaluate(js)
        await hud_checks(page, 'desk')
        # ---- a persuasion quest, the kind way
        await R("window.__rpgx.setMorale(0)")
        s0 = await R("window.__rpgx.persuadeStart('soc_ring')"); await page.wait_for_timeout(2500)
        ok = await R("window.__rpgx.persuadeTalk('soc_ring')"); await page.wait_for_timeout(500)
        a1 = await R("window.__rpgx.persuadeAnswers()")
        check(ok and s0['stage'] == 'active' and len(a1) == 3 and sorted(x['t'] for x in a1) == ['h', 'k', 'p'], f"talking to Lenne: three answers ({[x['text'][:30] for x in a1]})")
        await page.screenshot(path=str(OUT / 'persuade_round1.png'))
        for _ in range(3):
            await R("window.__rpgx.persuadePick('k')"); await page.wait_for_timeout(400)
        st = await R("window.__rpgx.persuadeState('soc_ring')")
        mo = await R("window.__rpgx.morale()")
        food = [x for x in st['bag'] if x in ('roast_meat', 'flatbread', 'cabbage_stew', 'drake_steak', 'chitin_roast')]
        check(st['stage'] == 'done' and st['outcome'] == 'good' and mo['value'] == 6 and 'up' in mo['ring'] and food,
              f"the kind way: done there and then, morale +6, a gift of food ({food}); {st['quest'][:80]}")
        await page.screenshot(path=str(OUT / 'persuade_good.png'))
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
        # ---- the hard way: a pushing answer first
        s1 = await R("window.__rpgx.persuadeStart('soc_pier')"); await page.wait_for_timeout(2500)
        await R("window.__rpgx.persuadeTalk('soc_pier')"); await page.wait_for_timeout(400)
        for t in ['p', 'k', 'k']:
            await R(f"window.__rpgx.persuadePick('{t}')"); await page.wait_for_timeout(350)
        st2 = await R("window.__rpgx.persuadeState('soc_pier')")
        mo2 = await R("window.__rpgx.morale()")
        check(st2['stage'] == 'ready' and st2['outcome'] == 'bad' and mo2['value'] == 0 and 'Go back to Harl' in st2['quest'],
              f"pushing her: she gives in, morale back to {mo2['value']}, and Harl's reward waits ({st2['quest'][:90]})")
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
        before = st2['coins']
        g = await R("window.__rpgx.handIn('soc_pier')")
        check(g['stage'] == 'done' and g['coins'] > before, f"Harl pays ({g['coins'] - before} coins)")
        # ---- a field: gather a crop by hand
        await page.evaluate("document.getElementById('lab32-field').click()"); await page.wait_for_timeout(2500)
        await R("(() => { const c = window.__rpgx.crops().nearest; const p = window.__rpgx.cropPos(c.id); window.__rpgx.teleport(p[0] + 1.2, p[1] + 1.2, 0); return p; })()")
        await page.wait_for_timeout(1500)
        got = await R("window.__rpgx.gatherNearest()")
        await page.wait_for_timeout(4000)
        bag = await R("window.__rpgx.persuadeState('soc_ring').bag")
        check(got in ('wheat', 'cabbage', 'berry') and any(x in bag for x in ('grain', 'cabbage', 'berries')), f"a field by Millford: {got} gathered by hand into the bag")
        await page.screenshot(path=str(OUT / 'field.png'))
        # ---- Tidemark: the sky where the black shapes were
        await R("window.__rpgx.teleport(-1129, 199, -1.5708)"); await page.wait_for_timeout(4000)
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
        await page.wait_for_timeout(600)
        shot = await page.screenshot(path=str(OUT / 'tidemark.png'))
        from PIL import Image
        im = Image.open(io.BytesIO(shot)).convert('RGB')
        black = [(x, y) for (x, y) in [(220, 60), (260, 60), (180, 100), (1060, 220)] if sum(im.getpixel((x, y))) < 30]
        odd = await R("window.__rpgx.oddGeometry()")
        check(not black and len(odd) <= 1, f"Tidemark: sky where the black shapes were ({len(black)} black points; odd shapes {[(o['what'][:30], o['n']) for o in odd if o['n'] != 1225]})")
        # ---- the Lab's tables
        await page.evaluate("document.getElementById('lab32-balance').click()"); await page.wait_for_timeout(300)
        rows = await R("window.__rpgx.balance()")
        ttk = [float(r['ttk']) for r in rows if r['level'] >= 15]
        check(max(ttk) / min(ttk) < 1.45, f"the balance table: a foe of your level falls in {min(ttk)} to {max(ttk)} s from 15 to 60")
        lt = await R("[window.__rpgx.lootTest(5, 300), window.__rpgx.lootTest(19, 300)]")
        check(lt[0]['blue'] == 0 and lt[0]['purple'] == 0 and lt[1]['purple'] == 0 and float(lt[0]['gear']) < 0.1, f"loot by level: no blue at 5, no Epic at 19, little gear a kill ({lt})")
        check(not errs, f"desk: no page errors ({errs[:2]})")
        await ctx.close()
        for mode, args in [('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2)),
                           ('upright', dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2))]:
            ctx, page, errs = await start(b, args)
            await hud_checks(page, mode)
            s = await page.evaluate("window.__rpgx.persuadeStart('soc_weights')"); await page.wait_for_timeout(2500)
            await page.evaluate("window.__rpgx.persuadeTalk('soc_weights')"); await page.wait_for_timeout(500)
            box = await page.evaluate("(() => { const r = document.getElementById('dialog').getBoundingClientRect(); const a = [...document.querySelectorAll('#dialog-actions .choice')].map((b) => b.getBoundingClientRect()); return { top: r.top, bottom: r.bottom, h: innerHeight, n: a.length, inside: a.every((x) => x.bottom <= innerHeight + 1 && x.top >= 0) || document.getElementById('dialog').scrollHeight > document.getElementById('dialog').clientHeight }; })()")
            check(box['n'] == 3 and box['inside'], f"{mode}: the three answers fit on the screen (or the window scrolls) ({box})")
            await page.screenshot(path=str(OUT / f'{mode}_persuade.png'))
            check(not errs, f"{mode}: no page errors ({errs[:2]})")
            await ctx.close()
        await b.close()
    print('all passed' if not fails else f'{len(fails)} failed')
    sys.exit(1 if fails else 0)

asyncio.run(run())
