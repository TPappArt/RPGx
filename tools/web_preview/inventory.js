// RPGx Lab: coins, the bag, worn armour and weapon, two potion slots, loot, chests and the trader
// (browser Lab only so far).
//
// All items and numbers come from combat_data.json (tools/asset_gen/items_data.py): three armour
// sets (leather, iron, steel) with five pieces each (helmet, chest, gloves, legs, boots), the
// weapons, creature materials, three potions, loot tables, chests and the trader's stock.
// Armour: damage taken x K / (K + total armour), and x 0.7 while an Ironskin Tonic works
// (combat.js asks via playerCombat.takenMultiplier). Swiftwind Brew: speedMultiplier().
// Rarity (round 7, progression_data.py RARITIES): armour and weapons can be grey (no bonus), green
// (+1..+2 to one stat) or blue (+2..+5 to two stats, bosses only). A bag entry is {id, n} or, for
// a green or blue piece, {id, n: 1, r, s} (r = rarity, s = {str, agi, int} bonuses); worn pieces
// keep theirs in inv.mods[slot]. Loot and chest items are an id or {id, r, s} (idOf / modOf).
// 2026-10-26: a piece may also be better made, u = 1 or 2 ("+1", "+2": a weapon fights as if upgraded,
// armour gives more), purple (Epic: three stats) or orange (Legendary: leg = its id in
// items_data.LEGENDARY, with fixed stats, +2, and a proc). {id, r, s, u, leg}; a plain +1 piece is
// {id, r: 'grey', s: {}, u: 1}.
// No rendering here: run `node tools/web_preview/test_inventory.js`.
(function (root) {
  'use strict';
  const C = root.RPGxCombat || require('./combat.js');
  const DATA = C.DATA;
  const ITEMS = DATA.items;
  const SLOTS = DATA.armour_slots;
  const PICK_RANGE = 2.2;            // metres: how close you must be to pick up, open or talk

  const RARITY = DATA.progression.rarities;
  const UP = DATA.gear_upgrades || { max: 0, armour: 0, price: 0, chance: {}, epic: {} };
  const LEG = DATA.legendary || {};
  const STAT_KEYS = Object.keys(DATA.progression.stat_names);
  const itemOf = (id) => ITEMS[id] || null;
  const isGear = (id) => !!itemOf(id) && (itemOf(id).kind === 'armour' || itemOf(id).kind === 'weapon');
  const stacks = (id) => itemOf(id) && !isGear(id) && itemOf(id).kind !== 'armour' && itemOf(id).kind !== 'tool';
  // how many go in one bag slot (round 16: wood, stone and ore 50; the rest DATA.stack)
  const stackOf = (id) => (itemOf(id) && itemOf(id).stack) || DATA.stack;
  // Round 21b (owner, 2026-11-07: "all materials includong hammer in another matterial bag. separate from the bag. can buy
  // an upgrade +a number of slots in your bag around 10, for 10000gold. just once"): materials and tools go in the
  // materials bag (inv.mats, DATA.mat_bag.size places for materials; the tools have places of their own); the rest in the
  // bag (inv.bag, DATA.bag_size places, DATA.bag_upgrade.slots more once you bought the bigger bag: inv.bigBag).
  const MB = DATA.mat_bag || { size: 30, kinds: ['material', 'tool'] };
  const BU_ = DATA.bag_upgrade || { slots: 10, price: 10000, shop: 'tools' };
  // (round 34, owner: "meat is in the other bag": what you cook, raw meat, grain and cabbages, has bag 'mats')
  const isMat = (id) => !!itemOf(id) && (MB.kinds.includes(itemOf(id).kind) || itemOf(id).bag === 'mats');
  const isTool = (id) => !!itemOf(id) && itemOf(id).kind === 'tool';
  // An item in a loot bag, chest or reward: a plain id, or {id, r, s} for a green or blue piece.
  const idOf = (x) => (typeof x === 'string' ? x : (x && x.id) || null);
  function cleanStats(s) {
    const out = {};
    for (const k of STAT_KEYS) { const v = Math.floor(Number(s && s[k]) || 0); if (v > 0) out[k] = Math.min(v, 9); }
    return out;
  }
  // The rarity, bonuses, +1/+2 and legendary of an item (null for a plain grey one, or not gear).
  function modOf(x) {
    if (!x || typeof x !== 'object' || !isGear(x.id)) return null;
    const leg = x.leg && LEG[x.leg] && LEG[x.leg].base === x.id ? x.leg : null;
    // (round 18: a named one its own; round 34: an orange piece with no legend of its own is a plain Legendary, the dice's)
    const r = leg ? (LEG[leg].rarity || 'orange') : (RARITY[x.r] ? x.r : 'grey');
    const u = Math.max(0, Math.min(UP.max, Math.floor(Number(x.u) || 0)));
    if (r === 'grey' && !u) return null;
    const m = { r, s: r === 'grey' ? {} : cleanStats(leg ? LEG[leg].stats : x.s) };
    if (u) m.u = u;
    if (leg) m.leg = leg;
    return m;
  }
  const rarityOf = (x) => (modOf(x) ? modOf(x).r : 'grey');
  // Round 28 (owner, 2026-12-01: "add proposal 1": item levels): a piece of gear keeps `il`, the level of what gave it
  // (a foe, a quest, a shop's town), and `d`, how worn it is (100 new, 0 broken; "tax or no we need it"). Both ride
  // along with the piece wherever it goes (bag, worn, a crate, a loot bag, the save). A weapon's damage and a piece's
  // armour are measured against your level: x growth for each level it stands above you, the other way below.
  const IL = DATA.item_level || { weapon_growth: 1, armour_growth: 1, behind: 0, ahead: 0, price_step: 0, coin_step: 0, tier_bonus: {}, heroic_bonus: 0, max: 70 };
  const DUR = DATA.durability || { death: 0, fight: 0, broken_weapon: 1, repair_share: 0, warn: 0 };
  const clampIl = (v) => Math.max(1, Math.min(IL.max || 70, Math.round(v)));
  const MOUNTS = (DATA.mounts && DATA.mounts.kinds) || [];
  const mountOf = (id) => MOUNTS.find((m) => m.id === id) || null;
  const ilOf = (x) => (x && typeof x === 'object' && Number(x.il) > 0 ? clampIl(x.il) : 0);
  const durOf = (x) => (x && typeof x === 'object' && x.d !== undefined && x.d !== null ? Math.max(0, Math.min(100, Number(x.d) || 0)) : 100);
  // how much stronger (or weaker) a piece of item level `il` is than one at your level `level` ('weapon' or 'armour')
  function ilMult(kind, il, level) {
    if (!il || !level) return 1;
    const g = kind === 'weapon' ? IL.weapon_growth : IL.armour_growth;
    return Math.pow(g, Math.max(-IL.behind, Math.min(IL.ahead, il - level)));
  }
  const ilPrice = (il) => 1 + (IL.price_step || 0) * Math.max(0, (il || 1) - 1);
  // a gear entry's item level and wear, copied onto `o` (bag entries, crates, loot bags)
  function carry(o, x) {
    if (!x || typeof x !== 'object' || !isGear(o.id || x.id)) return o;
    if (ilOf(x)) o.il = ilOf(x);
    if (x.d !== undefined && x.d !== null && durOf(x) < 100) o.d = Math.round(durOf(x) * 10) / 10;
    return o;
  }
  // Round 14b: what the smith asks to take a piece from +u to +u+1 (items_data.py SMITH):
  // {to, gold, tier, count} or null (not gear, or as good as a smith can make it).
  const SM = DATA.smith || { max: 0, tiers: [], rarity_rank: {}, set_rank: {} };
  function upgradeCost(x) {
    const id = idOf(x), it = itemOf(id);
    if (!it || !isGear(id)) return null;
    const m = modOf(x) || { r: 'grey' }, u = m.u || 0;
    if (u >= SM.max) return null;
    const make = it.kind === 'weapon' ? (it.price >= 120 ? 2 : it.price >= 80 ? 1 : 0) : (SM.set_rank[it.set] || 0);
    const rank = u + (SM.rarity_rank[m.r] || 0) + make;
    // (round 28: past +5 the forge: iron and beast trophies for +6 and +7, a world boss's for +8 and +9, and it can fail)
    const tier = u >= 5 ? Math.min(SM.tiers.length - 1, u >= 7 ? 2 : 1) : Math.min(SM.tiers.length - 1, Math.floor(rank / 2));
    const base = m.leg ? Math.max(it.price, 140) : it.price;
    const chance = (SM.chance || {})[u + 1] || 1;
    return { to: u + 1, gold: Math.round(base * (SM.gold + SM.gold_step * (u + 1)) * (RARITY[m.r] ? RARITY[m.r].price : 1) * ilPrice(ilOf(x)) * (u >= 5 ? 2 : 1)),
      tier, count: 2 + (rank % 2) + (u >= 3 ? 1 : 0), chance };
  }
  const upOf = (x) => { const m = modOf(x); return m && m.u ? m.u : 0; };
  // An item's name: "Iron Kettle Helm +1", "Cinderwake +2" (2026-10-26)
  function nameOf(x) {
    const id = idOf(x), m = modOf(x);
    if (!itemOf(id)) return id || '';
    const base = m && m.leg ? LEG[m.leg].name : itemOf(id).name;
    return m && m.u ? `${base} +${m.u}` : base;
  }
  // Round 14 (owner: "+1 and +2 items need to give more stat points than normal ones"): what a piece
  // really gives: its stats, each +1 a step of its +1 / +2; a plain grey +1 / +2 piece its own stat
  // (a weapon's main one, armour its set's). Worked out when needed, so the stored stats stay as dropped.
  // Round 32 (owner, 2026-12-04: "balance the stats to the max lvl, add more stats to weapons on a high curve"): what a
  // piece's stats are worth grows with its item level, a weapon's on a steep curve (progression.stat_curve): the stored
  // numbers stay as dropped, x the curve when read. A +1, +2... still adds its own point a step on top.
  const CURVE = DATA.progression.stat_curve || null;
  function statMult(id, il) {
    if (!CURVE || !il || !itemOf(id)) return 1;
    const [a, b] = itemOf(id).kind === 'weapon' ? CURVE.weapon : CURVE.armour, n = Math.max(0, clampIl(il) - 1);
    return 1 + a * n + (b || 0) * n * n;
  }
  function upStats(m, id, il = 0) {
    if (!m) return {};
    const out = Object.assign({}, m.s), k = statMult(id, il);
    if (k !== 1) for (const key of Object.keys(out)) out[key] = Math.max(1, Math.round(out[key] * k));
    if (!m.u) return out;
    const per = (UP.stat || 1) * m.u, keys = STAT_KEYS.filter((k) => out[k] > 0);
    if (keys.length) for (const k of keys) out[k] += per;
    else {
      const it = itemOf(id) || {};
      const k = mainStat(id) || (UP.set_stat || {})[it.set] || 'str';
      out[k] = per;
    }
    return out;
  }
  const statsOf = (x) => upStats(modOf(x), idOf(x), ilOf(x));
  // "+2 Strength, +1 Agility"
  function statText(s) {
    return STAT_KEYS.filter((k) => s && s[k]).map((k) => `+${s[k]} ${DATA.progression.stat_names[k]}`).join(', ');
  }

  // A bag entry for a piece with its rarity (or a plain one).
  function withMod(o, mod) {
    if (!mod) return o;
    o.r = mod.r; o.s = Object.assign({}, mod.s);
    if (mod.u) o.u = mod.u;
    if (mod.leg) o.leg = mod.leg;
    return o;
  }
  const entry = (id, mod, il = 0, d = 100) => carry(withMod({ id, n: 1 }, mod), { id, il, d });
  const copyItem = (x) => (typeof x === 'string' ? x : carry(withMod({ id: x.id }, modOf(x) || { r: x.r || 'grey', s: x.s || {} }), x));

  class Inventory {
    constructor() {
      this.coins = 0;
      this.bag = [];                                       // [{id, n}]
      this.mats = [];                                      // round 21b: the materials bag [{id, n}] (materials and tools)
      this.bigBag = false;                                 // round 21b: the bigger bag bought (DATA.bag_upgrade.slots more places)
      this.equipped = {};                                  // slot -> item id
      for (const s of SLOTS) this.equipped[s] = null;
      this.equipped.weapon = null;                         // the weapon in your hand (an item id)
      this.mods = {};                                      // slot (or 'weapon') -> {r, s} of a worn green or blue piece
      this.belt = [];                                      // potion slots: the potion kind each holds
      for (let i = 0; i < DATA.belt_slots; i++) this.belt.push(null);
      this.buffs = {};                                     // kind -> {until, value} (potions at work)
      this.events = [];                                    // {type: 'gain'|'equip'|'unequip'|'weapon'|'belt'|'use'|'buy'|'sell'|'drop'|'full', ...}
      this.cls = null;                                     // round 14b: your path (from the talents); limits what you wear and hold
      this.ils = {};                                       // round 28: slot (or 'weapon') -> the worn piece's item level
      this.durs = {};                                      // round 28: slot (or 'weapon') -> how worn it is (100 new, 0 broken)
      this.level = 1;                                      // your level (the page keeps it up to date)
      this.stampIl = 0;                                    // the item level a piece gets when it has none (where you are)
      this.mounts = [];                                    // round 28: the mounts you own (DATA.mounts.kinds ids)
      this.mount = null;                                   // the one you ride
    }

    static starting() {
      const inv = new Inventory();
      inv.coins = DATA.start.coins;
      for (const id of DATA.start.items) inv.add(id, 1);
      inv.equipped.weapon = DATA.start.weapon;
      DATA.start.belt.forEach((id, i) => { inv.belt[i] = id; });
      inv.events.length = 0;
      return inv;
    }

    slotsUsed() { return this.bag.length; }
    // Round 21b: how many places each bag has, and how many the materials bag's materials take (tools don't count).
    bagSize() { return DATA.bag_size + (this.bigBag ? BU_.slots : 0); }
    matSize() { return MB.size; }
    matsUsed() { return this.mats.filter((e) => !isTool(e.id)).length; }
    // the list an item goes in ('mats' or 'bag'), and the list itself
    whichOf(id) { return isMat(id) ? 'mats' : 'bag'; }
    list(which) { return which === 'mats' ? this.mats : this.bag; }
    // Is there a free place for one more entry of item `id` in its bag?
    hasPlace(id) { return isMat(id) ? (isTool(id) || this.matsUsed() < MB.size) : this.bag.length < this.bagSize(); }
    count(id) { return this.list(this.whichOf(id)).filter((e) => e.id === id).reduce((n, e) => n + e.n, 0); }
    // How many more of `id` its bag takes (round 21b; was build.js roomFor).
    roomFor(id) {
      const L = this.list(this.whichOf(id));
      if (!stacks(id)) return isTool(id) ? 1 : Math.max(0, this.bagSize() - L.length);
      const stack = stackOf(id), free = isMat(id) ? MB.size - this.matsUsed() : this.bagSize() - L.length;
      let n = Math.max(0, free) * stack;
      for (const e of L) if (e.id === id && !e.r) n += Math.max(0, stack - e.n);
      return n;
    }
    // Would every one of `items` (ids or {id, r, s}) fit, each in a place of its own at worst? (quest rewards)
    fits(items) {
      let bag = 0, mats = 0;
      for (const x of items) { const id = idOf(x); if (!itemOf(id)) { bag++; continue; } if (isTool(id)) continue; if (isMat(id)) mats++; else bag++; }
      return this.bag.length + bag <= this.bagSize() && this.matsUsed() + mats <= MB.size;
    }
    // Round 21b: buy the bigger bag (once). 'have' | 'coins' | 'ok'.
    buyBigBag() {
      if (this.bigBag) return 'have';
      if (this.coins < BU_.price) return 'coins';
      this.coins -= BU_.price;
      this.bigBag = true;
      this.events.push({ type: 'big_bag', price: BU_.price, slots: BU_.slots });
      return 'ok';
    }

    // Put n of an item in the bag (stacking where it can). `x` is an id, or {id, r, s} for a green
    // or blue piece. Returns how many fit.
    add(x, n = 1) {
      const id = idOf(x);
      let mod = modOf(x);
      if (!itemOf(id) || n <= 0) return 0;
      const which = this.whichOf(id), L = this.list(which);          // (round 21b: materials and tools in the materials bag)
      let left = n;
      if (stacks(id)) {
        for (const e of L) {
          if (e.id !== id || e.n >= stackOf(id)) continue;
          const k = Math.min(left, stackOf(id) - e.n);
          e.n += k; left -= k;
          if (!left) break;
        }
      }
      // (round 28: a piece of gear that comes without an item level gets the level of where you are, or yours)
      const il = isGear(id) ? (ilOf(x) || clampIl(this.stampIl || this.level || 1)) : 0;
      if (mod && !mod.leg && il && !allowedAt(mod.r, il)) mod = modOf(gateRarity(Object.assign({ id }, withMod({}, mod)), il));   // (round 32)
      while (left > 0 && this.hasPlace(id)) {
        const k = stacks(id) ? Math.min(left, stackOf(id)) : 1;
        L.push(il ? carry(withMod({ id, n: k }, mod), { id, il, d: durOf(x) }) : withMod({ id, n: k }, mod));
        left -= k;
      }
      const got = n - left;
      if (got) this.events.push(mod ? { type: 'gain', id, n: got, r: mod.r, u: mod.u || 0, leg: mod.leg || null, il } : { type: 'gain', id, n: got, il });
      if (left) this.events.push({ type: 'full', id, n: left, bag: which });
      return got;
    }

    // Take n of an item out of the bag (from the last stacks first). Returns how many were taken.
    remove(id, n = 1) {
      let left = n;
      const L = this.list(this.whichOf(id));
      for (let i = L.length - 1; i >= 0 && left > 0; i--) {
        const e = L[i];
        if (e.id !== id) continue;
        const k = Math.min(left, e.n);
        e.n -= k; left -= k;
        if (!e.n) L.splice(i, 1);
      }
      return n - left;
    }

    // Round 14b: take up path `cls` (the first talent): what you wear that isn't for it goes into the
    // bag; a weapon that isn't goes too, and you take up one of the path's from the bag, or the path's
    // plain starter weapon (`starter`) if you carry none. Returns {cls, removed: [ids], weapon}.
    takePath(cls, starter) {
      this.cls = cls || null;
      const out = { cls: this.cls, removed: [], weapon: null };
      if (!this.cls) return out;
      for (const slot of SLOTS) {
        const id = this.equipped[slot];
        if (id && !this.allowed(id) && this.bag.length < this.bagSize()) { this.unequip(slot); out.removed.push(id); }
      }
      if (this.equipped.weapon && !this.allowed(this.equipped.weapon)) {
        const i = this.bag.findIndex((e) => itemOf(e.id) && itemOf(e.id).kind === 'weapon' && this.allowed(e.id));
        out.removed.push(this.equipped.weapon);
        if (i >= 0) { out.weapon = this.bag[i].id; this.equipAt(i); }
        else if (starter) { out.weapon = starter; this.holdWeapon(starter); }
      }
      return out;
    }

    // Round 14b: the smith. `where`: 'weapon' or an armour slot (what you wear), or a bag position.
    // What it is, as an item ({id, r, s, u, leg}), or null.
    gearAt(where) {
      if (typeof where === 'number') { const e = this.bag[where]; return e && isGear(e.id) ? e : null; }
      const id = this.equipped[where];
      return id ? Object.assign({ id }, this.mods[where] || {}, { il: this.ils[where] || 0, d: this.durs[where] === undefined ? 100 : this.durs[where] }) : null;
    }
    // How many materials of a smith's tier you carry.
    materials(tier) { return (SM.tiers[tier] || []).reduce((n, id) => n + this.count(id), 0); }
    // Can the smith take it a step further now? 'max' | 'coins' | 'materials' | null (yes).
    upgradeBlock(where) {
      const c = upgradeCost(this.gearAt(where));
      if (!c) return 'max';
      if (this.coins < c.gold) return 'coins';
      if (this.materials(c.tier) < c.count) return 'materials';
      return null;
    }
    // Pay and make it one + better (it stays where it is: worn, held or in the bag). Returns the cost or a reason.
    upgrade(where, random = Math.random) {
      const x = this.gearAt(where), c = upgradeCost(x), why = this.upgradeBlock(where);
      if (why) return why;
      this.coins -= c.gold;
      let left = c.count;
      const mats = (SM.tiers[c.tier] || []).slice().sort((a, b) => priceOf(a) - priceOf(b));   // the cheapest first
      for (const id of mats) { if (!left) break; left -= this.remove(id, Math.min(left, this.count(id))); }
      // (round 28: from +6 the forge can fail: the gold and the materials are gone, the piece stays as it was)
      if (c.chance < 1 && random() >= c.chance) {
        this.events.push({ type: 'upgrade_fail', id: x.id, u: c.to, gold: c.gold, tier: c.tier, count: c.count, chance: c.chance, where });
        return Object.assign({ failed: true }, c);
      }
      const m = Object.assign({ r: 'grey', s: {} }, modOf(x) || {}, { u: c.to });
      if (typeof where === 'number') Object.assign(this.bag[where], m);
      else this.mods[where] = m;
      this.events.push({ type: 'upgrade', id: x.id, u: c.to, gold: c.gold, tier: c.tier, count: c.count, where });
      return c;
    }
    // Round 28: buy a mount (from the stables, at its level); the first one is the one you ride. 'ok' | 'have' | 'level' | 'coins'.
    buyMount(id, level) {
      const M = mountOf(id);
      if (!M) return 'unknown';
      if (this.mounts.includes(id)) return 'have';
      if ((level || this.level) < M.level) return 'level';
      if (this.coins < M.price) return 'coins';
      this.coins -= M.price;
      this.mounts.push(id);
      if (!this.mount) this.mount = id;
      this.events.push({ type: 'mount', id, price: M.price });
      return 'ok';
    }
    // Round 28: roll a green, blue or purple piece's bonuses again (not a legendary or a named one) for gold.
    reforgeCost(where) {
      const x = this.gearAt(where), m = modOf(x);
      if (!x || !m || m.leg || !['green', 'blue', 'purple'].includes(m.r)) return null;
      return Math.max(1, Math.round(sellPrice(x) * ((DATA.reforge || {}).share || 1.5)));
    }
    reforge(where, random = Math.random) {
      const x = this.gearAt(where), gold = this.reforgeCost(where);
      if (gold === null) return 'no';
      if (this.coins < gold) return 'coins';
      const old = modOf(x), fresh = rollMod(x.id, old.r, random);
      const m = Object.assign({}, old, { s: fresh.s });
      this.coins -= gold;
      if (typeof where === 'number') { this.bag[where].s = Object.assign({}, m.s); }
      else this.mods[where] = m;
      this.events.push({ type: 'reforge', id: x.id, gold, s: m.s, where });
      return { gold, s: m.s };
    }
    // Round 28: wear. `points` off everything you wear (or the given slots); returns the slots that broke just now.
    wear(points, slots = null) {
      const broke = [];
      for (const slot of slots || SLOTS.concat(['weapon'])) {
        if (!this.equipped[slot]) continue;
        const was = this.durs[slot] === undefined ? 100 : this.durs[slot];
        const now = Math.max(0, Math.round((was - points) * 10) / 10);
        this.durs[slot] = now;
        if (was > 0 && now <= 0) broke.push(slot);
      }
      if (broke.length) this.events.push({ type: 'broke', slots: broke });
      return broke;
    }
    dur(slot) { return this.durs[slot] === undefined ? 100 : this.durs[slot]; }
    // The most worn piece you wear (0..100), for the warning by your portrait.
    worst() { let w = 100; for (const s of SLOTS.concat(['weapon'])) if (this.equipped[s]) w = Math.min(w, this.dur(s)); return w; }
    // What mending everything you wear costs (and each piece's share).
    repairCost() {
      let all = 0; const each = {};
      for (const slot of SLOTS.concat(['weapon'])) {
        const x = this.gearAt(slot);
        if (!x || x.d >= 100) continue;
        const c = Math.max(1, Math.round(priceOf(x.id) * (RARITY[rarityOf(x)] || RARITY.grey).price * ilPrice(ilOf(x)) * DUR.repair_share * (100 - x.d) / 100));
        each[slot] = c; all += c;
      }
      return { all, each };
    }
    repair() {
      const c = this.repairCost();
      if (!c.all) return 'none';
      if (this.coins < c.all) return 'coins';
      this.coins -= c.all;
      for (const slot of Object.keys(c.each)) this.durs[slot] = 100;
      this.events.push({ type: 'repair', gold: c.all, slots: Object.keys(c.each) });
      return c.all;
    }
    // Round 28: your gear score: the average item level of the five armour slots and the weapon (an empty one counts 0).
    gearScore() {
      const slots = SLOTS.concat(['weapon']);
      return Math.round(slots.reduce((n, s) => n + (this.equipped[s] ? (this.ils[s] || this.level || 1) : 0), 0) / slots.length);
    }
    // The held weapon's damage, x its item level against yours, halved while it is broken.
    weaponMult() {
      if (!this.equipped.weapon) return 1;
      return ilMult('weapon', this.ils.weapon || this.level, this.level) * (this.dur('weapon') <= 0 ? DUR.broken_weapon : 1);
    }
    // Round 28: a piece that has no item level yet (a save from before round 28) gets `level`.
    stampMissing(level) {
      const L = clampIl(level || 1);
      for (const e of this.bag) if (isGear(e.id) && !e.il) e.il = L;
      for (const s of SLOTS.concat(['weapon'])) if (this.equipped[s] && !this.ils[s]) this.ils[s] = L;
    }

    // Wear the armour piece (or take up the weapon) at bag position `index`; whatever was in that
    // slot goes into the bag. A potion goes into a potion slot instead.
    // May you wear or hold item id `id` on your path? (round 14b)
    allowed(id) { return classAllows(this.cls, id); }

    equipAt(index, force = false) {
      const e = this.bag[index];
      const it = e && itemOf(e.id);
      if (it && !force && !this.allowed(e.id)) { this.events.push({ type: 'refused', id: e.id, cls: this.cls }); return false; }
      if (it && it.kind === 'weapon') {
        const old = this.equipped.weapon, oldMod = this.mods.weapon, oldIl = this.ils.weapon || 0, oldD = this.dur('weapon');
        this.bag.splice(index, 1);
        this.equipped.weapon = e.id;
        this.mods.weapon = modOf(e);
        this.ils.weapon = ilOf(e) || this.level; this.durs.weapon = durOf(e);
        if (old) this.bag.splice(index, 0, entry(old, oldMod, oldIl, oldD));
        this.events.push({ type: 'weapon', id: e.id, old });
        return true;
      }
      if (it && it.kind === 'consumable') return this.toBelt(e.id) >= 0;
      if (!it || it.kind !== 'armour') return false;
      const old = this.equipped[it.slot], oldMod = this.mods[it.slot], oldIl = this.ils[it.slot] || 0, oldD = this.dur(it.slot);
      this.bag.splice(index, 1);
      this.equipped[it.slot] = e.id;
      this.mods[it.slot] = modOf(e);
      this.ils[it.slot] = ilOf(e) || this.level; this.durs[it.slot] = durOf(e);
      if (old) this.bag.splice(index, 0, entry(old, oldMod, oldIl, oldD));
      this.events.push({ type: 'equip', id: e.id, slot: it.slot, old });
      return true;
    }

    equip(id) {
      const i = this.bag.findIndex((e) => e.id === id);
      return i >= 0 && this.equipAt(i);
    }

    // Test tool (Lab tools → Weapons): hold this weapon now. The one you held goes into the bag.
    holdWeapon(id, force = false) {
      if (!itemOf(id) || itemOf(id).kind !== 'weapon' || this.equipped.weapon === id) return false;
      if (!force && !this.allowed(id)) { this.events.push({ type: 'refused', id, cls: this.cls }); return false; }
      const old = this.equipped.weapon;
      const i = this.bag.findIndex((e) => e.id === id);
      if (i >= 0) return this.equipAt(i, force);
      const oldMod = this.mods.weapon, oldIl = this.ils.weapon || 0, oldD = this.dur('weapon');
      this.equipped.weapon = id;
      this.mods.weapon = null;
      this.ils.weapon = clampIl(this.stampIl || this.level || 1); this.durs.weapon = 100;
      if (old && this.bag.length < this.bagSize() && !this.count(old)) this.bag.push(entry(old, oldMod, oldIl, oldD));
      this.events.push({ type: 'weapon', id, old });
      return true;
    }

    // ---- potion slots
    // Put a potion kind in a slot (the first free one, or the first slot). Returns the slot or -1.
    toBelt(id, slot = -1) {
      const it = itemOf(id);
      if (!it || it.kind !== 'consumable') return -1;
      if (slot < 0) {
        slot = this.belt.indexOf(id);
        if (slot >= 0) return slot;                        // already in a slot
        slot = this.belt.indexOf(null);
        if (slot < 0) slot = 0;
      }
      this.belt[slot] = id;
      this.events.push({ type: 'belt', id, slot });
      return slot;
    }
    clearBelt(slot) {
      if (!this.belt[slot]) return false;
      this.belt[slot] = null;
      this.events.push({ type: 'belt', id: null, slot });
      return true;
    }
    // Drink the potion in a slot (it must still be in the bag).
    useBelt(slot, combatant) {
      const id = this.belt[slot];
      return !!id && this.use(id, combatant);
    }

    // Round 10 (owner: "add a drop item feature in the bags"): take the whole entry at bag position
    // `index` out (a stack comes out whole). Returns its items, one per piece, for a loot bag on the
    // ground (Pickups.drop): you can pick them up again. A potion slot whose potion is all gone empties.
    dropAt(index, which = 'bag') {
      const L = this.list(which), e = L[index];
      if (!e) return [];
      L.splice(index, 1);
      const items = [];
      for (let k = 0; k < e.n; k++) items.push(e.r !== undefined || e.il ? copyItem(e) : e.id);
      for (let i = 0; i < this.belt.length; i++) if (this.belt[i] && !this.count(this.belt[i])) this.belt[i] = null;
      this.events.push(e.r !== undefined ? { type: 'drop', id: e.id, n: e.n, r: e.r } : { type: 'drop', id: e.id, n: e.n });
      return items;
    }

    // ---- potions at work
    buffLeft(kind, time) { const b = this.buffs[kind]; return b && b.until > time ? b.until - time : 0; }
    speedMultiplier(time) { return (this.buffLeft('swift', time) > 0 ? this.buffs.swift.value : 1) * this.fedBy('light', time); }
    // Round 31: food at work: 'hearty' (you take less), 'fire' (you hit harder), 'light' (you run faster)
    // (round 34: `value` is the meals' together: mealValue)
    // (round 38, owner: "multiplet type of food can be used at the same time": each kind of meal works on its own, side by
    // side: buffs.meals, by effect: {until, value, effect, id, n})
    meal(effect, time) { const f = this.buffs.meals && this.buffs.meals[effect]; return f && f.until > time ? f : null; }
    fedBy(effect, time) { const f = this.meal(effect, time); return f ? f.value : 1; }
    // how many meals of that kind (`effect`), or how many kinds of meal are working (none given)
    fedMeals(time, effect = null) {
      if (effect) { const f = this.meal(effect, time); return f ? f.n || 1 : 0; }
      return this.meals(time).length;
    }
    // the meals working now, the latest eaten first: [{effect, id, n, value, left}]
    meals(time) {
      return Object.values(this.buffs.meals || {}).filter((f) => f.until > time).sort((a, b) => (b.at || 0) - (a.at || 0))
        .map((f) => ({ effect: f.effect, id: f.id, n: f.n || 1, value: f.value, left: f.until - time }));
    }
    foodDamage(time) { return this.fedBy('fire', time); }
    // Round 32: the fields' food: 'well' (your health x value) and 'warm' (value of your health back a second)
    foodHealth(time) { return this.fedBy('well', time); }
    foodRegen(time) { const f = this.meal('warm', time); return f ? f.value : 0; }

    unequip(slot) {
      const id = this.equipped[slot];
      if (!id || slot === 'weapon') return false;
      if (this.bag.length >= this.bagSize()) { this.events.push({ type: 'full', id, n: 1, bag: 'bag' }); return false; }
      this.bag.push(entry(id, this.mods[slot], this.ils[slot] || 0, this.dur(slot)));
      this.equipped[slot] = null;
      this.mods[slot] = null;
      delete this.ils[slot]; delete this.durs[slot];
      this.events.push({ type: 'unequip', id, slot });
      return true;
    }

    armour() {
      let a = 0;
      for (const s of SLOTS) {
        if (!this.equipped[s]) continue;
        const u = (this.mods[s] && this.mods[s].u) || 0;                 // a +1 / +2 piece gives more
        if (this.dur(s) <= 0) continue;                                   // (round 28: a broken piece gives nothing)
        a += itemOf(this.equipped[s]).armour * (1 + UP.armour * u) * ilMult('armour', this.ils[s] || this.level, this.level);
      }
      return Math.round(a);
    }
    // The held weapon's +1 / +2 (combat.js Combatant.itemLevel) and its legendary, if any.
    weaponUp() { return (this.equipped.weapon && this.mods.weapon && this.mods.weapon.u) || 0; }
    legendary() { const m = this.equipped.weapon && this.mods.weapon; return m && m.leg ? LEG[m.leg] : null; }

    // Share of a hit's damage that gets through armour and tonics (1 = none stopped).
    damageTaken(time = 0) {
      const armour = DATA.armour_k / (DATA.armour_k + this.armour());
      return armour * (this.buffLeft('ironskin', time) > 0 ? this.buffs.ironskin.value : 1) * this.fedBy('hearty', time);
    }

    // Stat bonuses of everything worn and held ({str, agi, int}).
    gearStats() {
      const out = {};
      for (const k of STAT_KEYS) out[k] = 0;
      for (const slot of SLOTS.concat(['weapon'])) {
        const m = this.equipped[slot] && this.mods[slot];
        if (m && this.dur(slot) > 0) { const s = upStats(m, this.equipped[slot], this.ils[slot] || this.level); for (const k of STAT_KEYS) out[k] += s[k] || 0; }
      }
      return out;
    }
    // The worn piece in a slot as {id, r, s} (r 'grey' when plain), or null.
    worn(slot) {
      const id = this.equipped[slot];
      if (!id) return null;
      const m = this.mods[slot];
      return carry(m ? withMod({ id }, m) : { id, r: 'grey', s: {} }, { id, il: this.ils[slot] || 0, d: this.dur(slot) });
    }

    // Which armour set each slot shows ({slot: 'iron' | null}).
    look() {
      const out = {};
      for (const s of SLOTS) out[s] = this.equipped[s] ? itemOf(this.equipped[s]).set : null;
      return out;
    }

    // Use a potion on `combatant`. Returns false when nothing happened (none left, full health).
    // Round 31: raw meat cooks (all of it at once) when `opts.fire` (you stand by a fire), else it waits for one; food
    // heals and gives its buff even at full health (the one food buff you have is replaced).
    use(id, combatant, opts = {}) {
      const it = itemOf(id);
      if (!it || it.kind !== 'consumable' || !this.count(id) || !combatant || combatant.dead) return false;
      if (it.cooks) {
        if (!opts.fire) { this.events.push({ type: 'need_fire', id }); return false; }
        const n = this.count(id);
        this.remove(id, n);
        const got = this.add(it.cooks, n);
        if (got < n) this.add(id, n - got);                 // (no room for all of it: the rest stays raw)
        this.events.push({ type: 'cooked', id, to: it.cooks, n: got });
        return got > 0;
      }
      if (it.food) {
        const amount = Math.round(combatant.maxHealth * (it.heal || 0));
        if (amount && combatant.health < combatant.maxHealth) {
          combatant.health = Math.min(combatant.maxHealth, combatant.health + amount);
          combatant.cw.events.push({ type: 'heal', who: combatant, amount });
        }
        // (round 34, owner: "cooking stacks to 5 x"; chose "Eating the same meal again adds to its effect, up to 5 times"):
        // the same food again while it works adds a meal (up to food_stack) and starts its time again
        // (round 38: another kind works beside it; a food of the same effect would take its place)
        const M = this.buffs.meals || (this.buffs.meals = {}), eff = it.food.effect, now = combatant.cw.time, f = M[eff];
        const n = f && f.id === id && f.until > now ? Math.min(DATA.food_stack || 1, (f.n || 1) + 1) : 1;
        M[eff] = { until: now + it.food.seconds, value: mealValue(it.food, n), effect: eff, id, n, at: now };
        this.remove(id, 1);
        this.events.push({ type: 'use', id, food: true, n });
        return true;
      }
      if (it.heal) {
        if (combatant.health >= combatant.maxHealth) { this.events.push({ type: 'full_health', id }); return false; }
        const amount = Math.round(combatant.maxHealth * it.heal);
        combatant.health = Math.min(combatant.maxHealth, combatant.health + amount);
        combatant.cw.events.push({ type: 'heal', who: combatant, amount });
      }
      if (it.buff) this.buffs[it.buff.kind] = { until: combatant.cw.time + it.buff.seconds, value: it.buff.value };
      this.remove(id, 1);
      this.events.push({ type: 'use', id });
      return true;
    }

    save() {
      const mods = {};
      for (const [k, m] of Object.entries(this.mods)) if (m && this.equipped[k]) mods[k] = withMod({}, m);
      // (round 28: a gear entry also keeps its item level and wear, the 7th and 8th of its row)
      return { coins: this.coins, bag: this.bag.map((e) => (e.r || e.il ? [e.id, e.n, e.r || null, e.r ? Object.assign({}, e.s) : null, e.u || 0, e.leg || null, e.il || 0, durOf(e)] : [e.id, e.n])),
        mats: this.mats.map((e) => [e.id, e.n]), big: this.bigBag ? 1 : 0,
        equipped: Object.assign({}, this.equipped), mods, belt: this.belt.slice(), ils: Object.assign({}, this.ils), durs: Object.assign({}, this.durs),
        mounts: this.mounts.slice(), mount: this.mount };
    }

    static load(saved) {
      const inv = Inventory.starting();
      if (!saved || typeof saved.coins !== 'number') return inv;
      inv.coins = Math.max(0, Math.floor(saved.coins));
      inv.bigBag = !!saved.big;
      inv.bag = [];
      inv.mats = [];
      // (round 21b: a save from before the materials bag has its materials and tools in the bag: they move across,
      // stacked again; an old bag of 24 places always fits the materials bag's 30)
      for (const [id, n, r, st, u, leg, il, d] of (saved.mats || []).concat(saved.bag || [])) {
        if (!itemOf(id) || !(n > 0)) continue;
        if (isMat(id)) { inv.add(id, stacks(id) ? Math.floor(n) : 1); continue; }
        const mod = modOf({ id, r: r || undefined, s: st || {}, u, leg });
        const e = mod ? entry(id, mod) : { id, n: Math.min(n, stacks(id) ? stackOf(id) : 1) };
        inv.bag.push(carry(e, { id, il, d }));
      }
      inv.bag = inv.bag.slice(0, inv.bagSize());
      for (const s of SLOTS) {
        const id = saved.equipped && saved.equipped[s];
        inv.equipped[s] = id && itemOf(id) && itemOf(id).slot === s ? id : null;
      }
      const w = saved.equipped && saved.equipped.weapon;
      if (w && itemOf(w) && itemOf(w).kind === 'weapon') inv.equipped.weapon = w;
      inv.mods = {};
      for (const slot of SLOTS.concat(['weapon'])) {
        const m = saved.mods && saved.mods[slot];
        if (m && inv.equipped[slot]) inv.mods[slot] = modOf({ id: inv.equipped[slot], r: m.r, s: m.s, u: m.u, leg: m.leg });
        if (inv.equipped[slot] && saved.ils && saved.ils[slot]) inv.ils[slot] = clampIl(saved.ils[slot]);
        if (inv.equipped[slot] && saved.durs && saved.durs[slot] !== undefined) inv.durs[slot] = durOf({ d: saved.durs[slot] });
      }
      inv.mounts = Array.isArray(saved.mounts) ? saved.mounts.filter((id) => mountOf(id)) : [];
      inv.mount = inv.mounts.includes(saved.mount) ? saved.mount : (inv.mounts[0] || null);
      if (Array.isArray(saved.belt)) {
        inv.belt = inv.belt.map((_, i) => (itemOf(saved.belt[i]) && itemOf(saved.belt[i]).kind === 'consumable' ? saved.belt[i] : null));
      }
      inv.events.length = 0;
      return inv;
    }
  }

  // ------------------------------------------------------------- loot

  // What `n` meals of a food give together (round 34): its effect's step `per` n times (1 + per x n for the multipliers;
  // warm: per x n of your health a second). A food with no step: its value.
  function mealValue(food, n = 1) {
    if (!food) return 1;
    if (food.per === undefined) return food.value;
    return food.effect === 'warm' ? Math.round(food.per * n * 10000) / 10000 : Math.round((1 + food.per * n) * 10000) / 10000;
  }

  function randomPiece(set, random) {
    return set + '_' + SLOTS[Math.floor(random() * SLOTS.length) % SLOTS.length];
  }

  // The stat a weapon is made for: melee Strength, staff and wand Intellect, bows and guns Agility.
  function mainStat(id) {
    const w = DATA.weapons[id];
    if (!w) return null;
    if (DATA.progression.magic.includes(id)) return 'int';
    return DATA.progression.melee.includes(id) ? 'str' : 'agi';      // (round 14b: the dagger is a Ranger's: Agility)
  }
  // round 14b: may a holder of path `cls` use item id `id`? (talents_data.py CLASSES)
  function classAllows(cls, id) {
    const C = (DATA.talents && DATA.talents.classes) || {}, it = itemOf(id);
    if (!cls || !C[cls] || !it) return true;
    if (it.kind === 'weapon') return C[cls].weapons.includes(it.weapon);
    if (it.kind === 'armour') return C[cls].armour.includes(it.set);
    return true;
  }

  // Give a piece its rarity: grey stays a plain id; green gets one stat (+1..+2), blue two
  // (+2..+5 each). Weapons usually get their main stat first. `stats` fixes which ones.
  function rollMod(id, rarity, random, stats) {
    const spec = RARITY[rarity];
    if (!isGear(id) || !spec || !spec.stats) return id;
    const pool = STAT_KEYS.slice(), picks = [];
    const main = mainStat(id);
    // round 14b: armour rolls its set's stats (cloth Int/Agi, leather Agi/Int, mail Agi/Str, plate Str/Agi)
    const own = itemOf(id).kind === 'armour' ? ((DATA.set_stats || {})[itemOf(id).set] || []) : [];
    for (let k = 0; k < spec.stats; k++) {
      let pick = stats && stats[k];
      if (!pick && own.length) { const left = own.filter((x) => !picks.includes(x)); if (left.length) pick = k === 0 && random() < 0.4 && left[1] ? left[1] : left[0]; }
      if (!pick && k === 0 && main && random() < 0.75) pick = main;
      if (!pick || pool.indexOf(pick) < 0) pick = pool[Math.floor(random() * pool.length) % pool.length];
      pool.splice(pool.indexOf(pick), 1);
      picks.push(pick);
    }
    const [lo, hi] = spec.range, s = {};
    for (const p of picks) s[p] = lo + Math.floor(random() * (hi - lo + 1));
    return { id, r: rarity, s };
  }

  // Round 32 (owner: "Epic items show up a bit fast. Lets start handing blue reward level 6 plus and give epics from 20"):
  // a piece above its level's colour comes down a step at a time (purple to blue keeps its two best stats, blue to green
  // its best, at most +2). Named weapons keep theirs (namedFor only offers the ones a level may have).
  const GATE = DATA.rarity_gate || { blue: 0, purple: 0 };
  const allowedAt = (r, level) => !(level && ((r === 'orange' && level < (GATE.orange || GATE.purple)) || (r === 'purple' && level < GATE.purple) || (r === 'blue' && level < GATE.blue)));
  function gateRarity(x, level) {
    if (!x || typeof x !== 'object' || !level || x.leg || allowedAt(x.r, level)) return x;
    const out = Object.assign({}, x, { s: Object.assign({}, x.s || {}) });
    while (!allowedAt(out.r, level)) {
      out.r = out.r === 'orange' ? 'purple' : out.r === 'purple' ? 'blue' : 'green';
      const keys = Object.keys(out.s).sort((a, b) => out.s[b] - out.s[a]);
      for (const k of keys.slice(out.r === 'blue' ? 2 : 1)) delete out.s[k];
      if (out.r === 'green') for (const k of Object.keys(out.s)) out.s[k] = Math.min(2, out.s[k]);
    }
    return out;
  }

  // A piece as it drops better made: {id, r, s, u} (or the plain id for a plain grey piece).
  function withUp(x, u) {
    if (!u) return x;
    return typeof x === 'string' ? { id: x, r: 'grey', s: {}, u } : Object.assign({}, x, { u });
  }
  // A legendary as it drops: its staff or gun, orange, its stats, +2. (Round 18: a named weapon the same
  // way, blue or purple, +1 or +2: items_data.py NAMED.)
  function legendaryItem(lid) {
    const l = LEG[lid];
    return l ? { id: l.base, r: l.rarity || 'orange', s: Object.assign({}, l.stats), u: l.u || UP.drop_max || 2, leg: lid } : null;
  }
  const isNamed = (lid) => !!LEG[lid] && (LEG[lid].rarity || 'orange') !== 'orange';
  // Round 18: a named weapon a foe at `level` may drop (not the quest rewards): one from `level` - 20 to
  // `level` + 3, the path's weapons first; null when none.
  function namedFor(level, random, cls) {
    const all = Object.keys(LEG).filter((k) => isNamed(k) && !LEG[k].quest && LEG[k].level <= level + 3 && LEG[k].level >= level - 20 && allowedAt(LEG[k].rarity, level));
    const mine = cls ? all.filter((k) => classAllows(cls, LEG[k].base)) : all;
    const list = mine.length ? mine : all;
    return list.length ? legendaryItem(list[Math.floor(random() * list.length) % list.length]) : null;
  }
  // Round 34 (owner, 2026-12-05: "Mostly white level weapons, then a lot less for each level. put a drop chance on every
  // item and when you pick roll a dice for each type [legendary 1%, do a roll if not epic 10%, do a roll blue 35% etc]";
  // the owner chose the "Mostly white" odds): a piece's colour, a die for each colour from the top (DATA.rarity_roll):
  // Legendary, if not Epic, if not blue, if not green, else white ('grey'). Colours its level may not have are not rolled.
  // `floor`: the least it may be (a boss's: blue).
  const RR = DATA.rarity_roll || null;
  const RANKS = ['grey', 'green', 'blue', 'purple', 'orange'];
  function rollRarity(random, level, floor = 'grey') {
    if (!RR) return floor;
    for (const r of RR.order) {
      if (RANKS.indexOf(r) <= RANKS.indexOf(floor)) break;
      if (!allowedAt(r, level)) continue;
      if (random() < (RR.chance[r] || 0)) return r;
    }
    return floor;
  }
  // A Legendary piece: the base's own legend when it has one (Cinderwake for a staff, Thunderhead for a gun), else a
  // plain Legendary (orange, three big stats)
  function legendaryOf(id, random) {
    const own = Object.keys(LEG).filter((k) => !isNamed(k) && !LEG[k].quest && LEG[k].base === id);
    if (own.length) return legendaryItem(own[Math.floor(random() * own.length) % own.length]);
    return rollMod(id, 'orange', random);
  }

  // The drop tier of a loot table (items_data.tier_of): 'world', 'dungeon', 'elite', 'boss', 'world_boss', 'raid'.
  const tierOf = (t) => t.tier || (t.boss ? 'boss' : (t.zone || 'world'));

  // What a fallen creature or enemy drops: {coins, items: [id or {id, r, s, u, leg}]}. Armour and
  // weapons come out green with the zone's chance (more in the dungeon), always blue from a boss;
  // 2026-10-26: now and then +1 or +2 (more the tougher the foe), a weapon now and then purple, and
  // the legendaries where a table lists them. opts.tier: roll as an 'elite' (a group's leader).
  // Round 14d: opts.cls (your path, talents_data.CLASSES): armour of a set your path cannot wear comes as
  // the best set it can that is no better (steel -> iron for a Ranger, cloth or leather for a Mage; a
  // Warrior's leather stays leather), and a weapon from a list comes as one your path can use when the
  // list has one.
  const SET_RANK = { cloth: 0, leather: 0, iron: 1, steel: 2 };
  function setFor(set, cls, random) {
    const C = cls && DATA.talents && DATA.talents.classes && DATA.talents.classes[cls];
    if (!C || C.armour.includes(set)) return set;
    const fits = C.armour.filter((x) => (SET_RANK[x] || 0) <= (SET_RANK[set] || 0));
    if (!fits.length) return set;
    const best = Math.max(...fits.map((x) => SET_RANK[x] || 0));
    const top = fits.filter((x) => (SET_RANK[x] || 0) === best);
    return top[Math.floor(random() * top.length) % top.length];
  }
  function weaponsFor(list, cls) {
    if (!cls) return list;
    const mine = list.filter((id) => classAllows(cls, id));
    return mine.length ? mine : list;
  }
  function rollLoot(tableId, random, opts = {}) {
    const t = DATA.loot[tableId];
    if (!t) return { coins: 0, items: [] };
    const [lo, hi] = t.coins;
    const tier = opts.tier || tierOf(t);
    // (round 28: coins grow with the foe's level, and gear comes at its item level, opts.il)
    const coinK = opts.level ? 1 + (IL.coin_step || 0) * Math.max(0, opts.level - 1) : 1;
    const out = { coins: Math.round((lo + Math.floor(random() * (hi - lo + 1))) * (opts.tier === 'elite' ? 2 : 1) * coinK), items: [] };
    const green = DATA.progression.green_chance[t.zone || 'world'] || 0;
    const [up1, up2] = UP.chance[tier] || [0, 0];
    const gear = (id, e) => {
      if (!isGear(id)) return id;
      let r;
      if (e.rarity) r = e.rarity;
      else if (RR) r = rollRarity(random, opts.il || opts.level || 0, opts.floor || (t.boss ? (RR.floor.boss || 'blue') : 'grey'));     // (round 34: the dice; round 36: a floor of the caller's, the Rift Trial's chest)
      else {
        r = t.boss ? 'blue' : (random() < green ? 'green' : 'grey');
        if (itemOf(id).kind === 'weapon' && random() < (UP.epic[tier] || 0)) r = 'purple';
      }
      const roll = random();
      const u = e.u !== undefined ? e.u : roll < up2 ? 2 : roll < up1 ? 1 : 0;
      const base = r === 'orange' ? legendaryOf(id, random) : rollMod(id, r, random, e.stats);
      const x = withUp(base, Math.min(UP.drop_max || UP.max, base && base.leg ? base.u : u));
      const g = gateRarity(x, opts.il || opts.level || 0);
      return opts.il ? carry(typeof g === 'string' ? { id: g, r: 'grey', s: {} } : g, { id, il: opts.il }) : g;
    };
    // (round 32, owner: "make it 80% less overall drops": a common foe's items drop a fifth as often; not meat or
    // materials, which cooking, quests and the smith need)
    const DR = DATA.drop_rate || null;
    const rate = DR && opts.mob && !t.boss && DR.tiers.includes(tier) ? DR.mobs : 1;      // (a foe's drop: lootFor; not a chest's)
    const thin = (e) => rate < 1 && !(e.item && ((DR.keep || []).includes(e.item) || (itemOf(e.item) && itemOf(e.item).kind === 'material')));
    // (round 34, owner: "mats drop from less of the monsters that you kill not all of them"): a foe drops materials and
    // meat at all only now and then (drop_rate.mats_kill); a chest's or a boss's as before
    const isMatDrop = (e) => !!e.item && !!itemOf(e.item) && (itemOf(e.item).kind === 'material' || (DR && (DR.keep || []).includes(e.item)) || itemOf(e.item).bag === 'mats');
    const matsHere = !(DR && opts.mob && !t.boss && DR.mats_kill !== undefined && DR.tiers.includes(tier)) || random() < DR.mats_kill;
    for (const e of t.items) {
      if (!matsHere && isMatDrop(e)) continue;
      if (random() >= e.chance * (thin(e) ? rate : 1)) continue;
      if (e.legendary_of) { const it = legendaryItem(e.legendary_of[Math.floor(random() * e.legendary_of.length) % e.legendary_of.length]); if (it) out.items.push(opts.il ? carry(it, { id: it.id, il: opts.il }) : it); continue; }
      if (e.set) { const set = setFor(e.set, opts.cls, random); out.items.push(gear(e.slot ? set + '_' + e.slot : randomPiece(set, random), e)); continue; }   // (round 25: `slot`, one piece)
      if (e.weapon_of) { const ws = weaponsFor(e.weapon_of, opts.cls); out.items.push(gear(ws[Math.floor(random() * ws.length) % ws.length], e)); continue; }
      const [a, b] = e.count || [1, 1];
      const n = a + Math.floor(random() * (b - a + 1));
      for (let k = 0; k < n; k++) out.items.push(gear(e.item, e));
    }
    return out;
  }

  function lootTableFor(combatant) {
    if (combatant.lootTable) return combatant.lootTable;               // (round 13: a boss fight's own, bossfight.js)
    if (combatant.wild || combatant.boss) return combatant.profile.loot;
    return DATA.loot_for_enemy[combatant.id] || null;
  }

  // What a fallen foe drops (round 13): its loot table; an elite's rolls as "elite" (better odds of
  // +1 / +2 and purple, twice the coins) and twice over (combat_data.json "levels" "elite" "rolls").
  // (round 14d: opts.cls, your path: see rollLoot)
  function lootFor(combatant, random, opts = {}) {
    const table = lootTableFor(combatant);
    if (!table) return null;
    // (round 18: group leaders, chiefs and beasts, world bosses and the raid now and then drop a named weapon)
    // (round 28: what it drops comes at its level, a little more for a tougher one; a Heroic dungeon's more again)
    const baseTier = DATA.loot[table] ? tierOf(DATA.loot[table]) : 'world';
    const myTier = combatant.elite ? (combatant.chief ? 'chief' : 'elite') : baseTier;
    const lvl = combatant.level || 1;
    const il = clampIl(lvl + ((IL.tier_bonus || {})[myTier] || 0) + (opts.heroic ? IL.heroic_bonus || 0 : 0));
    opts = Object.assign({}, opts, { il, level: lvl, mob: true });
    const named = (out, tier) => {
      const chance = (DATA.named_drop || {})[tier] || 0;
      if (chance && random() < chance) { const it = namedFor(combatant.level || 1, random, opts.cls); if (it) out.items.push(carry(it, { id: it.id, il })); }
      return out;
    };
    if (!combatant.elite) return named(rollLoot(table, random, opts), baseTier);
    const E = (combatant.chief && DATA.levels && DATA.levels.chief) || (DATA.levels && DATA.levels.elite) || {};    // (round 20: a chief)
    const out = rollLoot(table, random, Object.assign({}, opts, { tier: 'elite' }));
    for (let k = 1; k < (E.rolls || 1); k++) out.items.push(...rollLoot(table, random, Object.assign({}, opts, { tier: 'elite' })).items);
    return named(out, myTier);
  }

  // ------------------------------------------------------------- things to pick up and open

  // Loot bags on the ground and the chests out in the land. The player picks up or opens the
  // nearest one in reach with the interact key (G) or by tapping it.
  class Pickups {
    constructor(chests = [], ground = []) {
      this.items = [];
      this._next = 1;
      this.events = [];
      for (const c of chests) {
        const spec = DATA.chests[c.id];
        if (!spec) continue;
        // (round 25: a chest with a loot `table` rolls it for your path the first time it is opened, and again each time it
        // fills; `guard`: the world boss that keeps it locked while it stands, the page asks)
        this.items.push({ id: this._next++, kind: 'chest', chestId: c.id, pos: { x: c.pos[0], y: c.pos[1], z: c.pos[2] },
          yaw: c.yaw || 0, coins: spec.coins, items: spec.items.map(copyItem), open: false,
          table: spec.table || null, rolled: false, guard: c.guard || null });
      }
      // weapons lying in the land: picked up like a loot bag, but they never vanish
      this.groundIds = [];
      for (const g of ground) {
        const item = DATA.ground_items[g.id];
        if (!item) continue;
        this.items.push({ id: this._next++, kind: 'ground', groundId: g.id, pos: { x: g.pos[0], y: g.pos[1], z: g.pos[2] },
          yaw: g.yaw || 0, coins: 0, items: [item], open: false });
        this.groundIds.push(g.id);
      }
    }

    // For the save slots (saves.js): chests that were opened or emptied, weapons taken from the land.
    // Loot bags are not kept (they vanish after two minutes anyway).
    state() {
      const out = { chests: {}, ground: [] };
      for (const p of this.items) {
        if (p.kind !== 'chest' || !p.chestId) continue;             // (a golden chest is not saved)
        const spec = DATA.chests[p.chestId];
        if (p.open || p.rolled || p.coins !== spec.coins || p.items.length !== spec.items.length) out.chests[p.chestId] = { open: p.open, coins: p.coins, items: p.items.map(copyItem), ...(p.rolled ? { rolled: true } : {}) };
        // round 14b: how long until it fills again (seconds of play)
        if (p.open && p.openedAt != null && this._time != null) out.chests[p.chestId].refill = Math.max(0, Math.round(p.openedAt + (DATA.chest_respawn || 0) - this._time));
      }
      const here = new Set(this.items.filter((p) => p.kind === 'ground').map((p) => p.groundId));
      out.ground = this.groundIds.filter((g) => !here.has(g));
      return out;
    }
    restore(state) {
      if (!state) return;
      for (const p of this.items) {
        const c = p.kind === 'chest' && state.chests && state.chests[p.chestId];
        if (!c) continue;
        p.open = !!c.open;
        if (p.open && typeof c.refill === 'number') p.refillLeft = c.refill;       // (round 14b: picked up by the first update)
        p.coins = Math.max(0, Number(c.coins) || 0);
        p.items = (c.items || []).filter((x) => ITEMS[idOf(x)]).map(copyItem);
        if (p.table) p.rolled = !!c.rolled || p.open;
      }
      const taken = new Set(state.ground || []);
      this.items = this.items.filter((p) => p.kind !== 'ground' || !taken.has(p.groundId));
    }

    // A chest that appears (round 9: the golden chest at the end of a dungeon, when its boss falls).
    // It is not kept in the save: the dungeon fills afresh every visit.
    addChest(pos, yaw, loot, gold = true) {
      const chest = { id: this._next++, kind: 'chest', chestId: null, gold, pos: { x: pos.x, y: pos.y, z: pos.z }, yaw: yaw || 0,
        coins: loot.coins, items: loot.items.map(copyItem), open: false };
      this.items.push(chest);
      this.events.push({ type: 'drop', pickup: chest });
      return chest;
    }

    // Take chests and bags out (leaving a dungeon takes its golden chest with it).
    removeWhere(fn) {
      for (const p of this.items.slice()) {
        if (!fn(p)) continue;
        this.items.splice(this.items.indexOf(p), 1);
        this.events.push({ type: 'expire', pickup: p });
      }
    }

    // A bag where something fell. Bags vanish after `life` seconds.
    drop(pos, loot, time, life = 120) {
      if (!loot.coins && !loot.items.length) return null;
      const bag = { id: this._next++, kind: 'bag', pos: { x: pos.x, y: pos.y, z: pos.z }, coins: loot.coins, items: loot.items.map(copyItem),
        open: false, until: time + life };
      this.items.push(bag);
      this.events.push({ type: 'drop', pickup: bag });
      return bag;
    }

    nearest(pos, range = PICK_RANGE) {
      let best = null, bestD = range;
      for (const p of this.items) {
        if (p.open) continue;
        const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z);
        if (d < bestD && Math.abs(p.pos.y - pos.y) < 2.5) { best = p; bestD = d; }
      }
      return best;
    }

    // Take what fits into `inv`. A bag disappears once empty; a chest stays, open.
    take(p, inv) {
      if (!p || p.open) return { coins: 0, items: [], left: 0 };
      if (p.table && !p.rolled) {
        const r = rollLoot(p.table, Math.random, { cls: inv.cls });
        p.coins += r.coins; p.items = p.items.concat(r.items); p.rolled = true;
      }
      const got = { coins: p.coins, items: [] };
      inv.coins += p.coins;
      p.coins = 0;
      const left = [];
      for (const x of p.items) { if (inv.add(x, 1)) got.items.push(x); else left.push(x); }
      p.items = left;
      if (!left.length) {
        p.open = true;
        if (p.kind !== 'chest') this.items.splice(this.items.indexOf(p), 1);
      }
      this.events.push({ type: 'take', pickup: p, got, left: left.length });
      got.left = left.length;
      return got;
    }

    // `pos`: where you are (round 14b: an emptied chest in the land fills again DATA.chest_respawn s
    // after it was emptied, while you are CHEST_AWAY m from it).
    update(time, pos = null) {
      const wait = DATA.chest_respawn || 0;
      this._time = time;
      for (const p of this.items.slice()) {
        if (p.kind === 'bag' && time > p.until) { this.items.splice(this.items.indexOf(p), 1); this.events.push({ type: 'expire', pickup: p }); }
        if (p.kind !== 'chest' || !p.chestId || !wait) continue;
        if (!p.open) { p.openedAt = null; continue; }
        if (p.openedAt == null) { p.openedAt = typeof p.refillLeft === 'number' ? time - wait + p.refillLeft : time; p.refillLeft = null; }
        if (time - p.openedAt >= wait && (!pos || Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z) > CHEST_AWAY)) {
          const spec = DATA.chests[p.chestId];
          p.open = false; p.openedAt = null;
          p.coins = spec.coins; p.items = spec.items.map(copyItem); p.rolled = false;
          this.events.push({ type: 'refill', pickup: p });
        }
      }
    }
    // Seconds until each emptied chest fills again (for the save), and back from it.
    refillTimes(time) {
      const out = {};
      for (const p of this.items) if (p.kind === 'chest' && p.chestId && p.open && p.openedAt != null) out[p.chestId] = Math.max(0, Math.round(p.openedAt + (DATA.chest_respawn || 0) - time));
      return out;
    }
  }

  const CHEST_AWAY = 40;           // a chest only fills again while you are this far from it (round 14b)

  // ------------------------------------------------------------- the trader

  const priceOf = (id) => (itemOf(id) ? itemOf(id).price : 0);
  // What the trader pays for one: a share of the price, more for green and blue pieces.
  const sellPrice = (x) => Math.max(1, Math.floor(priceOf(idOf(x)) * DATA.sell_share * RARITY[rarityOf(x)].price * (1 + UP.price * upOf(x)) * (isGear(idOf(x)) ? ilPrice(ilOf(x)) : 1)));
  // Round 28 (owner: shops at their town's level): a shop sells its gear green, with the bonus its set or weapon is made
  // for, at item level `il`; this is its price.
  const shopPrice = (id, il) => (isGear(id) ? Math.round(priceOf(id) * (RARITY.green ? RARITY.green.price : 1) * ilPrice(il)) : priceOf(id));
  // the piece a shop hands you: green, its own stat, at `il`
  function shopPiece(id, il, random = Math.random) {
    if (!isGear(id)) return id;
    const it = itemOf(id), stat = it.kind === 'armour' ? ((DATA.set_stats || {})[it.set] || [])[0] : mainStat(id);
    const x = rollMod(id, 'green', random, stat ? [stat] : undefined);
    return carry(typeof x === 'string' ? { id, r: 'grey', s: {} } : x, { id, il });
  }

  // Round 24 (owner, 2026-11-30: "too many potions. sellers sell 2 with a recharge timer"): each trader has only
  // DATA.potion_stock.per_kind of each draught, tonic and brew; each one you buy comes back `restock` seconds after you
  // bought it. Kept in the save (the times are the clock's, so they run on while the game is closed too).
  const PS = DATA.potion_stock || null;
  class ShopStock {
    constructor() { this.sold = {}; }                      // trader id -> item id -> [when each one was bought, ms]
    limited(id) { return !!PS && !!itemOf(id) && itemOf(id).kind === 'consumable'; }
    _recent(traderId, id, now) {
      const T = this.sold[traderId], L = T && T[id];
      if (!L) return [];
      const keep = L.filter((t) => now - t < PS.restock * 1000);
      if (keep.length !== L.length) { if (keep.length) T[id] = keep; else delete T[id]; }
      return keep;
    }
    // How many the trader has now (Infinity: not a potion, no limit).
    left(traderId, id, now = Date.now()) { return this.limited(id) ? Math.max(0, PS.per_kind - this._recent(traderId, id, now).length) : Infinity; }
    // Seconds until the next one is back (0: none is on its way).
    nextIn(traderId, id, now = Date.now()) {
      const L = this.limited(id) ? this._recent(traderId, id, now) : [];
      return L.length ? Math.max(0, Math.ceil((Math.min(...L) + PS.restock * 1000 - now) / 1000)) : 0;
    }
    take(traderId, id, now = Date.now()) {
      if (!this.limited(id)) return;
      ((this.sold[traderId] = this.sold[traderId] || {})[id] = this.sold[traderId][id] || []).push(now);
    }
    save(now = Date.now()) {
      const out = {};
      for (const t of Object.keys(this.sold)) for (const id of Object.keys(this.sold[t])) {
        const L = this._recent(t, id, now);
        if (L.length) (out[t] = out[t] || {})[id] = L.slice();
      }
      return out;
    }
    static load(saved) {
      const s = new ShopStock();
      if (saved && typeof saved === 'object') for (const [t, ids] of Object.entries(saved)) for (const [id, L] of Object.entries(ids || {})) {
        if (Array.isArray(L)) (s.sold[t] = s.sold[t] || {})[id] = L.filter((v) => typeof v === 'number').slice(0, PS ? PS.per_kind : 0);
      }
      return s;
    }
  }

  // `trader`: who sells it (the dig camp's trader unless another is given; round 8: one in each town). `stock`: the
  // traders' draughts (ShopStock), `traderId` the trader's own id in it.
  function buy(inv, id, trader = DATA.trader, stock = null, traderId = 'home', now = Date.now()) {
    if (!trader.stock.includes(id)) return 'unknown';
    if (itemOf(id).kind === 'tool' && inv.count(id)) return 'have';         // (round 16: one of each tool is all you need)
    if (stock && stock.left(traderId, id, now) <= 0) return 'out';
    const il = clampIl(inv.stampIl || inv.level || 1), price = shopPrice(id, il);
    if (inv.coins < price) return 'coins';
    if (!inv.add(shopPiece(id, il), 1)) { inv.events.pop(); return 'full'; }
    inv.coins -= price;
    if (stock) stock.take(traderId, id, now);
    inv.events.push({ type: 'buy', id, price });
    return 'ok';
  }

  // Round 20: a shop's blue piece on offer ({x: the piece, price}: app.js rolls it when you come near). `blue_pool`:
  // what it may be (items_data.blue_pool); the chance and markup: DATA.shop_blue.
  function rollShopBlue(trader, random, il = 0) {
    const SB = DATA.shop_blue || { chance: 0.1, markup: 1.25 };
    const pool = (trader.blue_pool || []).filter((id) => itemOf(id) && isGear(id));
    if (!pool.length || random() >= SB.chance) return null;
    const id = pool[Math.floor(random() * pool.length)];
    const x = gateRarity(rollMod(id, 'blue', random), il);      // (round 32: below level 6 a shop's best is green)
    return { x: il ? carry(x, { id, il: clampIl(il) }) : x, price: Math.round(priceOf(id) * (RARITY.blue ? RARITY.blue.price : 1) * (SB.markup || 1) * ilPrice(il)) };
  }
  function buyOffer(inv, offer) {
    if (!offer || offer.sold) return 'unknown';
    if (inv.coins < offer.price) return 'coins';
    if (!inv.add(offer.x, 1)) { inv.events.pop(); return 'full'; }
    inv.coins -= offer.price;
    offer.sold = true;
    inv.events.push({ type: 'buy', id: idOf(offer.x), price: offer.price });
    return 'ok';
  }

  // Sell n of the item at bag position `index` (worn armour has to be taken off first); `which`: 'bag' or 'mats'
  // (round 21b: the materials bag).
  function sell(inv, index, n = 1, which = 'bag') {
    const L = inv.list(which), e = L[index];
    if (!e) return 0;
    const k = Math.min(n, e.n);
    const coins = sellPrice(e) * k;
    e.n -= k;
    if (!e.n) L.splice(index, 1);
    inv.coins += coins;
    inv.events.push({ type: 'sell', id: e.id, n: k, coins, r: e.r });
    return coins;
  }

  // What a weapon does in your hands (round 9: weapon stats in the bag and at the trader): per hit,
  // how often, per second, reach, the special at its upgrade level. `effects` = progression.js
  // Progress.effects(gear) of the player as they would be holding it (Strength for melee, Intellect
  // for staff and wand, Agility for speed); `level` = its upgrade (+0..+5).
  function weaponStats(id, level = 0, effects = null, mult = 1) {
    const w = DATA.weapons[id];
    if (!w) return null;
    const U = DATA.upgrades, sp = DATA.specials[w.special];
    const P = DATA.progression;
    const statK = !effects ? 1 : P.melee.indexOf(id) >= 0 ? effects.melee : P.magic.indexOf(id) >= 0 ? effects.magic : 1;
    const hit = w.damage * (1 + U.damage_per_level * level) * statK * mult;
    const every = w.interval / (effects ? effects.rate : 1);
    const upgraded = level >= U.special_level;
    return {
      id, name: w.name, kind: w.kind, level, hit, every, dps: hit / every, reach: w.reach,
      scales: P.melee.indexOf(id) >= 0 ? 'str' : P.magic.indexOf(id) >= 0 ? 'int' : null,
      special: sp ? { name: sp.name, text: sp.text + (upgraded && sp.upgraded_text ? ' ' + sp.upgraded_text : ''),
        cooldown: sp.cooldown * (level >= U.cooldown_level ? U.cooldown_multiplier : 1) } : null,
    };
  }

  const api = { Inventory, Pickups, rollLoot, rollMod, lootTableFor, lootFor, upStats, statsOf, upgradeCost, classAllows, buy, sell, priceOf, sellPrice, PICK_RANGE, ITEMS, SLOTS,
    rollShopBlue, buyOffer, ShopStock,
    idOf, modOf, rarityOf, statText, isGear, mainStat, RARITY, weaponStats, nameOf, upOf, legendaryItem, isNamed, namedFor, LEG, UP, tierOf, gateRarity, allowedAt, statMult,
    rollRarity, legendaryOf, mealValue, isMat,
    ilOf, durOf, ilMult, ilPrice, shopPrice, shopPiece, carry, clampIl, IL, DUR, MOUNTS, mountOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxInventory = api;
})(typeof window !== 'undefined' ? window : globalThis);
