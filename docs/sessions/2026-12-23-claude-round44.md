# Session 2026-12-23 — Lab round 44: the opening is a fight for Oswin and Lissa

Owner (2026-12-23): "make the begining break the cariage not destroy it and not kill the first quest guy. he will still give
you the qiest with the girl and the beacon but before you have to defend them from the waves from the portal. they help you
in the fight each does 20% of your damage. boss has 20% less hp."

Lab version 66, app 50. All new story lines are proposed.

## What changed
- **The wagon breaks where it stands** (`build.js` `wagonShape(true)`, `wagonBits`): a boulder takes a wheel off. It stays on the
  shoulder for good, solid. The old wreck at the foot of the hill is gone (its strongbox, crates and rocks stay).
- **Three waves out of the rift** (2, 3, 4; `CD.opening.disaster.waves`), each split between you, Oswin and Lissa. Hit one that is
  after a friend and it turns on you. A row at the top right says which wave and how they are.
- **Helpers** (`combat.js`: `addHelper`, `helperBlow`, `HelperController`): Oswin with an axe, Lissa with a bow. Each blow is worked
  out from your own steady striking (weapon, level, gear, the whole combo), so each does 20% of it. Tested: 19 to 21% with
  sword, bow, staff and hammer.
- **Nobody dies:** at 0 health one is knocked down; stand close 1.6 s and they are up at half. Both down, or you: the same wave
  again after a breath.
- **The Riftborn:** 900 health to 720 (945 to 756 at its level in play).
- **Afterwards** they stand by the wagon. Oswin opens the talk himself: the beacon, the hounds, the strongbox, then Lissa's
  walk down to the camp. The four quests' words fit what happened; the beacon's marker is on the wagon's side of the woodpile.
- Cards about something new (level 2: gathering) wait until the fight and Oswin's talk are over. When somebody calls you over
  (`callOver`) the talk stays open until you walk away.

## For whoever is next
- `cw.addHelper(ch, spec)` / `cw.dismiss(c)` work for anybody in the world: allies in later quests can use them.
- A world person can have `before: <quest>` (there only until that quest is taken).
- Bosses always go for the player; helpers are not hurt by a boss's rings.

## Tests
`tests/round44.js`, `check_round44.py` (computer and phone); `tests/opening.js`, `tests/round40.js`, `check_round40.py`,
`check_round41.py` changed for the new story.

`check_round27.py` has one failing line on this slow machine (the loading screen is gone before it looks); it fails the same way on
round 43's build.
