// Test for round 34 (owner, 2026-12-05: "meat is in the other bag. cooking stacks to 5 x. drop rate decreases as
// materials drop. mats drop from less of the monsters that you kill not all of them. Mostly white level weapons, then a
// lot less for each level. put a drop chance on every item and when you pick roll a dice for each type [legendary 1%, do
// a roll if not epic 10%, do a roll blue 35% etc]"; the owner chose the "Mostly white" odds and "Eating the same meal
// again adds to its effect, up to 5 times").
// Run: node tools/web_preview/tests/round34.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const C = require(path.join(HERE, 'combat.js'));
const S = require(path.join(HERE, 'sim.js'));
const INV = require(path.join(HERE, 'inventory.js'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
let seed = 34;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ------------------------------------------------------------------ what you cook goes in the materials bag
{
  const raw = Object.keys(D.items).filter((k) => D.items[k].cooks);
  check(raw.length >= 5 && raw.every((k) => INV.isMat(k)), `what you cook goes in the materials bag (${raw.join(', ')})`);
  const cooked = Object.keys(D.items).filter((k) => D.items[k].food);
  check(cooked.every((k) => !INV.isMat(k)) && !INV.isMat('berries') && !INV.isMat('healing_draught'), 'meals, berries and potions stay in the bag');
  const inv = INV.Inventory.starting();
  inv.add('raw_meat', 7); inv.add('grain', 3);
  check(inv.mats.some((e) => e.id === 'raw_meat' && e.n === 7) && !inv.bag.some((e) => e.id === 'raw_meat') && inv.count('raw_meat') === 7, 'raw meat lands in the materials bag and counts there');
  // an old save with meat in the bag: it moves across
  const old = inv.save();
  old.bag = (old.bag || []).concat([['raw_meat', 4], ['cabbage', 2]]);
  old.mats = old.mats.filter(([id]) => id !== 'raw_meat' && id !== 'cabbage');
  const back = INV.Inventory.load(old);
  check(back.count('raw_meat') === 4 && back.mats.some((e) => e.id === 'raw_meat') && !back.bag.some((e) => e.id === 'raw_meat' || e.id === 'cabbage'), 'an old save\'s meat moves to the materials bag');
  // cooking from there
  const world = new S.World([], null), ch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
  world.characters.push(ch);
  const cw = new C.CombatWorld(world, 3), pc = cw.addPlayer(ch);
  const ok = inv.use('raw_meat', pc, { fire: true });
  check(ok && inv.count('raw_meat') === 0 && inv.count('roast_meat') === 7 && inv.bag.some((e) => e.id === 'roast_meat'), 'cooked at a fire, from the materials bag into the bag');
}

// ------------------------------------------------------------------ meals add up to five
{
  const cw = { time: 0, events: [] }, pc = { maxHealth: 100, health: 100, dead: false, cw };      // (a stand-in: the clock is ours)
  const inv = INV.Inventory.starting();
  inv.add('roast_meat', 8); inv.add('drake_steak', 1); inv.add('flatbread', 6); inv.add('cabbage_stew', 6);
  const base = inv.damageTaken(cw.time);
  const steps = [];
  for (let k = 0; k < 7; k++) { inv.use('roast_meat', pc); steps.push(Math.round((inv.damageTaken(cw.time) / base) * 1000) / 1000); }
  check(steps[0] === 0.96 && steps[1] === 0.92 && steps[4] === 0.8 && steps[5] === 0.8 && steps[6] === 0.8 && inv.fedMeals(cw.time, 'hearty') === 5,
    `Roast Meat: each one adds 4% less damage, up to five (${steps.join(', ')})`);
  cw.time += 300;
  inv.use('roast_meat', pc);
  check(inv.meal('hearty', cw.time).until - cw.time === D.items.roast_meat.food.seconds && inv.fedMeals(cw.time, 'hearty') === 5, 'another while it works starts its ten minutes again');
  inv.use('drake_steak', pc);
  // (round 38, owner: "multiplet type of food can be used at the same time": another food works beside it now)
  check(inv.fedMeals(cw.time, 'fire') === 1 && near(inv.damageTaken(cw.time) / base, 0.8, 1e-9) && near(inv.foodDamage(cw.time), 1.04, 1e-9), 'another food works beside it, from one (round 38)');
  cw.time += 700;
  check(inv.foodDamage(cw.time) === 1 && inv.fedMeals(cw.time) === 0, 'ten minutes on, it is gone');
  inv.use('flatbread', pc);
  check(inv.fedMeals(cw.time, 'well') === 1, 'a meal after it ran out starts again from one');
  for (let k = 0; k < 4; k++) inv.use('flatbread', pc);
  check(near(inv.foodHealth(cw.time), 1.2, 1e-9), `Flatbread x5: health x1.2 (${inv.foodHealth(cw.time)})`);
  for (let k = 0; k < 5; k++) inv.use('cabbage_stew', pc);
  check(near(inv.foodRegen(cw.time), 0.015, 1e-9), `Cabbage Stew x5: 1.5% of your health a second (${inv.foodRegen(cw.time)})`);
  const F = D.items.chitin_roast.food;
  check(INV.mealValue(F, 1) === 1.03 && INV.mealValue(F, 5) === 1.15 && D.food_stack === 5, 'Shell Roast: 3% faster a meal, 15% at five');
  check(Object.values(D.items).filter((x) => x.food).every((x) => /up to 5/.test(x.text)), 'each meal says it adds up, to five');
}

// ------------------------------------------------------------------ the colour dice
{
  const N = 60000;
  const dist = (L, floor) => { const c = { grey: 0, green: 0, blue: 0, purple: 0, orange: 0 }; for (let k = 0; k < N; k++) c[INV.rollRarity(rnd, L, floor)]++; for (const k in c) c[k] /= N; return c; };
  const hi = dist(30);
  check(near(hi.orange, 0.01, 0.002) && near(hi.purple, 0.0396, 0.004) && near(hi.blue, 0.114, 0.006) && near(hi.green, 0.209, 0.008) && near(hi.grey, 0.627, 0.01),
    `level 30: ${Object.entries(hi).map(([k, v]) => k + ' ' + (v * 100).toFixed(1) + '%').join(', ')} (1 / 4 / 11 / 21 / 63 in 100)`);
  check(hi.grey > hi.green && hi.green > hi.blue && hi.blue > hi.purple && hi.purple > hi.orange, 'mostly white, a lot less for each colour up');
  const mid = dist(12);
  check(mid.orange === 0 && mid.purple === 0 && near(mid.blue, 0.12, 0.006) && near(mid.green, 0.22, 0.008), `level 12: no Epic or Legendary; blue ${(mid.blue * 100).toFixed(1)}%, green ${(mid.green * 100).toFixed(1)}%`);
  const lo = dist(3);
  check(lo.blue === 0 && lo.purple === 0 && lo.orange === 0 && near(lo.green, 0.25, 0.008), `level 3: green ${(lo.green * 100).toFixed(1)}%, the rest white`);
  const boss = dist(30, 'blue');
  check(boss.grey === 0 && boss.green === 0 && near(boss.orange, 0.01, 0.002) && near(boss.purple, 0.0396, 0.004), 'a boss: blue at the least, with the same dice above');
  // a Legendary: the staff's own (Cinderwake), else a plain Legendary
  const staff = INV.legendaryOf('staff', rnd), sword = INV.legendaryOf('sword', rnd);
  check(staff && staff.leg && INV.rarityOf(staff) === 'orange', `a Legendary staff is its own legend (${staff && staff.leg})`);
  check(sword && !sword.leg && INV.rarityOf(sword) === 'orange' && Object.keys(sword.s).length === 3 && INV.nameOf(sword) === D.items.sword.name, `a Legendary sword: orange, three stats (${JSON.stringify(sword && sword.s)})`);
  check(INV.gateRarity(Object.assign({}, sword), 25).r === 'orange' && INV.gateRarity(Object.assign({}, sword), 15).r === 'blue' && INV.gateRarity(Object.assign({}, sword), 4).r === 'green',
    'a Legendary where its level may not have one comes down to what it may (15: blue; 4: green)');
  // a plain Legendary keeps its colour through the save
  const inv = INV.Inventory.starting();
  inv.add(INV.carry(sword, { id: 'sword', il: 30 }), 1);
  const back = INV.Inventory.load(inv.save());
  check(back.bag.some((e) => e.id === 'sword' && e.r === 'orange'), 'a plain Legendary stays orange in the save');
  // through the loot tables: gear from common foes, by colour, at level 30
  const c = { grey: 0, green: 0, blue: 0, purple: 0, orange: 0 };
  let n = 0;
  for (let k = 0; k < 40000; k++) for (const x of INV.rollLoot('thornhound', rnd, { il: 30, level: 30, mob: true }).items) if (INV.isGear(INV.idOf(x))) { c[INV.rarityOf(x)]++; n++; }
  check(n > 300 && c.grey / n > 0.55 && c.orange / n < 0.03, `a hound pack's gear at 30: ${Object.entries(c).map(([k, v]) => k + ' ' + (v / n * 100).toFixed(1) + '%').join(', ')} of ${n}`);
}

// ------------------------------------------------------------------ materials from some foes, not all
{
  const DR = D.drop_rate;
  check(DR.mats_kill === 0.4, 'materials and meat from 4 foes in 10');
  const N = 6000;
  let kills = 0, gearKills = 0;
  for (let k = 0; k < N; k++) {
    const got = INV.rollLoot('thornhound', rnd, { il: 10, level: 10, mob: true });
    if (got.items.some((x) => INV.isMat(INV.idOf(x)))) kills++;
    if (got.items.some((x) => INV.isGear(INV.idOf(x)))) gearKills++;
  }
  const t = D.loot.thornhound, pNone = t.items.filter((e) => e.item && INV.isMat(e.item)).reduce((p, e) => p * (1 - e.chance), 1);
  const expect = DR.mats_kill * (1 - pNone);
  check(near(kills / N, expect, 0.03), `a hound pack: ${(kills / N * 100).toFixed(1)}% of kills drop materials or meat (about ${(expect * 100).toFixed(1)}%)`);
  // a chest is not thinned
  let chestMats = 0;
  for (let k = 0; k < 3000; k++) if (INV.rollLoot('thornhound', rnd, { il: 10, level: 10 }).items.some((x) => INV.isMat(INV.idOf(x)))) chestMats++;
  check(chestMats / 3000 > kills / N * 2, `the same table rolled for a chest (not a foe): materials ${(chestMats / 3000 * 100).toFixed(1)}% of the time`);
}

// ------------------------------------------------------------------ round 34b (owner's phone, 2026-12-06: "froze": a rift's
// void hounds, called up on the spot, had no pack state: "Cannot read properties of undefined (reading 'alert') at pack")
{
  const WL = require(path.join(HERE, 'wildlife.js'));
  const CR = require(path.join(HERE, 'data/creatures.json'));
  const world = new S.World([], null);
  const ch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
  world.characters.push(ch);
  const cw = new C.CombatWorld(world, 9), pc = cw.addPlayer(ch);
  pc.maxHealth = pc.health = 1e9;
  const wilds = new WL.Wilds(cw, { wildlife: [] }, CR.species);
  // the page's pockets for a road event (a runner's thornhounds, a rift's void hounds), and a bare one like the herd call's
  const pockets = [{ level: 10, members: [], species: 'fam_void_hound', pos: [6, 0, 6], r: 8 }, { level: 10, members: [], species: 'thornhound', pos: [-6, 0, 6], r: 8 }];
  const foes = [];
  for (const pk of pockets) for (let k = 0; k < 3; k++) foes.push(wilds.summon(pk, pk.species, [pk.pos[0] + k, 0, pk.pos[2]], pc));
  let err = null;
  try { for (let k = 0; k < 240; k++) { world.step(1 / 60); wilds.update && wilds.update(1 / 60); } } catch (e) { err = e; }
  const problems = cw.events.filter((e) => e.type === 'problem');
  check(!err && !problems.length, `hounds called up on the spot hunt as a pack, no error (${err ? err.message : problems.map((p) => p.msg).join('; ') || 'none'})`);
  check(foes.every((c) => c.wild.packState && !c.wild.broken) && foes.some((c) => Math.hypot(c.ch.position.x, c.ch.position.z) < 8), 'they share a pack\'s state and close in');
  // and a creature that does break stops alone, with a note for the page (it does not stop the world)
  const odd = wilds.summon({ level: 5, members: [], species: 'thornhound', pos: [0, 0, 12], r: 8 }, 'thornhound', [0, 0, 12], pc);
  odd.wild.pocket = null;               // (a deliberate fault)
  cw.events.length = 0;
  let err2 = null;
  try { for (let k = 0; k < 30; k++) world.step(1 / 60); } catch (e) { err2 = e; }
  check(!err2 && odd.wild.broken && cw.events.some((e) => e.type === 'problem' && /thornhound/.test(e.part)), 'one creature\'s mistake stops that creature and is noted, the world goes on');
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
