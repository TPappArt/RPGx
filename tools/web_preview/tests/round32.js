// Test for round 32 (owner, 2026-12-01 and 2026-12-04): the capitals' black dome mended; loot colours by level (blue
// from 6, Epic from 20) and a fifth of the drops from common foes; stats balanced to level 60 with weapons' stats on a
// steep curve; fields of food round the towns; the persuasion quests (three rounds of three answers; most paths bad, two
// neutral, one good) and morale deciding the three endings; quest experience by level band.
// Run: node tools/web_preview/tests/round32.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const WORLD = require(path.join(HERE, 'data/world.json'));
const D = require(path.join(HERE, 'combat_data.json'));
const C = require(path.join(HERE, 'combat.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const PR = require(path.join(HERE, 'progression.js'));
const QL = require(path.join(HERE, 'quests.js'));
const ST = require(path.join(HERE, 'story.js'));
const BU = require(path.join(HERE, 'build.js'));
const FR = require(path.join(HERE, 'frontier.js'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ------------------------------------------------------------------ the black dome
{
  const bad = [];
  for (const P of WORLD.frontier.parts) for (const [id, set] of Object.entries(P.instances)) {
    const n = Buffer.from(set.d, 'base64').length / 2, st = set.k === 's' ? 5 : 12;
    if (n % st || (set.n !== undefined && n / st !== set.n)) bad.push(P.id + ' ' + id);
  }
  check(!bad.length, `every set of copies in the land has whole rows of one kind (${bad.join(', ') || 'none broken'}): no black shapes over Tidemark or Brightwater`);
}

// ------------------------------------------------------------------ loot colours by level, fewer drops
{
  const colours = (L, n = 3000) => {
    const out = { green: 0, blue: 0, purple: 0, grey: 0, orange: 0, items: 0 };
    for (let k = 0; k < n; k++) {
      const got = INV.rollLoot('thornhound', rnd, { il: L, level: L, tier: k % 4 ? undefined : 'elite', mob: true });
      out.items += got.items.length;
      for (const x of got.items) if (INV.isGear(INV.idOf(x))) out[INV.rarityOf(x)]++;
    }
    return out;
  };
  const at5 = colours(5), at19 = colours(19), at30 = colours(30, 8000);
  check(!at5.blue && !at5.purple, `nothing blue or Epic from a level-5 foe (green ${at5.green}, blue ${at5.blue}, Epic ${at5.purple})`);
  check(!at19.purple, `nothing Epic from a level-19 foe (blue ${at19.blue}, Epic ${at19.purple})`);
  check(at30.purple > 0, `Epics from level 20 up (level 30: ${at30.purple} in 8000 kills)`);
  const gate = INV.gateRarity({ id: 'sword', r: 'purple', s: { str: 6, agi: 4, int: 3 } }, 8);
  check(gate.r === 'blue' && Object.keys(gate.s).length === 2 && gate.s.str === 6, 'an Epic at level 8 comes down to blue, keeping its two best stats');
  const g2 = INV.gateRarity({ id: 'sword', r: 'purple', s: { str: 6, agi: 4, int: 3 } }, 3);
  check(g2.r === 'green' && Object.keys(g2.s).length === 1 && g2.s.str === 2, 'and at level 3 to green: its best stat, at most +2');
  const lowQuests = Object.entries(D.quests).filter(([, q]) => q.level && (q.reward.items || []).some((x) => x && typeof x === 'object' && !INV.allowedAt(x.r, q.level)));
  check(!lowQuests.length, `no quest reward above its level's colour (${lowQuests.map(([k]) => k).join(', ') || 'none'})`);
  check(['boars_tusk_spear', 'thornhound_fang'].every((k) => D.legendary[k].rarity === 'green'), 'the two named weapons under level 6 are green');
  const inv = new INV.Inventory(); inv.level = 4; inv.stampIl = 4;
  inv.add({ id: 'leather_chest', r: 'blue', s: { agi: 4, int: 3 } }, 1);
  check(inv.bag.length === 1 && inv.bag[0].r === 'green', 'a blue piece put in a level-4 bag comes down to green');
  // a fifth of the drops (not meat or materials, not chests)
  let old = 0, now = 0, meatOld = 0, meatNow = 0;
  const N = 20000;
  for (let k = 0; k < N; k++) {
    const kept = (x) => /meat/.test(INV.idOf(x)) || D.items[INV.idOf(x)].kind === 'material';
    for (const x of INV.rollLoot('thornhound', rnd, { il: 5, level: 5 }).items) { if (kept(x)) meatOld++; else old++; }
    for (const x of INV.rollLoot('thornhound', rnd, { il: 5, level: 5, mob: true }).items) { if (kept(x)) meatNow++; else now++; }
  }
  check(Math.abs(now / old - 0.2) < 0.03, `a common foe drops a fifth of the gear and potions it did (${(old / N).toFixed(3)} a kill, now ${(now / N).toFixed(3)})`);
  // (round 34, owner: "mats drop from less of the monsters that you kill not all of them": 4 kills in 10)
  check(Math.abs(meatNow / meatOld - D.drop_rate.mats_kill) < 0.06, `meat and creature materials from ${D.drop_rate.mats_kill * 100}% of kills (${(meatOld / N).toFixed(2)} a kill before, now ${(meatNow / N).toFixed(2)})`);
}

// ------------------------------------------------------------------ stats to level 60
{
  const w = (il) => INV.statMult('sword', il), a = (il) => INV.statMult('iron_chest', il);
  check(Math.abs(w(1) - 1) < 1e-9 && Math.abs(w(20) - 3.5) < 0.1 && Math.abs(w(40) - 7.5) < 0.2 && Math.abs(w(60) - 13) < 0.2,
    `a weapon's stats on a steep curve: x${w(20).toFixed(1)} at 20, x${w(40).toFixed(1)} at 40, x${w(60).toFixed(1)} at 60`);
  check(Math.abs(a(20) - 2.14) < 0.05 && Math.abs(a(60) - 4.54) < 0.05, `armour's gently: x${a(20).toFixed(2)} at 20, x${a(60).toFixed(2)} at 60`);
  const s = INV.statsOf({ id: 'sword', r: 'purple', s: { str: 5, agi: 4, int: 3 }, il: 60 });
  check(s.str === 65 && s.agi === 52, `an Epic sword at level 60: +${s.str} Strength, +${s.agi} Agility, +${s.int} Intellect`);
  check(PR.Progress.statScale(10) === 1 && Math.abs(PR.Progress.statScale(60) - 0.164) < 0.01, `a point is worth x${PR.Progress.statScale(60).toFixed(2)} at level 60`);
  // the balance: a warrior in gear of their level against a Rot Bear of the same level
  const L0 = D.levels, diff = D.difficulties.normal, rar = (L) => (L < 6 ? 'green' : L < 20 ? 'blue' : 'purple'), roll = { green: 2, blue: 4, purple: 5 };
  const row = (L) => {
    const inv = new INV.Inventory(); inv.level = L; inv.cls = 'melee';
    const r = rar(L), u = Math.min(9, Math.floor(L / 12)), v = roll[r], st = r === 'green' ? { str: v } : r === 'blue' ? { str: v, agi: v } : { str: v, agi: v, int: v };
    inv.equipped.weapon = 'sword'; inv.mods.weapon = { r, s: Object.assign({}, st), u }; inv.ils.weapon = L;
    for (const slot of D.armour_slots) { inv.equipped[slot] = 'iron_' + slot; inv.mods[slot] = { r, s: Object.assign({}, st), u }; inv.ils[slot] = L; }
    const p = new PR.Progress(); p.level = L; p.stats.str += L - 1;
    const e = p.effects(inv.gearStats()), ws = INV.weaponStats('sword', u, e, 1), crit = 1 + D.rules.crit_chance * (D.rules.crit_multiplier - 1);
    const B = D.wildlife.fam_rot_bear, own = L0.wild.fam_rot_bear || 3;
    const hp = B.max_health * diff.enemy_health * Math.pow(L0.growth_health, L - own), dps = B.attack.damage * diff.enemy_damage * Math.pow(L0.growth_damage, L - own) / B.attack.interval;
    return { ttk: hp / (ws.dps * crit), ttd: e.health / (dps * inv.damageTaken(0)), speed: e.speed, rate: e.rate };
  };
  const rows = [15, 20, 30, 40, 50, 60].map(row), ttk = rows.map((r) => r.ttk), ttd = rows.map((r) => r.ttd);
  check(Math.max(...ttk) / Math.min(...ttk) < 1.45 && Math.min(...ttk) > 3.5 && Math.max(...ttk) < 8.5,
    `from level 15 to 60 a foe of your level falls in ${ttk.map((t) => t.toFixed(1)).join(', ')} s (it was 8.1 at 15 down to 2.6 at 60)`);
  check(Math.max(...ttd) / Math.min(...ttd) < 1.45, `and would fell you in ${ttd.map((t) => t.toFixed(0)).join(', ')} s`);
  check(rows.every((r) => r.speed <= 1.3 + 1e-9 && r.rate <= 1.8 + 1e-9), 'Agility gives at most +30% move speed and +80% attack speed');
}

// ------------------------------------------------------------------ fields of food
{
  const crops = BU.SPOTS.filter((n) => n.kind === 'crop');
  const towns = D.world.places.filter((p) => p.kind === 'town');
  const fieldsBy = new Map();
  for (const n of crops) fieldsBy.set(n.field32, (fieldsBy.get(n.field32) || 0) + 1);
  check(crops.length > 600 && towns.filter((t) => fieldsBy.get(t.id)).length === towns.length, `${crops.length} crops in fields round all ${towns.length} towns`);
  const land = new FR.Land(WORLD.frontier, D.world.frontier, D.world.nodes);
  check(crops.every((n) => land.waterAt(n.pos[0], n.pos[1]) === null), 'every crop on dry land');
  check(['wheat', 'cabbage', 'berry'].every((t) => crops.some((n) => n.type === t) && BU.NODES[t].tool === null), 'wheat, cabbages and berry bushes, gathered by hand (no tool)');
  const g = new BU.Nodes(), got = g.take(crops[0].id, rnd);
  check(got && ['grain', 'cabbage', 'berries'].includes(got.item) && got.n >= 1 && !g.up(crops[0].id), `a crop gives ${got && got.n} ${got && got.item} and grows back later`);
  check(BU.nodeBlock(crops[0], 0) === null, 'you walk through a field (no solid box)');
  // cooking and eating
  const who = { maxHealth: 1000, health: 500, dead: false, cw: { time: 100, events: [] } };
  const inv = new INV.Inventory();
  inv.add('grain', 3); inv.add('cabbage', 2); inv.add('berries', 2);
  check(!inv.use('grain', who, {}) && inv.use('grain', who, { fire: true }) && inv.count('flatbread') === 3, 'grain bakes into flatbread at a fire (all of it), not away from one');
  inv.use('flatbread', who);
  check(inv.foodHealth(150) === 1.04 && inv.foodHealth(800) === 1, 'Flatbread: 4% more health for ten minutes (round 34: a meal; five add up to 20%)');
  inv.use('cabbage', who, { fire: true }); inv.use('cabbage_stew', who);
  check(inv.foodRegen(150) === 0.003 && inv.foodHealth(150) === 1.04, 'Cabbage Stew: 0.3% of your health back a second, and the Flatbread still works (round 38: meals side by side)');
  who.health = 400; const before = who.health; inv.use('berries', who);
  check(who.health > before && D.items.berries.snack, 'berries are eaten as they are, and heal');
}

// ------------------------------------------------------------------ the persuasion quests
{
  const P = Object.entries(D.quests).filter(([, q]) => q.goal.kind === 'persuade');
  check(P.length === 25 && P.filter(([, q]) => q.persuade.motive === 'bad').length === 19, `${P.length} persuasion quests, ${P.filter(([, q]) => q.persuade.motive === 'bad').length} with a giver who means harm (about 75%)`);
  check(P.every(([, q]) => q.persuade.rounds.length === 3 && q.persuade.rounds.every((r) => r.say && r.answers.length === 3 && ['k', 'h', 'p'].every((t) => r.answers.some((a) => a.t === t && a.text)))),
    'each: three rounds, each with a kind, a hedging and a pushing answer');
  // the page's rule: all three kind, good; kind first and one hedge after, neutral; the rest bad
  const outcome = (picks) => (picks.every((t) => t === 'k') ? 'good' : picks[0] === 'k' && picks.filter((t) => t === 'k').length === 2 && picks.includes('h') ? 'neutral' : 'bad');
  const all = [];
  for (const a of 'khp') for (const b of 'khp') for (const c of 'khp') all.push(outcome([a, b, c]));
  check(all.filter((x) => x === 'good').length === 1 && all.filter((x) => x === 'neutral').length === 2 && all.filter((x) => x === 'bad').length === 24,
    'of the 27 ways through a talk, one ends well, two in neither, 24 badly');
  const npcs = new Map(D.world.npcs.map((n) => [n.id, n]));
  check(P.every(([, q]) => npcs.get(q.giver) && npcs.get(q.goal.target) && D.quest_givers[q.giver] && D.quest_givers[q.goal.target]), 'every asker and every one to talk round stands in their town');
  const far = P.map(([, q]) => Math.hypot(npcs.get(q.giver).pos[0] - npcs.get(q.goal.target).pos[0], npcs.get(q.giver).pos[2] - npcs.get(q.goal.target).pos[2]));
  check(far.every((d) => d >= 4 && d <= 11.5), `each a few steps from the one who sent you (${Math.min(...far).toFixed(1)} to ${Math.max(...far).toFixed(1)} m): quick to do`);
  const others = D.world.npcs.filter((n) => !n.social32);
  check(P.every(([, q]) => others.every((n) => Math.hypot(n.pos[0] - npcs.get(q.goal.target).pos[0], n.pos[2] - npcs.get(q.goal.target).pos[2]) >= 4.9)), 'nobody else stands within 5 m of the one to talk round');
  const X = D.progression.xp_to_next;
  check(P.every(([, q]) => q.reward.xp <= X[q.level - 1] * 0.2), 'each pays at most a fifth of a level in experience');
  check(P.every(([, q]) => q.persuade.motive === 'bad' ? q.persuade.gift && !q.persuade.bribe : q.persuade.bribe >= q.reward.coins * 4),
    'doing right against a bad giver brings a gift; a good giver pays little, and the other side offers four times as much or more');
  // the log
  const log = new QL.QuestLog();
  log.accept('soc_ring');
  check(log.marker('soc32_ring_t') === '?' && log.questOf('soc32_ring_t') === 'soc_ring' && log.tracked()[0].kind === 'talk', 'on it: Lenne shows ?, the tracker says to talk to her');
  check(log.settle('soc_ring', 'bad') === 'ready' && log.stage('soc_ring') === 'ready' && log.marker('soc32_ring_g') === '?', 'talked into it: back to Brisa for her reward');
  const inv = new INV.Inventory();
  check(log.handIn('soc_ring', inv, null) === 'ok' && inv.coins === D.quests.soc_ring.reward.coins, `she pays ${inv.coins} coins`);
  const log2 = new QL.QuestLog();
  log2.accept('soc_ring');
  check(log2.settle('soc_ring', 'good') === 'done' && QL.QuestLog.load(log2.save()).outcome('soc_ring') === 'good', 'talked her into something kinder: done there and then, and the save remembers how');
  const log3 = new QL.QuestLog();
  log3.accept('soc_weights');
  check(log3.settle('soc_weights', 'good') === 'ready' && new QL.QuestLog().settle('soc_weights', 'bad') === null, "a good giver's quest: persuading the miller sends you back to Dela; settling what you are not on does nothing");
}

// ------------------------------------------------------------------ morale and the endings
{
  const s = new ST.Story();
  const lean = (m) => { s.meter = m; return s.leaning(); };
  check(lean(-31) === 'fall' && lean(-30) === 'refuse' && lean(50) === 'refuse' && lean(51) === 'mend' && lean(100) === 'mend',
    'morale below -30: the fall; -30 to +50: the old world returns; +51 and up: two worlds, one door');
  const r = D.quests.story_30.choices.find((c) => c.id === 'refuse');
  check(r.need.meter_min === -30, 'refusing at the end needs morale of -30 or more');
  check(D.story.meter.name === 'Morale' && /banished/.test(D.story.endings.refuse.lines.join(' ')) && /grow into each other/.test(D.story.endings.mend.lines.join(' ')),
    "the endings' words: the Formless only banished in the middle one; the two worlds growing into each other in the good one");
  s.meter = 0;
  const d = s.choose('soc_ring', { id: 'good', meter: D.quests.soc_ring.persuade.morale.good });
  check(d === 6 && s.meter === 6 && !s.choose('soc_ring', { id: 'bad', meter: -6 }), 'a persuasion moves morale once (+6 for the kind way)');
}

// ------------------------------------------------------------------ experience by level band
{
  const X = D.progression.xp_to_next, bands = [[1, 5], [11, 14], [15, 19], [20, 24], [30, 34], [40, 44], [50, 54]];
  const share = bands.map(([a, b]) => {
    let need = 0; for (let l = a; l <= b; l++) need += X[l - 1];
    const have = Object.values(D.quests).filter((q) => q.level >= a && q.level <= b && !q.repeat && q.reward && q.reward.xp).reduce((s, q) => s + q.reward.xp, 0);
    return have / need;
  });
  check(share.every((v) => v >= 0.4 && v <= 0.65), `one-off quests pay about half of what each band of levels needs (${share.map((v) => Math.round(v * 100) + '%').join(', ')}); 11-20 was over 100%`);
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
