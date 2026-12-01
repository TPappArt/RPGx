// Test for round 28 (owner, 2026-12-01: "add proposal 1,2,3,4 and 5. tax or no we need it"): item levels, wear and
// repairs, the forge to +9 (it can fail from +6), reforging, shops at their town's level, coins that grow with a foe's
// level; the saves keep it all, and a save from before round 28 gets item levels.
// Run: node tools/web_preview/tests/round28.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const INV = require(path.join(HERE, 'inventory.js'));
const C = require(path.join(HERE, 'combat_data.json'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const fresh = (level = 30) => { const v = new INV.Inventory(); v.level = level; v.stampIl = level; v.coins = 100000; return v; };

// ---- item levels on loot
{
  const foe = { id: 'riftsworn_cutthroat', level: 55, elite: false };
  let gear = 0, at = 0, coins = 0, n = 0;
  for (let k = 0; k < 400; k++) {
    const l = INV.lootFor(foe, rnd, {});
    coins += l.coins; n++;
    for (const x of l.items) if (INV.isGear(INV.idOf(x))) { gear++; if (INV.ilOf(x) === 55) at++; }
  }
  const low = { id: 'sandscar_cutthroat', level: 4 };
  let lowCoins = 0;
  for (let k = 0; k < 400; k++) lowCoins += INV.lootFor(low, rnd, {}).coins;
  check(gear > 0 && at === gear, `a level-55 foe's gear drops at item level 55 (${at} / ${gear})`);
  check(coins / n > (lowCoins / 400) * 4, `coins grow with a foe's level (level 55: ${(coins / n).toFixed(1)} a kill, level 4: ${(lowCoins / 400).toFixed(1)})`);
  const ilsOf = (heroic) => { const out = []; for (let k = 0; k < 60 && out.length < 3; k++) out.push(...INV.lootFor({ id: 'riftsworn_cutthroat', level: 55, elite: true, chief: true }, rnd, { heroic }).items.filter((x) => INV.isGear(INV.idOf(x))).map(INV.ilOf)); return out; };
  const chief = ilsOf(false), hero = ilsOf(true);
  check(chief.length && hero.length && chief.every((v) => v === 57) && hero.every((v) => v === 62), `a chief's drop is 2 levels higher, a Heroic one 5 more (${chief} / ${hero})`);
}

// ---- armour and damage against your level
{
  const v = fresh(30);
  v.add({ id: 'steel_chest', il: 30 }); v.equipAt(0);
  const even = v.armour();
  const w = fresh(30); w.add({ id: 'steel_chest', il: 20 }); w.equipAt(0);
  const old = w.armour();
  const h = fresh(30); h.add({ id: 'steel_chest', il: 36 }); h.equipAt(0);
  check(old < even && h.armour() > even, `a piece 10 levels behind you gives less armour, a Heroic one more (${old} < ${even} < ${h.armour()})`);
  check(Math.abs(even - C.items.steel_chest.armour) <= 1, `a piece at your level gives its armour as before (${even})`);
  const s = fresh(40); s.add({ id: 'sword', il: 30 }); s.equipAt(0);
  check(s.weaponMult() < 0.8, `a weapon 10 levels behind you hits for less (x${s.weaponMult().toFixed(2)})`);
  check(INV.ilPrice(50) > 6 && INV.sellPrice({ id: 'steel_chest', il: 50 }) > INV.sellPrice({ id: 'steel_chest', il: 5 }) * 4, 'a higher item level sells for more');
}

// ---- equip, unequip, crates and loot bags keep the item level and wear; the save too
{
  const v = fresh(20);
  v.add({ id: 'iron_helmet', r: 'blue', s: { str: 3, agi: 2 }, il: 22, d: 64 }); v.equipAt(0);
  check(v.ils.helmet === 22 && v.dur('helmet') === 64, 'worn: its item level and wear go with it');
  v.unequip('helmet');
  const e = v.bag[v.bag.length - 1];
  check(e.il === 22 && e.d === 64 && e.r === 'blue', 'taken off: back in the bag with them');
  const items = v.dropAt(v.bag.length - 1);
  check(INV.ilOf(items[0]) === 22 && INV.durOf(items[0]) === 64, 'dropped on the ground: the loot bag keeps them');
  v.add(items[0]); v.equipAt(v.bag.length - 1);
  v.add({ id: 'sword', il: 18, d: 40 });
  const back = INV.Inventory.load(JSON.parse(JSON.stringify(v.save())));
  back.level = 20;
  check(back.ils.helmet === 22 && back.dur('helmet') === 64 && back.bag.some((x) => x.id === 'sword' && x.il === 18 && x.d === 40), 'a save keeps the item levels and wear');
  const legacy = INV.Inventory.load({ coins: 10, bag: [['iron_chest', 1], ['bow', 1, 'green', { agi: 2 }, 0, null]], equipped: { helmet: 'iron_helmet', weapon: 'sword' }, mods: {} });
  legacy.stampMissing(33);
  check(legacy.bag.every((x) => x.il === 33) && legacy.ils.helmet === 33 && legacy.ils.weapon === 33, 'a save from before round 28: its gear gets your level');
}

// ---- wear and repairs
{
  const v = fresh(30);
  v.add({ id: 'steel_chest', il: 30 }); v.equipAt(0);
  v.add({ id: 'sword', il: 30 }); v.equipAt(v.bag.length - 1);
  const a0 = v.armour();
  v.wear(C.durability.death);
  check(v.dur('chest') === 100 - C.durability.death, `falling wears everything you wear (${v.dur('chest')})`);
  const c = v.repairCost();
  check(c.all > 0 && c.each.chest > 0 && c.each.weapon > 0, `the smith asks ${c.all} coins to mend it`);
  const coins = v.coins; v.repair();
  check(v.dur('chest') === 100 && v.coins === coins - c.all, 'mended for that');
  v.wear(200);
  check(v.armour() === 0 && v.weaponMult() <= C.durability.broken_weapon + 1e-9, `a broken piece gives no armour (${a0} -> ${v.armour()}) and a broken weapon hits for half`);
  check(v.gearScore() === Math.round((30 + 30) / 6), `gear score: the average item level of the six slots (${v.gearScore()})`);
}

// ---- the forge to +9, and reforging
{
  const v = fresh(40);
  for (const id of C.smith.tiers.flat()) v.mats.push({ id, n: 20 });
  v.add({ id: 'steel_chest', r: 'blue', s: { str: 3, agi: 2 }, il: 40, u: 5 }); v.equipAt(0);
  const c6 = INV.upgradeCost(v.gearAt('chest'));
  check(c6 && c6.to === 6 && c6.chance === C.smith.chance['6'], `+6 can fail (it works ${Math.round(c6.chance * 100)}% of the time)`);
  const bad = v.upgrade('chest', () => 0.99);
  check(bad.failed && v.mods.chest.u === 5 && v.equipped.chest === 'steel_chest', 'a failed step: the piece stays as it was, +5');
  let tries = 0;
  while ((v.mods.chest.u || 0) < 9 && tries < 200) { v.coins = 1e7; v.upgrade('chest', () => 0); tries++; }
  check(v.mods.chest.u === 9 && !INV.upgradeCost(v.gearAt('chest')), 'up to +9, and no further');
  const lowC = INV.upgradeCost({ id: 'steel_chest', r: 'blue', s: { str: 3 }, il: 10, u: 1 }), highC = INV.upgradeCost({ id: 'steel_chest', r: 'blue', s: { str: 3 }, il: 50, u: 1 });
  check(highC.gold > lowC.gold * 3, `the smith's price grows with the item level (${lowC.gold} at 10, ${highC.gold} at 50)`);
  const before = JSON.stringify(v.mods.chest.s);
  let changed = false;
  for (let k = 0; k < 6 && !changed; k++) { v.reforge('chest', rnd); changed = JSON.stringify(v.mods.chest.s) !== before; }
  check(changed && v.mods.chest.r === 'blue' && v.mods.chest.u === 9, 'reforging rolls the bonuses again, the rarity and the + stay');
}

// ---- shops: green at the town's level
{
  const v = fresh(25);
  v.stampIl = 25;
  const T = { stock: ['iron_chest', 'healing_draught'] };
  const coins = v.coins;
  check(INV.buy(v, 'iron_chest', T) === 'ok', 'a shop sells its gear');
  const e = v.bag[v.bag.length - 1];
  check(e.r === 'green' && e.il === 25 && Object.keys(e.s).length === 1, `green, with a bonus, at the town's level (${e.r}, ${JSON.stringify(e.s)}, ${e.il})`);
  check(coins - v.coins === INV.shopPrice('iron_chest', 25) && INV.shopPrice('iron_chest', 25) > C.items.iron_chest.price * 3, `priced for its level (${INV.shopPrice('iron_chest', 25)})`);
}

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log('\nall passed');
