# Session 2026-12-08 — Lab round 38: the rift's look, bosses with kits of their own, Old Greyhorn's herd, meals side by side

Owner (2026-12-08): "rift portals look bad glitchy , gibe bosses some different abilities . old grayhorn sometimes doesent
attack you and when he summons help, they are 2 far. should be in combat alrready. multiplet type of food can be used at
the same time".

Lab version 59, app 43.

## What changed
### The rift (`app.js` `makeRiftProp`)
- Was: a flat disc, a flat glow and rings in the same plane (they fought for depth: stripes that crawled), and seen edge
  on it was a sliver. Now: sprites that always face the camera and never write depth, in a fixed order: a glow, the
  tear (`riftTextures`: a jagged lens, dark violet with a light at its heart), two swirls turning against each other
  (additive), a bright ragged edge; seven dark shards orbit on a tilted ring; 26 motes are drawn into the heart. It fades
  with the camera within ~1.6–4 times its size. `g.userData.tick(dt)` animates it: the road event's rift, the trial's,
  and the gates' within 90 m (`updateGateRifts`).

### Bosses (`bossfight.js`, `content/r38.js`)
- New moves (all numbers data, all shown first):

  | Move | What it does | What to do |
  |---|---|---|
  | blink | vanishes (a puff), a ring shows behind you, it strikes out of it (`count` times) | move when the ring shows |
  | guard | shield up `time` s, turning slowly (`turn` °/s), walking in; blows from in front (`arc`) land `taken`; then a `bash` (a cone) | get round behind it |
  | snare | rings fall on you; caught: held `hold` s at `slow` of your pace | step out of the ring |
  | traps | `count` snap traps round you (at most `most`), armed after `arm` s, gone after `life` s | walk round them |
  | mend | heals `heal` of its health over `time` s (below `below`) | hurt it `breaks` of its health, or stun it: it reels |
  | tether | drains `dps` and heals `leech` a tick while you are within `range` | get away: it snaps and it staggers |
  | quake | a row of bursts runs at you, `step` m apart, `gap` s apart; `rows` fan out; a row hits you once | step to the side |
  | cone `count` | a flurry, each blow aimed afresh | step out between them |
  | line `trail` | the charge leaves burning ground | keep off its path |
- `taken(src, opts)`: combat.js passes who hit it and how (`takenMultiplier(src, opts)`), for the shield; burning and
  bleeding are not blocked. `status()`: Vanished, Shield up: strike from behind, Mending: hit it hard!, Draining you: get
  away!, Reeling. `_coneStrike` (one blow of a wedge) shared by cones and the bash. Hazards can `snare`, knock back, and
  belong to a `group` (one hit per row). Resets and falls clear traps and the vanish.
- `content/r38.js` (after `round23.js` and `castles24.js`, which write these bosses afresh): the kits of Garrow, Hask
  Ravel, Morrow Vane, Corran Vell, Merek Saltjaw, Kell Brine, the seven castle lords (Mother Grieve, Corvin Snare, Vashka
  Redscar, Ogrin Slagjaw, Black Esk, the Rootwarden, Captain Roak), Grizzlemane, Old Ironhorn and the Ash-Mother; phase
  hints; start lines for the lords; the three copied beasts' words their own; the Ash-Mother's Ashhounds. Mother Grieve's
  second phase is a ward of three grave markers (`shadeanchor` pylons). The lords' moves fit a 6.5 m keep top.
- The page: `handleBossEvent` for blink, strike, guard, guard_down, blocked, flurry, mend, mend_broken, mended, tether,
  tether_snap, snared, trap; `looks38` (each fight's shield, beads, glow), `puff`, `addTrap38` (iron jaws or bramble,
  glinting red when armed), the net round you (`updateNet38`); a vanished boss is not drawn; your pace while held
  (`player.speedScale`). Sounds: whoosh, clang, snap, drain. Icons (`icons.js`): shield, mend, tether, vanish; their
  tag colours (`page.html`). FX colours ash and mend.

### Old Greyhorn (`wildlife.js`)
- He notices you within `notice` of himself, not only of his hollow's middle.
- His herd: `herdSpot` puts each Crag Horn 7 m from you on your left or right (at ±(1.75 + 0.25k) rad from him to you),
  inside his hollow (`arena` − 2), each `struck` (combat.js `stays()`): it keeps after you while he fights, past a Crag
  Horn's own leash (22 m; they turned home before he did); his reset takes them away. `summon()` sets `force` on a
  creature called up against a target, so a passive kind (Crag Horns) fights at once.
- Homing back to his hollow starts well over its edge (`arena` + 4) and stops with you in his reach.

### Meals (`inventory.js`, `app.js`)
- `buffs.meals` by kind: `meal(effect)`, `fedBy`, `fedMeals(time, effect?)`, `meals(time)` (latest first). Each kind adds
  up to `food_stack` (5) on its own; all five kinds work at once. The buff row shows each; the save keeps each (`meals:
  [{id, left, n}]`; an old save's `fed` still loads). The eating toast says how many work at once. Each meal's text: "Works
  alongside your other meals."

### Lab → Travel → Bosses' new abilities, Old Greyhorn, meals (round 38)
- A boss picker (the 16), Fight it (`labOpen38` lets a quest's boss out), Next phase, its moves as chips (pick one: it does
  that next); Old Greyhorn: his herd call (in his hollow, he wakes at 59%); Eat one of each meal.
- Hooks: `kit38`, `goBoss38`, `boss38`, `force38`, `phase38`, `held38`, `grey38`, `puffs38`, `sturdy38` (a check's player
  hit for next to nothing), `resave38`, `rift38`.

## Tests
- `tests/round38.js`: Greyhorn notices you near him; his herd beside you (7 m), inside his hollow, hostile, fighting, and
  still after you at 30 m (gone with him when he resets); he
  stays to fight a step over his edge; a summoned passive creature fights, one in the land stays calm; meals: five kinds
  at once, each working, the same again adding, wearing off; the sixteen kits: none alike, four kinds or more each with a
  newer one, hints, the lords' moves fit their keep, the beasts' own words; each new move one by one (blink, guard front
  and back, mend left alone / broken by a hit / by a stun, tether drains and snaps, quake rows hit once and miss when you
  step aside, snare holds and misses, traps arm and spring and go on a reset, a flurry of three, a burning trail); every
  kit fought through 150 s uses every move and never throws.
- `tests/round31.js`, `round32.js`, `round34.js`: meals side by side now.
- `check_round38.py` (desk, phone): one of each meal shown and kept through a save; the rift (nothing writes depth, no
  discs, bright from afar, fading close); Corran vanishes (not drawn) and comes back; the Lab lists his moves; Captain
  Roak's shield on his keep; Hask's traps drawn and his bola holding you (a net, slowed); Merek's mending glow; Mother
  Grieve's grip (beads); Garrow's fault line; Old Greyhorn's herd beside you in the fight; no problems, no page errors.

## For the owner to test
- Walk up to a rift gate and round it (Lab → Travel → Rift Trials → Go to Millford's rift gate).
- Lab → Travel → Bosses' new abilities: pick a boss, Fight it; pick its moves one by one; Next phase for the rest.
- Old Greyhorn: his herd call. Eat one of each meal.
