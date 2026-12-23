"""Round 46 browser checks (owner, 2026-12-23, a list after playing), as a new player on a computer and on a phone:
  - three new games in a row through "Start over": the path screen is drawn each time (it was a white sheet from the second
    on), each path shows its panel, and the last game's boss does not come along;
  - no path has its first skill before level 3; then each has its own, with its own picture;
  - every beast of the opening's waves has a body (the third wave's Thornspitter had none);
  - in that fight the screen keeps quiet: long lines, speech and the pick-up button stay away;
  - the Riftborn down: time stops, the bag opens, the weapon it left goes into your hand, then Oswin talks;
  - no trail of lights to the quest; a dungeon's quest says "first reach level 6", its marker leads to work, its way in is shut;
    at 6 it opens and the marker leads there; at the bottom: "Task fulfilled";
  - no problems, no page errors.

    python3 tools/web_preview/check_round46.py   (after build.py; exit 1 on a failure)
"""
import asyncio, io, pathlib, sys
from PIL import Image, ImageStat
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import until, PAGE, THREE
OUT = pathlib.Path('/tmp/rpgx_round46'); OUT.mkdir(exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)
DIS = "window.__rpgx.dis40()"
def when(c): return f"(() => {{ const d = {DIS}; return d && ({c}) ? d : null; }})()"

async def create(page, mode, path, n):
    R = page.evaluate
    if n: 
        await R("window.__rpgx.menu46()"); await page.wait_for_timeout(600)
        await R("[...document.querySelectorAll('#slot-list .slot button')].find((b) => b.textContent === 'New game').click()"); await page.wait_for_timeout(500)
        await R("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Start over').click()")
    else: await R("document.querySelector('#slot-list .slot .btn.primary').click()")
    await page.wait_for_timeout(1000)
    await page.fill('#name-input', 'Ida'); await R("document.getElementById('create-begin').click()"); await page.wait_for_timeout(2500)
    await R(f"document.querySelector('#pp-cards [data-path={path}]').click()"); await page.wait_for_timeout(2500)
    check(await R("document.getElementById('unlock').hidden"), f"{mode}: no card from the last game over it")
    png = await page.screenshot(path=str(OUT / f'{mode}_path{n}.png'))
    im = Image.open(io.BytesIO(png)).convert('RGB').crop((0, 0, 300, 300)); mean = sum(ImageStat.Stat(im).mean) / 3; dev = sum(ImageStat.Stat(im).stddev) / 3
    name = await R("document.getElementById('pp-name').textContent"); want = {'melee': 'Warrior', 'ranged': 'Ranger', 'magic': 'Mage'}[path]
    check(mean < 200 and dev > 8 and name == want, f"{mode}: new game {n + 1}: the path screen is drawn (brightness {mean:.0f}, not a white sheet), {name}")
    await R("document.getElementById('pp-begin').click()"); await page.wait_for_timeout(2200)

async def play(page, mode, touch):
    R = page.evaluate
    skills = "(() => window.__rpgx.skills46())()"
    for n, path in enumerate(['ranged', 'magic', 'melee']):
        await create(page, mode, path, n)
        s = await R(skills)
        check(s['cls'] == path and s['first'] is None, f"{mode}: {path}: no first skill at level 1 ({s})")
        if n < 2:
            await R("window.__rpgx.setLevel(3)"); s = await R(skills)
            check(s['first'] == {'ranged': 'Heel Shot', 'magic': 'Force Push'}[path], f"{mode}: {path}: its own at level 3 ({s})")
        if n == 1:                      # start over with the boss out
            await R("document.getElementById('opening-go').click()")
            for k in range(3):
                await until(page, when(f"d.wave === {k} && d.foes.length"), 90, 250); await R("window.__rpgx.killDis40()")
            await until(page, when("d.stage === 'boss' && d.boss"), 60, 250)
    d = await R(DIS)
    check(d['boss'] is None, f"{mode}: the last game's Riftborn stays in the last game")
    await R("document.getElementById('opening-go').click()")
    for k in range(3):
        d = await until(page, when(f"d.wave === {k} && d.foes.length"), 120, 250)
        await page.wait_for_timeout(700)
        b = await R("window.__rpgx.bodies46()")
        check(len(b) == [2, 3, 4][k] and all(x['body'] for x in b), f"{mode}: wave {k + 1}: every one of them has a body ({b})")
        if k == 1:
            await R("window.__rpgx.say46('This is a long line of story that nobody wants over the middle of a fight, however good it is.')")
            t = await R("document.getElementById('toast').textContent")
            await R("window.__rpgx.say46('Defend them!')"); t2 = await R("[document.getElementById('toast').textContent, document.getElementById('toast').classList.contains('small')]")
            check('long line' not in t and t2 == ['Defend them!', True], f"{mode}: in the fight long lines stay away, short ones are small ({t}, {t2})")
        if k == 2: await page.screenshot(path=str(OUT / f'{mode}_wave3.png'))
        await R("window.__rpgx.killDis40()")
    await until(page, when("d.stage === 'boss' && d.boss && d.boss.state === 'hostile'"), 60, 250)
    await page.wait_for_timeout(2500)
    q = await R("window.__rpgx.quiet46()")
    check(q['quiet'] and not q['bubbles'] and not q['interact'] and len(q['toast']) <= 44, f"{mode}: the Riftborn's fight: nothing in the way ({q})")
    await page.screenshot(path=str(OUT / f'{mode}_boss.png'))
    await R("window.__rpgx.teach41(true)"); await R("window.__rpgx.killDis40()")
    # the lesson
    T = "(() => window.__rpgx.teachNow41())()"
    t = await until(page, "(() => { const t = window.__rpgx.teachNow41(); return t && t.id === 'loot_bag' ? t : null; })()", 60, 250)
    check(bool(t) and 'Sword' in t['text'] and t['holes'], f"{mode}: the Riftborn down: time stops and points at your bag ({t and t['text']} {t and t['how']})")
    await page.screenshot(path=str(OUT / f'{mode}_lesson1.png'))
    if touch: await page.tap('#me-face')
    else: await page.keyboard.press('KeyI')
    t = await until(page, "(() => { const t = window.__rpgx.teachNow41(); return t && t.id === 'loot_wear' && t.holes.length ? t : null; })()", 20, 200)
    check(bool(t) and not await R("document.getElementById('bag').hidden"), f"{mode}: the bag is open, the new weapon lit ({t and t['text']})")
    seen = await R("(() => { const r = document.querySelector('#bag-grid .tile.lesson').getBoundingClientRect(), b = document.getElementById('bag').getBoundingClientRect(), w = document.querySelector('.lesson-say').getBoundingClientRect(); return r.top >= b.top && r.bottom <= Math.min(b.bottom, innerHeight) && w.height > 20 && w.top < innerHeight; })()")
    check(seen, f"{mode}: both the weapon and the words can be seen")
    await page.wait_for_timeout(500); await page.screenshot(path=str(OUT / f'{mode}_lesson2.png'))
    for _ in range(2 if touch else 1):
        if touch: await page.tap('#bag-grid .tile.lesson')
        else: await page.click('#bag-grid .tile.lesson')
        await page.wait_for_timeout(500)
    w = await until(page, "(() => { const w = window.__rpgx.held46(); return w.r === 'green' && !window.__rpgx.teachNow41() ? w : null; })()", 10, 200)
    check(bool(w), f"{mode}: it is in your hand ({w})")
    dlg = await until(page, "(() => { const d = document.getElementById('dialog'); return d.hidden ? null : d.textContent; })()", 30, 250)
    check(bool(dlg) and 'beacon' in dlg and await R("document.getElementById('bag').hidden"), f"{mode}: the bag closes and Oswin talks")
    await R("window.__rpgx.teach41(false)")
    await R("document.querySelector('#dialog-actions .btn.primary').click()"); await page.wait_for_timeout(300)
    await R("document.querySelector('#dialog [data-close=dialog]').click()")
    # dungeons
    for qid in ('o25_1', 'o25_2', 'o25_3', 'o25_4', 'thinning_the_pack', 'story_02'): await R(f"window.__rpgx.questDone('{qid}')")
    await R("window.__rpgx.setLevel(4)"); await R("window.__rpgx.acceptQuest('story_03')"); await R("window.__rpgx.track46('quest:story_03')"); await page.wait_for_timeout(700)
    g = await R("window.__rpgx.den46('story_03')")
    check(g['locked'] and 'First reach level 6 (you are 4)' in g['tracker'] and g['bar'] and g['target'] == 'Work for your level', f"{mode}: at level 4 the den's quest says so, with a bar, and the marker leads to work ({g})")
    await page.screenshot(path=str(OUT / f'{mode}_ready.png'))
    await R("window.__rpgx.enter46('sandscar_den')"); await page.wait_for_timeout(500)
    check(not await R("window.__rpgx.inDen46()") and 'level 6' in await R("document.getElementById('toast').textContent"), f"{mode}: the way in is shut")
    await R("window.__rpgx.setLevel(6)"); await page.wait_for_timeout(2600)
    g = await R("window.__rpgx.den46('story_03')")
    check(not g['locked'] and 'Go into Sandscar Den' in g['tracker'] and g['target'] == 'Sandscar Den', f"{mode}: at 6 it opens and the marker leads there ({g})")
    await R("window.__rpgx.enter46('sandscar_den')")
    ok = await until(page, "window.__rpgx.inDen46()", 30, 300)
    g = await R("window.__rpgx.den46('story_03')")
    check(bool(ok) and 'Chambers cleared: 0 / 5' in g['tracker'], f"{mode}: inside, your list counts the chambers ({g['tracker']})")
    await R("window.__rpgx.denClear46()")
    b = await until(page, "(() => { const b = window.__rpgx.bannerText(); return b.shown && /fulfilled/i.test(b.kicker) ? b : null; })()", 15, 100)
    check(bool(b) and b['name'] == 'Thieves in the Hill', f"{mode}: at the bottom: {b}")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 760}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            if len(sys.argv) > 1 and mode not in sys.argv[1:]: continue
            ctx = await b.new_context(**args); page = await ctx.new_page(); errs = []
            await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
            page.on('pageerror', lambda e: errs.append(str(e)))
            await page.goto('file://' + str(PAGE) + '#test&nolab'); await page.wait_for_timeout(3300)
            await page.evaluate("window.__rpgx.teach41(false); window.__rpgx.intro41(false); window.__rpgx.narr41(false)")
            await play(page, mode, mode == 'phone')
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs and not errs, f"{mode}: no problems, no page errors ({probs[:3]}, {errs[:3]})")
            await ctx.close()
        await b.close()
    print(f"{len(fails)} FAILED" if fails else 'ALL PASS')
    sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main())
