# Session 2026-11-30 — Round 26: the main story to step 30, the hidden meter, two capitals, the Ancients, nine creature packs

## What changed
Owner (2026-11-30, 15:08): "quests need some urgency to them. the main story line. build more of ghe story into the main
questline. create a capital city from one of the lvl 20+ settlements. and ond from a lvl 40 +. Think stormwind and/or
dalaran 8n wow. class specific quests and story quest need better highloght like a sparkle or star behind the
questionmqrk or something. the main questline should take you through the story, the way you resolve some of the quests
should 8nfluence the hidden meter we spoke about"
Owner (15:18 and 15:23, with the Ancients' models): "scatter them out in small hidden groups or alone. some give quests,
some dont do anything some attack."
Owner (16:56, with nine packs of creature models): "mix and match. replace some of the current repetitive ones. continue
with the update. use the best looking ones"

- **Story and path quest marks:** a slow golden star turns behind the "!" or "?" over anyone with a step of the main
  story (and the opening) or of your path's own line, with small twinkles; on the minimap and the world map too.
- **The main story, now 30 steps** (`content/story26.js`, proposed lore). From step 15 (back at the dig camp):
  16. **Down the Steps** (level 26): the Caretaker, an Ancient left to wake first and wake the others, waits on the ruin
      hill; it asks who rules the land above. 17. **Word to the Crown:** take its warning ("one season, perhaps less")
      to Regent Corvane Estry in Tidemark. 18. **The Tide That Stayed:** the Sea Gate in the bay glows and the tide will
      not go out. 19. **The Wreckers' Key:** the Broken Grotto; the key they pried out of the gate (put it back, give it
      to the Crown, or break it). 20. **Bells Without Wind:** the Bellkite Crags, Captain Odra Dusk. 21. **What the
      Crystal Remembers:** the Long Grotto; a crystal shows a memory (a card over the land): three great ones of stone,
      wind and water close on something without a shape, and vanish with it. 22. **The Sleepers Rise:** the Sunken Sands,
      Saveth, Who Woke First. 23. **Mad Things in the Sand:** maddened chitin brood guards; a kind voice under the killing
      (what did you do when it spoke?). 24. **The Spire City:** Archmagister Telva Ossory in Brightwater (what do you tell
      her?). 25. **The Twin Grotto:** a black stone that wakes anger. 26. **The Conclave Divided:** Magister Quillan Sorrel
      wants to burn the sleepers in their beds (refuse, wait, or agree). 27. **The Ash That Speaks:** the great black stone
      in the Ashen Marches speaks in your own voice (a card); Warden Iona Ashward. 28. **The Root of the Stone:** the Red
      Delve; the root-stone the voice gave you (break it, bury it, keep it). 29. **The Caretaker's Answer:** what it knows
      (three peoples once held the thing behind a door and died holding it; the Ancients opened it a crack and slept to
      hold their cities shut; every one who wakes pulls at the door). 30. **The Door Under the Rift** (level 58): the
      Sealed Rift; then your answer, and the ending.
  Every step (all thirty) says in the quest tracker what is at stake, under its goal, with a slow ember beside it ("The tide has not
  gone out in three days."); the conversation shows the step's level. Six runners find you with news between steps. From
  step 16 the ground shakes now and then (the view shakes for a few seconds, a deep rumble, a line of what you feel):
  about every 9 minutes at first, every 2 or 3 near the end, harder too. Townsfolk at the dig camp, in Tidemark and in
  Brightwater talk about what is happening, more as the story goes on.
- **The hidden meter:** 13 steps now end in a choice (steps 6, 9, 12 and 14 too; the Ancients' four quests as well). Each
  choice moves a number nobody sees; a faint warm or cold glow at the edges of the view is the only sign. It starts at 0,
  which leans to the fall (the World Destroyer: the overview's near-default). At the last step, refusing the voice needs
  +25; below that only "take what it offers" can be chosen (the refusal shows, greyed: "the voice is too loud in you
  now"). The good ending needs +60: most of the kind choices. One choice at step 29 (standing at the door together) needs
  +40. What the Caretaker says at 16 and 29 follows what you chose before (the voice under the mountain, the burning, the
  root-stone). Three ending cards (proposed): **The World Destroyer**, **The Old World Returns**, **Two Worlds, One Door**.
  The world goes on after them in the Lab.
- **Two capitals** (`content/capitals26.js`): **Tidemark** (the Drowned Coast, levels 26-33) is the Crown's harbour city:
  a ring of walls and towers with gates where the roads come in, paved streets with lamps, the Regent's Hall on its hill
  (a great keep with a throne, a carpet, braziers and banners inside), the Lantern Hall (a temple with a bell tower), a
  market with a well and stalls, piers with ships, a lighthouse, and the Sea Gate (an old arch) out in the bay.
  **Brightwater** (the Greening, levels 40-48) is the Spire City: walls and towers round a tall glowing spire with turning
  rings and glyphs, the Conclave's tower beside it (stairs to the top, where Quillan stands), gardens, a market. Both are
  drawn on the world map with a crown. Townsfolk and guards walk the streets.
- **The Ancients** (`content/ancients26.js`, the owner's 12 models): in 39 hidden spots away from roads and towns, alone
  or in twos and threes: asleep and still in the first regions; awake and talking (lines that wonder at the sky and the
  small people) from the Ochre Wastes on; 35 that fight (Wardens, Sentinels, Lancers, Juggernauts and Assassins up close;
  Artificers, Seers and High Templars with bolts of light); four who give a quest each, each ending in a choice that moves
  the meter (Ithe of the Long Sleep, Oru, Keeper of Names, the Seer at the White Stair, Vessa, First of Her House). Their
  faces in conversation are pictures of the models.
- **Nine creature packs** (`content/bestiary26.js`): 41 of the models became creatures that move (rigid pieces on the
  existing four-legged, many-legged, flying, standing and worm-like motions; sizes brought into the world's scale) and
  fight (pack hunters, heavies that warn and charge, shooters and casters, ambushers), with the numbers of the beasts they
  stand in for. From the Hollow Vale on each region has its own families (the Restless Dead and blighted beasts in the
  Hollow Vale, a Veyli mire-clan in Reedmere, the Fungal Brood in the Thornwood and the Greening, Keth raiders in the
  Ochre Wastes and the Sands, walking stone in Greyspine, a sea-clan and a chitin swarm on the coast, storm things in the
  Crags, the dead in the Ashen Marches, things out of the Rift in the Shattered Reach): half of the territories there (31)
  went over to them, with a new chief, a new line as you walk in and a new label on the map; up to half of the other
  same-everywhere packs too. 284 packs in all; the Dig Country is as it was; a quest that asks for a kind keeps enough of
  it.
- **Oswin's niece** is now Lissa (Pell was already the digger's name).
- **Lab:** Settings → Tune → **The hidden meter** (the number, where it leans, each choice made, the last events, -10 / +10
  / reset). Lab → Travel: **Tidemark**, **Brightwater**, **Ancients who talk**; **The main story** (start at any of the 30
  steps: the steps before count as done, you go up to its level, you stand by its giver), **The ground shakes**, and the
  three ending cards.

## How it is made
- Content scripts, safe to run again, in this order if all are run: `round23.js`, `round24.js`, `villages24.js`,
  `castles24.js`, `dungeons24.js`, `opening25.js`, `capitals26.js`, `ancients26.js`, `bestiary26.js`, `story26.js`.
  `kit26.js` (ships, spire, rings, throne, lamps, carpet) and `glb26.js` (reads the owner's .glb files) are used by them.
- The owner's models are in `assets/models/ancients/`, `assets/models/raid_bosses/` and `assets/models/creatures/<pack>/`.
- `story.js`: the meter (`choose`, `leaning`: fall / refuse / mend; saved with the game), stages `waking`, `dark`, `end`
  for townsfolk. `quests.js`: `markerKind`. `app.js`: choices (`choices`, `need`, `locked`, `ending`, `choose_text`),
  cards (`card` after a hand-in, `card_ready` when a goal is met), `say_if`, the urgency line, tremors, people who stand
  somewhere only from a step on (`after`), Ancients' bodies on people (`model`, `scale`). `creature_anim.js`: a standing
  (biped) motion.
- Tests: `tests/story26.js` (37: the 30 steps and what holds them up, the whole line walked three ways with the real quest
  log and where the meter ends, saves, the urgency, the capitals, the new bodies and numbers, the territories taken
  over); the earlier four still pass. Browser: `check_round26.py` (20 checks, computer and phone); `check_page.py` on a
  computer, a phone sideways and upright; `sweep_check.py`; `check_round25.py`: no page errors.
- Published as version 41 of the Lab page.

## What to test
1. Lab → Travel → The main story → step 16 → Start at this step. Talk to Teren (G), go up the ruin hill, answer the
   Caretaker. Watch the tracker's line under the step.
2. Play a few steps from there (or start at 21 for the crystal's memory, 26 for the Conclave, 30 for the end). Choose
   differently on a second save, and look at Settings → Tune → The hidden meter.
3. Lab → Travel → Tidemark, then Brightwater: walk round both; go up the Conclave tower.
4. Lab → Travel → Ancients who talk; and a territory in the Hollow Vale or the Sunken Sands to see the new creatures.
5. Lab → Travel → The ground shakes.

## Known issues / not done yet
- The raid bosses' models are in the repo but not in the game yet: waiting for the owner's choice (the Sealed Rift's
  guardians, a new raid, or world bosses).
- Every name, line, place and event of the new story, the Ancients and the families is **proposed lore**, not canon. The
  endings' conditions (+25, +60) are a proposal for the open question in the world overview.
- The endings are cards; nothing in the world changes after them yet.
- Inside the Regent's Hall the camera sits close; the hall is darker than outside.

## Files touched
`tools/web_preview/app.js`, `page.html`, `story.js`, `quests.js`, `frontier.js`, `creature_anim.js`, `combat_data.json`,
`data/world.json`, `data/creatures.json`, `content/kit26.js`, `content/capitals26.js`, `content/glb26.js`,
`content/ancients26.js`, `content/ancients26_portraits.json`, `content/bestiary26.js`, `content/story26.js` (all new),
`content/opening25.js`, `content/.orig/*`, `tests/story26.js` (new), `tests/opening.js`, `check_round26.py` (new),
`sweep_check.py`; `assets/models/ancients/`, `assets/models/raid_bosses/`, `assets/models/creatures/` (the owner's);
`docs/STATUS.md`, `docs/decisions.md`, `docs/board.md`, this note.
