// Round 24 (owner, 2026-11-30: "make vilages a bit better, more detail"): every town and settled camp of the Frontier
// gets the small things of a lived-in place, in its own style, from the pieces the world already has:
//   - timber and stone towns: stepping-stone paths from each door to the square, flower beds by the doors, woodpiles,
//     barrels and crates, fenced vegetable plots behind some houses, washing lines, lantern posts and benches round the
//     well, a notice board, goods by the market stalls, a parked cart, banners where the road comes in;
//   - the reed towns (on stilts): net racks, fish barrels, lantern posts, reeds, crates on the walkways;
//   - the desert camps and towns: carpets, water drums, sacks and crates, coloured banners, lanterns, dry shrubs.
// Solid things get collision boxes (the parts' colliders). Nothing is put in a doorway, on a house or a stall.
// Run again at any time: it puts each town back as it was first (content/.orig/villages24.json), then adds again.
// Run: node tools/web_preview/content/villages24.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const WFILE = path.join(HERE, 'data/world.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(path.join(HERE, 'combat_data.json'), 'utf8'));
const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const ORIG = path.join(__dirname, '.orig', 'villages24.json');

const i16 = (b64) => { const u = Buffer.from(b64, 'base64'); return Array.from(new Int16Array(u.buffer, u.byteOffset, u.length >> 1)); };
const b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
const DEG = Math.PI / 180;

// ------------------------------------------------------------------ put the towns back as they were
const settled = D.world.places.filter((p) => p.settled);
let orig = fs.existsSync(ORIG) ? JSON.parse(fs.readFileSync(ORIG, 'utf8')) : {};
for (const pl of settled) {
  const P = W.frontier.parts.find((p) => p.id === pl.id);
  if (!P) continue;
  if (orig[pl.id]) { P.instances = JSON.parse(JSON.stringify(orig[pl.id].instances)); P.colliders = JSON.parse(JSON.stringify(orig[pl.id].colliders)); }
  else orig[pl.id] = { instances: JSON.parse(JSON.stringify(P.instances)), colliders: JSON.parse(JSON.stringify(P.colliders)) };
}
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify(orig));

// ------------------------------------------------------------------ helpers
let seed = 2424;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const jit = (c, amt = 14) => c.map((v) => Math.max(0, Math.min(255, Math.round(v + (rnd() - 0.5) * 2 * amt))));
const WOOD = [118, 84, 52], DARKWOOD = [78, 56, 36], ROPE = [190, 170, 130], PAPER = [226, 214, 182], IRON = [70, 72, 76];
const LINEN = [[226, 220, 202], [196, 92, 72], [92, 122, 168], [214, 188, 104], [120, 150, 102], [170, 120, 160]];
const BANNER = { dig_country: [164, 52, 40], reedmere: [58, 110, 104], greyspine: [92, 86, 140], drowned_coast: [46, 86, 136],
  sunken_sands: [196, 140, 52], the_greening: [70, 128, 70], ashen_marches: [128, 56, 48], ochre_wastes: [200, 110, 50] };

function readSet(P, id) {
  const s = P.instances[id];
  if (!s) return [];
  const st = s.k === 's' ? 5 : 12, d = i16(s.d), out = [];
  for (let i = 0; i < d.length; i += st) out.push(d.slice(i, i + st));
  return out;
}
function addTo(P, id, kind, row) {
  const s = P.instances[id] || (P.instances[id] = { k: kind, n: 0, d: '' });
  s._rows = s._rows || readSet(P, id);
  // a set is either plain copies (s: place, turn, size) or free ones (f: turned any way, sized per axis, tinted)
  const toF = (r) => [r[0], r[1], r[2], 0, r[3], 0, r[4] / 10, r[4] / 10, r[4] / 10, 255, 255, 255];
  if (s.k === 'f' && kind === 's') row = toF(row);
  else if (s.k === 's' && kind === 'f') { s._rows = s._rows.map(toF); s.k = 'f'; }
  s._rows.push(row);
}
function flush(P) {
  for (const s of Object.values(P.instances)) if (s._rows) { s.n = s._rows.length; s.d = b64(s._rows.flat()); delete s._rows; }
}

// one town at a time: its middle, what stands there, the places taken
function town(pl, P) {
  const [cx, cy, cz] = P.centre;
  const taken = [];                                          // [x, z, r] in the town's own frame
  const houses = [], stalls = [];
  const rects = [];                                          // houses: [x, z, yaw, half width, half depth] (door at +z)
  const HOUSE = { house_timber: [2.95, 3.3], house_stone: [2.95, 3.3], hut_reed: [2.75, 2.8], tent: [1.25, 1.45] };
  for (const id of Object.keys(P.instances)) {
    for (const d of readSet(P, id)) {
      const x = d[0] / 100, z = d[2] / 100, yaw = (P.instances[id].k === 's' ? d[3] : d[4]) / 1000;
      if (HOUSE[id]) { const [hx, hz] = HOUSE[id]; houses.push({ id, x, z, yaw, hx, hz, r: hz }); rects.push([x, z, yaw, hx, hz]); }
      else if (id === 'stall') { stalls.push({ x, z, yaw }); taken.push([x, z, 1.9]); }
      else if (id === 'awning') taken.push([x, z, 2.0]);
      else if (id === 'well') taken.push([x, z, 1.8]);
      else if (id === 'campfire') taken.push([x, z, 1.4]);
      else if (id === 'tower_stone') taken.push([x, z, 3.0]);
      else if (id === 'wall_stone') taken.push([x, z, 2.2]);
      else if (id !== 'flame' && id !== 'cloth') taken.push([x, z, 0.8]);
    }
  }
  // the quest givers, traders and townsfolk stand here too
  for (const n of D.world.npcs) if (Math.hypot(n.pos[0] - cx, n.pos[2] - cz) < pl.r + 12) taken.push([n.pos[0] - cx, n.pos[2] - cz, 1.1]);
  const inRect = (x, z, r) => rects.some(([a, b, yaw, hx, hz]) => {
    const dx = x - a, dz = z - b, lz = dx * Math.sin(yaw) + dz * Math.cos(yaw), lx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    return Math.abs(lx) < hx + r && Math.abs(lz) < hz + r + (lz > 0 ? 0.6 : 0);      // (and a step clear before the door)
  });
  const free = (x, z, r) => !inRect(x, z, r) && taken.every(([a, b, rr]) => Math.hypot(a - x, b - z) > rr + r);
  const take = (x, z, r) => taken.push([x, z, r]);
  const gy = (x, z) => land.groundY(cx + x, cz + z) - cy;
  const flat = (x, z, r) => { const y = gy(x, z); return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => Math.abs(gy(x + a, z + b) - y) < 0.35); };
  const cols = [];
  const box = (x, y, z, sx, sy, sz, yawDeg, cam = true) => cols.push([x * 100, y * 100, z * 100, sx * 100, sy * 100, sz * 100, yawDeg * 100, cam ? 1 : 0]);
  const S = (id, x, z, yaw, scale = 1, lift = 0) => addTo(P, id, 's', [x * 100, (gy(x, z) + lift) * 100, z * 100, yaw * 1000, scale * 1000]);
  const F = (id, x, z, y, ax, ay, az, sx, sy, sz, col) => addTo(P, id, 'f', [x * 100, (gy(x, z) + y) * 100, z * 100, ax * 1000, ay * 1000, az * 1000, sx * 100, sy * 100, sz * 100, ...col]);
  // a point `fwd` m in front of a thing at (x, z) facing yaw, `side` m to its right
  const off = (o, fwd, side) => [o.x + Math.sin(o.yaw) * fwd + Math.cos(o.yaw) * side, o.z + Math.cos(o.yaw) * fwd - Math.sin(o.yaw) * side];
  return { pl, P, cx, cy, cz, houses, stalls, taken, free, take, gy, flat, box, S, F, off, cols, R: pl.r, inRect };
}

// ------------------------------------------------------------------ the pieces of a lived-in place
// a plank thing: a box of wood (plank is a unit box), centre at height y
const plank = (T, x, z, y, sx, sy, sz, yaw, col = WOOD, pitch = 0) => T.F('plank', x, z, y, pitch, yaw, 0, sx, sy, sz, jit(col, 10));

function walkway(T, h, stone = true) {
  // from the door out to the square (stops short of the well and of anything in the way); on stilts, a boardwalk
  const [dx, dz] = T.off(h, h.hz + 0.45, 0);
  const len = Math.hypot(dx, dz), ux = -dx / len, uz = -dz / len, across = Math.atan2(ux, uz) + Math.PI / 2;
  const step = stone ? 0.95 : 0.4;
  for (let t = 0; t < len - 4.2; t += stone ? step + rnd() * 0.2 : step) {
    const x = dx + ux * t + (stone ? (rnd() - 0.5) * 0.25 : 0), z = dz + uz * t + (stone ? (rnd() - 0.5) * 0.25 : 0);
    if (t > 0.5 && !T.free(x, z, 0.1)) break;
    if (stone) T.S(rnd() < 0.5 ? 'flagstone_a' : 'flagstone_b', x, z, rnd() * 6.28, 0.95 + rnd() * 0.3, 0.025);
    else plank(T, x, z, 0.06, 1.1, 0.07, 0.36, across + (rnd() - 0.5) * 0.06, jit(WOOD, 18));
  }
}
function flowers(T, h) {
  // a bed along the front wall each side of the door, a bush at a back corner, grass at the sides
  const span = h.hx - 0.3;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const [x, z] = T.off(h, h.hz + 0.25 + rnd() * 0.25, s * (1.0 + rnd() * (span - 1.0)));
      T.S(pick(['flowers_p', 'flowers_y', 'flowers_w', 'lavender', 'flowers_p']), x, z, rnd() * 6.28, 1.0 + rnd() * 0.6);
    }
  }
  for (const s of [-1, 1]) {
    if (rnd() < 0.55) { const [x, z] = T.off(h, -(h.hz + 0.55), s * (h.hx - 0.4)); if (T.free(x, z, 0.4)) { T.S(rnd() < 0.5 ? 'bush_a' : 'bush_flower', x, z, rnd() * 6.28, 0.5 + rnd() * 0.2); T.take(x, z, 0.6); } }
    for (let k = 0; k < 3; k++) { const [x, z] = T.off(h, (rnd() - 0.5) * 2 * h.hz, s * (h.hx + 0.3 + rnd() * 0.3)); T.S(rnd() < 0.6 ? 'grass_clump' : 'tall_grass', x, z, rnd() * 6.28, 0.9 + rnd() * 0.5); }
  }
}
function woodpile(T, h) {
  const side = rnd() < 0.5 ? -1 : 1;
  const [x, z] = T.off(h, (rnd() - 0.5) * 1.4, side * (h.hx + 0.6));
  if (!T.free(x, z, 0.45)) return;
  const yaw = h.yaw;                                          // logs along the wall
  for (const [f, y] of [[-0.24, 0], [0.24, 0], [0, 0.36], [-0.24, 0.0]]) { const [lx, lz] = T.off({ x, z, yaw }, f, 0); T.S('log', lx, lz, yaw, 0.6, y); }
  T.box(x, 0.4, z, 0.8, 0.8, 1.4, yaw / DEG);
  T.take(x, z, 0.9);
  const [sx, sz] = T.off(h, h.hz - 0.2 + 1.2, side * (h.hx + 1.1));
  if (T.free(sx, sz, 0.4)) { T.S('stump', sx, sz, rnd() * 6.28, 1.0); T.take(sx, sz, 0.5); }
}
function clutter(T, x, z, n = 2) {
  for (let k = 0; k < n; k++) {
    const a = rnd() * 6.28, px = x + Math.cos(a) * (0.2 + k * 0.55), pz = z + Math.sin(a) * (0.2 + k * 0.55);
    if (!T.free(px, pz, 0.3)) continue;
    const kind = pick(['barrel', 'barrel', 'crate', 'sack', 'sack']);
    if (kind === 'crate') { const s = 0.55 + rnd() * 0.2; T.S('crate', px, pz, rnd() * 6.28, s, s / 2); T.box(px, s / 2, pz, s, s, s, 0, true); }
    else if (kind === 'barrel') { T.S('barrel', px, pz, rnd() * 6.28, 0.95); T.box(px, 0.45, pz, 0.62, 0.9, 0.62, 0); }
    else T.S('sack', px, pz, rnd() * 6.28, 0.9 + rnd() * 0.25);
    T.take(px, pz, 0.45);
  }
}
function doorstep(T, h) {
  const side = rnd() < 0.5 ? -1 : 1;
  const [x, z] = T.off(h, h.hz + 0.45, side * Math.min(1.9, h.hx - 0.4));
  clutter(T, x, z, 1 + Math.floor(rnd() * 2));
}
function garden(T, h) {
  // a fenced plot behind the house, rows of greens inside
  const o = { x: h.x, z: h.z, yaw: h.yaw };
  const [gx, gz] = T.off(o, -(h.hz + 2.4), (rnd() - 0.5) * 1.2);
  if (!T.free(gx, gz, 2.6) || !T.flat(gx, gz, 2.4) || Math.hypot(gx, gz) > T.R + 6) return;
  const g = { x: gx, z: gz, yaw: h.yaw };
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) { const [fx, fz] = T.off(g, s * 1.5, f * 1.02); T.S('fence', fx, fz, h.yaw, 1); }          // long sides (4 m)
    const [ex, ez] = T.off(g, 0, s * 2.04); T.S('fence', ex, ez, h.yaw + Math.PI / 2, 1.47);                             // short sides (3 m)
  }
  for (const s of [-1, 1]) {
    const [bx, bz] = T.off(g, s * 1.5, 0); T.box(bx, 0.55, bz, 4.1, 1.1, 0.14, h.yaw / DEG + 90, false);
    const [ex, ez] = T.off(g, 0, s * 2.04); T.box(ex, 0.55, ez, 3.0, 1.1, 0.14, h.yaw / DEG, false);
  }
  const crop = pick(['bush_berry', 'lavender', 'bush_berry']);
  for (const row of [-0.7, 0, 0.7]) for (const c of [-1.3, -0.45, 0.45, 1.3]) {
    const [px, pz] = T.off(g, row, c);
    if (crop === 'lavender') T.S('lavender', px, pz, rnd() * 6.28, 1.6 + rnd() * 0.4); else T.S('bush_berry', px, pz, rnd() * 6.28, 0.36 + rnd() * 0.08);
  }
  T.take(gx, gz, 2.6);
}
function washing(T, h) {
  const side = rnd() < 0.5 ? -1 : 1;
  const o = { x: h.x, z: h.z, yaw: h.yaw };
  const [wx, wz] = T.off(o, -1.0, side * (h.hx + 1.6));
  if (!T.free(wx, wz, 1.6)) return;
  const along = h.yaw;                                       // the line runs front to back beside the house
  for (const e of [-1.3, 1.3]) {
    const [px, pz] = T.off({ x: wx, z: wz, yaw: along }, e, 0);
    plank(T, px, pz, 1.05, 0.08, 2.1, 0.08, along, DARKWOOD);
    T.box(px, 1.05, pz, 0.15, 2.1, 0.15, 0, false);
  }
  plank(T, wx, wz, 2.02, 0.025, 0.025, 2.7, along, ROPE);
  for (const e of [-0.8, 0, 0.8]) {
    if (rnd() < 0.2) continue;
    const [px, pz] = T.off({ x: wx, z: wz, yaw: along }, e + (rnd() - 0.5) * 0.2, 0);
    T.F('cloth', px, pz, 2.02, 0, along + Math.PI / 2, 0, 0.45 + rnd() * 0.25, 0.32 + rnd() * 0.2, 1, jit(pick(LINEN), 12));
  }
  T.take(wx, wz, 1.6);
}
function lantern(T, x, z, yaw = rnd() * 6.28) {
  // a post with an arm, an iron lantern hung from it, a little fire inside
  plank(T, x, z, 1.5, 0.14, 3.0, 0.14, yaw, DARKWOOD);
  const [ax, az] = T.off({ x, z, yaw }, 0.32, 0);
  plank(T, ax, az, 2.86, 0.08, 0.08, 0.7, yaw, DARKWOOD);
  const [lx, lz] = T.off({ x, z, yaw }, 0.6, 0);
  plank(T, lx, lz, 2.7, 0.02, 0.3, 0.02, yaw, IRON);
  T.S('brazier', lx, lz, yaw, 0.36, 2.15);
  T.S('flame', lx, lz, 0, 0.3, 2.15 + 0.36);
  T.box(x, 1.5, z, 0.26, 3.0, 0.26, 0, false);
  T.take(x, z, 0.6);
}
function plaza(T, r1) {
  // the square round the well, paved
  for (let r = 2.1; r < r1; r += 0.85) {
    const n = Math.floor((2 * Math.PI * r) / 0.88), a0 = rnd() * 6.28;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * 6.28 + (rnd() - 0.5) * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (T.inRect(x, z, 0.1) || rnd() < 0.08) continue;
      T.S(rnd() < 0.5 ? 'flagstone_a' : 'flagstone_b', x, z, a + (rnd() - 0.5) * 0.4, 1.0 + rnd() * 0.18, 0.02);
    }
  }
}
function trees(T, n, kinds, s0, s1) {
  // a few trees in the yards and round the edge, never by a door or on a path
  let made = 0;
  for (let k = 0; k < 400 && made < n; k++) {
    const a = rnd() * 6.28, r = 9 + rnd() * (T.R - 3), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!T.free(x, z, 2.2) || !T.flat(x, z, 1)) continue;
    const s = s0 + rnd() * (s1 - s0);
    T.S(pick(kinds), x, z, rnd() * 6.28, s);
    T.box(x, 1.5, z, 0.5 * s + 0.2, 3, 0.5 * s + 0.2, 0);
    T.take(x, z, 2.4);
    made++;
  }
}
function pasture(T, col) {
  // a fenced paddock just outside the houses, with hay and a trough
  for (let k = 0; k < 60; k++) {
    const a = rnd() * 6.28, r = T.R + 4.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!T.free(x, z, 4.6) || !T.flat(x, z, 4)) continue;
    const yaw = a, o = { x, z, yaw };
    // a 8 x 6 m paddock, a gap on the side toward the town
    for (const [f, s, turn] of [[3, -3, 0], [3, -1, 0], [3, 1, 0], [3, 3, 0], [-3, -3, 0], [-3, 3, 0], [-2, -4, 1], [0, -4, 1], [2, -4, 1], [-2, 4, 1], [0, 4, 1], [2, 4, 1]]) {
      const [fx, fz] = T.off(o, f, s);
      T.S('fence', fx, fz, yaw + (turn ? 0 : Math.PI / 2), 1);
    }
    for (const [f, s, len, turn] of [[3, 0, 8.1, 0], [-3, -2, 4, 0], [-3, 2, 4, 0], [0, -4, 6.1, 1], [0, 4, 6.1, 1]]) {
      const [bx, bz] = T.off(o, f, s); T.box(bx, 0.55, bz, len, 1.1, 0.14, (yaw + (turn ? Math.PI / 2 : 0)) / DEG + 90, false);
    }
    for (let h = 0; h < 3; h++) { const [hx, hz] = T.off(o, (rnd() - 0.5) * 3.5, (rnd() - 0.5) * 5); T.S('hay', hx, hz, rnd() * 6.28, 1.0 + rnd() * 0.2); }
    const [tx, tz] = T.off(o, 1.8, 2.2); plank(T, tx, tz, 0.3, 1.6, 0.45, 0.5, yaw, WOOD);
    for (let g = 0; g < 10; g++) { const [gx, gz] = T.off(o, (rnd() - 0.5) * 5.5, (rnd() - 0.5) * 7.5); T.S(rnd() < 0.5 ? 'grass_clump' : 'tall_grass', gx, gz, rnd() * 6.28, 1 + rnd() * 0.6); }
    T.take(x, z, 5);
    return true;
  }
  return false;
}
function bench(T, x, z, yaw) {
  plank(T, x, z, 0.45, 1.6, 0.08, 0.42, yaw);
  for (const s of [-0.62, 0.62]) { const [lx, lz] = T.off({ x, z, yaw: yaw + Math.PI / 2 }, s, 0); plank(T, lx, lz, 0.22, 0.08, 0.44, 0.38, yaw, DARKWOOD); }
  T.box(x, 0.25, z, 1.6, 0.5, 0.45, yaw / DEG + 90, false);
  T.take(x, z, 0.95);
}
function noticeBoard(T, x, z, yaw) {
  const o = { x, z, yaw };
  for (const s of [-0.7, 0.7]) { const [px, pz] = T.off(o, 0, s); plank(T, px, pz, 1.0, 0.1, 2.0, 0.1, yaw, DARKWOOD); }
  const [bx, bz] = T.off(o, 0.04, 0);
  plank(T, bx, bz, 1.45, 1.55, 0.95, 0.06, yaw, WOOD);
  for (let k = 0; k < 4; k++) {
    const [nx, nz] = T.off(o, 0.08, (rnd() - 0.5) * 1.1);
    plank(T, nx, nz, 1.25 + (rnd() - 0.5) * 0.5, 0.26, 0.32, 0.012, yaw + (rnd() - 0.5) * 0.15, jit(PAPER, 12));
  }
  T.box(x, 1.0, z, 1.7, 2.0, 0.25, yaw / DEG + 90);
  T.take(x, z, 1.0);
}
function cart(T, x, z, yaw, wagon = false) {
  T.S(wagon ? 'wagon' : 'cart', x, z, yaw, 1);
  const [mx, mz] = T.off({ x, z, yaw }, 0.75, 0);
  T.box(mx, 0.8, mz, 1.8, 1.6, 3.9, yaw / DEG);
  T.take(mx, mz, 2.3);
}
function banners(T, col) {
  // two pairs where the town ends, facing in
  for (const a0 of [rnd() * 6.28]) for (const a of [a0, a0 + Math.PI]) {
    const r = T.R + 2.5, x = Math.cos(a) * r, z = Math.sin(a) * r, yaw = Math.atan2(-x, -z);
    if (!T.free(x, z, 0.8) || !T.flat(x, z, 0.6)) continue;
    T.S('banner_pole', x, z, yaw + Math.PI / 2, 0.85);
    T.F('cloth', x, z, 3.2, 0, yaw + Math.PI / 2, 0, 1.05, 1.0, 1, jit(col, 8));
    T.box(x, 1.6, z, 0.25, 3.2, 0.25, 0, false);
    T.take(x, z, 0.8);
  }
}
function carpet(T, x, z, yaw) {
  // a cloth laid flat on the sand
  T.F('cloth', x, z, 0.03, Math.PI / 2, yaw, 0, 1.6, 1.15, 1, jit(pick([[168, 52, 44], [196, 138, 60], [70, 92, 140], [128, 70, 110]]), 10));
}
function squareRing(T, n, r0, r1, fn) {
  // n spots on a ring round the middle, free of everything
  const a0 = rnd() * 6.28;
  let made = 0;
  for (let k = 0; k < n * 6 && made < n; k++) {
    const a = a0 + (made / n) * 6.28 + (k % 6) * 0.17, r = r0 + rnd() * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!T.free(x, z, 1.0)) continue;
    fn(x, z, a);
    made++;
  }
  return made;
}

// ------------------------------------------------------------------ dress each town
const counts = {};
for (const pl of settled) {
  const P = W.frontier.parts.find((p) => p.id === pl.id);
  if (!P) continue;
  const T = town(pl, P);
  const style = P.instances.hut_reed ? 'reed' : P.instances.tent ? 'desert' : 'town';
  const col = BANNER[pl.area] || [150, 60, 50];
  const before = Object.values(P.instances).reduce((n, s) => n + s.n, 0);
  if (style === 'town') {
    plaza(T, 5.6);
    for (const h of T.houses) { walkway(T, h); flowers(T, h); }
    for (const h of T.houses) { if (rnd() < 0.85) woodpile(T, h); if (rnd() < 0.9) doorstep(T, h); }
    for (const h of T.houses) { if (rnd() < 0.7) garden(T, h); if (rnd() < 0.5) washing(T, h); }
    for (const s of T.stalls) for (const side of [-1, 1]) { const [x, z] = T.off(s, -0.2, side * 2.1); clutter(T, x, z, 2); }
    squareRing(T, 4, 6.0, 8.5, (x, z) => lantern(T, x, z));
    squareRing(T, 2, 3.0, 4.2, (x, z, a) => bench(T, x, z, a + Math.PI / 2));
    squareRing(T, 1, 5.0, 9.0, (x, z, a) => noticeBoard(T, x, z, a + Math.PI));
    squareRing(T, 1, T.R - 4, T.R - 1, (x, z, a) => { cart(T, x, z, a + Math.PI / 2, T.R > 20); const [hx, hz] = [x * 0.9 + Math.cos(a + 1.2) * 1.8, z * 0.9 + Math.sin(a + 1.2) * 1.8]; if (T.free(hx, hz, 0.6)) { T.S('hay', hx, hz, rnd() * 6.28, 1.1); T.box(hx, 0.25, hz, 1.1, 0.5, 0.65, 0); T.take(hx, hz, 0.6); } });
    squareRing(T, 3, T.R - 2, T.R + 3, (x, z) => { T.S('hay', x, z, rnd() * 6.28, 1.0); T.box(x, 0.25, z, 1.1, 0.5, 0.62, 0); T.take(x, z, 0.6); });
    const ash = pl.area === 'ashen_marches', stony = pl.area === 'greyspine';
    trees(T, T.R > 20 ? 6 : 4, ash ? ['dead_tree', 'birch_a'] : stony ? ['pine_a', 'birch_a'] : ['oak_a', 'oak_b', 'birch_a'], 0.55, 0.8);
    pasture(T, col);
    banners(T, col);
  } else if (style === 'reed') {
    // a plank deck round the fire in the middle
    const yaw0 = rnd() * 6.28;
    for (let u = -4.3; u <= 4.3; u += 0.4) {
      const half = Math.sqrt(Math.max(0, 4.5 * 4.5 - u * u));
      for (let v = -half + 0.6; v < half - 0.6; v += 1.2) {
        const x = Math.cos(yaw0) * u + Math.sin(yaw0) * v, z = -Math.sin(yaw0) * u + Math.cos(yaw0) * v;
        if (Math.hypot(x, z) < 1.5 || T.inRect(x, z, 0)) continue;
        plank(T, x, z, 0.05, 0.38, 0.07, 1.22, yaw0, jit(WOOD, 18));
      }
    }
    for (const h of T.houses) { walkway(T, h, false); if (rnd() < 0.7) doorstep(T, h); }
    squareRing(T, 3, 6, T.R - 1, (x, z, a) => { T.S('rack', x, z, a + Math.PI / 2, 1); T.box(x, 1.0, z, 2.0, 2.0, 0.6, a / DEG + 90, false); T.take(x, z, 1.3); });
    // net racks: two posts, a pole, nets hung to dry
    squareRing(T, 3, 7, T.R - 2, (x, z, a) => {
      const yaw = a + Math.PI / 2, o = { x, z, yaw };
      for (const s of [-1.2, 1.2]) { const [px, pz] = T.off(o, 0, s); plank(T, px, pz, 0.95, 0.09, 1.9, 0.09, yaw, DARKWOOD); T.box(px, 0.95, pz, 0.15, 1.9, 0.15, 0, false); }
      plank(T, x, z, 1.85, 2.6, 0.06, 0.06, yaw, DARKWOOD);
      for (const s of [-0.65, 0.05, 0.75]) { const [nx, nz] = T.off(o, 0, s); T.F('cloth', nx, nz, 1.85, 0, yaw, 0, 0.75, 0.75, 1, jit([96, 110, 88], 12)); }
      T.take(x, z, 1.5);
    });
    squareRing(T, 4, 5.5, 8.5, (x, z) => lantern(T, x, z));
    squareRing(T, 2, 2.6, 3.6, (x, z, a) => bench(T, x, z, a + Math.PI / 2));
    for (const s of T.stalls) for (const side of [-1, 1]) { const [x, z] = T.off(s, -0.2, side * 2.1); clutter(T, x, z, 2); }
    squareRing(T, 8, T.R - 1, T.R + 4, (x, z) => T.S('reeds', x, z, rnd() * 6.28, 0.9 + rnd() * 0.4));
    squareRing(T, 1, 5.0, 9.0, (x, z, a) => noticeBoard(T, x, z, a + Math.PI));
    for (const h of T.houses) flowers(T, h);
    trees(T, 3, ['birch_a', 'birch_b'], 0.5, 0.7);
    banners(T, col);
  } else {
    for (const h of T.houses) { const [x, z] = T.off(h, h.r + 0.9, 0); if (T.free(x, z, 0.3)) carpet(T, x, z, h.yaw); if (rnd() < 0.85) doorstep(T, h); }
    for (const s of T.stalls) for (const side of [-1, 1]) { const [x, z] = T.off(s, -0.2, side * 2.1); clutter(T, x, z, 2); }
    squareRing(T, 3, 3.0, 6.0, (x, z, a) => { carpet(T, x, z, a); T.take(x, z, 1.0); });
    squareRing(T, 3, 5.0, 8.5, (x, z) => { T.S('drum', x, z, rnd() * 6.28, 0.9, 0.37); T.box(x, 0.37, z, 1.0, 0.74, 0.74, 0); T.take(x, z, 0.7); });
    squareRing(T, 4, 6.5, 9.5, (x, z) => lantern(T, x, z));
    squareRing(T, 1, T.R - 4, T.R - 1, (x, z, a) => cart(T, x, z, a + Math.PI / 2, true));
    squareRing(T, 8, T.R - 1, T.R + 4, (x, z) => T.S('desert_shrub', x, z, rnd() * 6.28, 0.8 + rnd() * 0.4));
    // a shade awning over a carpet where traders sit
    squareRing(T, 1, 7, T.R - 2, (x, z, a) => { T.S('awning', x, z, a, 0.9); carpet(T, x, z, a); T.box(x, 1.2, z, 0.3, 2.4, 0.3, 0, false); T.take(x, z, 2.2); });
    banners(T, col);
  }
  flush(P);
  // the new collision boxes go after the town's own
  const c = P.colliders, d = i16(c.d);
  c.d = b64(d.concat(T.cols.flat()));
  const after = Object.values(P.instances).reduce((n, s) => n + s.n, 0);
  counts[pl.id] = [after - before, T.cols.length];
}
fs.writeFileSync(WFILE, JSON.stringify(W));
const tot = Object.values(counts).reduce((a, [n, c]) => [a[0] + n, a[1] + c], [0, 0]);
console.log(`villages: ${Object.keys(counts).length} towns, ${tot[0]} things added, ${tot[1]} collision boxes`);
for (const [id, [n, c]] of Object.entries(counts)) console.log(`  ${id}: +${n} things, +${c} boxes`);
