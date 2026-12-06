# Session 2026-12-06 — Lab round 36: Rift Trials; quests to defend, hold, chase and rescue

Owner (2026-12-06, 20:27): "continue". Round 28's plan (said yes to on 2026-12-01) had two parts left: "Fewer 'defeat 10'
quests ... New kinds of quest: defend a camp from waves; hold a point; chase a thief; a timed rescue" and "Rift Trials
(MU's Blood Castle and Devil Square): in each capital, a ticket bought with gold opens a timed event at your level:
waves, then a boss, with item-level loot ... the repeatable fight in place of the arena's 20-minute wait".

Lab version 57, app 41.

## What changed
### The rules (`trials.js`, new; node-testable)
- `ticket(L)`, `payOf(L, used)` (coins, experience share, pieces, colour floor; `fast` under par), `waveFoes(i)`,
  `TrialRun` (countdown, wave, break, won, failed; `tick(dt, alive, dead)` pushes `events`; the clock runs from the first
  wave), `clock(s)`.
- The new quest kinds: `defendWave(i)`, `holdStep(held, dt, inside, need)`, `holdDue(t)`, `thiefSpeed(t)`,
  `fleeDir(ax, az, px, pz, ok)` (away from you, turning round water and walls), `rescueLeft(t)`.

### The data (`content/r36.js`, new)
- `rift_trials`: origin [9000, 0, 6000] (off the land, 600+ m from every dungeon), r 22, arrive / rift / exit, ticket,
  time 300, par 180, countdown 8, break 6, heal 0.25, the five waves, the boss's name, the pay, the lines on the loading
  screen; loot table `rift_trial` (a `steel` set piece, which `setFor` turns into your path's set; a weapon of your path;
  draughts).
- `world.rift_gates`: by the notice board in Millford, Tidemark, Brightwater (dry, flat, clear of buildings, people,
  nodes, waystones, roads).
- `quest_tasks`: start 32, away 80; defend, hold, chase, rescue numbers.
- 16 quests: `goal` {kind, spot `q36_<id>`, count, label, area, foes {faction|species}, person, item, props, fire};
  name, `where` and words (offer, accepted, active, ready; caught, freed, late) rewritten; `old_goal` kept (a run again
  starts from it). Their spots: a search round the giver (170-560 m, then looser: steeper ground, nearer creatures) in
  the quest's region, out of towns (r + 45), camps (r + 45), creature pockets, world bosses, hostile territories' inner
  70%, waystones, nodes, other spots; a chase's with room to run.
- `music35.js`: a `trial` piece (A phrygian, 132, driving low strings, horn and brass, great drums), gain 1.1.

### The page (`app.js`)
- The gates: an `arch` with a small rift in it, two foot colliders; `gateNear`; G opens its card (`openGate`): price,
  pay, your record; "Buy a ticket and step through".
- The trial: `buildTrialGround` (a 40-sided floor of rings with a violet vein, the rock under it into the void, columns,
  braziers, glyph stones, the big rift, the way-back portal, a slab to stand on (off the land there is no ground), a
  ring of 24 wall blocks), `setTrialLook` (violet fog and sky, the torch and a rift light), `startTrial`,
  `spawnTrialWave` (creatures through `wilds.summon`, Riftsworn through `cw.spawn`; elites, the Gatebreaker a chief;
  all `struck`), `updateTrial`, `winTrial` (coins, experience, the chest with `floor`), `leaveTrial` (back to the gate;
  out of time: on its own after 6 s; won: into the portal), the bar at the top (`trialBanner`), the minimap's name.
  Falling: the revive takes you out; a bed: out first. A save in a trial is by its gate (`gameSnapshot`); `trials`
  (tried, won, best) in the save. No road events, no mounting in a trial.
- The new quests: `updateTasks` (every 0.5 s: an active quest of the new kinds within 100 m of its spot, 110 for a
  rescue, starts), `startTask` (props, the ring, the person, the clock), `taskFoes` (the faction's cutthroat, archer and
  brute, or the species' pack; a rescue's guards wait until you come near or hit one), `thiefController`, `tickTask`
  (each kind), `freeCaptive` (G: `tfree`), `winTask`, `failTask` (restart; a thief or a captive back after a while),
  `endTask`, `taskBanner`; the tracker shows a rescue's clock.
- `inventory.js`: `rollLoot(..., {floor})` sets the lowest colour of the dice.
- `quests.js`: `progressTo(id, n, quiet)`, `restart(id)`, `isTask(id)`; a loaded game starts them afresh.
- `world.js`: `targetOf` points at a new quest's spot. `icons.js`: goal icons defend (a shield), hold (a banner over a
  ring), chase (a bag on the run), rescue (a broken chain), trial (the rift).
- `music.js`: `pickTheme` plays `trial` in a trial (its boss: `boss`).
- Lab → Travel → Rift Trials and new kinds of quest; hooks `gates`, `gateFront`, `reachKind`, `startTrial`,
  `trialState`, `trialStats`, `killTrialFoes`, `trialClock`, `toTrialExit`, `trialChest`, `leaveTrial`, `takeTask`,
  `taskState`, `killTaskFoes`, `taskClock`, `taskHeld`, `finishTask`, `questState`, `coins`, `topBanner`.

## Found on the way
- Off the land there is no ground: the first try had you fall through the trial's floor and be put back at the start
  (the dig camp), the fight going on 9 km away. A slab under the floor fixed it; `check_round36.py` checks you stand on
  the floor until the trial is won.

## Tests
- `tests/round36.js`: the gates; the waves' foes exist; the floor off the land; the ticket and the pay; a run (countdown,
  waves, breaks, won; out of time; a fall); the chest's colours (blue floor, green floor, no blue under 6); the 16 quests
  (four of each, nine regions, their spots, foes, people, words, counts); the map's marker; the quest log (defend
  progress, ready, hand in; hold quiet; restart; a load); holding, the thief, fleeing, the rescue clock; the music.
- `check_round36.py` (desk and phone): the gates; the card (not enough coins); a ticket; five waves, the Gatebreaker, the
  music, the chest, the record, the way back; out of time; defend (3, 4, 5); hold (fills, drains, done); chase (bolts,
  caught); rescue (clock, guards, too late, freed); the tracker; no problems, no page errors.

## For the owner to test
Lab → Travel → Rift Trials and new kinds of quest. Go to Millford's rift gate, press G, buy a ticket (or Start a trial:
free) and fight the five waves; try for under 3 minutes. Then pick a quest of each kind, Take it and go there, and walk
up: defend Tam's pens, stand in the beacon's ring, run down the Sandscar runner (sprint), free Pell before the clock runs
out.
