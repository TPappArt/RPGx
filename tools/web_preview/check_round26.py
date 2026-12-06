"""Round 26 browser checks: the main story's new steps as the page shows them (the star over a story giver, the
urgency line in the tracker, the level in the conversation), the Caretaker on the hill once step 15 is done, a choice
that moves the hidden meter, a step that ends on a card, a choice that needs the meter, the ending, the ground shaking,
the two capitals (the Regent at the throne, the Spire), a territory taken over by a new family; then on a phone, the
tracker and a choice. No page errors.

    python3 tools/web_preview/check_round26.py   (after build.py; screenshots in build/r26; exit 1 on a failure)
"""
import asyncio, json, math, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE/'build'/'rpgx_movement_lab.html'; THREE = HERE/'vendor'/'three.min.js'
OUT = HERE / 'build' / 'r26'; OUT.mkdir(parents=True, exist_ok=True)
D = json.load(open(HERE/'combat_data.json'))
NPC = {n['id']: n for n in D['world']['npcs']}
fails = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

async def newgame(page, touch):
    click = page.tap if touch else page.click
    await page.goto('file://' + str(PAGE) + '#test'); await page.wait_for_timeout(2500)
    await click('#slot-list .slot .btn.primary'); await page.wait_for_timeout(800)
    if await page.is_visible('#name-input'):
        await page.fill('#name-input', 'Ida'); await click('#create-begin'); await page.wait_for_timeout(1500)
    if await page.is_visible('#path-pick'):
        await click('#pp-cards [data-path=melee]'); await click('#pp-begin')
    await page.wait_for_timeout(2000)
    await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(1200)
    await page.evaluate("(() => { const d = document.getElementById('dialog'); if (!d.hidden) d.querySelector('[data-close=dialog]').click(); })()")

async def r26(page): return await page.evaluate('window.__rpgx.r26()')
async def press(page, text):
    """click the dialog button whose label starts with `text`"""
    return await page.evaluate("""(t) => { const b = [...document.querySelectorAll('#dialog-actions button')].find((x) => x.textContent.startsWith(t) && !x.disabled);
      if (b) b.click(); return !!b; }""", text)
async def near(page, gid, d=3.0, wait=2500):
    n = NPC[gid]
    await page.evaluate(f"window.__rpgx.put({n['pos'][0] + math.sin(n['yaw']) * d}, {n['pos'][1] + 0.3}, {n['pos'][2] + math.cos(n['yaw']) * d}, {n['yaw'] + math.pi}, -0.12, 4.2)")
    await page.wait_for_timeout(wait)
async def card_done(page):
    await page.evaluate("document.getElementById('opening').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}))"); await page.wait_for_timeout(400)
    await page.evaluate("document.getElementById('opening-go').click()"); await page.wait_for_timeout(900)

async def run():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width': 1280, 'height': 760})
        page = await ctx.new_page()
        await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
        await page.route('https://fonts.**/**', lambda r: r.fulfill(body='', content_type='text/css'))
        errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
        await newgame(page, False)

        # ------------------------------------------------ step 16: Teren, the star, the tracker's urgency
        await page.evaluate("window.__rpgx.storyStep('story_16')"); await page.wait_for_timeout(2500)
        r = await r26(page)
        S16 = D['quests']['story_16']['step']        # (round 30: the story in the loop's order: Down the Steps is step 11 now)
        check(r['done'] == S16 - 1 and r['marks'] >= 1, f"from step {S16} the dig camp's scout has the story's star over him ({r['marks']} starred)")
        await page.evaluate("window.__rpgx.talkTo('veyli_villager')"); await page.wait_for_timeout(500)
        r = await r26(page)
        check(r['dialog'] and f"level {D['quests']['story_16']['level']}" in (r['chain'] or '') and f'{S16} of 30' in (r['chain'] or ''), f"his offer says the step and its level ({r['chain']})")
        await press(page, "I'll do it"); await page.wait_for_timeout(600)
        await page.evaluate("document.querySelector('[data-close=dialog]').click()"); await page.wait_for_timeout(500)
        r = await r26(page)
        check(r['urgent'] == D['quests']['story_16']['urgent'], f"the tracker says what is at stake ({r['urgent']})")
        await page.screenshot(path=str(OUT/'tracker.png'), clip={'x': 980, 'y': 100, 'width': 300, 'height': 160})

        # ------------------------------------------------ the Caretaker, a choice, the meter
        await near(page, 'st26_caretaker', 3.0, 3500)
        r = await r26(page)
        check('st26_caretaker' in r['people'], 'the Caretaker stands on the ruin hill')
        await page.screenshot(path=str(OUT/'caretaker.png'))
        await page.evaluate("window.__rpgx.talkTo('st26_caretaker')"); await page.wait_for_timeout(500)
        r = await r26(page)
        ch = [x for x in r['buttons'] if x['choice']]
        check(len(ch) == 3 and 'who rules' in r['dialogText'], f"it asks who rules above; three answers ({len(ch)})")
        await page.screenshot(path=str(OUT/'choice.png'))
        await press(page, 'The Crown rules'); await page.wait_for_timeout(500)
        r = await r26(page)
        check(r['meter'] == 8 and r['chose'].get('story_16') == 'crown' and 'Everyone who lives on it' in r['dialogText'], f"the answer moves the hidden meter (+8) and it answers back (meter {r['meter']})")
        await press(page, 'Go on'); await page.wait_for_timeout(600)
        r = await r26(page)
        check(r['dialog'] and 'old land is coming back' in r['dialogText'], 'then it offers the next step at once')
        await page.evaluate("document.querySelector('[data-close=dialog]').click()")

        # ------------------------------------------------ step 21 ends on a card
        await page.evaluate("window.__rpgx.storyStep('story_21')"); await page.wait_for_timeout(2500)
        await page.evaluate("window.__rpgx.talkTo('st26_odra')"); await page.wait_for_timeout(400)
        await press(page, "I'll do it"); await page.wait_for_timeout(400)
        await page.evaluate("window.__rpgx.finishActive()"); await page.wait_for_timeout(400)
        await page.evaluate("window.__rpgx.talkTo('st26_odra')"); await page.wait_for_timeout(400)
        await press(page, 'Hand it in'); await page.wait_for_timeout(5000)
        r = await r26(page)
        check(r['card'] == 'What the Crystal Remembers', f"the Long Grotto's step ends on a memory ({r['card']})")
        await page.screenshot(path=str(OUT/'card.png'))
        await card_done(page)
        r = await r26(page)
        check(r['dialog'] and 'Cinderhold' in r['dialogText'], 'and then the captain goes on to the next step (round 30: to Cinderhold)')
        await page.evaluate("document.querySelector('[data-close=dialog]').click()")

        # ------------------------------------------------ the voice (a reach goal ends on a card); the Caretaker's locked answer
        await page.evaluate("window.__rpgx.storyStep('story_27')"); await page.wait_for_timeout(2000)
        await page.evaluate(f"window.__rpgx.talkTo('{D['quests']['story_27']['giver']}')"); await page.wait_for_timeout(400)      # (round 30: Saveth gives it now)
        await press(page, "I'll do it"); await page.wait_for_timeout(300)
        await page.evaluate("window.__rpgx.finishActive()"); await page.wait_for_timeout(1500)
        r = await r26(page)
        check(r['card'] == 'The Black Stone', f"reaching the black stone shows what it says ({r['card']})")
        await card_done(page)
        await page.evaluate("window.__rpgx.storyStep('story_29')"); await page.wait_for_timeout(2000)
        await page.evaluate("window.__rpgx.setMeter(-40)")   # (round 32: morale runs -100 to +100; under -30 is low)
        await page.evaluate("window.__rpgx.talkTo('st26_iona')"); await page.wait_for_timeout(300)
        await press(page, "I'll do it"); await page.wait_for_timeout(300)
        await page.evaluate("document.querySelector('[data-close=dialog]').click()")
        await near(page, 'st26_caretaker', 3.5, 1500)
        await page.evaluate("window.__rpgx.talkTo('st26_caretaker')"); await page.wait_for_timeout(400)
        r = await r26(page)
        locked = [x for x in r['buttons'] if x['choice'] and x['off']]
        check(len(locked) == 1 and 'would not believe you' in locked[0]['t'], f"with the meter low, standing together is shown but cannot be chosen ({[x['t'][:30] for x in locked]})")
        await page.screenshot(path=str(OUT/'locked.png'))
        await press(page, 'Ask it to slow'); await page.wait_for_timeout(300)
        await page.evaluate("document.querySelector('[data-close=dialog]').click()")

        # ------------------------------------------------ the ending
        await page.evaluate("window.__rpgx.storyStep('story_30')"); await page.wait_for_timeout(2000)
        await page.evaluate("window.__rpgx.setMeter(-40)")   # (round 32: morale runs -100 to +100; under -30 is low)
        await page.evaluate("window.__rpgx.talkTo('st26_caretaker')"); await page.wait_for_timeout(300)
        await press(page, "I'll do it"); await page.wait_for_timeout(300)
        await page.evaluate("window.__rpgx.finishActive()"); await page.wait_for_timeout(300)
        await page.evaluate("window.__rpgx.talkTo('st26_caretaker')"); await page.wait_for_timeout(400)
        r = await r26(page)
        refuse = next((x for x in r['buttons'] if x['t'].startswith('Refuse')), None)
        check(refuse and refuse['off'] and any(x['t'].startswith('Take') and not x['off'] for x in r['buttons']), 'at the end, with the meter low, only taking the offer is open')
        await page.evaluate("window.__rpgx.setMeter(70)")
        await page.evaluate("window.__rpgx.talkTo('st26_caretaker')"); await page.wait_for_timeout(400)
        await press(page, 'Refuse it'); await page.wait_for_timeout(400)
        await press(page, 'Go on'); await page.wait_for_timeout(5500)
        r = await r26(page)
        check(r['card'] == 'Two Worlds, One Door' and r['lean'] == 'mend', f"refusing with the meter high gives the good ending ({r['card']}, {r['lean']}, {r['meter']})")
        await page.screenshot(path=str(OUT/'ending.png'))
        await card_done(page)

        # ------------------------------------------------ the ground shakes
        await page.evaluate("window.__rpgx.tremor()"); await page.wait_for_timeout(700)
        r = await r26(page)
        check(r['shake'] > 0.05 and r['tremorLeft'] > 0 and any(l in r['toast'] for v in D['story']['tremors']['lines'].values() for l in v), f"a tremor shakes the view and says so ({r['shake']}: {r['toast'][:50]})")

        # ------------------------------------------------ the capitals
        await page.evaluate("document.querySelector('[data-go=cap_tidemark]').click()"); await page.wait_for_timeout(4500)
        await page.evaluate("window.__rpgx.put(%f, %f, %f, %f, -0.18, 9)" % (NPC['st26_regent']['pos'][0] + math.sin(NPC['st26_regent']['yaw']) * 4.5, NPC['st26_regent']['pos'][1] + 0.3,
                            NPC['st26_regent']['pos'][2] + math.cos(NPC['st26_regent']['yaw']) * 4.5, NPC['st26_regent']['yaw'] + math.pi))
        await page.wait_for_timeout(3500)
        r = await r26(page)
        check('st26_regent' in r['people'], 'the Regent sits in the hall in Tidemark')
        await page.screenshot(path=str(OUT/'regent.png'))
        await page.evaluate("document.querySelector('[data-go=cap_brightwater]').click()"); await page.wait_for_timeout(4500)
        r = await r26(page)
        check('st26_telva' in r['people'], 'the Archmagister stands at the Spire\'s door in Brightwater')
        await page.screenshot(path=str(OUT/'brightwater.png'))

        # ------------------------------------------------ a territory a family took over
        t = next(t for t in D['world']['territories'] if t.get('family') == 'dead')
        await page.evaluate(f"window.__rpgx.put({t['pos'][0] + 30}, 60, {t['pos'][1]}, {-math.pi / 2}, -0.2, 9)"); await page.wait_for_timeout(5000)
        await page.screenshot(path=str(OUT/'territory.png'))
        check(not errs, f"no page errors ({errs[:2]})")
        await ctx.close()

        # ------------------------------------------------ a phone: the tracker and a choice fit
        ctx = await b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        await page.route('**/three.min.js', lambda r: r.fulfill(path=str(THREE), content_type='application/javascript'))
        await page.route('https://fonts.**/**', lambda r: r.fulfill(body='', content_type='text/css'))
        errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
        await newgame(page, True)
        await page.evaluate("window.__rpgx.storyStep('story_26')"); await page.wait_for_timeout(2500)
        await page.evaluate("window.__rpgx.talkTo('st26_telva')"); await page.wait_for_timeout(400)
        await press(page, "I'll do it"); await page.wait_for_timeout(300)
        await page.evaluate("document.querySelector('[data-close=dialog]').click()"); await page.wait_for_timeout(500)
        r = await r26(page)
        check(bool(r['urgent']), f"on a phone the tracker shows the urgency too ({r['urgent']})")
        await page.screenshot(path=str(OUT/'phone_tracker.png'))
        await near(page, 'st26_quillan', 3.0, 2500)
        await page.evaluate("window.__rpgx.talkTo('st26_quillan')"); await page.wait_for_timeout(500)
        fit = await page.evaluate("""(() => { const d = document.getElementById('dialog').getBoundingClientRect();
          return [...document.querySelectorAll('#dialog-actions .btn.choice')].every((b) => { const r = b.getBoundingClientRect(); return r.right <= d.right + 1 && r.left >= d.left - 1; }); })()""")
        check(fit, 'on a phone the Conclave\'s three choices fit in the conversation')
        await page.screenshot(path=str(OUT/'phone_choice.png'))
        check(not errs, f"no page errors on the phone ({errs[:2]})")
        await b.close()

asyncio.run(run())
if fails: print(f'\n{len(fails)} FAILED'); sys.exit(1)
print('\nall passed')
