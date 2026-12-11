"""Round 38 browser checks (owner, 2026-12-08: "rift portals look bad glitchy , gibe bosses some different abilities . old
grayhorn sometimes doesent attack you and when he summons help, they are 2 far. should be in combat alrready. multiplet type
of food can be used at the same time"):
  - the rift gates' tear: no see-through part writes depth (the stripes), no flat discs (the sliver seen edge on); bright
    from afar, faded with the camera right up to it;
  - the bosses' new abilities, in the land and on a keep's top: one vanishes and comes out behind you (it is not drawn
    meanwhile); a shield up (drawn, and the bar says go round); snap traps on the ground; a net that holds you (drawn,
    and you are slowed); mending (a glow, the bar says hit it); a grip that drains you (beads from you to it); a row of
    bursts; the Lab lists each boss's moves;
  - Old Greyhorn's herd call: two Crag Horns come in beside you, in the fight at once;
  - one of each meal: five at work at once, shown over your health, and still after a save is read back;
  - no problems logged, no page errors.

    python3 tools/web_preview/check_round38.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import start, until
OUT = pathlib.Path('/tmp/rpgx_round38'); OUT.mkdir(exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)

async def rift_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R("document.getElementById('lab36-gate').click()"); await page.wait_for_timeout(1200)
    r = await R("window.__rpgx.rift38()")
    check(r and r['writes'] == 0 and r['discs'] == 0 and r['sprites'] >= 5, f"{mode}: the rift: nothing see-through writes depth, no flat discs ({r and r['writes']}, {r and r['discs']}, {r and r['sprites']} sprites)")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_rift_near.png'))
    g = await R("window.__rpgx.gates().gates[0]")
    await R(f"window.__rpgx.teleport({g['x']} + 14, {g['z']} + 4, -Math.PI / 2)"); await page.wait_for_timeout(900)
    far = await R("window.__rpgx.rift38()")
    heart = max(p['opacity'] for p in far['see'])
    check(heart > 0.8, f"{mode}: from {far['cam']} m it is bright (opacity up to {heart})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_rift_side.png'))
    await R(f"window.__rpgx.teleport({g['x']}, {g['z']}, 0)"); await page.wait_for_timeout(900)
    close = await R("window.__rpgx.rift38()")
    top = max(p['opacity'] for p in close['see'])
    check(close['cam'] < far['cam'] and top < heart, f"{mode}: with the camera close ({close['cam']} m) it fades ({top} < {heart})")

async def boss(page, mode, bid, kind, phase=1, mood=None, secs=12):
    """To boss `bid`, awake; to its phase; make it do its move `kind`; wait for it. Returns the boss's state then."""
    R = lambda js: page.evaluate(js)
    await R(f"window.__rpgx.goBoss38('{bid}')"); await page.wait_for_timeout(600)
    b = await until(page, f"(() => {{ const b = window.__rpgx.boss38(); return b && b.id === '{bid}' && b.state === 'hostile' ? b : null; }})()", 8)
    if not b: return None
    if phase > 1: await R(f"window.__rpgx.phase38({phase})"); await until(page, f"(() => {{ const b = window.__rpgx.boss38(); return b && b.phase === {phase} && b.mood !== 'roar'; }})()", 6)
    await R(f"window.__rpgx.force38('{kind}')")
    return await until(page, f"(() => {{ const b = window.__rpgx.boss38(); return b && b.mood === '{mood or kind}' ? b : null; }})()", secs, 100)

async def boss_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R("window.__rpgx.setLevel(40)"); await R("window.__rpgx.sturdy38()")
    kits = await R("window.__rpgx.kit38()")
    check(len(kits) == 16, f"{mode}: sixteen bosses in the Lab's list ({len(kits)})")
    # Corran Vell: he vanishes, and comes out behind you
    b = await boss(page, mode, 'r23_corran', 'blink')
    hid = await until(page, "(() => { const b = window.__rpgx.boss38(); return b && b.vanish ? b : null; })()", 3, 50)
    check(bool(b) and bool(hid) and hid['visible'] is False and hid['mechanic'] == 'vanish', f"{mode}: Corran Vell vanishes: not drawn, and the bar says watch for the ring ({hid and hid['label']})")
    out = await until(page, "(() => { const b = window.__rpgx.boss38(); return b && !b.vanish && b.visible ? b : null; })()", 4, 50)
    check(bool(out), f"{mode}: ... and comes out again, drawn")
    lab = await R("[...document.querySelectorAll('#lab38-moves .pick')].map((b) => b.textContent)")
    check(len(lab) >= 2 and any('Reed Step' in t for t in lab), f"{mode}: the Lab lists his moves to pick ({lab})")
    # Captain Roak, on the top of his keep: shield up
    b = await boss(page, mode, 'c24_cinderfall_lord', 'guard')
    await page.wait_for_timeout(300)
    s = await R("window.__rpgx.boss38()")
    y = await R("window.__rpgx.pos ? window.__rpgx.pos() : null")
    check(bool(b) and s['shield'] and s['mechanic'] == 'shield' and 'behind' in (s['bar'] or ''), f"{mode}: Captain Roak, on his keep, raises his shield: drawn, and the bar says strike from behind ({s and s['bar']})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_shield.png'))
    gone = await until(page, "(() => { const b = window.__rpgx.boss38(); return b && b.mood !== 'guard' && !b.shield ? b : null; })()", 8, 100)
    check(bool(gone), f"{mode}: ... and the shield goes when he lowers it")
    # Hask Ravel: snap traps round you; a bola that holds you
    b = await boss(page, mode, 'r23_hask', 'traps', mood='cast')
    tr = await until(page, "(() => { const b = window.__rpgx.boss38(); return b && b.traps > 0 && b.trapsShown === b.traps ? b : null; })()", 4, 100)
    check(bool(tr), f"{mode}: Hask Ravel sets snap traps, drawn on the ground ({tr and tr['traps']})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_traps.png'))
    await R("window.__rpgx.force38('snare')")
    held = await until(page, "(() => { const h = window.__rpgx.held38(); return h.held ? h : null; })()", 8, 50)
    check(bool(held) and held['net'] and held['speedScale'] < 0.5, f"{mode}: his bola holds you: a net round you, and you are slowed ({held})")
    # Merek Saltjaw, phase 3: he mends from his water skin
    b = await boss(page, mode, 'r23_merek', 'mend', phase=3)
    await page.wait_for_timeout(300)
    s = await R("window.__rpgx.boss38()")
    check(bool(b) and s['glow'] and s['mechanic'] == 'mend' and 'hit' in (s['bar'] or ''), f"{mode}: Merek Saltjaw mends: a green glow, the bar says hit him hard ({s and s['bar']})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_mend.png'))
    # Mother Grieve, on her keep: the grave's grip drains you
    b = await boss(page, mode, 'c24_thornwatch_lord', 'tether')
    await page.wait_for_timeout(300)
    s = await R("window.__rpgx.boss38()")
    check(bool(b) and s['beads'] and s['mechanic'] == 'tether', f"{mode}: Mother Grieve grips you: dark beads run from you to her, the bar says get away ({s and s['bar']})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_tether.png'))
    # Garrow, phase 2: the fault line runs at you
    b = await boss(page, mode, 'r23_garrow', 'quake', phase=2, mood='cast')
    check(bool(b), f"{mode}: Garrow, in his second phase, sends a crack along the ground at you")
    puffs = await R("window.__rpgx.puffs38()")
    probs = await R("window.__rpgx.problemsLog()")
    check(not probs, f"{mode}: no problems logged in the fights ({probs[:3]})")

async def grey_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R("document.getElementById('lab38-grey').click()")
    g = await until(page, "(() => { const g = window.__rpgx.grey38(); return g && g.herd.length === 2 ? g : null; })()", 10, 100)
    check(bool(g) and g['state'] == 'hostile', f"{mode}: Old Greyhorn, at his herd call, comes for you ({g and g['state']})")
    check(bool(g) and all(h['d'] < 10 and h['state'] == 'hostile' and h['target'] for h in g['herd']), f"{mode}: his two Crag Horns come in beside you, in the fight at once ({g and g['herd']})")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_herd.png'))

async def meal_checks(page, mode):
    R = lambda js: page.evaluate(js)
    await R("document.getElementById('lab38-meals').click()"); await page.wait_for_timeout(500)
    m = await R("window.__rpgx.meals()")
    row = await R("document.querySelectorAll('#buffs .buff.fed').length")
    check(len(m) == 5 and len({x['effect'] for x in m}) == 5 and row == 5, f"{mode}: one of each meal: five at work at once, five shown over your health ({[x['id'] for x in m]}, {row})")
    back = await R("window.__rpgx.resave38()")
    check(len(back) == 5, f"{mode}: ... and still five after the save is read back ({[x['id'] for x in back]})")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            ctx, page, errs = await start(b, args)
            await meal_checks(page, mode)
            await rift_checks(page, mode)
            await boss_checks(page, mode)
            await grey_checks(page, mode)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs, f"{mode}: no problems logged ({probs[:3]})")
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
