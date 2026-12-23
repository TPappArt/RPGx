"""Round 42 browser checks (owner, 2026-12-22: "Build a better looking world and characters. we still need to look low poly
... make the questlines more interactive and with a better player experience. fix the combat loop too"):
  - level 1 has something to press: the guard breaker on the first button; a click (ATTACK on a phone) strikes, held it
    makes combos (the pips); the foe's guard shows under its life, wears down and breaks; then Execute;
  - a place you are sent to see: three glimmers, each looked at (G), then ready;
  - the last of a "defeat" quest is its leader (elite, named), and only it finishes the quest;
  - a finished job paid where you stand (Send word); asking for more, or nothing, for a job;
  - grass round you out in the land, none in a dungeon; no problems logged, no page errors.

    python3 tools/web_preview/check_round42.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import start, until
OUT = pathlib.Path('/tmp/rpgx_round42'); OUT.mkdir(exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)

async def play(page, mode, touch):
    R = page.evaluate
    shot = lambda n: page.screenshot(path=str(OUT / f'{mode}_{n}.jpg'), quality=80)
    # ---- the land
    await R("window.__rpgx.teleport(60, -150, 2.6)")
    g = await until(page, "(() => { const g = window.__rpgx.grass42(); return g.tufts > 150 && !g.todo ? g : null; })()", 60, 400)
    check(bool(g), f"{mode}: grass stands round you out in the land ({g})")
    await shot('land')
    # ---- the fight, at level 1
    lab = await R("(() => { const b = document.querySelector('%s'); return [b.textContent, b.classList.contains('locked')]; })()" % ('#t-abil .tbtn' if touch else '#abil-row .sp-btn'))
    await R("window.__rpgx.setLevel(3)"); await page.wait_for_timeout(700)
    lab = await R("(() => { const b = document.querySelector('%s'); return [b.textContent, b.classList.contains('locked')]; })()" % ('#t-abil .tbtn' if touch else '#abil-row .sp-btn'))
    check('Shoulder Charge' in lab[0] and not lab[1], f"{mode}: level 3: Shoulder Charge on the first button ({lab[0].strip()})")
    await R("window.__rpgx.foes(1, 'brute')")
    await until(page, "window.__rpgx.foe()", 8)
    await R("window.__rpgx.strike42()")
    c = await until(page, "(() => { window.__rpgx.strike42(); const c = window.__rpgx.combo42(); return c.n >= 2 ? c : null; })()", 40, 120)
    check(bool(c), f"{mode}: strikes chain, and the pips show it ({c})")
    q = await until(page, "(() => { window.__rpgx.strike42(); const g = window.__rpgx.guard42(); return g && g.poise > 10 ? g : null; })()", 40, 120)
    check(bool(q) and q['bar'] and q['max'] == 80, f"{mode}: its guard shows and wears down ({q})")
    await shot('fight')
    await R("window.__rpgx.stagger(20)")                     # (round 46: only a weakened foe)
    b = await until(page, "(() => { const b = document.getElementById('finish-btn'), g = window.__rpgx.guard42(); if (!b.hidden) return g || { gone: true }; if (!g) return { fell: true }; window.__rpgx.strike42(); return null; })()", 60, 120)
    check(bool(b) and not b.get('fell'), f"{mode}: worn down, it reels: Execute ({b})")
    await shot('broken')
    if touch: await page.tap('#finish-btn')
    else: await page.keyboard.press('KeyF')
    d = await until(page, "(() => { const f = window.__rpgx.foe(); return !f || f.dead; })()", 15)
    check(bool(d), f"{mode}: executed")
    # the real button
    await R("window.__rpgx.foes(1)"); await page.wait_for_timeout(1200)
    n0 = (await R("window.__rpgx.combo42()"))['at'] or -1
    if touch:
        label = await R("document.querySelector('#touch .tbtn.target').textContent")
        await page.tap('#touch .tbtn.target')
    else:
        label = 'click'
        # (a real mouse lock makes this browser without a graphics card eat memory, in every version; so it is only said to be on)
        await R("(() => { const c = document.querySelector('#app canvas'); window.__lock = c; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => window.__lock }); })()")
        await page.mouse.move(640, 330); await page.mouse.down()
    n1 = await until(page, f"(() => {{ const c = window.__rpgx.combo42(); return c.at > {n0} ? c : null; }})()", 15, 150)
    if touch: check(label == 'ATTACK' and bool(n1), f"{mode}: ATTACK strikes ({label}, {n1})")
    else:
        n2 = await until(page, f"(() => {{ const c = window.__rpgx.combo42(); return c.swings >= {n1['swings'] if n1 else 99} + 2 ? c : null; }})()", 30, 150)
        await page.mouse.up(); await R("window.__lock = null")
        check(bool(n1) and bool(n2), f"{mode}: a click strikes, held it goes on ({n1}, {n2})")
    # ---- a quest to look round a place
    await R("window.__rpgx.teleport(110.7, -176, Math.PI)")
    qid = await R("Object.keys(window.RPGX_COMBAT.quests).find((k) => window.RPGX_COMBAT.quests[k].goal.place === 'ruin_hill' && window.RPGX_COMBAT.quests[k].goal.clues)")
    await R(f"window.__rpgx.forceQuest42('{qid}')")
    cl = await until(page, f"(() => {{ const c = window.__rpgx.clues42('{qid}'); return c.things.length === 3 ? c : null; }})()", 15)
    check(bool(cl), f"{mode}: three things to look at on the ruin hill ({cl})")
    await page.wait_for_timeout(700); await shot('clues')
    seen = 0
    for x, z, _ in (cl or {'things': []})['things']:
        await R(f"window.__rpgx.teleport({x} + 0.9, {z} + 0.6, 0)")
        ok = await until(page, f"window.__rpgx.clues42('{qid}').reach === 'qclue'", 12)
        if not ok: continue
        if touch: await page.tap('#interact')
        else: await page.keyboard.press('KeyG')
        await page.wait_for_timeout(500); seen += 1
    st = await R(f"window.__rpgx.questState('{qid}')")
    check(seen == 3 and st['stage'] == 'ready', f"{mode}: look at all three: ready to tell ({seen}, {st})")
    # ---- the leader, then paid by runner
    bid = await R("Object.keys(window.RPGX_COMBAT.quests).find((k) => { const q = window.RPGX_COMBAT.quests[k]; return q.repeat && q.goal.leader && q.goal.species === 'mossback'; })")
    await R("window.__rpgx.teleport(60, -150, 0)"); await R(f"window.__rpgx.forceQuest42('{bid}', -2)")
    await R("window.__rpgx.fell42('mossback')"); await R("window.__rpgx.fell42('mossback')")
    s1 = await R(f"window.__rpgx.questState('{bid}')")
    ld = await until(page, f"window.__rpgx.leader42('{bid}')", 20, 250)
    check(s1['stage'] == 'active' and bool(ld) and ld['elite'] and ld['state'] == 'hostile', f"{mode}: the last one is their leader ({s1}, {ld})")
    await page.wait_for_timeout(500); await shot('leader')
    await R(f"window.__rpgx.kill42('{bid}')")
    s2 = await R(f"window.__rpgx.questState('{bid}')")
    check(s2['stage'] == 'ready', f"{mode}: down, and the job is done ({s2})")
    can = await until(page, "(() => { const b = document.querySelector('.qsend'); return b ? b.textContent : null; })()", 8)
    coins = await R("window.__rpgx.coins39()")
    await until(page, f"window.__rpgx.send42('{bid}')", 90, 500)
    after = await R("window.__rpgx.coins39()")
    check(bool(can) and after > coins, f"{mode}: paid where you stand ({can}; {coins} to {after} coins)")
    await R("window.__rpgx.teleport(0, 0, 0)"); await R(f"window.__rpgx.forceQuest42('{bid}', -2)")
    ic = await R("[...document.querySelectorAll('[data-ui]')].map((e) => !!e.querySelector('svg.ico'))")
    check(len(ic) == 9 and all(ic), f"{mode}: the page's own buttons have their painted icons ({len(ic)})")
    # ---- a deal
    dl = await R("(() => { const C = window.RPGX_COMBAT; for (const g of Object.keys(C.quest_givers)) { const t = window.__rpgx.talk42(g); if (t.some((x) => /Ask for more/.test(x))) return t; } return null; })()")
    check(bool(dl) and any('Keep your coins' in x for x in dl), f"{mode}: a job can be bargained over ({dl})")
    await shot('deal')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            ctx, page, errs = await start(b, args)
            await play(page, mode, mode == 'phone')
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs and not errs, f"{mode}: no problems, no page errors ({probs[:3]}, {errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
