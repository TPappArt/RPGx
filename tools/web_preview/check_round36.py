"""Round 36 browser checks (round 28's plan; owner 2026-12-06: "continue"): Rift Trials and the new kinds of quest.
  - three rift gates (Millford, Tidemark, Brightwater) stand in their towns; G at one offers a ticket at your level;
  - a bought ticket takes you to the trial's floor (its own look); five waves and the Gatebreaker against the clock, its
    own music, then a chest with gear and the way back to the gate; the record kept;
  - out of time: the trial ends and you are back at the gate;
  - a quest of each new kind: defend (three waves), hold (the ring fills, drains outside), chase (the thief runs, you catch
    them), rescue (the clock, the guards, G frees the captive; too late starts it again);
  - no problems logged, no page errors, on a desk and a phone.

    python3 tools/web_preview/check_round36.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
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

async def until(page, js, secs=10, step=250):
    v = None
    for _ in range(int(secs * 1000 / step)):
        v = await page.evaluate(js)
        if v: return v
        await page.wait_for_timeout(step)
    return v

async def trial_checks(page, mode):
    R = lambda js: page.evaluate(js)
    g = await R("window.__rpgx.gates()")
    check(len(g['gates']) == 3 and g['meshes'] == 3 and {x['place'] for x in g['gates']} == {'fr_millford', 'fr_tidemark', 'fr_brightwater'}, f"{mode}: three rift gates, in Millford, Tidemark and Brightwater ({[x['place'] for x in g['gates']]})")
    await R("window.__rpgx.setLevel(12)")
    await R("document.getElementById('lab36-gate').click()"); await page.wait_for_timeout(700)
    kind = await R("window.__rpgx.reachKind()")
    check(kind == 'gate', f"{mode}: at Millford's gate, G is for the Rift Trial ({kind})")
    await R("window.__rpgx.coins(10)")
    await R("window.__rpgx.interact()"); await page.wait_for_timeout(400)
    d = await R("(() => { const b = document.getElementById('gate-go'); return { open: !document.getElementById('dialog').hidden, name: document.getElementById('dialog-name').textContent, text: document.getElementById('dialog-text').textContent, btn: b && b.textContent, off: b && b.disabled }; })()")
    check(d['open'] and d['name'] == 'Rift Trial' and 'Five waves' in d['text'] and d['off'] and 'Not enough' in d['btn'], f"{mode}: the gate's card: five waves and the Gatebreaker; 10 coins are not enough ({d['btn']})")
    await R("document.querySelector('[data-close=dialog]') ? document.querySelector('[data-close=dialog]').click() : null"); await page.wait_for_timeout(200)
    await R("window.__rpgx.coins(5000)")
    await R("window.__rpgx.interact()"); await page.wait_for_timeout(400)
    price = await R("+document.getElementById('gate-go').textContent.replace(/\\D+/g, '')")
    await R("document.getElementById('gate-go').click()")
    st = await until(page, "(() => { const s = window.__rpgx.trialState(); return s && s.look && s.inside ? s : null; })()", 8)
    coins = await R("window.__rpgx.coins()")
    check(bool(st) and st['state'] == 'countdown' and st['level'] == 12 and coins == 5000 - price and price == 30 + 6 * 12, f"{mode}: a ticket ({price} coins) and you are on the trial's floor, its own look, the rift about to open ({st and st['state']}, level {st and st['level']})")
    # the waves
    seen, boss, music = [], None, set()
    for w in range(5):
        st = await until(page, f"(() => {{ const s = window.__rpgx.trialState(); return s && s.state === 'wave' && s.wave === {w + 1} && s.alive > 0 ? s : null; }})()", 16)
        if not st: print('   (wave', w + 1, 'not seen:', await R("window.__rpgx.trialState()"), ')'); break
        seen.append(st['alive'])
        await page.wait_for_timeout(1600)
        music.add((await R("window.__rpgx.musicNow()"))['id'])
        if st.get('boss'): boss = [f for f in st['foes'] if f['chief']]
        await R("window.__rpgx.killTrialFoes()")
    st = await until(page, "(() => { const s = window.__rpgx.trialState(); return s && s.state === 'won' ? s : null; })()", 6)
    check(len(seen) == 5 and bool(st), f"{mode}: five waves came out of the rift and fell ({seen}); won in {st and round(st['used'])} s")
    check(bool(st) and st['inside'], f"{mode}: ... and you stood on the trial's floor all along (no falling off the world)")
    check(bool(boss) and boss[0]['name'] == 'The Gatebreaker', f"{mode}: the last wave: the Gatebreaker, a chief ({boss})")
    check('trial' in music and 'boss' in music, f"{mode}: the trial's own music, and a boss's for the Gatebreaker ({sorted(music)})")
    chest = await R("window.__rpgx.trialChest()")
    gear = [x for c in chest for x in c['items'] if x['il']]
    check(len(chest) == 1 and len(gear) >= 3 and all(x['r'] in ('blue', 'purple', 'orange') for x in gear), f"{mode}: a chest in the middle: gear at the trial's item level, blue at the least (under par) ({gear})")
    stats = await R("window.__rpgx.trialStats()")
    check(stats['tried'] == 1 and stats['won'] == 1 and stats['best'] > 0, f"{mode}: the record kept ({stats})")
    # the way back
    await R("window.__rpgx.toTrialExit()")
    back = await until(page, "(() => { const s = window.__rpgx.trialState(), w = window.__rpgx.where(), f = window.__rpgx.gateFront(0); return !s && Math.hypot(w.x - f.x, w.z - f.z) < 4 ? w : null; })()", 8)
    check(bool(back), f"{mode}: the portal back: at Millford's gate again ({back})")
    check(not await R("window.__rpgx.trialChest().length"), f"{mode}: the trial's chest stays behind")
    # out of time
    await page.wait_for_timeout(1600)                       # (the loading screen lifts)
    await R("document.getElementById('lab36-trial').click()")
    await until(page, "(() => { const s = window.__rpgx.trialState(); return s && s.state === 'wave' ? s : null; })()", 14)
    await R("window.__rpgx.trialClock(0.5)")
    st = await until(page, "(() => { const s = window.__rpgx.trialState(); return s && s.state === 'failed' ? s : null; })()", 4)
    check(bool(st) and st['why'] == 'time' and st['alive'] == 0, f"{mode}: out of time: the trial ends, the foes go ({st and st['why']})")
    back = await until(page, "(() => { const s = window.__rpgx.trialState(), w = window.__rpgx.where(), f = window.__rpgx.gateFront(0); return !s && Math.hypot(w.x - f.x, w.z - f.z) < 4 ? w : null; })()", 12)
    stats = await R("window.__rpgx.trialStats()")
    check(bool(back) and stats['tried'] == 2 and stats['won'] == 1, f"{mode}: ... and back at the gate a moment later ({stats})")

async def task_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R("window.__rpgx.setLevel(30)")
    # defend
    await page.wait_for_timeout(1600)                       # (the loading screen lifts)
    await R("window.__rpgx.takeTask('fq_hollins_1')")
    t = await until(page, "window.__rpgx.taskState()", 6)
    check(bool(t) and t['kind'] == 'defend' and t['state'] == 'wait' and t['people'] and t['props'] >= 3, f"{mode}: defend: Tam and the pens are there as you come ({t and t['state']}, {t and t['people']})")
    await R(f"window.__rpgx.teleport({t['x']} + 6, {t['z']} + 6, 0)")
    waves = []
    for w in range(3):
        # (round 39: the break between waves is game time; a software-drawn page runs it slower than the wall clock)
        t = await until(page, "(() => { const t = window.__rpgx.taskState(); return t && t.state === 'wave' && t.alive > 0 ? t : null; })()", 30)
        if not t: break
        waves.append(t['alive'])
        await R("window.__rpgx.killTaskFoes()"); await page.wait_for_timeout(500)
    q = await until(page, "(() => { const q = window.__rpgx.questState('fq_hollins_1'); return q.stage === 'ready' ? q : null; })()", 6)
    check(waves == [3, 4, 5] and bool(q), f"{mode}: three waves come (3, 4, 5) and fall: the quest is done ({waves}; {q})")
    # hold
    await R("window.__rpgx.takeTask('mapmakers_errands_1')")
    t = await until(page, "window.__rpgx.taskState()", 6)
    await R(f"window.__rpgx.teleport({t['x']} + 1, {t['z']} + 1, 0)"); await until(page, "(() => { const t = window.__rpgx.taskState(); return t && t.held >= 0.9; })()", 12)
    t1 = await R("window.__rpgx.taskState()")
    await R(f"window.__rpgx.teleport({t['x']} + 14, {t['z']}, 0)"); await page.wait_for_timeout(1200)
    t2 = await R("window.__rpgx.taskState()")
    check(t1 and t1['state'] == 'hold' and t1['held'] >= 0.8 and t2['held'] < t1['held'] + 0.2, f"{mode}: hold: in the ring it fills ({t1 and t1['held']} s), out of it it drains ({t2 and t2['held']} s)")
    await R("window.__rpgx.killTaskFoes()")
    await R("window.__rpgx.taskHeld(57.5)")
    await R(f"window.__rpgx.teleport({t['x']}, {t['z']} + 1, 0)")
    q = await until(page, "(() => { const q = window.__rpgx.questState('mapmakers_errands_1'); return q.stage === 'ready' ? q : null; })()", 20)   # (game time runs slow on a busy machine)
    check(bool(q), f"{mode}: ... a minute in the ring and it is done ({q})")
    await R("window.__rpgx.killTaskFoes()")
    # chase
    await R("window.__rpgx.takeTask('fq_jory_2')")
    t = await until(page, "window.__rpgx.taskState()", 6)
    check(bool(t) and t['kind'] == 'chase' and t['person'], f"{mode}: chase: the runner waits by his stash ({t and t['person']})")
    p = t['person']
    await R(f"window.__rpgx.teleport({p['x']} + 9, {p['z']}, 0)"); await page.wait_for_timeout(400)
    a = await until(page, "(() => { const t = window.__rpgx.taskState(); return t && t.state === 'run' ? t : null; })()", 4)
    d0 = a['person']['d'] if a else 0
    b = await until(page, f"(() => {{ const t = window.__rpgx.taskState(); return t && t.person && t.person.d > {d0} + 4 ? t : null; }})()", 8, 100) or await R("window.__rpgx.taskState()")
    check(bool(a) and b['person']['d'] > a['person']['d'] + 4, f"{mode}: ... he bolts, away from you ({a and a['person']['d']} m, then {b['person']['d']} m)")
    # (run him down: stand right on his heels until he is caught)
    q = await until(page, "(() => { const t = window.__rpgx.taskState(); if (t && t.person && t.state === 'run') window.__rpgx.teleport(t.person.x + 0.6, t.person.z + 0.6, 0); const q = window.__rpgx.questState('fq_jory_2'); return q.stage === 'ready' ? q : null; })()", 4, 100)
    check(bool(q), f"{mode}: ... caught: the quest is done ({q})")
    # rescue: too late, then in time
    await R("window.__rpgx.takeTask('fq_reedhaven_2')")
    t = await until(page, "window.__rpgx.taskState()", 6)
    check(bool(t) and t['kind'] == 'rescue' and t['state'] == 'clock' and t['clock'] > 100, f"{mode}: rescue: the clock runs as you come ({t and t['clock']} s)")
    await R(f"window.__rpgx.teleport({t['x']} + 12, {t['z']}, 0)"); await page.wait_for_timeout(800)
    t = await R("window.__rpgx.taskState()")
    check(t['guarded'] and t['alive'] >= 3, f"{mode}: ... the guards ({t['alive']})")
    await R("window.__rpgx.taskClock(0.3)"); await page.wait_for_timeout(800)
    q = await R("window.__rpgx.questState('fq_reedhaven_2')")
    gone = await R("window.__rpgx.taskState()")
    check(q['stage'] == 'active' and gone is None, f"{mode}: ... too late: it starts again later, the quest still on ({q})")
    await R("window.__rpgx.takeTask('fq_reedhaven_2')")
    t = await until(page, "window.__rpgx.taskState()", 6)
    await R(f"window.__rpgx.teleport({t['x']} + 6, {t['z']}, 0)"); await page.wait_for_timeout(800)
    await R("window.__rpgx.killTaskFoes()"); await page.wait_for_timeout(600)
    t = await R("window.__rpgx.taskState()")
    await R(f"window.__rpgx.teleport({t['person']['x']} + 1.4, {t['person']['z']}, 0)"); await page.wait_for_timeout(700)
    kind = await R("window.__rpgx.reachKind()")
    await R("window.__rpgx.interact()"); await page.wait_for_timeout(300)
    q = await R("window.__rpgx.questState('fq_reedhaven_2')")
    check(kind == 'tfree' and q['stage'] == 'ready', f"{mode}: ... the guards down, G frees Pell: done ({kind}; {q})")
    tr = await R("Array.from(document.querySelectorAll('#quest-tracker .q')).map((e) => e.textContent).join(' | ')")
    check('Go back to' in tr, f"{mode}: the tracker sends you back to whoever asked ({tr[:120]})")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            ctx, page, errs = await start(b, args)
            await trial_checks(page, mode)
            await task_checks(page, mode)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs, f"{mode}: no problems logged ({probs[:3]})")
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
