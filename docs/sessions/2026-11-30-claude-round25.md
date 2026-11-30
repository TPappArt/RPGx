# Session 2026-11-30 — Round 25: castle keeps, the opening on the mountain, the phone's heat, a bug sweep

## What changed
Owner (2026-11-30): "make castles accessible 2 3 storues chest inside defended by a boss add story elements that start
the story. your first quest is up a mountain after an accident. you slowly learn from quests the state of the world. the
first quests teach you basics. On the phone, the cancel target cant be closed by taping whilst walking so second finger
doesnt register. Make the close bigger for it too"
- **Castle keeps** (`content/keep25.js`, placed by `content/castles24.js` in all seven castles): 14 x 14 m, a doorway
  facing the gate; the ground floor holds stores (crates, barrels, sacks, hay, a brazier); a first floor at 4.2 m is the
  garrison's room (map table, armour stands, a rack, a brazier); the top at 8.4 m is open to the sky behind a parapet
  and battlements (braziers, the band's banners on the front wall outside). Two stone stairs (30 degrees, steps drawn on
  them, a low wall on the open side) run up the left wall to the first floor and, across the back, up the right wall to
  the top; each comes up through a gap in the floor with a rail round it. An unseen fence over the parapet stops you
  climbing onto it. Props that stood where the keep now stands moved (a tent, two braziers, the anvil, the well, a
  barrel, the inner banner); the garrison's spots too.
- **The lord on the top:** always there now (was: only while the castellan's second step was under way), on the top of
  the keep; it only sees you on its own floor, calls its garrison up there, and is back in its place if it comes down
  the stairs after you (`bossfight.js` room `high`, `world.js`). **Its chest** beside it stays locked while it stands
  ("Locked: Mother Grieve has the key"); it rolls blue armour for your path (leather under level 15, mail under 30, plate
  above; the path's own set if it can't wear that), coins and a draught, maybe a tonic (`inventory.js` chests with a loot
  `table` and a `guard`). It fills again 20 minutes after it is emptied; the lord is back after 10. The castellans' lines
  say the lord is on the top of the keep.
- **The opening** (`content/opening25.js`): a new game opens with three lines over the land ("The High Road": the
  carter, his niece, salt and lamp oil, and you; the ground shook near the top of the pass; the wagon rolled), then you
  get up by the wagon at the foot of the hill east of the dig camp. Oswin Tarry, the carter (bad leg), gives four
  quests, one after another:
  1. **The Beacon:** climb 36 m to the beacon on the shoulder of the hill and light it (it burns and smokes from then
     on). Teaches moving, the camera, jumping, running, the marker and the map.
  2. **Hounds on the Hill:** three level-1 thornhounds down the hill. Teaches targeting, skills, draughts.
  3. **What Fell:** his strongbox fell out on the way down: take his ledger, keep the rest (a green coat for your
     path, two draughts). Teaches chests, the bag, wearing gear.
  4. **Down to the Dig:** find Pell, his niece, hiding in the rocks, and take her down to the dig camp to Teren Vosk,
     who then offers the main story's first step. Teaches the map; on hand-in, the waystone and stat and talent points.
  Each step's how-to shows in the conversation and as a message, worded for keys or for touch. What the people say tells
  a little of the frontier: raiders on the road, bolder hounds, the lords downriver paying for the Ancients' relics, and
  since the diggers went deep, the ground shaking. All proposed lore. While the opening is under way you get up by the
  wagon after a fall. Two craghorn packs near the beacon moved 58 m off.
- **The phone's target X:** a 34 px button with a wider touch area; it takes a second finger while the first holds the
  stick (round 24b's code, tested now with two touch points).

Owner (11:58): "the phone gets very hot do an optimisation check and test. Also do a bug test and fix."
- **Power** (Menu → Options → Power): Battery saver (30 frames a second, 1.15x pixels on a phone instead of 1.75x,
  no edge smoothing, a 1024 shadow map), Smooth (60 frames a second), Most (no cap). Phones start on Battery saver,
  computers on Smooth. The menu and the world map run at 30 whatever the setting. The self-adjusting resolution now
  measures against the frame rate asked for (it would otherwise have dropped the pixels at 30).
- **Speed pass** (from a profile of the page's own work): quest markers looked through all the game's quests for every
  quest giver in sight every frame (now an index by giver); the top bars asked the page for its size every frame (a
  forced layout; now kept from the last resize); the never-moving land pieces and parts, and the people and creatures out
  of sight, were re-placed every frame (now about 970 objects a frame at Millford instead of about 2,270).
- **Bug sweep** (`sweep_check.py`): the opening, the escort to the camp, every panel and menu page, the power choices,
  a shop, the arena gate, a fight, a castle, a town, two dungeons, a save, on a computer and a phone: no page errors, no
  console errors, no logged problems. Fixed: the castellan's second step would not have counted the lord's fall (it
  counted only bosses that are out for a quest); escorts walked back to the quest's giver rather than to whoever it is
  handed in to.
- Lab → Travel: "The opening (wagon)" and "A castle keep" (Thornwatch).

## How it is made
- `content/keep25.js`: the keep as boxes; every solid box is drawn from the same numbers it collides with. Frontier
  parts can now carry tilted collision boxes (`colliders.t`, read by `app.js` `blocksOf`).
- `content/castles24.js` and `content/opening25.js` are safe to run again. Order if all content scripts are run:
  `round23.js`, `round24.js`, `villages24.js`, `castles24.js`, `dungeons24.js`, `opening25.js`.
- Tests: `tests/keep_walk.js` (35: in, up both stairs, down and out, the rails, the floors, the walls and the parapet,
  two castles facing different ways, two body sizes; the lord, the chest, its roll and its save), `tests/opening.js`
  (19: the chain, the tips, the hounds, the strongbox for each path, the climb on the real land, a way down to the camp).
  `tests/potions.js` (13) and `tests/tower_walk.js` (11) still pass.
- Browser: `check_page.py` (now past the opening) on a computer, a phone sideways and upright: no errors.
  `check_round25.py`: 21 checks (the opening, the beacon, the keep, the locked chest, the castle quest, the phone's X with
  two fingers, Battery saver on a phone). `sweep_check.py`: the bug sweep.
- Published as version 40 of the Lab page.

## What to test
1. Start a new game: read the lines, get up, take Oswin's quest, climb to the beacon (it smokes), back down; the hounds;
   the strongbox (wear the coat); Pell, then down to the dig camp and Teren.
2. Lab → Travel → "A castle keep": in by the door, up the stairs to the top; the chest says Locked; bring the lord down
   (from level 11 or so) and open it.
3. On the phone: target a foe and, while walking with the stick, tap the X with another finger.
4. On the phone: play ten minutes on Battery saver; is it cooler? Menu → Options → Power to compare with Smooth.

## Known issues / not done yet
- On a phone a frame still draws about 200-400 things and 350,000-550,000 triangles (shadows included); halving the
  frames and pixels is the big saving; fewer triangles would be the next.
- The keep's first floor is empty of foes (they would get stuck at its walls chasing you outside).
- The keep's top is open; its walls cannot be walked on, nor the castles' curtain walls.
- Names, people and lines of the opening and the castles are **proposed lore**, not canon.

## Files touched
`tools/web_preview/app.js`, `page.html`, `bossfight.js`, `world.js`, `inventory.js`, `quests.js`, `saves.js`,
`combat_data.json`, `data/world.json`, `content/keep25.js` (new), `content/castles24.js`, `content/opening25.js` (new),
`content/.orig/*`, `tests/keep_walk.js` (new), `tests/opening.js` (new), `check_page.py`, `check_round25.py` (new),
`sweep_check.py` (new); `docs/STATUS.md`, `docs/decisions.md`, `docs/board.md`, this note.
