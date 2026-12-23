"""Round 40 browser checks (owner, 2026-12-13: "Add a world that chamges visibly ... Lets makr it start in the middle of a
disaster like you mentioned"):
  - a new game as a player starts it (#test&nolab): the disaster's words, then on the beacon's shoulder by the wagon,
    Oswin and Lissa; the ground heaves (the view shakes, rocks fall in rings); the wagon goes over the edge; a rift
    tears open (the sky darkens); rift-touched thornhounds (with a violet glow) come for you, and a line says how to
    parry; then the Riftborn comes out; when it falls the rift folds shut, the sky clears, the beacon is your quest;
  - a rift scar: open, it shows (the tear, dark crystals) and its riftsworn guards come out; beaten, it folds shut and
    pays, and the ground heals (a closed look);
  - a town while things are bad: barricades and smoke; once its region's chapter is done: banners and lanterns;
  - the world's mood: dark (ash falling, the fog closer, the sun dimmer) and bright;
  - no problems logged, no page errors.

    python3 tools/web_preview/check_round40.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import start, until, PAGE, THREE
OUT = pathlib.Path('/tmp/rpgx_round40'); OUT.mkdir(exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)

async def new_player(b, args):
    ctx = await b.new_context(**args)
    page = await ctx.new_page()
    await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto('file://' + str(PAGE) + '#test&nolab'); await page.wait_for_timeout(3200)
    # (round 41: the intro, the teach moments and the narrator are check_round41.py's: off here, as before them)
    await page.evaluate("window.__rpgx.teach41(false); window.__rpgx.intro41(false); window.__rpgx.narr41(false)")
    click = page.tap if args.get('has_touch') else page.click
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click('#pp-cards [data-path=melee]'); await click('#pp-begin')
    await page.wait_for_timeout(2200)
    return ctx, page, errs

async def disaster(page, mode, touch):
    R = lambda js: page.evaluate(js)
    words = await R("document.getElementById('opening').hidden ? '' : document.getElementById('opening-lines').textContent")
    check('top of the pass' in words and 'hum back' in words, f"{mode}: a new game opens with the disaster's words")
    ctl = await R("!document.getElementById('settings').hidden")
    check(not ctl, f"{mode}: nothing over them (no Controls page)")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_card.png'))
    await R("document.getElementById('opening-go').click()")
    d = await until(page, "window.__rpgx.dis40()", 5)
    check(d and d['stage'] == 'calm' and d['wagon'] and d['people'] == 2, f"{mode}: on the shoulder by the wagon, with Oswin and Lissa ({d})")
    d = await until(page, "(() => { const d = window.__rpgx.dis40(); return d && d.stage === 'quake' && d.rocks > 0 ? d : null; })()", 30, 100)
    check(bool(d) and d['shake'] > 0, f"{mode}: the ground heaves: the view shakes, rocks come down in rings ({d})")
    t = await R("document.getElementById('toast').textContent")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_quake.png'))
    d = await until(page, "(() => { const d = window.__rpgx.dis40(); return d && d.broken && d.people === 2 ? d : null; })()", 40, 200)
    check(bool(d), f"{mode}: a boulder breaks the wagon; Oswin and Lissa stay (round 44) ({d})")
    d = await until(page, "(() => { const d = window.__rpgx.dis40(); return d && d.rift ? d : null; })()", 40, 200)
    check(bool(d), f"{mode}: a rift tears open")
    m = await until(page, "(() => { const m = window.__rpgx.mood40(); return m.dread > 0.5 ? m : null; })()", 30, 200)
    check(bool(m) and m['ash'], f"{mode}: the sky darkens, ash falls ({m})")
    d = await until(page, "(() => { const d = window.__rpgx.dis40(); return d && d.stage === 'hounds' && d.auras >= 1 ? d : null; })()", 30, 200)
    check(bool(d) and d['houndsAll'] == 2, f"{mode}: the first wave (round 44: two) of rift-touched thornhounds, glowing violet ({d})")
    check(bool(d) and d['up'] == [495, -49], f"{mode}: knocked out now, you would get up on the shoulder ({d and d['up']})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_hounds.png'))
    tip = await until(page, "(() => { const t = document.getElementById('toast').textContent; return /gold star/.test(t) ? t : null; })()", 30, 150)
    check(bool(tip) and (('PARRY' in tip) if touch else ('Press E' in tip)), f"{mode}: a line says how to parry ({tip})")
    for n in (1, 2):                                     # (round 44: three waves; check_round44.py plays them)
        await R("window.__rpgx.killDis40()")
        await until(page, f"(() => {{ const d = window.__rpgx.dis40(); return d && d.wave === {n} && d.foes.length ? d : null; }})()", 90, 250)
    await R("window.__rpgx.killDis40()")
    d = await until(page, "(() => { const d = window.__rpgx.dis40(); return d && d.stage === 'boss' && d.boss ? d : null; })()", 30, 200)
    check(bool(d) and d['boss']['state'] == 'hostile', f"{mode}: the Riftborn comes out of the rift, for you ({d and d['boss']})")
    bar = await until(page, "(() => { const b = document.getElementById('boss-bar') || document.querySelector('.boss'); return b && !b.hidden ? (b.textContent || '').slice(0, 80) : null; })()", 10, 200)
    check(bool(bar) and 'Riftborn' in bar, f"{mode}: its bar ({bar})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_boss.png'))
    await R("window.__rpgx.killDis40()")
    d = await until(page, "(() => { const d = window.__rpgx.dis40(); return d && d.stage === 'done' ? d : null; })()", 40, 200)
    check(bool(d) and not d['rift'] and d['flag'] and d['beacon'] in ('offered', 'active'), f"{mode}: it falls, the rift folds shut, the beacon is next ({d})")
    m = await until(page, "(() => { const m = window.__rpgx.mood40(); return m.dread < 0.35 ? m : null; })()", 60, 300)
    check(bool(m), f"{mode}: and the sky clears ({m})")
    hp = await R("window.__rpgx.hp()")
    check(hp['hp'] > 0, f"{mode}: still on your feet ({hp})")

async def world(page, mode):
    R = lambda js: page.evaluate(js)
    await R("window.__rpgx.setLevel(8)")
    s = (await R("window.__rpgx.scars40()"))[0]
    await R(f"window.__rpgx.teleport({s['x']} - 30, {s['z']}, Math.PI / 2)"); await page.wait_for_timeout(800)
    await R(f"window.__rpgx.scarOpen40('{s['id']}')")
    got = await until(page, f"(() => {{ const s = window.__rpgx.scars40().find((x) => x.id === '{s['id']}'); return s && s.look === 'open' && s.guards >= 3 ? s : null; }})()", 20, 200)
    check(bool(got), f"{mode}: an open rift shows, and its riftsworn guards come out as you come near ({got})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_scar_open.png'))
    coins = await R("window.__rpgx.coins39()")
    await R(f"window.__rpgx.scarGuardsKill40('{s['id']}')")
    got = await until(page, f"(() => {{ const s = window.__rpgx.scars40().find((x) => x.id === '{s['id']}'); return s && s.state === 'closed' && s.look === 'closed' ? s : null; }})()", 30, 200)
    after = await R("window.__rpgx.coins39()")
    check(bool(got) and after > coins, f"{mode}: its guards beaten, it folds shut (a healing look) and pays ({coins} to {after} coins)")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_scar_closed.png'))
    # a town while things are bad, then after its chapter
    await R("window.__rpgx.mood40(0.6, 0)")
    await R("window.__rpgx.teleport(203.32 - 42, -114.92, Math.PI / 2)")
    t = await until(page, "(() => { const t = window.__rpgx.towns40().find((x) => x.id === 'fr_millford'); return t && t.look === 'threat' && t.parts > 6 ? t : null; })()", 30, 300)
    check(bool(t), f"{mode}: Millford, while things are bad: barricades and smoke ({t})")
    m = await until(page, "(() => { const m = window.__rpgx.mood40(); return m.dread > 0.5 ? m : null; })()", 40, 300)
    check(bool(m) and m['ash'] and m['fogFar'] < 175 and m['sun'] < 0.85, f"{mode}: the world dark: ash, the fog closer, the sun dimmer ({m})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_town_threat.png'))
    await R("window.__rpgx.mood40(0, 0.8)"); await R("window.__rpgx.chapter40('dig_country')")
    t = await until(page, "(() => { const t = window.__rpgx.towns40().find((x) => x.id === 'fr_millford'); return t && t.look === 'saved' ? t : null; })()", 30, 300)
    say = await R("document.getElementById('toast').textContent")
    check(bool(t) and 'celebrates' in say, f"{mode}: its chapter done: banners and lanterns, and a line says so ({say})")
    m = await until(page, "(() => { const m = window.__rpgx.mood40(); return m.hope > 0.55 && m.dread < 0.15 && !m.ash ? m : null; })()", 90, 300)
    check(bool(m) and m['fogFar'] > 195 and m['sun'] > 0.97, f"{mode}: the world bright: the fog far, no ash ({m})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_town_saved.png'))
    await R("window.__rpgx.mood40(null)")
    await page.keyboard.press('KeyM'); await page.wait_for_timeout(700); await page.keyboard.press('KeyM')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            touch = mode == 'phone'
            ctx, page, errs = await new_player(b, args)
            await disaster(page, mode, touch)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs and not errs, f"{mode}: no problems, no page errors in the opening ({probs[:3]}, {errs[:3]})")
            await ctx.close()
            ctx, page, errs = await start(b, args)
            await world(page, mode)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs, f"{mode}: no problems logged ({probs[:3]})")
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
