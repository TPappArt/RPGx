# Session 2026-12-05 — Lab round 34: gear colours by dice, materials from some foes, meat in the materials bag, meals add up

Owner (2026-12-05, 20:23): "meat is in the other bag. cooking stacks to 5 x. drop rate decreases as materials drop. mats
drop from less of the monsters that you kill not all of them. Mostly white level weapons, then a lot less for each level.
put a drop chance on every item and when you pick roll a dice for each type [legendary 1%, do a roll if not epic 10%, do a
roll blue 35% etc]"
Asked: the odds (the numbers given make blue about as common as white at 20+): the owner chose "Mostly white" (legendary
1%, epic 4%, blue 12%, green 25%). "Cooking stacks to 5x": the owner chose "Eating the same meal again adds to its
effect, up to 5 times".

Lab version 54, app 38.

## What changed
### The colour dice (`content/r34.js`, `inventory.js`)
- `rarity_roll`: order orange, purple, blue, green; chances 0.01, 0.04, 0.12, 0.25; floor for bosses blue.
  `rarity_gate.orange` 20.
- `rollRarity(random, level, floor)`: a die per colour from the top, skipping colours the level may not have; used by
  `rollLoot` for every piece with no fixed colour (foes and chests). The old green-by-zone and Epic-weapon chances are not
  used while `rarity_roll` is there.
- `legendaryOf(id)`: the base's own legend (Cinderwake, Thunderhead), else `rollMod(id, 'orange')` (three stats 4-7).
  `modOf` now keeps an orange piece with no legend (it read as grey before); `gateRarity` steps orange down too.

### Materials from some foes (`content/r34.js`, `inventory.js`)
- `drop_rate.mats_kill` 0.4: in `rollLoot` for a foe (`opts.mob`, the world, dungeon, elite and chief tiers), one roll
  decides whether the materials and meat entries are rolled at all. A hound pack: 37% of kills now drop some.

### The materials bag (`content/r34.js`, `inventory.js`, `app.js`)
- Items with `cooks` get `bag: 'mats'`; `isMat` reads it. A save with them in the bag moves them across on load (the
  round 21b path). The bag's help line names them.

### Meals add up (`content/r34.js`, `inventory.js`, `app.js`)
- `food_stack` 5; each food's `per` (its step) and `value` (one meal's); `mealValue(food, n)`; `buffs.fed.n`.
- `use()`: the same food while it works: n + 1 (to 5), its time again; another: n = 1. The message: "Roast Meat: Hearty x3
  for 10 minutes: you take 12% less damage. Another adds to it (up to 5)." The buff by your frame: "x3 10m". The save keeps
  n. The meals' words say it.

### Lab
- Lab → Travel → Loot dice, materials and meals: Colour dice by level (20,000 pieces at 3, 12, 30 and a boss at 30), 200
  kills at your level, A foe's drop chances (each thing, a kill at a time), Meat to cook (opens the materials bag), Eat a
  roast meat.

## Tests
- `tests/round34.js`: the bag (raw in mats, meals in the bag, an old save, cooking across); meals (4% a meal to 20%, the
  cap, the clock, another food, the run-out, Flatbread, Stew, Shell Roast, the words); the dice at 30, 12, 3 and a boss,
  mostly white and less each colour, Legendaries (the staff's own, a plain sword's), the gate, the save, a hound pack's
  gear; materials from 4 kills in 10 (37% with the table's own chances), a chest's not thinned.
- `check_round34.py`: the materials bag on a desk, a phone sideways and upright; three roast meats (x3, 12%); the Lab's
  tables; a plain Legendary's details in orange.
- Updated: `tests/round31.js` (one meal's strength), `tests/round32.js` (meat and materials now 40%, Flatbread, Stew).

## For the owner to test
Lab → Travel → Loot dice, materials and meals. Kill a few packs: mostly white gear, materials now and then. Eat three
roast meats: x3 by your frame. Meat, grain and cabbages are in the materials bag (the second tab).

## 34b (2026-12-06): the freeze at a rift
Owner (13:23, a screenshot at a rift: "Something went wrong (Cannot read properties of undefined (reading 'alert'))";
"froze"; then the Problems line: "frame: Cannot read properties of undefined (reading 'alert') at pack").
- Cause: `Wilds.summon` (the herd call, and since round 33 a runner's beasts and a rift's hounds) gave the creature no
  `packState`; a pack-behaving one (thornhounds, void hounds) read `lead.alert` of nothing in `pack()` every step, so the
  frame threw each time and the world stood still. Round 33's checks killed the event foes at once, so `pack()` never ran
  long enough there, and the page's caught errors are not page errors.
- Fix: `summon` gives the pocket a `packState`; `pack()` makes one if it is missing; the page's event pockets bring one.
  `WildController` catches a creature's own error: that creature stands (`w.broken`), the page lists it under Problems
  (a 'problem' combat event), the world goes on. Road-event beasts are `struck` (they hunt you, no leash).
- Tests: `tests/round34.js` (hounds called up on the spot hunt as a pack for 4 s with no error; it failed on the old
  code with the owner's message; a deliberately broken creature stops alone); `check_round33.py` lets each event's foes
  hunt for 3.5 s and checks the Problems list; `check_round33/34.py` fail on any logged problem (`problemsLog()` hook).
- App version 39, Lab version 55.
