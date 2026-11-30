// Round 28a (owner, 2026-12-01: "the item we use for travel stones, let it be only for that purpose. remive everywhere
// else."): the waystones are the land's standing stone, stretched tall, with a rune (app.js). The same stone stood in
// 219 other places as decoration (89 out in the land: rings at the regions' landmarks, ruins, Ancients' sites, one by
// some villages; 6 in the home land; 124 in dungeons: rings round glowing runes, stones in bone heaps), so a player could
// not tell a waystone from a stone. Now:
//   - by a village or a lone camp (a part whose id starts fr_v_), the stone and its collision box go;
//   - everywhere else (a landmark's ring, a ruin, an Ancients' site, a dungeon) it becomes a ruined pillar of the same
//     height in the same spot (a whole column if it stood 2.6 m or more, a broken one below), so the landmarks keep their
//     shape and nothing turns into an invisible wall.
// Safe to run again (nothing to do once no stone is left). Run it after the other content scripts (order in STATUS.md):
//   node tools/web_preview/content/stones28.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const WORLD = path.join(HERE, 'data/world.json');
const ENV = path.join(HERE, 'data/env.json');
const W = JSON.parse(fs.readFileSync(WORLD, 'utf8'));
const E = JSON.parse(fs.readFileSync(ENV, 'utf8'));

const STONE = 'standing_stone';
const TOP = { standing_stone: 1.025, column: 3.02, column_broken: 1.112 };   // each shape's height at scale 1 (env.json)
const i16 = (b64) => { const b = Buffer.from(b64, 'base64'); return Array.from(new Int16Array(b.buffer, b.byteOffset, b.length >> 1)); };
const b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
const STRIDE = { s: 5, f: 12 };

// One stone ('f': x y z cm, 3 angles mrad, 3 scales x100, tint; 's': x y z cm, yaw mrad, scale x1000) as a pillar.
function pillarOf(k, e) {
  if (k === 's') {
    const sc = e[4] / 1000, h = TOP.standing_stone * sc;
    const shape = h >= 2.6 ? 'column' : 'column_broken';
    return { shape, k: 's', e: [e[0], e[1], e[2], e[3], (shape === 'column' ? h / TOP.column : sc * 0.95) * 1000] };
  }
  const sx = e[6] / 100, sy = e[7] / 100, sz = e[8] / 100, h = TOP.standing_stone * sy;
  const shape = h >= 2.6 ? 'column' : 'column_broken';
  const w = Math.max(0.7, Math.min(1.3, (sx + sz) / 2)) * (shape === 'column' ? 0.85 : 1);
  return { shape, k: 'f', e: [e[0], e[1], e[2], e[3], e[4], e[5], w * 100, h / TOP[shape] * 100, w * 100, e[9], e[10], e[11]] };
}
// A pillar's entry in a set of the other kind
function convert(e, from, to) {
  if (from === to) return e;
  if (from === 's') return [e[0], e[1], e[2], 0, e[3], 0, e[4] / 10, e[4] / 10, e[4] / 10, 205, 200, 190];
  return [e[0], e[1], e[2], e[4], (e[6] + e[7] + e[8]) / 3 * 10];                     // ('f' to 's': a uniform scale)
}
function addTo(instances, shape, k, entries) {
  if (!entries.length) return;
  const set = instances[shape];
  if (!set) { instances[shape] = { k, n: entries.length, d: b64([].concat(...entries)) }; return; }
  const d = i16(set.d);
  for (const e of entries) d.push(...convert(e, k, set.k).map(Math.round));
  set.d = b64(d); set.n = d.length / STRIDE[set.k];
}
// Take the stones out of a set of instances; `keep(e)` false drops one, else it becomes a pillar. Returns the dropped ones.
function swap(instances, keep) {
  const set = instances[STONE];
  if (!set) return { pillars: 0, dropped: [] };
  const d = i16(set.d), st = STRIDE[set.k], out = { column: [], column_broken: [] }, dropped = [];
  for (let i = 0; i < d.length; i += st) {
    const e = d.slice(i, i + st);
    if (!keep(e)) { dropped.push(e); continue; }
    const p = pillarOf(set.k, e);
    out[p.shape].push(p.e);
  }
  delete instances[STONE];
  for (const shape of Object.keys(out)) addTo(instances, shape, set.k, out[shape]);
  return { pillars: out.column.length + out.column_broken.length, dropped };
}
// the shapes a place uses (the frontier's list covers all its parts)
const fixUsed = (o, sets = [o.instances]) => {
  if (Array.isArray(o.used)) o.used = [...new Set(o.used.filter((u) => u !== STONE).concat(...sets.map((x) => Object.keys(x || {}))))].sort();
};

let pillars = 0, removed = 0, boxes = 0;
// 1. out in the land
for (const P of W.frontier.parts) {
  if (!P.instances[STONE]) continue;
  const village = P.id.startsWith('fr_v_');
  const r = swap(P.instances, () => !village);
  pillars += r.pillars; removed += r.dropped.length;
  if (r.dropped.length && P.colliders && P.colliders.d) {          // the dropped stones' collision boxes go too
    const c = P.colliders, d = i16(c.d), o = c.o, keepBox = [];
    const at = r.dropped.map((e) => [P.centre[0] + e[0] / 100, P.centre[2] + e[2] / 100]);
    for (let i = 0; i < d.length; i += 8) {
      const x = o[0] + d[i] / 100, z = o[2] + d[i + 2] / 100;
      const k = at.findIndex(([sx, sz]) => Math.hypot(sx - x, sz - z) < 0.35);
      if (k >= 0) { at.splice(k, 1); boxes++; continue; }
      keepBox.push(...d.slice(i, i + 8));
    }
    c.d = b64(keepBox);                                  // (its `n` is left as it was: the page does not read it)
    if (at.length) console.log(`(${P.id}: ${at.length} stone(s) without a box of their own)`);
  }
}
fixUsed(W.frontier, W.frontier.parts.map((P) => P.instances));
// 2. the dungeons
for (const [id, G] of Object.entries(W.dungeons)) {
  if (!G.instances || !G.instances[STONE]) continue;
  pillars += swap(G.instances, () => true).pillars;
  fixUsed(G);
}
// 3. the home land (the training yard's two posts and the monoliths east of the camp)
if (E.instances[STONE]) pillars += swap(E.instances, () => true).pillars;

fs.writeFileSync(WORLD, JSON.stringify(W));
fs.writeFileSync(ENV, JSON.stringify(E));
console.log(`stones28: ${pillars} stones became ruined pillars, ${removed} by villages removed (with ${boxes} collision boxes); ` +
  'the waystones are the only standing stones now');
