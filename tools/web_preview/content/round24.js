// Round 24 (owner, 2026-11-30: "too many potions. sellers sell 2 with a recharge timer. drop lesd health pot by 30%.",
// and "too many waystones evertywhere"):
//   - potion_stock: each trader has 2 of each draught, tonic and brew; each one bought is back 5 minutes later
//     (inventory.js ShopStock, the shop in app.js);
//   - every loot table's chance of a Healing Draught is 30% lower (foes, beasts, bosses and their golden chests);
//   - one waystone a region (12 of 46);
//   - the arena is a quest from Brask Ironvoice, the arena master, that rests 20 minutes after you hand it in.
// Run again at any time: it puts back what it changed before (combat_data.json r24), then does it again.
// Run: node tools/web_preview/content/round24.js
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(path.resolve(__dirname, '..'), 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const POTION = 'healing_draught', LESS = 0.3;
if (D.r24) for (const [table, byIndex] of Object.entries(D.r24.chances)) {
  for (const [i, chance] of Object.entries(byIndex)) D.loot[table].items[+i].chance = chance;
}
if (D.r24 && D.r24.waystones) for (const { i, s } of D.r24.waystones) D.world.waystones.splice(i, 0, s);
const record = { chances: {}, waystones: [] };
let tables = 0, before = 0, after = 0;
for (const [table, t] of Object.entries(D.loot)) {
  (t.items || []).forEach((e, i) => {
    if (e.item !== POTION) return;
    (record.chances[table] = record.chances[table] || {})[i] = e.chance;
    const n = Array.isArray(e.count) ? (e.count[0] + e.count[1]) / 2 : 1;
    before += e.chance * n;
    e.chance = Math.round(e.chance * (1 - LESS) * 1000) / 1000;
    after += e.chance * n;
    tables++;
  });
}
D.potion_stock = { per_kind: 2, restock: 300 };

// Owner (2026-11-30): "too many waystones evertywhere". One a region: the dig camp's, the main town's where the region
// has towns, else the one camp or pass stone that region has (46 -> 12). Old saves forget the others (world.js Atlas.load).
const KEEP = new Set([
  'ws_dig_camp',                      // the Dig Country (the start)
  'fr_ws_4',                          // Reedmere: Stillwater
  'fr_ws_9',                          // the Ochre Wastes: Amber Rest
  'fr_ws_10',                         // Greyspine: Cinderhold
  'fr_ws_13',                         // the Drowned Coast: Tidemark
  'fr_ws_16',                         // the Sunken Sands: Glasswell
  'fr_ws_19',                         // the Greening: Brightwater
  'fr_ws_22',                         // the Ashen Marches: Emberwatch
  'ws_farwalker_camp',                // the Hollow Vale: Farwalker Camp
  'ws_fr_thornwood_quest_giver_1',    // the Thornwood: the Lantern-keeper's Camp
  'fr_ws_34',                         // the Bellkite Crags: the pass
  'fr_ws_39',                         // the Shattered Reach: the edge
]);
D.world.waystones.forEach((st, i) => { if (!KEEP.has(st.id)) record.waystones.push({ i, s: st }); });
D.world.waystones = D.world.waystones.filter((st) => KEEP.has(st.id));
// Owner (2026-11-30): "make the arena a quest with a cooldown". Brask Ironvoice by the arena gate offers the challenge;
// the gate opens while you are on it (app.js arena.allow), the fighters come at your level, and once handed in it rests
// 20 minutes of play before he offers it again (quests.js `repeat`). The purse grows with your level.
delete D.quests.arena_challenge;
delete D.quest_givers.arena_master;
D.world.npcs = D.world.npcs.filter((n) => n.id !== 'arena_master');
const ARENA_LOOK = { base: 'brann_male', skin: 1, wear: { chest: 'steel', gloves: 'iron', legs: 'iron', boots: 'iron' } };
D.quest_givers.arena_master = { name: 'Brask Ironvoice', title: 'Arena master', look: ARENA_LOOK };
D.world.npcs.push({ id: 'arena_master', role: 'giver', place: 'dig_camp', area: 'dig_country', name: 'Brask Ironvoice', title: 'Arena master',
  base: ARENA_LOOK.base, skin: ARENA_LOOK.skin, wear: ARENA_LOOK.wear, pos: [27.3, 0.05, -2.4], yaw: -1.571 });
D.quests.arena_challenge = {
  name: 'The Arena', line: 'arena_challenge', line_name: 'The Arena', step: 1, of: 1, giver: 'arena_master', requires: [],
  goal: { kind: 'arena', count: 1, label: 'Arena cleared' },
  where: 'The arena, through the gate behind Brask', level: 1, scales: true, repeat: 1200,
  reward: { items: [], coins: 20, xp: 120, per_level: { coins: 6, xp: 45 } },
  talk: {
    offer: 'Three waves, ten fighters, every one of them as good as you are. Clear the sand and the purse is yours. Then the sand rests a while.',
    accepted: 'The gate is open. Walk in when you are ready.',
    declined: 'The sand will wait.',
    active: 'The gate is open. Walk in when you are ready; walk out if you need to start again.',
    ready: 'Ha! The crowd liked that. Here is your purse.',
    full: 'Your pack is full. Make some room and come back for the purse.',
    done: 'The sand needs a rest, and so do my fighters. Come back later.',
  },
  buttons: { accept: 'Open the gate', decline: 'Not now', hand_in: 'Take the purse', bye: 'Goodbye' },
};
D.r24 = record;
fs.writeFileSync(FILE, JSON.stringify(D));
console.log(`round 24: ${D.world.waystones.length} waystones (${record.waystones.length} taken out); ${tables} loot tables drop Healing Draughts 30% less often (on average ${before.toFixed(1)} -> ${after.toFixed(1)} draughts ` +
  `over one of each); traders keep ${D.potion_stock.per_kind} of each potion, each back ${D.potion_stock.restock / 60} minutes after it is bought`);
