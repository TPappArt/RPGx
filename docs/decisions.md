# Decision log

Newest first. Each entry: date, decision, why, alternatives considered.
The decisions from 2026-10-15 to 2026-11-08 were lost with the old workspace; their substance is in the claude.ai project
docs (each names the owner's request and what was decided).

---

## 2026-11-30 — Limited potion stock, town-only retraining, 12 waystones, the arena as a quest, castles, dungeon looks (Lab round 24)
- **Why:** owner (2026-11-30): "too many potions. sellers sell 2 with a recharge timer. drop lesd health pot by 30%." and
  "talents can only be retrained in a town. too many waystones evertywhere. make vilages a bit better, more detail. make
  the arena a quest with a cooldown. add castles here and there. accessible with enenies snd or quests. revamp the way
  dungeons look and feel. too monotonous".
- **Decided:**
  - Potions: 2 of each kind per trader; each one bought comes back 5 minutes (clock time) after it was bought, kept in the
    save. Healing Draught loot chances ×0.7 everywhere; chests and quest rewards unchanged.
  - Retraining talents: in a town, a settled camp or the dig camp only.
  - Waystones: one a region (12): the dig camp, each region's main town, else its single camp or pass stone.
  - The arena: a repeatable quest (Brask Ironvoice), 20 minutes of play between goes; fighters at your level; reward grows
    with your level. The gate only opens while the quest is under way.
  - Castles: seven, from the existing wall, tower, arch and house pieces, on levelled pads, garrisoned by the region's band
    (a camp), with a two-step quest (8 of the band, then the lord as a quest boss) and a blue weapon reward.
  - Dungeons: the revamp is of look and contents (colours, light, per-chamber features, coloured glows); the room plans stay.
  - Fix: the round 23 bands and person bosses get loot tables (they had none).
- **Alternatives considered:** a potion cap per day (harder to read than a stock and a timer); removing waystones by distance
  (left some regions with none); new dungeon layouts (needs the lost layout generator; a later round); walkable castle
  walls (needs stairs and ledges on every wall).

## 2026-11-30 — Path quest lines, unique characters, new bands and beasts, a hollow watchtower (Lab round 23)
- **Why:** owner (2026-11-30): "add an npc that gives a special quest for each class, different npc for each, ranger a
  ranger, mage the priest etc the quest reward is an epic weapon. quest needs to be long followup. make it somewhat hard.
  create unique characters throughout the map that have special quests or need to be defeated like a boss after a quest.
  Add more enemy varriety. make building materials cost half the price", "make the tower in the city be accesible through
  the door too. maybe make it bigger", and (02:54) level marks on foes with a skull 10 levels up, the item details beside
  the bag, easier taking down of built things.
- **Decided:**
  - One line per path (Warrior, Ranger, Mage), seven steps, levels 12 to 30, open from level 10 to that path only; a
    second person in another town at step six; a boss of its own at the end; the reward an epic (purple) named weapon with
    its own hit effect. Quests gain `path` and `min_level`; a new goal `slay` (a named boss).
  - Unique characters: six people out in the land, two-step lines, a boss each. Quest bosses are world-boss spots that only
    come out while their quest is under way, so they do not stand in the way of others.
  - New foes are made from existing ones (bands from Mirewater, Slagborn and Sandscar; beasts from Thornhound, Mossback and
    Craghorn) with new names, colours, sizes and strength, and put into about half the camps and packs of their regions.
  - The dig camp's watchtower (the "tower in the city": a door was painted on it, its ramp went round the outside) is 1.5x
    bigger and hollow, with a stair inside. Its shape and boxes are made by `content/tower23.js` from the old shape.
  - `sim.js`: in each collision pass, floors first, then walls (floors of several boxes pushed you sideways at their seams).
  - A level mark is a coloured chip; 10+ levels above you, a skull. Building costs halved, rounded up.
  - New content is written by scripts in `tools/web_preview/content/` that can be run again (the lost generators are not
    rebuilt; these are small and specific).
- **Alternatives considered:** brand-new models for the new foes (needs the lost model generator); a ladder in the tower
  (a stair is walkable by every body and needs no new controls); a separate tower in a town (the owner's "door too" fits
  the dig camp's tower, which already had its outside ramp).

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
