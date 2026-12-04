# Session 2026-12-04 — Lab round 32: morale and persuasion, the endings by morale, fields of food, the HUD, loot and stats to 60

Owner (2026-12-01, 18:43): "put some fields of food stuff aroumd cities and towns. good for food gathering like trees or
stone. lets move your health bar to abouve the skills also your exp. gives more space at the top. around your portrait
qill be a circle that starts at 12 ocklok north at grey then can go to red to the left as minus 100 or blue, to the right
as blue max good doings. then lets add a bunch of social type quests where you try to convince spmeone to do something and
depending on your answers gain or lose morale ... quests have a negatively directed text mostly but not 100% something
like 75 % where the initial questgivers motives are bad. The good option needs work ... The npc that you try to convince
has kind of 3 question lines with 3 answers each. most paths lead to bad 2 to neutral and 1 to the good outcome ... Some
quests start positive but the bad guy tries to convince you for a better reward by quite a bit and otherwise get a small
reward. the quests are all quick to do and easy for the player ... Check for overall xp distribution, dont grow too fast.
if your morale stays beneath -30 the ending quest chains bring the world into destruction ... between -30 and +50 the
ancients bring back their city you manage to defeat the formless but they are only bannished and +51 to +100 the ancients
and current world coexist and merge slowly ... Epic items show up a bit fast. Lets start handing blue reward level 6 plus
and give epics from 20"

Owner (2026-12-04): "continue with all the missed updates and balance the stats to the max lvl, add more stats to weapons
on a high curve"; "add to the updates ongoin there is a black dome on one of the capitals"; "add to updates messaging
smaller tight"; "after evrrything save on git"; "add item drop rqyte from mobs make it 80% less overall drops".

Round 31 (finished on 2026-12-01 but not shipped) went out first: Lab version 51, app 35. Round 32 is Lab 52, app 36.

## What changed
### The black dome (`content/r32.js`, `content/capitals26.js`, `app.js`)
- Found by rendering the sky alone at Tidemark (fine), then hiding the scene's meshes in halves until the sky showed: a
  set of copies in the capital's part. `capitals26.js`'s `add()` keyed a set by its first row's kind, so Tidemark's
  stone houses (one turned freely, six plain) and Brightwater's rune stones (ten free, three plain) mixed rows of 12 and 5
  numbers; the page read the plain rows as free ones (garbage turns and sizes), and the set's count came out fractional.
- `r32.js` cuts each broken set into its real rows (fitting rows of 5 or 12 that look right) and writes them all as free
  rows; `capitals26.js` now converts a row to its set's kind; `app.js` takes only whole rows (`Math.floor`).
- New test hooks for finding such things: `pick(u, v)`, `tops()`, `showTop(i, v)`, `oddGeometry()`, `camInfo()`.

### Loot (`inventory.js`)
- `gateRarity(x, level)`, `allowedAt(r, level)` (`rarity_gate`: blue 6, purple 20): in `rollLoot` (by item level), in
  `namedFor`, in `rollShopBlue`, and in `Inventory.add` (any piece above its item level comes down a step). Quest rewards
  in the data brought down (4); two named weapons under level 6 green.
- `drop_rate` (x0.2): `rollLoot` thins a table's entries when `opts.mob` (set by `lootFor`, a fallen foe) for the
  world, dungeon, elite and chief tiers; meat and materials are kept as they were; chests (which roll tables too) are not
  thinned.

### Stats to 60 (`inventory.js`, `progression.js`, `app.js`)
- `statMult(id, il)` (progression.stat_curve) in `upStats(m, id, il)`: `statsOf` and `gearStats` pass the item level.
  The stored rolls stay as dropped; a +1, +2 still adds its own point.
- `Progress.statScale(level)` (progression.stat_scale) in `effects()`; `effects().scale` for the sheet, which now says
  what a point does at your level. Agility capped (speed_max 0.3, rate_max 0.8).
- The model: a melee hero with every point in Strength, gear of their level (green under 6, blue, Epic from 20, average
  rolls, +1 a smith's step every 12 levels) against a Rot Bear of their level. Before: 7.6 s to fell it at 20, 2.6 s at
  60. Now: 5.1 at 20, 6.4 at 60, 5 to 6.6 all the way from 15. Lab → "Balance to level 60" shows the table live.

### Fields of food (`content/r32.js`, `build.js`, `app.js`)
- Node kinds wheat, cabbage, berry (`kind: 'crop'`, no tool, 2 hits, regrow 8-10 min); `cropShape` (a bed of earth with
  furrows; stubble when taken); no solid box; picked with no swing (a rustle). Three fields a town (6x4 wheat, 4x4
  cabbages, a row of five bushes) 9 to 90 m out from its ground, on dry fairly flat land, off roads and parts, away from
  people, camps, creature bands, quest spots and waystones. Greyfold has room for one.
- Items: grain, cabbage (cook at a fire), berries (`snack`), flatbread (`well`: health x1.1), cabbage_stew (`warm`: 1%
  health a second). `inventory.foodHealth`, `foodRegen`; `app.js updateFood` applies them (and when they wear off).

### Persuasion and morale (`content/social32.js`, `content/r32.js`, `quests.js`, `world.js`, `app.js`, `page.html`)
- 25 quests, 50 people (an asker taken from the town's folk, kept aside in `world.social32_folk` so the script can run
  again; the one to talk round on open ground 4 to 11 m away, in sight, 5 m from anyone else).
- `quests.js`: goal 'persuade' (`goal.target`); `persuading(who)`, `settle(id, outcome)`, `outcome(id)`; the target shows
  ? while you are on it; the tracker says "Talk to ..."; the save keeps the outcome. `world.js targetOf` points at the
  target.
- `app.js openPersuade`: the three rounds (answers shuffled by quest and round), "Leave it for now", then the outcome:
  `questLog.settle`, `story.choose` (morale), the reward there and then or "Go back to ..." for the asker's.
- The morale ring (`#morale-ring`, `updateMoraleRing`): an SVG arc from noon; ticks at -30 and +51; the portrait's title
  says the value and where it leads. `story.meter`: refuse -30, mend 51; the ending cards' words; story_30's refusal.

### The HUD and messages (`page.html`)
- `#vitals` (health, path bar, experience) is the first row of the ability bar; on a touch screen the ability bar shows
  only it, over the four round buttons (hidden while building). Your frame: name and flag, potions and coins, the ring.
- The message ribbon 13 px (11.5 on a phone), tight padding, sized to its text; loot lines, the region plate and the big
  banners smaller.

### Experience by band (`content/r32.js`)
- One-off quests with a level, per band of 4-6 levels: their experience scaled (x0.5 to x1.5) to about half of what the
  band needs (60% for 1-5). Before: 1-5 64%, 6-10 20%, 11-14 111%, 15-19 119%, 55-60 31%; after: 60, 29, 55, 60, ..., 47.
  The original numbers kept as `reward.xp32` (the script starts from them each time).

### Lab
- Lab → Travel → Morale, persuasion, fields, loot and stats: A persuasion quest (Millford), Morale -20 / +20, A field,
  Food from the fields, Loot by level (a table), Balance to level 60 (a table). Settings → Tune → Morale (was the hidden
  meter).

## Tests
- `tests/round32.js` (node): the capitals' sets whole; loot colours by level, the gate, a fifth of the drops, meat as
  before; the stat curves and a point's worth, the balance from 15 to 60, Agility's caps; fields round every town, on dry
  land, gathered by hand, cooking and eating; 25 quests, the 27 paths (1 good, 2 neutral, 24 bad), people in place, the
  log (settle, hand in, save); morale's thresholds and the endings' words; experience by band.
- `check_round32.py` (browser): the bars over the abilities (desk, phone sideways, upright), the ring at 0 / +40 / -60,
  a message's size; a persuasion the kind way and the pushing way with the hand-in; a crop gathered; Tidemark's sky;
  the Lab's tables. Updated: `tests/story26.js` (thresholds), `tests/potions.js` (the drop rate).

## For the owner to test
Lab → Travel → Morale, persuasion, fields, loot and stats. Take Brisa's quest in Millford and talk Lenne round: try the
kind way, then another quest the pushing way, and watch the ring. Gather a field and cook at a fire. On the phone: the
bars over the ability buttons. Tidemark: the black shapes are gone.
