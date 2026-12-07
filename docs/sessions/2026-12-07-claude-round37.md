# Session 2026-12-07 — Lab round 37: building with copper and iron; a Metal tab and a Home tab

Owner (2026-12-07, 08:50): "more buildimg stuff. use copper and iron too for additional stuff".

Lab version 58, app 42.

## What changed
### The data (`content/r37.js`, new; run after `r31.js`)
- 17 pieces in `building.pieces`:

  | Tab | Piece | Cost | What it does |
  |---|---|---|---|
  | Metal | Iron-bound door | 2 wood, 2 iron | a door |
  | Metal | Iron gate | 4 iron | a gate of bars that opens like a door |
  | Metal | Barred window | 3 stone, 1 iron | a wall with a barred window |
  | Metal | Iron railing | 2 iron | waist-high, on the ground or round a floor; nothing on top |
  | Metal | Copper roof | 2 copper | a green roof |
  | Metal | Copper lantern | 2 copper, 1 wood | a light |
  | Metal | Iron stove | 4 iron, 2 stone | a fire to cook at |
  | Metal | Anvil | 5 iron, 2 stone | G: the smith's work at home |
  | Metal | Iron-bound chest | 3 wood, 3 iron | holds 32 |
  | Home | Chair, Shelves | 2, 3 wood | |
  | Home | Weapon rack | 2 wood, 1 iron | |
  | Home | Armour stand | 2 wood, 2 iron | |
  | Home | Copper bath | 6 copper | |
  | Home | Stone pillar | 4 stone | |
  | Misc | Copper bell | 4 copper, 2 wood | G rings it |
  | Wood | Wood fence | 1 wood | like the railing |

- `building.tabs`: Wood 9, Stone 9, Metal 9, Home 9 (bed, chair, table, bench, shelves, weapon rack, armour stand, copper
  bath, stone pillar), Misc 6; `order` from them.
- Copper and iron ore's words say what they build.

### `build.js`
- `pieceShape37`: the 17 looks (iron straps and studs, gate bars with spear tips, a barred window, a railing of thin
  bars, a fence of rails, a copper roof with standing seams, a lantern on an arm, a stove with its grate and pipe, an
  anvil on a stump with a hammer, a chest with straps and a lock plate, a chair, shelves with jars, a rack with a sword,
  an axe and a spear, an armour stand with a breastplate and helm, a bell in its frame, an oval bath full of water, a
  pillar). Under 700 triangles each.
- `fence`: may stand on the ground (crenellations may not); a thin collider. `solid`: a free piece with a fire is solid
  all over (the stove). `use`: the anvil and the bell are G-able (`usable`).

### The page (`app.js`)
- `pieceGroup`: a piece's own `flames` and `glow` (the lantern's in its glass, the stove's behind its grate).
- G at a piece: the gate says "Open the gate"; the anvil opens the shop as "Your anvil" (`ANVIL`, a drawn anvil for a
  face; only the smith's tab: buy and sell hidden; the panel titled Anvil); the bell rings (`sound.bell`: a struck bell's
  partials) with "Dong!"; a store says its name (the iron-bound chest).
- `pieceIcon`: icons for the 17. `TAB_INK`: Metal green-grey, Home terracotta. The bar's carry line names copper and
  iron ore.
- Lab → Travel → Building with copper and iron: Metal kit, A workshop here, A fenced yard here (`labLayout` puts pieces
  on the building grid in front of you, turned to the way you face). Hooks `shopInfo`, `crateInfo`, `nearFire`,
  `labLayout`.

## Tests
- `tests/round37.js`: the five tabs; copper and iron costs; the short-of-iron hint; the ores' words; every new look
  (and the doors' leaves) within its size, light enough; a fence and a railing on the ground, nothing on top; a railing
  round a floor's edge; a copper roof on a wall; a barred window; the gate and the iron-bound door open and shut; the
  stove's and the lantern's colliders; the anvil and bell G-able, a chair not; the iron-bound chest holds 32; taken
  down, the copper comes back; saved and loaded.
- `check_round37.py` (desk, phone sideways and upright): the five tabs on the screen; Metal's and Home's nine; the carry
  line; built by hand: a fence, a railing, an anvil, a stove, a lantern; the anvil (smith only), a trader still buys and
  sells; the stove a fire; the chest 32; the bell; the yard's gate opens.
- Updated: `tests/round31.js` and `check_round31.py` (five tabs, not three).

## For the owner to test
Lab → Travel → Building with copper and iron: Metal kit, then B: the Metal and Home tabs (R for the next). Or "A workshop
here" and "A fenced yard here" to see them at once; G at the anvil, the stove (cook), the chest, the bell and the gate.
