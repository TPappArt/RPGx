// Round 32 (owner, 2026-12-01 and 2026-12-04): the data for all of it, in combat_data.json and data/world.json.
//
//   1. The capitals' broken stones (owner: "there is a black dome on one of the capitals"): two of the capitals' sets of
//      copies mixed two row formats (content/capitals26.js wrote a set's first copy turned freely and the rest plainly),
//      so a few copies were read from the wrong numbers and drew as huge black shapes over Tidemark (its stone houses)
//      and Brightwater (its rune stones). Every such set is rewritten in one format.
//   2. Loot colours by level ("Epic items show up a bit fast. Lets start handing blue reward level 6 plus and give epics
//      from 20"): `rarity_gate`; quest rewards above their level's colour come down a step; two named weapons under
//      level 6 are green.
//   3. Fewer drops ("add item drop rate from mobs make it 80% less overall drops"): `drop_rate`.
//   4. Stats to level 60 ("balance the stats to the max lvl, add more stats to weapons on a high curve"):
//      `progression.stat_curve` (what a piece's stats are worth by its item level: weapons on a steep curve) and
//      `progression.stat_scale` (a point is worth a little less each level past 10, as gear brings far more of them).
//   5. Fields of food round the towns ("put some fields of food stuff aroumd cities and towns. good for food gathering
//      like trees or stone"): wheat, cabbages and berry bushes to gather by hand (world nodes), what they give, and
//      what they cook into.
//   6. The persuasion quests (content/social32.js): 25 people who ask, 25 people to talk round, the quests.
//   7. Morale (the hidden meter, shown now) and the endings by it ("beneath -30 ... destruction ... between -30 and +50
//      the ancients bring back their city ... banished ... +51 to +100 ... coexist and merge"): `story.meter`.
//   8. Experience by level band ("Check for overall xp distribution, dont grow too fast"): the one-off quests of each
//      band pay about half of what the band needs (the first band 60%), the rest from fights and bounties.
// Safe to run again.   node tools/web_preview/content/r32.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FILE = path.join(HERE, 'combat_data.json');
const WORLD_FILE = path.join(HERE, 'data/world.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const WT = fs.readFileSync(WORLD_FILE, 'utf8');
const WORLD = JSON.parse(WT);
const FR = require(path.join(HERE, 'frontier.js'));
const SOCIAL = require('./social32.js');
const say = (...a) => console.log('r32:', ...a);
const i16 = (b64) => { const u = Buffer.from(b64, 'base64'); return Array.from(new Int16Array(u.buffer, u.byteOffset, u.length >> 1)); };
const b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');

// ------------------------------------------------------------------ (safe to run again: what an earlier run added goes first)
for (const id of Object.keys(D.quests)) if (D.quests[id].social32) delete D.quests[id];
for (const id of Object.keys(D.quest_givers)) if (D.quest_givers[id].social32) delete D.quest_givers[id];
{
  const kept = D.world.social32_folk || [];          // the folk who became askers come back, in their old places in the list
  D.world.npcs = D.world.npcs.filter((n) => !n.social32);
  for (const f of kept.slice().reverse()) D.world.npcs.splice(Math.min(f.at32 === undefined ? D.world.npcs.length : f.at32, D.world.npcs.length), 0, f);   // (the last taken goes back first)
  for (const f of kept) delete f.at32;
  delete D.world.social32_folk;
  D.world.nodes = D.world.nodes.filter((n) => !n.field32);
}

// ------------------------------------------------------------------ 1. the capitals' broken sets
// A set is k 's' (5 numbers a copy: x, y, z, yaw, size) or 'f' (12: x, y, z, three turns, three sizes, a tint). Mixed
// rows are found by fitting the numbers into n rows of 5 or 12 that look right, then all written as 'f'.
let fixedSets = 0, worldChanged = false;
for (const P of WORLD.frontier.parts) {
  for (const [id, set] of Object.entries(P.instances)) {
    const d = i16(set.d), stride = set.k === 's' ? 5 : 12;
    if (d.length % stride === 0 && (set.n === undefined || d.length / stride === set.n)) continue;
    const n = set.n;
    const okF = (i) => i + 12 <= d.length && [6, 7, 8].every((j) => d[i + j] > 0 && d[i + j] < 5000) && [9, 10, 11].every((j) => d[i + j] >= 0 && d[i + j] <= 255);
    const okS = (i) => i + 5 <= d.length && d[i + 4] > 0 && d[i + 4] < 20000;
    // the one way to cut it into n rows (depth-first; the first row is the set's own kind)
    const cut = (i, left, first) => {
      if (i === d.length) return left === 0 ? [] : null;
      if (left <= 0) return null;
      for (const k of first ? [set.k] : ['f', 's']) {
        if (k === 'f' ? !okF(i) : !okS(i)) continue;
        const rest = cut(i + (k === 'f' ? 12 : 5), left - 1, false);
        if (rest) return [[k, i]].concat(rest);
      }
      return null;
    };
    const rows = cut(0, n, true);
    if (!rows) { say('could not mend', P.id, id); continue; }
    const out = [];
    for (const [k, i] of rows) {
      if (k === 'f') out.push(...d.slice(i, i + 12));
      else out.push(d[i], d[i + 1], d[i + 2], 0, d[i + 3], 0, d[i + 4] / 10, d[i + 4] / 10, d[i + 4] / 10, 255, 255, 255);
    }
    P.instances[id] = { k: 'f', n: rows.length, d: b64(out) };
    fixedSets++; worldChanged = true;
    say(`mended ${P.id} ${id}: ${rows.filter((r) => r[0] === 's').length} plain rows of ${rows.length} rewritten`);
  }
}

// ------------------------------------------------------------------ 2. loot colours by level
D.rarity_gate = { blue: 6, purple: 20, _: 'Round 32: nothing blue below level 6 and nothing purple (Epic) below 20, wherever it comes from (foes, chests, shops, quests): a piece above its level comes down a step (inventory.js gateRarity).' };
const STEP_DOWN = { purple: 'blue', blue: 'green' };
const gateOf = (r, L) => (r === 'purple' && L < 20 ? 'blue' : r === 'blue' && L < 6 ? 'green' : r);
let downs = 0;
for (const q of Object.values(D.quests)) {
  if (!q.level || !q.reward || !q.reward.items) continue;
  q.reward.items = q.reward.items.map((x) => {
    if (!x || typeof x !== 'object' || !STEP_DOWN[x.r]) return x;
    let r = x.r; const s = Object.assign({}, x.s || {});
    while (gateOf(r, q.level) !== r) {
      r = STEP_DOWN[r];
      const keys = Object.keys(s).sort((a, b) => s[b] - s[a]);
      const keep = r === 'blue' ? 2 : 1;
      for (const k of keys.slice(keep)) delete s[k];
      if (r === 'green') for (const k of Object.keys(s)) s[k] = Math.min(2, s[k]);
      downs++;
    }
    return Object.assign({}, x, { r, s });
  });
}
for (const id of ['boars_tusk_spear', 'thornhound_fang']) {
  const L = D.legendary[id];
  if (L && (L.level || 1) < 6 && L.rarity === 'blue') {
    L.rarity = 'green';
    const top = Object.entries(L.stats).sort((a, b) => b[1] - a[1])[0];
    L.stats = { [top[0]]: Math.min(2, top[1]) };
  }
}
say(`${downs} quest rewards brought down to their level's colour`);

// ------------------------------------------------------------------ 3. fewer drops from the common foes
D.drop_rate = { mobs: 0.2, tiers: ['world', 'dungeon', 'elite', 'chief'], keep: ['raw_meat', 'drake_meat', 'chitin_meat'],
  _: 'Round 32 (owner: "make it 80% less overall drops"): an item in a common foe\'s loot (not a boss\'s, a chest\'s or a quest\'s) drops a fifth as often; meat as before (cooking needs it).' };

// ------------------------------------------------------------------ 4. stats to level 60
const PG = D.progression;
PG.stat_curve = { weapon: [0.0975, 0.001795], armour: [0.06, 0],
  _: "Round 32: a piece's stats x (1 + a (il - 1) + b (il - 1)^2) by its item level: a weapon's x2 at 10, x3.5 at 20, x7.5 at 40, x13 at 60; armour's x2.1 at 20, x4.5 at 60. A +1, +2... still adds its own point a step." };
PG.stat_scale = { from: 10, a: 0.00334, p: 1.874, speed_max: 0.3, rate_max: 0.8,
  _: 'Round 32: what one point above 5 does, / (1 + a (level - from)^p) past level 10 (x0.8 at 20, x0.5 at 30, x0.34 at 40, x0.16 at 60), so a level-60 hero in level-60 gear fells a level-60 foe in about the time a level-20 one does a level-20 foe. Agility gives at most +30% move speed and +80% attack speed.' };

// ------------------------------------------------------------------ 5. fields of food
const B = D.building;
Object.assign(B.nodes, {
  wheat: { name: 'wheat', kind: 'crop', tool: null, hits: 2, gives: ['grain', 2, 4], regrow: 480 },
  cabbage: { name: 'cabbages', kind: 'crop', tool: null, hits: 2, gives: ['cabbage', 1, 3], regrow: 480 },
  berry: { name: 'berry bush', kind: 'crop', tool: null, hits: 2, gives: ['berries', 2, 4], regrow: 600 },
});
const TEN = 600;
Object.assign(D.items, {
  grain: { name: 'Grain', price: 3, stack: 20, kind: 'consumable', cooks: 'flatbread', color: [0.86, 0.72, 0.38],
    text: 'Wheat from the fields by a town. Use it next to a fire and it is baked into flatbread at once.' },
  cabbage: { name: 'Cabbage', price: 3, stack: 20, kind: 'consumable', cooks: 'cabbage_stew', color: [0.5, 0.74, 0.36],
    text: 'From the fields by a town. Use it next to a fire to make a stew.' },
  berries: { name: 'Wild Berries', price: 2, stack: 20, kind: 'consumable', heal: 0.15, snack: true, color: [0.62, 0.16, 0.3],
    text: 'Restores 15% of your health. Eaten as they are.' },
  flatbread: { name: 'Flatbread', price: 9, stack: 20, kind: 'consumable', heal: 0.25, color: [0.82, 0.62, 0.32],
    food: { effect: 'well', value: 1.1, seconds: TEN, name: 'Well fed' },
    text: 'Restores 25% of your health. Then for 10 minutes your health is 10% greater.' },
  cabbage_stew: { name: 'Cabbage Stew', price: 9, stack: 20, kind: 'consumable', heal: 0.25, color: [0.46, 0.6, 0.3],
    food: { effect: 'warm', value: 0.01, seconds: TEN, name: 'Warm inside' },
    text: 'Restores 25% of your health. Then for 10 minutes you get back 1% of your health a second.' },
});
// ------------------------------------------------------------------ 7. morale and the endings
const ST = D.story;
Object.assign(ST.meter, { min: -100, max: 100, refuse: -30, mend: 51, name: 'Morale',
  _: 'Round 32 (owner): the hidden meter is your morale, shown as a ring round your portrait: grey at noon, red to the left as it falls (-100), blue to the right as it rises (+100). Below -30 the world falls; -30 to +50 the old world returns and the Formless is only banished; +51 and up, two worlds, one door.' });
const q30 = D.quests.story_30;
for (const c of q30.choices) if (c.id === 'refuse') { c.need = { meter_min: -30 }; c.locked = 'Refuse it (you reach for the word, and it is not there: your morale is too low, below -30).'; }
const E = ST.endings;
E.fall.lines[E.fall.lines.length - 1] = 'The bad ending: one of three, for a morale below -30. (Proposed text. The world goes on in the Lab.)';
E.refuse.lines[1] = 'It does not die. It is only banished, behind the door, as it has always waited, and one day someone will have to say no again.';
E.refuse.lines[2] = 'Through the long year after, the Ancients bring back their city, and their land comes back over yours. The towns you knew sink under white stone, and the people in them must find somewhere else to be.';
E.refuse.lines[E.refuse.lines.length - 1] = 'The middle ending: one of three, for a morale from -30 to +50. With more care, old and new might both have been kept. (Proposed text. The world goes on in the Lab.)';
E.mend.lines[2] = 'The Ancients wake slowly after that, one city at a time, and the two worlds live side by side, then grow into each other, until things settle.';
E.mend.lines[E.mend.lines.length - 1] = 'The good ending, the hardest of three, for a morale above +50. (Proposed text. The world goes on in the Lab.)';

// ------------------------------------------------------------------ the land, its roads, pads and built parts (for placing people and fields)
const land = new FR.Land(WORLD.frontier, D.world.frontier, D.world.nodes);
const W2 = D.world, F2 = W2.frontier;
const roadSegs = [];
for (const r of F2.roads || []) { const pts = r.points || r; for (let i = 0; i + 1 < pts.length; i++) roadSegs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]); }
const segDist = (x, z, [ax, az, bx, bz]) => {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
const pads = F2.pads || [];
// the colliders of every built part (towns, castles, ruins): [x, z, half width, half depth, yaw]
const boxes = [];
for (const P of WORLD.frontier.parts) {
  if (!P.colliders) continue;
  const d = i16(P.colliders.d), o = P.colliders.o;
  for (let i = 0; i < d.length; i += 8) boxes.push([o[0] + d[i] / 100, o[2] + d[i + 2] / 100, d[i + 3] / 200, d[i + 5] / 200, (d[i + 6] / 100) * Math.PI / 180, o[1] + d[i + 1] / 100, d[i + 4] / 100]);
}
const nearBox = (x, z, r) => boxes.some(([bx, bz, hw, hd, yaw]) => {
  if (Math.abs(x - bx) > hw + hd + r + 1 || Math.abs(z - bz) > hw + hd + r + 1) return false;
  const c = Math.cos(yaw), s = Math.sin(yaw), lx = (x - bx) * c - (z - bz) * s, lz = (x - bx) * s + (z - bz) * c;
  return Math.abs(lx) < hw + r && Math.abs(lz) < hd + r;
});
const dry = (x, z) => land.inside(x, z) && land.waterAt(x, z) === null;
const flatEnough = (x, z, r, most) => {
  const ys = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => land.heightAt(x + a, z + b));
  return Math.max(...ys) - Math.min(...ys) < most;
};

// ------------------------------------------------------------------ 6. the persuasion quests
const X = PG.xp_to_next;
const oneOff = Object.values(D.quests).filter((q) => q.level && !q.repeat && q.reward && !q.social32);
const coinsAt = (L) => {
  const near = oneOff.filter((q) => Math.abs(q.level - L) <= 4 && q.reward.coins);
  return near.length ? near.reduce((a, q) => a + q.reward.coins, 0) / near.length : 20 * (1 + 0.12 * (L - 1));
};
const round5 = (v) => Math.max(5, Math.round(v / 5) * 5);
const WEAR = { male: { chest: 'leather', boots: 'leather' }, female: { chest: 'cloth', boots: 'leather' } };
const npcSpots = () => D.world.npcs.map((n) => [n.pos[0], n.pos[2]]);
const taken = [];
for (const s of SOCIAL) {
  const t = W2.places.find((p) => p.id === s.town);
  if (!t) { say('no town', s.town); continue; }
  const pad = pads.find((p) => Math.hypot(p[0] - t.pos[0], p[1] - t.pos[1]) < 3) || [t.pos[0], t.pos[1], (t.r || 20) * 0.8, null];
  // the asker: one of the town's folk (where they stood is known to be open ground); kept aside to put back next time
  const folk = D.world.npcs.filter((n) => n.place === s.town && n.role === 'folk' && !taken.includes(n.id));
  let anchor;
  if (folk.length) {
    const f = folk[0];
    taken.push(f.id);
    f.at32 = D.world.npcs.indexOf(f);
    (D.world.social32_folk = D.world.social32_folk || []).push(f);
    D.world.npcs = D.world.npcs.filter((n) => n !== f);
    anchor = { x: f.pos[0], y: f.pos[1], z: f.pos[2], yaw: f.yaw };
  } else {
    // (no folk left: in front of the town's first giver)
    const g = D.world.npcs.find((n) => n.place === s.town && n.role === 'giver');
    anchor = { x: g.pos[0] + Math.sin(g.yaw) * 3.5, y: g.pos[1], z: g.pos[2] + Math.cos(g.yaw) * 3.5, yaw: g.yaw + Math.PI };
  }
  // the one to talk round: open ground 4 to 11 m from the asker, in sight of them, on the town's ground
  const spots = npcSpots();
  let best = null;
  for (const dist of [6, 7, 5, 8, 4.5, 9, 10, 11]) {
    for (let k = 0; k < 24 && !best; k++) {
      const a = (k * 2 * Math.PI) / 24 + (s.level % 5) * 0.3, x = anchor.x + Math.sin(a) * dist, z = anchor.z + Math.cos(a) * dist;
      if (pad[3] !== null && Math.hypot(x - pad[0], z - pad[1]) > pad[2] - 2.5) continue;
      if (!dry(x, z) || nearBox(x, z, 0.9)) continue;
      if (spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 5)) continue;          // (clear of everyone else, so the right one is in reach)
      if (W2.nodes.some((n) => Math.hypot(n.pos[0] - x, n.pos[1] - z) < 2.5)) continue;
      if (W2.waystones.some((w) => Math.hypot(w.pos[0] - x, w.pos[1] - z) < 4)) continue;
      let clear = true;
      for (let u = 0.6; u < dist - 0.5 && clear; u += 0.4) if (nearBox(anchor.x + (x - anchor.x) * u / dist, anchor.z + (z - anchor.z) * u / dist, 0.45)) clear = false;
      if (!clear) continue;
      if (Math.abs(land.heightAt(x, z) - anchor.y) > 0.8) continue;
      best = { x, z };
    }
    if (best) break;
  }
  if (!best) { say('no room for', s.target[0], 'in', t.name); continue; }
  const sex = (b) => (/female/.test(b) ? 'female' : 'male');
  const gid = `soc32_${s.id.slice(4)}_g`, tid = `soc32_${s.id.slice(4)}_t`;
  const person = (id, [name, title, base], x, y, z, yaw) => {
    const skin = Math.abs(name.length * 7 + title.length) % 3;
    D.quest_givers[id] = { name, title, look: { base, skin, wear: WEAR[sex(base)] }, social32: true };
    D.world.npcs.push({ id, role: 'giver', place: s.town, area: t.area, name, title, base, skin, wear: WEAR[sex(base)],
      pos: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100], yaw: Math.round(yaw * 1000) / 1000, social32: true });
  };
  const ty = Math.round(land.heightAt(best.x, best.z) * 100) / 100;
  person(gid, s.giver, anchor.x, anchor.y, anchor.z, Math.atan2(best.x - anchor.x, best.z - anchor.z) + 0.5);
  person(tid, s.target, best.x, Math.max(ty, anchor.y - 0.3), best.z, Math.atan2(anchor.x - best.x, anchor.z - best.z) - 0.4);
  const L = s.level, coins = coinsAt(L), xp = round5(X[L - 1] * 0.12);
  const bad = s.motive === 'bad';
  D.quests[s.id] = {
    name: s.name, line: 'social32', line_name: 'Talking people round', step: 1, of: 1, giver: gid, requires: [], level: L, frontier: true, social32: true,
    goal: { kind: 'persuade', target: tid, count: 1, label: s.goal, area: t.area },
    where: `${s.target[0]}, in ${t.name}`,
    reward: { items: [], coins: round5(coins * (bad ? 1.6 : 0.5)), xp },
    talk: { offer: s.offer, accepted: `Good. ${s.active}`, declined: 'Another time, then.', active: s.active, ready: s.ready, done: bad ? 'Well. That is done.' : 'Thank you again.',
      full: "Your pack's full. Make some room and come back." },
    buttons: { accept: "I'll talk to them", decline: 'Not now', hand_in: 'Take the reward', bye: 'Goodbye' },
    persuade: {
      motive: s.motive,
      pays: bad ? 'bad' : 'good',            // the outcome that sends you back to the giver for their reward
      rounds: s.rounds.map(([line, kind, hedge, push]) => ({ say: line, answers: [{ t: 'k', text: kind }, { t: 'h', text: hedge }, { t: 'p', text: push }] })),
      ends: s.ends,
      morale: bad ? { bad: -6, neutral: 0, good: 6 } : { bad: -8, neutral: 0, good: 5 },
      // on the spot: the gift for doing right against the giver's wish (food; now and then a piece of gear), or the bribe
      gift: bad ? { food: [2, 3], gear: 0.2 } : null,
      bribe: bad ? 0 : round5(coins * 2.6),
      xp_neutral: round5(xp * 0.6),
    },
  };
}
say(`${Object.values(D.quests).filter((q) => q.social32).length} persuasion quests, ${SOCIAL.filter((s) => s.motive === 'bad').length} with a bad motive`);

// ------------------------------------------------------------------ 5b. the fields (after the people, who keep them clear)
// where: round every town (outside its ground, 6 to 34 m out), on dry, fairly flat land, off the roads, away from
// people, camps, creatures, quest spots, waystones and other things to gather
const keepAway = [];
for (const c of W2.camps) keepAway.push([c.pos[0], c.pos[2], (c.r || 10) + 14]);
for (const p of W2.pockets) keepAway.push([p.pos[0], p.pos[2], (p.r || 8) + 10]);
for (const n of W2.npcs) keepAway.push([n.pos[0], n.pos[2], 4]);
for (const s of W2.waystones) keepAway.push([s.pos[0], s.pos[1], 9]);
for (const c of W2.chests) keepAway.push([c.pos[0], c.pos[2], 4]);
for (const n of W2.nodes) keepAway.push([n.pos[0], n.pos[1], 3]);
for (const b of W2.world_bosses) keepAway.push([b.pos[0], b.pos[2], (b.r || 12) + 15]);
for (const s of Object.values(W2.quest_spots)) keepAway.push([s.pos[0], s.pos[2], 7]);
for (const v of F2.vignettes || []) keepAway.push([v.pos[0], v.pos[1], 10]);
for (const p of W2.places) if (p.kind !== 'territory' && p.kind !== 'town') keepAway.push([p.pos[0], p.pos[1], Math.min(60, p.r || 10) + 6]);
for (const p of W2.places) if (p.kind === 'territory') keepAway.push([p.pos[0], p.pos[1], (p.r || 30) * 0.8]);     // (not in a creature band's ground)
const placed = [];                 // fields so far: [x, z, r]
let fieldCount = 0, cropCount = 0, nodeNo = 0;
const towns = W2.places.filter((p) => p.kind === 'town');
const KINDS = [['wheat', 6, 4, 2.4], ['cabbage', 4, 4, 2.2], ['berry', 5, 1, 2.6]];     // kind, columns, rows, spacing
for (const t of towns) {
  const pad = pads.find((p) => Math.hypot(p[0] - t.pos[0], p[1] - t.pos[1]) < 3) || [t.pos[0], t.pos[1], t.r || 20];
  const R0 = pad[2];
  let made = 0;
  const seed = Math.abs(Math.round(t.pos[0] * 13 + t.pos[1] * 7));
  for (let tryNo = 0; tryNo < 200 && made < 3; tryNo++) {
    const [kind, cols, rows, sp] = KINDS[made % 3];
    const a = (seed % 628) / 100 + tryNo * 0.83, dist = R0 + 9 + (tryNo % 14) * 6;
    const cx = t.pos[0] + Math.sin(a) * dist, cz = t.pos[1] + Math.cos(a) * dist, yaw = a;
    const hw = cols * sp / 2, hd = rows * sp / 2, rad = Math.hypot(hw, hd);
    if (placed.some(([x, z, r]) => Math.hypot(x - cx, z - cz) < r + rad + 4)) continue;
    const cells = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const lx = (i - (cols - 1) / 2) * sp, lz = (j - (rows - 1) / 2) * sp;
      cells.push([cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)]);
    }
    const ok = cells.every(([x, z]) => dry(x, z) && !land.deepSea(x, z) && flatEnough(x, z, 1.4, 0.9) &&
      !roadSegs.some((sg) => segDist(x, z, sg) < 5) && !nearBox(x, z, 1.6) &&
      !keepAway.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr) &&
      !pads.some((p) => p !== pad && Math.hypot(x - p[0], z - p[1]) < p[2] + 2) && Math.hypot(x - pad[0], z - pad[1]) > R0 + 3);
    if (!ok) continue;
    for (const [x, z] of cells) {
      nodeNo++;
      D.world.nodes.push({ id: `node_f32_${nodeNo}`, type: kind, kind: 'crop', area: t.area, pos: [Math.round(x * 100) / 100, Math.round(z * 100) / 100],
        yaw: Math.round((yaw + ((nodeNo * 37) % 7) * 0.05) * 1000) / 1000, scale: Math.round((0.9 + ((nodeNo * 53) % 5) * 0.05) * 100) / 100, field32: t.id });
      cropCount++;
    }
    placed.push([cx, cz, rad]);
    made++; fieldCount++;
  }
  if (made < 3) say(`${t.name}: only ${made} fields fit`);
}
say(`${fieldCount} fields (${cropCount} crops) round ${towns.length} towns`);

// ------------------------------------------------------------------ 8. experience by level band
const BANDS = [[1, 5, 0.6], [6, 10, 0.5], [11, 14, 0.5], [15, 19, 0.5], [20, 24, 0.5], [25, 29, 0.5], [30, 34, 0.5], [35, 39, 0.5],
  [40, 44, 0.5], [45, 49, 0.5], [50, 54, 0.5], [55, 60, 0.5]];
// (from the quests' own numbers each time: round 32's first run keeps them in `xp32`, and later runs start from those)
for (const q of Object.values(D.quests)) if (q.reward && q.reward.xp32 !== undefined) { q.reward.xp = q.reward.xp32; }
const bandLog = [];
for (const [a, b, share] of BANDS) {
  let need = 0;
  for (let l = a; l <= Math.min(b, 59); l++) need += X[l - 1];
  const qs = Object.values(D.quests).filter((q) => q.level >= a && q.level <= b && !q.repeat && q.reward && q.reward.xp);
  const have = qs.reduce((s2, q) => s2 + q.reward.xp, 0);
  const k = Math.max(0.5, Math.min(1.5, have ? share * need / have : 1));
  for (const q of qs) { q.reward.xp32 = q.reward.xp; q.reward.xp = round5(q.reward.xp * k); }
  if (D.quests && qs.some((q) => q.persuade)) for (const q of qs) if (q.persuade) q.persuade.xp_neutral = round5(q.reward.xp * 0.6);
  bandLog.push(`${a}-${b}: ${Math.round(100 * have / need)}% -> ${Math.round(100 * qs.reduce((s2, q) => s2 + q.reward.xp, 0) / need)}%`);
}
say('quest experience by band (share of what the band needs):', bandLog.join(', '));

fs.writeFileSync(FILE, JSON.stringify(D));
if (worldChanged) {
  // (the world file is written by text, as the other content scripts do: only the mended sets change)
  let txt = WT;
  for (const P of WORLD.frontier.parts) {
    for (const [id, set] of Object.entries(P.instances)) {
      if (set.k !== 'f') continue;
      const old = JSON.parse(WT).frontier.parts.find((x) => x.id === P.id).instances[id];
      if (old.d === set.d) continue;
      const from = JSON.stringify(old), to = JSON.stringify(set);
      if (!txt.includes(from)) { say('could not find the old set in the text', P.id, id); continue; }
      txt = txt.replace(from, to);
    }
  }
  fs.writeFileSync(WORLD_FILE, txt);
}
say(`done (${fixedSets} sets mended)`);
