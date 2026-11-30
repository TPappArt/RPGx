# Decision log

Newest first. Each entry: date, decision, why, alternatives considered.
The decisions from 2026-10-15 to 2026-11-08 were lost with the old workspace; their substance is in the claude.ai project
docs (each names the owner's request and what was decided).

---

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
