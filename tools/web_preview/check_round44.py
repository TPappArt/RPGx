"""Round 44 browser checks (owner, 2026-12-23: "break the cariage not destroy it and not kill the first quest guy ... defend
them from the waves from the portal. they help you in the fight each does 20% of your damage. boss has 20% less hp"), as a
new player on a computer and on a phone:
  - the boulder breaks the wagon where it stands; Oswin and Lissa are still there;
  - the rift opens: they take up an axe and a bow; three waves, with a row saying which and how they are; some foes are
    after them; one knocked down is helped up by standing close; both down: the wave comes again;
  - the Riftborn with a fifth less health; it falls: Oswin asks for the beacon himself, by the broken wagon, Lissa beside him;
  - the beacon, back to Oswin, and Lissa's walk down can be taken; no problems, no page errors.

    python3 tools/web_preview/check_round44.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import until
from check_round40 import new_player
OUT = pathlib.Path('/tmp/rpgx_round44'); OUT.mkdir(exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)
DIS = "window.__rpgx.dis40()"
def when(cond): return f"(() => {{ const d = {DIS}; return d && ({cond}) ? d : null; }})()"

async def play(page, mode, touch):
    R = page.evaluate
    shot = lambda n: page.screenshot(path=str(OUT / f'{mode}_{n}.png'))
    await R("document.getElementById('opening-go').click()")
    d = await until(page, when("d.stage === 'calm'"), 8)
    w = await R("window.__rpgx.wagon44()")
    check(bool(d) and d['wagon'] and not w['broken'] and sorted(w['people']) == ['event_o40_lissa', 'event_o40_oswin'], f"{mode}: before it: the wagon whole, one Oswin, one Lissa ({w['people']})")
    d = await until(page, when("d.broken"), 60, 150)
    w = await R("window.__rpgx.wagon44()"); t = await R("document.getElementById('toast').textContent")
    check(bool(d) and d['people'] == 2 and w['broken'] and w['block'] and not d['wagon'], f"{mode}: the boulder breaks the wagon where it stands; Oswin and Lissa are still there ({w})")
    check('breaks the wagon' in t, f"{mode}: a line says so ({t[:60]})")
    await page.wait_for_timeout(600); await shot('broken')
    d = await until(page, when("d.stage === 'hounds' && d.foes.length"), 60, 150)
    check(bool(d) and [h['id'] for h in d['helpers']] == ['oswin', 'lissa'] and len(d['foes']) == 2, f"{mode}: the first wave, and they fight beside you ({d and d['foes']}, {d and d['helpers']})")
    check(bool(d) and {f['on'] for f in d['foes']} == {'you', 'oswin'}, f"{mode}: one after you, one after Oswin")
    row = await until(page, "(() => { const e = document.querySelector('#quest-tracker .q.event'); return e && !document.getElementById('quest-tracker').hidden ? e.textContent : null; })()", 10, 150)
    check(bool(row) and 'Wave 1 of 3' in row and 'Oswin' in row and 'Lissa' in row, f"{mode}: a row says which wave and how they are ({row})")
    await page.wait_for_timeout(1500); await shot('wave1')
    # one down: stand close and they get up
    await R("window.__rpgx.hurt44('lissa', 9999)")
    d = await until(page, when("d.helpers[1] && d.helpers[1].down"), 8, 150)
    t = await R("document.getElementById('toast').textContent")
    check(bool(d) and 'Lissa is down' in t, f"{mode}: Lissa knocked down, and a line says what to do ({t})")
    x, z = d['helpers'][1]['at']
    await R(f"window.__rpgx.teleport({x + 1}, {z}, 0)")
    d = await until(page, when("d.helpers[1] && !d.helpers[1].down"), 40, 200)
    check(bool(d), f"{mode}: standing close helps her up ({d and d['helpers'][1]})")
    # both down: the same wave again
    d = await R(DIS)
    if d['stage'] == 'hounds' and d['foes']:
        wave = d['wave']
        await R("window.__rpgx.hurt44('lissa', 9999); window.__rpgx.hurt44('oswin', 9999)")
        d = await until(page, when("!d.foes.length && d.helpers.every((h) => !h.down && h.hp === h.max)"), 20, 100)
        check(bool(d) and d['wave'] == wave, f"{mode}: both down: they are up again and the wave starts over")
        d = await until(page, when("d.foes.length"), 60, 200)
        check(bool(d) and d['wave'] == wave, f"{mode}: here it comes again (wave {d and d['wave'] + 1})")
    for n, size in [(1, 3), (2, 4)]:
        await R("window.__rpgx.killDis40()")
        d = await until(page, when(f"d.wave === {n} && d.foes.length"), 90, 250)
        check(bool(d) and len(d['foes']) == size and len({f['on'] for f in d['foes']}) == 3, f"{mode}: wave {n + 1}: {size}, after all three of you ({d and [f['on'] for f in d['foes']]})")
        await page.wait_for_timeout(1500); await shot(f'wave{n + 1}')
    await R("window.__rpgx.killDis40()")
    d = await until(page, when("d.stage === 'boss' && d.boss"), 60, 250)
    hp = await R("window.__rpgx.bossHp44()")
    check(bool(d) and hp == 756, f"{mode}: the Riftborn comes out with a fifth less health than before (945) ({hp})")
    d = await until(page, when("d.helpers.length === 2 && d.helpers.some((h) => h.engaged)"), 40, 200)
    hp2 = await until(page, "(() => { const h = window.__rpgx.bossHp44(); return h && h < 756 ? h : null; })()", 60, 250)
    check(bool(d) and bool(hp2), f"{mode}: they fight it with you ({hp2})")
    await shot('boss')
    await R("window.__rpgx.teleport(493, -55, 1)")          # (further off than a talk usually reaches: he calls you over)
    await R("window.__rpgx.killDis40()")
    d = await until(page, when("d.stage === 'done'"), 60, 250)
    w = await R("window.__rpgx.wagon44()")
    check(bool(d) and sorted(w['people']) == ['o25_oswin', 'o44_lissa'] and w['broken'], f"{mode}: it is over: Oswin and Lissa by the broken wagon ({w})")
    dlg = await until(page, "(() => { const d = document.getElementById('dialog'); return d.hidden ? null : d.textContent; })()", 30, 250)
    check(bool(dlg) and 'Oswin Tarry' in dlg and 'beacon' in dlg, f"{mode}: Oswin himself asks you to light the beacon ({(dlg or '')[:110]})")
    await page.wait_for_timeout(1500)
    check(await R("!document.getElementById('dialog').hidden"), f"{mode}: and the talk stays open")
    await shot('oswin')
    check(await R("document.getElementById('unlock').hidden"), f"{mode}: no lesson about something new in the middle of it")
    await R("document.querySelector('#dialog-actions .btn.primary').click()"); await page.wait_for_timeout(600)
    q = await R("window.__rpgx.q23('o25_1')")
    check(q['stage'] == 'active', f"{mode}: taken ({q['stage']})")
    await R("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
    await page.wait_for_timeout(400); await shot('after')
    # the girl's quest
    for qid in ('o25_1', 'o25_2', 'o25_3'): await R(f"window.__rpgx.questDone('{qid}')")
    await R("window.__rpgx.acceptQuest('o25_4')")
    p = await until(page, "(() => { const w = window.__rpgx.wagon44(), q = window.__rpgx.q18('o25_4'); return q.escorts.includes('o25_4') && !w.people.includes('o44_lissa') && w.people.includes('o25_oswin') ? q : null; })()", 20, 250)
    check(bool(p) and 'o25_4' in (p.get('escorts') or []), f"{mode}: Lissa's walk down: she waits by the wagon for you, once ({p and p.get('escorts')})")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            if len(sys.argv) > 1 and mode not in sys.argv[1:]: continue
            ctx, page, errs = await new_player(b, args)
            await play(page, mode, mode == 'phone')
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs and not errs, f"{mode}: no problems, no page errors ({probs[:3]}, {errs[:3]})")
            await ctx.close()
        await b.close()
    print(f"{len(fails)} FAILED" if fails else 'ALL PASS')
    sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main())
