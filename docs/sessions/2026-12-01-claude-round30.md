# Session 2026-12-01 — Lab round 30: the map, the fog of war, shores and deep water, ruins in the water

Owner (2026-12-01, 10:57): "do round 30. show on map cities, travel stones, dungeons and quests you already took, and where
to go. put fog of war on the map, just let it peak through the map a bit without any points. water bodies have a shore deep
whater inaccessible. Add ruins poking out here and there in the water bodies"

Round 30 was planned as "the regions in a loop, the story following it, a map that shows your level, region chapters, town
boards". This first part is the map, the fog and the water; the regions' loop and the story's new order follow as a second
part. Region chapters and town boards moved to round 31.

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

### Lab and tests
- Lab → Travel → **The map, fog and water (round 30):** Clear the fog, Fog back, Ruins in the water (to the shore by the
  nearest ruins), Open the map.
- `tests/round30.js`: shores before deep water (sea and lakes), deep water deep, nothing needed in deep water, everything
  reachable from the dig camp, ruins in sea and lakes and out of the water, the fog (a new game, walking, saving, an old
  save, the Lab's buttons).
- `check_round30.py`: a new game's map (fog, Where to go, no Tidemark in the fog, no camps), the fog clearing where you
  walk, Show everything, tracking a Where to go row, wading out by the ruins until it is too deep, the map's header on a
  phone sideways and upright.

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
- The regions' loop and the story's new order: the second part of this round.
- Region chapters and town boards: round 31.
- Swimming: not planned (the owner asked for deep water to be out of reach).
- Creatures are not stopped at deep water (their homes are never in it, and foes follow you, who can't go in).

## Files touched
`tools/web_preview/`: `app.js`, `world.js`, `frontier.js`, `page.html`, `data/world.json` (depths, ruins, the map picture),
`content/water30.js` (new), `art/make_map30.py` and `art/map30.webp` (new), `tests/round30.js` (new), `check_round30.py`
(new). `tools/android/app/apktool.yml`. Docs: STATUS, decisions, board, this note.
