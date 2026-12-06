"""Round 33 browser checks (owner, 2026-12-05: "continue": the rest of round 28's plan):
  - notice boards: one stands in every town; Millford's is in reach with G, lists the town's quests, and picking a notice
    marks who posted it;
  - road events: an ambushed caravan (the wagon, the merchant, bandits who turn on you when you come near), a runner
    chased by beasts, a rift (two waves); each one followed by the compass and a row over the quests; felling the foes
    pays coins and experience and leaves a chest; walking away ends it and clears it all; the timer starts one by itself
    out on a road;
  - chapters: the map's list shows this region's chapter; its records ('den:', 'chief:') count; completing it pays once,
    with a "Chapter complete" banner;
  - no page errors, on a desk, a phone sideways and upright (the board and an event on the phones).

    python3 tools/web_preview/check_round33.py   (after build.py; screenshots in build/r33; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r33'; OUT.mkdir(parents=True, exist_ok=True)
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

async def board_checks(page, mode):
    R = lambda js: page.evaluate(js)
    boards = await R("window.__rpgx.boards()")
    mf = next((b for b in boards if b['place'] == 'fr_millford'), None)
    check(mf is not None, f"{mode}: Millford has a notice board")
    if not mf: return
    await R("document.getElementById('lab33-board').click()"); await page.wait_for_timeout(2200)
    reach = await R("window.__rpgx.reach()")
    check(reach and reach['kind'] == 'board' and reach['board'] == mf['id'], f"{mode}: standing at it, G reads the board ({reach})")
    btn = await R("document.getElementById('interact-text').textContent")
    check('notice board' in btn, f"{mode}: the button says so ({btn!r})")
    o = await R(f"window.__rpgx.openBoard('{mf['id']}')")
    await page.wait_for_timeout(400)
    check(o and len(o['rows']) >= 2, f"{mode}: the board lists Millford's quests ({len(o['rows']) if o else 0} notices: {o['text'][:90] if o else ''})")
    await page.screenshot(path=str(OUT / f'{mode}_board.png'))
    new = [r for r in (o['rows'] if o else []) if 'offered' in r['cls']]
    if new:
        p = await R(f"window.__rpgx.boardPick('{new[0]['q']}')")
        check(p['tracked'] and p['tracked'].startswith('giver:') and not p['open'], f"{mode}: a new notice marks who posted it ({p})")
    await R("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")

async def event_run(page, mode, kind, shoot=True):
    R = lambda js: page.evaluate(js)
    ok = await R(f"window.__rpgx.labRoadEvent('{kind}')")
    await page.wait_for_timeout(900)
    ev = await R("window.__rpgx.roadEvent()")
    check(ok and ev and ev['kind'] in (kind, 'rift') and ev['state'] == 'live' and 40 < ev['d'] < 100, f"{mode}: a {kind} starts on the road ahead ({ev and {k: ev[k] for k in ('kind', 'state', 'area', 'level', 'd')}})")
    if not ev: return
    check(ev['tracked'] == 'event:road' and ev['row'] and any(n == 'event-beam' for n in ev['props']), f"{mode}: the compass follows it, a row over the quests, a beam of light ({ev['tracked']}, row {ev['row']}, {ev['props']})")
    if kind == 'caravan':
        check(any(n == 'event-wagon' for n in ev['props']) and 'event_merchant' in ev['people'] and 3 <= len(ev['foes']) <= 4, f"{mode}: the wagon, the merchant and {len(ev['foes'])} bandits")
        check(all(f['state'] != 'hostile' for f in ev['foes']), f"{mode}: the bandits wait while you are far ({[f['state'] for f in ev['foes']]})")
    if kind == 'runner':
        check('event_runner' in ev['people'] and len(ev['foes']) == 3 and all(f['state'] == 'hostile' for f in ev['foes']), f"{mode}: the runner and three beasts on the hunt ({[f['id'] + ':' + f['state'] for f in ev['foes']]})")
    # walk up to it (put the player 12 m short of it)
    await R("(() => { const e = window.__rpgx.roadEvent(), w = window.__rpgx.where(); const dx = e.x - w.x, dz = e.z - w.z, d = Math.hypot(dx, dz); window.__rpgx.teleport(e.x - dx / d * 12, e.z - dz / d * 12, Math.atan2(dx, dz)); })()")
    await page.wait_for_timeout(1800)
    ev = await R("window.__rpgx.roadEvent()")
    if kind == 'caravan':
        check(ev['engaged'] and any(f['state'] == 'hostile' for f in ev['foes']), f"{mode}: close by, the bandits turn on you ({[f['state'] for f in ev['foes']]})")
    if kind == 'rift':
        check(ev['wave'] == 1 and len(ev['foes']) == 3, f"{mode}: near the rift the first wave comes through ({ev['wave']}, {[f['id'] for f in ev['foes']]})")
    if shoot: await page.screenshot(path=str(OUT / f'{mode}_{kind}.png'))
    # (round 34b, the owner's phone: a rift's hounds froze the game) the foes hunt for a few seconds: nothing goes wrong
    await page.wait_for_timeout(3500)
    probs = await R("window.__rpgx.problemsLog()")
    moved = await R("window.__rpgx.roadEvent()")
    check(not probs, f"{mode}: the {kind}'s foes hunt for a few seconds, no problems ({probs[:2]})")
    for _ in range(3):
        await R("window.__rpgx.killEventFoes()"); await page.wait_for_timeout(700)
        ev = await R("window.__rpgx.roadEvent()")
        if not ev or ev['state'] != 'live': break
    check(ev and ev['state'] == 'won', f"{mode}: the foes down, the {kind} is won ({ev and ev['state']}, wave {ev and ev['wave']}, {ev and len(ev['foes'])} foes)")
    if kind == 'rift':
        check(ev and len(ev['foes']) == 6, f"{mode}: the rift sent a second wave ({ev and [f['id'] for f in ev['foes']]})")
    re = await R("window.__rpgx.roadEvents()")
    check(re['won'] >= 1, f"{mode}: counted as won ({re})")
    tr = await R("window.__rpgx.roadEvent()")
    check(tr['tracked'] != 'event:road' and not tr['row'], f"{mode}: the compass goes back to what you followed ({tr['tracked']})")
    # walk away: it is cleared
    await R(f"window.__rpgx.teleport({ev['x']} + 120, {ev['z']} + 120, 0)"); await page.wait_for_timeout(1200)
    for _ in range(6):
        if not await R("!!window.__rpgx.roadEvent()"): break
        await page.wait_for_timeout(500)
    gone = await R("!window.__rpgx.roadEvent()")
    check(gone, f"{mode}: walked away, the {kind} is cleared")

# the owner, 2026-12-05: "move the potions to above the dash target side"; "when you sell weapons on the weapon popup the
# icons are huge seems like a bug. rearange so that its easy to view use"
async def touch_extras(page, mode):
    R = lambda js: page.evaluate(js)
    pos = await R("""(() => { const p = document.getElementById('pslot-0'), p2 = document.getElementById('pslot-1'), t = document.querySelector('#touch .tbtn.target');
      const a = p.getBoundingClientRect(), a2 = p2.getBoundingClientRect(), b = t.getBoundingClientRect();
      return { inCol: !!p.closest('#t-pots') && !!p2.closest('#t-pots'), above: Math.max(a.bottom, a2.bottom) <= b.top, right: Math.abs(a2.right - b.right) < 2, w: Math.round(a.width) }; })()""")
    check(pos['inCol'] and pos['above'] and pos['right'] and pos['w'] >= 30, f"{mode}: the potions sit over Target, in the right-hand column ({pos})")
    await R("window.__rpgx.give('sword', 1)")
    await R("window.__rpgx.teleport(196.5 + Math.sin(2.604) * 2.2, -103.48 + Math.cos(2.604) * 2.2, 2.604 + Math.PI)"); await page.wait_for_timeout(2200)
    ok = await R("window.__rpgx.openShopOf('fr_millford_weapons')"); await page.wait_for_timeout(500)
    await R("document.getElementById('tab-sell').click()"); await page.wait_for_timeout(300)
    await R("(() => { const r = [...document.querySelectorAll('#wares .ware')].find((x) => /Sword/.test(x.textContent)); r.querySelector('span').click(); })()"); await page.wait_for_timeout(400)
    st = await R("""(() => { const d = document.getElementById('shop-detail'), w = document.getElementById('wares');
      const icons = [...d.querySelectorAll('svg')].map((x) => Math.round(x.getBoundingClientRect().width));
      return { icons, list: Math.round(w.getBoundingClientRect().height), act: (d.querySelector('.det-act') || {}).textContent || null, coins: window.__rpgx.hud ? null : null }; })()""")
    check(ok and st['icons'] and max(st['icons']) <= 32, f"{mode}: a weapon picked at the trader: its abilities' icons are small ({st['icons']})")
    check(st['list'] >= 90 and st['act'] and st['act'].startswith('Sell'), f"{mode}: the list stays in view ({st['list']} px) and what you picked has its own button ({st['act']!r})")
    await page.screenshot(path=str(OUT / f'{mode}_trader_sell.png'))
    n0 = await R("[...document.querySelectorAll('#wares .ware')].filter((x) => /Sword/.test(x.textContent)).length")
    await R("document.querySelector('#shop-detail .det-act').click()"); await page.wait_for_timeout(400)
    n1 = await R("[...document.querySelectorAll('#wares .ware')].filter((x) => /Sword/.test(x.textContent)).length")
    check(n1 == n0 - 1, f"{mode}: its button sells it ({n0} swords, then {n1})")
    await R("document.getElementById('shop-close').click()"); await page.wait_for_timeout(300)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx, page, errs = await start(b, {'viewport': {'width': 1280, 'height': 800}})
        R = lambda js: page.evaluate(js)
        await board_checks(page, 'desk')
        n = await R("window.__rpgx.boardMeshes()")
        check(n >= 15, f"desk: notice boards in the towns ({n} built)")
        for kind in ['caravan', 'runner', 'rift']:
            await event_run(page, 'desk', kind)
        # the timer: out on a road, out of a fight, the next one starts by itself
        await R("window.__rpgx.labRoadEvent('rift')"); await page.wait_for_timeout(300); await R("window.__rpgx.endRoadEvent()")
        for _ in range(30):
            busy = await R("window.__rpgx.roadCtxBusy()")
            if not busy['busy']: break
            await page.wait_for_timeout(500)
        await R("window.__rpgx.roadWait(2)")
        for _ in range(16):
            await page.wait_for_timeout(500)
            ev = await R("window.__rpgx.roadEvent()")
            if ev: break
        check(ev is not None, f"desk: the timer starts one by itself out on a road (busy {busy}, {ev and ev['kind']})")
        await R("window.__rpgx.endRoadEvent()")
        # walking off before joining in: it fails and clears
        await R("window.__rpgx.labRoadEvent('caravan')"); await page.wait_for_timeout(400)
        ev = await R("window.__rpgx.roadEvent()")
        await R(f"window.__rpgx.teleport({ev['x']} + 300, {ev['z']} + 300, 0)")
        for _ in range(20):                        # (a jump of 400 m loads new ground: give the page a few seconds)
            await page.wait_for_timeout(500)
            if not await R("!!window.__rpgx.roadEvent()"): break
        check(not await R("!!window.__rpgx.roadEvent()"), "desk: walking far away from one ends it")
        # chapters
        c0 = await R("window.__rpgx.chapter('dig_country')")
        check(c0 and len(c0['rows']) >= 4 and not c0['done'], f"desk: the Dig Country has a chapter ({[r['label'] + ' ' + str(r['have']) + '/' + str(r['need']) for r in c0['rows']] if c0 else None})")
        await R("window.__rpgx.chapterFlag('chief:__none__')")
        keys = [r['key'] for r in c0['rows']]
        flags = await R("""(() => { const c = window.RPGxEvents.chapterOf('dig_country'); return { dens: c.dungeons.map((d) => d.flag), bosses: c.bosses.map((b) => 'wboss:' + b), chiefs: c.chiefs.map((t) => 'chief:' + t), stones: c.stones, story: c.story, quests: c.quests.slice(0, c.need_quests) }; })()""")
        for f in flags['dens'] + flags['bosses'][:1] + flags['chiefs'][:3]: await R(f"window.__rpgx.chapterFlag('{f}')")
        c1 = await R("window.__rpgx.chapter('dig_country')")
        rows = {r['key']: r for r in c1['rows']}
        check(all(rows[k]['done'] for k in ('dungeons', 'bosses', 'chiefs') if k in rows), f"desk: dungeon, boss and chief records count ({[(k, rows[k]['have'], rows[k]['need']) for k in rows]})")
        await R("document.getElementById('lab33-board').click()"); await page.wait_for_timeout(1500)        # (in the Dig Country)
        await R("document.getElementById('lab33-finish').click()"); await page.wait_for_timeout(900)
        bn = await R("window.__rpgx.bannerText()")
        c2 = await R("window.__rpgx.chapter('dig_country')")
        check(c2['done'] and bn['kicker'] == 'Chapter complete' and bn['shown'], f"desk: completing it pays, with a banner ({bn})")
        await page.screenshot(path=str(OUT / 'desk_chapter.png'))
        await page.wait_for_timeout(3800)
        bn = await R("window.__rpgx.bannerText()")
        check(bn['kicker'] == 'Quest complete', f"desk: the banner says 'Quest complete' again after ({bn['kicker']})")
        done = await R("window.__rpgx.chapterTick()")
        check(done.count('dig_country') == 1, f"desk: paid once ({done})")
        # the map's list
        await R("window.__rpgx.teleport(203, -100, 3.14)"); await page.wait_for_timeout(1500)
        await page.keyboard.press('m'); await page.wait_for_timeout(1200)
        txt = await R("(() => { const c = document.querySelector('#wm-list .wm-chapter'); return c ? c.textContent : null; })()")
        check(txt and 'Dig Country' in txt or (txt and 'Chapter' in txt), f"desk: the map's list shows the region's chapter ({(txt or '')[:100]})")
        await page.screenshot(path=str(OUT / 'desk_map_chapter.png'))
        await page.keyboard.press('Escape'); await page.wait_for_timeout(400)
        check(not errs, f"desk: no page errors ({errs[:3]})")
        probs = await R("window.__rpgx.problemsLog()")
        check(not probs, f"desk: no problems logged ({probs[:3]})")
        await ctx.close()

        for mode, args in [('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2)),
                           ('upright', dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2))]:
            ctx, page, errs = await start(b, args)
            await board_checks(page, mode)
            await event_run(page, mode, 'caravan')
            await touch_extras(page, mode)
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
