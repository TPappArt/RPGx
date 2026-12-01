# Session 2026-12-01 — Lab round 30: the map, the fog of war, shores and deep water, ruins in the water

Owner (2026-12-01, 10:57): "do round 30. show on map cities, travel stones, dungeons and quests you already took, and where
to go. put fog of war on the map, just let it peak through the map a bit without any points. water bodies have a shore deep
whater inaccessible. Add ruins poking out here and there in the water bodies"

Round 30 was planned as "the regions in a loop, the story following it, a map that shows your level, region chapters, town
boards". It went out in two parts: first the map, the fog and the water (Lab version 49, app 33); then the regions' loop and
the story's new order (Lab version 50, app 34). Region chapters and town boards moved to round 31.

## What changed
### The map (`app.js` drawWorldMap, renderWorldList; `art/make_map30.py`)
- **A clean picture.** The old picture (from the lost `make_continent.py`) had every name, icon and level painted on it,
  so the map could not hide anything, and the levels would go wrong once the regions move. `art/make_map30.py` paints the
  land from `data/world.json` the way `art/make_vista.py` paints the loading screen (kinds of land, woods, heights, snow),
  plus the water by its depth (a light shore, the deep water dark, a dotted line where it gets too deep), rivers, roads and
  the regions' borders. It writes `art/map30.webp` and puts it in `world.json` as `frontier.map` (by text, so the rest of
  the file stays byte for byte).
- **What it shows.** On the Frontier: towns, castles (and the two capitals' crowns), waystones (touched bright, others
  faded) and dungeons, in land you have seen; towns named, dungeons named from zoom 1.5, waystones from 2.2. The quests you
  took: their goals as gold diamonds wherever they are (named when zoomed in or tracked), and ? over a giver waiting for
  you. Camps, ruins, landmarks, lairs, territories and quests on offer (!) only with **Show everything** (a switch in the
  map's header).
- **Region names and levels**, drawn at each region's most inland point (`frontierRegionSpots`: the corner furthest from
  its border), the levels coloured by how they fit you: green fits, gold a little above (3 levels or less), red too
  strong, grey below you. A key under Where to go; the region headings in the list say it too.
- **Where to go** (`whereToGo`): pins on the map and rows at the top of the list, each trackable:
  - the story: its next step (the giver if it is on offer, its goal if you are on it);
  - the region that fits your level (the newest one you are ready for): its capital, else its nearest town;
  - quests for your level: the nearest giver with a quest on offer within your level (not bounties).
  Tracking a person is new (`giver:<id>`; `trackTarget`, `world.js` Atlas.load).

### The fog of war (`world.js` Atlas; `app.js` fogPicture, drawFog)
- The Frontier in 32 m squares (100 x 70); a square is seen once you have been within 140 m of it (`Atlas.update` calls
  `reveal`). Saved with the atlas as one bit a square (`fog`, base64, about 1.2 KB).
- A new game sees round the places it knows (the dig camp); a save from before round 30 sees round every place it had found
  and every stone it had touched.
- On the map: one pixel a square, blurred up and given a cloudy grain, about 82% over the picture, so the land shows
  faintly through. No marks under it but your quests' goals and Where to go.

### Water (`content/water30.js`, `frontier.js`, `app.js`)
- `water30.js` gives every water corner a depth (`terrain.depth`, decimetres): 0.3 m at the edge, ~1.1 m 16 m out, then
  down to ~3.8 m over the next 14 m. Distance is measured from dry land **or anything you need**: a part's pad, a place,
  a dungeon's way in, a camp, a creature pocket, a person, a waystone, a chest, a tree or vein, a world boss, a quest spot,
  a village scene, or a road (7 m either side): those count as shore. Then it walks from the dig camp and leaves a ford
  across deep water to anything cut off (none needed now).
- `frontier.js`: `depthAt(x, z)` (blended between corners); `deepSea(x, z)` is now any water deeper than 1.25 m; the
  ground under water follows the depth (the shore lifts to it, the deep bottom drops to it). An older world without depths
  works as before.
- `app.js`: you can't walk into deep water (put back where you were: "The water is too deep to go any further."); water is
  coloured by depth (vertex colours: green-blue at the shore, dark blue deep); the minimap draws deep water darker.
- **Ruins:** 46 groups (25 in the sea, 21 in lakes; up to 4 a lake by size) in deep water 17-42 m from shore, away from
  anything you need: colonnades (3-5 columns, a gap, some broken, one leaning), a sunken arch, a tower's top, two walls and
  a column. Each piece stands on the bottom and comes 0.3-3.6 m out of the water. They are ready-built parts
  (`ruin30_*` in `world.json` frontier.parts), drawn near you like the towns.

### Part 2: the regions in a loop, the story following it (`content/loop30.js`, `art/make_route30.py`)
The owner said yes to the proposal's fifth point ("add proposal 1,2,3,4 and 5"). The land is unchanged; which levels live
where goes round the continent clockwise from the centre:

| Region | Where | Levels before | Levels now |
|---|---|---|---|
| The Dig Country | centre | 1-6 | 1-6 |
| Hollow Vale | south | 5-12 | 5-11 |
| Reedmere | south-west | 8-15 | 9-15 |
| The Drowned Coast (Tidemark) | west | 26-33 | 13-20 |
| The Thornwood | north-west | 12-20 | 18-25 |
| The Bellkite Crags | north-north-west | 30-37 | 23-30 |
| Greyspine | north | 22-30 | 28-35 |
| The Ochre Wastes | east | 16-24 | 33-40 |
| The Greening (Brightwater) | south-east | 40-48 | 38-45 |
| The Sunken Sands | far east | 34-42 | 43-50 |
| The Ashen Marches | north-east | 46-53 | 48-55 |
| The Shattered Reach | far north-east | 52-60 | 53-60 |

- **Every level in a region moved with it**, in proportion: the regions, 44 places, 196 camps, 804 creature pockets, 101
  territories, 26 world bosses, 120 traders, 14 dungeons and 147 foes in them, 16 region-bound named weapons, 4 story
  scenes and 126 quests (by where they send you: the goal's region, else the giver's). It is done once
  (`world.frontier.loop` records it, with the old ranges), so the script can be run again.
- **The story in the loop's order:** 1-9 as before (the dig, the vale, the marsh); 10 Back to the Dig (now given by Haska
  in Stillwater); 11 Down the Steps; 12 Word to the Crown; 13-14 the Sea Gate and the Broken Grotto; 15 Bells Without
  Wind (the Regent: "north of the Thornwood"); 16 the Long Grotto; 17 Word to Cinderhold (now from Odra); 18 the mine;
  19 The Caravan's Road (now from Durga); 20-21 the columns and the sleepers; 22 The Spire City (now from Ayel); 23-24
  the Twin Grotto and the Conclave; 25 The Sleepers Rise (now from Telva); 26 the brood guards; 27 The Ash That Speaks
  (now from Saveth); 28-30 as before. Levels from step 10: 12, 13, 14, 15, 17, 23, 25, 28, 30, 33, 34, 36, 38, 40, 42,
  43, 45, 48, 50, 53, 58. Only the six hand-on steps' giver and words changed (who sends you, which way, and the
  hand-in's first line where it named who sent you).
- The story's stages (what townsfolk talk about) now turn at steps 7, 9, 10, 23 and 28; Saveth is out of her bed after the
  Conclave; the runners and the Sandscar deserter come between the steps they belong to.
- **The paths' own lines** (round 23) stay levels 12-30: the Warrior's Stonetossers are in the Crags (22), his
  undercroft is now the Long Grotto (25); the Mage's deserters are now poachers in the Thornwood (22); Garrow, Hask Ravel
  and Morrow Vane wait at level 30.
- **The loading screen** draws the story's road again in the new order (dig camp, the vale, Stillwater, Tidemark, the
  Crags, Cinderhold, the Caravan, Brightwater, the Sands, the Black Stone, the Rift), each pin popping up as the line
  reaches it, and its region labels say the new levels.

### Lab and tests
- Lab → Travel → **The map, fog and water (round 30):** Clear the fog, Fog back, Ruins in the water (to the shore by the
  nearest ruins), Open the map.
- `tests/round30.js`: shores before deep water (sea and lakes), deep water deep, nothing needed in deep water, everything
  reachable from the dig camp, ruins in sea and lakes and out of the water, the fog (a new game, walking, saving, an old
  save, the Lab's buttons).
- `check_round30.py`: a new game's map (fog, Where to go, no Tidemark in the fog, no camps), the fog clearing where you
  walk, Show everything, tracking a Where to go row, wading out by the ruins until it is too deep, the map's header on a
  phone sideways and upright; part 2: the Drowned Coast's plate says 13 to 20, at level 15 Where to go names it, the
  story picker in the new order.
- Part 2 in `tests/round30.js`: the levels go up round the loop, a short walk between regions, everything at its region's
  levels, the story round the loop and given where the step before left you, runners and stages in order, the paths'
  lines, the loading screen's labels. `tests/story26.js` and `check_round26.py` follow the new order.

## Why
The owner asked for each of these. Where the request left a choice:
- Your quests' goals and Where to go show through the fog (a giver told you where to go; without them you could not follow
  a quest into new land). Region names and levels too (they frame the map, and Where to go names regions).
- Ruins only in deep water: they are to look at; in wading water they would need collisions and get in the way.

## What to test
1. Start or load a game, press M: the fog, the regions' levels in colour, Where to go at the top of the list and as pins.
2. Walk somewhere new and open the map again: the fog has cleared there and towns, waystones and dungeons appear.
3. Show everything: camps, ruins, lairs, territories and quests on offer appear (in land you have seen).
4. Lab → Travel → The map, fog and water → Ruins in the water. Walk out toward them: you wade, then the water is too deep.
5. On the phone, both ways round: the map, its header and list.

## Known issues / not done yet
- Saves in the middle of the story keep what they had done: a step already done stays done, and the story goes on from
  the first step in the new order that is not.
- The Mage's shard crystals (path step 4) still come only from the Shattered Reach's Shardlings (as before round 30).
- Region chapters and town boards: round 31.
- Swimming: not planned (the owner asked for deep water to be out of reach).
- Creatures are not stopped at deep water (their homes are never in it, and foes follow you, who can't go in).

## Files touched
`tools/web_preview/`: `app.js`, `world.js`, `frontier.js`, `page.html`, `data/world.json` (depths, ruins, the map picture),
`content/water30.js` (new), `art/make_map30.py` and `art/map30.webp` (new), `tests/round30.js` (new), `check_round30.py`
(new). Part 2: `combat_data.json`, `content/loop30.js` (new), `art/make_route30.py` (new), `page.html` (the loading
screen), `tests/story26.js`, `check_round26.py`. `tools/android/app/apktool.yml`. Docs: STATUS, decisions, board, this
note.
