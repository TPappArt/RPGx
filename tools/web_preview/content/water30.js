// Round 30 (owner, 2026-12-01: "water bodies have a shore deep whater inaccessible. Add ruins poking out here and there
// in the water bodies"): every lake and the sea gets a depth at each corner of the land's 8.84 m grid
// (WORLD.frontier.terrain.depth, decimetres, 0 on dry land), and broken ruins stand out of the water here and there.
//
//   - The shore: the first ~16 m out from dry land is shallow (0.3 m at the edge, about 1.1 m at its far side): you wade.
//   - Past it the bottom drops to about 3.8 m: deep water, drawn darker; you can't go in (frontier.js deepAt, app.js).
//   - Never deep near anything you need to reach: a town's or camp's ground (its pad), a camp, a creature pocket, a
//     person, a waystone, a chest, a tree or vein to gather, a quest spot, a lair, a dungeon's mouth, or a road. Those
//     count as shore, so the water deepens only away from them.
//   - Nothing is cut off: every one of those can still be walked to from the dig camp; where deep water would cut one
//     off, a shallow ford is left across it (the shortest way).
//   - Ruins: groups of old stonework (columns, a sunken arch, a tower's top, a wall) stand out of the deeper water, as
//     ready-built parts (`ruin30_*` in WORLD.frontier.parts). The few in wading water are solid.
// Safe to run again (it starts from the lakes and the sea each time and replaces its own ruins).
//   node tools/web_preview/content/water30.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const WORLD = path.join(HERE, 'data/world.json');
const W = JSON.parse(fs.readFileSync(WORLD, 'utf8'));
const CD = JSON.parse(fs.readFileSync(path.join(HERE, 'combat_data.json'), 'utf8'));

const SHORE = 16;            // metres of wading water out from the shore
const DEEP = 3.8;            // the deep bottom, metres under the water
const DROP = 14;             // metres over which the bottom falls from the shore's edge to the deep bottom
const WADE_AT = 1.25;        // deeper than this you can't go (frontier.js DEEP_AT)
const SHALLOW_MAX = 1.1;

const T = W.frontier.terrain, ox = W.frontier.offset[0], oz = W.frontier.offset[1];
const nx = T.nx, nz = T.nz, cell = T.cell, X0 = T.x0 + ox, Z0 = T.z0 + oz, NX = nx + 1, N = NX * (nz + 1);
const lake = Buffer.from(T.lake, 'base64');
const level = (k) => (lake[k] === 255 ? T.sea : lake[k] > 0 ? T.lakes[lake[k] - 1] : null);
const hub = W.frontier.hub;
const water = new Uint8Array(N);
for (let k = 0; k < N; k++) {
  if (!lake[k]) continue;
  const x = X0 + (k % NX) * cell, z = Z0 + Math.floor(k / NX) * cell;
  if (hub && Math.hypot(x - hub[0], z - hub[1]) < hub[2] + cell) continue;       // (dry in the land's rules too)
  water[k] = 1;
}
const posOf = (k) => [X0 + (k % NX) * cell, Z0 + Math.floor(k / NX) * cell];
const cornerOf = (x, z) => {
  const i = Math.round((x - X0) / cell), j = Math.round((z - Z0) / cell);
  return i < 0 || j < 0 || i > nx || j > nz ? -1 : j * NX + i;
};

// ---- what must stay in reach: circles [x, z, r]
const keep = [];
const W2 = CD.world, F = W2.frontier;
for (const p of F.pads || []) keep.push([p[0], p[1], p[2] + (p[4] || 12)]);
for (const p of W2.places) if (p.kind !== 'territory') keep.push([p.pos[0], p.pos[1], Math.min(60, p.r || 10) + 8]);
for (const p of W2.places) if (p.mouth) keep.push([p.mouth.enter[0], p.mouth.enter[2], 10]);
for (const c of W2.camps) keep.push([c.pos[0], c.pos[2], (c.r || 10) + 6]);
for (const p of W2.pockets) keep.push([p.pos[0], p.pos[2], (p.r || 8) + 4]);
for (const n of W2.npcs) keep.push([n.pos[0], n.pos[2], 6]);
for (const s of W2.waystones) keep.push([s.pos[0], s.pos[1], 10]);
for (const c of W2.chests) keep.push([c.pos[0], c.pos[2], 5]);
for (const n of W2.nodes) keep.push([n.pos[0], n.pos[1], 4]);
for (const b of W2.world_bosses) keep.push([b.pos[0], b.pos[2], (b.r || 12) + 8]);
for (const s of Object.values(W2.quest_spots)) keep.push([s.pos[0], s.pos[2], 8]);
for (const v of F.vignettes || []) keep.push([v.pos[0], v.pos[1], 12]);
const keepPoints = keep.length;                // (the roads below are corridors, not places to reach)
const roads = [];
for (const r of F.roads || []) {
  const pts = r.points || r, w = r.kind === 'trail' ? 2.4 : 4.2;
  for (let i = 0; i + 1 < pts.length; i++) roads.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w / 2 + 7]);
}
// corners inside any of them count as shore
const guard = new Uint8Array(N);
const mark = (x, z, r) => {
  const i0 = Math.max(0, Math.floor((x - r - X0) / cell)), i1 = Math.min(nx, Math.ceil((x + r - X0) / cell));
  const j0 = Math.max(0, Math.floor((z - r - Z0) / cell)), j1 = Math.min(nz, Math.ceil((z + r - Z0) / cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(X0 + i * cell - x, Z0 + j * cell - z) <= r) guard[j * NX + i] = 1;
};
for (const [x, z, r] of keep) mark(x, z, r);
for (const [ax, az, bx, bz, r] of roads) {
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / (cell / 2)));
  for (let s = 0; s <= n; s++) mark(ax + (bx - ax) * s / n, az + (bz - az) * s / n, r);
}

// ---- distance from the shore (or a guarded spot): vector propagation, two passes
function distanceFrom(isSource) {
  const vx = new Float32Array(N), vz = new Float32Array(N), d = new Float32Array(N);
  const BIG = 1e6;
  for (let k = 0; k < N; k++) { if (isSource(k)) { vx[k] = vz[k] = 0; d[k] = 0; } else { vx[k] = vz[k] = BIG; d[k] = Infinity; } }
  const tryFrom = (k, kk, ddi, ddj) => {
    if (d[kk] === Infinity) return;
    const ax = vx[kk] + ddi, az = vz[kk] + ddj, dd = Math.hypot(ax, az);
    if (dd < d[k]) { d[k] = dd; vx[k] = ax; vz[k] = az; }
  };
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const k = j * NX + i;
      if (i > 0) tryFrom(k, k - 1, 1, 0);
      if (j > 0) { tryFrom(k, k - NX, 0, 1); if (i > 0) tryFrom(k, k - NX - 1, 1, 1); if (i < nx) tryFrom(k, k - NX + 1, -1, 1); }
    }
    for (let i = nx - 1; i >= 0; i--) tryFrom(j * NX + i, j * NX + i + 1, -1, 0);
  }
  for (let j = nz; j >= 0; j--) {
    for (let i = nx; i >= 0; i--) {
      const k = j * NX + i;
      if (i < nx) tryFrom(k, k + 1, -1, 0);
      if (j < nz) { tryFrom(k, k + NX, 0, -1); if (i < nx) tryFrom(k, k + NX + 1, -1, -1); if (i > 0) tryFrom(k, k + NX - 1, 1, -1); }
    }
    for (let i = 1; i <= nx; i++) tryFrom(j * NX + i, j * NX + i - 1, 1, 0);
  }
  for (let k = 0; k < N; k++) d[k] *= cell;
  return d;
}
const shoreD = distanceFrom((k) => !water[k]);                       // from dry land only (where the ruins go)
const dist = distanceFrom((k) => !water[k] || guard[k]);              // from dry land or anything guarded
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const depthOf = (m) => (m <= SHORE ? 0.3 + (SHALLOW_MAX - 0.3) * smooth(m / SHORE) : SHALLOW_MAX + (DEEP - SHALLOW_MAX) * smooth((m - SHORE) / DROP));
const depth = new Float32Array(N);
for (let k = 0; k < N; k++) if (water[k]) depth[k] = depthOf(dist[k]);

// ---- nothing cut off: walk from the dig camp; a guarded spot you can't reach gets a ford, the shortest way
const walk = (k) => !water[k] || depth[k] <= WADE_AT - 0.05;
function reached() {
  const seen = new Uint8Array(N), q = [cornerOf(hub[0], hub[1])];
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % NX, j = Math.floor(k / NX);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a > nx || c > nz) continue;
      const kk = c * NX + a;
      if (!seen[kk] && walk(kk)) { seen[kk] = 1; q.push(kk); }
    }
  }
  return seen;
}
let fords = 0, fordCorners = 0;
for (let round = 0; round < 40; round++) {
  const seen = reached();
  const lost = [];
  for (let n = 0; n < keepPoints; n++) {
    const [x, z] = keep[n], k = cornerOf(x, z);
    if (k >= 0 && walk(k) && !seen[k]) lost.push(k);
  }
  if (!lost.length) break;
  // from one cut-off spot, the fewest deep corners to anywhere reached (0-1 search: shallow steps are free)
  const start = lost[0], cost = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), dq = [start];
  cost[start] = 0;
  let goal = -1;
  for (let h = 0; h < dq.length; h++) {
    const k = dq[h];
    if (seen[k]) { goal = k; break; }
    const i = k % NX, j = Math.floor(k / NX);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a > nx || c > nz) continue;
      const kk = c * NX + a, cc = cost[k] + (walk(kk) ? 0 : 1);
      if (cc < cost[kk]) { cost[kk] = cc; from[kk] = k; dq.push(kk); }
    }
    dq.sort((p, q2) => cost[p] - cost[q2]);                // (small: only the cut-off pocket and its edge)
    if (dq.length - h > 20000) break;
  }
  if (goal < 0) { console.log('water30: a spot could not be reached', posOf(start)); break; }
  fords++;
  for (let k = goal; k >= 0; k = from[k]) {
    const i = k % NX, j = Math.floor(k / NX);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a > nx || c > nz) continue;
      const kk = c * NX + a;
      if (water[kk] && depth[kk] > 0.95) { depth[kk] = 0.95; fordCorners++; }
    }
  }
}

// ---- ruins standing out of the water
let seed = 1234567;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const blend = (arr, x, z) => {
  const fx = Math.max(0, Math.min(nx - 1e-6, (x - X0) / cell)), fz = Math.max(0, Math.min(nz - 1e-6, (z - Z0) / cell));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j, k = j * NX + i;
  return (arr[k] * (1 - u) + arr[k + 1] * u) * (1 - w) + (arr[k + NX] * (1 - u) + arr[k + NX + 1] * u) * w;
};
const near = (x, z, list, r) => list.some(([a, b, rr]) => Math.hypot(a - x, b - z) < r + (rr || 0));
const SH = { column: 3.02, column_broken: 1.112, arch: 6.214, ruin_tower: 4.928, ruin_wall: 2.707, ashlar: 1.0 };
const TINTS = [[176, 178, 166], [158, 166, 150], [190, 184, 168], [150, 158, 152]];
const parts = [], chosen = [];
const keepNoBlocks = keep.slice(0, keepPoints);
// candidates: water corners 18-40 m from dry land, in deep water, away from anything guarded
const cands = [];
for (let k = 0; k < N; k++) {
  if (!water[k] || depth[k] < 1.6 || shoreD[k] < 17 || shoreD[k] > 42) continue;
  const [x, z] = posOf(k);
  if (near(x, z, keepNoBlocks, 30)) continue;
  cands.push(k);
}
// a fixed shuffle, then take them with room between (the sea: 300 m apart; a lake: 90 m)
for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
const perLake = {}, lakeSize = {};
for (let k = 0; k < N; k++) if (water[k] && lake[k] !== 255) lakeSize[lake[k]] = (lakeSize[lake[k]] || 0) + 1;
const lakeCap = (l) => (lakeSize[l] > 1000 ? 4 : lakeSize[l] > 350 ? 3 : 2);
for (const k of cands) {
  const [x, z] = posOf(k), sea = lake[k] === 255, gap = sea ? 300 : 90;
  if (chosen.some(([a, b, s]) => Math.hypot(a - x, b - z) < (s && sea ? gap : 90))) continue;
  if (!sea && (perLake[lake[k]] || 0) >= lakeCap(lake[k])) continue;
  chosen.push([x, z, sea]);
  perLake[lake[k]] = (perLake[lake[k]] || 0) + 1;
}

const i16b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
let pieces = 0, solid = 0;
chosen.forEach(([cx, cz, sea], n) => {
  const wl = level(cornerOf(cx, cz));
  const inst = {}, boxes = [];
  const tint = TINTS[n % TINTS.length];
  const put = (shape, x, z, yaw, sx, sy, sz, tilt = [0, 0], above = null) => {
    const dep = blend(depth, x, z), bottom = wl - Math.max(0.3, dep) - 0.35;
    const y = bottom;
    (inst[shape] = inst[shape] || []).push([(x - cx) * 100, (y - wl) * 100, (z - cz) * 100, tilt[0] * 1000, yaw * 1000, tilt[1] * 1000,
      sx * 100, sy * 100, sz * 100, tint[0] + Math.round(rnd() * 14 - 7), tint[1] + Math.round(rnd() * 14 - 7), tint[2] + Math.round(rnd() * 14 - 7)]);
    pieces++;
    if (dep <= WADE_AT + 0.3) {             // within wading reach: solid (a box round its trunk)
      const h = SH[shape] * sy, wx = shape === 'column' || shape === 'column_broken' ? 1.0 * sx : 1.2 * sx;
      const yd = (((yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      boxes.push([(x - cx) * 100, (y + h / 2 - wl) * 100, (z - cz) * 100, wx * 100, h * 100, wx * 100, yd * 180 / Math.PI * 100, 1]);
      solid++;
    }
    return above;
  };
  const heightFor = (shape, x, z, out) => (Math.max(0.3, blend(depth, x, z)) + 0.35 + out) / SH[shape];
  const yaw0 = rnd() * Math.PI * 2, dx = Math.cos(yaw0), dz = Math.sin(yaw0);
  const kind = ['colonnade', 'colonnade', 'arch', 'tower', 'wall'][Math.floor(rnd() * 5)];
  if (kind === 'colonnade') {
    const count = 3 + Math.floor(rnd() * 3);
    for (let c = 0; c < count; c++) {
      const x = cx + dx * (c - (count - 1) / 2) * 3.4, z = cz + dz * (c - (count - 1) / 2) * 3.4, roll = rnd();
      if (roll < 0.28) put('column_broken', x, z, rnd() * 6.28, 1.1, heightFor('column_broken', x, z, 0.3 + rnd() * 0.6), 1.1);
      else if (roll < 0.4) continue;                                    // (a gap where one fell)
      else put('column', x, z, rnd() * 6.28, 1.05, heightFor('column', x, z, 1.4 + rnd() * 2.2), 1.05, roll > 0.85 ? [0.16, -0.1] : [0, 0]);
    }
  } else if (kind === 'arch') {
    const out = 2.2 + rnd() * 1.4, s = Math.max(0.7, Math.min(1.5, (Math.max(0.3, blend(depth, cx, cz)) + 0.35 + out) / SH.arch));
    put('arch', cx, cz, yaw0, s, s, s);
    put('column_broken', cx + dz * 4.5, cz - dx * 4.5, rnd() * 6.28, 1.1, heightFor('column_broken', cx + dz * 4.5, cz - dx * 4.5, 0.5), 1.1);
  } else if (kind === 'tower') {
    const out = 1.6 + rnd() * 1.6, s = Math.max(0.6, Math.min(1.6, (Math.max(0.3, blend(depth, cx, cz)) + 0.35 + out) / SH.ruin_tower));
    put('ruin_tower', cx, cz, yaw0, s, s, s, [0.05, 0.04]);
    put('column', cx + dx * 6, cz + dz * 6, rnd() * 6.28, 1, heightFor('column', cx + dx * 6, cz + dz * 6, 0.9 + rnd()), 1, [0.2, 0]);
  } else {
    const out = 1.0 + rnd() * 1.2;
    for (let c = 0; c < 2; c++) {
      const x = cx + dx * (c - 0.5) * 4.6, z = cz + dz * (c - 0.5) * 4.6;
      put('ruin_wall', x, z, yaw0 + (c ? 0.18 : 0), 1, heightFor('ruin_wall', x, z, out + (c ? -0.5 : 0)), 1);
    }
    put('column', cx - dz * 4, cz + dx * 4, 0, 1.05, heightFor('column', cx - dz * 4, cz + dx * 4, 2.2 + rnd()), 1.05);
  }
  const instances = {};
  for (const [shape, list] of Object.entries(inst)) instances[shape] = { k: 'f', n: list.length, d: i16b64([].concat(...list)) };
  parts.push({ id: `ruin30_${n + 1}`, centre: [+cx.toFixed(2), wl, +cz.toFixed(2)], instances,
    colliders: { o: [+cx.toFixed(2), wl, +cz.toFixed(2)], n: boxes.length, d: i16b64([].concat(...boxes)) }, fires: [], water: kind });
});

// ---- write
const dm = new Uint8Array(N);
for (let k = 0; k < N; k++) dm[k] = water[k] ? Math.max(1, Math.min(255, Math.round(depth[k] * 10))) : 0;
T.depth = Buffer.from(dm).toString('base64');
W.frontier.parts = W.frontier.parts.filter((P) => !P.id.startsWith('ruin30_')).concat(parts);
if (Array.isArray(W.frontier.used)) W.frontier.used = [...new Set(W.frontier.used.concat(...parts.map((P) => Object.keys(P.instances))))].sort();
fs.writeFileSync(WORLD, JSON.stringify(W));
let deepN = 0, shallowN = 0;
for (let k = 0; k < N; k++) if (water[k]) { if (depth[k] > WADE_AT) deepN++; else shallowN++; }
console.log(`water30: ${shallowN} shallow and ${deepN} deep water corners; ${fords} ford(s) (${fordCorners} corners); ` +
  `${parts.length} ruins (${pieces} pieces, ${solid} solid), ${parts.filter((P) => P.centre && lake[cornerOf(P.centre[0], P.centre[2])] === 255).length} in the sea`);
