"""Round 41 browser checks (owner, 2026-12-14: "I want to make a video intro similar to darkest dungeon. also the starting
event boss is hard to beat for a complete new player without a tutorial. so first attack from the boss, freeze time and
tel user to use parry because damage. same way when a new thing unlocks freze time and show that. would be good
everything to be grayscale except wht you need to do. the finisher button looks a bit crap. write execute instead and use
a nice icon. add some more sound design throughout"):
  - a new game as a player starts it (#test&nolab): the narrated intro (black bars, the narrator's line and voice, the
    inked look; Skip, Esc); its last line, the title on black, then the disaster's words;
  - the first rocks coming down: time stops, the world grey but for the ring (and the stick and DASH on a phone), the
    card says what to do; moving goes on;
  - the Riftborn's first blow: time stops, grey but for it (and PARRY on a phone), the card says how much it takes;
    E (or PARRY) parries it;
  - a new thing opening (Building at level 6): time stops, grey but for the card and the hammer button; Got it goes on;
  - the narrator's line at the quake and at a rift opening;
  - Execute, with its axe, and what it does; the sounds (each one plays), the beds by where you are, the voice decodes;
  - the title menu's Watch the intro, and back to the menu;
  - no problems logged, no page errors.

    python3 tools/web_preview/check_round41.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import start, until, PAGE, THREE
OUT = pathlib.Path('/tmp/rpgx_round41'); OUT.mkdir(exist_ok=True)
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
    touch = args.get('has_touch'); mode = 'phone' if touch else 'desk'
    click = page.tap if touch else page.click
    # the title menu's Watch the intro, and back to the menu
    await click('#menu-intro')
    st = await until(page, "(() => { const s = window.__rpgx.introNow41(); return s.mode === 'intro' && s.ready ? s : null; })()", 40, 200)
    check(bool(st) and await page.evaluate("document.getElementById('menu').hidden"), f"{mode}: the title menu's Watch the intro plays it")
    if touch: await page.tap('#intro-skip')
    else: await page.keyboard.press('Escape')
    back = await until(page, "(() => !document.getElementById('menu').hidden && window.__rpgx.introNow41().mode === 'title' ? true : null)()", 10, 200)
    check(bool(back), f"{mode}: {'Skip' if touch else 'Esc'}: back to the menu")
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click('#pp-cards [data-path=melee]'); await click('#pp-begin')
    return ctx, page, errs

FROZEN = "(() => { const t = window.__rpgx.teachNow41(); return t ? t : null; })()"

async def opening(page, mode, touch):
    R = lambda js: page.evaluate(js)
    st = await until(page, "(() => { const s = window.__rpgx.introNow41(); return s.ready && s.line ? s : null; })()", 60, 200)
    check(bool(st) and st['mode'] == 'intro' and st['clips'] == st['beats'] and 'frontier was empty' in st['line'] and 'sepia' in st['filter'],
          f"{mode}: a new game opens with the narrated intro: his voice for every line, the first line, the inked look ({st and st['clips']} voices)")
    # (round 41b, owner: "load the assets faster and and fade from black slower so the loading is not visible")
    w, se = (st or {}).get('warm') or {}, (st or {}).get('settled') or {}
    check(w.get('done') and w.get('of') == 9 and w.get('at') == 9, f"{mode}: first, under black, a visit to every shot ({w})")
    check(bool(se) and (se['still'] >= 0.4 or se['t'] >= 3) and '2.2s' in st['fade'], f"{mode}: the shot fades in (slowly, 2.2 s) only once nothing more appears in it ({se}, {st and st['fade']})")
    bars = await R("(() => { const b = document.querySelector('.intro-bars i'); const r = b.getBoundingClientRect(); return [r.height, getComputedStyle(b).backgroundColor, !document.getElementById('intro-skip').hidden]; })()")
    hud = await R("getComputedStyle(document.getElementById('vitals')).visibility")
    check(bars[0] > 20 and bars[1] == 'rgb(0, 0, 0)' and bars[2] and hud == 'hidden', f"{mode}: black bars, a Skip button, nothing of the game's screen over it ({bars}, {hud})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_intro.jpg'), quality=70)
    await R("window.__rpgx.introAt41(9, 0.85, false)")
    st = await until(page, "(() => { const s = window.__rpgx.introNow41(); return s.logo ? s : null; })()", 30, 200)
    check(bool(st), f"{mode}: its last line, then the title on black")
    if mode == 'desk': await page.wait_for_timeout(1400); await page.screenshot(path=str(OUT / f'{mode}_title.jpg'), quality=70)
    st = await until(page, "(() => { const s = window.__rpgx.introNow41(); return s.mode === 'play' && !document.getElementById('opening').hidden ? s : null; })()", 30, 200)
    words = await R("document.getElementById('opening-title').textContent")
    check(bool(st) and words == 'The High Road' and await R("document.getElementById('settings').hidden"), f"{mode}: then the disaster's words, nothing over them")
    await R("document.getElementById('opening-go').click()")
    # the first rocks: time stops
    t = await until(page, FROZEN, 40, 150)
    check(bool(t) and t['id'] == 'rocks' and t['wait'] == 'move' and t['grey'] and 'of your 500' in t['text'],
          f"{mode}: the first rocks: time stops, the world grey, the card says what a rock takes ({t and t['text']})")
    holes = t['holes'] if t else []
    check(len(holes) == (3 if touch else 1) and ('stick' in t['how'] if touch else 'W' in t['how']), f"{mode}: what to see is in colour: the ring{', the stick and DASH' if touch else ''} ({holes}; {t and t['how']})")
    t1 = t and t['time']; await page.wait_for_timeout(1200); t2 = await R("(window.__rpgx.teachNow41() || {}).time")
    check(t1 == t2, f"{mode}: and time stands still ({t1}, {t2})")
    narr = await until(page, "(() => { const n = document.getElementById('narr'); return !n.hidden && /begins/.test(n.textContent) ? n.textContent : null; })()", 8, 150)
    check(bool(narr), f"{mode}: the narrator, as the ground breaks ({narr})")
    await page.screenshot(path=str(OUT / f'{mode}_rocks.jpg'), quality=72)
    if touch: await page.tap('#touch .tbtn.dash')
    else: await page.keyboard.down('KeyS'); await page.wait_for_timeout(350); await page.keyboard.up('KeyS')
    await page.wait_for_timeout(300)
    gone = await R("window.__rpgx.teachNow41()"); ta = await R("window.__rpgx.dis40().t"); await page.wait_for_timeout(1000); tb = await R("window.__rpgx.dis40().t")
    check(gone is None and tb > ta, f"{mode}: {'DASH' if touch else 'moving'} goes on: time moves again ({ta}, {tb})")
    # the Riftborn's first blow: time stops: parry it
    await until(page, "(() => { const d = window.__rpgx.dis40(); return d && d.stage === 'hounds' ? d : null; })()", 60, 300)
    for n in (1, 2):                                     # (round 44: three waves)
        await R("window.__rpgx.killDis40()")
        await until(page, f"(() => {{ const d = window.__rpgx.dis40(); if (d && d.wave === {n} && d.foes.length) return d; return null; }})()", 90, 200)
    await R("window.__rpgx.killDis40()")
    t = None
    for _ in range(3):
        t = await until(page, FROZEN, 60, 150)
        if not t or t['id'] == 'parry': break
        if touch: await page.tap('#touch .tbtn.dash')                         # (a ring first: get out, then the blow)
        else: await page.keyboard.press('KeyQ')
    check(bool(t) and t['id'] == 'parry' and 'Riftborn' in t['text'] and 'damage, of your 500' in t['text'] and ('PARRY' in t['how'] if touch else 'E' in t['how']),
          f"{mode}: the Riftborn's first blow: time stops, the card says what it takes and what to press ({t and t['text']})")
    check(bool(t) and len(t['holes']) == (2 if touch else 1), f"{mode}: in colour: the Riftborn{' and PARRY' if touch else ''} ({t and t['holes']})")
    await page.screenshot(path=str(OUT / f'{mode}_parry.jpg'), quality=72)
    before = await R("window.__rpgx.parried39().parries")
    if touch: await page.tap('#touch .tbtn.parry')
    else: await page.keyboard.press('KeyE')
    got = await until(page, f"(() => {{ const p = window.__rpgx.parried39(); return p.parries > {before} ? p : null; }})()", 12, 100)
    check(bool(got) and await R("window.__rpgx.teachNow41()") is None, f"{mode}: {'PARRY' if touch else 'E'}: time goes on and the blow is parried ({got})")
    # a new thing opens: time stops, the card and the hammer button in colour; Got it
    await R("window.__rpgx.setLevel(6)"); await R("window.__rpgx.unlocksAt39(6)")
    t = await until(page, FROZEN, 10, 150)
    if t and t['id'] == 'unlock_gather':                 # (round 44: the waves took you to level 2: that card waited its turn)
        await R("document.getElementById('unlock-ok').click()"); await page.wait_for_timeout(700)
        await R("window.__rpgx.unlocksAt39(6)")            # (the next one waits for the fight's end by itself)
        t = await until(page, "(() => { const t = window.__rpgx.teachNow41(); return t && t.id === 'unlock_build' ? t : null; })()", 12, 150)
    hole = t and t['holes'] and t['holes'][0]
    btn = await R("(() => { const r = document.getElementById('build-btn').getBoundingClientRect(), a = document.getElementById('app').getBoundingClientRect(); return [r.left - a.left + r.width / 2, r.top - a.top + r.height / 2]; })()")
    check(bool(t) and t['id'] == 'unlock_build' and t['card'] == 'unlock' and t['title'] == 'Building' and hole and abs(hole[0] - btn[0]) < 4 and abs(hole[1] - btn[1]) < 4,
          f"{mode}: Building opens: time stops, the card and the hammer button in colour ({t and t['id']}, {hole}, {btn})")
    await page.screenshot(path=str(OUT / f'{mode}_unlock.jpg'), quality=72)
    if touch: await page.tap('#unlock-ok')
    else: await page.keyboard.press('Enter')
    await page.wait_for_timeout(500)
    check(await R("window.__rpgx.teachNow41()") is None and await R("document.getElementById('unlock').hidden"), f"{mode}: {'Got it' if touch else 'Enter'} goes on")

async def world(page, mode, touch):
    R = lambda js: page.evaluate(js)
    # Execute
    await R("window.__rpgx.foes(1)"); await page.wait_for_timeout(1500); await R("window.__rpgx.stagger(20)")
    b = await until(page, "(() => { const b = document.getElementById('finish-btn'); return !b.hidden ? [b.querySelector('b').textContent, !!b.querySelector('.ex-ico svg'), b.getBoundingClientRect().width] : null; })()", 10, 150)
    check(bool(b) and b[0] == 'Execute' and b[1] and b[2] > 120, f"{mode}: the finisher's button: Execute, with the axe ({b})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_execute.jpg'), quality=72)
    if touch: await page.tap('#finish-btn')
    else: await page.keyboard.press('KeyF')
    done = await until(page, "(() => { const f = window.__rpgx.foe(); return !f || f.dead ? 'down' : null; })()", 10, 150)
    check(bool(done), f"{mode}: and it executes the foe")
    # the sounds
    n = await R("window.__rpgx.sounds41()")
    check(len(n) == 15 and not any(':' in x for x in n), f"{mode}: every new sound plays ({n})")
    v = await R("window.__rpgx.voice41('n_quake')")
    check(bool(v) and v['secs'] > 2, f"{mode}: the narrator's voice decodes ({v})")
    await R("window.__rpgx.teleport(203.32, -114.92, 0)")
    beds = await until(page, "(() => { const b = window.__rpgx.beds41(); return b && b.town > 0.6 ? b : null; })()", 15, 300)
    check(bool(beds) and beds['water'] > 0.05, f"{mode}: in Millford: the town's murmur, the lake near ({beds})")
    await R("window.__rpgx.teleport(-300, -300, 0)")
    beds = await until(page, "(() => { const b = window.__rpgx.beds41(); return b && b.town === 0 ? b : null; })()", 15, 300)
    check(bool(beds), f"{mode}: out in the land: no town ({beds})")
    s = await R("window.__rpgx.scars40()[0]")
    await R(f"window.__rpgx.teleport({s['x']} - 20, {s['z']}, 0)"); await R(f"window.__rpgx.scarOpen40('{s['id']}')")
    await R("window.__rpgx.narr41(true)")
    beds = await until(page, "(() => { const b = window.__rpgx.beds41(); return b && b.rift > 0.4 ? b : null; })()", 15, 300)
    check(bool(beds), f"{mode}: by an open rift: its hum ({beds})")
    said = await R("window.__rpgx.narrate41('rift_open')")
    check(said['ok'] and said['shown'] and 'wound' in said['text'], f"{mode}: the narrator at a rift ({said['text']})")
    if mode == 'desk': await page.wait_for_timeout(900); await page.screenshot(path=str(OUT / f'{mode}_narrator.jpg'), quality=72)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            touch = mode == 'phone'
            ctx, page, errs = await new_player(b, args)
            await opening(page, mode, touch)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs and not errs, f"{mode}: no problems, no page errors in the opening ({probs[:3]}, {errs[:3]})")
            await ctx.close()
            ctx, page, errs = await start(b, args)
            await world(page, mode, touch)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs, f"{mode}: no problems logged ({probs[:3]})")
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
