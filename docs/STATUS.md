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
  everywhere, bandit holds, wildlife; foes come back after a while.
- **Gear:** a bag and a materials bag, armour sets (cloth, leather, iron, steel), rarities, named weapons, shops (armourer,
  weaponsmaster, toolseller), smith upgrades, potions.
- **Quests:** chains per town, bounties, a main story thread.
- **Gathering and building:** trees, rocks and ore veins; walls, doors, roofs, crates; tools in the starting bag.
- **Saves:** three save slots in the browser, one menu at the top left.

## How to work on the Lab now
- Edit the scripts in `tools/web_preview/` (`app.js` draws and runs the page; `combat.js`, `wildlife.js`, `inventory.js`,
  `frontier.js`... are the systems) or the data in `tools/web_preview/combat_data.json` (combat, items, quests, the world's
  places, foes and traders) and `tools/web_preview/data/*.json` (models, the land, creatures, detail).
- `python3 tools/web_preview/build.py --offline` puts the page together into `tools/web_preview/build/`.
- `python3 tools/web_preview/check_page.py` (and `--phone`, `--upright`) plays it in a real browser and reports errors and
  draw calls. Run both before publishing.
- The published page: https://claude.ai/artifact/Er1zvfbYDT4rABuajUEtNP

## Next up
0. Owner playtest of the 2026-11-30 round: the world map on an upright phone (close button, zoom), quest givers on the
   map, the trees, foes coming back, the art pass.
1. Rebuild the lost tests for the systems that change next (one at a time, as each system is touched).
2. When the owner asks: rebuild the Godot game from the Lab.
