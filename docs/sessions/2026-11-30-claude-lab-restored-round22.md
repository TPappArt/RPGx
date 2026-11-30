# Session 2026-11-30 — The Lab restored; round 22: the map, trees, respawns, an art and speed pass

## What changed
- **Restored:** the old workspace was replaced on 2026-11-29 and nothing since 2026-10-15 had been pushed. The Lab was
  recovered from its published page (version 35) into `tools/web_preview/` (scripts, page template, data); `build.py`
  rebuilds the identical page; `check_page.py` replaces the lost real_check. Pushed to `ai/claude/combat-polish`; from now
  on every round is pushed (owner's decision).
- **World map:** fits an upright phone (a full-screen sheet, the close button at the top; the card used to run 10-20 px off
  the right edge because its padding was outside its width). Zoom (wheel, pinch, + and -, keys + and -), drag, "where you
  are"; sharp rivers and roads when zoomed; a scale bar that fits. On a tall screen it opens filling it, round you.
- **Blue bounty givers** on the world map and the minimap (`giverInk`).
- **Inside-out shapes:** `build.js` `blob` took its corners the wrong way round: the crowns of the trees you can fell, the
  gathering rocks and ore were drawn inside out; the built roofs too (`pieceShape`). All scenery shapes were checked with
  a script (outward faces per closed part); no other shape was wrong.
- **Respawns a third quicker** (creatures 200-240 s, bandits 280 s; bosses unchanged).
- **Art pass:** plain clothes under no armour; rocky ground by the land's slope; the ground texture per 4 m square; upright
  phone: a smaller minimap at the left edge, the frame beside it.
- **Speed pass:** shadow-only copies of the land's trees and rocks near you (the big instanced meshes cast none); far trees
  thinned. Triangles a frame with shadows (computer): start 945k to 612k, forest camp 1.41M to 818k, Greyspine 1.02M to
  600k, Bellkite Crags 1.39M to 618k.

## Art direction: what is still missing (proposals, not done)
- The distance fades to a warm cream; the concept art has cool blue-green distance. Needs the painted sky, the fog and the
  far hills changed together.
- The world map picture has its names painted in; they blur when zoomed. Names drawn as text would stay sharp.
- Water is a flat sheet: no shore line or foam. Roads are plain bands without edges or wheel ruts.
- The four ranged beasts are recoloured, smaller copies of today's models.
- Draw calls (290-490 with shadows): about 140 small separate meshes (markers, rings, bars, gathering nodes) could be
  instanced.

## What to test
1. Phone held upright: open the map (tap the minimap). The close button is at the top right. Pinch, drag, + and -, and the
   target button.
2. A town with a blue ! over someone: the map and the minimap show a blue !.
3. Walk to a town's woodlot: the trees' crowns are lit like the others now, not dark and hollow. Build a roof: lit right.
4. A new character wears a linen tunic, trousers and boots; townsfolk wear their own colours.
5. Kill a pack, walk 50 m away, come back after 3-4 minutes: they are back.

## Known issues / not done yet
- The lost Python generators and tests are not rebuilt; data is edited in the JSON files.
- Lab only (no Godot build exists now).

## Files touched
- Restore: everything under `tools/web_preview/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/STATUS.md`, `docs/board.md`,
  `docs/decisions.md`, `docs/sessions/_template.md`
- Round 22: `tools/web_preview/app.js`, `page.html`, `build.js`, `frontier.js`, `armour.js`, `world.js`,
  `combat_data.json`, `check_page.py`; docs
