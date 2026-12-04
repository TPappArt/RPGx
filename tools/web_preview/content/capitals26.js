// Round 26 (owner, 2026-11-30: "create a capital city from one of the lvl 20+ settlements. and one from a lvl 40+. Think
// stormwind and/or dalaran"): two towns grow into capitals round their old squares (all proposed lore).
//   Tidemark (the Drowned Coast, 26-33): the Crown's city on the frontier, seat of the Lady Regent. A curtain wall on
//     the landward side with towered gates where the roads come in; the Regent's Hall (a great keep you walk into, her
//     throne inside) on the hill to the east; the Lantern Hall (a temple with a bell tower); a market with a fountain;
//     streets of houses with lamps; a harbour of piers, moored ships and a lighthouse; and out in the bay, risen from the
//     water, the Sea Gate (the story goes there).
//   Brightwater (the Greening, 40-48): the Spire City, where the Conclave of scholars has built round an Ancient spire
//     that rose out of the lake shore: the spire (38 m, violet bands, rings of light hanging round it), the Conclave's
//     tower (walk in), gardens, violet lamps, a lighter wall with gates, streets, a market.
// Both: more people (townsfolk and guards), the pads under the big buildings, the land's own trees kept off the city
// (a 'clear' pad: frontier.js), beast packs and bandit camps that stood where the walls go moved outside, `capital` and
// the places the story uses (`spots`) on the town's place.
// Run again at any time: it takes out what it added (ids cap26_*), puts back what it moved, then adds.
// Run: node tools/web_preview/content/capitals26.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const { keep } = require(path.join(__dirname, 'keep25.js'));
const K26 = require(path.join(__dirname, 'kit26.js'));
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const ENV = JSON.parse(fs.readFileSync(path.join(HERE, 'data/env.json'), 'utf8'));
const b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
const i16 = (s) => { const u = Buffer.from(s, 'base64'); return new Int16Array(u.buffer, u.byteOffset, u.length >> 1); };
const r2 = (v) => Math.round(v * 100) / 100;
const DEG = Math.PI / 180;
const deg = (a) => { const d = (a / DEG) % 360; return d >= 180 ? d - 360 : d < -180 ? d + 360 : d; };

// ------------------------------------------------------------------ take out what an earlier run added
const ours = (id) => typeof id === 'string' && id.startsWith('cap26_');
const ORIG = path.join(__dirname, '.orig', 'capitals26.json');
W.frontier.parts = W.frontier.parts.filter((p) => !ours(p.id));
for (const k of Object.keys(W.kit)) if (ours(k)) delete W.kit[k];
D.world.frontier.pads = D.world.frontier.pads.filter((p) => !(p.length > 5 && p[5] === 'cap26'));
D.world.npcs = D.world.npcs.filter((n) => !ours(n.id));
D.world.places = D.world.places.filter((p) => !ours(p.id));
if (fs.existsSync(ORIG)) {
  const O = JSON.parse(fs.readFileSync(ORIG, 'utf8'));
  const have = new Set(D.world.nodes.map((n) => n.id));
  for (const n of O.nodes || []) if (!have.has(n.id)) D.world.nodes.push(n);
  for (const { i, pos, spots } of O.pockets || []) if (D.world.pockets[i]) { D.world.pockets[i].pos = pos; if (spots) D.world.pockets[i].spots = spots; }
  for (const { id, pos, members } of O.camps || []) { const c = D.world.camps.find((x) => x.id === id); if (c) { c.pos = pos; c.members = members; } }
  for (const { id, place } of O.places || []) { const i = D.world.places.findIndex((p) => p.id === id); if (i >= 0) D.world.places[i] = place; }
}
const moved = { nodes: [], pockets: [], camps: [], places: [] };

// ------------------------------------------------------------------ the shapes
const KEEP = keep();
const kit = { cap26_ship: K26.shapes.ship(), cap26_spire: K26.shapes.spire(), cap26_spire_glow: K26.shapes.spire_glow(), cap26_ring: K26.shapes.ring(),
  cap26_throne: K26.shapes.throne(), cap26_lamp: K26.shapes.lamp(), cap26_lamp_glow: K26.shapes.lamp_glow(), cap26_carpet: K26.shapes.carpet() };
Object.assign(W.kit, kit);

let seed = 2626;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Oriented rectangles: {x, z, hw, hd, yaw}; do two overlap? (separating axes)
function overlap(a, b) {
  const axes = [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2];
  const corners = (r) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => {
    const lx = i * r.hw, lz = j * r.hd;
    return [r.x + lx * Math.cos(r.yaw) + lz * Math.sin(r.yaw), r.z - lx * Math.sin(r.yaw) + lz * Math.cos(r.yaw)];
  });
  const A = corners(a), B = corners(b);
  for (const t of axes) {
    const ax = Math.cos(t), az = -Math.sin(t);
    const pa = A.map(([x, z]) => x * ax + z * az), pb = B.map(([x, z]) => x * ax + z * az);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}

function city(cfg) {
  const place = D.world.places.find((p) => p.id === cfg.place);
  moved.places.push({ id: place.id, place: JSON.parse(JSON.stringify(place)) });
  const [px, pz] = place.pos;
  const RC = [px + cfg.ring[0], pz + cfg.ring[1]], R = cfg.R;
  // pads first (the palace's, the temple's, the spire's ground), then a land that knows them
  for (const [ox, oz, r, fade] of cfg.pads) {
    const x = px + ox, z = pz + oz;
    const l0 = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
    D.world.frontier.pads.push([r2(x), r2(z), r, r2(l0.groundY(x, z)), fade, 'cap26']);
  }
  D.world.frontier.pads.push([r2(RC[0]), r2(RC[1]), R + 4, 'clear', 6, 'cap26']);         // the land's own trees stay outside
  const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
  const gy = (x, z) => land.groundY(x, z);
  const wet = (x, z) => { const w = land.waterAt(x, z); return w !== null && gy(x, z) < w + 0.15; };
  const CX = px, CZ = pz, CY = gy(px, pz);

  // what is there already: every box of every part within reach, the people, the waystones
  const busy = [];
  for (const part of W.frontier.parts) {
    if (Math.hypot(part.centre[0] - RC[0], part.centre[2] - RC[1]) > R + 140 || !part.colliders || !part.colliders.d) continue;
    const d = i16(part.colliders.d), o = part.colliders.o;
    for (let i = 0; i < d.length; i += 8) {
      if (d[i + 4] < 40 || d[i + 3] * d[i + 5] < 900) continue;                    // (low or tiny: kerbs, pebbles)
      busy.push({ x: o[0] + d[i] / 100, z: o[2] + d[i + 2] / 100, hw: d[i + 3] / 200, hd: d[i + 5] / 200, yaw: (d[i + 6] / 100) * DEG });
    }
  }
  for (const n of D.world.npcs) if (Math.hypot(n.pos[0] - RC[0], n.pos[2] - RC[1]) < R + 20) busy.push({ x: n.pos[0], z: n.pos[2], hw: 1.6, hd: 1.6, yaw: 0 });
  for (const s of D.world.waystones) if (Math.hypot(s.pos[0] - RC[0], s.pos[1] - RC[1]) < R + 20) busy.push({ x: s.pos[0], z: s.pos[1], hw: 3, hd: 3, yaw: 0 });
  const mine = [];
  const free = (r, { water = false, inside = true, road = 0, town = true } = {}) => {
    if (inside && Math.hypot(r.x - RC[0], r.z - RC[1]) > R - 6 - Math.max(r.hw, r.hd)) return false;
    if (town && Math.hypot(r.x - px, r.z - pz) < (place.r || 26) + 6 + Math.max(r.hw, r.hd)) return false;     // the old square stays as it was
    for (const b of busy) if (overlap(r, b)) return false;
    for (const b of mine) if (overlap(r, b)) return false;
    if (!water) for (const [i, j] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const lx = i * r.hw, lz = j * r.hd, x = r.x + lx * Math.cos(r.yaw) + lz * Math.sin(r.yaw), z = r.z - lx * Math.sin(r.yaw) + lz * Math.cos(r.yaw);
      if (wet(x, z) || !land.inside(x, z)) return false;
    }
    if (road && land.roadDist(r.x, r.z) < road + Math.min(r.hw, r.hd)) return false;
    return true;
  };
  const claim = (r) => { mine.push(r); return r; };

  // the part
  const inst = {}, cols = [], tilted = [];
  // (round 32: a set holds one kind of row; a plain copy put into a set of freely turned ones is written as one of them,
  // and the other way round the set becomes free. Mixed rows drew as huge black shapes: owner, "a black dome")
  const asFree = (r) => [r[0], r[1], r[2], 0, r[3], 0, r[4] / 10, r[4] / 10, r[4] / 10, 255, 255, 255];
  const add = (id, kind, row) => {
    const set = (inst[id] = inst[id] || { k: kind, rows: [] });
    if (set.k !== kind) {
      if (kind === 's') row = asFree(row);
      else { set.rows = set.rows.map(asFree); set.k = 'f'; }
    }
    set.rows.push(row);
  };
  const S = (id, x, z, y, yaw, s = 1) => add(id, 's', [(x - CX) * 100, (y - CY) * 100, (z - CZ) * 100, yaw * 1000, s * 1000]);
  const F = (id, x, z, y, yaw, sc, tint = [255, 255, 255], ax = 0, az = 0) => add(id, 'f', [(x - CX) * 100, (y - CY) * 100, (z - CZ) * 100, ax * 1000, yaw * 1000, az * 1000, sc[0] * 100, sc[1] * 100, sc[2] * 100, ...tint]);
  const box = (x, z, y, sx, sy, sz, yaw = 0, cam = true) => cols.push([(x - CX) * 100, (y - CY) * 100, (z - CZ) * 100, sx * 100, sy * 100, sz * 100, deg(yaw) * 100, cam ? 1 : 0]);
  const tbox = (x, z, y, sx, sy, sz, pitch, yaw, cam) => tilted.push([(x - CX) * 100, (y - CY) * 100, (z - CZ) * 100, sx * 100, sy * 100, sz * 100, pitch * 100, deg(yaw) * 100, cam ? 1 : 0]);
  const clearNodes = (r, m = 1.5) => {
    D.world.nodes = D.world.nodes.filter((n) => {
      const hit = overlap({ x: n.pos[0], z: n.pos[1], hw: m, hd: m, yaw: 0 }, r);
      if (hit) moved.nodes.push(n);
      return !hit;
    });
  };
  // a keep-shaped building (content/keep25.js) at (x, z), turned so its door looks along `yaw`, `k` times the size;
  // its own props are left out (the city furnishes it)
  const bigKeep = (x, z, yaw, k) => {
    const y = gy(x, z);
    S('c24_keep', x, z, y, yaw, k);
    for (const b of KEEP.boxes) {
      const lx = b.c[0] * k, lz = b.c[2] * k, wx = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), wz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
      if (b.pitch) tbox(wx, wz, y + b.c[1] * k, b.s[0] * k, b.s[1] * k, b.s[2] * k, b.pitch, yaw + b.yaw * DEG, b.cam);
      else box(wx, wz, y + b.c[1] * k, b.s[0] * k, b.s[1] * k, b.s[2] * k, yaw + b.yaw * DEG, b.cam);
    }
    const r = claim({ x, z, hw: KEEP.O * k + 1, hd: KEEP.O * k + 1, yaw });
    clearNodes(r);
    // keep-local (u, v) to the world, and its floors
    return { at: (u, v) => [x + u * k * Math.cos(yaw) + v * k * Math.sin(yaw), z - u * k * Math.sin(yaw) + v * k * Math.cos(yaw)], y, F1: y + KEEP.F1 * k, F2: y + KEEP.F2 * k, k };
  };

  // ---------------------------------------------------------------- the curtain wall, its towers and gates
  const N = cfg.segments, wallH = cfg.wallH, pts = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * 2 * Math.PI; pts.push([RC[0] + Math.sin(a) * R, RC[1] + Math.cos(a) * R]); }
  const gates = [], towerAt = new Set();
  for (let i = 0; i < N; i++) {
    const A = pts[i], B = pts[(i + 1) % N], mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const yaw = Math.atan2(B[0] - A[0], B[1] - A[1]) + Math.PI / 2;            // the wall runs along its local x
    let wetN = 0, road = -1;
    for (let t = 0; t <= 1.0001; t += 0.1) {
      const x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
      if (wet(x, z) || !land.inside(x, z)) wetN++;
      if (land.roadDist(x, z) < 2.5 && road < 0) road = t;
    }
    if (wetN > 2) continue;                                                   // the shore: the harbour or the lake is open
    towerAt.add(i); towerAt.add((i + 1) % N);
    const lo = Math.min(gy(A[0], A[1]), gy(B[0], B[1]), gy(mx, mz)) - 0.6, hi = Math.max(gy(A[0], A[1]), gy(B[0], B[1]), gy(mx, mz)) + wallH;
    const seg = (t0, t1) => {
      const x0 = A[0] + (B[0] - A[0]) * t0, z0 = A[1] + (B[1] - A[1]) * t0, x1 = A[0] + (B[0] - A[0]) * t1, z1 = A[1] + (B[1] - A[1]) * t1;
      const len = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (len < 0.5) return;
      F('wall_stone', cx, cz, lo, yaw, [len / 4 + 0.05, (hi - lo) / 3.6, 1.7], cfg.wallTint);
      box(cx, cz, (lo + hi) / 2, len, hi - lo, 1.7, yaw);
      for (let d = 0.8; d < len - 0.4; d += 1.7) {                             // battlements
        const x = x0 + (x1 - x0) * d / len, z = z0 + (z1 - z0) * d / len;
        F('ashlar', x, z, hi + 0.35, yaw, [0.9, 0.7, 1.7], cfg.wallTint);
      }
      box(cx, cz, hi + 0.6, len, 1.2, 1.7, yaw, false);
      clearNodes({ x: cx, z: cz, hw: len / 2 + 1, hd: 2.5, yaw });
    };
    if (road >= 0) {                                                          // a gate where the road comes through
      const tg = Math.max(0.2, Math.min(0.8, road)), g = 4.2 / L;
      seg(0, tg - g - 3.4 / L); seg(tg + g + 3.4 / L, 1);
      const gx = A[0] + (B[0] - A[0]) * tg, gz = A[1] + (B[1] - A[1]) * tg, gy0 = gy(gx, gz);
      for (const s of [-1, 1]) {
        const tx = gx + Math.cos(yaw) * s * 5.6, tz = gz - Math.sin(yaw) * s * 5.6;
        F('tower_stone', tx, tz, gy(tx, tz) - 0.4, yaw, [0.7, 1.75, 0.7], cfg.wallTint);
        box(tx, tz, gy(tx, tz) + 6, 3.9, 13, 3.9, yaw);
        S('banner_pole', tx - Math.sin(yaw) * 3, tz - Math.cos(yaw) * 3, gy(tx, tz), yaw, 1.2);
        F('cloth', tx - Math.sin(yaw) * 3, tz - Math.cos(yaw) * 3, gy(tx, tz) + 4.4, yaw, [1.1, 1.3, 1], cfg.banner);
      }
      F('arch', gx, gz, gy0 - 0.2, yaw, [1.45, 1.45, 1.6], cfg.wallTint);
      gates.push({ x: gx, z: gz, yaw, y: gy0 });
      claim({ x: gx, z: gz, hw: 9, hd: 4, yaw });
    } else seg(0, 1);
  }
  for (const i of towerAt) {
    const [x, z] = pts[i];
    if (gates.some((g) => Math.hypot(g.x - x, g.z - z) < 9)) continue;
    F('tower_stone', x, z, gy(x, z) - 0.5, (i / N) * 2 * Math.PI, [0.85, 1.6, 0.85], cfg.wallTint);
    box(x, z, gy(x, z) + 5.5, 4.6, 12, 4.6, (i / N) * 2 * Math.PI);
    clearNodes({ x, z, hw: 3.5, hd: 3.5, yaw: 0 });
    claim({ x, z, hw: 3, hd: 3, yaw: 0 });
  }
  for (let i = 0; i < N; i++) claim({ x: (pts[i][0] + pts[(i + 1) % N][0]) / 2, z: (pts[i][1] + pts[(i + 1) % N][1]) / 2, hw: Math.PI * R / N + 1, hd: 3, yaw: Math.atan2(pts[(i + 1) % N][0] - pts[i][0], pts[(i + 1) % N][1] - pts[i][1]) + Math.PI / 2 });

  const spots = {};
  const tint = cfg.wallTint;
  // ---------------------------------------------------------------- the great buildings (each city's own, below)
  const ctx = { px, pz, RC, R, gy, land, wet, F, S, box, claim, free, clearNodes, bigKeep, spots, gates, rnd, tint, cfg };
  cfg.build(ctx);

  // ---------------------------------------------------------------- streets from the old square out to the gates and the great buildings
  const goals = gates.map((g) => [g.x, g.z]).concat(cfg.streetsTo.map((k) => spots[k] && [spots[k][0], spots[k][2]]).filter(Boolean));
  const lamps = [];
  for (const [gx, gz] of goals) {
    const a = Math.atan2(gx - px, gz - pz), from = (place.r || 26) + 4, to = Math.hypot(gx - px, gz - pz) - 6;
    for (let d = from; d < to; d += 1.4) {                                   // paving: three stones across
      const x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d;
      for (const s of [-1.4, 0, 1.4]) {
        const sx = x + Math.cos(a) * s, sz = z - Math.sin(a) * s;
        if (!wet(sx, sz)) S(rnd() < 0.5 ? 'flagstone_a' : 'flagstone_b', sx, sz, gy(sx, sz) + 0.03, rnd() * 6.28, 0.95 + rnd() * 0.25);
      }
    }
    for (let d = from + 4; d < to - 4; d += 13) {                             // lamps along one side
      const x = px + Math.sin(a) * d + Math.cos(a) * 3.2, z = pz + Math.cos(a) * d - Math.sin(a) * 3.2;
      if (lamps.some((l) => Math.hypot(l[0] - x, l[1] - z) < 8) || !free({ x, z, hw: 0.4, hd: 0.4, yaw: 0 }, { town: false })) continue;
      S('cap26_lamp', x, z, gy(x, z), a, 1); F('cap26_lamp_glow', x, z, gy(x, z), a, [1, 1, 1], cfg.lampTint);
      box(x, z, gy(x, z) + 1.6, 0.3, 3.2, 0.3, 0, false);
      lamps.push([x, z]);
    }
    // houses on both sides, facing the street
    for (let d = from + 6; d < to - 6; d += 8.6) {
      for (const side of [-1, 1]) {
        const off = 8.2, x = px + Math.sin(a) * d + Math.cos(a) * side * off, z = pz + Math.cos(a) * d - Math.sin(a) * side * off;
        const yaw = a + (side > 0 ? -Math.PI / 2 : Math.PI / 2);           // the door toward the street
        const r = { x, z, hw: 3.2, hd: 3.5, yaw };
        if (!free(r, { road: 1.5 })) continue;
        const kind = rnd() < cfg.stone ? 'house_stone' : 'house_timber', y = Math.min(...[[0, 0], [3, 3], [-3, 3], [3, -3], [-3, -3]].map(([i, j]) => gy(x + i, z + j)));
        S(kind, x, z, y - 0.15, yaw, 1);
        box(x, z, y + 2.6, 5.8, 5.4, 6.4, yaw);
        claim(r); clearNodes(r);
        if (rnd() < 0.5) { const bx = x + Math.sin(yaw) * 3.9 + Math.cos(yaw) * 2, bz = z + Math.cos(yaw) * 3.9 - Math.sin(yaw) * 2; S(rnd() < 0.5 ? 'barrel' : 'crate', bx, bz, gy(bx, bz) + (rnd() < 0.5 ? 0 : 0.3), rnd() * 6.28, 0.6); }
      }
    }
  }
  // ---------------------------------------------------------------- people: townsfolk along the streets, guards at the gates
  const BASES = ['human_male', 'human_female', 'brann_male', 'brann_female', 'veyli_male', 'veyli_female', 'nymari_male', 'nymari_female', 'keth_male', 'keth_female'];
  let n = 0;
  for (const [gx, gz] of goals) {
    const a = Math.atan2(gx - px, gz - pz), L = Math.hypot(gx - px, gz - pz);
    for (const d of [L * 0.45, L * 0.75]) {
      const x = px + Math.sin(a) * d + Math.cos(a) * 2, z = pz + Math.cos(a) * d - Math.sin(a) * 2;
      if (wet(x, z)) continue;
      D.world.npcs.push({ id: `cap26_${cfg.id}_folk${++n}`, role: 'folk', place: cfg.place, area: place.area, base: BASES[Math.floor(rnd() * BASES.length)], skin: Math.floor(rnd() * 3),
        pos: [r2(x), r2(gy(x, z)), r2(z)], yaw: r2(a + (rnd() - 0.5) * 2) });
    }
  }
  gates.forEach((g, i) => {
    for (const s of [-1, 1]) {
      const x = g.x + Math.cos(g.yaw) * s * 3.2 - Math.sin(g.yaw) * 2.5, z = g.z - Math.sin(g.yaw) * s * 3.2 - Math.cos(g.yaw) * 2.5;
      D.world.npcs.push({ id: `cap26_${cfg.id}_guard${i}_${s > 0 ? 'r' : 'l'}`, role: 'folk', place: cfg.place, area: place.area, base: s > 0 ? 'human_male' : 'brann_male', skin: i % 3,
        wear: cfg.guardWear, pos: [r2(x), r2(gy(x, z)), r2(z)], yaw: r2(g.yaw + Math.PI) });
    }
  });
  for (const [k, [x, z, yaw, base]] of Object.entries(cfg.extraFolk || {})) if (spots[k]) {
    const [sx, sy, sz] = spots[k];
    D.world.npcs.push({ id: `cap26_${cfg.id}_${x}`, role: 'folk', place: cfg.place, area: place.area, base, skin: 1, wear: cfg.guardWear, pos: [r2(sx + z), r2(sy), r2(sz + yaw)], yaw: 0 });
  }

  // ---------------------------------------------------------------- beasts and bandits that stood where the city is now
  D.world.pockets.forEach((p, i) => {
    const pzz = p.pos[p.pos.length - 1], d = Math.hypot(p.pos[0] - RC[0], pzz - RC[1]);
    if (d >= R + 35 || p.o25) return;
    moved.pockets.push({ i, pos: p.pos.slice(), ...(p.spots ? { spots: p.spots.map((s) => s.slice()) } : {}) });
    const k = (R + 50) / Math.max(d, 1), nx = RC[0] + (p.pos[0] - RC[0]) * k, nz = RC[1] + (pzz - RC[1]) * k, ox = p.pos[0];
    p.pos = p.pos.length === 3 ? [r2(nx), r2(gy(nx, nz)), r2(nz)] : [r2(nx), r2(nz)];
    if (p.spots) p.spots = p.spots.map(([sx, sz]) => [r2(sx + nx - ox), r2(sz + nz - pzz)]);
  });
  for (const c of D.world.camps) {
    const d = Math.hypot(c.pos[0] - RC[0], c.pos[2] - RC[1]);
    if (d >= R + 40) continue;
    moved.camps.push({ id: c.id, pos: c.pos.slice(), members: JSON.parse(JSON.stringify(c.members)) });
    const k = (R + 55) / Math.max(d, 1), nx = RC[0] + (c.pos[0] - RC[0]) * k, nz = RC[1] + (c.pos[2] - RC[1]) * k, dx = nx - c.pos[0], dz = nz - c.pos[2];
    c.pos = [r2(nx), r2(gy(nx, nz)), r2(nz)];
    for (const m of c.members) m.pos = [r2(m.pos[0] + dx), r2(gy(m.pos[0] + dx, m.pos[2] + dz)), r2(m.pos[2] + dz)];
  }

  // ---------------------------------------------------------------- the part, and what the town's place says now
  const part = { id: 'cap26_' + cfg.id, centre: [r2(CX), r2(CY), r2(CZ)], instances: {}, colliders: { o: [CX, CY, CZ], d: b64(cols.flat()), t: b64(tilted.flat()) }, fires: [] };
  for (const [id, v] of Object.entries(inst)) part.instances[id] = { k: v.k, n: v.rows.length, d: b64(v.rows.flat()) };
  W.frontier.parts.push(part);
  place.capital = true;
  place.title = cfg.title;
  place.r = Math.max(place.r || 26, R - 8);
  place.discover = R + 30;
  place.spots = Object.fromEntries(Object.entries(spots).map(([k, v]) => [k, v.map(r2)]));
  for (const extra of cfg.places || []) D.world.places.push(extra);
  const count = Object.values(inst).reduce((s, v) => s + v.rows.length, 0);
  console.log(`${cfg.name}: ${gates.length} gates, ${count} things, ${cols.length + tilted.length} boxes, ${Object.keys(spots).length} spots, ${n} townsfolk`);
}

// ====================================================================== Tidemark: the Crown's city
const CROWN = [52, 72, 150], GOLD = [206, 170, 82];
city({
  id: 'tidemark', place: 'fr_tidemark', name: 'Tidemark', title: 'The Crown\'s city on the frontier', R: 84, ring: [16, 6], segments: 22, wallH: 7.5,
  wallTint: [236, 230, 218], banner: CROWN, lampTint: [255, 255, 255], stone: 0.55, guardWear: { chest: 'steel', gloves: 'steel', boots: 'steel' },
  pads: [[64, 2, 16, 10], [36, 58, 11, 8], [-2, 50, 9, 6]],
  streetsTo: ['palace_door', 'temple_door', 'market'],
  build(c) {
    const { px, pz, gy, F, S, box, claim, clearNodes, bigKeep, spots, wet, rnd } = c;
    // the Regent's Hall: a great keep on the hill, its door toward the old square; the throne inside at the back
    const hx = px + 64, hz = pz + 2, yawHall = Math.atan2(px - hx, pz - hz);
    const H = bigKeep(hx, hz, yawHall, 1.45);
    const [tx, tz] = H.at(0, -4.4);
    S('cap26_throne', tx, tz, H.y, yawHall, 1.15);
    box(tx, tz, H.y + 0.5, 5.8, 1.0, 4.4, yawHall);
    spots.throne = [H.at(0, -2.2)[0], H.y + 0.05, H.at(0, -2.2)[1], yawHall];
    for (const [u, v] of [[-4.2, -5.2], [4.2, -5.2], [-4.2, 3.5], [4.2, 3.5]]) { const [x, z] = H.at(u, v); S('brazier', x, z, H.y, 0, 1); S('flame', x, z, H.y + 1.0, 0, 0.8); box(x, z, H.y + 0.5, 0.8, 1.06, 0.8, 0, false); }
    for (const u of [-3.0, 3.0]) { const [x, z] = H.at(u, -6.05); F('cloth', x, z, H.y + 4.6, yawHall, [1.1, 1.8, 1], CROWN); }
    { const [x, z] = H.at(0, 2.4); F('cap26_carpet', x, z, H.y + 0.03, yawHall, [2.2, 1, 11]); }
    { const [x, z] = H.at(0.6, 2.0); S('map_table', x, z, H.F1, yawHall + 0.3, 1.2); }
    for (const [u, v] of [[-5.2, -5.2], [5.2, -5.2], [-5.2, 5.2]]) { const [x, z] = H.at(u, v); S('banner_pole', x, z, H.F2, yawHall, 1.3); F('cloth', x, z, H.F2 + 4.6, yawHall, [1.2, 1.5, 1], CROWN); }
    // its front: banners and braziers, steps of paving down toward the town
    const door = H.at(0, KEEP.O + 3);
    spots.palace_door = [door[0], gy(door[0], door[1]), door[1], yawHall];
    for (const s of [-1, 1]) { const [x, z] = H.at(s * 5.6, KEEP.O + 2.2); S('banner_pole', x, z, gy(x, z), yawHall, 1.3); F('cloth', x, z, gy(x, z) + 4.6, yawHall, [1.2, 1.5, 1], CROWN); S('brazier', ...H.at(s * 3.3, KEEP.O + 3.2), gy(...H.at(s * 3.3, KEEP.O + 3.2)), 0, 1); }
    for (const s of [-1, 1]) { const [x, z] = H.at(s * 3.3, KEEP.O + 3.2); S('flame', x, z, gy(x, z) + 1.0, 0, 0.8); box(x, z, gy(x, z) + 0.5, 0.8, 1.06, 0.8, 0, false); }
    // the Lantern Hall: a temple with a bell tower, columns and braziers before it
    const lx = px + 36, lz = pz + 58, yawT = Math.atan2(px - lx, pz - lz), ly = gy(lx, lz);
    const at = (u, v) => [lx + u * Math.cos(yawT) + v * Math.sin(yawT), lz - u * Math.sin(yawT) + v * Math.cos(yawT)];
    F('house_stone', lx, lz, ly - 0.2, yawT, [2.3, 2.05, 2.7], [244, 238, 226]);
    box(lx, lz, ly + 5.8, 13.4, 11.7, 17.6, yawT);
    { const [x, z] = at(-5.2, -8.2); F('tower_stone', x, z, ly - 0.3, yawT, [0.62, 2.9, 0.62], [244, 238, 226]); box(x, z, ly + 10.5, 3.4, 21, 3.4, yawT); S('flame', x, z, ly + 21.4, 0, 1.6); }
    for (const u of [-4.5, -1.5, 1.5, 4.5]) { const [x, z] = at(u, 10.4); F('column', x, z, ly - 0.1, yawT, [1.0, 2.6, 1.0], [244, 238, 226]); box(x, z, ly + 3.9, 1.2, 7.8, 1.2, 0, false); }
    for (let k = 0; k < 3; k++) { const [x, z] = at(0, 11.6 + k * 0.9); F('slab', x, z, ly - 0.35 - k * 0.18, yawT, [12, 0.5, 0.9], [210, 204, 190]); }
    for (const s of [-1, 1]) { const [x, z] = at(s * 7.6, 12.6); S('brazier', x, z, gy(x, z), 0, 1.1); S('flame', x, z, gy(x, z) + 1.1, 0, 0.9); }
    const tdoor = at(0, 14.2);
    spots.temple_door = [tdoor[0], gy(tdoor[0], tdoor[1]), tdoor[1], yawT];
    claim({ x: lx, z: lz + 0, hw: 9, hd: 13, yaw: yawT }); clearNodes({ x: lx, z: lz, hw: 10, hd: 14, yaw: yawT });
    // the market: a fountain (a big well) in the middle, stalls round it, awnings, goods
    const mx = px - 2, mz = pz + 50, my = gy(mx, mz);
    S('well', mx, mz, my, 0, 2.2); box(mx, mz, my + 1.4, 3.6, 2.8, 3.6, 0);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 2 * Math.PI + 0.2, x = mx + Math.sin(a) * 9, z = mz + Math.cos(a) * 9, yaw = a + Math.PI;
      if (wet(x, z) || !c.free({ x, z, hw: 1.5, hd: 1.1, yaw }, { town: false })) continue;
      S(k % 3 === 2 ? 'awning' : 'stall', x, z, gy(x, z), yaw, 1); box(x, z, gy(x, z) + 1.2, 2.8, 2.4, 1.8, yaw, false);
      const gx2 = x + Math.sin(yaw) * 1.6, gz2 = z + Math.cos(yaw) * 1.6;
      S(['crate', 'barrel', 'sack'][k % 3], gx2, gz2, gy(gx2, gz2) + (k % 3 === 0 ? 0.3 : 0), rnd() * 6, 0.6);
      claim({ x, z, hw: 1.6, hd: 1.2, yaw });
    }
    spots.market = [mx, my, mz, 0];
    claim({ x: mx, z: mz, hw: 2.4, hd: 2.4, yaw: 0 });
    // the harbour: three piers out from the shore, two ships, a lighthouse, the harbour's goods
    const piers = [];
    for (const oz of [-30, -12, 8]) {
      let sx = null;
      for (let ox = -20; ox > -130; ox -= 1) { if (wet(px + ox, pz + oz)) { sx = ox + 2; break; } }
      if (sx === null) continue;
      const len = oz === -12 ? 40 : 28, x0 = px + sx, z0 = pz + oz, wl = c.land.waterAt(px + sx - 6, z0) ?? gy(x0, z0), deckY = wl + 0.9;
      const cx = x0 - len / 2;
      F('plank', cx, z0, deckY - 0.15, Math.PI / 2, [len, 0.3, 4.2], [168, 128, 86]);
      box(cx, z0, deckY - 0.15, len, 0.3, 4.2, Math.PI / 2);
      for (let d = 2; d < len; d += 4) for (const s of [-1, 1]) { const x = x0 - d, z = z0 + s * 2.0; F('post', x, z, wl - 3, 0, [0.4, deckY - wl + 3.9, 0.4], [120, 90, 60]); }
      for (let d = 4; d < len - 2; d += 7) { const x = x0 - d, z = z0 + (d % 14 < 7 ? 1.2 : -1.2); S(d % 14 < 7 ? 'crate' : 'barrel', x, z, deckY + (d % 14 < 7 ? 0.3 : 0), rnd() * 6, 0.6); }
      piers.push({ x0, z0, len, wl, deckY });
      claim({ x: cx, z: z0, hw: len / 2, hd: 2.2, yaw: Math.PI / 2 });
      // a ramp of planks from the shore up to the deck
      const ry = gy(x0 + 2, z0);
      F('plank', x0 + 1.5, z0, (ry + deckY) / 2 - 0.15, Math.PI / 2, [4.2, 0.25, 4.2], [168, 128, 86], 0, -Math.atan2(deckY - ry, 4));
    }
    piers.forEach((p, i) => {
      if (i === 1) {                                                       // the long pier: a lighthouse at its end
        const x = p.x0 - p.len - 1.5, z = p.z0;
        F('plank', x, z, p.deckY - 0.15, 0, [7, 0.3, 7], [168, 128, 86]); box(x, z, p.deckY - 0.15, 7, 0.3, 7, 0);
        F('tower_stone', x, z, p.deckY - 0.1, 0, [0.7, 2.2, 0.7], [240, 236, 228]); box(x, z, p.deckY + 7.9, 3.8, 16, 3.8, 0);
        S('flame', x, z, p.deckY + 16.2, 0, 2.0); F('cap26_lamp_glow', x, z, p.deckY + 12.7, 0, [4, 3, 4]);
        spots.harbour = [p.x0 - 6, p.deckY, p.z0, -Math.PI / 2];
      }
      if (i !== 1) {                                                       // a ship along this pier
        const x = p.x0 - p.len / 2 - 1, z = p.z0 + (i === 0 ? -6.4 : 6.4);
        S('cap26_ship', x, z, p.wl - 1.0, Math.PI / 2, 1);
        box(x, z, p.wl - 0.1, 12, 3.6, 4.4, Math.PI / 2);
        box(x + 7.2, z, p.wl + 0.4, 3, 3, 2.4, Math.PI / 2);
      }
    });
    // the Sea Gate: an Ancient arch that rose out of the bay, runes alight on it (the story's)
    const sgx = px - 96, sgz = pz - 62, wl = c.land.waterAt(sgx, sgz) ?? gy(sgx, sgz);
    F('arch', sgx, sgz, wl - 2.5, 0.6, [3.0, 3.0, 2.4], [208, 214, 220]);
    F('vault_runes', sgx, sgz, wl - 2.5 + 1.4, 0.6, [4.4, 3.0, 1], [120, 220, 230]);
    for (const s of [-1, 1]) F('vault_pillar', sgx + Math.cos(0.6) * s * 10.5, sgz - Math.sin(0.6) * s * 10.5, wl - 2, 0.6, [1.6, 2.8, 1.6], [208, 214, 220]);
    spots.sea_gate = [sgx, wl, sgz, 0.6];
    c.cfg.places = [{ id: 'cap26_sea_gate', name: 'The Sea Gate', kind: 'ruin', area: 'drowned_coast', pos: [r2(sgx), r2(sgz)], r: 16, discover: 60 }];
  },
});

// ====================================================================== Brightwater: the Spire City
const VIOLET = [132, 92, 196];
city({
  id: 'brightwater', place: 'fr_brightwater', name: 'Brightwater', title: 'The Spire City', R: 80, ring: [12, 14], segments: 20, wallH: 5.5,
  wallTint: [236, 232, 244], banner: VIOLET, lampTint: [205, 170, 255], stone: 0.75, guardWear: { chest: 'cloth', gloves: 'cloth', boots: 'leather' },
  pads: [[24, -42, 10, 6], [50, -14, 13, 8]],
  streetsTo: ['spire_door', 'conclave_door', 'garden'],
  build(c) {
    const { px, pz, gy, F, S, box, claim, clearNodes, bigKeep, spots, rnd } = c;
    // the spire, rising from the lake shore, with three rings of light round it and glowing stones in a circle
    const sx = px + 24, sz = pz - 42, sy = gy(sx, sz);
    S('cap26_spire', sx, sz, sy, 0, 1); S('cap26_spire_glow', sx, sz, sy, 0, 1);
    box(sx, sz, sy + 1, 14.5, 3, 14.5, 22.5 * DEG); box(sx, sz, sy + 18, 8, 32, 8, 22.5 * DEG);
    const ringRows = [[15, 0.25, 0.1, 1.6], [24, -0.18, 0.2, 1.25], [32.5, 0.1, -0.22, 0.9]];
    for (const [h, ax, az, s] of ringRows) F('cap26_ring', sx, sz, sy + h, h * 0.1, [s, s, s], [255, 255, 255], ax, az);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * Math.PI; F('glyph', sx + Math.sin(a) * 10.5, sz + Math.cos(a) * 10.5, sy, a, [2.4, 2.4, 2.4], [205, 170, 255]); }
    const door = [sx, sz + 9.5];                                              // its door looks south, toward the city
    spots.spire_door = [door[0], gy(door[0], door[1]), door[1], 0];
    claim({ x: sx, z: sz, hw: 11, hd: 11, yaw: 0 }); clearNodes({ x: sx, z: sz, hw: 12, hd: 12, yaw: 0 });
    // the Conclave's tower: a keep to walk into, its banners violet; tables and books inside
    const cx = px + 50, cz = pz - 14, yawC = Math.atan2(px - cx, pz - cz);
    const T = bigKeep(cx, cz, yawC, 1.25);
    for (const [u, v] of [[-3, -4.5], [3, -4.5]]) { const [x, z] = T.at(u, v); S('map_table', x, z, T.y, yawC, 1.1); }
    for (const [u, v] of [[-4.6, -4.6], [4.6, 4.6]]) { const [x, z] = T.at(u, v); S('brazier', x, z, T.y, 0, 1); F('flame', x, z, T.y + 1.0, 0, [0.8, 0.8, 0.8], [190, 150, 255]); }
    for (const u of [-2.8, 2.8]) { const [x, z] = T.at(u, KEEP.O + 0.06); F('cloth', x, z, T.y + 9.2, yawC, [1.25, 1.7, 1], VIOLET); }
    for (const [u, v] of [[-5.2, -5.2], [5.2, -5.2], [-5.2, 5.2]]) { const [x, z] = T.at(u, v); S('glyph', x, z, T.F2, 0, 2.0); }
    const cdoor = T.at(0, KEEP.O + 3);
    spots.conclave_door = [cdoor[0], gy(cdoor[0], cdoor[1]), cdoor[1], yawC];
    spots.conclave_top = [T.at(0, 0)[0], T.F2 + 0.05, T.at(0, 0)[1], yawC];
    // a garden between the old square and the spire: trees in rows, beds of flowers, benches of stone
    const gx = px - 8, gz = pz - 38;
    for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
      const x = gx + i * 6, z = gz + j * 7;
      if (c.wet(x, z) || !c.free({ x, z, hw: 1, hd: 1, yaw: 0 }, { town: false })) continue;
      if ((i + j) % 2 === 0) { S(rnd() < 0.5 ? 'birch_a' : 'oak_a', x, z, gy(x, z), rnd() * 6, 0.8); box(x, z, gy(x, z) + 1.5, 0.6, 3, 0.6, 0, false); }
      else { S('lavender', x, z, gy(x, z), rnd() * 6, 1.4); S('heather', x + 1.2, z, gy(x + 1.2, z), rnd() * 6, 1.3); }
      claim({ x, z, hw: 1.4, hd: 1.4, yaw: 0 });
    }
    spots.garden = [gx, gy(gx, gz), gz, 0];
    // a small market by the south gate road
    const mx = px + 4, mz = pz + 46;
    S('well', mx, mz, gy(mx, mz), 0, 1.8); box(mx, mz, gy(mx, mz) + 1.2, 3, 2.4, 3, 0);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 2 * Math.PI, x = mx + Math.sin(a) * 8, z = mz + Math.cos(a) * 8, yaw = a + Math.PI;
      if (!c.free({ x, z, hw: 1.5, hd: 1.1, yaw }, { town: false })) continue;
      S(k % 2 ? 'awning' : 'stall', x, z, gy(x, z), yaw, 1); box(x, z, gy(x, z) + 1.2, 2.8, 2.4, 1.8, yaw, false);
      claim({ x, z, hw: 1.6, hd: 1.2, yaw });
    }
    spots.market = [mx, gy(mx, mz), mz, 0];
    claim({ x: mx, z: mz, hw: 2.2, hd: 2.2, yaw: 0 });
  },
});

D.world.frontier.parts = W.frontier.parts.length;
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify(moved));
fs.writeFileSync(WFILE, JSON.stringify(W));
fs.writeFileSync(DFILE, JSON.stringify(D));
