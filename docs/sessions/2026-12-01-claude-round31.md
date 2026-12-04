# Session 2026-12-01 — Lab round 31: traders' badges, calm and fierce beasts, the build bar in tabs, cooking, beds and homes

Owner (2026-12-01, 16:54): "pets put icons on the merchants describing their role, above their heads under quest marjer
if applies. make aggressive enemies, that attack you and passive they only attack if provoked. add some new building
things. categorise them on the side like wood stone misc. and each section can be selected and build said thing. allow
castle type stuff stairs wooden palisade, second floor, ground tile, crenelations, windows, doors, decorative and
utilitary like fire to cook (cooking gives buffs. coocking meat drops from mobs animals dragons chittin. meat is cooked on
the campfire instantly when used next to a fire. a bed for a save spot where you can select to respawn after death
[current place/home1/home2/home 3(max) ]"

Read: "pets" as "let's"; "current place" as where you get up now (the nearest waystone you touched in the region).
Shipped on 2026-12-04 with the owner's "continue with all the missed updates".

## What changed
### Data (`content/r31.js`, run once on `combat_data.json`; safe to run again)
- `wildlife[x].temper = 'passive'` for 9 kinds; `wildlife[x].meat` / `bosses[x].meat` (beast, drake, chitin), and the meat
  added to their loot tables (kin share a table through `loot`).
- Items: raw_meat, drake_meat, chitin_meat (`cooks:`), roast_meat, drake_steak, chitin_roast (`heal`, `food:` effect,
  value, seconds, name).
- `building.pieces`: 17 new pieces, each with a `tab`; `building.tabs`, `building.order`, `building.cook.reach` (3.5 m),
  `building.homes.max` (3), `building.tile_steep` (0.6).

### Calm and fierce (`combat.js`, `wildlife.js`, `app.js`)
- Combatant `passive()`, `provoked()`, `calm()`; `provokedAt` is set when the player hits it (also when the hit is
  absorbed) and on its pack when one is hit. `becomeHostile` skips a calm creature when the target is the player; the
  wildlife notice checks (spitter, territorial, pack lead, ambusher) skip calm ones. 45 s after the last hit it calms.
- Nameplates and the target frame say calm (yellow) or aggressive (red).

### Meat, cooking, food (`inventory.js`, `app.js`)
- `use(id, who, {fire})`: meat needs a fire (event `need_fire`), else the whole stack cooks (`cooked`). Food heals and sets
  `buffs.fed` (one at a time). `fedBy`, `foodDamage`; speed and damage taken read it. Saved with the game (`fed`).
- Fires: your campfires, town and camp fires (`worldFires`, `nearFire`). G at a fire cooks all your meat; the bag's click
  does the same next to a fire.

### Building (`build.js`, `app.js`, `page.html`)
- Floors: a cell piece whose top is the walls' top; edges on a floor take walls (a second storey); stairs cover two cells
  and climb 2.6 m (a ramp collider about 33 degrees); tiles follow the ground's corner heights and have no collider;
  crenellations need a wall under them; free pieces stand on a floor if there is one.
- The build bar: tabs down its side (R cycles), 1-9 within a tab, icons for every piece; on a phone the touch ability
  slots hide while building so the bar fits.
- Beds: `homes()` (up to 3), `restAt`; when you fall with a home, `#fallen` offers Here / Home 1-3 (the automatic revive
  waits, `cw.holdRevive`).

### Traders' badges (`app.js`)
- A sprite over each trader within 40 m by role; a fixed size on the screen just above the name (`badgeAt`); a trader's
  quest tag is lifted above it.

### Lab
- Lab → Travel → Traders, temper, building, cooking and homes: Traders' badges (Millford's market), A calm herd, Building
  kit (wood and stone), Meat and a fire, A bed and a home, Fall here.

## Tests
- `tests/round31.js` (node): temper, provoking and calming, meat in loot, cooking needs a fire, food buffs, tabs, floors on
  walls, stairs, tiles, crenellations, homes, save and load.
- `check_round31.py` (browser): the market's badges, the build bar's tabs and R, a 13-piece two-storey house, cooking at
  your campfire with G, eating the steak, falling with a home (the panel; Home 1 puts you by the bed), a calm herd then
  provoked, phones sideways and upright.

## For the owner to test
Lab → Travel → Traders, temper, building, cooking and homes. Walk the market and read the badges; hit a calm grazer and
watch its herd turn on you; build a house with an upper floor and stairs; cook meat at your campfire and eat it; build a
bed and fall in a fight.
