// Round 24 (owner, 2026-11-30: "revamp the way dungeons look and feel. too monotonous"). Every dungeon had the look of
// its kind (four kinds: cave, grotto, mine, vault) and the same bandit camp in every chamber. Now each of the thirteen
// is a place of its own:
//   - its own colours: the rock (the walls' tints), the floor, the fog and the light (the air, your torch, the fires);
//   - its own feature in each chamber, from its own set: glowing crystals, a fungus grove, a still pool with reeds, bone
//     heaps, a rune ring, a collapse of rock and broken columns, mine workings, a forge, a buried shrine...;
//   - lights of its own colour over the crystals, pools and runes (glows: soft coloured light, drawn in app.js).
// The raid (the Rift) keeps its own look. Names of looks are in THEMES below.
// Run again at any time: it puts each dungeon back first (content/.orig/dungeons24.json), then does it again.
// Run: node tools/web_preview/content/dungeons24.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const ORIG = path.join(__dirname, '.orig', 'dungeons24.json');
const i16 = (b64) => { const u = Buffer.from(b64, 'base64'); return Array.from(new Int16Array(u.buffer, u.byteOffset, u.length >> 1)); };
const b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
const clone = (o) => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------ the looks
// rock: the walls' tint (two, mixed); floor: its colour (0-1) and texture layer; fog, sky, ground, hemi, motes: the air;
// torch, fire: the colour of your torch and of the fires' light; accent: the glows; features: what the chambers hold.
const THEMES = {
  sandscar_den: { name: 'sun-baked sand caves', rock: [[255, 214, 160], [240, 190, 140]], floor: [0.42, 0.33, 0.22], layer: 2,
    fog: [0.06, 0.042, 0.026], sky: [0.82, 0.62, 0.42], ground: [0.36, 0.25, 0.14], hemi: 0.4, motes: [1, 0.8, 0.5],
    torch: [1, 0.72, 0.42], fire: [1, 0.55, 0.22], accent: [1, 0.66, 0.3], features: ['bones', 'collapse', 'stores', 'campfire'] },
  sandscar_hold: { name: 'a red rock stronghold', rock: [[236, 172, 144], [214, 150, 124]], floor: [0.36, 0.22, 0.17], layer: 2,
    fog: [0.07, 0.03, 0.022], sky: [0.86, 0.5, 0.38], ground: [0.38, 0.17, 0.12], hemi: 0.4, motes: [1, 0.6, 0.45],
    torch: [1, 0.66, 0.4], fire: [1, 0.42, 0.2], accent: [1, 0.4, 0.22], features: ['barricade', 'stores', 'banners', 'collapse'] },
  tombcutter_dig: { name: 'an excavation into pale old tombs', rock: [[255, 252, 240], [236, 230, 214]], floor: [0.5, 0.46, 0.38], layer: 5,
    fog: [0.06, 0.056, 0.05], sky: [0.84, 0.8, 0.72], ground: [0.4, 0.37, 0.3], hemi: 0.44, motes: [0.95, 0.92, 0.82],
    torch: [1, 0.86, 0.66], fire: [1, 0.66, 0.36], accent: [1, 0.9, 0.62], features: ['works', 'bones', 'shrine', 'collapse'] },
  long_grotto: { name: 'a deep cave of blue fungus', rock: [[150, 170, 206], [126, 146, 186]], floor: [0.16, 0.19, 0.25], layer: 2,
    fog: [0.016, 0.03, 0.06], sky: [0.42, 0.56, 0.86], ground: [0.1, 0.14, 0.24], hemi: 0.4, motes: [0.5, 0.8, 1],
    torch: [0.8, 0.86, 1], fire: [0.5, 0.75, 1], accent: [0.3, 0.8, 1], features: ['fungus', 'crystals', 'pool', 'fungus'] },
  mirewater_grotto: { name: 'a flooded teal grotto', rock: [[150, 206, 196], [120, 180, 170]], floor: [0.14, 0.24, 0.22], layer: 2,
    fog: [0.014, 0.05, 0.05], sky: [0.4, 0.74, 0.72], ground: [0.1, 0.22, 0.2], hemi: 0.4, motes: [0.5, 0.95, 0.85],
    torch: [0.86, 1, 0.92], fire: [0.9, 0.7, 0.4], accent: [0.3, 1, 0.85], features: ['pool', 'pool', 'fungus', 'stores'] },
  leaning_grotto: { name: 'a mossy green cave', rock: [[170, 206, 140], [146, 182, 118]], floor: [0.2, 0.28, 0.16], layer: 2,
    fog: [0.022, 0.044, 0.018], sky: [0.56, 0.78, 0.42], ground: [0.16, 0.26, 0.1], hemi: 0.42, motes: [0.75, 1, 0.5],
    torch: [0.96, 1, 0.8], fire: [1, 0.72, 0.36], accent: [0.7, 1, 0.3], features: ['fungus', 'roots', 'bones', 'pool'] },
  broken_grotto: { name: 'a cold, shattered grotto of ice-blue stone', rock: [[206, 226, 255], [186, 206, 240]], floor: [0.28, 0.32, 0.38], layer: 2,
    fog: [0.04, 0.05, 0.07], sky: [0.7, 0.82, 1], ground: [0.22, 0.28, 0.38], hemi: 0.46, motes: [0.85, 0.95, 1],
    torch: [0.86, 0.94, 1], fire: [0.7, 0.85, 1], accent: [0.7, 0.9, 1], features: ['crystals', 'collapse', 'crystals', 'bones'] },
  slagborn_delve: { name: 'a forge-mine in black coal', rock: [[120, 110, 104], [100, 92, 88]], floor: [0.18, 0.15, 0.13], layer: 2,
    fog: [0.05, 0.024, 0.012], sky: [0.86, 0.48, 0.26], ground: [0.24, 0.12, 0.06], hemi: 0.38, motes: [1, 0.55, 0.25],
    torch: [1, 0.7, 0.4], fire: [1, 0.45, 0.15], accent: [1, 0.45, 0.12], features: ['forge', 'works', 'ore', 'stores'] },
  red_delve: { name: 'a mine of red ore', rock: [[226, 140, 120], [196, 116, 100]], floor: [0.3, 0.17, 0.14], layer: 2,
    fog: [0.05, 0.016, 0.018], sky: [0.9, 0.42, 0.4], ground: [0.3, 0.1, 0.1], hemi: 0.4, motes: [1, 0.45, 0.4],
    torch: [1, 0.74, 0.6], fire: [1, 0.4, 0.25], accent: [1, 0.2, 0.25], features: ['ore', 'works', 'collapse', 'ore'] },
  colonnade_undercroft: { name: 'a golden-lit undercroft of columns', rock: [[255, 236, 196], [240, 218, 176]], floor: [0.52, 0.44, 0.3], layer: 5,
    fog: [0.07, 0.056, 0.03], sky: [1, 0.86, 0.56], ground: [0.42, 0.34, 0.18], hemi: 0.46, motes: [1, 0.88, 0.5],
    torch: [1, 0.88, 0.6], fire: [1, 0.7, 0.3], accent: [1, 0.82, 0.4], features: ['shrine', 'colonnade', 'braziers', 'stores'] },
  buried_stair: { name: 'a violet crypt', rock: [[196, 170, 226], [176, 150, 206]], floor: [0.3, 0.26, 0.36], layer: 5,
    fog: [0.04, 0.025, 0.06], sky: [0.72, 0.58, 0.96], ground: [0.22, 0.16, 0.32], hemi: 0.42, motes: [0.85, 0.65, 1],
    torch: [0.92, 0.84, 1], fire: [0.8, 0.5, 1], accent: [0.72, 0.4, 1], features: ['shrine', 'bones', 'crystals', 'shrine'] },
  split_stair: { name: 'a vault of cyan runes', rock: [[176, 206, 236], [156, 186, 220]], floor: [0.26, 0.32, 0.38], layer: 5,
    fog: [0.016, 0.04, 0.056], sky: [0.5, 0.86, 1], ground: [0.12, 0.26, 0.34], hemi: 0.44, motes: [0.55, 0.95, 1],
    torch: [0.85, 0.96, 1], fire: [0.5, 0.9, 1], accent: [0.25, 0.95, 1], features: ['shrine', 'crystals', 'colonnade', 'shrine'] },
  twin_grotto: { name: 'a tomb of green lights', rock: [[180, 214, 186], [156, 192, 164]], floor: [0.26, 0.32, 0.26], layer: 5,
    fog: [0.02, 0.045, 0.028], sky: [0.56, 0.9, 0.62], ground: [0.16, 0.3, 0.18], hemi: 0.42, motes: [0.6, 1, 0.7],
    torch: [0.88, 1, 0.9], fire: [0.5, 1, 0.6], accent: [0.35, 1, 0.5], features: ['fungus', 'shrine', 'bones', 'colonnade'] },
};
const ROCKS = ['cave_wall', 'cave_wall_b', 'vault_block', 'vault_pillar', 'rock_a', 'cave_spike', 'mound', 'column_broken', 'outcrop'];

// ------------------------------------------------------------------ put each dungeon back as it was
let orig = fs.existsSync(ORIG) ? JSON.parse(fs.readFileSync(ORIG, 'utf8')) : {};
for (const id of Object.keys(THEMES)) {
  const G = W.dungeons[id], S = D.dungeons[id];
  if (orig[id]) { G.instances = clone(orig[id].instances); G.colliders = clone(orig[id].colliders); G.grid.floor = orig[id].floor; G.grid.layer = orig[id].layer; S.look = clone(orig[id].look); G.fires = clone(orig[id].fires); G.used = clone(orig[id].used); delete G.glows; }
  else orig[id] = { instances: clone(G.instances), colliders: clone(G.colliders), floor: G.grid.floor, layer: G.grid.layer, look: clone(S.look), fires: clone(G.fires || []), used: clone(G.used || []) };
}
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify(orig));

let seed = 2477;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const jit = (c, amt) => c.map((v) => Math.max(0, Math.min(255, Math.round(v + (rnd() - 0.5) * 2 * amt))));
const c255 = (c) => c.map((v) => Math.round(Math.min(1, v) * 255));

const report = [];
for (const [id, T] of Object.entries(THEMES)) {
  const G = W.dungeons[id], S = D.dungeons[id];
  // the rock's colours
  for (const rid of ROCKS) {
    const set = G.instances[rid];
    if (!set || set.k !== 'f') continue;
    const d = i16(set.d);
    for (let i = 0; i < d.length; i += 12) { const c = jit(mix(T.rock[0], T.rock[1], rnd()), 8); d[i + 9] = c[0]; d[i + 10] = c[1]; d[i + 11] = c[2]; }
    set.d = b64(d);
  }
  G.grid.floor = T.floor; G.grid.layer = T.layer;
  S.look = Object.assign({}, S.look, { fog: T.fog, sky: T.sky, ground: T.ground, hemi: T.hemi, motes: T.motes, torch: T.torch, fire: T.fire, accent: T.accent, theme: T.name });

  // ---------------------------------------------------------------- the chambers' features
  const g = G.grid, cells = Buffer.from(g.d, 'base64');
  const cellAt = (x, z) => { const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell); return i < 0 || j < 0 || i >= g.nx || j >= g.nz ? 0 : cells[j * g.nx + i]; };
  // open floor: every cell within `r` m is floor, not wall's edge
  const open = (x, z, r) => { for (let a = -r; a <= r; a += 0.5) for (let b = -r; b <= r; b += 0.5) if (a * a + b * b <= r * r && cellAt(x + a, z + b) !== 1) return false; return true; };
  const blocks = i16(G.colliders.d), co = G.colliders.o, taken = [], rects = [];
  // the collision boxes as turned rectangles: [x, z, yaw, half x, half z] (only the low ones stand in the way)
  for (let i = 0; i < blocks.length; i += 8) {
    const y = blocks[i + 1] / 100 + co[1] - G.origin[1], hy = blocks[i + 4] / 200;
    if (y - hy > 2.5 || y + hy < 0.15) continue;          // (not the ceiling's, not the floor's own)
    rects.push([blocks[i] / 100 + co[0] - G.origin[0], blocks[i + 2] / 100 + co[2] - G.origin[2], blocks[i + 6] / 100 * Math.PI / 180, blocks[i + 3] / 200, blocks[i + 5] / 200]);
  }
  for (const f of G.fires || []) taken.push([f[0], f[2], 1.2]);
  const hitsRect = (x, z, r) => rects.some(([a, b, yaw, hx, hz]) => {
    const dx = x - a, dz = z - b, lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    return Math.abs(lx) < hx + r && Math.abs(lz) < hz + r;
  });
  const free = (x, z, r) => open(x, z, r) && !hitsRect(x, z, r) && taken.every(([a, b, rr]) => Math.hypot(a - x, b - z) > rr + r);
  const add = (rid, kind, row) => {
    const set = G.instances[rid] || (G.instances[rid] = { k: kind, n: 0, d: '' });
    set._rows = set._rows || (set.d ? (() => { const d = i16(set.d), st = set.k === 's' ? 5 : 12, o = []; for (let i = 0; i < d.length; i += st) o.push(d.slice(i, i + st)); return o; })() : []);
    const toF = (r) => [r[0], r[1], r[2], 0, r[3], 0, r[4] / 10, r[4] / 10, r[4] / 10, 255, 255, 255];
    if (set.k === 'f' && kind === 's') row = toF(row); else if (set.k === 's' && kind === 'f') { set._rows = set._rows.map(toF); set.k = 'f'; }
    set._rows.push(row);
  };
  const Sx = (rid, x, z, y, yaw, s = 1) => add(rid, 's', [x * 100, y * 100, z * 100, yaw * 1000, s * 1000]);
  const Fx = (rid, x, z, y, ax, ay, az, sx, sy, sz, col) => add(rid, 'f', [x * 100, y * 100, z * 100, ax * 1000, ay * 1000, az * 1000, sx * 100, sy * 100, sz * 100, ...col]);
  const cols = [];
  const box = (x, y, z, sx, sy, sz, yawDeg = 0, cam = true) => cols.push([(x + G.origin[0] - co[0]) * 100, (y + G.origin[1] - co[1]) * 100, (z + G.origin[2] - co[2]) * 100, sx * 100, sy * 100, sz * 100, yawDeg * 100, cam ? 1 : 0]);
  const glows = [];
  const glow = (x, y, z, s) => glows.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100, Math.round(s * 100) / 100]);
  const accent = c255(T.accent);
  // spots on a ring in a chamber, free of walls, props and fires
  const spots = (room, n, r0, r1, need) => {
    const out = [];
    for (let k = 0; k < 300 && out.length < n; k++) {
      const a = rnd() * 6.28, r = room.r * (r0 + rnd() * (r1 - r0)), x = room.x + Math.cos(a) * r, z = room.z + Math.sin(a) * r;
      if (!free(x, z, need) || out.some(([px, pz]) => Math.hypot(px - x, pz - z) < need * 2 + 0.6)) continue;
      out.push([x, z, a]); taken.push([x, z, need]);
    }
    return out;
  };
  const FEATURES = {
    crystals(room) {   // clusters of glowing crystals (spikes in the accent colour, light round them)
      for (const [x, z] of spots(room, 4, 0.45, 0.85, 1.0)) {
        for (let k = 0; k < 5; k++) {
          const a = rnd() * 6.28, r = rnd() * 0.6, s = 0.35 + rnd() * 0.5;
          Fx('cave_spike', x + Math.cos(a) * r, z + Math.sin(a) * r, 0, (rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5, s, s * (1 + rnd()), s, jit(mix(accent, [255, 255, 255], 0.35), 14));
        }
        glow(x, 0.9, z, 3.4);
      }
    },
    fungus(room) {     // a grove of mushrooms, faintly lit
      for (const [x, z, a] of spots(room, 3, 0.4, 0.8, 1.4)) {
        Sx('patch_mushrooms', x, z, 0, a, 0.8 + rnd() * 0.4);
        for (let k = 0; k < 6; k++) Sx('mushrooms', x + (rnd() - 0.5) * 3, z + (rnd() - 0.5) * 3, 0, rnd() * 6.28, 2 + rnd() * 2.5);
        glow(x, 0.6, z, 2.8);
      }
    },
    pool(room) {       // a still pool, reeds round it, a glimmer on the water
      for (const [x, z] of spots(room, 1, 0.3, 0.6, 2.2)) {
        Fx('slab', x, z, -0.48, 0, rnd() * 6.28, 0, 3.6, 1.0, 2.8, jit(mix(c255(T.fog.map((v) => v * 6)), [40, 90, 110], 0.5), 6));
        for (let k = 0; k < 7; k++) { const a = rnd() * 6.28; Sx('patch_reeds', x + Math.cos(a) * 2.1, z + Math.sin(a) * 1.7, 0, rnd() * 6.28, 0.45 + rnd() * 0.3); }
        glow(x, 0.25, z, 3.2);
      }
    },
    bones(room) {      // heaps of old bones, a cairn of stones
      for (const [x, z, a] of spots(room, 3, 0.45, 0.85, 0.9)) {
        for (let k = 0; k < 4; k++) Sx('horn_bone', x + (rnd() - 0.5) * 1.4, z + (rnd() - 0.5) * 1.4, 0, rnd() * 6.28, 0.9 + rnd() * 0.5);
        if (rnd() < 0.5) { Sx('standing_stone', x, z, 0, a, 0.7); box(x, 0.45, z, 0.8, 0.9, 0.8, 0, false); }
      }
    },
    shrine(room) {     // a ring of stones round glowing runes
      for (const [x, z] of spots(room, 1, 0.0, 0.35, 2.4)) {
        for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; Sx('standing_stone', x + Math.cos(a) * 2.2, z + Math.sin(a) * 2.2, 0, a, 0.9 + rnd() * 0.3); box(x + Math.cos(a) * 2.2, 0.5, z + Math.sin(a) * 2.2, 0.8, 1.0, 0.8, 0, false); }
        Sx('glyph', x, z, 0.05, rnd() * 6.28, 1.6);
        glow(x, 0.6, z, 4.0);
      }
    },
    collapse(room) {   // a fall of rock and broken columns at the chamber's edge
      for (const [x, z, a] of spots(room, 3, 0.6, 0.88, 1.0)) {
        Fx('rock_a', x, z, 0, 0, rnd() * 6.28, 0, 1.2 + rnd() * 0.8, 1.0 + rnd() * 0.6, 1.2 + rnd() * 0.6, jit(mix(T.rock[0], T.rock[1], rnd()), 8));
        box(x, 0.5, z, 1.5, 1.0, 1.5, 0);
        if (rnd() < 0.6) Fx('column_broken', x + Math.cos(a) * 1.3, z + Math.sin(a) * 1.3, 0, 1.4, a, 0, 0.9, 0.9, 1.0, jit(mix(T.rock[0], T.rock[1], rnd()), 8));
      }
    },
    colonnade(room) {  // a broken colonnade along the chamber
      const a0 = rnd() * 6.28;
      for (let k = 0; k < 6; k++) {
        const a = a0 + k / 6 * 6.28, x = room.x + Math.cos(a) * room.r * 0.62, z = room.z + Math.sin(a) * room.r * 0.62;
        if (!free(x, z, 0.8)) continue;
        Fx('column_broken', x, z, 0, 0, rnd() * 6.28, 0, 1.2, 1.4 + rnd() * 2.2, 1.2, jit(mix(T.rock[0], T.rock[1], rnd()), 8));
        box(x, 1.2, z, 1.2, 2.4, 1.2, 0); taken.push([x, z, 0.8]);
      }
    },
    works(room) {      // mine workings: a frame, tools, timber
      for (const [x, z, a] of spots(room, 2, 0.55, 0.85, 1.6)) {
        Sx('mine_frame', x, z, 0, a + Math.PI / 2, 0.9);
        Sx('tools', x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9, 0, a, 1);
        Sx('log', x - Math.cos(a) * 1.2, z - Math.sin(a) * 1.2, 0, a + 1.2, 0.7);
      }
    },
    forge(room) {      // a forge: a brazier, an anvil, a glow
      for (const [x, z, a] of spots(room, 1, 0.3, 0.6, 1.6)) {
        Sx('brazier', x, z, 0, 0, 1.4); Sx('flame', x, z, 1.3, 0, 1.0); box(x, 0.7, z, 1.1, 1.4, 1.1, 0, false);
        Sx('anvil', x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6, 0, a, 1.3); box(x + Math.cos(a) * 1.6, 0.4, z + Math.sin(a) * 1.6, 1.0, 0.8, 0.6, a * 57.3, false);
        glow(x, 1.6, z, 4.4);
      }
    },
    ore(room) {        // seams of glowing ore in the walls
      for (const [x, z] of spots(room, 4, 0.75, 0.92, 0.6)) {
        for (let k = 0; k < 3; k++) Fx('cave_spike', x + (rnd() - 0.5) * 0.8, z + (rnd() - 0.5) * 0.8, 0.2 + rnd(), (rnd() - 0.5) * 1.6, rnd() * 6.28, (rnd() - 0.5) * 1.6, 0.3, 0.45, 0.3, jit(mix(accent, [255, 230, 200], 0.2), 12));
        glow(x, 1.0, z, 2.4);
      }
    },
    stores(room) {     // a store: sacks, barrels, crates in a corner
      for (const [x, z] of spots(room, 2, 0.6, 0.85, 1.0)) {
        for (let k = 0; k < 4; k++) {
          const px = x + (rnd() - 0.5) * 1.6, pz = z + (rnd() - 0.5) * 1.6, kind = pick(['barrel', 'crate', 'sack', 'sack']);
          if (kind === 'crate') Sx('crate', px, pz, 0.35, rnd() * 6.28, 0.7); else if (kind === 'barrel') Sx('barrel', px, pz, 0, rnd() * 6.28, 0.95); else Sx('sack', px, pz, 0, rnd() * 6.28, 1.0);
        }
        box(x, 0.45, z, 1.8, 0.9, 1.8, 0);
      }
    },
    barricade(room) {  // log barricades with banners
      for (const [x, z, a] of spots(room, 2, 0.5, 0.75, 1.3)) {
        for (let k = 0; k < 3; k++) Sx('log', x, z, 0.36 * k, a + Math.PI / 2, 0.85);
        box(x, 0.6, z, 2.0, 1.2, 0.6, (a + Math.PI / 2) * 57.3);
        Sx('banner_pole', x + Math.cos(a) * 0.8, z + Math.sin(a) * 0.8, 0, a, 0.8);
        Fx('cloth', x + Math.cos(a) * 0.8, z + Math.sin(a) * 0.8, 3.0, 0, a, 0, 1.0, 1.0, 1, jit(mix(accent, [120, 30, 20], 0.5), 10));
      }
    },
    banners(room) { FEATURES.barricade(room); },
    braziers(room) {   // tall braziers in a ring
      for (const [x, z] of spots(room, 4, 0.55, 0.8, 0.7)) { Sx('brazier', x, z, 0, 0, 1.1); Sx('flame', x, z, 1.1, 0, 0.8); box(x, 0.55, z, 0.9, 1.1, 0.9, 0, false); glow(x, 1.5, z, 2.6); }
    },
    roots(room) {      // old roots and logs, moss
      for (const [x, z, a] of spots(room, 3, 0.55, 0.85, 1.0)) {
        Sx('log', x, z, 0, a, 1.0); Sx('log', x + 0.4, z + 0.3, 0.3, a + 0.7, 0.8);
        Fx('moss_cap', x, z, 0.05, 0, rnd() * 6.28, 0, 1.6, 0.1, 1.4, jit(c255(T.floor.map((v) => v * 1.6)), 10));
        box(x, 0.35, z, 2.2, 0.7, 0.6, a * 57.3, false);
      }
    },
    campfire(room) {   // a camp: a fire and logs round it
      for (const [x, z] of spots(room, 1, 0.3, 0.6, 1.3)) {
        Sx('campfire', x, z, 0, rnd() * 6.28, 1); Sx('flame', x, z, 0, 0, 1);
        for (let k = 0; k < 3; k++) { const a = k / 3 * 6.28 + rnd(); Sx('log', x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5, 0, a + Math.PI / 2, 0.6); }
        G.fires = (G.fires || []).concat([[Math.round(x * 100) / 100, 0.8, Math.round(z * 100) / 100, 1]]);
      }
    },
  };
  const packs = S.rooms.filter((r) => r.kind === 'pack' || r.kind === 'hall');
  const used = {};
  packs.forEach((room, k) => {
    const f = T.features[k % T.features.length];
    FEATURES[f](room);
    used[f] = (used[f] || 0) + 1;
    // and a second, smaller touch in every chamber: the theme's first feature in miniature, or bones
    if (room.kind === 'pack' && rnd() < 0.6) FEATURES[pick(T.features)](Object.assign({}, room, { r: room.r * 0.95 }));
  });
  // the chief's hall and the lair: lights of the theme round their edges
  for (const room of S.rooms.filter((r) => r.kind === 'boss' || r.kind === 'lair')) {
    for (const [x, z] of spots(room, 5, 0.75, 0.9, 0.7)) {
      for (let k = 0; k < 3; k++) Fx('cave_spike', x + (rnd() - 0.5) * 0.7, z + (rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4, 0.4, 0.6 + rnd() * 0.6, 0.4, jit(mix(accent, [255, 255, 255], 0.3), 12));
      glow(x, 1.0, z, 3.0);
    }
  }
  for (const set of Object.values(G.instances)) if (set._rows) { set.n = set._rows.length; set.d = b64(set._rows.flat()); delete set._rows; }
  G.used = [...new Set((G.used || []).concat(Object.keys(G.instances)))];
  G.colliders.d = b64(i16(G.colliders.d).concat(cols.flat()));
  G.colliders.n = i16(G.colliders.d).length / 8;
  G.glows = glows;
  report.push(`${id}: ${T.name}; ${Object.entries(used).map(([k, n]) => `${k} ${n}`).join(', ')}; ${glows.length} glows`);
}
fs.writeFileSync(WFILE, JSON.stringify(W));
fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`dungeons: ${report.length} made over`);
for (const r of report) console.log('  ' + r);
