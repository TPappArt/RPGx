# Session 2026-12-13 — Lab round 39: the parry, falls that hurt, things that open over time, the Lab out of sight

Owner (2026-12-13): "at the moment its kind of 8gnorable. how do we make ot more entertaining" ("the game it self"). I
answered: fights play themselves, nothing is at stake, the story stays in the background, everything is open at once;
and proposed a fun pass (fights that need you, a first 15 minutes that grabs you, a world that visibly changes, things
that open over time). Owner: "fyi i never use the lab, you can take it out. Add a world that chamges visibly. add fall
damagr, Lets makr it start in the middle of a disaster like you mentioned. unlock things over time too. add the parry
too". Split in two: this round the parry, falls, unlocks and the Lab; round 40 the disaster start and the changing world.

Lab version 60, app 44.

## What changed
### The parry (`combat.js`, `bossfight.js`, `app.js`, `page.html`, combat_data.json `parry`)
- `cw.parry(c)`: `parryUntil` (window × the difficulty's warning), `parryReadyAt` (cooldown). `cw.parrying(c)`.
  `cw.parried(c, from, how)`: ready again at once, `riposteUntil`, the swing timer cut to 0.15 s (strike back now),
  `parries`, the bar `gain(fill)`, the foe stunned (`stun`, a boss `boss_stun`) and pushed back, `parriedAt`; event
  `parry` {how: blow, shot, boss, charge}.
- Where it bites: `_land` (a melee blow); `_stepProjectiles` (a shot turns round: its owner is you, it homes on the
  shooter, `reflect` times the damage, kind `parry`); `bossfight.js` `_coneStrike` (wedges, flurries, the shield bash);
  `_line` (a charge: the boss `_impact`s as on a wall). `dealDamage`: the riposte (×`riposte`, once; not burning or
  bleeding); the damage event carries `riposte`.
- The page: E (Q alone dashes now), a right click, the PARRY button (`.tbtn.parry`, left of TARGET), RB (sprint: L3).
  `incoming()`: a foe's melee swing at you within `cue` s of landing, a boss's wedge/bash/charge, a shot coming at you;
  `updateParry38`: a gold star (`starTexture`) over each (on the shot itself), a ting once a swing (`sound.cue`); your
  shield (a gold arc) while you parry, flashing on a parry. `onParry`: hit-stop, a clang and a chime (`sound.parry`),
  sparks, a ring, "Parried!" / "Deflected!"; "Riposte!" on the hit after. Controls page and the phone help say so.

### Falls and being knocked out (`app.js`, `combat.js` `hurt`, combat_data.json `fall`)
- `updateFall`: the highest point since you left the ground (`fallTop`; cleared by a teleport, a revive, the water);
  landing more than `safe` (6) m lower: `per_m` (0.07) of your health a metre past it, through `cw.hurt` (no armour, no
  ward; can knock you out, nobody did it). "Fall: 12 m". Water: nothing ("Splash").
- `knockedOutCost()` on your death: the healer's `fee` (5% of your coins, at most `fee_cap_per_level` 40 a level), your
  meals cleared; the toast says each, with round 28's wear.

### Things open over time (`app.js`, combat_data.json `unlocks`, `start.held_back`)
- `unlocked(id)`: your level, or the flag `unlock:<id>` (a quest can open one early); `notYet(id)`: "<What> opens at
  level N (you are M)". Gates: `startGather` (tools; crops by hand stay open), cooking (`cookAll`, the bag by a fire),
  `setBuild`, `enterDen` (and Heroic), `openGate` (Rift Trials). Mounts (20) and Heroic's gear rule were already there:
  their cards only.
- `unlocksAt(level)` on each level-up: sets the flag, gives `gives` (the axe and pickaxe at 2, the hammer at 6), queues
  the card (`#unlock`: "New", the title, how, "Next: ... at level N"), one after another after the level-up banner.
- A new game removes `start.held_back` from the starting bag. `unlockGate` is off with the Lab's tools (#test, #lab) so
  the older checks keep their kits; `gate39(true)` turns it on.

### The Lab out of sight (`app.js` `LAB`, `page.html`)
- `LAB` = `#test` or `#lab` in the address, unless `nolab`. Without it: `#app.no-lab` hides `.lab-only` (the menu's Lab
  label, Weapons, Travel, Tune; the L/T line on the Controls page) and their panes; L, V, T do nothing; a menu page
  asked for one of them opens Game. The menu button's title and the title screen no longer mention the Lab.

### Content and hooks
- `content/r39.js` (after `r38.js`): `parry`, `fall`, `unlocks`, `start.held_back`. Safe to run again.
- Hooks: `parry39`, `parried39`, `fallFrom39`, `fall39`, `gate39`, `unlocked39`, `unlocksAt39`, `lab39`, `coins39`.

## Tests
- `tests/round39.js`: the numbers; a blow parried (nothing lands, the foe reels, the riposte doubles once, the bar fills,
  parry again a moment later); a miss waits; pressed too early the blow lands; a shot flies back and hits its shooter; a
  boss's wedge parried; a boss's charge into a parry reels it; `hurt` ignores armour and wards and can knock you out; the
  fall curve; the fee; the unlocks in order, each tool held back comes with one, dungeons open by the first dungeon.
- `check_round39.py` (desk, phone): as a player sees it (`#test&nolab`): no Lab in the menu, T does nothing, no tools at
  the start, the gates closed at level 1, B says when, the Building card at 6 (and Rift Trials next) and the hammer;
  then (`#test`): the gold star and a parry by E or PARRY; falls of 4 m (nothing) and 12 m (about 42%); a 40 m fall
  knocks you out: the healer's fee, the meals gone; no problems, no page errors.

## For the owner to test
- Start a new character: no axe, pickaxe or hammer; at level 2 a "New: Gathering" card and the tools, at 6 Building.
- Fight anything: when the gold star flashes over a foe, press E (or right-click; PARRY on the phone).
- Jump off something high: past 6 m it hurts; into water it does not.
