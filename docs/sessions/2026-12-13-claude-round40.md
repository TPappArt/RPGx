# Session 2026-12-13 — Lab round 40: the game starts in a disaster; a world that changes as you play

Owner (2026-12-13): "Add a world that chamges visibly ... Lets makr it start in the middle of a disaster like you
mentioned" (the second half of the request split over rounds 39 and 40).

Lab version 61, app 45.

## What changed
### The disaster (`app.js`, combat_data.json `opening.disaster`, `content/r40.js`)
- `startGame`: a new game (not with the Lab's tools: `disasterOn`, or `disaster40(true)`) shows the disaster's card
  (`showOpening`, without the Controls page over it) and calls `startDisaster()`: on the shoulder east of the beacon
  (a flat pad, tag `o40`), the wagon (`roadGeo('wagon')`), Oswin and Lissa (`eventPerson`); `respawnPoint` there.
- `updateDisaster(dt)`, stage by stage: `calm` (4 s); `quake` (10 s: the view shakes, `tremorLeft`; a rock every
  1.15 s round you, a telegraph ring and a falling-rocks fx 1.3 s before it lands; 8% of your health through `cw.hurt`
  if you stand in it; at 4.5 s the wagon slides over the edge, the people go); `tear` (`makeRiftProp` grows over 1.5 s,
  `moodBoost` = `mood.rift`); `hounds` (`spawnRiftHounds`: three level-1 thornhounds through `wilds.summon`, struck, a
  violet glow `updateAuras`; the parry line once a gold star shows, the touch line on a phone); `boss` (the world boss
  `o40_riftborn`, `opening: true`: `worldBosses.allow` lets it out only now); `closed` (`disasterBossDown` on its
  `world_boss down` event: the rift shrinks, the mood eases); `done` (the beacon quest `o25_1` accepted, flag
  `disaster:done`, the props gone, saved).
- `updateTremors` waits while it runs; `landRespawn` gives the shoulder while it runs; places found on the way say
  nothing (their toasts would bury the disaster's lines).
- The Riftborn (`bosses.o40_riftborn`, a clone of `riftsworn_brute` in violet): level 2, 900 health. Phase 1: Rift
  Cleave (a cone, 40), Lurching Charge (a line, 45), Rift Pulse (a ring, 50). Phase 2 at half: Rift Step (a blink
  behind you, 45), Rift Cleaves (two cones, 34 each), Rift Pulse.

### Rifts across the land (`app.js`, `world.scars`, `scar`)
- `r40.js` places one a region: open, dry, flat ground, toward the middle, clear of towns, camps, castles, dungeons,
  territories, beast pockets, waystones and world bosses. `opens_at` = the main steps whose level is under the region's
  first level (at least 1).
- `scarState(s)`: closed (flag `scar:<id>`), open (main steps done ≥ `opens_at`, less `sooner` when morale is below
  `low`; or `scarForce`), else dormant. `updateScars`: the "a rift has opened in" toast once (flag `scar_seen:`); the
  look within 260 m (open: the tear 1.5× and dark crystals; closed: pale crystals and flowers); the guards (`scar.guards`
  by level, the first an elite) within `near` (55 m); all beaten within 45 m: `closeScar` (the flag, coins, XP, puffs,
  the toast, saved). The world map marks them.

### The mood (`story.js` `mood`, `app.js` `updateMood`, combat_data.json `mood`)
- `STY.mood(steps, total, meter, M)`: dread = progress × `story` + (morale below 0) × `fall`, less hope; hope = morale
  over `hope_from`. `updateMood` eases toward it (or `moodOverride`, or `moodBoost` in the disaster): the fog's colour
  and distance, the sky's tint, the hemisphere light, the sun's colour and strength (`sunMood` in `updateClouds`); ash
  (`updateAsh`, 420 points round the camera) past `ash`. Not in a dungeon or a Rift Trial.

### Towns (`app.js` `TOWNS40`, `townState`, `buildTown`, `updateTowns`)
- saved (flag `chapter:<area>`): banner poles with cloth and lantern strings; threat (dread over 0.22, or six main steps
  done): crossed-stake barricades and smoke; else nothing. Built within 230 m; "<Town> celebrates" when it turns saved.

### Content and hooks
- `content/r40.js` (after `opening25.js`, `round23.js`, `castles24.js`, `r36.js`). Safe to run again.
- Hooks: `disaster40`, `dis40`, `killDis40`, `mood40(dread, hope)` (null: back to the story's), `scars40`,
  `scarOpen40`, `scarGuardsKill40`, `towns40`, `chapter40(area, on)`.

## Tests
- `tests/round40.js` (27): the disaster's places on land and flat, the wagon's edge a drop, the hounds, the world boss
  out only in the disaster, the Riftborn's kit in a headless fight (every move used, its heaviest blow a seventh of a new
  character's health), a scar a region on dry flat ground clear of places and in order, the mood's numbers.
- `check_round40.py` (desk, phone): as a player (`#test&nolab`): the card, nothing over it; by the wagon with Oswin and
  Lissa; the quake (shake, rocks); the wagon gone; the rift; the sky dark, ash; three glowing hounds; up again on the
  shoulder if knocked out; the parry line; the Riftborn and its bar; down: the rift shut, the beacon quest, the sky
  clear; then (`#test`): a rift opens, its guards, closed and paid; Millford barricaded while dark, bannered after its
  chapter; dark and bright light; the map; no problems, no page errors.

## For the owner to test
- Start a new character: the disaster on the mountain. Get out of the rings when rocks fall; parry the hounds and the
  Riftborn's cleave (E, right click, or PARRY on the phone, as the gold star shows).
- Play the first story step: a rift opens in the Dig Country (on the map). Close it.
- Watch the sky darken as the story goes on (and brighten when morale is high); a region's towns hang banners when its
  chapter is done.
