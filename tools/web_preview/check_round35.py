"""Round 35 browser checks (owner, 2026-12-06: "can we update the audio. use different music for danger or normal areas
dungeons. give big areas individual audios. Think lotr meets pirates of the caraibean ... make epic audios"; "in combat
music too"):
  - the Lab's music list holds every piece; "Play it" holds one, "Back to where you are" lets go;
  - the music follows where you are: a town (the Dig Country's town piece), ground above your level (Greyspine's danger
    piece), a fight (the Dig Country's fight), a dungeon (a den's piece);
  - a few pieces rendered in the page (an offline audio context): sound, no gaps, no clipping, nothing broken;
  - no problems logged, no page errors, on a desk and a phone.

    python3 tools/web_preview/check_round35.py   (after build.py; exit 1 on a failure)
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent; PAGE = HERE / 'build' / 'rpgx_movement_lab.html'; THREE = HERE / 'vendor' / 'three.min.js'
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

async def wait_music(page, want, secs=8):
    for _ in range(int(secs * 4)):
        n = await page.evaluate("window.__rpgx.musicNow()")
        if n['id'] == want: return n
        await page.wait_for_timeout(250)
    return n

RENDER = """async (id) => {
  const sr = 22050, secs = 6, ctx = new OfflineAudioContext(2, sr * secs, sr), out = ctx.createGain(); out.connect(ctx.destination);
  const P = new RPGxMusic.Player(ctx, out, { light: %s });
  P.play(id); P.fill(P.playing[0], secs, 0);
  const buf = await ctx.startRendering(), L = buf.getChannelData(0);
  let s = 0, peak = 0, nan = 0, quiet = 0, run = 0;
  for (let i = sr * 2.5; i < L.length; i++) { const a = L[i]; if (Number.isNaN(a)) { nan++; continue; } s += a * a; peak = Math.max(peak, Math.abs(a)); run = Math.abs(a) < 1e-4 ? run + 1 : 0; quiet = Math.max(quiet, run); }
  return { rms: Math.sqrt(s / (L.length - sr * 2.5)), peak, nan, gap: quiet / sr };
}"""

async def music_checks(page, mode, light):
    R = lambda js: page.evaluate(js)
    n = await R("document.querySelectorAll('#lab35-pick option').length")
    check(n >= 57, f"{mode}: the Lab's music list holds every piece ({n})")
    held = await R("window.__rpgx.forceMusic('drowned_coast_combat')")
    got = await wait_music(page, 'drowned_coast_combat', 4)
    check(held == 'drowned_coast_combat' and got['id'] == 'drowned_coast_combat' and got['forced'], f"{mode}: Play it holds a piece ({got['id']}, {got['name']})")
    await R("window.__rpgx.forceMusic(null)")
    # a town: Millford
    await R("document.getElementById('lab33-board').click()")
    got = await wait_music(page, 'dig_country_town')
    check(got['id'] == 'dig_country_town', f"{mode}: back to where you are, in Millford: the Dig Country's town piece ({got['id']}; {got['state'].get('town')})")
    # ground far above your level: Greyspine's waystone at level 1
    # (the waystone stands in a town, and a town is never danger: step out until the town is behind you)
    for dx, dz in [(80, 0), (-80, 0), (0, 80), (0, -80), (120, 60), (-120, -60), (160, 0), (0, 160)]:
        await R(f"window.__rpgx.teleport(24.89 + {dx}, -394.94 + {dz}, 0)"); await page.wait_for_timeout(900)
        st = (await R("window.__rpgx.musicNow()"))['state']
        if not st.get('town') and st.get('region') == 'greyspine' and st.get('danger'): break
    got = await wait_music(page, 'greyspine_danger', 10)
    check(got['id'] in ('greyspine_danger', 'greyspine_combat'), f"{mode}: Greyspine at level 1 is danger: its danger piece ({got['id']}; danger {got['state'].get('danger')})")
    # a fight: a caravan's bandits in the Dig Country
    await R("window.__rpgx.labRoadEvent('caravan')"); await page.wait_for_timeout(400)
    await R("(() => { const e = window.__rpgx.roadEvent(), w = window.__rpgx.where(); const dx = e.x - w.x, dz = e.z - w.z, d = Math.hypot(dx, dz); window.__rpgx.teleport(e.x - dx / d * 6, e.z - dz / d * 6, Math.atan2(dx, dz)); })()")
    got = await wait_music(page, 'dig_country_combat', 10)
    check(got['id'] == 'dig_country_combat', f"{mode}: a fight in the Dig Country: its fight ({got['id']})")
    await R("window.__rpgx.killEventFoes()"); await R("window.__rpgx.endRoadEvent()")
    # a dungeon: Sandscar Den is a den
    await R("window.__rpgx.den('sandscar_den')"); await page.wait_for_timeout(2500)
    got = await wait_music(page, 'dungeon_den', 12)
    check(got['id'] in ('dungeon_den', 'dig_country_combat'), f"{mode}: Sandscar Den: a den's piece ({got['id']})")
    # pieces rendered in the page
    for pid in ['dig_country', 'drowned_coast_combat', 'boss', 'shattered_reach_danger']:
        r = await page.evaluate(RENDER % ('true' if light else 'false'), pid)
        check(r['rms'] > 0.012 and r['peak'] < 0.98 and r['nan'] == 0 and r['gap'] < 1.2, f"{mode}: {pid} rendered: sound {r['rms']:.3f}, peak {r['peak']:.2f}, longest silence {r['gap']:.2f} s")
    probs = await R("window.__rpgx.problemsLog()")
    check(not probs, f"{mode}: no problems logged ({probs[:3]})")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        for mode, args, light in [('desk', {'viewport': {'width': 1280, 'height': 800}}, False),
                                  ('phone', dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=1), True)]:
            ctx, page, errs = await start(b, args)
            await music_checks(page, mode, light)
            check(not errs, f"{mode}: no page errors ({errs[:3]})")
            await ctx.close()
        await b.close()
    print('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
