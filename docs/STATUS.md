# STATUS — RPGx at a glance

**Last updated:** 2026-12-01 by claude (round 30)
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
  as a repeatable quest (round 24); an opening line of four teaching quests on the mountain (round 25).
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

## Round 25 (2026-11-30): castle keeps, the opening on the mountain, the phone's heat, a bug sweep
Owner (2026-11-30): "make castles accessible 2 3 storues chest inside defended by a boss add story elements that start the
story. your first quest is up a mountain after an accident. you slowly learn from quests the state of the world. the
first quests teach you basics. On the phone, the cancel target cant be closed by taping whilst walking so second finger
doesnt register. Make the close bigger for it too" and "the phone gets very hot do an optimisation check and test. Also
do a bug test and fix."
- **Castle keeps** (all seven): a 14 m stone keep you walk into: stores on the ground floor, the garrison's room on the
  first floor (4.2 m), and an open top behind battlements (8.4 m), up two stone stairs along the walls. The castle's
  lord now always waits on the top, beside a chest that stays locked while the lord stands (blue armour for your path,
  coins, a draught). The castellan's second step counts the lord's fall.
- **The opening:** a new game starts at the foot of the hill east of the dig camp, by a wagon that rolled off the high
  road when the ground shook. Oswin Tarry, the carter, gives four short quests: climb to the beacon and light it
  (moving, camera, the marker); drive off three thornhounds (fighting); fetch his strongbox's ledger and keep the coat
  (chests, the bag, wearing gear); find his niece (now Lissa) and take her down to the dig camp, to Teren Vosk (the map, the
  waystone), who then offers the main story. Each step says a little about the frontier (the dig, the Ancients' relics,
  the Sandscars, bolder hounds, the tremors). Proposed lore.
- **Phone:** the target's X is a 34 px button (with a wider touch area) and works with a second finger while the first
  holds the stick.
- **Heat and battery:** Menu → Options → Power. Phones start on Battery saver (30 frames a second, about half the pixels,
  no edge smoothing, a smaller shadow map); Smooth is 60 (a computer's default, no more even on a 120/144 Hz screen); Most
  is as many as the screen shows. Behind the menu and under the world map, 30. Also: quest markers no longer search every
  quest every frame, the page is no longer asked for its size every frame, and hidden people and creatures and the
  never-moving land are not re-placed every frame (about 970 objects a frame instead of about 2,270 at Millford).
- **Bug sweep:** a scripted play-through on a computer and a phone (the opening, panels, menu pages, power, shop, arena, a
  fight, a castle, a town, two dungeons, a save): no page errors, no logged problems. Fixed on the way: a castle lord's
  fall did not count for the castellan's quest once the lord was always out; escorts walked back to the giver, not to the
  person the quest is handed in to.
- Content scripts `content/castles24.js` (now with the keep from `content/keep25.js`) and `content/opening25.js`; tests
  `tests/keep_walk.js` (35), `tests/opening.js` (19); browser checks `check_round25.py` and `sweep_check.py`.

## Round 26 (2026-11-30): the main story to step 30, the hidden meter, two capitals, the Ancients, nine creature packs
Owner (2026-11-30): "quests need some urgency to them. the main story line. build more of ghe story into the main
questline. create a capital city from one of the lvl 20+ settlements. and ond from a lvl 40 +. Think stormwind and/or
dalaran 8n wow. class specific quests and story quest need better highloght like a sparkle or star behind the
questionmqrk ... the way you resolve some of the quests should 8nfluence the hidden meter"; with the Ancients' models
"scatter them out in small hidden groups or alone. some give quests, some dont do anything some attack"; with nine packs
of creature models "mix and match. replace some of the current repetitive ones ... use the best looking ones".
- **Quest marks:** a turning golden star behind the mark of anyone with a main story or path step (minimap and map too).
- **The main story is 30 steps** (16 to 30 new, levels 26 to 58): the Caretaker on the ruin hill, the Regent in Tidemark
  and the Sea Gate, the wreckers' key, the Bellkite Crags and a crystal's memory of three great ones and something without
  a shape, the sleepers rising in the Sunken Sands and a voice under the killing, the Conclave in Brightwater and its plan
  to burn the sleepers, the black stone of the Ashen Marches, the Red Delve's root-stone, the Caretaker's answer, the door
  under the Sealed Rift. Proposed lore.
- **Urgency:** a line of what is at stake under each step in the tracker; six runners with news; tremors from step 16 on,
  more often and harder as it goes; townsfolk talk of it.
- **The hidden meter:** 13 main steps (6, 9, 12, 14 and most new ones) and the Ancients' four quests end in a choice that
  moves it. It starts leaning to the fall; refusing the voice at the end needs +25, the good ending +60 (a proposal for the
  overview's open question). Three ending cards. Lab: Settings → Tune → The hidden meter.
- **Capitals:** Tidemark (the Drowned Coast) is the Crown's walled harbour city (the Regent's Hall with its throne, the
  Lantern Hall, a market, piers and ships, a lighthouse, the Sea Gate in the bay); Brightwater (the Greening) is the Spire
  City (a glowing spire with turning rings, the Conclave's tower, gardens).
- **The Ancients** (the owner's 12 models): 39 hidden spots; asleep early on, talking later, 35 that fight, four who give a
  quest. **Nine creature packs:** 41 new creatures; half of the beast territories past the Dig Country (31) and up to half
  of the other repetitive packs are now each region's own families (284 packs).
- Lab → Travel: Tidemark, Brightwater, Ancients who talk, start the main story at any step, the ground shakes, the endings.
- Content scripts `content/capitals26.js`, `ancients26.js`, `bestiary26.js`, `story26.js` (order in the session note);
  test `tests/story26.js` (37); browser check `check_round26.py`.

## Round 27 (2026-11-30): a name and a logo, a high-end look, the loading map, an Android app
Owner (2026-11-30): "ok ui pass. rejig stuff to look more high end. loading screen needs to be a nice map and
animqtion,we need a game name and a logo. ispired from new games wow combined with mu qnd gta?. also give me an apk for
this"
- **Name (proposed): WAKELANDS, The Returning Kingdom**, with a carved-gold logo (a ring of the Ancients' marks round a door
  ajar, a crown) and an app icon. The repo and code keep "RPGx" for now.
- **Loading screen:** the Frontier painted from its land, drifting; the twelve regions named; the story's road drawing
  itself from the dig camp to the Sealed Rift; crowns over the capitals, the Rift's light, clouds and embers.
- **The look:** gilt frames on every window, gold buttons, a double gold ring round your face, glossy bars, a gilt minimap
  ring, gold-rimmed ability sockets; big centred titles for regions, capitals and finished quests; a dark ribbon for
  messages. Fonts are inside the page.
- **Android app:** `tools/android/build_apk.py` makes Wakelands-Lab.apk (the offline page in a full-screen WebView; back
  is Esc; saves on the phone; builds install over each other).
- `art/` (logo, icon, map makers), `fonts/`; browser check `check_round27.py`.
- **27c (after the owner played it):** no hair through helmets or the head (the ten bodies' hair moved clear of the scalp
  by `content/looks27.js`); the belt round the waist, not round the arms; straight armour bands (the armour is cut along
  them); a second finger's tap on a button (a potion, your face, the menu) works while the other walks on the stick. The
  app is version 29. Lab: Menu → Travel → Character looks (any body in any armour set, a look only).

## Round 28a (2026-12-01): the region plate, the phone layout, the waystones' stone, the bag's text, the dungeon portal
Owner (2026-12-01): "move regionname ad text to appear smaller and on a framed thing ... on mobile sokeimes elements overlap
in menu, quest over buttons in landscape. the item we use for travel stones, let it be only for that purpose. remive
everywhere else." and "the text box on the side of the 8nventory is hard to read with long text ... move the exit dungeon
button onto the actual portal."
- A region's name comes up on a small framed plate at the top (was big letters in the middle).
- Phone sideways: the quest list stops above Target, Dash and Jump and scrolls; the menu and side windows sit between the
  minimap's ring and your frame; the bag has the whole height; windows are solid.
- The waystones' stone is only a waystone now: 209 decorative copies became ruined pillars, 10 by villages went
  (`content/stones28.js`).
- The bag's item details in parts, smaller; a dungeon is left at its portal (walking in takes you out).
- Tests `tests/round28a.js`, browser check `check_round28.py`. The app is version 30.

## Round 28 (2026-12-01): item levels, gold that matters, taxes, mounts, the forge to +9, Heroic dungeons
- **Item levels** on all gear (the level of what gave it), measured against yours; ▲ / ▼ against what you wear; gear score.
- **Gold:** coins and prices grow with level; shops sell green gear at their town's level.
- **Taxes:** gear wears (falling, fighting) and smiths mend it for gold; waystone fares; paid retraining.
- **The smith to +9** (it can fail from +6) and **Reroll** for bonuses.
- **Mounts** at every toolseller's stables (3 from level 20, 4 swift from level 40); you get on by yourself after two
  seconds of running out of a fight and off when a fight starts; Z by hand; Options → Ride by yourself.
- **Heroic dungeons** (Y at the way in) for a gear score of the dungeon's top level: 5 levels up, loot too.
- Lab → Travel → Gear, gold and mounts. Tests `tests/round28.js`; `check_round28.py`. The app is version 31.

## Round 29 (2026-12-01): Fury, Focus and Arcana; weight; finishers
Owner: "furry weight finishers sounds good what about rangers?"
- Each path has a bar under your life (Warrior **Fury**: fills as you hit and are hit; Ranger **Focus**: fills as you hit,
  more from 12 m or further, drops when hit; Mage **Arcana**: fills as you hit, most from crits). Ability buttons cost
  0 / 25 / 40 / 70 of it (the first fills it).
- **Weight:** a blink of hit-stop on your hits (longer on crits and abilities; ranged only on crits), a view kick, crits
  throw ordinary foes back.
- **Finishers:** a weakened foe hit hard staggers for 3 s (never a boss); F or the Finish button ends it (Warrior leap
  and slam, Ranger slow-motion Deadeye shot, Mage shatter): it heals you 12% and fills your bar by 35.
- Lab → Travel → Fury, Focus, Arcana and finishers. Tests `tests/round29.js`; `check_round29.py`. The app is version 32.

- **Decided for round 28 on** (owner: "add proposal 1,2,3,4 and 5. tax or no we need it"): item levels and gear score
  with Heroic dungeons; mounts (several kinds; you mount by yourself after running a few seconds out of combat); the smith
  to +9 with a chance to fail; repairs, waystone fares and paid retraining; shops at their town's level and gold that
  grows with level; the regions re-ordered into one loop with the story following it; a less cluttered map, region
  chapters, town boards; road events, Rift Trials, new kinds of quest. See `docs/decisions.md`.

## Round 30 (2026-12-01): the map, the fog of war, shores and deep water, ruins in the water
Owner: "do round 30. show on map cities, travel stones, dungeons and quests you already took, and where to go. put fog of
war on the map, just let it peak through the map a bit without any points. water bodies have a shore deep whater
inaccessible. Add ruins poking out here and there in the water bodies".
- **The map** is a new clean picture of the land (`art/make_map30.py`: land, woods, snow, water by depth, rivers, roads,
  region borders; no names). Over it the page draws towns, castles, waystones and dungeons in the land you have seen; the
  goals of the quests you took (gold diamonds, named when zoomed in); **Where to go** pins and a list (the story's next
  step, the region that fits your level, the nearest quests for your level); each region's name and levels, coloured by
  how they fit you. Camps, ruins, lairs, territories and quests on offer: only with **Show everything**.
- **Fog of war:** land you have not been within 140 m of lies under a cloudy fog the map shows faintly through, with no
  marks in it (your quests' goals and Where to go still show: you were told where). Saved per slot (32 m squares); an
  older save sees round the places it had found and the stones it had touched.
- **Water:** every lake and the sea has a wading shore about 16 m wide; past it the bottom drops to about 3.8 m and you
  can't go further ("The water is too deep to go any further"). Deep water is drawn darker (also on the minimap and the
  map, with a dotted line where it gets deep). Never deep near a town, camp, person, waystone, chest, quest spot or road;
  everything can still be walked to (checked). 46 groups of ruins (colonnades, a sunken arch, a tower's top, walls) stand
  out of the deep water, 25 in the sea and 21 in lakes (`content/water30.js`).
- Lab → Travel → The map, fog and water (clear the fog, fog back, ruins in the water, open the map). Tests
  `tests/round30.js`; `check_round30.py`.
- **Part 2: the regions in a loop** (owner's yes to the proposal's fifth point). The twelve regions' levels go round the
  continent: Dig Country 1-6 (centre), Hollow Vale 5-11 (south), Reedmere 9-15 (south-west), the Drowned Coast 13-20
  (west; Tidemark), the Thornwood 18-25, the Bellkite Crags 23-30, Greyspine 28-35, the Ochre Wastes 33-40, the Greening
  38-45 (Brightwater), the Sunken Sands 43-50, the Ashen Marches 48-55, the Shattered Reach 53-60. Everything in a region
  moved with it (places, camps, creatures, territories, world bosses, dungeons and their foes, traders, named weapons,
  quests). Region to region in level order is about 8 km instead of 12 (`content/loop30.js`).
- **The story follows the loop:** 1-9 as before; 10 Back to the Dig; 11-12 the Caretaker and Word to the Crown; 13-14
  Tidemark; 15-16 the Crags; 17-18 Cinderhold and the mine; 19-21 the caravan and the columns; 22-24 Brightwater and the
  Conclave; 25-26 the Sands; 27-30 as before. Six hand-on steps have a new giver and new words (who sends you, and which
  way). The paths' own lines stay levels 12-30 (three steps moved to land that fits). The loading screen's road, pins and
  levels follow (`art/make_route30.py`). The app is version 34.

## Round 31 (2026-12-01): traders' badges, calm and fierce beasts, the build bar in tabs, castles, cooking, beds and homes
Owner: "...put icons on the merchants describing their role, above their heads under quest marjer if applies. make
aggressive enemies, that attack you and passive they only attack if provoked. add some new building things. categorise
them on the side like wood stone misc ... castle type stuff stairs wooden palisade, second floor, ground tile,
crenelations, windows, doors, decorative and utilitary like fire to cook (cooking gives buffs. coocking meat drops from
mobs animals dragons chittin. meat is cooked on the campfire instantly when used next to a fire. a bed for a save spot
where you can select to respawn after death [current place/home1/home2/home 3(max) ]".
- **Traders' badges:** a round badge over every trader's head says what they sell: crossed swords (weapons), a shield
  (armour), an anvil (the smith), a hammer and pick (tools, the stables), a flame (supplies). It keeps one
  size on the screen, just over the name; a trader's quest mark (! or ?) sits above the badge. Shown within 40 m.
- **Calm and fierce:** grazers, horned beasts, boars, fungal brutes and crystal brutes (9 kinds, about a third of the
  creature pockets) are **calm**: a yellow name; they never start a fight with you. Hit one and it (and its herd) fights
  back for 45 s after your last hit, then calms down. Everything else is **fierce** (a red name) and attacks as before.
- **Meat and cooking:** beasts drop Raw Meat, winged or scaled beasts Drake Meat, shelled ones Chitin Meat (60% for 1-2;
  bosses always 3-5). Use meat within 3.5 m of a fire (your campfire, or one in a town or camp) and all of it cooks at
  once (G at a fire does it too). Food heals 30% and gives a 10-minute buff, one at a time: Roast Meat (Hearty, take 10%
  less damage), Drake Steak (Fire in the blood, hit 10% harder), Shell Roast (Light-footed, run 10% faster).
- **The build bar in tabs:** Wood / Stone / Misc down the side (R changes tab; 1-9 pick in a tab). New: a palisade,
  wood and stone floors (a second storey: a floor sits on the walls' top), plank tiles and flagstones (lie on the
  ground), wood and stone stairs (two squares, up one storey), crenellations (on a wall's top), an arrow slit, a stone
  door; a campfire, a bed, a torch, a banner, a table, a bench, a barrel.
- **Beds and homes:** up to three beds; each is a home (Home 1-3). G at a bed rests there. When you fall with a home, a
  panel asks where to get up: here (the nearest waystone you touched in this region, as before) or a home.
- Lab → Travel → Traders, temper, building, cooking and homes. Tests `tests/round31.js`; `check_round31.py`. The app is
  version 35.

## Round 32 (2026-12-04): morale and persuasion, the endings by morale, fields of food, the HUD, loot and stats to 60
Owner (2026-12-01): "put some fields of food stuff aroumd cities and towns ... lets move your health bar to abouve the skills
also your exp ... around your portrait qill be a circle that starts at 12 ocklok north at grey then can go to red to the
left as minus 100 or blue, to the right as blue max good doings. then lets add a bunch of social type quests ... if your
morale stays beneath -30 ... Epic items show up a bit fast. Lets start handing blue reward level 6 plus and give epics
from 20"; (2026-12-04) "continue with all the missed updates and balance the stats to the max lvl, add more stats to
weapons on a high curve", "there is a black dome on one of the capitals", "messaging smaller tight", "add item drop rqyte
from mobs make it 80% less overall drops".
- **Morale** (the old hidden meter, shown now): a ring round your portrait, grey dot at noon; blue clockwise as it rises,
  red the other way as it falls, a full turn at +100 or -100; two small marks where the endings change. The endings:
  below -30 the fall (refusing at the end is closed); -30 to +50 the old world returns and the Formless is only banished;
  +51 and up two worlds, one door (the cards' words say so).
- **25 persuasion quests** in 20 towns (`content/social32.js`, proposed writing): someone asks you to talk someone round;
  19 of the askers mean harm, 6 mean well (and the other side offers you four or five times their reward to drop it). Three
  rounds, three answers each (kind, hedging, pushing; shuffled): all kind is the good outcome, kind first and one hedge
  neutral, the other 24 ways bad. What the asker wanted sends you back to them for the coins; the rest ends there and then
  (doing right against a bad asker: a gift of cooked food, one time in five a piece of gear). Morale +6 / -6 (taking a
  bribe -8, a good asker's way +5). Each a few steps from the asker; experience about an eighth of a level.
- **Fields of food** round every town (58 fields, 879 crops): wheat, cabbages, berry bushes, gathered by hand with G
  (no tool; they grow back). Grain bakes into Flatbread at a fire (10 minutes: 10% more health), cabbages into Cabbage Stew
  (1% of your health back a second), berries are eaten as they are (15%).
- **The HUD:** health, your path's bar and experience over the ability bar (on a phone, over the four ability buttons);
  your frame at the top keeps your name, potions, coins and the ring. Messages are a smaller, tighter ribbon; the region
  plate, loot lines and big banners a size smaller.
- **Loot:** nothing blue below level 6, nothing Epic below 20, from foes, chests, shops or quests (a piece above its
  level comes down a step); common foes drop a fifth of the gear and potions they did (meat and creature materials as
  before; bosses and chests unchanged).
- **Stats to level 60:** a piece's stats grow with its item level, a weapon's steeply (x3.5 at 20, x7.5 at 40, x13 at 60:
  an Epic sword at 60 gives about +65 / +52 / +39), armour's gently (x4.5 at 60). A point above 5 is worth a little less
  each level past 10 (x0.8 at 20, x0.16 at 60), so a hero in gear of their level fells a foe of their level in 5-6.5 s
  from 15 to 60 (it was 8 s at 15 down to 2.6 s at 60). Agility: at most +30% move speed, +80% attack speed.
- **Experience:** one-off quests pay about half of what each band of levels needs (11-20 was over 100%).
- **The black dome:** two sets of a capital's copies mixed two kinds of rows (Tidemark's stone houses, Brightwater's rune
  stones), so a few copies were read from the wrong numbers and drew huge black shapes; mended in the data, the generator
  and the page.
- Lab → Travel → Morale, persuasion, fields, loot and stats. Tests `tests/round32.js`; `check_round32.py`. The app is
  version 36.

## Round 34 (2026-12-05): the colour dice, materials from some foes, meat in the materials bag, meals that add up
Owner (2026-12-05): "meat is in the other bag. cooking stacks to 5 x. drop rate decreases as materials drop. mats drop
from less of the monsters that you kill not all of them. Mostly white level weapons, then a lot less for each level. put a
drop chance on every item and when you pick roll a dice for each type [legendary 1%, do a roll if not epic 10%, do a roll
blue 35% etc]". Asked, the owner chose the "Mostly white" odds and "Eating the same meal again adds to its effect, up to 5
times".
- **The colour dice** (`content/r34.js` `rarity_roll`, `inventory.js rollRarity`): every piece of gear that drops (a foe,
  a chest) rolls a die for each colour from the top: Legendary 1%, if not Epic 4%, if not blue 12%, if not green 25%, else
  white. Colours its level may not have are not rolled (blue from 6, Epic and Legendary from 20). Out of 100 pieces at 20
  and up: 63 white, 21 green, 11 blue, 4 Epic, 1 Legendary; 6-19: 66 / 22 / 12; under 6: 75 white, 25 green. A boss's are
  blue at the least. A table's fixed colour (a quest reward) stays. A Legendary is the weapon's own legend where it has
  one (Cinderwake for a staff, Thunderhead for a gun), else a plain Legendary (orange, three big stats).
- **Materials and meat** drop from 4 fallen foes in 10 (`drop_rate.mats_kill`), the rest none; chests and bosses as before.
- **The materials bag** now holds what you cook (raw meat, drake and shell meat, grain, cabbages); an old save's move
  across. Cooking takes it from there; the meals go in the bag.
- **Meals add up:** the same meal again while it works adds as much again, up to 5, and starts its 10 minutes again;
  another food replaces it. One meal gives a little under half what it did (Roast Meat 4% less damage, Drake Steak 4%
  harder, Shell Roast 3% faster, Flatbread 4% more health, Cabbage Stew 0.3% health a second); five give 20%, 20%, 15%,
  20%, 1.5%. The buff by your frame shows x2, x3...
- Lab → Travel → Loot dice, materials and meals: the dice by level, 200 kills at your level, a foe's drop chances, Meat
  to cook, Eat a roast meat. Tests `tests/round34.js`, `check_round34.py`. The app is version 38.
- **34b (2026-12-06, the owner's phone: "froze" at a rift):** beasts called up on the spot (a rift's void hounds, a
  runner's chasers) had no pack state, and the pack's code failed every frame ("reading 'alert'"). `wildlife.js summon`
  gives the pocket one; `pack()` makes one if missing; and a creature whose code fails now stops alone (`w.broken`) and is
  listed under Problems: the world goes on. Road-event beasts hunt you without turning back (`struck`). The checks now
  let event foes hunt for a few seconds and fail on any logged problem (`problemsLog()`). App version 39.

## Round 33 (2026-12-05): region chapters, notice boards, road events; the screen's layout; the chase; the trader's card
Owner (2026-12-05): "continue" (round 28's plan: chapters, boards, road events); "move the potions to above the dash target
side fix the ui distribution. especially chech on portrait on mobile. Check every time you would get overlaps. no overlaps
of the mwnu anywhere. In combat you can move to a point where you can pull mobs to a point where they start running back to
their place ... can we make the mob that is being hit to still follow you ... any ones you dont attack can reset. In
dungeons, once you get agro either the mob dies or you"; "when you sell weapons on the weapon popup the icons are huge seems
like a bug. rearange so that its easy to view use".
- **Region chapters** (`content/r33.js`, `events.js`): each of the 12 regions has a short list in the map's side list
  (the region you are in, and the one that fits your level): the story there, half its quests, its dungeons cleared, a
  world boss, three territory chiefs, its waystone. Done, it pays once: 50 coins a level, a fifth of a level's experience
  and a piece of gear for your path at the region's top level (green, blue or Epic by level), with a "Chapter complete"
  banner. New records count from now: `den:<dungeon>`, `chief:<territory>` (earlier clears are not known).
- **Notice boards:** one in each of the 20 towns, in its square. G reads it: the town's people's quests, new ones first;
  picking one marks who posted it on the map and the compass.
- **Road events:** out of town on a road, about 2.5 minutes in and then every 4-7 minutes, something happens 55-85 m
  ahead (or behind) in the region you are in, marked by a beam of light, the compass and a row over the quests: an
  ambushed caravan (a wagon, its merchant, 3-4 of the region's bandits who turn on you when you come near), a runner
  chased by beasts, or a rift (void hounds, then riftsworn). Win it: coins, a little experience and a chest. Walk off or
  wait 3 minutes without joining in and it is gone.
- **The screen** (phones above all): the two potions sit over Target in the right-hand column; the target's frame keeps
  clear of the minimap and its buttons (it sat on them upright); messages, the G button, what you picked up and Finish
  each go where nothing else is; with a card, a conversation or the map open on a phone the controls under it step away;
  cards start right of the menu buttons; the hammer out upright lifts the right-hand buttons over the build bar.
  `check_layout.py` measures every piece on six screens in about twenty states and fails on any overlap.
- **The chase:** a foe you have hit follows you past its leash (it gives up only once it lost you: 90 m off for 5 s);
  ones you never touched still turn back. In a dungeon a foe after you never gives up. Bosses reset as before. A foe
  further than 120 m no longer keeps you "in combat".
- **The trader's card:** a weapon picked in the list no longer draws its four ability icons at full width (they were 233
  px); the card is in rows that stay put (who and your coins, Buy / Sell / Upgrade, the list, then what you picked with
  its own Sell / Buy button), so the list stays in view.
- Lab → Travel → Chapters, notice boards and road events. Tests `tests/round33.js`; `check_round33.py`; `check_layout.py`.
  The app is version 37.

## Round 35 (2026-12-06): new music: every region its own, in town, in danger and in a fight; dungeons and bosses
Owner (2026-12-06): "can we update the audio. use different music for danger or normal areas dungeons. give big areas
individual audios. Think lotr meets pirates of the caraibean ... make epic audios :)"; "in combat music too".
- **Still made in the page** (`music.js`, no sound files, nothing to download): an orchestra played by the browser:
  strings, a choir, low driving strings, brass and horns, harp, tin whistle, fiddle, flute, bells, plucked strings, bass,
  and drums (a great drum, kettle drums, a hand drum, snare, a cymbal swell and crash). A phone plays a lighter set.
- **Each of the 12 regions has four pieces** (`content/music35.js`), each in its own key, mode, time and tempo, with its own
  written tune: out in the land, in its towns (a dance on a fiddle or whistle over a hand drum), in danger (low, slow,
  darker chords) and in a fight (fast, a hit as it starts, driving strings, brass, great drums). The rolling 6/8 regions
  (the Dig Country, Reedmere, the Drowned Coast, the Sunken Sands) fight in 6/8 like a sea battle; the rest march in 4/4.
  | Region | Out in the land |
  |---|---|
  | The Dig Country | D mixolydian 6/8, a tin whistle over harp: the Shire's road |
  | Hollow Vale | A dorian, a flute, bells: wonder |
  | Reedmere | E minor 6/8, whistle and a drone: mist on the water |
  | The Thornwood | B minor, a horn under dark strings |
  | The Ochre Wastes | D hijaz (the "desert" scale), a fiddle over a drone |
  | Greyspine | C minor, a horn and brass: mountains |
  | The Drowned Coast | D minor 6/8 at a gallop, a fiddle: the pirate one |
  | The Bellkite Crags | F lydian, a horn and bells: wind and sky |
  | The Sunken Sands | E hijaz 6/8, a choir |
  | The Greening | G lydian, slow, a choir: elvish |
  | The Ashen Marches | G minor, low, a horn: grim |
  | The Shattered Reach | C# phrygian, very slow, a choir: doom |
- **Danger** is ground well above you (a region whose lowest level is 3 or more over yours), the heart of a bandit hold,
  hound run, mire or ruin, near a camp (35 m), or near a live road event (90 m). A town is never danger. It waits about a
  second and a half before it takes over and stays 8 s after you leave it.
- **A fight** takes over at once (with a hit: great drum, cymbal, brass) and stays 6 s after the last foe; in a dungeon
  the fight is the region's.
- **Dungeons** by kind: a den, a crypt, a forge-mine, a grotto. **Bosses:** a dungeon's boss, a great beast (6/8), the
  Sealed Rift, the Shade. **The menu** has the main theme (6/8, a horn tune).
- **Loudness evened out:** each piece was rendered and measured; its `gain` brings them level (fights and bosses a little
  over, danger a little under), none near clipping.
- Lab → Travel → Music: every piece in a list; Play it (holds it wherever you are), Back to where you are, What plays here.
  Tests `tests/music35.js`, `check_round35.py` (also renders four pieces in the page). The app is version 40.

## Round 36 (2026-12-06): Rift Trials; quests to defend, hold, chase and rescue
Owner (2026-12-06): "continue": the last part of round 28's plan, which the owner said yes to ("Fewer 'defeat 10'
quests ... New kinds of quest: defend a camp from waves; hold a point; chase a thief; a timed rescue. Rift Trials ... a
ticket bought with gold opens a timed event at your level: waves, then a boss, with item-level loot ... the repeatable
fight in place of the arena's 20-minute wait").
- **Rift gates** (`content/r36.js`, `world.rift_gates`): a stone arch with the rift inside, by the notice board in
  Millford, Tidemark and Brightwater (the game has two capitals; Millford so the trial is there from the start). G: the
  trial at your level, its ticket (30 + 6 coins a level: 102 at 12, 150 at 20, 390 at 60), what it pays, your record.
- **The Rift Trial** (`trials.js` TrialRun, `app.js`): the ticket takes you (a loading screen) to a round stone floor out
  in the rift, far off the land like the dungeons, with its own violet look and its own music. 8 seconds, then five
  waves out of the rift: void hounds; rift stalkers and hollow casters; the Riftsworn (a brute elite); maw horrors and
  hounds; the Gatebreaker (a rift behemoth as a chief) with two hounds. 6 s between waves (a quarter of your health
  back); the clock gives 5 minutes from the first wave. Win: 60 + 15 coins a level (360 at 20), 12% of a level's
  experience and a chest in the middle: a piece of armour of your sets and a weapon of your path, green at the least, at
  the trial's item level (your level + 1); under 3 minutes half as much again, more experience and a third piece, blue at
  the least. The arch's twin behind where you arrive takes you back to the gate. Fall, run out of time or step out: the
  ticket is spent. No wait between trials: the ticket is the price. A save made in a trial puts you by its gate.
- **New kinds of quest** (`quest_tasks`; `quests.js` progressTo / restart; `app.js`): 16 of the 86 "put down N" quests
  became four of each, with their own words, each at its own spot (open, dry, flat ground 120-500 m from whoever asks,
  out of towns, camps and hostile ground):
  - *defend*: someone stands by their pens, wells, field or wagon; walk up (32 m) and three waves come (3, 4, 5): Hounds
    at the Pens, Raiders at the Wells, Diggers in the Fields, Horns on the Road;
  - *hold*: a ring round a beacon, a survey stone, a cairn, a line marker: a minute inside it (outside it drains), 2-3
    foes every 14 s: The True Light, A Line on the Map, The Cairn on the Moor, Hold the Line;
  - *chase*: a thief by their stash bolts when you come within 16 m, faster than you run, slower than you sprint, tiring
    after 14 s; catch them (2.4 m); 60 m ahead and they are gone (back in 10 s): The Sandscar Runner, The Ledger,
    Thieves of Water, The Water-Charts;
  - *rescue*: the clock starts 110 m off (2:30); guards round the captive (3-4, a leader); put them down, G frees them;
    too late and they are moved (back in 12 s, try again): Taken in the Reeds, Turned Out, Not Gone, Lights on the
    Rocks, Grey Hunters.
  Leave (80 m) or fall and it starts again; a loaded game starts it afresh. The bar at the top says how it stands (the
  wave, the seconds held, how far ahead the thief is, the rescue's clock); the quest list shows the clock too.
- Lab → Travel → Rift Trials and new kinds of quest: Go to Millford's rift gate, Start a trial (free ticket), Win this
  wave, To the Gatebreaker; each new quest: Take it and go there, Finish it. Tests `tests/round36.js`,
  `check_round36.py`. The app is version 41.

## Round 37 (2026-12-07): building with copper and iron; a Metal tab and a Home tab
Owner (2026-12-07): "more buildimg stuff. use copper and iron too for additional stuff".
- **17 new pieces** (`content/r37.js`, `build.js` pieceShape37), the build bar's tabs now Wood, Stone, Metal, Home, Misc:
  - **Metal** (copper and iron ore): an iron-bound door (2 wood, 2 iron), an iron gate (4 iron; opens like a door), a
    barred window (3 stone, 1 iron), an iron railing (2 iron; waist-high, on the ground or round a floor's edge, nothing on
    top), a copper roof (2 copper; green, standing seams), a copper lantern (2 copper, 1 wood; a light), an iron stove
    (4 iron, 2 stone; a fire to cook at, indoors), an anvil (5 iron, 2 stone; G: the smith's work at home: make better,
    reroll, mend, at a smith's costs; no buying or selling there), an iron-bound chest (3 wood, 3 iron; 32 places, a
    crate's twice);
  - **Home**: the bed, table and bench (from Misc), and a chair, shelves, a weapon rack (1 iron), an armour stand
    (2 iron), a copper bath (6 copper), a stone pillar;
  - **Wood**: a wood fence (1 wood; like the railing);
  - **Misc**: campfire, torch, crate, barrel, banner, and a copper bell (4 copper, 2 wood; G rings it).
- Copper veins are in the Dig Country, Reedmere, the Ochre Wastes and Greyspine; iron from the Drowned Coast on, so the
  iron pieces come with the mid levels. The ores' words say what they build. The build bar names your copper and iron.
- `build.js`: `fence` (a low edge piece that may stand on the ground; thin collider), `solid` (a free piece solid all
  over, even with a fire), `use` ('anvil', 'bell': G), `flames` / `glow` (where a fire's or light's flames and glow are).
  The store panel takes the piece's name.
- Lab → Travel → Building with copper and iron: Metal kit (a hammer, 150 wood, 150 stone, 60 copper, 60 iron), A
  workshop here, A fenced yard here (both free, in front of you). Tests `tests/round37.js`, `check_round37.py`. The app
  is version 42.

## Round 46 (2026-12-23): the owner's list after playing
- Fixed: the invisible foe (borrowed-body beasts called into a fight), the white screen on "Start over", the old boss in a new
  game, Shoulder Charge on other paths.
- Execute only on a foe at a fifth of its health, never from a guard breaker, at most every 12 s. First skill at level 3.
- Dungeons open at 6 (the Den is 6 to 7, the Dig 7 to 9); their quests say what is missing, count the chambers, and end with
  "Task fulfilled". Building opens at 5.
- A quiet screen in boss fights; a lesson in taking up the Riftborn's weapon; a new path screen; no trail of lights.
- Details: the session note. Tests: `tests/round46.js`, `check_round46.py`.

## Round 45 (2026-12-23): a quick first-person intro
- Eight short beats through your own eyes, walking (torch, then sword in hand), about half a minute instead of a minute and a
  half; still dark, with more colour. The words before "Stand up" and the quiet before the quake are shorter too.
- Data `content/r45.js`; tests `tests/round41.js`, `check_round41.py`.

## Round 44 (2026-12-23): the opening is a fight for Oswin and Lissa
Owner: "break the cariage not destroy it and not kill the first quest guy ... defend them from the waves from the portal. they
help you in the fight each does 20% of your damage. boss has 20% less hp".
- The boulder breaks the wagon where it stands. Three waves (2, 3, 4) come out of the rift for all three of you; Oswin (axe) and
  Lissa (bow) fight beside you, each doing 20% of your damage. Knocked down, never killed: stand close to help them up.
- The Riftborn has a fifth less health. Then Oswin, by the broken wagon, gives the beacon and, last, Lissa's walk to the camp.
- `combat.js` has helpers now (`addHelper`, `dismiss`), ready for allies elsewhere.
- Tests: `tests/round44.js`, `check_round44.py`.

## Round 43 (2026-12-22): the painted look
- Brush strokes in the light on everything, violet and sea green edges: `paint.js`, inside the shader each surface already
  uses, one texture read per pixel. Strength Soft (the owner's choice). Settings → Game → Picture turns it off.
- Tests: `check_round43.py`.

## Round 42 (2026-12-22): a better looking world and people, the fight in your hands, livelier quests, a new UI
- **People:** `dress.js` puts cowls, plates, belts, straps, strips, coats, bracers, boots and closed fists on all ten bodies;
  a painted finish on people and beasts. Reference: the owner's Pinterest board "Wakelanders" (session note).
- **Movement:** wide stances, wind-up and follow-through, springs, heavier steps, townspeople's idle poses (`anim.js`).
- **World:** colour grade, grass and flowers round you, living water, dressed houses.
- **Fight:** you strike (click, ATTACK, RT), three make a combo; foes have a guard to break; a guard breaker from level 1.
- **Quests:** clues at 9 places, 69 named leaders, bargaining, "Send word, get paid here", lights that lead the way.
- **UI:** navy and gold, painted icons, colour-coded touch buttons, Grenze for titles.
- Data: `content/r42.js` (`combo`, `guard`, `breakers`, `deals`). Tests: `tests/round42.js`, `check_round42.py`.

## Round 41b (2026-12-19): the intro: nothing loading in sight, a calmer voice, close-ups
Owner (2026-12-19): "the trailer, load the assets faster and and fade from black slower so the loading is not visible. also
the voice is a biy forced. Use mostly closeups of the scenes".
- **Nothing loading in sight**: before the first shot, under black (the drone already playing), the intro visits every
  shot for a third of a second (its ground, town, people and props are built, their shaders made). Each shot is then set
  up under black and waits until nothing more appears in it (the picture's parts stop changing for 0.4 s; at most 3 s);
  only then does it fade in, over 2.2 s (out over 1 s). The narrator starts as the picture comes up.
- **A calmer voice**: no more deepening (the pitch shift made it sound put on). A voice that is low by nature (two of the
  speech model's British men mixed), at an easy pace; each sentence spoken on its own with a real pause after it (longer
  after "..."); a gentle compressor and a small room. All 26 lines made again; "Bleeding..." became "You are bleeding."
- **Close-ups**: the shots are close and low, a slow push or slide: grass at dawn with the trees beyond, the lake's edge,
  the well in Hollins with its people, a carved pillar from below, a street of the buried city, the Buried Stair's
  door, the watchman's face at night, the rift up close, Oswin and Lissa by the wagon.
- Tests: `tests/round41.js` and `check_round41.py` check the visit, the wait, the slow fades, the voice's settings and
  the close-ups. The app is version 47.

## Round 41 (2026-12-14): a narrated intro; time stops to teach; Execute; sound everywhere
Owner (2026-12-14): "I want to make a video intro similar to darkest dungeon. also the starting event boss is hard to beat
for a complete new player without a tutorial. so first attack from the boss, freeze time and tel user to use parry because
damage. same way when a new thing unlocks freze time and show that. would be good everything to be grayscale except wht you
need to do. the finisher button looks a bit crap. write execute instead and use a nice icon. add some more sound design
throughout".
- **The intro** (combat_data.json `intro`, `content/r41.js`; the voice in `data/voice41.json`, made by
  `art/make_voice41.py`): before a new game, about 70 seconds: a deep, slow narrator (an open speech model's voice,
  deepened, with a little echo; his words as subtitles) over ten shots of our own world in an inked look (sepia, hard
  contrast, a vignette, grain, black bars): the dig country at dawn, the lake by Millford, Hollins, the carved stones,
  the buried city in Hollow Vale, a buried stair at night, Millford at night, the rift ("They are wrong."), the wagon with
  Oswin and Lissa; "The frontier... was looking for you."; the Wakelands title on black, a drone and deep booms under
  it all. Then the disaster. Skip (the button, Esc, Enter, Space). The title menu has **Watch the intro**.
- **Time stops to teach**: the world stops, everything goes grey and dim but round spotlights (with a gilt ring) on what
  you need, and a card says what to do ("Time stands still"):
  - the first rocks in the quake: the ring on the ground (and the stick and DASH on a phone): move or dash to go on;
  - a boss's first blow you can parry (the Riftborn's, in a new game): the boss (and PARRY on a phone): "The Riftborn is
    about to strike: 34 damage, of your 500 health." Press E (right-click, PARRY, RB): time goes on and that blow is
    parried for you; "Parried! It reels: hit back now";
  - a boss's first ring (can't be parried): the ring: get out;
  - a new thing opening (round 39's unlocks): the card and where you will use it (Building: the hammer button;
    Dungeons: the map; Gathering and Cooking: your bag) until Got it.
  Each once a save. The Riftborn now comes out for you anywhere on the shoulder (it stood still if you were 11 m off).
- **Execute**: the finisher's button is a blade-shaped plate in gilt and dark red with a headsman's axe in a seal, the
  word Execute and the foe's name (F on a keyboard); the marker over a reeling foe shows the axe; "Executed" when it lands.
- **The narrator in play** (`narrator`): now and then at big moments, his line under the top of the screen: the quake,
  your first parry, the Riftborn falling, knocked out, low on health, a level, a rift opening or closing, a dungeon, a
  boss, a town celebrating, your first execution (at least 25 s apart; some once, the rest by chance). The Voices volume
  is his.
- **Sound**: footsteps by the ground (grass, stone, wood, sand, water; hooves when riding), a jump, a landing, sword
  swings (foes' too), a bowstring, spells, a crunch under each hit, creatures yelping when hurt and crying out when they
  die, roars when a beast charges or a boss wakes, the menus (open, close, tabs, a "not yet"), rare loot (an epic or a
  legendary drops), time stopping and going again, a heavy blow for Execute; beds under it all: water near you, a town's
  murmur with a smith at work, an open rift's hum. The music hushes under the intro and dips while the narrator speaks or
  time stands still.
- Fixed from round 40: Oswin and Lissa vanished half a second after a new game (the people list took them away).
- Tests `tests/round41.js`, `check_round41.py`. The app is version 46.

## Round 40 (2026-12-13): the game starts in a disaster; a world that changes as you play
Owner (2026-12-13): "Add a world that chamges visibly ... Lets makr it start in the middle of a disaster like you
mentioned" (the second half of round 39's request).
- **A new game starts in a disaster** (combat_data.json `opening.disaster`, `content/r40.js`): a card ("The High Road":
  three days up from the river towns with Oswin Tarry the carter and his niece Lissa; "Then the hill begins to hum
  back."). "Stand up": you are on the shoulder by the carters' beacon, by the wagon, Oswin and Lissa with you. Four quiet
  seconds; then the ground heaves (the view shakes for 10 s) and rocks come down in rings you must get out of (each hit
  takes 8% of your health); the wagon goes over the edge with Oswin, Lissa runs after it; the air tears open (a rift; the
  sky turns violet, ash falls); three Rift-touched Thornhounds (a violet glow) come through, and a line says how to parry
  (press E, or PARRY on a phone, as the gold star shows). Then the first boss, **the Riftborn** (level 2, about 950 health; a
  cleave to parry, a charge and a pulse to dodge; at half health it steps through the rift behind you and cleaves
  twice). When it falls the rift folds shut, the sky clears, Oswin calls up from below: light the beacon; the beacon
  quest is yours. A knock-out on the way: up again on the shoulder. The older Lab checks start as before (`disaster40`).
- **Rifts across the land** (`world.scars`): one in each of the 12 regions, closed at first. Each tears open as the main
  story goes on (the Dig Country's after step 1, Hollow Vale's after 3, Reedmere's after 6, ... the Shattered Reach's
  after 28; three steps sooner when morale is below -30): "Far off, the sky tears: a rift has opened in ...". An open
  rift: a ring of dark crystals, the tear hanging over them; 3 or 4 riftsworn guards come out as you come within 55 m
  (the first one an elite). Beat them all and it folds shut: coins (20 + 6 a level), XP (five of its level's kills), and
  the ground round it heals (pale crystals, flowers). The world map shows them (violet open, pale closed).
- **The sky and the light follow the story** (`mood`): the further the main story goes and the lower morale falls, the
  darker the land (the fog closer and violet, the sun dimmer and redder, the sky tinted); past halfway, ash falls round
  you. High morale (over 30) brightens it (the fog further, the light warmer). Dungeons and Rift Trials keep their own
  light.
- **Towns show it too**: while things are bad (the land darker than a little, or six main steps done) towns put up
  barricades (crossed stakes) and smoke rises; once a region's chapter is done (round 33's chapters) its towns hang
  banners and strings of lanterns, and a line says so ("Millford celebrates: banners go up for what you did here.").
- Tests `tests/round40.js`, `check_round40.py`. The app is version 45.

## Round 39 (2026-12-13): the parry, falls that hurt, things that open over time, the Lab out of sight
Owner (2026-12-13): "at the moment its kind of 8gnorable. how do we make ot more entertaining" ("the game it self"); then
"i never use the lab, you can take it out. Add a world that chamges visibly. add fall damagr, Lets makr it start in the
middle of a disaster like you mentioned. unlock things over time too. add the parry too". This round: the parry, falls,
unlocks, the Lab hidden; round 40: the disaster start and a world that changes visibly.
- **The parry** (`combat.js` `parry()`, combat_data.json `parry`, `content/r39.js`): E, a right click, the gold PARRY
  shield on a phone (left of TARGET), RB on a pad (sprint is L3 only now; Q alone dashes). A foe about to land a blow on
  you shows a gold star over it 0.35 s before (a soft ting); pressed then: the blow does nothing, the foe reels 1.2 s (a
  boss 0.8 s), "Parried!", hit-stop, a clang; your next hit within 3 s does double ("Riposte!"); your bar gains 25; you can
  parry again at once. A miss: 0.75 s before the next try. A shot parried flies back at its shooter (1.5 times as hard,
  "Deflected!"). A boss's wedge, flurry or shield bash can be parried; a boss charging into your parry reels as if it ran
  into a wall. Rings, leaps and falling rings still need a dodge.
- **Falls hurt**: more than 6 m takes 7% of your health a metre past it (10 m: 28%, about 20 m: all of it), from the
  highest point since you left the ground; water takes nothing; no armour softens it (`cw.hurt`).
- **Knocked out** (by a foe or a fall): the healer takes 5% of your coins (at most 40 a level), your meals wear off, your
  gear wears 10% (as since round 28). The toast says each.
- **Things open over time** (combat_data.json `unlocks`): Gathering at level 2 (an axe and a pickaxe arrive), Dungeons 3,
  Cooking 4, Building 6 (the hammer arrives), Rift Trials 10, Mounts 20, Heroic dungeons 25. A gilt "New" card says what
  and how, and what comes next. Tried early: "Building opens at level 6 (you are 3)". A new character starts without the
  tools (`start.held_back`); a save already past a level keeps it all. A quest can open one early (flag `unlock:<id>`).
- **The Lab is out of sight**: the menu's Weapons, Travel and Tune and the keys L, V, T show only with `#test` or `#lab`
  in the address (the automated checks); `#test&nolab` shows the game as a player sees it. The title screen says "An
  early playable build".
- Tests `tests/round39.js`, `check_round39.py`. The app is version 44.

## Round 38 (2026-12-08): the rift's look, bosses that fight differently, Old Greyhorn's herd, meals side by side
Owner (2026-12-08): "rift portals look bad glitchy , gibe bosses some different abilities . old grayhorn sometimes doesent
attack you and when he summons help, they are 2 far. should be in combat alrready. multiplet type of food can be used at
the same time".
- **The rift** (the gates in Millford, Tidemark and Brightwater; a road event's rift; a trial's): drawn again as camera-
  facing sprites that never write depth (a jagged tear, two swirls turning against each other, a bright ragged edge, a
  glow), with dark shards orbiting and motes drawn in. The old one's flat discs fought each other (the stripes) and
  vanished edge on. It fades as the camera comes right up to it.
- **Bosses**: the sixteen that fought with the same sweep and ring (six round-23 bosses, the seven castle lords) and three
  beasts that were copies of others (Grizzlemane, Old Ironhorn, the Ash-Mother) each have a kit of their own
  (`content/r38.js`). New moves in `bossfight.js`: **blink** (vanishes; a ring shows behind you and it strikes out of
  it), **guard** (shield up or horns down: blows from in front land 15%; it turns slowly; go round; then a bash),
  **snare** (a net, a bola, roots: caught, you are held at 10–15% of your pace for about 2 s), **traps** (snap traps
  round you; armed after a second), **mend** (it heals 10–12%; hurt it 4% meanwhile or stun it and it breaks: it
  reels), **tether** (a grip that drains you and heals it; get past its reach and it snaps), **quake** (a row of bursts
  runs at you; rows can fan out); a cone can be a **flurry** (`count`) and a charge can leave **fire** (`trail`). Each
  phase's hint says what to do. The beasts say their own words now (not Bramblemaw's, Redhorn's, Mother Silt's).
  - Who does what: Garrow leaps, cracks the ground, swings three times; Hask Ravel throws bolas and sets traps; Morrow
    Vane steps through her lamp's light and burns it white; Corran Vell cuts in flurries and steps out of the reeds
    behind you; Merek Saltjaw drags you into sinking sand and mends from his water skin; Kell Brine's charge leaves fire,
    then he fights from the dark; Mother Grieve grips you with the grave and is warded by grave markers; Corvin Snare's
    yard is set with traps and nets; Vashka Redscar is everywhere at once; Ogrin Slagjaw's slag cracks burn; Black Esk
    drags you with the undertow and nets you; the Rootwarden's roots run at you and hold you, and he drinks sap to mend;
    Captain Roak fights behind a raised shield, then the roof burns down; Grizzlemane throws thorns all round; Old
    Ironhorn charges twice and lowers his horns like a wall; the Ash-Mother breathes ash, calls Ashhounds, bathes to mend.
  - The boss bar shows each: Vanished, Shield up: strike from behind, Mending: hit it hard!, Draining you: get away!
    (new icons). On screen: a puff where one vanishes and comes out, a pale shield, iron (or bramble) jaws on the ground,
    a net round you, a green glow, dark beads from you to whoever grips you.
- **Old Greyhorn**: he comes for you when you come near him, not only near his hollow's middle; a charge that carries him
  just over his hollow's edge no longer sends him walking home past you. His herd call brings two Crag Horns in beside
  you (7 m off), inside his hollow, in the fight at once (they were 25 m off on his far side, and, being calm creatures
  in the land, never joined in), and they keep after you as long as he fights (not only to a Crag Horn's own 22 m).
  Anything summoned to fight fights now.
- **Meals**: one of each kind works at once (Roast Meat, Drake Steak, Chitin Roast, Flatbread, Cabbage Stew); the same
  meal again still adds to itself (up to 5). The row over your health shows each; saves keep each. Their words say so.
- Lab → Travel → Bosses' new abilities, Old Greyhorn, meals: pick a boss, Fight it (a quest's boss is let out for the
  Lab; a lord: on the top of its keep), Next phase, and its moves to pick (it does that next); Old Greyhorn: his herd
  call; Eat one of each meal. Tests `tests/round38.js`, `check_round38.py`. The app is version 43.

## How to work on the Lab now
- Edit the scripts in `tools/web_preview/` (`app.js` draws and runs the page; `combat.js`, `wildlife.js`, `inventory.js`,
  `frontier.js`... are the systems) or the data in `tools/web_preview/combat_data.json` (combat, items, quests, the world's
  places, foes and traders) and `tools/web_preview/data/*.json` (models, the land, creatures, detail).
- `python3 tools/web_preview/build.py --offline` puts the page together into `tools/web_preview/build/`.
- `python3 tools/android/build_apk.py <tools folder>` then makes the Android app from the offline page (see the top of that
  file for the two tools to download).
- `python3 tools/web_preview/check_page.py` (and `--phone`, `--upright`) plays it in a real browser and reports errors and
  draw calls. Run both before publishing.
- Content scripts in `tools/web_preview/content/` write data into the JSON files (run with `node`); order if all are run:
  `round23.js`, `round24.js`, `villages24.js`, `castles24.js`, `dungeons24.js`, `opening25.js`, `capitals26.js`,
  `ancients26.js`, `bestiary26.js`, `story26.js`, `looks27.js`, `stones28.js`, `water30.js`, `loop30.js`, `r31.js`, `r32.js` (its quests' words in `social32.js`), `r33.js` (helpers in `placing.js`), `r34.js`, `music35.js` (the music), `r36.js` (Rift Trials, the new quest kinds), `r37.js` (copper and iron building; after `r31.js`), `r38.js` (the bosses' kits, the meals' words; after `round23.js` and `castles24.js`), `r39.js` (the parry, falls, unlocks), `r40.js` (the disaster start, the rifts, the mood; after `opening25.js`,
  `round23.js`, `castles24.js`, `r36.js`), `r41.js` (the intro, the narrator, the teach moments; after `r40.js`), `r42.js` (strikes, guard, clues, leaders, deals; after `r41.js`), `r44.js` (the opening's waves, helpers and texts; it also changes `data/world.json`; after `r42.js`), `r45.js` (the quick intro; after `r44.js`), `r46.js` (what opens when, Execute, the low dungeons, the prize, the paths' words; after `r45.js`; then
  `art/make_voice41.py` for the narrator's voice); then
  `python3 tools/web_preview/art/make_map30.py` (the map's picture, after `water30.js`) and `art/make_route30.py` (the
  loading screen's story road and levels, after `loop30.js`). Tests in
  `tools/web_preview/tests/` (`node tools/web_preview/tests/keep_walk.js`, and the others there).
- `check_round25.py` and `sweep_check.py` (in `tools/web_preview/`) play the built page in a browser: round 25's features,
  and a bug sweep through most of the game. `check_layout.py`: the screen's pieces on six screens, no overlaps (run it
  after any change to the page's look).
- The published page: https://claude.ai/artifact/Er1zvfbYDT4rABuajUEtNP

## Next up
0. Owner playtest of round 46: are fights hard enough now without the easy Execute, and is level 6 for dungeons reached in good time?
0. Owner playtest of round 45: is the intro quick enough, and dark or bright enough?
0. Owner playtest of round 44: are the three waves the right length and danger for a new player, and is it clear who needs help?
0. Owner playtest of round 43: is the painted look right in dungeons and fights, and does the phone stay as smooth and cool?
0. Owner playtest of round 42: do the people and the UI look like the Wakelanders board? In a fight press ATTACK (click) in
   threes and break a guard; take a bounty and beat its leader, then "Send word"; is anything too small on the phone?
0. Owner playtest of round 41b: start a new character and watch the intro: no loading should show; does the narrator
   sound natural now? (Settings → Sound → Voices is his volume.)
0. Owner playtest of round 41: start a new character: watch the intro (or Skip), then in the disaster time stops for the
   falling rocks and for the Riftborn's first blow: do what the card says. Level up to 2 (and later 6): time stops for the
   new thing. Listen: steps, swings, the narrator now and then. A reeling foe: the new Execute button.
0. Owner playtest of round 40: start a new character: the disaster on the mountain (get out of the rock rings, parry the
   hounds and the Riftborn's cleave). Play on: after the first story step a rift opens in the Dig Country (the map shows
   it): close it. Watch the sky darken as the story goes on, and a region's towns put banners up when its chapter is done.
0. Owner playtest of round 39: a new character (no tools in the bag; Gathering opens at level 2, Building at 6, each with
   a "New" card). Fight anything: when a gold star flashes over a foe, press E (or right-click; PARRY on the phone).
   Jump off something high (a keep's top is 8 m: a little hurt).
0. Owner playtest of round 38: walk up to a rift gate (Lab → Travel → Rift Trials → Go to Millford's rift gate) and round
   it. Lab → Travel → Bosses' new abilities: pick a boss, Fight it, pick its moves one by one (Next phase for the rest);
   try Captain Roak (get behind his shield), Mother Grieve (run from her grip), Merek in phase 3 (break his mending).
   Old Greyhorn: his herd call (they come in beside you and fight). Eat one of each meal (five over your health).
0. Owner playtest of round 37: Lab → Travel → Building with copper and iron: Metal kit, then B: the Metal and Home tabs;
   A workshop here (G at the anvil, the stove, the chest, the bell); A fenced yard here (G at the gate).
0. Owner playtest of round 36: Lab → Travel → Rift Trials and new kinds of quest: Go to Millford's rift gate, G, buy a
   ticket (or Start a trial, free), fight the five waves; then each kind of quest (Take it and go there, walk up).
0. Owner playtest of round 35: Lab → Travel → Music → play a few pieces; then walk from a town out into the land, into
   ground above your level (Lab → Travel → Waystones → Remember every waystone, then Greyspine's, and walk out of its
   town), start a fight, enter a dungeon: the music follows.
0. Owner playtest of round 34: Lab → Travel → Loot dice, materials and meals; kill a few packs (fewer materials, mostly
   white gear); eat three roast meats (x3 by your frame).
0. Owner playtest of round 33: Lab → Travel → Chapters, notice boards and road events (a caravan, a runner, a rift; G at
   Millford's notice board; the map's Chapters). On the phone, sideways and upright: the potions over Target, a fight with
   a target, a card open; pull a foe you hit far from its home (it keeps coming); a weapon at a trader's Sell list.
0. Owner playtest of round 30: the map (M): Where to go, the fog clearing as you walk, Show everything; Lab → Travel → The
   map, fog and water → Ruins in the water, then walk out until it is too deep. The loop: a new game, follow the story
   (Lab → Travel → The main story: step 10 Back to the Dig, 15 the Crags, 19 the caravan); the region plates' levels.
0. Owner playtest of round 29: Lab → Travel → Fury, Focus, Arcana and finishers → Foes to fight; try F on a staggered
   foe as each path.
0. Owner playtest of round 28: Lab → Travel → Gear, gold and mounts (gear at my level, the bag's item levels, wear and
   mending, the smith to +9, a mount: run and you are up), a waystone's fare, Heroic at a dungeon.
0. Owner playtest of round 32: Lab → Travel → Morale, persuasion, fields, loot and stats (a persuasion quest: try the
   kind way and the pushing way; the ring; a field; the loot and balance tables); Tidemark's sky; the bars over the
   abilities on the phone.
0. Owner playtest of round 31: Lab → Travel → Traders, temper, building, cooking and homes (the market's badges, a calm
   herd, the build bar's tabs and a two-storey house, cooking at your fire, falling with a home).
0. Next to build: more combat (combos, a parry, foes that ask for different answers) if the owner wants it; more of the
   "put down N" quests (70 left) as the new kinds.
0. Owner playtest of round 28a: walk into another region (the plate); on the phone sideways take a few quests and open
   the menu and the bag; a landmark ring (pillars now); the bag's details; leave a dungeon through its portal.
0. Owner playtest of round 27c: on the phone, walk with one thumb and tap a potion with the other; Menu → Travel →
   Character looks on a few bodies (belts, bands, hair under helmets).
0. Owner playtest of round 27: the loading screen and start menu, the new frames and titles, and the APK on the phone.
   Is "Wakelands" the name? (The logo is a script: a new name is quick.)
0. Owner playtest of round 26: Lab → Travel → The main story → step 16 (the Caretaker), then play on or start at 21, 26
   or 30; Tidemark and Brightwater; Ancients who talk; the new creatures in the Hollow Vale or the Sunken Sands.
1. The owner's choice for the raid bosses' models (the Sealed Rift's guardians, a new raid, or world bosses), then place
   them.
2. The endings as more than a card (what the world looks like after each), once the owner has read the proposals.
3. If the phone is still warm: fewer triangles on a phone. Dungeons: new room plans, not only new looks.
4. When the owner asks: rebuild the Godot game from the Lab.
