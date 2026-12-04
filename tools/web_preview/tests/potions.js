// Round 24 test: potions. Traders keep 2 of each potion, each back 5 minutes after it is bought (inventory.js ShopStock);
// Healing Draughts drop 30% less often (content/round24.js); the round 23 bands and quest bosses drop loot.
// Run: node tools/web_preview/tests/potions.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const INV = require(path.join(HERE, 'inventory.js'));
const C = require(path.join(HERE, 'combat.js'));
const D = C.DATA;

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };

// 1. the shop: two of each potion, then sold out, one back after the restock time (the clock only goes forward here)
{
  const PS = D.potion_stock, T = D.trader, stock = new INV.ShopStock(), inv = INV.Inventory.starting();
  inv.coins = 10000;
  const t0 = 1e12;
  const buys = [1, 2, 3].map((k) => INV.buy(inv, 'healing_draught', T, stock, 'home', t0 + k * 1000));
  check(buys.join() === 'ok,ok,out', `a trader sells ${PS.per_kind} Healing Draughts, then none (${buys.join(', ')})`);
  check(INV.buy(inv, 'ironskin_tonic', T, stock, 'home', t0 + 5000) === 'ok', 'each potion kind has its own stock');
  check(INV.buy(inv, 'healing_draught', T, stock, 'other', t0 + 5000) === 'ok', 'each trader has their own stock');
  const again = INV.ShopStock.load(JSON.parse(JSON.stringify(stock.save(t0 + 6000))));
  check(again.left('home', 'healing_draught', t0 + 6000) === 0 && again.left('home', 'ironskin_tonic', t0 + 6000) === 1,
    'the stock is kept in the save and comes back with it');
  const wait = stock.nextIn('home', 'healing_draught', t0 + 4000);
  check(wait === PS.restock - 3, `the next one is back ${PS.restock} s after the first was bought (${wait} s to wait)`);
  const later = t0 + 1000 + PS.restock * 1000;
  check(stock.left('home', 'healing_draught', later) === 1 && INV.buy(inv, 'healing_draught', T, stock, 'home', later) === 'ok',
    'once its time is up, one is back and can be bought');
  check(stock.left('home', 'healing_draught', t0 + 2000 + PS.restock * 1000 * 2) === PS.per_kind, 'after long enough, the stock is full again');
  check(stock.left('home', 'leather_chest') === Infinity && INV.buy(inv, 'leather_chest', T, stock, 'home') === 'ok', 'armour is not limited');
  check(INV.ShopStock.load(undefined).left('home', 'healing_draught') === PS.per_kind, 'an old save (no stock in it) starts with full shops');
}
// 2. drops: every Healing Draught chance in the loot tables is 70% of what it was
{
  const was = D.r24.chances;
  let n = 0, ok = true;
  for (const [table, byIndex] of Object.entries(was)) for (const [i, chance] of Object.entries(byIndex)) {
    n++;
    if (Math.abs(D.loot[table].items[+i].chance - chance * 0.7) > 0.001) ok = false;
  }
  check(ok && n >= 60, `${n} loot tables drop Healing Draughts at 70% of their old chance`);
  // over many bandits: about 30% fewer (old chance 0.25)
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let got = 0;
  const N = 20000;
  for (let k = 0; k < N; k++) for (const x of INV.rollLoot('bandit', rnd, { mob: true }).items) if (INV.idOf(x) === 'healing_draught') got++;   // (as a fallen foe's: lootFor)
  const rate = got / N;
  // (round 32, owner: "make it 80% less overall drops": a common foe's items a fifth as often)
  check(Math.abs(rate - 0.25 * 0.7 * 0.2) < 0.006, `a bandit drops a Healing Draught ${(rate * 100).toFixed(1)}% of the time (was 25%, then 17.5%)`);
}
// 3. the round 23 bands and quest bosses drop something
{
  const bands = Object.keys(D.enemies).filter((k) => /^(wrecker|poacher|deserter)_/.test(k));
  check(bands.length === 12 && bands.every((k) => D.loot[D.loot_for_enemy[k]]), `all ${bands.length} new band foes have a loot table`);
  const bosses = Object.keys(D.bosses).filter((k) => k.startsWith('r23_'));
  check(bosses.every((k) => D.loot[D.bosses[k].loot]), `all ${bosses.length} round 23 quest bosses have a loot table`);
}
process.exit(failed ? 1 : 0);
