# STATUS — RPGx at a glance

**Last updated:** 2026-11-30 by claude
**Current phase:** the browser Lab (playable prototype); the Godot game is to be rebuilt from it later

## Read this first: what happened on 2026-11-29
All work from 2026-10-15 to 2026-11-08 (Lab rounds 2 to 21b, and the Godot game up to its round 10) lived only in one AI
workspace and was never pushed. That workspace was replaced, and the source went with it. What was saved:
- **The browser Lab, complete**, recovered from its published page (claude.ai artifact, version 35 of 2026-11-08): every
  script, the page, the world, the creatures, the models and the combat numbers. It now lives in `tools/web_preview/`.
- **The design docs** on the claude.ai project (talents, territories, inventory, gathering, combat, dungeons, quests, world,
  bosses, wildlife...), which describe how each system works.
- **Lost:** the Python recipe files that generated the world, the combat numbers and the models (`tools/asset_gen/`), the
  Lab's tests, the balance bot, the Godot project (`core/`, `systems/`, `scenes/`, `data/`), and the old STATUS, board,
  decisions and session notes.

Since then (owner's decision, 2026-11-30): **the work is pushed to GitHub at the end of every round**, on branch
`ai/claude/combat-polish`. AGENTS.md describes the Godot layout (`core/`, `systems/`...), which does not exist in the repo
now; until the Godot game is rebuilt, the Lab is the game.

## What exists (all in the browser Lab, `tools/web_preview/`)
The Lab is one page you play in a browser (computer or phone). As of round 21b (see the claude.ai project docs for detail):
- **The Frontier:** one continent of 11 regions (3.2 x 2.2 km), towns and camps, roads, rivers, natural barriers, waystones,
  a world map and a minimap; day sky, music, story events.
- **Characters:** the owner's ten base bodies (five races), a character creator, three paths (Warrior, Ranger, Mage).
- **Combat:** 11 weapons, auto-attack with select-to-attack, abilities on four square buttons, dodging, bosses with
  telegraphed moves, dungeons with chiefs and beasts, world bosses, a raid (the Sealed Rift).
- **Talents to level 60:** two trees a path (damage and survival), ultimates; levels and three stats.
- **Foes:** 101 territories run from headquarters (a chief, a ring of ranged foes, a ring of melee foes, cover), packs nearly
  everywhere, bandit holds, wildlife; foes come back after a while. Round 23: three more bands (Wreckers, Poachers,
  Deserters) and three more beasts (Ashhound, Bogback, Duskhorn); a level chip on every foe, a skull 10+ levels up.
- **Gear:** a bag and a materials bag, armour sets (cloth, leather, iron, steel), rarities, named weapons, shops (armourer,
  weaponsmaster, toolseller), smith upgrades, potions.
- **Quests:** chains per town, bounties, a main story thread; a seven-step line for each path ending in an epic weapon
  (round 23); six unique characters with lines ending in bosses of their own; seven castles to take back and the arena
  as a repeatable quest (round 24).
- **Gathering and building:** trees, rocks and ore veins; walls, doors, roofs, crates; tools in the starting bag.
- **Saves:** three save slots in the browser, one menu at the top left.

## Round 22 (2026-11-30): the map, the trees, respawns, an art and speed pass
Owner (2026-11-29): "map on mobile upright cant see the close button. shpuld be able to zoom in on the map, blue quest
givers should be blue on the map some tree texture normals are inverted respawn mobs that died after a while. if already
implemented respawn faster a bit. do a general art direction pass se whsts missing optimise update details".
- **World map:** on an upright phone it is a sheet over the whole screen with its close button always at the top (the
  card used to run off the right edge). It opens filling the screen round you. **Zoom** with the wheel, a pinch, + and -
  (buttons and keys), drag to look round, and a button for where you are; zoomed in, the rivers and roads are drawn
  sharp; the scale bar fits the zoom.
- **Bounty givers' blue !** on the world map and the minimap, as over their heads (gold ! for quests).
- **Inside-out shapes fixed:** the crowns of the trees you can fell, the gathering rocks and ore were built with their
  faces the wrong way round (`build.js` `blob`), and so were the roofs you build.
- **Respawns a third quicker:** creatures 200-240 s (were 300-360), Shardlings 400, the Shardmantis 600; bandits 280 s
  (was 420); bosses as they were. Still only once you are away.
- **Art pass:** nobody walks in their underwear: empty chest, legs and boots slots show plain clothes (a linen tunic, in a
  townsperson's own colour, wool trousers, leather boots). Rocky ground follows the land's slope, not single triangles;
  the ground's texture is chosen per 4 m square. On an upright phone the minimap is smaller and beside your frame.
- **Speed:** the land's trees and rocks no longer all draw into the shadow (only those within 36 m, 30 on a phone, do);
  past 195 m (150) two trees in five. With shadows counted, 40-55% fewer triangles a frame (e.g. a forest camp 1.41 M to
  0.82 M, Greyspine 1.02 M to 0.60 M); draw calls about the same (290-490 with shadows).
- Not done, for later (see the session note): cooler distance colour, the map picture's baked-in names, shorelines and
  road edges, the ranged beasts' own models, fewer small separate meshes (draw calls).

## Round 23 (2026-11-30): level chips, the bag, building, path quests, unique characters, new foes, the watchtower
Owner (2026-11-30, two messages): level marks on foes with a skull 10 levels up; item details beside the bag, not over it;
a bigger portrait; easier taking down of built things (roofs); building at half cost; the tower enterable by its door and
bigger; a long, hard quest line for each path from its own person (a ranger for rangers, the priest for mages) with an
epic weapon; unique characters with special quests or bosses; more kinds of foe.
- **Level chips** by every foe's name, the target and boss bars (grey, green, yellow, orange, red by how hard); a skull
  when a foe is 10+ levels above you.
- **The bag** has its details column always beside the slots. **Portrait** 86 px (48 on phones).
- **Building:** taking down aims at the piece in front of you within 7 m; Tab / "Next" steps through the pieces in reach;
  costs halved (a wall 2 wood or 3 stone).
- **Path quest lines** (from level 10, for that path only), seven steps up to a boss at level 30, an epic weapon at the end:
  Warrior *The Unbroken Line* (Varro Hale, Stillwater; Oathkeeper), Ranger *The Long Watch* (Ysa Thornfeather, Reedhaven;
  Longwatch), Mage *The Lamp Unshuttered* (Brother Aldric Venn, Silt Landing; Dawnspire).
- **Six unique characters** across the land (levels 6 to 52), each with a short line ending in a boss that only comes out
  while the quest is under way; epic armour rewards.
- **New foes:** Wreckers, Poachers, Deserters in 62 camps; Ashhounds, Bogbacks, Duskhorns in 64 packs.
- **The watchtower** at the dig camp: 1.5x bigger and hollow; in by the door, up a stair round the inside wall, out through
  a hatch onto the lookout; the ramp outside is still there.
- **Physics:** floors are resolved before walls, so floors made of several boxes no longer push you sideways.
- Content scripts: `tools/web_preview/content/round23.js` (quests, people, foes) and `content/tower23.js` (the tower);
  both safe to run again. First rebuilt Lab test: `tools/web_preview/tests/tower_walk.js` (11 checks, pass).
- Names and stories of round 23 are proposed lore (session note).

## Round 24 (2026-11-30): potions, talents, waystones, the arena, villages, castles, dungeons
Owner (2026-11-30): "too many potions. sellers sell 2 with a recharge timer. drop lesd health pot by 30%." and "talents
can only be retrained in a town. too many waystones evertywhere. make vilages a bit better, more detail. make the arena a
quest with a cooldown. add castles here and there. accessible with enenies snd or quests. revamp the way dungeons look
and feel. too monotonous".
- **Potions:** each trader keeps 2 of each; each one bought is back 5 minutes later (the shop counts down). Healing
  Draughts drop 30% less often. (Fixed: the round 23 bands and person bosses dropped nothing.)
- **Talents** are retrained only in a town (or the dig camp).
- **Waystones:** 12, one a region (were 46).
- **The arena** is a quest from Brask Ironvoice by its gate: the gate opens while you are on it, fighters at your level,
  the purse grows with your level; it rests 20 minutes of play after you hand it in.
- **Villages:** all 23 towns and settled camps much more lived-in (paved squares, paths, gardens, woodpiles, lanterns,
  benches, notice boards, carts, paddocks, trees, banners; decks and racks in reed towns; carpets and drums in the desert).
- **Seven castles**, one each in the Hollow Vale, Thornwood, Ochre Wastes, Greyspine, Drowned Coast, the Greening and the
  Ashen Marches, held by the region's band, with a two-step quest from the castellan outside (the garrison, then its
  lord) for a blue weapon.
- **Dungeons:** each of the thirteen has its own colours, light, fog and chamber features (crystals, fungus, pools,
  runes, forges, ore, bones, rock falls), with soft coloured lights.
- Content scripts `content/round24.js`, `villages24.js`, `castles24.js`, `dungeons24.js` (safe to run again; order in the
  session note). Tests: `tests/potions.js` (13), `tests/tower_walk.js` (11).

## How to work on the Lab now
- Edit the scripts in `tools/web_preview/` (`app.js` draws and runs the page; `combat.js`, `wildlife.js`, `inventory.js`,
  `frontier.js`... are the systems) or the data in `tools/web_preview/combat_data.json` (combat, items, quests, the world's
  places, foes and traders) and `tools/web_preview/data/*.json` (models, the land, creatures, detail).
- `python3 tools/web_preview/build.py --offline` puts the page together into `tools/web_preview/build/`.
- `python3 tools/web_preview/check_page.py` (and `--phone`, `--upright`) plays it in a real browser and reports errors and
  draw calls. Run both before publishing.
- Content scripts in `tools/web_preview/content/` write data into the JSON files (run with `node`); tests in
  `tools/web_preview/tests/` (`node tools/web_preview/tests/tower_walk.js`).
- The published page: https://claude.ai/artifact/Er1zvfbYDT4rABuajUEtNP

## Next up
0. Owner playtest of round 24 (2026-11-30): buy potions until sold out; talents in the wilds vs a town; the waystones on
   the map; Brask Ironvoice and the arena; Millford, Stillwater, Dry Wells; Thornwatch Keep (Hollow Vale); two dungeons.
1. Possible next for dungeons: new room plans (side rooms, loops, levels), not only new looks.
2. Rebuild the lost tests for the systems that change next (one at a time, as each system is touched).
3. When the owner asks: rebuild the Godot game from the Lab.
