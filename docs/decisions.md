# Decision log

Newest first. Each entry: date, decision, why, alternatives considered.
The decisions from 2026-10-15 to 2026-11-08 were lost with the old workspace; their substance is in the claude.ai project
docs (each names the owner's request and what was decided).

---

## 2026-12-23 — Execute is earned; dungeons from level 6; quiet in boss fights (round 46)
- **Why:** owner (2026-12-23): "everything is so easy with that execute", "Dungeons should open at level 6", "The text geta in
  your way when you are fiting the first boss".
- **Decided:** a broken guard opens a foe but does not let you execute it (this undoes part of round 42); weakened foes only,
  every 12 s at most. The two lowest dungeons moved up so none is below its door. Building opens at 5 to keep one new thing a
  level. In a boss's fight only short lines show.
- **Alternatives:** a weaker Execute at any health (still the answer to everything); leaving the Den at 3 to 5 behind a level 6
  door (it would be trivial).

## 2026-12-23 — The intro is quick and first person (round 45)
- **Why:** owner (2026-12-23): "make the intro much quicker first person, introduces you faster to everything. add a bit of
  saturation to the intro, very dark".
- **Decided:** eight walking shots at eye height, one short line each, about 26 s. "Very dark" was read as: keep it moody, but
  let the colours show.
- **Alternatives:** a bright, cheerful picture (tried; it lost the mood); cutting old shots only (still slow).

## 2026-12-23 — The opening: defend Oswin and Lissa, who fight beside you (round 44)
- **Why:** owner (2026-12-23): "break the cariage not destroy it and not kill the first quest guy ... defend them from the waves
  from the portal. they help you in the fight each does 20% of your damage. boss has 20% less hp".
- **Decided:** three waves (2, 3, 4), some after them; a helper's damage is a fifth of what you do striking steadily; they are
  knocked down, not killed, and a lost wave starts again; the opening quests now start on the shoulder by the broken wagon.
- **Alternatives:** copying a fifth of each blow you land (they would stand idle whenever you do); losing for good if one falls
  (too hard for a first fight).

## 2026-12-22 — A painted look over everything, at Soft (round 43)
- **Why:** owner (2026-12-22), with a clip: "can we use a shader like this in the whole game ... make it light on the phone";
  after the sample: "lets use soft".
- **Decided:** the strokes live in the surfaces' own shader (one small tile, one read); on by default; a setting turns it off.
- **Alternatives:** the clip's way, effects over the whole finished picture (heavy on a phone); Medium or Strong.

## 2026-12-22 — The owner's Wakelanders board is the look; you strike yourself; quests end in something (round 42)
- **Why:** owner (2026-12-22): "Build a better looking world and characters ... make the questlines more interactive ... fix
  the combat loop too"; their Pinterest board: "look how i like my design", "fix the ui to look more fresh".
- **Decided:** chunky layered low-poly people, wide weighty movement, navy and gold UI with painted icons (our own shapes in
  that manner, no copies). Your own strikes on top of the automatic swings, a guard to break, a free guard breaker from level
  1, at most two of a crowd swinging at once. Clues, named leaders, bargaining, pay by runner.
- **Alternatives:** turning automatic swings off (kept: an earlier decision of the owner's; doing nothing still works, only
  slower); downloaded models (kept to our own: one style, small page, all ten bodies).

## 2026-12-19 — The intro waits under black for its shots, the narrator speaks plainly, the shots are close (round 41b)
- **Why:** owner (2026-12-19): "the trailer, load the assets faster and and fade from black slower so the loading is not
  visible. also the voice is a biy forced. Use mostly closeups of the scenes".
- **Decided:** every shot visited once under black before the intro starts; each shot shown only when nothing more appears
  in it, with a 2.2 s fade; the narrator's voice not pitch-shifted (a naturally low mix of two voices, normal pace,
  pauses between sentences); close, low shots of the places (round 41's wide views were mostly too far to read and
  showed things loading at the edges).
- **Alternatives considered:** a longer fixed black between shots (wastes time on a fast phone, not enough on a slow
  one); keeping the deep voice and only slowing it (slowing stretches the words: more forced, not less); another speech
  service (not open; a cost; the lines could not be made again by any AI working on the game).

## 2026-12-14 — A narrated intro; time stops to teach; Execute; a sound pass (round 41)
- **Why:** owner (2026-12-14): "I want to make a video intro similar to darkest dungeon. also the starting event boss is
  hard to beat for a complete new player without a tutorial. so first attack from the boss, freeze time and tel user to use
  parry because damage. same way when a new thing unlocks freze time and show that. would be good everything to be
  grayscale except wht you need to do. the finisher button looks a bit crap. write execute instead and use a nice icon. add
  some more sound design throughout".
- **Decided:**
  - The intro is played in the game (shots of our own world, graded to an inked look), not a video file: it costs
    almost nothing in the download (the voice is 0.6 MB) and stays in step with the world. Its narrator's voice is made
    with Kokoro (an open text-to-speech model, Apache 2.0), deepened; the words are new, and nothing in them goes past the
    canon's first stages (wonder, unease): what is under the hills "is sleeping"; no Formless, no Ancients by name.
    Proposed: the narrator is an old frontier voice, nobody in particular.
  - Teach moments stop time completely (not slow motion) and wait for the action they teach; each once a save. The
    grey is a dim grey glass over the whole screen with spotlights cut in it (the world and the screen's buttons alike).
  - "Finish" becomes "Execute" everywhere a player sees it.
  - The same narrator speaks a line now and then in play (Darkest Dungeon's way), at least 25 s apart.
- **Alternatives considered:** a pre-rendered video (big for the phone app, out of step when the world changes); a
  system voice (robotic, different on every device); slow motion for the teach moments (a new player still misses the
  moment); per-object grey in the 3D view (would leave the buttons in colour and costs a second render).

## 2026-12-13 — The game starts in a disaster; rifts open across the land; the light and the towns follow the story (round 40)
- **Why:** owner (2026-12-13): "Add a world that chamges visibly ... Lets makr it start in the middle of a disaster like
  you mentioned".
- **Decided:**
  - A new game opens on the beacon's shoulder as the ground breaks: falling rocks, the wagon lost over the edge (Oswin
    lives: he calls from below), a rift, rift-touched thornhounds (the parry taught there), and a first boss, the
    Riftborn. The beacon quest (round 25) follows it. Round 25's quiet opening card is replaced for new games; its
    quests and people are kept.
  - One rift a region opens as the main story goes on (sooner when morale is low); its riftsworn guards beaten, it
    closes for good and the ground heals.
  - The sky, fog and sun darken with the story's progress and low morale and brighten with high morale; ash past
    halfway. Towns put up barricades and smoke while things are bad, banners and lanterns once their region's chapter is
    done.
  - Proposed lore (not canon until the owner says so): nobody on the frontier knows what the rifts are; something
    without a shape looks through them.
- **Alternatives considered:** a cutscene instead of a playable disaster (nothing to do; the owner wants it entertaining);
  rifts at fixed times instead of by story steps (would open before a player could reach them); changing the ground's
  colours (the land is one big mesh: the light and fog do it more cheaply on a phone).

## 2026-12-13 — A parry; falls that hurt; things open over time; the Lab out of players' sight (round 39)
- **Why:** owner (2026-12-13): the game is "kind of 8gnorable"; then "i never use the lab, you can take it out ... add
  fall damagr ... unlock things over time too. add the parry too".
- **Decided:**
  - A parry on E / right click / PARRY / RB, timed to a gold star over the foe (combat-design's open question "a block or
    parry?" answered: a parry; auto-attack stays, logged 2026-10-15). Its reward: the blow does nothing, the foe reels,
    the next hit doubles, the bar fills; shots fly back; a boss's wedge or charge can be parried, its rings cannot.
  - E no longer dashes (Q does); RB parries (sprint stays on L3).
  - Falls past 6 m hurt, about 20 m kills; water is safe. Being knocked out costs 5% of the coins you carry (capped by
    level) and your meals, on top of round 28's 10% wear. This replaces "you stand up again with full health" costing
    nothing (combat-design, 2026-10-15).
  - Gathering, dungeons, cooking, building, Rift Trials, mounts and Heroic open by level (2, 3, 4, 6, 10, 20, 25); new
    characters get their tools with the unlocks.
  - The Lab's tools stay for the automated checks (`#test`, `#lab`) but players never see them (AGENTS.md's "tester
    dashboard control" for every system is kept that way).
- **Alternatives considered:** a held block that soaks damage (less skill, less DOOM); fall damage by landing speed only
  (it cannot tell 18 m from 100 m: the speed is capped); deleting the Lab outright (the checks drive it).

## 2026-12-08 — Bosses get kits of their own and seven new moves; meals of different kinds work at once (round 38)
- **Why:** owner (2026-12-08): "rift portals look bad glitchy , gibe bosses some different abilities . old grayhorn
  sometimes doesent attack you and when he summons help, they are 2 far. should be in combat alrready. multiplet type of
  food can be used at the same time".
- **Decided:**
  - Sixteen bosses shared one kit (a sweep and a ring, then a call for help; three beasts were copies of others). Each now
    has its own, from its story (a poacher's traps and bolas, a lamp-thief's light, a matron's grave grip, a soldier's
    shield), with seven new moves in the shared engine: blink, guard, snare, traps, mend, tether, quake (and flurries,
    burning trails). Every one is shown first (a ring, a wedge, a shield, a glow) and has a counter the phase hint names.
  - The castle lords fight on a keep's top (6.5 m across): their moves are sized for it (no long charges; a grip you can
    break by crossing the roof).
  - The rift is drawn from sprites that face the camera and never write depth (the flat discs drew stripes and vanished
    edge on).
  - Old Greyhorn's herd comes in beside you, inside his hollow, already fighting; anything summoned to fight fights, even
    a kind that is calm in the land.
  - Meals: one of each kind at once; the same meal again still adds up to five (round 34's rule, kept). This replaces
    round 34's "another food replaces the stack" (and round 31's one buff at a time).
- **Alternatives considered:** a few new moves shared by all sixteen (they would still feel alike); only renaming moves;
  letting all meals stack without limit (five kinds x five would be too strong; each kind still caps at five).

## 2026-12-07 — Copper and iron build things; a Metal tab and a Home tab (round 37)
- **Why:** owner (2026-12-07): "more buildimg stuff. use copper and iron too for additional stuff".
- **Decided:**
  - Copper and iron ore (from veins, already used by smiths) now also build 13 of 17 new pieces. Iron makes the strong
    things (an iron-bound door, a gate, bars, a railing, a stove, an anvil, an iron-bound chest, a weapon rack, an armour
    stand); copper the bright ones (a green copper roof, a lantern, a bell, a bath).
  - Some pieces do something: the stove is a fire to cook at; the anvil gives the smith's work (make better, reroll,
    mend) at home at a smith's costs, so iron buys you a smith of your own; the iron-bound chest holds 32 (a crate 16);
    the bell rings; the gate and the iron-bound door open like doors; the lantern lights.
  - Two more tabs: Metal (nine pieces) and Home (the bed, table and bench move there from Misc, with six new); a tab holds
    no more than nine (the number keys).
  - No ore for sale: you mine it (iron is a mid-level ore: the Drowned Coast and on).
- **Alternatives considered:** smelting ore into bars at a furnace first (another step for every piece; maybe later if
  the owner wants crafting depth); selling ore at the toolseller (gathering would matter less).

## 2026-12-06 — Rift Trials at three gates, no wait; 16 quests become defend, hold, chase and rescue (round 36)
- **Why:** owner (2026-12-06): "continue": the last part of round 28's plan (said yes to on 2026-12-01): "Fewer 'defeat
  10' quests ... New kinds of quest: defend a camp from waves; hold a point; chase a thief; a timed rescue. Rift Trials
  ... a ticket bought with gold opens a timed event at your level: waves, then a boss, with item-level loot ... the
  repeatable fight in place of the arena's 20-minute wait."
- **Decided:**
  - Rift gates in Tidemark and Brightwater (the game's two capitals) and in Millford (so the trial is there from level
    1); the trial is always at your level, whichever gate.
  - A ticket of 30 + 6 coins a level; no wait between trials (the ticket is the price; the plan's "runs every so often"
    would bring back the arena's wait the owner disliked). The trial: 5 waves and a boss (the Gatebreaker, a rift
    behemoth made a chief) in 5 minutes; a win pays about 2.4 tickets in coins, 12% of a level's experience and two
    pieces of gear (green at the least); under 3 minutes 1.5x the coins and experience and a third piece, blue at the
    least (MU's Blood Castle: quicker is better). It happens on its own floor off the land (like the dungeons), so a
    town's people and the open land are never in it.
  - 16 of the 86 "put down N" quests become the new kinds (4 each across 9 regions), not the main story, path lines,
    castle garrisons or the opening; their words rewritten to fit (the old goals are kept in the data). The arena stays
    as it is.
  - Leaving (80 m) or falling starts a defend, hold or rescue again; a thief who gets 60 m ahead and a captive moved
    when the clock runs out come back after a few seconds; nothing is lost but time.
- **Alternatives considered:** a trial that opens on a timer (MU's way: a wait); one gate per region (twelve arches; the
  plan said capitals); a trial in the open land (people, camps and road events in the way); turning all 86 quests at
  once (a lot of rewritten words to check; better to see how the owner likes these first).

## 2026-12-06 — New music: four pieces per region (land, town, danger, fight), dungeons by kind, bosses (round 35)
- **Why:** owner (2026-12-06): "use different music for danger or normal areas dungeons. give big areas individual
  audios. Think lotr meets pirates of the caraibean ... make epic audios"; "in combat music too". "Download extra skills
  if you think it helps but no extra costs": none was needed.
- **Decided:**
  - The music stays made in the page (Web Audio, no files): nothing to license or download, the app stays small, and a
    piece can follow the game (danger, a fight) at once. Written as data (`combat_data.json` `music`, version 2, from
    `content/music35.js`): a piece is a key, a mode, a time, chords, layers of instruments and a written tune.
  - Each of the 12 regions: out in the land, in town, in danger, in a fight; each region a different key, mode, time and
    tune. The style: an orchestra with folk leads (tin whistle, fiddle, horn, choir); 6/8 jigs and gallops for the coast
    and the farmlands ("pirates"), slow horns and choirs for the far, dark regions ("Lord of the Rings"). Original tunes.
  - Danger: ground 3+ levels over you, the heart of a hostile territory (bandit hold, hound run, mire, ruins), within 35 m
    of a camp or 90 m of a live road event; never a town. A fight: as soon as one starts, with a hit; it stays 6 s after,
    danger 8 s; a change of place settles for 1.5 s.
  - Dungeons by kind (den, crypt, forge-mine, grotto), a fight in a dungeon is its region's fight; bosses: a dungeon's, a
    world boss's, the raid's, the Shade's. The menu: a main theme.
- **Alternatives considered:** recorded tracks (free libraries are not "epic" in this style, licences to check, the app
  grows by tens of MB, and switching on danger or a fight needs many stems); one danger piece and one fight piece for all
  regions (the owner asked for each big area to have its own).

## 2026-12-05 — Gear colours by dice; materials from some foes; meals add up (round 34)
- **Why:** owner (2026-12-05): "Mostly white level weapons, then a lot less for each level. put a drop chance on every
  item and when you pick roll a dice for each type [legendary 1%, do a roll if not epic 10%, do a roll blue 35% etc]";
  "mats drop from less of the monsters that you kill not all of them"; "meat is in the other bag"; "cooking stacks to 5 x".
  Asked (the numbers given made blue about as common as white), the owner chose the "Mostly white" odds and "Eating the
  same meal again adds to its effect, up to 5 times".
- **Decided:**
  - A dropped piece's colour: Legendary 1%, if not Epic 4%, if not blue 12%, if not green 25%, else white; a colour the
    item level may not have is not rolled (blue 6, Epic and Legendary 20: `rarity_gate.orange` added). Bosses: blue at
    the least. This replaces the zone's green chance and the tier's Epic chance for weapons. Named weapons (their own
    chance) and fixed colours in a table stay. A Legendary roll gives the base's own legend if it has one, else a plain
    orange piece with three stats (4-7 before the level curve).
  - A common foe (world, dungeon, elite, chief tiers) drops materials and meat at all 40% of the time (each of an
    elite's rolls); chests, bosses and gathering unchanged.
  - Items with `cooks` live in the materials bag.
  - Meals: up to 5 of the same; each adds `food.per` (hearty -0.04, fire +0.04, light +0.03, well +0.04, warm +0.003);
    eating again restarts the 10 minutes; another food replaces the stack.
- **Alternatives considered:** the owner's numbers as given (blue 31% of drops at 20+, about as many as white); keeping
  one meal's old strength and five times it (+50% speed or damage); cooking five at a time.

## 2026-12-05 — Chapters, boards and road events; the chase; the screen's layout checked (round 33)
- **Why:** owner (2026-12-05): "continue" (round 28's plan, which the owner said yes to: chapters, town boards, road
  events); "can we make the mob that is being hit to still follow you. You can pull this guy anywhere. any ones you dont
  attack can reset. In dungeons, once you get agro either the mob dies or you. you never lose agro"; "move the potions to
  above the dash target side ... Check every time you would get overlaps"; "when you sell weapons on the weapon popup the
  icons are huge".
- **Decided:**
  - A chapter asks for: the region's main-story steps, half (rounded up) of its plain quests, its dungeons cleared, one
    world boss, up to three territory chiefs, its waystone(s). Reward once: 50 coins x the region's top level, 20% of a
    level's experience, a piece of gear at the top level (green under 6, blue under 20, Epic). Dungeon and chief kills are
    recorded from now on only (`den:`, `chief:` story flags); earlier ones are not known to the save.
  - Road events: first after 150 s out of town, then every 240-420 s; 55-85 m along the nearest road (within 45 m), ahead
    first, in the region you are in, 30 m clear of towns; kinds by weight caravan 0.4, runner 0.35, rift 0.25 (no caravan
    where the region has no bandit camp). An unjoined event ends after 180 s, any event when you are 260 m off. Pay: 10 + 3
    coins a level, 6% of a level's experience, a chest (loot table road_event at the event's level).
  - The chase: a foe hit by the player ignores its leash; it gives up only after 5 s more than 90 m from you. In a
    dungeon a foe after you never gives up. Bosses (world, beast, dungeon) keep their own resets. A hostile foe further
    than 120 m does not keep the player "in combat".
  - Layout: on a touch screen the potions live in the right-hand column over Target; open cards, conversations and the
    map hide the touch controls under them; the floating pieces (messages, G, loot lines, Finish) are placed by the page
    where nothing else is. `check_layout.py` (six screens, about twenty states) joins every round's checks.
- **Alternatives considered:** a fixed spot for every floating piece per screen size (too many sizes and states to keep
  right by hand); leashes off for every foe in the open (the owner wanted the ones you did not attack to reset); hiding
  the frame and quest list while any card is open (the frame's coins are useful at a trader).

## 2026-12-04 — Morale shown and deciding the endings; persuasion quests; loot by level and fewer drops; stats to 60 (round 32)
- **Why:** owner (2026-12-01, 18:43): the morale ring, social quests ("75 % where the initial questgivers motives are bad
  ... most paths lead to bad 2 to neutral and 1 to the good outcome"), the endings by morale ("beneath -30 ... -30 and +50
  ... +51 to +100"), fields of food, the bars over the skills, "Lets start handing blue reward level 6 plus and give epics
  from 20"; (2026-12-04) "balance the stats to the max lvl, add more stats to weapons on a high curve", "make it 80% less
  overall drops", "messaging smaller tight", "a black dome on one of the capitals".
- **Decided:**
  - The hidden meter (round 26) is shown as morale: a ring round the portrait, a full turn at +-100. This replaces round
    26's "never shown". Thresholds: refuse -30 (was +25), mend +51 (was +60); story_30's refusal needs -30. The design
    bible still says "hidden world-end meter": the owner's word now; the bible to be updated when the owner says.
  - Persuasion outcome rule: good = three kind answers; neutral = kind first and exactly one hedge after it (2 paths);
    bad = the other 24 paths. Answers are shuffled per quest and round (fixed, so a guide could be written).
  - Rewards: a bad asker pays about 1.6x a quest of that level in coins; doing right against them gives food and, one time
    in five, gear for your path; a good asker pays half, the other side's bribe about 2.6x a quest's coins. Experience on
    every outcome (an eighth of a level; neutral 60% of it). Morale +-6 (bribe -8, good asker's way +5).
  - Loot gate: blue from item level 6, Epic from 20, everywhere (a piece above its level comes down a step: purple keeps
    its two best stats, green one at most +2); named weapons under 6 are green.
  - Drop rate: a common foe's items (world, dungeon, elite, chief tiers) x0.2, except meat and creature materials (cooking,
    bring-quests and the smith need them). Bosses, world bosses, chests and quests unchanged.
  - Stats: gear stats x (1 + a(il-1) + b(il-1)^2): weapons a 0.0975, b 0.001795 (x13 at 60); armour a 0.06 (x4.5). A
    point's effect / (1 + 0.00334 (level-10)^1.874) past 10. Balanced on a warrior in gear of their level against a Rot
    Bear of their level: 5-6.5 s to fell it from 15 to 60.
  - Quest experience by band: one-off quests pay ~50% of a band's needs (60% for 1-5), scaled within x0.5..x1.5.
- **Alternatives considered:** a half-circle ring (-100 at six o'clock on the left; the owner's words fit both; a full turn
  shows small changes better); raising foes' growth instead of scaling a point's worth (changes every foe's numbers and
  the early game too); thinning meat with the rest (cooking would be rare); new stat kinds on weapons (crit, haste: would
  change the character sheet and combat more widely; bigger numbers on a steep curve were asked for).

## 2026-12-01 — Calm and fierce beasts; meat, cooking and food; the build bar in tabs; beds as homes; traders' badges (round 31)
- **Why:** owner (2026-12-01, 16:54): "pets put icons on the merchants describing their role, above their heads under quest
  marjer if applies. make aggressive enemies, that attack you and passive they only attack if provoked. add some new
  building things. categorise them on the side like wood stone misc ... a bed for a save spot where you can select to
  respawn after death [current place/home1/home2/home 3(max) ]". "pets" was read as "let's".
- **Decided:**
  - Calm (passive): mossback, bogback, craghorn, duskhorn, sporeback, stonetosser, plague boar, fungal brute, crystal
    elemental (grazers and brutes; 271 of 804 creature pockets). A hit provokes the beast and its pack for 45 s after the
    last hit. Every other foe stays aggressive. Yellow names for calm, red for aggressive.
  - Meat by kind of beast (beast, drake, chitin); cooking is instant at any fire within 3.5 m and cooks the whole stack;
    food heals 30% and gives one 10-minute buff at a time (eating another replaces it): -10% damage taken, +10% damage,
    +10% speed.
  - Building tabs Wood / Stone / Misc. A floor's top is the walls' top (2.6 m), so walls on a floor make a second storey;
    stairs take two squares and climb one storey; tiles follow the ground and are walked over (no steeper than 0.6 m
    across a square); crenellations only on a wall's top.
  - Beds: up to three, Home 1-3 in the order built. "Current place" = where you get up now (the nearest waystone you
    touched in this region). The automatic revive waits while the choice is open.
  - Traders' badges by role (weapons, armour, smith, tools, keeper); the quest mark goes above the badge.
- **Alternatives considered:** a fixed respawn at the last bed (the owner asked for a choice); cooking with a timer (the
  owner said "instantly"); calm beasts that never fight back (the owner said "only attack if provoked").

## 2026-12-01 — The regions' levels in a loop round the continent; the story re-ordered to follow it (round 30, part 2)
- **Why:** owner (2026-12-01, 00:54), on the proposal `claude/round-28-proposal.md` (its fifth decision: "Re-order the
  regions into a loop: yes, no, or later? (Tidemark would be 13-20, Brightwater 38-45.)"): "also add proposal 1,2,3,4
  and 5"; then (10:57) "do round 30". This replaces round 26's "Tidemark 20+, Brightwater 40+".
- **Decided:**
  - Levels: Dig Country 1-6, Hollow Vale 5-11, Reedmere 9-15, Drowned Coast 13-20, Thornwood 18-25, Bellkite Crags
    23-30, Greyspine 28-35, Ochre Wastes 33-40, Greening 38-45, Sunken Sands 43-50, Ashen Marches 48-55, Shattered Reach
    53-60. Everything in a region keeps its place in the region's range (a level two-thirds up stays two-thirds up).
  - The story: whole stretches move into the loop's order (the marsh, then home to the Caretaker, the Crown, the Crags,
    the mountain, the desert columns, Brightwater, the Sands, the Marches, the Rift). Only the six steps that hand you on
    to the next region change their giver and words; nothing else in the story is rewritten.
  - The paths' own lines (round 23) stay levels 12-30, ending in their weapon; three steps that would now send a level-22
    to 25 player into a level-33+ region go to the Bellkite Crags or the Thornwood instead; their last foes stay level 30.
  - Harmless creatures (birds, hares, fish) keep their low levels anywhere.
- **Alternatives considered:** keeping the story's old order and only moving levels (it would zigzag again); a loop the
  other way round (the marsh, Tidemark and the Crags are early in the story, so clockwise from the south fits it best);
  rewriting the story around the loop (more words changed than needed).

## 2026-12-01 — The map shows what you need, under a fog of war; water has shores and deep water you can't enter (round 30)
- **Why:** owner (2026-12-01, 10:57): "show on map cities, travel stones, dungeons and quests you already took, and where
  to go. put fog of war on the map, just let it peak through the map a bit without any points. water bodies have a shore
  deep whater inaccessible. Add ruins poking out here and there in the water bodies".
- **Decided:**
  - The map's picture is repainted from the land with no names or icons baked in (the old one had every name and level
    painted on it, so it could not hide anything or change). Names and marks are drawn live.
  - By default the Frontier's map shows towns, castles, waystones and dungeons (in land you have seen), your quests'
    goals and Where to go; the rest (camps, ruins, lairs, territories, quests on offer) behind "Show everything".
  - Fog of war over land you have not been within 140 m of; no marks under it, except your quests' goals and Where to go
    (a quest giver told you where; without them you could not follow a quest into new land). Region names and levels are
    always shown (they frame the map; levels coloured by how they fit you).
  - Water: a wading shore ~16 m wide, then deep water (~3.8 m) you can't enter, darker. Anything you need to reach counts
    as shore, so it is never in deep water and never cut off. Ruins stand only in deep water (looked at, not climbed).
- **Alternatives considered:** swimming (needs new animation and rules; the owner asked for "inaccessible"); hiding
  region names under the fog too (then Where to go's "head for the Thornwood" points into a blank); fog that hides your
  quests' goals (you could not follow a quest into new land).

## 2026-12-01 — A bar for each path (Fury, Focus, Arcana) that pays for abilities; hit-stop; stagger and finishers (round 29)
- **Why:** owner (2026-12-01, 04:13), from the combat ideas offered after "the combat also feels a bit meh. ideas?":
  "furry weight finishers sounds good what about rangers?"
- **Decided:**
  - Each path fills its own bar by fighting: a Warrior's Fury from hitting and being hit; a Ranger's Focus from hitting,
    more from 12 m or further, less when hit (it rewards keeping distance); a Mage's Arcana from hitting, most from
    crits. The ability buttons cost 0, 25, 40 and 70; the first gives some back. Abilities keep their cooldowns too.
  - Weight: a short hit-stop on the player's hits (ranged ordinary shots only on a crit, so fast bows don't stutter), a
    view kick on heavy hits, crit knockback on ordinary foes.
  - A foe at 25% or less (elites 15%) hit by a crit or an ability, or any hit under 10%, staggers 3 s; the player's
    ordinary hits hold off it so the finisher is the way to end it; F or the Finish button finishes it (heals 12%,
    +35 bar); bosses never stagger. Rangers: a slow-motion Deadeye shot; Mages: a shatter; Warriors: a leap and slam.
- **Alternatives considered:** one shared mana bar for all paths (less flavour); finishers that kill bosses (too
  strong); letting ordinary hits kill a staggered foe (the finisher would rarely matter); hit-stop on every ranged shot
  (stutters with fast bows).

## 2026-12-01 — The loop and gold: item levels, mounts, the forge to +9, taxes, the regions in a loop (round 28 on); the waystone's stone only at waystones (round 28a)
- **Why:** owner (2026-12-01, 00:41): "gameplay looop feels a bit stale, gold has almost no use. things are all over the
  place. please think of how to improve"; after the proposal (`claude/round-28-proposal.md` on the claude.ai project),
  00:54: "also add proposal 1,2,3,4 and 5. tax or no we need it. mounts use a few different ones, we need to think how to
  make it auto mount after running for a few pases out of combat so yhat its not annoying." And 00:47: "the item we use
  for travel stones, let it be only for that purpose. remive everywhere else."
- **Decided:**
  - **Item levels** on gear (the level of whatever gave it), better-or-worse arrows, a gear score, Heroic dungeons that ask
    for one.
  - **Mounts**, several kinds, at level 20 and 40; you mount by yourself after running a few seconds out of combat and get
    off when a fight starts (so there is no button to press).
  - **The smith to +9:** from +6 a step costs a lot of gold and a trophy and can fail; a failure loses the gold and the
    materials, never the item. Reforging bonus stats for gold.
  - **Taxes, all three:** repairs (gear wears, the smith mends it for gold), a fare at waystones, and paying to retrain
    talents (more each time). This changes round 24's "talents can be retrained only in a town" (still only in a town,
    now for gold).
  - **Shops** sell gear at their town's level; coins from foes and quests grow with level.
  - **The regions re-ordered into one loop** round the continent (the land stays; which levels live where changes), the
    story following it; a map that shows what fits your level; region chapters; town boards. Tidemark becomes a capital
    of about levels 13-20 and Brightwater about 38-45 (round 26 asked for 20+ and 40+; the owner said yes to the loop).
  - **Road events, Rift Trials** (a ticket bought with gold), new kinds of quest.
  - **The standing stone is only a waystone:** its 219 other copies became ruined pillars (209) or went (10, by villages).
- **Alternatives considered:** keeping travel and retraining free (the owner wants the gold sinks); leaving the regions'
  levels and only guiding better (the zigzag across the land stays); deleting the landmark rings outright (named places
  would stand empty); a riding button (the owner asked for mounting by itself).

## 2026-11-30 — Hair moved clear of the scalp in the model data; armour cut along its colour bands; a second finger's tap pressed by the page itself (Lab round 27c)
- **Why:** owner (2026-11-30, 18:43 and 22:49): "the chracters some look janky, clothes scale wrong, hair comes through
  hats. Can we do an update design pass for this too. also still pressing a healt pot or other stuff in the ui while
  walking forward still doesnt work".
- **Decided:**
  - The ten bodies' hair is fixed in the data once (`content/looks27.js`, original kept in `content/.orig/`), not
    pushed out each time a character is drawn: it costs nothing while playing.
  - Armour is cut along its colour bands so they are straight, at about 35% more triangles for a full set (worst about
    4,100; the test allows 4,300). To keep that down there are fewer bands (no tunic hem, no cloth collar, one steel seam,
    knee bands on steel only, plain gloves) and no bands on sleeves.
  - The belt goes round the waist only.
  - On touch screens the page presses a button itself when a second finger taps it (phones send no click then), and drops
    the phone's own click if one follows, so nothing happens twice. The stick and the target-clear button are left out.
- **Alternatives considered:** smoothing the helmet's shape (it made wide gold rims); bands as a texture (the low-poly
  look has no textures on clothes); shrinking the hair on every draw; making the potion slots react to "pointerdown"
  (that would fire at the start of a scroll or drag, and only for those buttons, not the menu or the bag).

## 2026-11-30 — A proposed name and logo (Wakelands), one gilt look for the interface, the fonts inside the page, an Android app of the Lab (Lab round 27)
- **Why:** owner (2026-11-30): "ok ui pass. rejig stuff to look more high end. loading screen needs to be a nice map and
  animqtion,we need a game name and a logo. ispired from new games wow combined with mu qnd gta?. also give me an apk for
  this".
- **Decided:**
  - **Name, proposed:** WAKELANDS, with the world overview's "The Returning Kingdom" as its subtitle. The repo, the
    folders and the code keep "RPGx" (a rename of those is a separate, later step). The page is called "Wakelands Lab".
  - **Look:** one gilt frame with faceted corners for every window, gold bevel buttons, a dark ribbon for messages, big
    centred titles for regions, capitals and finished quests; titles in Cinzel, the rest in Barlow Semi Condensed. The
    facets tie the gold to the game's low-poly look.
  - **Fonts and pictures inside the page** (no font server): the app has no network, and the page then looks the same
    everywhere.
  - **Loading screen:** a map painted from the land itself (not a hand-drawn picture), so it follows the world as it
    changes; run `art/make_vista.py` again after the land changes.
  - **Android app:** a WebView showing the offline page, built with apktool and smali (the Android SDK cannot be fetched
    here) and signed with uber-apk-signer's fixed debug key, so builds install over each other and keep the saves.
    Package `com.wakelands.lab`. Not for a store: that needs a real key, made then and kept out of git.
- **Alternatives considered:** other names (Realmwake, Ancients' Wake, The Returning Kingdom alone); a hand-lettered
  faceted wordmark (the font gives cleaner letters; the facets went into the frames instead); the existing world-map
  picture for the loading screen (its small labels and icons are busy at that size); Capacitor or Bubblewrap for the app
  (both need the Android SDK); a random signing key kept only here (it would be lost with the workspace, and the next
  build could not install over the last).

## 2026-11-30 — The main story to step 30; the hidden meter moved by choices; two capitals; the Ancients and nine creature packs in the world (Lab round 26)
- **Why:** owner (2026-11-30): "quests need some urgency to them. the main story line. build more of ghe story into the
  main questline. create a capital city from one of the lvl 20+ settlements. and ond from a lvl 40 +. Think stormwind
  and/or dalaran ... story quest need better highloght like a sparkle or star ... the way you resolve some of the quests
  should 8nfluence the hidden meter we spoke about"; with the Ancients' models: "scatter them out in small hidden groups
  or alone. some give quests, some dont do anything some attack"; with nine creature packs: "mix and match. replace some
  of the current repetitive ones ... use the best looking ones".
- **Decided (all story content is proposed lore, not canon):**
  - The main story goes on from step 15 to step 30 (levels 26 to 58) through the six later regions and both capitals,
    in the world overview's order: the Ancients are people and are waking (a caretaker woke first: the overview's
    "frontier excavators awaken a caretaker"); a memory of three great ones and something without a shape between them;
    the thing speaking to anyone who hates; a plan to burn the sleepers; the door under the Sealed Rift. No character
    names the Formless or the Worldbound; only the last ending card's narration says "the Formless".
  - The hidden meter (one number, -100 to 100, in `story.js`, the world-state home) starts at 0 and leans to the fall
    there: the overview calls the World Destroyer "the near-default". Choices at the end of 13 main steps and the Ancients'
    four quests move it. **Proposed thresholds** for the overview's open question: refusing at the last step needs +25
    (below it the refusal shows but cannot be chosen); the good ending needs +60 at the end. A kind choice at every step
    reaches about +97; only the smallest kind choice at each, about +49 (the middle ending); the middle of each, about +21
    (the fall). The ending is a card for now.
  - Tidemark (the Drowned Coast, 26-33) is the Crown's harbour capital, seat of the Regent; Brightwater (the Greening,
    40-48) is the Spire City of the Conclave of magisters. Both keep their old place ids, traders and quest givers.
  - The Ancients stand in 39 hidden spots: asleep and silent in the first regions (wonder before unease), talking from
    the Ochre Wastes on, 35 that fight, four who give a quest. The raid-boss models are kept but not placed until the
    owner says where.
  - 41 of the nine packs' models become creatures; half of the beast territories past the Dig Country (31) go over to the
    region's families (their plan already said "the region's own pack hunters"), and up to half of the other
    same-everywhere packs; the Dig Country stays as it was so the start is unchanged; a quest's kind keeps six packs.
  - Urgency: a line of what is at stake under each step in the tracker, runners between steps, and tremors from step 16
    on that come more often and harder as the story goes on.
- **Alternatives considered:** a visible meter (the owner called it hidden); thresholds that make the middle ending the
  default (against the overview); replacing every repetitive beast (the starting land would change under old saves, and
  quests ask for those kinds); new capitals built away from the towns (the owner asked to make one from a settlement);
  timers that fail a quest if you are slow (urgency that punishes is a bigger change; asked for later if wanted).

## 2026-11-30 — Climbable castle keeps; a mountain opening of teaching quests; a battery saver for phones (Lab round 25)
- **Why:** owner (2026-11-30): "make castles accessible 2 3 storues chest inside defended by a boss add story elements
  that start the story. your first quest is up a mountain after an accident. you slowly learn from quests the state of
  the world. the first quests teach you basics" and the target's X on a phone; then "the phone gets very hot do an
  optimisation check and test. Also do a bug test and fix."
- **Decided:**
  - Each castle's keep is a walkable tower of three levels (ground, first floor, open top) with stone stairs along the
    walls; its lord is always on the top (no longer only while the second step is under way) and keeps a chest locked
    until it falls (the chest rolls blue armour for your path when opened; it refills like other chests).
  - A new game starts by an overturned wagon at the foot of the hill east of the dig camp; the carter's four quests each
    teach one thing and tell a little of the frontier, then hand over to Teren Vosk and the main story. Teren's first
    quest stays open to everyone (old saves are not sent back to the mountain). The opening's people, places and lines
    are **proposed lore**; nobody in them knows anything of the Formless or the Worldbound.
  - The wreck stands where the slope levels out and the beacon on the shoulder above (36 m up): levelling ground on the
    slope itself would have made the climb above it too steep to walk.
  - Power setting: phones start on Battery saver (30 frames a second, fewer pixels, no edge smoothing, smaller shadows);
    computers on Smooth (60, not more on fast screens); Most for no cap.
- **Alternatives considered:** a roofed top floor for the lord (the camera and a boss fight are cramped under a roof); a
  ladder or hatch (a stair works for every body and every control); starting the game in the dig camp with the wagon
  as a side quest (the owner asked for the first quest up a mountain); lowering the frame rate on every device (a
  computer stays smooth by default).

## 2026-11-30 — Limited potion stock, town-only retraining, 12 waystones, the arena as a quest, castles, dungeon looks (Lab round 24)
- **Why:** owner (2026-11-30): "too many potions. sellers sell 2 with a recharge timer. drop lesd health pot by 30%." and
  "talents can only be retrained in a town. too many waystones evertywhere. make vilages a bit better, more detail. make
  the arena a quest with a cooldown. add castles here and there. accessible with enenies snd or quests. revamp the way
  dungeons look and feel. too monotonous".
- **Decided:**
  - Potions: 2 of each kind per trader; each one bought comes back 5 minutes (clock time) after it was bought, kept in the
    save. Healing Draught loot chances ×0.7 everywhere; chests and quest rewards unchanged.
  - Retraining talents: in a town, a settled camp or the dig camp only.
  - Waystones: one a region (12): the dig camp, each region's main town, else its single camp or pass stone.
  - The arena: a repeatable quest (Brask Ironvoice), 20 minutes of play between goes; fighters at your level; reward grows
    with your level. The gate only opens while the quest is under way.
  - Castles: seven, from the existing wall, tower, arch and house pieces, on levelled pads, garrisoned by the region's band
    (a camp), with a two-step quest (8 of the band, then the lord as a quest boss) and a blue weapon reward.
  - Dungeons: the revamp is of look and contents (colours, light, per-chamber features, coloured glows); the room plans stay.
  - Fix: the round 23 bands and person bosses get loot tables (they had none).
- **Alternatives considered:** a potion cap per day (harder to read than a stock and a timer); removing waystones by distance
  (left some regions with none); new dungeon layouts (needs the lost layout generator; a later round); walkable castle
  walls (needs stairs and ledges on every wall).

## 2026-11-30 — Path quest lines, unique characters, new bands and beasts, a hollow watchtower (Lab round 23)
- **Why:** owner (2026-11-30): "add an npc that gives a special quest for each class, different npc for each, ranger a
  ranger, mage the priest etc the quest reward is an epic weapon. quest needs to be long followup. make it somewhat hard.
  create unique characters throughout the map that have special quests or need to be defeated like a boss after a quest.
  Add more enemy varriety. make building materials cost half the price", "make the tower in the city be accesible through
  the door too. maybe make it bigger", and (02:54) level marks on foes with a skull 10 levels up, the item details beside
  the bag, easier taking down of built things.
- **Decided:**
  - One line per path (Warrior, Ranger, Mage), seven steps, levels 12 to 30, open from level 10 to that path only; a
    second person in another town at step six; a boss of its own at the end; the reward an epic (purple) named weapon with
    its own hit effect. Quests gain `path` and `min_level`; a new goal `slay` (a named boss).
  - Unique characters: six people out in the land, two-step lines, a boss each. Quest bosses are world-boss spots that only
    come out while their quest is under way, so they do not stand in the way of others.
  - New foes are made from existing ones (bands from Mirewater, Slagborn and Sandscar; beasts from Thornhound, Mossback and
    Craghorn) with new names, colours, sizes and strength, and put into about half the camps and packs of their regions.
  - The dig camp's watchtower (the "tower in the city": a door was painted on it, its ramp went round the outside) is 1.5x
    bigger and hollow, with a stair inside. Its shape and boxes are made by `content/tower23.js` from the old shape.
  - `sim.js`: in each collision pass, floors first, then walls (floors of several boxes pushed you sideways at their seams).
  - A level mark is a coloured chip; 10+ levels above you, a skull. Building costs halved, rounded up.
  - New content is written by scripts in `tools/web_preview/content/` that can be run again (the lost generators are not
    rebuilt; these are small and specific).
- **Alternatives considered:** brand-new models for the new foes (needs the lost model generator); a ladder in the tower
  (a stair is walkable by every body and needs no new controls); a separate tower in a town (the owner's "door too" fits
  the dig camp's tower, which already had its outside ramp).

## 2026-11-30 — Plain clothes under no armour; respawns a third quicker; shadows only near you (Lab round 22)
- **Why:** owner (2026-11-29): "respawn mobs that died after a while. if already implemented respawn faster a bit. do a
  general art direction pass se whsts missing optimise update details".
- **Decided:**
  - An empty chest, legs or boots slot shows plain clothes (`app.js` `withPlainClothes`): docs/VISUAL_STYLE.md asks for
    practical frontier clothing; characters in their underwear broke it. A look only: no armour value, no item.
  - Respawns: creatures 300/360 s to 200/240 s, Shardling 600 to 400, Shardmantis 900 to 600, bandits 420 to 280; bosses
    unchanged (round 14b had slowed them on the owner's word, "slower respawn time but exists"; now a third back).
  - The land's trees and rocks cast shadows only within 36 m (30 on a phone): the shadow box is 32 m across.
- **Alternatives considered:** giving new characters the cloth armour set (changes the bag and the stats); far trees as
  picture cards (the Frontier's trees have none, and making them needs the lost generator).

## 2026-11-30 — Carry on from the Lab recovered from its published page; push every round
- **Why:** the old workspace was replaced on 2026-11-29 and nothing since 2026-10-15 had been pushed. The owner has no
  copy to restore from and said (2026-11-30): "dont care for the map to be same :) as long as we hit major markers and
  content".
- **Decided:**
  - The Lab recovered from its published page (version 35) is the game from now on. Its scripts, page and data are split
    back into `tools/web_preview/`; `build.py` puts them together again and gives the same page.
  - The lost Python generators are not rebuilt for now: the world, combat and item data are edited directly in
    `combat_data.json` and `data/*.json`.
  - Owner (2026-11-30): yes to pushing the work to GitHub at the end of every round, on its own branch, not `main`.
- **Alternatives considered:** looking for a copy on the owner's computer (the owner chose to go on without it); rebuilding
  the generators first (weeks of work for no change the owner can see).
