# Session 2026-12-23 — Lab round 46: the owner's list after playing

Owner (2026-12-23): "we fought an invisible mob on the first quest. The text geta in your way when you are fiting the first
boss. So distracting. Dungeons should open at level 6quests that send you to a dungeon should be aware and have a fulfilment
thing. remove the dot ted line showing where to go for the quest. The tutorial should also show you your inventory after the
boss dies and make you equip the loot. shouldercharge from the warrior triggers execute. Also I have it from level 1. Please
do a check see what is broken. At the moment everything is so easy with that execute. new game chose a path make it look
better please. Also it sometimes gives me a white screen error if I press new game start over. I have shoulder charge on
other classes too."

Lab version 68, app 52. New words are proposed.

## Broken, and why
- **The invisible foe:** `wildlife.js` `summon` did not say whose body a beast wears; a Thornspitter (wave 3) wears the hound's,
  so it came with none. The same for any borrowed-body beast called into a road event, a trial or a task. Errors like this now
  land in Settings → Game → Problems (they only went to the console, so the checks missed it).
- **The white screen:** the path screen had a second renderer whose canvas was shut down after use; from the second new game on
  it was a white sheet over everything. The path screen is drawn by the game's own renderer now.
- **The old Riftborn in the new game** (starting over in its fight): `worldBosses.drop()`. Old "new thing" cards are cleared too.
- **Shoulder Charge on others:** the first skill went by the weapon's kind (a Ranger with a dagger got it) and all three shared one
  picture. It goes by path, each with its own picture.
- If a phone takes the graphics away (memory), the game saves and offers "Carry on" (it was a blank screen).

## Changed
- **Execute:** a broken guard no longer allows it. Only a foe at a fifth of its health (an elite: an eighth), after a heavy, critical
  or skill hit that is not a guard breaker, and at most every 12 s (`weight.finish_every`). A broken guard: 1.1 s stun, 3 s open.
- **What opens when:** gathering 2, first skill 3, cooking 4, building 5 (was 6), dungeons 6 (was 3).
- **Dungeons:** Sandscar Den 6 to 7 (was 3 to 5), Tombcutter Dig 7 to 9 (was 5 to 8), so none is below its door.
- **Quests into a dungeon** (`denGate`, `denTask`): before 6 "First reach level 6 (you are 4)" with a bar, and the marker leads to
  work for your level; at 6 the card says which quest is ready; inside, the list counts chambers, then the chief, then the beast;
  at the bottom "Task fulfilled", a bonus of a quarter of the quest's experience at once, and the full reward when you hand it in.
- **Quiet in a boss's fight and the opening's waves** (`quiet()`): no speech, narrator, notes, level-up or pick-up button; only lines
  of 44 letters or less, small, at the top.
- **The Riftborn leaves your path's weapon, a better one**; time stops: open the bag, take it up; then Oswin talks. "Later" skips it.
- **Choose your path:** your three selves on a hill at dusk; the one you touch steps into the light; a panel with armour, reach,
  speed, weapons, first skill and what it grows into.
- The trail of lights to the quest is gone (the gold marker stays).

## Tests
`tests/round46.js`, `check_round46.py`; every browser check since round 25 was run.
