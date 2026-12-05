# Session 2026-12-05 — Lab round 33: region chapters, notice boards, road events; the screen's layout; the chase; the trader's card

Owner (2026-12-05, 08:37): "continue": the rest of round 28's plan, which the owner said yes to (chapters, town boards,
road events).
Owner (08:56): "continue the previus round and move the potions to above the dash target sidefix the ui distribution.
especially chech on portrait on mobile. Check every time you would get overlaps. no overlaps of the mwnu anywhere. In
combat you can move to a point where you can pull mobs to a point where they start running back to their place this is a
bit of a chese. can we make the mob that is being hit to still follow you. You can pull this guy anywhere. any ones you
dont attack can reset. In dungeons, once you get agro either the mob dies or you. you never lose agro. update git too"
Owner (17:55): "continue and, when you sell weapons on the weapon popup the icons are huge seems like a bug. rearange so
that its easy to view use"

Lab version 53, app 37.

## What changed
### Region chapters (`content/r33.js`, `events.js`, `app.js`)
- `combat_data.json` `chapters`: one per region (12): its main-story quests, its plain quests (half needed), its
  dungeons (`den:<id>`, or `raid_done` for the raid), its world bosses (one needed), territory chiefs (up to three), its
  waystones; the reward (coins 50 x top level, 20% of a level's experience, gear: green / blue / purple by level).
- `events.js` `status(chapter, ctx)`: the rows, done or not. `app.js` checks every 2 s (regions you have been to) and
  pays once (`chapter:<area>`), with the quest banner reading "Chapter complete".
- New records: `den:<id>` when a dungeon's beast falls, `chief:<territory>` when a chief does.
- The map's side list: "Chapters · n of 12 done", then the region you are in and the one for your level, each a fold
  with its rows and its reward.

### Notice boards (`content/r33.js`, `build.js`, `app.js`)
- `world.boards`: 20, one in each town's square (open, level, dry ground, off the road, away from people, in sight of the
  middle), facing the middle. `build.js boardShape` (236 triangles): two posts, a little roof, five notices.
- G reads it: the town's people's quests (new, on it, done: go back, done), newest first; one picked marks its giver
  (or the quest) on the map and compass.

### Road events (`content/r33.js`, `events.js`, `app.js`)
- `road_events` in the data (timing, distances, kinds, who comes in each region, pay); loot table `road_event`.
- `events.js RoadEvents`: the clock (held in a fight, a dungeon, building, travelling, a town), and the spot: on the
  nearest road within 45 m, 55-85 m along it ahead (behind if that fails), in the region you are in, clear of towns,
  water and camps.
- `app.js`: the caravan (a wagon `build.js wagonShape`, the merchant, bandits from the region's camps, an elite among
  them; they turn on you within 30 m or when hit), the runner (runs to you, three of the region's hunting beasts at their
  heels), the rift (a ring of light: three void hounds when you are within 32 m, then two cutthroats and a brute). A beam
  of light over it (faint close by), the compass follows it (then goes back to what you followed), a row over the quests
  with the count. Won: coins, experience, a chest. The merchant and the runner say a line as you pass.

### The screen (`page.html`, `app.js`)
- Touch: the potion slots move into `#t-pots` over Target (back into your frame with a mouse).
- `screenState()`: `ui-panel`, `ui-dialog`, `ui-map`, `ui-open` classes on `#app` (watching the cards' `hidden`); on a
  touch screen, the controls, the target frame, the boss bar and loot lines hide while one is open; a conversation also
  hides your frame and quest list.
- `layoutVars()`: `--nav-r`, `--nav-b` (the minimap and its buttons), `--frame-l`, `--foot` (with a mouse, the ability
  bar's height), `--lift` (the hammer out upright: how far the right-hand buttons go up over the build bar).
- `layoutTopBars()` also keeps the target frame, boss bar and arena banner clear of the minimap and its buttons, and of
  the morale ring.
- `placeFloaters()`: Finish (touch), G, the Heroic door, loot lines and messages each stay where the page puts them unless
  they would overlap something or leave the screen; then they move to the nearest clear band (narrowing a message if
  they must).
- Cards (and the trader's, the bag) start right of the menu buttons; with a mouse they and the conversation end above
  the ability bar; the quest banner sideways sits between the minimap and your frame; your frame sits 4 px lower sideways
  (the ring stayed on screen).
- `overlaps()` test hook; `check_layout.py`.

### The chase (`combat.js`, `wildlife.js`, `dungeon.js`)
- `dealDamage` marks a foe the player hits (`struck`); `stays(c)`: hostile to you and (in a dungeon, or struck). Leash
  checks skip such a foe (enemies, territorial beasts, packs, ambushers, spitters, a dungeon room's "you left" reset);
  `_giveUp`: in a dungeon never, struck: only after 5 s more than 90 m away. `cw.holdAggro` set from the page each step.
- `inCombat()` ignores hostile foes more than 120 m away (a beast boss left behind stayed "after you" for good).

### The trader's card (`app.js`, `page.html`)
- The abilities line in a weapon's details: each ability a 22 px icon by its name, two to a row (they were drawn at the
  card's full width).
- `#shop` in rows: the head (a smaller portrait), coins and note, the tabs, the list (scrolls, at least 96 px), what you
  picked (up to about half the card) with its own Sell / Buy / Make button; "Trader" hidden on a phone held sideways;
  upright the card may take two thirds of the screen.

## Why
The owner's words above; round 28's plan.

## What to test
- Lab → Travel → Chapters, notice boards and road events: Ambushed caravan, Runner chased by beasts, Rift on the road
  (walk up; fight; the chest), Next event in 10 s (stand on a road out of town), Millford's notice board (G), This
  region's chapter / Complete the chapter (the banner and the reward), then the map (M) → Chapters.
- On the phone sideways and upright: the potions over Target; a fight with a target (the frame under the menu buttons
  upright); open each card; the hammer out upright.
- Hit a bandit and run far from its camp: it keeps coming. One you did not hit turns back. In a dungeon nothing gives up.
- At Millford's weaponsmith: Sell, tap a weapon: small icons, the Sell button under it.

## Known issues / not done yet
- Chapters cannot see dungeons or chiefs cleared before this round (they count from now).
- Rift Trials and the new kinds of quest (defend a camp, hold a point, chase a thief) are next.
- Screenshots on an upright phone sometimes show a black block over the top of the 3D view at the weaponsmith's stall in
  the headless browser only (nothing on the page is there); to watch on a real phone.

## Files touched
`tools/web_preview/`: `events.js` (new), `content/placing.js` (new), `content/r33.js` (new), `combat_data.json`,
`app.js`, `page.html`, `build.js`, `combat.js`, `wildlife.js`, `dungeon.js`, `tests/round33.js` (new),
`check_round33.py` (new), `check_layout.py` (new); `tools/android/app/apktool.yml`; `docs/STATUS.md`,
`docs/decisions.md`, `docs/board.md`, this note.
