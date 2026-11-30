// Round 24 (owner, 2026-11-30: "too many potions. sellers sell 2 with a recharge timer. drop lesd health pot by 30%."):
//   - potion_stock: each trader has 2 of each draught, tonic and brew; each one bought is back 5 minutes later
//     (inventory.js ShopStock, the shop in app.js);
//   - every loot table's chance of a Healing Draught is 30% lower (foes, beasts, bosses and their golden chests).
// Run again at any time: it puts back the chances it changed before (combat_data.json r24), then does it again.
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
const record = { chances: {} };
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
D.r24 = record;
fs.writeFileSync(FILE, JSON.stringify(D));
console.log(`round 24: ${tables} loot tables drop Healing Draughts 30% less often (on average ${before.toFixed(1)} -> ${after.toFixed(1)} draughts ` +
  `over one of each); traders keep ${D.potion_stock.per_kind} of each potion, each back ${D.potion_stock.restock / 60} minutes after it is bought`);
