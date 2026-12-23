# Session 2026-12-23 — Lab round 45: a quick first-person intro

Owner (2026-12-23): "make the intro much quicker first person, introduces you faster to everything. add a bit of saturation
to the intro, very dark".

Lab version 67, app 51. The new lines are proposed.

## What changed
- **Length:** eight short beats, about 26 s plus a 2.6 s title (it was about 86 s plus 4.6 s). 51 words, the same voice. Quick
  cuts (0.4 s in, 0.2 s out); each shot still waits under black until it is all there, at most 1.4 s.
- **First person:** the camera is at eye height and walks: every step dips the picture and sounds (no dip with reduced motion).
  Your own gloved hand holds a torch in the ruins and a sword at the rift, where two thornhounds run at you.
- **What it shows:** the land and its animals, a town, the carved stones, the buried streets, a dungeon door, the rift, then
  Oswin, Lissa and the wagon.
- **Colour:** still dark, but sepia is nearly gone and the colours come through (`INTRO_LOOK`); lighter edges, less grain.
- **After it:** the three lines before "Stand up" are shorter and come 0.8 s apart (1.9 before); 2.5 s of quiet before the quake (4).

## Data
`content/r45.js` (after r44.js): beats may have `walk`, `hand`, `dur`; props of kind `beast`. Voice: `art/make_voice41.py`.

## Tests
`tests/round41.js` and `check_round41.py` changed for it.
