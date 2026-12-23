"""Round 39 browser checks (owner, 2026-12-13: "i never use the lab, you can take it out. ... add fall damagr ... unlock
things over time too. add the parry too"):
  - as you see the game (#test&nolab): no Lab in the menu, keys L and T open nothing of it; a new character starts
    without the axe, pickaxe and hammer, and building, gathering, cooking, dungeons, Rift Trials wait for their levels
    ("... opens at level N"); at level 6 the banner says Building is new, the hammer is in the bag, and says what is next;
  - the parry: foes about to hit you show a gold star; pressing E as it shows parries (no harm, "Parried!", the shield
    flashes), the PARRY button on a phone does it too;
  - falls: 12 m hurts (about 42%), 4 m does not; knocked out by a fall: the healer's fee, your meals gone;
  - no problems logged, no page errors.

    python3 tools/web_preview/check_round39.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from check_round36 import start, until, PAGE, THREE
OUT = pathlib.Path('/tmp/rpgx_round39'); OUT.mkdir(exist_ok=True)
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what, flush=True)
    if not ok: fails.append(what)

async def start_nolab(b, args):
    """A new character as a player sees the game: no Lab (#test&nolab keeps the checks' handle)."""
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
    await page.wait_for_timeout(1800)
    await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(900)
    for _ in range(3):
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")
        await page.wait_for_timeout(300)
    return ctx, page, errs

async def player_view(page, mode, touch):
    R = lambda js: page.evaluate(js)
    lab = await R("window.__rpgx.lab39()")
    await R("document.getElementById('menu-btn').click()"); await page.wait_for_timeout(400)
    tabs = await R("[...document.querySelectorAll('#settings .tabs .pick')].filter((b) => b.offsetParent !== null).map((b) => b.textContent)")
    check(not lab['lab'] and tabs and not any(t in tabs for t in ('Weapons', 'Travel', 'Tune')), f"{mode}: the menu has no Lab ({tabs})")
    await R("document.getElementById('menu-btn').click()"); await page.wait_for_timeout(300)
    if not touch:
        await page.keyboard.press('KeyT'); await page.wait_for_timeout(300)
        shown = await R("!document.getElementById('settings').hidden")
        check(not shown, f"{mode}: T opens nothing of the Lab")
    kit = await R("({ hammer: window.__rpgx.count('builders_hammer'), axe: window.__rpgx.count('wood_axe'), pick: window.__rpgx.count('pickaxe') })")
    check(kit == {'hammer': 0, 'axe': 0, 'pick': 0}, f"{mode}: a new character starts without the tools: they come with their unlocks ({kit})")
    u = await R("window.__rpgx.unlocked39()")
    check(not any(u[k] for k in ('gather', 'cook', 'build', 'dungeon', 'trial')), f"{mode}: at level 1 gathering, cooking, building, dungeons and Rift Trials wait ({u})")
    if not touch:
        await page.keyboard.press('KeyB'); await page.wait_for_timeout(300)
        t = await R("document.getElementById('toast').textContent")
        check('Building opens at level 6' in t, f"{mode}: B says when building opens ({t})")
    got = await R("(() => { window.__rpgx.setLevel(6); return window.__rpgx.unlocksAt39(6); })()")
    check(got['shown'] and got['title'] == 'Building' and 'Rift Trials at level 10' in got['next'], f"{mode}: at level 6 a banner: Building is new; next, Rift Trials at 10 ({got})")
    check(await R("window.__rpgx.count('builders_hammer')") == 1, f"{mode}: ... and the hammer is in your bag")
    await page.screenshot(path=str(OUT / f'{mode}_unlock.png'))

async def parry_checks(page, mode, touch):
    R = lambda js: page.evaluate(js)
    await R("window.__rpgx.setLevel(12)"); await page.wait_for_timeout(200)
    await R("document.getElementById('lab29-foes').click()"); await page.wait_for_timeout(600)
    # press as the star shows (in the page: a frame-by-frame watch, as a player's eye would)
    how = "document.querySelector('#touch .tbtn.parry').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })); document.querySelector('#touch .tbtn.parry').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 }));" if touch \
        else "window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));"
    got = 0
    for _ in range(12):                                   # (a slow machine sees few frames)
        seen = await R("""new Promise((res) => { const t0 = performance.now(); const tick = () => { const s = window.__rpgx.parried39();
          if (s.stars > 0) { %s res(true); } else if (performance.now() - t0 > 9000) res(false); else requestAnimationFrame(tick); }; tick(); })""" % how)
        await page.wait_for_timeout(450)
        s = await R("window.__rpgx.parried39()")
        if s['parries'] > got: got = s['parries']
        if got >= 1: break
        await page.wait_for_timeout(500)
    check(got >= 1, f"{mode}: a gold star over a foe about to hit; {'PARRY' if touch else 'E'} pressed as it shows parries ({got} parries)")
    if mode == 'desk': await page.screenshot(path=str(OUT / f'{mode}_parry.png'))
    hp = await R("window.__rpgx.hp()")
    check(hp['hp'] > 0, f"{mode}: still standing ({hp})")

async def fall_checks(page, mode):
    R = lambda js: page.evaluate(js)
    # somewhere quiet and flat, away from the foes, out of the water (round 37's building spot)
    await R("window.__rpgx.teleport(240, -146, 0)"); await page.wait_for_timeout(1500)
    w = await R("({ at: window.__rpgx.where(), water: window.__rpgx.water(240, -146) })")
    print('  (the spot:', w, ')')
    await until(page, "(() => { const h = window.__rpgx.hp(); return h.hp >= h.max; })()", 20)
    # (the game's clock runs slower than the wall's in a software-drawn browser: wait on what happens, not on time)
    await R("window.__rpgx.fallFrom39(4)")
    f4 = await until(page, "window.__rpgx.fall39()", 6)
    check(f4 is None, f"{mode}: a 4 m drop does not hurt ({f4})")
    await R("window.__rpgx.fallFrom39(12)")
    f = await until(page, "window.__rpgx.fall39()", 20)
    after = await R("window.__rpgx.hp()")
    check(f and 11 <= f['drop'] <= 13 and 0.3 <= f['took'] / after['max'] <= 0.55, f"{mode}: a 12 m drop takes about 42% ({f}, {after})")
    # knocked out by a fall: the healer's fee, your meals gone
    await R("window.__rpgx.coins39(1000)")
    await R("document.getElementById('lab38-meals').click()"); await page.wait_for_timeout(300)
    lvl = 12
    await R("window.__rpgx.fallFrom39(40)")
    t = await until(page, "(() => { const t = document.getElementById('toast').textContent; return /knocked you out/.test(t) ? t : null; })()", 30, 100) or \
        await R("document.getElementById('toast').textContent")
    await until(page, "window.__rpgx.hp().hp > 0", 8)
    coins = await R("window.__rpgx.coins39()")
    meals = await R("window.__rpgx.meals().length")
    check('fall knocked you out' in t and 'healer takes' in t and 'meals wore off' in t, f"{mode}: a 40 m fall knocks you out ({t})")
    check(coins == 1000 - min(50, 40 * lvl) and meals == 0, f"{mode}: the healer took {1000 - coins} coins, your meals are gone ({meals})")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for mode, args in [('desk', {'viewport': {'width': 1280, 'height': 800}}),
                           ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1))]:
            touch = mode == 'phone'
            ctx, page, errs = await start_nolab(b, args)
            await player_view(page, mode, touch)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs and not errs, f"{mode}: no problems, no page errors as a player ({probs[:3]}, {errs[:3]})")
            await ctx.close()
            ctx, page, errs = await start(b, args)
            await parry_checks(page, mode, touch)
            await fall_checks(page, mode)
            probs = await page.evaluate("window.__rpgx.problemsLog()")
            check(not probs, f"{mode}: no problems logged ({probs[:3]})")
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
