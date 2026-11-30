"""Round 25 browser checks: the opening, the beacon, a castle keep (in, up, the lord, the locked chest), and on a phone
the target's X with a second finger while the first holds the stick.

    python3 tools/web_preview/check_round25.py   (after build.py; screenshots in build/r25; exit 1 on a failure)
"""
import asyncio, json, math, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE/'build'/'rpgx_movement_lab.html'; THREE = HERE/'vendor'/'three.min.js'
OUT = HERE / 'build' / 'r25'; OUT.mkdir(parents=True, exist_ok=True)
D = json.load(open(HERE/'combat_data.json')); W = json.load(open(HERE/'data/world.json'))
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

def keep_frame(cid):
    part = next(p for p in W['frontier']['parts'] if p['id'] == cid)
    lord = next(b for b in D['world']['world_bosses'] if b['id'] == cid + '_lord')
    cx, cy, cz = part['centre']; KX, KZ = 3.5, -9.0
    lx, lz = KX + 0, KZ + 0.8
    psi = math.atan2(lord['pos'][0] - cx, lord['pos'][2] - cz) - math.atan2(lx, lz)
    def at(x, z):
        a, b = KX + x, KZ + z
        return cx + a * math.cos(psi) + b * math.sin(psi), cz - a * math.sin(psi) + b * math.cos(psi)
    return at, cy, psi

async def newgame(page, touch):
    click = page.tap if touch else page.click
    await page.goto('file://' + str(PAGE) + '#test'); await page.wait_for_timeout(2500)
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click('#pp-cards [data-path=melee]'); await click('#pp-begin')
    await page.wait_for_timeout(2000)

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        # ---------------------------------------------------------------- desktop: the opening and a keep
        ctx = await b.new_context(viewport={'width': 1280, 'height': 760})
        page = await ctx.new_page()
        await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
        await page.route('https://fonts.**/**', lambda r: r.fulfill(body='', content_type='text/css'))
        errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
        await newgame(page, False)
        r = await page.evaluate('window.__rpgx.r25()')
        check(r['opening'], 'a new game opens with the opening words')
        await page.wait_for_timeout(1000)
        await page.click('#opening-go'); await page.wait_for_timeout(1800)
        r = await page.evaluate('window.__rpgx.r25()')
        check(r['dialog'] and 'beacon' in r['dialogText'], 'then Oswin offers the beacon')
        st = D['opening']['respawn']
        check(r['respawn'] and math.hypot(r['respawn'][0] - st[0], r['respawn'][1] - st[2]) < 3, f"you get up by the wagon after a fall ({r['respawn']})")
        await page.click('#dialog-actions .btn.primary'); await page.wait_for_timeout(700)
        r = await page.evaluate('window.__rpgx.r25()')
        check(bool(r['tip']) and 'W A S D' in r['tip'], f"the accepted quest shows how to move ({(r['tip'] or '')[:40]}...)")
        check('W A S D' in r['toast'], 'and says it as a toast too')
        await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
        sp = D['world']['quest_spots']['o25_1']['pos']
        await page.evaluate(f"window.__rpgx.teleport({sp[0]}, {sp[2]}, {D['opening']['yaw']})"); await page.wait_for_timeout(1500)
        r = await page.evaluate('window.__rpgx.r25()')
        check(r['reach'] == 'qfind' and r['label'].startswith('Light'), f"at the beacon: '{r['label']}'")
        await page.evaluate('window.__rpgx.interact()'); await page.wait_for_timeout(1200)
        r = await page.evaluate('window.__rpgx.r25()'); q = await page.evaluate("window.__rpgx.q23('o25_1')")
        check(q['stage'] == 'ready' and r['fires'] == 1, f"the beacon is lit ({q['stage']}, fires {r['fires']})")
        # look at it from below: back toward the wagon, camera on the beacon
        fx, fz = D['quests']['o25_1']['goal']['fire']
        ax, az = D['opening']['start'][0], D['opening']['start'][2]
        vx, vz = fx + (ax - fx) * 0.18, fz + (az - fz) * 0.18
        yaw = math.atan2(fx - vx, fz - vz)
        await page.evaluate(f"window.__rpgx.put({vx}, {D['world']['quest_spots']['o25_1']['pos'][1] - 4}, {vz}, {yaw}, 0.05, 7)"); await page.wait_for_timeout(2500)
        await page.screenshot(path=str(OUT / 'beacon_lit.png'))
        # back to Oswin and hand it in: the next step follows
        osw = next(n for n in D['world']['npcs'] if n['id'] == 'o25_oswin')
        await page.evaluate(f"window.__rpgx.teleport({osw['pos'][0] - 1.2}, {osw['pos'][2] - 1.2}, {math.atan2(1.2, 1.2)})"); await page.wait_for_timeout(1500)
        await page.evaluate('window.__rpgx.interact()'); await page.wait_for_timeout(700)
        await page.click('#dialog-actions .btn.primary'); await page.wait_for_timeout(900)
        r = await page.evaluate('window.__rpgx.r25()')
        check(r['dialog'] and 'Thornhounds' in r['dialogText'], 'handed in, Oswin goes straight on to the hounds')
        await page.screenshot(path=str(OUT / 'oswin_next.png'))
        await page.keyboard.press('Escape')
        # the wreck from a little way off
        sx, sy, sz = D['opening']['start']
        await page.evaluate(f"window.__rpgx.put({sx - 6}, {sy + 0.2}, {sz + 4}, {math.atan2(6, -4)}, 0.25, 9)"); await page.wait_for_timeout(2500)
        await page.screenshot(path=str(OUT / 'wreck.png'))
        # ---- the keep at Thornwatch
        at, cy, psi = keep_frame('c24_thornwatch')
        dx, dz = at(0, 12)
        await page.evaluate(f"window.__rpgx.teleport({dx}, {dz}, {psi + math.pi})"); await page.wait_for_timeout(3500)
        await page.screenshot(path=str(OUT / 'keep_outside.png'))
        for name, x, z, y, look in [('keep_ground', 2.5, 4.5, 0, (-5, -2)), ('keep_first', 2.0, -1.0, 4.2, (-4, 4)), ('keep_top', 4.5, 4.8, 8.4, (0, -3))]:
            px, pz = at(x, z); lx, lz = at(*look)
            await page.evaluate(f"window.__rpgx.put({px}, {cy + y + 0.2}, {pz}, {math.atan2(lx - px, lz - pz)}, 0.1, 4.5)"); await page.wait_for_timeout(2200)
            await page.screenshot(path=str(OUT / f'{name}.png'))
        r = await page.evaluate('window.__rpgx.r25()')
        lord = next((l for l in r['lords'] if l['id'] == 'c24_thornwatch_lord'), None)
        check(lord and lord['up'] and abs(lord['y'] - (cy + 8.4)) < 0.5, f"the lord stands on the top of the keep ({lord})")
        kx, kz = at(0, -4.0)
        await page.evaluate(f"window.__rpgx.put({kx}, {cy + 8.6}, {kz}, {psi + math.pi}, 0.2, 5)"); await page.wait_for_timeout(1500)
        r = await page.evaluate('window.__rpgx.r25()')
        check(r['reach'] == 'chest' and r['label'].startswith('Locked'), f"the chest is locked while the lord stands: '{r['label']}'")
        await page.evaluate('window.__rpgx.interact()'); await page.wait_for_timeout(300)
        r2 = await page.evaluate('window.__rpgx.r25()')
        check('locked' in r2['toast'], f"trying it says so: '{r2['toast'][:60]}'")
        await page.evaluate("window.__rpgx.questDone('c24_thornwatch_1')"); await page.evaluate("window.__rpgx.acceptQuest('c24_thornwatch_2')")
        await page.evaluate("window.__rpgx.killLord('c24_thornwatch_lord')"); await page.wait_for_timeout(1500)
        q = await page.evaluate("window.__rpgx.q23('c24_thornwatch_2')")
        check(q['stage'] == 'ready', f"bringing the lord down meets the castle's second step ({q['stage']})")
        r = await page.evaluate('window.__rpgx.r25()')
        check(r['label'].startswith('Open'), f"the lord down, the chest opens: '{r['label']}'")
        c0 = r['coins']
        await page.evaluate('window.__rpgx.interact()'); await page.wait_for_timeout(800)
        r = await page.evaluate('window.__rpgx.r25()')
        check(r['coins'] > c0, f"it held coins ({r['coins'] - c0}) and {len(r['bag'])} things in the bag")
        await page.screenshot(path=str(OUT / 'keep_chest.png'))
        print('desktop errors:', errs[:6]); check(not errs, 'no page errors on the computer')
        await ctx.close()
        # ---------------------------------------------------------------- phone: the X with a second finger
        ctx = await b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
        await page.route('https://fonts.**/**', lambda r: r.fulfill(body='', content_type='text/css'))
        perrs = []; page.on('pageerror', lambda e: perrs.append(str(e)))
        await newgame(page, True)
        await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(1500)
        await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) document.querySelector('#dialog-actions .btn:not(.primary)').click(); })()")
        await page.wait_for_timeout(500)
        await page.screenshot(path=str(OUT / 'phone_start.png'))
        hx, hy, hz = next(pk['pos'] for pk in D['world']['pockets'] if pk.get('o25'))
        await page.evaluate(f"window.__rpgx.teleport({hx + 14}, {hz}, {-math.pi / 2})"); await page.wait_for_timeout(2500)
        tgt = await page.evaluate('window.__rpgx.target()')
        await page.wait_for_timeout(500)
        box = await page.evaluate("(() => { const r = document.getElementById('target-clear').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        await page.screenshot(path=str(OUT / 'phone_target.png'))
        cdp = await ctx.new_cdp_session(page)
        stick = {'x': 110, 'y': 300, 'id': 1}
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': stick['x'], 'y': stick['y'], 'id': 1}]})
        for k in range(8):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': stick['x'], 'y': stick['y'] - 4 * k, 'id': 1}]})
            await page.wait_for_timeout(40)
        cxp, cyp = box[0] + box[2] / 2, box[1] + box[3] / 2
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': stick['x'], 'y': stick['y'] - 28, 'id': 1}, {'x': cxp, 'y': cyp, 'id': 2}]})
        await page.wait_for_timeout(60)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': [{'x': stick['x'], 'y': stick['y'] - 28, 'id': 1}]})
        await page.wait_for_timeout(150)
        after = await page.evaluate('window.__rpgx.r25()')
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        check(tgt is not None and after['target'] is None, f"on a phone, a second finger on the X drops the target while the first holds the stick ({tgt} -> {after['target']}; X {box[2]:.0f}x{box[3]:.0f} px)")
        check(box[2] >= 34 and box[3] >= 34, 'the X is at least 34 px on a phone')
        perf = await page.evaluate('window.__rpgx.perf()')
        check(perf['power'] == 'saver' and perf['fps'] == 30, f"a phone starts on the battery saver ({perf})")
        rate = await page.evaluate("(() => { const t0 = performance.now(); let n = 0; return new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }); })()")
        print('phone errors:', perrs[:6]); check(not perrs, 'no page errors on the phone')
        await b.close()
    print(f"{len(fails)} failed")
    sys.exit(1 if fails else 0)
asyncio.run(run())
