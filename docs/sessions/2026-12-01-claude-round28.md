# Session 2026-12-01 — Round 28: the region plate, the phone layout, the waystones' stone, the bag's text, the dungeon portal (28a); the loop, gold and mounts (28); Fury, weight and finishers (29)

## What changed
### 28a
Owner (2026-12-01, 00:47): "move regionname ad text to appear smaller and on a framed thing at the moment its hard to read
and distracting. on mobile sokeimes elements overlap in menu, quest over buttons in landscape. the item we use for travel
stones, let it be only for that purpose. remive everywhere else."
Owner (00:54): "the text box on the side of the 8nventory is hard to read with long text. maybe make it smallr text? move
the exit dungeon button onto the actual portal."

- **The region's name** comes up on a small gilt-framed plate at the top, in the strip between the minimap and your frame
  (19 px on a computer, 15 on a phone sideways), with its levels and one or two lines about it, for about five seconds. On
  an upright phone it sits on the left under the buttons, clear of the quest list. It used to be large gold letters in the
  middle of the view. "Quest complete" is unchanged.
- **A phone held sideways:**
  - The quest list stops above Target, Dash and Jump; a longer list scrolls inside it (a fade at its foot says there is
    more), the quest you follow first. The "story" tag and the line of what is at stake are left out there (no room).
  - The menu, the character sheet and the other side windows sit between the minimap's gilt ring and your frame (they were
    394 px wide, over the ring and over your life bar).
  - The bag has the whole height of the screen, from the minimap's edge to the right (it had the bottom two thirds).
  - The windows are solid now: the message ribbon no longer shows through them.
- **The waystones' stone** stood in 219 other places as decoration (rings at nine landmarks such as the Twin Ring and the
  Long Stone, ruins, the Ancients' sites, the hill east of the camp, the training yard's posts, rings and bone heaps in
  dungeons). Now a stone is always a waystone: by villages and lone camps the stone and its collision box went (10); the
  rest became ruined pillars of the same height in the same spot (209: a whole column if it stood 2.6 m or more, a broken
  one below), so the landmarks keep their shape and nothing became an invisible wall.
- **The bag's item details** come in parts: the name and its rarity and bonuses, the numbers (slot and armour; or damage,
  speed, per second, reach, upgrade and the stat it grows with), the weapon's abilities, what it is (smaller and softer),
  and the price and what a click does in a small line at the foot. 12.5 px (was 13, all in one run). The details column is
  a little wider on a computer (up to 240 px).
- **A dungeon's way out:** the Leave button comes up at the warm portal across the passage (it came up at the passage's
  mouth, 5 m before it), and walking into the portal takes you out.

### 28: item levels, gold sinks and taxes, mounts, the forge to +9, Heroic dungeons
Owner (00:54): "also add proposal 1,2,3,4 and 5. tax or no we need it. mounts use a few different ones, we need to think
how to make it auto mount after running for a few pases out of combat so yhat its not annoying." The proposal is
`claude/round-28-proposal.md` on the claude.ai project; the decisions are in `docs/decisions.md`.

- **Item levels:** every piece of gear keeps the level of what gave it: a foe's level (an elite +1, a chief or a boss +2,
  a world boss +3, the raid +4, Heroic +5 more), a quest's level, the region's level (clamped to yours) for a chest or a
  shop. A weapon's damage is x1.025 for each level it stands above you (the other way below), armour x1.035 (at most 30
  levels behind and 12 ahead), so at your level a piece is what it always was, an old one falls behind, and a Heroic one
  is better. The bag says "Item level 34"; a green ▲ or red ▼ on every piece (in the bag, the shops, its details) says
  whether it beats what you wear in that slot. **Gear score** (the average item level of the six slots, an empty one 0) in
  the bag's header and on the character sheet. A save from before round 28: its gear gets your level.
- **Gold:**
  - Coins from foes grow with their level (+10% a level: a level-55 Riftsworn drops about 65, a level-4 Sandscar about 13).
  - Prices and what traders pay grow with item level (+12% a level).
  - Shops sell their gear green, with the bonus its set or weapon is made for, at their town's level (your level kept
    inside the region's).
- **Taxes:**
  - **Wear and repairs:** everything you wear loses 10 of its 100 when you fall and 0.4 after every fight; a broken piece
    gives no armour or bonuses, a broken weapon hits for half. An anvil by your portrait from 25 down (red and pulsing
    when something is broken); a bar under a worn piece in the bag. Any smith (Upgrade tab) mends everything for half
    the pieces' worth (with rarity and item level), times how worn they are.
  - **Waystone fares:** (8 + 14 a km) x (1 + 5% a level of yours): 39 coins from the dig camp to a stone 2 km off at
    level 1; shown in the travel list.
  - **Retraining** (still only in a town) costs 8 x your level, x1.5 for each time before, at most 60 x your level.
- **The smith to +9:** past +5 the forge: iron and beast trophies for +6 and +7, a world boss's for +8 and +9, twice the
  gold, and it can fail (+6 works 80% of the time, +7 65%, +8 50%, +9 35%); a failure takes the gold and materials, never
  the piece. The smith's gold grows with item level. **Reroll:** a green, blue or purple piece's bonuses rolled again for
  1.5 x what a trader pays for it.
- **Mounts:** the toolseller in every town keeps the stables: the Crag Ram, the Grey Warhound and the Tusked Boar from
  level 20 (3,000 to 3,500 coins, 60% faster than running); the Greyhorn Elk, the Redhorn Charger, the Dire Bear and the
  Void Hound from level 40 (15,000 to 18,000, swift: twice as fast). The first you buy is the one you ride; choose another
  in the same list. **You get on by yourself:** run for two seconds out of a fight and you are up; a fight, a dungeon,
  gathering, building, talking or opening something puts you down again. Z gets on or off by hand (after getting off by
  hand it waits 8 seconds before putting you up again). Options → "Ride by yourself" turns it off. The mounts are the
  creatures' own models, running under you; you sit with your legs round them.
- **Heroic dungeons:** at every dungeon's way in a second button, **Heroic (Y)**: for a gear score of the dungeon's top
  level, everything inside is 5 levels up, and so is what it drops.
- **Lab:** Menu → Travel → **Gear, gold and mounts**: gear at my level, Heroic-ready gear, wear my gear down, coins
  +10,000, the smith's materials, any mount to ride, the stables.

### 29: Fury, Focus and Arcana; weight; finishers (the owner's pick of the combat ideas)
Owner (04:13): "furry weight finishers sounds good what about rangers?"
- **Each path's bar,** under your life, filled by fighting and spent by your abilities (`combat_data.json` `resource`):
  - **Fury** (a Warrior, red): +9 an ordinary hit, +6 more on a crit, +5 when you are hit.
  - **Focus** (a Ranger, green): +7 an ordinary hit, +6 more on a crit, +6 more from 12 m or further (it rewards keeping
    your distance); -4 when you are hit. Starts at 30.
  - **Arcana** (a Mage, blue): +8 an ordinary hit, +12 more on a crit. Starts at 30.
  - An ability's hit gives a quarter of an ordinary one (a Mage's 30%). Out of a fight the bar fades.
  - The ability buttons cost 0 (the first, which gives 12 to 14 back), 25, 40 and 70 (the ultimate). Each button shows
    its cost and dims while you have too little; pressing it then says "Not enough Fury: 40 needed".
- **Weight** (`combat_data.json` `weight`): a hit you land stops the world for a blink (45 ms; a crit or an ability's hit
  85 ms; a Ranger's or a Mage's ordinary shots only on a crit, so a quick bow doesn't stutter); a crit or an ability's
  hit kicks the view; a crit throws an ordinary foe back 0.7 m.
- **Stagger and finishers:** a foe at a quarter of its health or less (an elite or a chief at 15%) that takes a crit or
  an ability's hit, or any hit below 10%, staggers for 3 seconds: it reels (bent over, swaying), "Staggered" floats up,
  the target frame says "Staggered: finish it (F)", an F diamond hangs over it and the **Finish** button comes up (on a
  phone above the ability buttons, left of Target, Dash and Jump). Your ordinary hits hold off it. **F** (or the
  button) ends it:
  - a **Warrior** leaps to it and brings the weapon down ("Finished");
  - a **Ranger** slows the world while drawing one heavy shot ("Deadeye");
  - a **Mage** freezes it and shatters it ("Shattered", a frost ring).
  You are hard to hurt while you do it; it heals you 12% of your health and gives 35 to your bar; it throws the others
  near it back. Bosses never stagger.
- F still uses the first ability when there is nothing to finish.
- **Lab:** Menu → Travel → **Fury, Focus, Arcana and finishers**: foes to fight (three Sandscar cutthroats at your level),
  fill my bar, stagger my target.

## What to test (29)
1. Lab → Travel → Fury, Focus, Arcana and finishers → Foes to fight. Fight: watch the bar under your life fill; the
   ability buttons show their cost.
2. Hit them hard when they are low: one staggers; press F (or tap Finish). Try it as a Warrior, a Ranger and a Mage.
3. Feel the hits: a blink of a stop on each hit, a kick on a crit.

## What to test (28)
1. Lab → Travel → Gear, gold and mounts → Gear at my level, then open the bag: "Item level", ▲ and ▼, the gear score.
2. Fight a bit, fall once, or press Wear my gear down: the anvil by your portrait; a smith's Upgrade tab → Mend.
3. Lab → Coins +10,000 and Smith's materials, then a smith: take something to +6 and beyond (it can fail), Reroll.
4. Get to level 20 (Lab → Tune or a few levels), then the toolseller's stables: buy a mount, run: you are up on it after
   two seconds; attack something: you are down. Try Z. Lab → Ride it shows every mount.
5. Travel by waystone: the fare. Retrain talents in a town: the price.
6. A dungeon's way in: Heroic (Y) with Heroic-ready gear.

## What to test (28a)
1. Walk into another region: a small framed plate at the top, not big letters in the middle.
2. On the phone sideways: take a few quests; the list stops above the buttons and scrolls. Open the menu, the character
   sheet and the bag: nothing overlaps the minimap or your life bar.
3. Look at a landmark ring (Lab → Travel, or the Twin Ring on the Drowned Coast): ruined pillars, not stones like a
   waystone.
4. Open the bag and point at a weapon and an armour piece: the details in parts.
5. In any dungeon, walk back to the entrance's portal: the Leave button at the portal, and walking into it takes you out.

## How it is made
- `page.html`: `.zone-banner .zb-plate` (it wears the windows' frame), the phone-sideways rules for `.card.side` and
  `#bag`, `#app.touch .quest-tracker`, the item detail parts (`.idetail .desc`, `.foot`, `.abil`); the windows' frame is
  opaque.
- `app.js`: `fitTracker` (the quest list's height on a touch screen, from the buttons under it), the followed quest first
  on a touch screen, `itemText` in parts, the exit at the portal (`den.exitNear`, walking in leaves); test hooks
  `__rpgx.give(item)`.
- `dungeon.js`: `Dungeon.portalOf(exit)`; `exitNear` measures from the portal (2.2 m).
- `content/stones28.js` (safe to run again; run it after the other content scripts).
- Round 28: `inventory.js` (item levels `il` and wear `d` on every piece, `ilMult`, `ilPrice`, `wear`, `repair`,
  `repairCost`, `gearScore`, `weaponMult`, `stampMissing`, `reforge`, the forge's `chance`, `shopPrice`/`shopPiece`,
  `buyMount`, the save's new fields), `dungeon.js` (`enter(id, heroic)`, `HEROIC`, `heroicNeed`), `anim.js` (the riding
  pose), `progression.js` (`retrains`), `saves.js` (`autoRide`), `build.js` (crates keep item level and wear), `app.js`
  (`levelHere`, `updateGear`, the mounts: `updateRide`, `placeRide`, `mountUp`, `dismount`, `toggleRide`; the shops,
  the smith, fares, retraining, the Heroic door, the Lab section); `combat_data.json` (`item_level`, `durability`,
  `fares`, `retrain`, `reforge`, `mounts`, `smith.max` 9 and `chance`, `gear_upgrades.max` 9, `upgrades.max_level` 9).
  New test hooks: `__rpgx.mount`, `riding`, `provoke`, `denInfo`, `fare`, `stoneTravel`.
- Round 29: `combat.js` (the bar: `resKind`, `res`, `gain`, `abilityCost`; `useAbility` needs it; stagger in
  `dealDamage`; `finishable`, `finish`, the `finisher` special; ordinary hits hold off a staggered foe), `anim.js`
  (the finishers' clips, a staggered foe reeling), `app.js` (the bar under your life, the costs on the buttons, the
  Finish button and marker, hit-stop and slow motion in the frame loop, the view kick, the events, the Lab section,
  `spawnFoes`), `page.html`, `combat_data.json` (`resource`, `weight`). Test hooks: `__rpgx.foes`, `res`, `setRes`,
  `stagger`, `finish`, `foe`, `hp`. Tests: `tests/round29.js`; `check_round29.py` (each path's bar fills, the Finish
  button on a stagger, F finishes and heals; on a phone the button clear of the touch buttons, a tap finishes).
- Tests: `tests/round28.js` (item levels on loot and their effect, coins by level, item level and wear kept through
  wearing, dropping and saving, a save from before round 28, wear and repairs, the forge to +9 and its failures,
  reforging, shops at the town's level); `check_round28.py` also: gear score, the item level in the bag, the anvil and
  mending, getting on a mount by running and off when a fight starts, the Heroic door and its foes 5 levels up, a fare.
- Tests: `tests/round28a.js` (the stone only at waystones, the landmark rings as pillars, the collision boxes, the exits at
  their portals); `check_round28.py` (the plate on a computer, a phone sideways and upright; the quest list above the
  buttons; the menu between the ring and your frame; the bag's height; the item details; a dungeon left through its
  portal). The other node tests, `check_page.py` ×3, `check_round25.py`, `check_round26.py`, `check_round27.py` and
  `sweep_check.py` still pass.
- Published as version 46 of the Lab page (28a), version 47 (28), version 48 (29); the app is version 32 ("Lab round 29").

## Known issues / not done yet
- Next: round 29 (the regions re-ordered into a loop, the story following it, a map that shows your level, region
  chapters, town boards), then round 30 (road events, Rift Trials, new kinds of quest).
- Item levels change balance a little: gear that falls 10 levels behind hits about 22% softer and stops about 30% less.
  Numbers to tune in `combat_data.json` `item_level`.
- The mounts are the creatures' own bodies with no saddle; the rider's legs go partly into the bigger ones.
- A Heroic run is not kept if you leave the page while inside (you come back to the normal dungeon).
- Combat: the owner picked Fury, weight and finishers (round 29). Still open from the list: combos (three swings and a
  finisher), the shield parry, enemies that ask for different answers (shield-bearers, chargers, casters, elites with a
  twist).
- The finishers use the existing swings (the leap slam, the heavy shot's recoil, the cast); no new animations yet.

## Files touched
`tools/web_preview/page.html`, `app.js`, `dungeon.js`, `data/world.json`, `data/env.json`, `content/stones28.js` (new),
`tests/round28a.js` (new), `check_round28.py` (new); round 28: `inventory.js`, `anim.js`, `progression.js`, `saves.js`,
`build.js`, `combat_data.json`, `tests/round28.js` (new); round 29: `combat.js`, `anim.js`, `app.js`, `page.html`,
`combat_data.json`, `tests/round29.js` (new), `check_round29.py` (new); `tools/android/app/apktool.yml`; `docs/STATUS.md`,
`docs/decisions.md`, `docs/board.md`, this note.
