# Session 2026-11-30 — Round 23: level chips, the bag's details column, building, class quests, unique characters, new foes, the watchtower

## What changed
**Round 23a** (owner, 02:54: "add level distinguishers on enemies. on enemies 10 levels higher use a skull instead. make the
item description in the inventory appear on the side ... make player pprtrait a bit bigger ... make build menu easier to
use. at the moment breaking a built thing is hrd especially for roofs")
- **Level chips** on every foe's nameplate, the target frame and boss bars, coloured by how hard the foe is for you (grey,
  green, yellow, orange, red); a **skull** instead of the number when the foe is 10 or more levels above you.
- **The bag:** the item's details are a column of their own beside the slots, always there (they used to cover the bag).
- **Portrait** 86 px (was smaller), placed to sit with the health bar; 48 px on phones.
- **Taking down what you built:** you aim at the piece in front of you within 7 m (no longer only the one under the
  crosshair); Tab or the "Next" button steps through the pieces in reach (roofs too); the Place button reads "Take down";
  the toggle reads "Back to building".
- **Building costs halved** (rounded up): walls 2 wood or 3 stone, windows 2/3, door 3, roofs 2/2, crate 3.

**Round 23b** (owner, 02:59: "make the tower in the city be accesible through the door too. maybe make it bigger. add an
npc that gives a special quest for each class ... the quest reward is an epic weapon. quest needs to be long followup. make
it somewhat hard. create unique characters throughout the map that have special quests or need to be defeated like a boss
after a quest. Add more enemy varriety. make building materials cost half the price.")
- **A quest line for each path**, seven steps from level 12 to a boss at 30, from a master of that path in a town; the
  sixth step sends you to a second person in another town; the reward is an epic (purple) named weapon. Open from level 10,
  only to that path (`quests.js` `path`, `min_level`).
  - Warrior: *The Unbroken Line*, Varro Hale (old sergeant, Stillwater), Torrun Cindermaw (Cinderhold), boss Garrow the
    Oathbreaker in the Greyspine ruins; **Oathkeeper** (sword: every third swing cleaves).
  - Ranger: *The Long Watch*, Ysa Thornfeather (ranger, Reedhaven), Brin Ashfoot (Ashbrook), boss Hask Ravel in the
    Bellkite Crag ruins; **Longwatch** (bow: every third arrow splits into three).
  - Mage: *The Lamp Unshuttered*, Brother Aldric Venn (priest, Silt Landing), Mother Ise (Amber Rest), boss Morrow Vane on
    the Drowned Coast; **Dawnspire** (staff: every fourth bolt bursts into fire round the target).
  - Steps: a hunt, a find, a bring, a second hunt, a dungeon to clear, the talk, the boss (the ranger's and the mage's
    dungeon come earlier, so the levels only go up).
- **Six unique characters** out in the land, each with a short line ending in a boss of their own, epic armour as the
  reward: Wenna Crook (goatherd, the old hill; Grizzlemane, level 7), Old Pell (ferryman, the drowned shrine; Corran Vell,
  15), Ishka Duneborn (water-diviner, the sunken colonnade; Merek Saltjaw, 23), Hulda Stonegrip (mountaineer, Greyspine;
  Old Ironhorn, 30), Maris Tidewife (net-mender, the Drowned Coast; Kell Brine, 33), Edda Ashcloak (blight-watcher, the
  Ashen Marches; the Ash-Mother, 52).
- **Quest bosses** are world-boss spots that are only out while their quest is under way (`world.js` `WorldBosses.allow`;
  `quests.js` `onSlay`, goal kind `slay`).
- **More foes:** three new bands (Wreckers in the Drowned Coast and Reedmere; Poachers in Greyspine, the Crags and the
  Thornwood; Deserters in the Ochre Wastes, the Sunken Sands and the Ashen Marches: cutthroat, archer, brute, chief) in
  about half the camps of their regions (62 camps), and three new beasts (Ashhound, Bogback, Duskhorn) in 64 packs.
- **The watchtower** at the dig camp is half as big again (12 m to the lookout floor, 19 m to the flag) and hollow: the
  painted door is a real doorway (an open door, a wooden frame), a round room with a brazier, a plank stair up round the
  inside wall (one and a half turns, a hand rail on its open side) that comes up through a hatch in the lookout floor, with
  a rail round the hatch. The ramp round the outside is still there, made bigger with it.
- **Walking on floors made of several boxes** (`sim.js`): box edges under your feet could push you sideways like a wall
  (the floor snap lowers you 10 cm, and a neighbouring box's edge met first pushed you off). Floors are now resolved before
  walls. Walks elsewhere (the hub's ramps, the old tower paths) end in exactly the same places as before.

## How it is made
- `tools/web_preview/content/round23.js` writes the quests, people, bosses, bands and beasts into `combat_data.json`;
  `tools/web_preview/content/tower23.js` builds the tower into `data/env.json`. Both can be run again at any time: each
  takes out what it added before (and keeps a record of what it changed), then adds it again.
- `tools/web_preview/tests/tower_walk.js`: the first rebuilt Lab test. It walks the thinnest and broadest bodies in by
  the door and up the stair, up the ramp outside, back down and out, all round the lookout floor, and into the hatch rail;
  and checks the back wall has no way in. 11 checks, all pass.

## What to test
1. Fight anything: a coloured level chip by its name; find something 10+ levels above you (the Ashen Marches at a low level): a skull.
2. Open the bag, click an item: its details show in the column on the right; the bag is not covered.
3. Build a wall and a roof, switch to taking down: look at the roof (or press Tab / "Next" until it is picked) and press
   "Take down". Costs: a wall is 2 wood now.
4. At the dig camp: walk in by the watchtower's door (it faces the camp), up the stair inside, out through the hatch onto
   the lookout. Then down the ramp outside.
5. A level 10+ Warrior: Varro Hale in Stillwater has a gold ! (a Ranger: Ysa in Reedhaven; a Mage: Brother Aldric in Silt
   Landing). Another path does not see it.
6. Wenna Crook by the old hill near the dig camp (level 6): two steps, then Grizzlemane comes out near the hill.

## Known issues / not done yet
- Inside the tower the camera comes close behind you when your back is to the wall (the room is 6.5 m across).
- The new bands use the Mirewater, Slagborn and Sandscar looks with new names and colours; the new beasts are recoloured,
  resized Thornhounds, Mossbacks and Craghorns.
- The names, people and stories of round 23 are **proposed lore**, not canon; none of them knows of the Formless.

## Files touched
- 23a: `tools/web_preview/app.js`, `page.html`, `combat_data.json`
- 23b: `tools/web_preview/app.js`, `quests.js`, `world.js`, `sim.js`, `combat_data.json`, `data/env.json`,
  `content/round23.js`, `content/tower23.js`, `tests/tower_walk.js`; `docs/STATUS.md`, `docs/decisions.md`,
  `docs/board.md`, this note
