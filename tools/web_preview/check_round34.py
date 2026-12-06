"""Round 34 browser checks (owner, 2026-12-05: "meat is in the other bag. cooking stacks to 5 x ... mats drop from less of
the monsters that you kill not all of them. Mostly white level weapons, then a lot less for each level ... roll a dice for
each type"; the owner chose the "Mostly white" odds and "Eating the same meal again adds to its effect, up to 5 times"):
  - raw meat, grain and cabbages go in the materials bag (Lab: Meat to cook opens it there);
  - a roast meat eaten three times: the buff shows x3, the message says so, you take 12% less;
  - the Lab's tables: the colour dice by level, 200 kills, a foe's drop chances;
  - a plain Legendary in the bag reads Legendary, in orange;
  - no page errors, on a desk, a phone sideways and upright.

    python3 tools/web_preview/check_round34.py   (after build.py; screenshots in build/r34; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
OUT = HERE / 'build' / 'r34'; OUT.mkdir(parents=True, exist_ok=True)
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

async def bag_and_meals(page, mode):
    R = lambda js: page.evaluate(js)
    await R("document.getElementById('lab34-meat').click()"); await page.wait_for_timeout(700)
    st = await R("""(() => ({ which: window.__rpgx.bagOf('raw_meat'), n: window.__rpgx.countOf('raw_meat'), open: !document.getElementById('bag').hidden,
      mats: !document.getElementById('bag-mats').hidden, tiles: [...document.querySelectorAll('#mats-grid .tile, #mats-grid button')].map((t) => t.title || t.getAttribute('aria-label') || t.textContent).filter((t) => /Meat|Grain|Cabbage/i.test(t)).length }))()""")
    check(st['which'] == 'mats' and st['n'] >= 5 and st['open'] and st['mats'] and st['tiles'] >= 3, f"{mode}: raw meat, grain and cabbages are in the materials bag, open on it ({st})")
    await page.screenshot(path=str(OUT / f'{mode}_mats.png'))
    await R("(() => { const x = document.querySelector('#bag [data-close], #bag .x-close'); if (x && !document.getElementById('bag').hidden) x.click(); })()"); await page.wait_for_timeout(400)
    for _ in range(3):
        await R("window.__rpgx.eatOne('roast_meat')"); await page.wait_for_timeout(250)
    fed = await R("window.__rpgx.fed()")
    buff = await R("window.__rpgx.buffText()")
    msg = await R("document.getElementById('toast').textContent")
    check(fed and fed['n'] == 3 and abs(fed['value'] - 0.88) < 1e-9, f"{mode}: three roast meats add up: x3, you take 12% less ({fed})")
    check('×3' in buff and '×3' in msg and '12% less' in msg, f"{mode}: the buff shows x3 and the message says so ({buff!r}; {msg[:90]!r})")
    await page.screenshot(path=str(OUT / f'{mode}_fed.png'))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx, page, errs = await start(b, {'viewport': {'width': 1280, 'height': 800}})
        R = lambda js: page.evaluate(js)
        await bag_and_meals(page, 'desk')
        await R("document.getElementById('lab34-dice').click()")
        t = await R("[...document.querySelectorAll('#lab34-out tr')].map((r) => r.textContent)")
        check(len(t) == 5 and 'Legendary' in t[0], f"desk: the colour dice table, four rows ({t[1:3]})")
        d = await R("window.__rpgx.dice(30, 20000)")
        check(d['grey'] > d['green'] > d['blue'] > d['purple'] > d['orange'] > 0, f"desk: at level 30 mostly white, a lot less each colour up ({d})")
        await R("document.getElementById('lab34-kills').click()")
        k = await R("document.getElementById('lab34-out').textContent")
        check('200 kills' in k and 'Materials or meat from' in k, f"desk: 200 kills at your level ({k[:120]})")
        await R("document.getElementById('lab34-chances').click()")
        rows = await R("document.querySelectorAll('#lab34-out tr').length")
        check(rows >= 4, f"desk: a foe's drop chances, a row a thing ({rows - 1} rows)")
        await page.screenshot(path=str(OUT / 'desk_chances.png'))
        # a plain Legendary in the bag
        await R("window.__rpgx.setLevel(30)"); await page.wait_for_timeout(300)
        await R("window.__rpgx.give({ id: 'sword', r: 'orange', s: { str: 6, agi: 5, int: 4 }, il: 30 }, 1)")
        await R("document.getElementById('me-face').click()"); await page.wait_for_timeout(500)
        await R("document.getElementById('bag-tab-main').click()"); await page.wait_for_timeout(300)
        leg = await R("""(() => { const t = [...document.querySelectorAll('#bag-grid .tile, #bag-grid button')].find((x) => x.classList.contains('r-orange')); if (!t) return null; t.dispatchEvent(new MouseEvent('mouseenter'));
          const d = document.getElementById('item-detail'); return { text: d.textContent.slice(0, 160), color: getComputedStyle(d.querySelector('b') || d).color }; })()""")
        check(leg and 'Legendary' in leg['text'] and leg['color'].startswith('rgb(255, 1'), f"desk: a plain Legendary sword reads Legendary, in orange ({leg})")
        await page.screenshot(path=str(OUT / 'desk_legendary.png'))
        check(not errs, f"desk: no page errors ({errs[:3]})")
        probs = await R("window.__rpgx.problemsLog()")
        check(not probs, f"desk: no problems logged ({probs[:3]})")
        await ctx.close()
        for mode, args in [('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2)),
                           ('upright', dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2))]:
            ctx, page, errs = await start(b, args)
            await bag_and_meals(page, mode)
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
