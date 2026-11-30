"""Check the built Lab page in a real browser with the real three.js before publishing.

    python3 tools/web_preview/check_page.py            (a computer screen, 1280 x 760)
    python3 tools/web_preview/check_page.py --phone    (a phone held sideways, 844 x 390)
    python3 tools/web_preview/check_page.py --upright  (a phone held upright, 390 x 844)

It starts a new game, walks the start, opens the world map, visits a few towns, and prints the draw calls at each place
and every page error. Screenshots go to build/check/. Exit status 1 if the page had errors.

Written on 2026-11-30 to replace the lost real_check.py (docs/sessions/2026-11-30-claude-lab-restored.md).
"""
import asyncio
import json
import pathlib
import sys
import tempfile
import shutil

HERE = pathlib.Path(__file__).resolve().parent
PAGE = HERE / "build" / "rpgx_movement_lab.html"
THREE = HERE / "vendor" / "three.min.js"
SHOTS = HERE / "build" / "check"

# Counts what each frame draws: wraps three.js's render once the page has made its renderer.
HOOK = """
(() => {
  const wrap = () => {
    if (!window.THREE || !THREE.WebGLRenderer || THREE.WebGLRenderer.__wrapped) return !!(window.THREE && THREE.WebGLRenderer && THREE.WebGLRenderer.__wrapped);
    const R = THREE.WebGLRenderer;
    function W(...a) { const r = new R(...a); const render = r.render.bind(r);
      // (three.js resets its counts after drawing the shadows: reset them here instead, so the shadow pass counts too)
      r.info.autoReset = false;
      r.render = (s, c) => { r.info.reset(); render(s, c); window.__last = { calls: r.info.render.calls, triangles: r.info.render.triangles, programs: (r.info.programs || []).length }; };
      return r; }
    W.prototype = R.prototype; Object.assign(W, R); W.__wrapped = true; THREE.WebGLRenderer = W; return true;
  };
  const t = setInterval(() => { if (wrap()) clearInterval(t); }, 1);
  window.__info = () => window.__last || { calls: 0, triangles: 0, programs: 0 };
})();
"""


async def run(mode):
    from playwright.async_api import async_playwright
    SHOTS.mkdir(parents=True, exist_ok=True)
    profile = tempfile.mkdtemp(prefix="rpgx_check_")
    errors = []
    sizes = {"desk": dict(viewport={"width": 1280, "height": 760}),
             "phone": dict(viewport={"width": 844, "height": 390}, is_mobile=True, has_touch=True, device_scale_factor=2),
             "upright": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)}
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(
            profile, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], **sizes[mode])
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append("page: " + str(e)[:300]))
        page.on("console", lambda m: errors.append("console: " + m.text[:300]) if m.type == "error" and "Failed to load" not in m.text else None)
        await page.add_init_script(HOOK)
        await page.route("**/three.min.js", lambda r: r.fulfill(path=str(THREE), content_type="application/javascript"))
        await page.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(body="", content_type="text/css"))
        await page.route("https://fonts.gstatic.com/**", lambda r: r.fulfill(body="", content_type="font/woff2"))
        await page.goto("file://" + str(PAGE) + "#test")
        await page.wait_for_timeout(2500)
        touch = mode != "desk"
        click = page.tap if touch else page.click
        await click("#slot-list .slot .btn.primary")
        await page.wait_for_timeout(800)
        if await page.is_visible("#name-input"):
            await page.fill("#name-input", "Ida")
            await click("#create-begin")
            await page.wait_for_timeout(1500)
        if await page.is_visible("#path-pick"):
            await click("#pp-cards [data-path=melee]")
            await click("#pp-begin")
        await page.wait_for_timeout(2500)
        # (round 25) a new game opens with a few lines over the land, then the carter's first quest
        if await page.is_visible("#opening"):
            await page.wait_for_timeout(5200)
            await page.screenshot(path=str(SHOTS / f"{mode}_opening.png"))
            await click("#opening-go")
            await page.wait_for_timeout(1800)
            if await page.is_visible("#dialog"):
                await page.screenshot(path=str(SHOTS / f"{mode}_oswin.png"))
                await page.evaluate("document.querySelector('#dialog-actions .btn:not(.primary)') && document.querySelector('#dialog-actions .btn:not(.primary)').click()")
                await page.wait_for_timeout(400)
                await page.keyboard.press("Escape")
        if await page.is_visible("#settings"):
            await click("#menu-btn")

        async def settle(extra=1500):
            for _ in range(160):
                if await page.evaluate("(() => { const f = window.__rpgx.frontier(); return !f || (f.chunks > 6 && f.queue === 0); })()"):
                    break
                await page.wait_for_timeout(250)
            await page.wait_for_timeout(extra)

        async def note(name):
            i = await page.evaluate("window.__info()")
            await page.screenshot(path=str(SHOTS / f"{mode}_{name}.png"))
            print(f"{name:28s} draws {i['calls']:4d}, triangles {i['triangles'] // 1000}k, shaders {i['programs']}")
            return i

        await settle()
        await note("start")
        # the world map
        await page.evaluate("document.getElementById('map-btn') ? document.getElementById('map-btn').click() : null")
        await page.keyboard.press("KeyM") if not touch else None
        await page.wait_for_timeout(900)
        await page.screenshot(path=str(SHOTS / f"{mode}_map.png"))
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(400)
        # a few towns
        towns = await page.evaluate("""(() => { const t = RPGX_COMBAT.world.places.filter((x) => x.kind === 'town');
            const pick = ['fr_millford', 'fr_cinderhold', 'fr_sunthread'];
            const got = t.filter((x) => pick.some((p) => x.id.startsWith(p)));
            return (got.length >= 2 ? got : t.filter((_, i) => i % 9 === 1)).slice(0, 3).map((x) => [x.id, x.pos[0], x.pos[1]]); })()""")
        for tid, x, z in towns[:3]:
            await page.evaluate(f"window.__rpgx.teleport({x}, {z})")
            await settle(2000)
            await note("town:" + str(tid))
        await ctx.close()
    shutil.rmtree(profile, ignore_errors=True)
    print(f"{len(errors)} page errors; screenshots in {SHOTS}")
    for e in errors[:12]:
        print("  - " + e)
    return 1 if errors else 0


if __name__ == "__main__":
    mode = "phone" if "--phone" in sys.argv else "upright" if "--upright" in sys.argv else "desk"
    sys.exit(asyncio.run(run(mode)))
