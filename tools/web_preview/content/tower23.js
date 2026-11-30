// Round 23 (owner, 2026-11-30): "make the tower in the city be accesible through the door too. maybe make it bigger".
//
// The dig camp's watchtower (data/env.json) was a solid stone drum with a ramp round the outside and a door painted on.
// This script makes it half as big again (1.5x: 12 m to the lookout floor, 19 m to the flag) and hollow:
//   - the door is a real doorway (an open door leaf outside, a wooden frame), into a round room with a brazier;
//   - a plank stair runs up round the inside wall (one and a half turns) and comes up through a hatch in the lookout
//     floor, with a hand rail on its open side and round the hatch;
//   - the ramp round the outside, its rail posts, the lookout's battlements, posts, roof and flag are the old ones,
//     made 1.5x (the lookout's four posts stand a little nearer the middle, clear of the hatch);
//   - the barrel and the log pile at its foot are moved out with it.
// The collision boxes (env.colliders) are made to match: walls with a gap for the door, the stair, the floor with its
// hatch, the rails (cam: false, so the camera does not bump on them).
//
// Run again at any time: it puts back what it changed before (env.r23_tower), then does it again.
// Run: node tools/web_preview/content/tower23.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FILE = path.join(HERE, 'data/env.json');
const ENV = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const DEG = Math.PI / 180;
const C = [-23, 0, 19.5];              // the tower's middle (its old place)
const K = 1.5;                          // how much bigger
const OLD_YAW = 7.894;                  // the old shape's turn (its instance)
const TPL = 'watchtower_keep';          // the new shape's name
const SETS = ['watchtower', 'plank', 'post', 'barrel', 'log', 'brazier', 'flame', TPL];

// ------------------------------------------------------------------ helpers for the packed numbers
const i16 = (b64) => { const u = Buffer.from(b64, 'base64'); return Array.from(new Int16Array(u.buffer, u.byteOffset, u.length >> 1)); };
const b64i16 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
const bytes = (b64) => Array.from(Buffer.from(b64, 'base64'));
const b64u8 = (arr) => Buffer.from(Uint8Array.from(arr.map((v) => Math.max(0, Math.min(255, Math.round(v)))))).toString('base64');
const r3 = (v) => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ put back what an earlier run changed
if (ENV.r23_tower) {
  const old = ENV.r23_tower;
  for (const id of Object.keys(old.sets)) ENV.instances[id] = old.sets[id];
  delete ENV.instances[TPL];
  ENV.colliders = ENV.colliders.filter((c) => !c.r23);
  for (const { i, c } of old.colliders) ENV.colliders.splice(i, 0, c);
  delete ENV.templates[TPL];
  delete ENV.r23_tower;
}
const record = { sets: {}, colliders: [] };
const PLANTS = Object.keys(ENV.instances).filter((id) => /^(meadow|grass|patch_)/.test(id));   // nothing grows inside
for (const id of SETS.concat(PLANTS)) if (ENV.instances[id] && id !== TPL) record.sets[id] = JSON.parse(JSON.stringify(ENV.instances[id]));

// ------------------------------------------------------------------ the tower's measurements (metres, from its middle)
const H = 8 * K;                                    // the lookout floor (top), 12 m
const SLAB = 0.3;                                   // its thickness
const Rout = (y) => 2.7 * K - 0.03125 * y;          // outside, at a corner (it narrows a little going up)
const RIN = 3.25;                                   // inside, at a corner (the inside wall stands straight)
const C15 = Math.cos(15 * DEG), S15 = Math.sin(15 * DEG);
const V0 = 20.25;                                   // the angle of a corner (the old shape's twelve sides)
const corner = (k) => (V0 + 30 * k) * DEG;          // angle as atan2(z, x)
const DOOR_K = -2;                                  // the side with the door: corners -39.75 .. -9.75 degrees
const DOOR_AT = corner(DOOR_K) + 15 * DEG;          // -24.75 degrees: where the painted door was
const DOOR_W = 1.5, DOOR_H = 2.8;
// the stair: from beside the door, anticlockwise seen from above (angle going up), 565 degrees round, to the floor
const STAIR_FROM = corner(DOOR_K) + 35 * DEG;       // -4.75 degrees
const STAIR_TURN = 565;                             // degrees
const STAIR_IN = 2.0, STAIR_OUT = 3.2;              // inside and outside edge
const STAIR_MID = 2.55;                              // the line you walk up (sets the slope)
const STAIR_END = STAIR_FROM + STAIR_TURN * DEG;    // 200.25 degrees (a corner): the top
const HATCH_SIDES = 4;                              // the hatch: the four sides before the top (120 degrees)
const HATCH_IN = 1.98;                              // the floor round the middle stays, to here (at a corner)
const STAIR_FLAT = 10;                              // the last 10 degrees are level with the floor, so you step off flat
const STAIR_RISE = STAIR_TURN - STAIR_FLAT;
const stairY = (phi) => H * Math.min(1, phi / STAIR_RISE);    // height of the stair's walking surface, phi in degrees from its foot
const SLOPE = Math.atan(H / (STAIR_RISE * DEG * STAIR_MID));

const dir = (a) => [Math.cos(a), Math.sin(a)];      // [x, z]
const sideOf = (a) => Math.floor(((a / DEG - V0) % 360 + 360) % 360 / 30) % 12;   // which side an angle is on (0..11)
const hatchSides = new Set();
for (let i = 1; i <= HATCH_SIDES; i++) hatchSides.add(sideOf(STAIR_END - (i - 0.5) * 30 * DEG));

// ------------------------------------------------------------------ the shape: triangles, colours, textures
const P = [], COL = [], LAY = [];
const STONE = 6, WOOD = 7, DARK = 0;
function tri(a, b, c, col, lay) { P.push(...a, ...b, ...c); COL.push(...col); LAY.push(lay); }
// A triangle turned so that it faces `n`.
function triN(a, b, c, n, col, lay = STONE) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) tri(a, c, b, col, lay); else tri(a, b, c, col, lay);
}
// A flat four-corner face, turned so that it faces `n` (so the light falls on the right side).
function quad(a, b, c, d, n, col, lay = STONE) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) [b, d] = [d, b];
  tri(a, b, c, col, lay); tri(a, c, d, col, lay);
}
let shade = 7;
const jit = (col, amt = 4) => { shade = (shade * 16807) % 2147483647; const j = (shade / 2147483647 - 0.5) * 2 * amt; return col.map((v) => v + j); };
const at = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];

const OUT_STONE = [135, 131, 119], IN_STONE = [116, 111, 101], REVEAL = [126, 121, 110];
const FLOOR_TOP = [150, 145, 132], FLOOR_UNDER = [104, 98, 88], GROUND = [122, 115, 102], SILL = [140, 134, 122];
const Y0 = -0.1;                                            // the walls go a little into the ground
// (a) the walls: twelve sides, outside narrowing upward, inside straight; the door side with its opening
for (let k = 0; k < 12; k++) {
  const a = corner(k), b = corner(k + 1), mid = a + 15 * DEG, [nx, nz] = dir(mid);
  const out = [nx, 0, nz], inw = [-nx, 0, -nz];
  if (k !== ((DOOR_K % 12) + 12) % 12) {
    quad(at(Rout(Y0), a, Y0), at(Rout(Y0), b, Y0), at(Rout(H), b, H), at(Rout(H), a, H), out, jit(OUT_STONE, 3));
    quad(at(RIN, a, Y0), at(RIN, b, Y0), at(RIN, b, H), at(RIN, a, H), inw, jit(IN_STONE, 3));
    continue;
  }
  // the door side: a point on a side plane, `x` metres along it from its middle, at height y
  const [tx, tz] = [-nz, nx];
  const onOut = (x, y) => { const d = Rout(y) * C15; return [nx * d + tx * x, y, nz * d + tz * x]; };
  const onIn = (x, y) => { const d = RIN * C15; return [nx * d + tx * x, y, nz * d + tz * x]; };
  const hwO = (y) => Rout(y) * S15, hwI = RIN * S15, w = DOOR_W / 2;
  quad(onOut(-hwO(Y0), Y0), onOut(-w, Y0), onOut(-w, DOOR_H), onOut(-hwO(DOOR_H), DOOR_H), out, jit(OUT_STONE, 3));
  quad(onOut(w, Y0), onOut(hwO(Y0), Y0), onOut(hwO(DOOR_H), DOOR_H), onOut(w, DOOR_H), out, jit(OUT_STONE, 3));
  quad(onOut(-hwO(DOOR_H), DOOR_H), onOut(hwO(DOOR_H), DOOR_H), onOut(hwO(H), H), onOut(-hwO(H), H), out, jit(OUT_STONE, 3));
  quad(onIn(-hwI, Y0), onIn(-w, Y0), onIn(-w, DOOR_H), onIn(-hwI, DOOR_H), inw, jit(IN_STONE, 3));
  quad(onIn(w, Y0), onIn(hwI, Y0), onIn(hwI, DOOR_H), onIn(w, DOOR_H), inw, jit(IN_STONE, 3));
  quad(onIn(-hwI, DOOR_H), onIn(hwI, DOOR_H), onIn(hwI, H), onIn(-hwI, H), inw, jit(IN_STONE, 3));
  // the opening's sides, its top and its sill
  quad(onOut(-w, Y0), onIn(-w, Y0), onIn(-w, DOOR_H), onOut(-w, DOOR_H), [tx, 0, tz], REVEAL);
  quad(onOut(w, Y0), onIn(w, Y0), onIn(w, DOOR_H), onOut(w, DOOR_H), [-tx, 0, -tz], REVEAL);
  quad(onOut(-w, DOOR_H), onOut(w, DOOR_H), onIn(w, DOOR_H), onIn(-w, DOOR_H), [0, -1, 0], jit(REVEAL, 2));
  quad(onOut(-w, 0.04), onOut(w, 0.04), onIn(w, 0.04), onIn(-w, 0.04), [0, 1, 0], SILL);
}
// (b) the floor inside (flagstones) and the lookout floor with its hatch; the wall's top
const UP = [0, 1, 0], DOWN = [0, -1, 0];
for (let k = 0; k < 12; k++) {
  const a = corner(k), b = corner(k + 1), hatch = hatchSides.has(k);
  const top = H, bot = H - SLAB, O = (y) => [0, y, 0];
  triN(O(0.04), at(RIN, a, 0.04), at(RIN, b, 0.04), UP, jit(GROUND, 6));          // the ground floor, a fan of twelve
  // the lookout floor: the middle part, then the ring out to the wall (not over the hatch), then the wall's top
  triN(O(top), at(HATCH_IN, a, top), at(HATCH_IN, b, top), UP, jit(FLOOR_TOP, 3));
  triN(O(bot), at(HATCH_IN, a, bot), at(HATCH_IN, b, bot), DOWN, jit(FLOOR_UNDER, 3));
  if (!hatch) {
    quad(at(HATCH_IN, a, top), at(HATCH_IN, b, top), at(RIN, b, top), at(RIN, a, top), UP, jit(FLOOR_TOP, 3));
    quad(at(HATCH_IN, a, bot), at(HATCH_IN, b, bot), at(RIN, b, bot), at(RIN, a, bot), DOWN, jit(FLOOR_UNDER, 3));
  } else {
    const [mx, mz] = dir(a + 15 * DEG);
    quad(at(HATCH_IN, a, bot), at(HATCH_IN, b, bot), at(HATCH_IN, b, top), at(HATCH_IN, a, top), [mx, 0, mz], FLOOR_UNDER);
    // the hatch's two ends, where the floor ring starts again: they face into the hatch
    for (const [edge, other, sign] of [[a, k - 1, 1], [b, k + 1, -1]]) {
      if (hatchSides.has(((other % 12) + 12) % 12)) continue;
      const [ex, ez] = dir(edge);
      quad(at(HATCH_IN, edge, bot), at(RIN, edge, bot), at(RIN, edge, top), at(HATCH_IN, edge, top), [-ez * sign, 0, ex * sign], FLOOR_UNDER);
    }
  }
  quad(at(RIN, a, top), at(RIN, b, top), at(Rout(top), b, top), at(Rout(top), a, top), UP, jit(FLOOR_TOP, 3));
}
// (c) the old shape's top: the band under the battlements, the battlements, the lookout's posts and roof, the flag,
// and the arrow slits; turned as the old tower stood and made 1.5x (the posts 1.2x across, so they clear the hatch)
{
  const old = ENV.templates.watchtower, op = i16(old.p).map((v) => v / 1000), oc = bytes(old.c), om = bytes(old.m);
  const cy = Math.cos(OLD_YAW), sy = Math.sin(OLD_YAW);
  for (let t = 0; t < op.length / 9; t++) {
    const v = [0, 1, 2].map((j) => op.slice(t * 9 + j * 3, t * 9 + j * 3 + 3));
    const ys = v.map((p) => p[1]), rs = v.map((p) => Math.hypot(p[0], p[2]));
    const lay = om[t], minY = Math.min(...ys), maxY = Math.max(...ys);
    if (lay === 11) continue;                                         // the moss on the old roof of the drum
    if (lay === STONE && maxY <= 8.001 && (minY < 7.7 || Math.max(...rs) < 2.5)) continue;   // the old solid drum and its top
    const post = lay === WOOD && maxY <= 10.501 && Math.max(...rs) < 1.6;
    const across = post ? 1.2 : K;
    for (const p of v) {
      const x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy;    // three.js turn about the up axis
      P.push(x * across, p[1] * K, z * across);
    }
    COL.push(oc[t * 3], oc[t * 3 + 1], oc[t * 3 + 2]);
    LAY.push(lay);
  }
}
const tris = P.length / 9;
ENV.templates[TPL] = { p: b64i16(P.map((v) => v * 1000)), c: b64u8(COL), m: b64u8(LAY), shadow: true };

// ------------------------------------------------------------------ copies of shapes (env.instances)
function readSet(id) {
  const s = ENV.instances[id], st = s.k === 's' ? 5 : 12, d = i16(s.d), out = [];
  for (let i = 0; i < d.length; i += st) out.push(d.slice(i, i + st));
  return out;
}
function writeSet(id, kind, rows) { ENV.instances[id] = { k: kind, n: rows.length, d: b64i16(rows.flat()) }; }
const nearC = (x, z, r) => Math.hypot(x - C[0], z - C[2]) < r;
// out from the middle by K (and up by K about `y0`, for things on the ramp)
const outK = (x, z) => [C[0] + (x - C[0]) * K, C[2] + (z - C[2]) * K];

// the old tower goes; the new one stands in its place, not turned
const towers = readSet('watchtower').filter((d) => !(d[0] === C[0] * 100 && d[2] === C[2] * 100));
if (towers.length) writeSet('watchtower', 's', towers); else delete ENV.instances.watchtower;
writeSet(TPL, 's', [[C[0] * 100, 0, C[2] * 100, 0, 1000]]);

// planks: the ramp's planks and landing out and up; the painted door goes
const WOODTINT = [143, 99, 59], RAILTINT = [112, 78, 46], DOORTINT = [94, 66, 41];
const planks = [];
let movedPlanks = 0;
for (const d of readSet('plank')) {
  const x = d[0] / 100, y = d[1] / 100, z = d[2] / 100;
  if (!nearC(x, z, 6.5)) { planks.push(d); continue; }
  if (d[7] === 210) continue;                                        // the painted door (2.1 m tall)
  const [nx, nz] = outK(x, z);
  const landing = d[3] === 0 && y > 7;
  const ny = landing ? H - 0.11 : (y - 0.025) * K + 0.025;
  planks.push([nx * 100, ny * 100, nz * 100, d[3], d[4], d[5], d[6] * K, d[7], d[8] * K, d[9], d[10], d[11]]);
  movedPlanks++;
}
// ramp posts (rail posts) out and up
const posts = [];
for (const d of readSet('post')) {
  const x = d[0] / 100, y = d[1] / 100, z = d[2] / 100;
  if (!nearC(x, z, 6.5)) { posts.push(d); continue; }
  const [nx, nz] = outK(x, z);
  posts.push([nx * 100, ((y - 0.02) * K + 0.02) * 100, nz * 100, ...d.slice(3)]);
}
// the barrel and the logs at its foot: out, on the ground
for (const id of ['barrel', 'log']) {
  writeSet(id, 's', readSet(id).map((d) => {
    const x = d[0] / 100, z = d[2] / 100;
    if (!nearC(x, z, 6.5)) return d;
    const [nx, nz] = outK(x, z);
    return [nx * 100, d[1], nz * 100, d[3], d[4]];
  }));
}
// no grass or flowers inside the walls
let weeded = 0;
for (const id of PLANTS) {
  const rows = readSet(id), left = rows.filter((d) => !nearC(d[0] / 100, d[2] / 100, Rout(0) + 0.3));
  if (left.length === rows.length) { delete record.sets[id]; continue; }
  weeded += rows.length - left.length;
  writeSet(id, ENV.instances[id].k, left);
}
// a brazier in the room downstairs
writeSet('brazier', 's', readSet('brazier').concat([[C[0] * 100, 4, C[2] * 100, 0, 1000]]));
writeSet('flame', 's', readSet('flame').concat([[C[0] * 100, 106, C[2] * 100, 0, 700]]));      // its fire, as the arena's

// ------------------------------------------------------------------ collision boxes (env.colliders)
const added = [];
const box = (pos, size, yawDeg = 0, pitchDeg = 0, cam = true) => {
  const c = { pos: pos.map(r3), size: size.map(r3), rot: [r3(pitchDeg), r3(yawDeg), 0], r23: 1 };
  if (!cam) c.cam = false;
  added.push(c);
  return c;
};
const W = (r, a, y) => [C[0] + r * Math.cos(a), y, C[2] + r * Math.sin(a)];    // a point in the world
// the old boxes near the tower come out (kept in the record); the ramp's, the rails', the battlements' come back bigger
const keep = [];
ENV.colliders.forEach((c, i) => {
  if (!nearC(c.pos[0], c.pos[2], 6.5)) { keep.push(c); return; }
  record.colliders.push({ i, c });
  const [x, y, z] = c.pos, [sx, sy, sz] = c.size, rot = c.rot || [0, 0, 0];
  const [nx, nz] = outK(x, z);
  const again = (pos, size) => keep.push(Object.assign({}, c, { pos: pos.map(r3), size: size.map(r3), r23: 1 }));
  if (sx === 1.6 && sy === 8) return;                                                       // the solid drum
  if (sy === 1 && sx === 1.35) return again([nx, y * K, nz], [sx * K, sy * K, sz * K]);     // battlements
  if (sx === 1.3 && sy === 0.28) return again([nx, y * K, nz], [sx * K, sy, sz * K]);       // the ramp
  if (sx === 0.12 && sy === 1.1) return again([nx, (y - 0.69) * K + 0.69, nz], [sx, sy, sz * K]);  // its rail
  if (sx === 1.5 && sy === 0.28) return again([nx, H - 0.14, nz], [sx * K, sy, sz * K]);    // the landing
  if (Math.abs(rot[0]) < 1e-6 && y < 1) {                                                   // the barrel, the logs
    const [ox, oz] = outK(x, z);
    return keep.push(Object.assign({}, c, { pos: [r3(ox), y, r3(oz)], r23: 1 }));
  }
  throw new Error('a box near the tower I do not know: ' + JSON.stringify(c));
});
ENV.colliders = keep;

// the walls: two boxes a side (below and above 6 m, the outside narrows); the door side in three pieces
const wallBox = (k, x0, x1, y0, y1) => {
  const mid = corner(k) + 15 * DEG, dIn = RIN * C15, dOut = Rout(y0) * C15;
  const [nx, nz] = dir(mid), [tx, tz] = [-nz, nx], xm = (x0 + x1) / 2, dm = (dIn + dOut) / 2;
  box([C[0] + nx * dm + tx * xm, (y0 + y1) / 2, C[2] + nz * dm + tz * xm], [dOut - dIn, y1 - y0, x1 - x0], -mid / DEG);
};
for (let k = 0; k < 12; k++) {
  const half = Rout(0) * S15 + 0.06;
  if (k === ((DOOR_K % 12) + 12) % 12) {
    wallBox(k, -half, -DOOR_W / 2, 0, DOOR_H);
    wallBox(k, DOOR_W / 2, half, 0, DOOR_H);
    wallBox(k, -half, half, DOOR_H, 6);
  } else wallBox(k, -half, half, 0, 6);
  wallBox(k, -half, half, 6, H);
}
// the lookout floor: the middle (six boxes make the twelve-sided piece) and the ring, side by side, not over the hatch
const aMid = HATCH_IN * C15;
for (let k = 0; k < 6; k++) box(W(0, 0, H - SLAB / 2), [2 * aMid, SLAB, 2 * aMid * Math.tan(15 * DEG)], -(corner(k) + 15 * DEG) / DEG);
for (let k = 0; k < 12; k++) {
  if (hatchSides.has(k)) continue;
  const mid = corner(k) + 15 * DEG, dIn = RIN * C15;
  for (const [d0, d1] of [[aMid, (aMid + dIn) / 2], [(aMid + dIn) / 2, dIn]]) {
    box(W((d0 + d1) / 2, mid, H - SLAB / 2), [d1 - d0, SLAB, 2 * d1 * Math.tan(15 * DEG)], -mid / DEG);
  }
}
// the stair: tilted planks, a box under each; a hand rail on its open side once it is off the ground
const STEPS = 37, dPhi = STAIR_RISE / STEPS;
const stairLen = 2 * STAIR_OUT * Math.tan(dPhi / 2 * DEG) / Math.cos(SLOPE) + 0.12;
const flatLen = 2 * STAIR_MID * Math.tan(STAIR_FLAT / 2 * DEG);   // (longer, its near end would stand up out of the slope)
const stairMidR = (STAIR_IN + STAIR_OUT) / 2;
let shadeW = 11;
for (let i = 0; i <= STEPS; i++) {
  const flat = i === STEPS;                           // the level piece at the top
  const phi = flat ? STAIR_RISE + STAIR_FLAT / 2 : (i + 0.5) * dPhi, a = STAIR_FROM + phi * DEG, ys = stairY(phi);
  const yaw = -a / DEG, pitch = flat ? 0 : -SLOPE / DEG, tilt = flat ? 1 : Math.cos(SLOPE), stairLen_ = flat ? flatLen : stairLen;
  const cy = ys - 0.14 / tilt;
  box(W(stairMidR, a, cy), [STAIR_OUT - STAIR_IN, 0.28, stairLen_], yaw, pitch);
  shadeW = (shadeW * 16807) % 2147483647;
  const j = (shadeW / 2147483647 - 0.5) * 16;
  const [px, py, pz] = W(stairMidR, a, cy + 0.03 / tilt);
  planks.push([px * 100, py * 100, pz * 100, pitch * DEG * 1000, yaw * DEG * 1000, 0, (STAIR_OUT - STAIR_IN) * 100, 22, stairLen_ * 100, ...WOODTINT.map((v) => v + j)]);
  if (ys < 0.9) continue;
  // the rail: a bar on posts, and a box you cannot walk through (the camera passes it)
  const [rx, ry, rz] = W(STAIR_IN + 0.06, a, ys + 1.0);
  planks.push([rx * 100, ry * 100, rz * 100, pitch * DEG * 1000, yaw * DEG * 1000, 0, 7, 7, stairLen_ * 100, ...RAILTINT]);
  box(W(STAIR_IN + 0.06, a, ys + 0.55), [0.12, 1.1, stairLen_], yaw, pitch, false);
  if (i % 2 === 0) {
    const [qx, qy, qz] = W(STAIR_IN + 0.06, a, ys - 0.02);
    posts.push([qx * 100, qy * 100, qz * 100, 0, 0, 0, 11, 106, 11, 255, 255, 255]);
  }
}
// round the hatch up top: a rail along the middle floor's edge and across the hatch's near end
{
  const ends = [];
  const first = STAIR_END - HATCH_SIDES * 30 * DEG;
  for (let i = 0; i < HATCH_SIDES - 1; i++) ends.push([first + i * 30 * DEG, first + (i + 1) * 30 * DEG]);
  const rail = (p, q) => {
    const mx = (p[0] + q[0]) / 2, mz = (p[2] + q[2]) / 2, len = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const yaw = -Math.atan2(q[2] - p[2], q[0] - p[0]) / DEG + 90;    // the box's length along its own z
    box([mx, H + 0.55, mz], [0.12, 1.1, len + 0.1], yaw, 0, false);
    planks.push([mx * 100, (H + 1.0) * 100, mz * 100, 0, yaw * DEG * 1000, 0, 7, 7, (len + 0.1) * 100, ...RAILTINT]);
    posts.push([p[0] * 100, H * 100, p[2] * 100, 0, 0, 0, 11, 106, 11, 255, 255, 255]);
  };
  for (const [a, b] of ends) rail(W(HATCH_IN - 0.06, a, 0), W(HATCH_IN - 0.06, b, 0));
  rail(W(RIN - 0.05, first + 1 * DEG, 0), W(HATCH_IN, first + 1 * DEG, 0));
  const last = W(HATCH_IN - 0.06, ends[ends.length - 1][1], 0);
  posts.push([last[0] * 100, H * 100, last[2] * 100, 0, 0, 0, 11, 106, 11, 255, 255, 255]);
}
// the door: a wooden frame outside, and the door itself standing open, out beside it
{
  const [nx, nz] = dir(DOOR_AT), [tx, tz] = [-nz, nx], yaw = -DOOR_AT / DEG;
  const dO = (y) => Rout(y) * C15;
  const put = (lat, rad, y, size, yawDeg, tint) => {
    planks.push([(C[0] + nx * rad + tx * lat) * 100, y * 100, (C[2] + nz * rad + tz * lat) * 100, 0, yawDeg * DEG * 1000, 0, size[0] * 100, size[1] * 100, size[2] * 100, ...tint]);
  };
  for (const s of [-1, 1]) put(s * (DOOR_W / 2 + 0.08), dO(1.4) + 0.05, DOOR_H / 2, [0.22, DOOR_H + 0.1, 0.18], yaw, DOORTINT);
  put(0, dO(DOOR_H) + 0.06, DOOR_H + 0.14, [0.26, 0.28, DOOR_W + 0.55], yaw, DOORTINT);
  // the leaf, hinged on the side away from the outside ramp's foot, open 110 degrees
  const open = 110 * DEG, ldx = -tx * Math.cos(open) + nx * Math.sin(open), ldz = -tz * Math.cos(open) + nz * Math.sin(open);
  const hx = C[0] + nx * (dO(1.4) + 0.12) + tx * (DOOR_W / 2), hz = C[2] + nz * (dO(1.4) + 0.12) + tz * (DOOR_W / 2);
  const lw = DOOR_W - 0.08, cx = hx + ldx * lw / 2, cz = hz + ldz * lw / 2, lyaw = -Math.atan2(ldz, ldx) / DEG;
  planks.push([cx * 100, (DOOR_H - 0.06) / 2 * 100, cz * 100, 0, lyaw * DEG * 1000, 0, lw * 100, (DOOR_H - 0.08) * 100, 9, ...DOORTINT]);
  box([cx, (DOOR_H - 0.06) / 2, cz], [lw, DOOR_H - 0.08, 0.12], lyaw, 0, false);
}
// the brazier downstairs
box(W(0, 0, 0.5), [0.75, 1.0, 0.75], 0, 0, false);

writeSet('plank', 'f', planks);
writeSet('post', 'f', posts);
ENV.colliders = ENV.colliders.concat(added);
// for the walk test (tests/tower_walk.js): where the door and the stair are
record.walk = { C, H, door: r3(DOOR_AT / DEG), stair_from: r3(STAIR_FROM / DEG), stair_turn: STAIR_TURN, stair_flat: STAIR_FLAT, stair_mid: STAIR_MID,
  ramp_foot: r3(-65.31), ramp_top: r3(6.69), ramp_mid: r3(3.36 * K), ramp_turn: 288 };
ENV.r23_tower = record;
fs.writeFileSync(FILE, JSON.stringify(ENV));

const stairs = added.filter((c) => Math.abs(c.rot[0]) > 1).length;
console.log(`tower: ${tris} triangles, ${added.length} new boxes (${stairs} tilted), ${movedPlanks} planks moved, ${weeded} plants weeded; ` +
  `stair slope ${(SLOPE / DEG).toFixed(1)} deg, hatch over sides ${[...hatchSides].sort((a, b) => a - b).join(',')}; ` +
  `top of the stair at ${(STAIR_END / DEG).toFixed(2)} deg`);
