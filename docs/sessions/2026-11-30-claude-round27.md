# Session 2026-11-30 — Round 27: a name and a logo, a high-end look, the loading map, an Android app

## What changed
Owner (2026-11-30, 17:45): "ok ui pass. rejig stuff to look more high end. loading screen needs to be a nice map and
animqtion,we need a game name and a logo. ispired from new games wow combined with mu qnd gta?. also give me an apk for
this"

- **Name (a proposal): WAKELANDS, The Returning Kingdom.** The land itself is waking (the Ancients' cities rising, the
  "waking ground" of the first act); a short place-name title like MU or San Andreas, with the world overview's own name
  "The Returning Kingdom" under it. The page is now called "Wakelands Lab". A real check of the name (trademarks, stores)
  is needed before any release.
- **Logo** (`art/make_logo.py`): carved gold capitals with a bevel, a dark rim and a faint teal glow, the W and the S
  bigger (an MMO's silhouette); above them a ring of the Ancients' marks round a pointed door standing ajar with light in
  the gap, a small crown over it (the Returning Kingdom), a few glints (MU); "The Returning Kingdom" on a dark gilt plate.
  The app's icon is the ring, the door and the crown on a dark faceted tile with a gilt edge.
- **Loading screen:** the Frontier painted from its own land (`art/make_vista.py`: heights lit from the north-west, each
  kind of land its colour, woods, snow on the peaks, lakes and the sea, the coast) drifts slowly; the twelve regions'
  names and levels fade in; the story's road draws itself in gold from the dig camp past Stillwater, Tidemark, the Crags,
  Cinderhold, the Sands, Brightwater and the black stone to the Sealed Rift, its places lighting up as it passes; the
  two capitals have pulsing crowns, the Rift a violet light; clouds pass, embers rise; the logo above, a gilt bar, the
  status and a tip below. The same picture is behind the waystone and dungeon travel screen.
- **The look:** every window (menus, bag, talents, the map, conversations, the save slots, the ability bar) wears one gilt
  frame with faceted corners; buttons are dark stone with a gilt edge, the main one polished gold; your face sits in a
  double gold ring with your level on a gold facet; glossy life, enemy and boss bars, a glowing teal experience bar; a
  gilt ring round the minimap with north as a gold facet; ability sockets with gold rims (the fourth glows); titles in
  Cinzel (carved Roman capitals), the rest in Barlow. Messages are a dark ribbon across the bottom with gold rules.
- **Big titles (GTA's mission text):** coming into a region or a capital shows its name large in gold in the middle of the
  view, its levels and a line about it, for about four seconds (was a message at the bottom); finishing a quest shows
  "Quest complete" and its name.
- **Fonts inside the page** (`fonts/`, cut down from Google Fonts, Open Font License): no font server, so it looks the same
  offline and in the app.
- **The Android app** (`tools/android/`): Wakelands-Lab.apk, about 3.6 MB. One screen showing the whole offline game, full
  screen, the screen kept awake, turning with the phone; the back button is the game's Esc (it never closes the app);
  sound and timers stop while it is in the background; saves stay on the phone. Android 7 and newer. Signed with a debug
  key that is the same for every build, so a newer one installs over an older one and keeps the saves (a store release
  needs a real key).
- Lab → Travel: "The loading screen" (now shown 9 s, long enough to see the road), "A region's title", "Quest complete
  title".

## How it is made
- `art/make_logo.py` (SVG photographed by the browser; logo.webp in the page, logo.png, icon-48 to 512),
  `art/make_vista.py` (vista.webp, vista.json: the picture's edges in metres). `fonts/make_fonts.py` (from a checkout of
  github.com/google/fonts). `build.py` puts the fonts and the pictures into the page.
- The app is built without the Android SDK (it cannot be downloaded here): `tools/android/app/` holds the manifest, the
  name and theme, and the screen written in smali (Android's own assembly); `tools/android/build_apk.py` puts the offline
  page and the icons in, builds it with apktool and signs it with uber-apk-signer (both from GitHub releases, not kept in
  git).
- Tests: `check_round27.py` (the name, the pictures, the fonts with no font server, the frame, a region's title on
  arriving, Quest complete, the titles inside a phone's screen sideways and upright). `check_page.py` ×3,
  `sweep_check.py`, `check_round25.py`, `check_round26.py` and the node tests still pass.

## What to test
1. Open the Lab page: the loading screen (the map, the road, the logo); the start menu.
2. Walk into another region: its name in gold in the middle. Finish a quest: "Quest complete".
3. Open the bag, the talents, the map, a conversation: the frames and buttons.
4. On the phone: install Wakelands-Lab.apk (allow installs from your browser or files app when Android asks), play a few
   minutes; press back (the menu opens and closes); switch away and back; check it is cooler on Battery saver.

## Fix after the owner's first try (18:22, "apk doesnt install")
- The first APK had its resources table (resources.arsc) packed; Android 11 and newer refuse that for an app that targets
  them ("App not installed"). Now it is stored unpacked on a 4-byte boundary (`app/apktool.yml` doNotCompress), and
  `build_apk.py` stops with a message if that ever comes back. Checked with aapt2 (package, Android 7 to 14, the screen)
  and the signer's verify (v2 and v3 signatures, aligned).

## Fixes after the owner played the app (18:32, "the game loads slightly lower than the screen, bottom cuts out. sound is buzzing as well artifacty")
- **Cut off at the bottom:** the page keeps a phone's notch and home bar out with padding at the top and bottom of the
  frame, but the game was still the whole screen's height, so it was pushed down by the notch's height and its bottom
  went off the screen. Now the game is the height that is left (`#app` in page.html); the side spacing also keeps clear
  of a notch at the side (`--edge`). The app itself no longer draws into the notch area (Android: `never`).
- **Buzzing sound:** on a phone the sound now gets a bigger buffer (`latencyHint: 'playback'`, so it does not run dry
  while the page is busy drawing), a limiter on everything (many sounds at once never clip), nothing under 90 Hz (a phone's
  speaker cannot play it and buzzes trying), and the music's echo is two short fed-back delays instead of a 2.6 s stereo
  convolution (too heavy for a phone's sound thread). Computers keep the full echo, with the limiter too.
- The app is now version 28 ("Lab round 27b"): it installs over the first one.

## Fixes after the owner's next try (18:43, again 22:49: "the chracters some look janky, clothes scale wrong, hair comes through hats. Can we do an update design pass for this too. also still pressing a healt pot or other stuff in the ui while walking forward still doesnt work")
- **Hair through hats and through the head:** on all ten bodies some of the hair's corners sat just under the scalp, so
  bare skin showed through the hair and the hair's edges poked through a helmet's rim. `content/looks27.js` moves every
  hair corner that was under or barely over the scalp out to 5 mm over it (deep roots, like the Veyli's fins, stay).
  The model data is changed once; the original is kept in `content/.orig/looks27.json`, so running it again changes
  nothing. A helmet still hides the hair; it now sits lower on the brow and does not bulge where it faces down.
- **Clothes "scaling wrong":**
  - The belt was a hoop out past the hands: it was drawn round everything at the waist's height, the arms hanging there
    too. It now goes round the waist only (`armour.js`, the belt ring).
  - The colour bands of the armour (collar, belt line, knee bands, a steel seam, the iron chest's band) were coloured
    triangle by triangle, so their edges were saw-toothed and they slid round as the body moved. The armour's pieces are
    now cut along each band's line, so the bands are straight (`cutsFor`, `splitPoly`); sleeves are cut first and get no
    bands; gloves have no bands (they ran askew along a slanted arm). Fewer bands overall: no tunic hem, no cloth collar,
    one seam on steel, a knee band on steel only, boots just a sole and a top.
  - Cost: a full set is about 35% more triangles (about 3,500 to 4,100 instead of 2,700 to 2,850).
- **A potion (or any button) while walking on a phone:** with one finger on the stick, a phone sends no "click" for a
  tap of a second finger, so the potion slots, your face (the bag), the menu buttons and the minimap did nothing while you
  walked. The page now watches every finger itself: a second finger's short tap on a button presses it (and the phone's
  own click, if one comes later, is dropped so nothing happens twice).
- **Lab:** Menu → Travel → **Character looks**: pick any of the ten bodies and a whole armour set, **Try it on**. A look
  only: nothing in the bag changes and the save keeps your own body ("Your own body" and "Your own gear" put them back).
- **Tests:** `tests/looks27.js` (the hair of all ten bodies clear of the scalp; the belt within the waist; every set on
  every body whole and skinned, a helmet hiding the hair; at most 4,300 triangles; the leather jerkin's lines straight).
  `check_round27.py` now also walks with one finger and taps a potion with a second (the count goes down by one), then
  your face (the bag opens), on a phone sideways and upright; with the fix switched off those fail. `check_round27.py` also
  tries the Lab's Try it on (another body in steel; the save keeps your own). New test hooks: `__rpgx.dress(base, wear)`,
  `__rpgx.view(turn)`, `__rpgx.hurt(n)`, `__rpgx.savedLook()`. The other node tests, `check_page.py` ×3,
  `check_round25.py`, `check_round26.py` and `sweep_check.py` still pass.
- The app is now version 29 ("Lab round 27c"): it installs over the last one. Published as version 45 of the Lab page.

### What to test
1. On the phone: hold the stick to walk and tap a potion slot with your other thumb: you drink it (when not at full
   health). Same for your face (the bag) and the minimap.
2. Menu → Travel → Character looks: try each armour set on a few bodies (the Brann and the Nymari most): the belt sits on
   the waist, the bands are straight, no hair shows through a helmet or through the head. Turn the camera round them.

## Known issues / not done yet
- The name and the logo are proposals; the logo is made by a script, so a new name is a quick change.
- The app shows the Lab page (with the Lab's tools); a store build would hide them and need a real signing key.
- The path cards keep their old copper ribbon.
- A helmet on the Brann and the Veyli bulges over the brow a little (their head region takes in the brow).

## Files touched
`tools/web_preview/page.html`, `app.js`, `build.py`, `art/` (new: make_logo.py, make_vista.py, logo.webp, logo.png,
icon-*.png, vista.webp, vista.json), `fonts/` (new), `check_round27.py` (new); `tools/android/` (new); `.gitignore`;
`docs/STATUS.md`, `docs/decisions.md`, `docs/board.md`, this note. Round 27c: `tools/web_preview/armour.js`, `app.js`,
`data/model.json`, `content/looks27.js` and `content/.orig/looks27.json` (new), `tests/looks27.js` (new),
`page.html`, `check_round27.py`, `tools/android/app/apktool.yml`.
