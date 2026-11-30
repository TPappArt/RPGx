// Round 25 (owner, 2026-11-30: "make castles accessible 2 3 storues chest inside defended by a boss"): the keep of a
// castle (content/castles24.js), a stone tower you can walk into and climb.
//
//   - 14 x 14 m outside, walls 0.8 m thick; a doorway 2.4 m wide and 3 m tall in the front (+z) wall;
//   - the ground floor (stores), a first floor at 4.2 m (the garrison's room: a map table, armour, racks) and the top at
//     8.4 m, open to the sky, behind a parapet and battlements (where the castle's lord waits by the chest);
//   - two stone stairs along the walls: from beside the door up the left wall to the first floor, then across the back
//     and up the right wall to the top; each comes up through a gap in the floor above, with a low wall on its open side
//     and a rail round the gap;
//   - plinth, a band between the floors, arrow slits, a wooden door frame.
//
// keep() gives the shape (a kit template: triangles, colours, textures) and the boxes to walk on and bump into, all in
// the keep's own metres (x across, y up, z out of the door), and where things stand inside. The castle turns and moves
// them to its place. Every box that is solid is drawn from the same numbers, so what you see is what you walk on.
'use strict';

const DEG = Math.PI / 180;
const O = 7.0, T = 0.8, I = O - T;          // outside half-width, wall thickness, inside half-width
const F1 = 4.2, F2 = 8.4, SLAB = 0.3;       // the first floor, the top, the floors' thickness
const TOP = F2 + 1.2;                       // the parapet's top
const DOOR_W = 2.4, DOOR_H = 3.0;
const RW = 1.8;                             // a stair's width
// stair 1: up the left wall, from z +3.8 (the ground) to z -3.5 (the first floor)
const S1 = { x0: -I, x1: -I + RW, zLow: 3.8, zHigh: -3.5, yLow: 0, yHigh: F1 };
// stair 2: up the right wall, from z -3.8 (the first floor) to z +3.5 (the top)
const S2 = { x0: I - RW, x1: I, zLow: -3.8, zHigh: 3.5, yLow: F1, yHigh: F2 };
// the gaps the stairs come up through (z from .. to)
const GAP1 = [S1.zHigh, 1.0], GAP2 = [-0.6, S2.zHigh];

const STONE = 6, WOOD = 7, DARK = 0;
const C_OUT = [134, 129, 118], C_IN = [112, 107, 98], C_FLOOR = [146, 140, 128], C_UNDER = [98, 92, 84], C_PLANK = [132, 96, 60];
const C_STEP = [140, 134, 122], C_TRIM = [120, 114, 104], C_SLIT = [28, 25, 23], C_FRAME = [96, 68, 42], C_GROUND = [118, 111, 99];

function keep() {
  const boxes = [];
  // a box: centre [x, y, z], size [sx, sy, sz], tilted `pitch` degrees about x (its +z end down) then turned `yaw`
  const B = (c, s, o = {}) => boxes.push(Object.assign({ c, s, pitch: 0, yaw: 0, col: C_OUT, lay: STONE, solid: true, cam: true, vis: true }, o));
  const span = (a, b) => [(a + b) / 2, b - a];               // middle and length of a .. b
  const slab = (x0, x1, z0, z1, y, col, under, lay = STONE) => {
    const [cx, sx] = span(x0, x1), [cz, sz] = span(z0, z1);
    B([cx, y - SLAB / 2, cz], [sx, SLAB, sz], { col, under, lay });
  };

  // ---------------------------------------------------------------- the walls (to the parapet's top)
  const wallH = TOP + 0.2, wallY = TOP / 2 - 0.1;
  B([0, wallY, -O + T / 2], [2 * O, wallH, T], { inner: C_IN });                    // back
  B([-O + T / 2, wallY, 0], [T, wallH, 2 * I], { inner: C_IN });                   // left
  B([O - T / 2, wallY, 0], [T, wallH, 2 * I], { inner: C_IN });                    // right
  const [lx, lw] = span(-O, -DOOR_W / 2), [rx, rw] = span(DOOR_W / 2, O);
  B([lx, wallY, O - T / 2], [lw, wallH, T], { inner: C_IN });                       // front, left of the door
  B([rx, wallY, O - T / 2], [rw, wallH, T], { inner: C_IN });                       // front, right of the door
  B([0, (DOOR_H + TOP + 0.0) / 2, O - T / 2], [DOOR_W, TOP - DOOR_H, T], { inner: C_IN });   // over the door
  // the battlements (drawn) and an unseen fence over the parapet, so you cannot climb onto it and fall
  for (let k = -3; k <= 3; k++) {
    for (const z of [-O + T / 2, O - T / 2]) B([k * 2.2, TOP + 0.35, z], [1.0, 0.7, T + 0.04], { solid: false, col: C_OUT });
    if (Math.abs(k) < 3) for (const x of [-O + T / 2, O - T / 2]) B([x, TOP + 0.35, k * 2.2], [T + 0.04, 0.7, 1.0], { solid: false, col: C_OUT });
  }
  for (const [c, s] of [[[0, TOP + 0.5, -O + T / 2], [2 * O, 1.0, T]], [[0, TOP + 0.5, O - T / 2], [2 * O, 1.0, T]],
    [[-O + T / 2, TOP + 0.5, 0], [T, 1.0, 2 * O]], [[O - T / 2, TOP + 0.5, 0], [T, 1.0, 2 * O]]]) B(c, s, { vis: false, cam: false });
  // plinth and the band between the floors (drawn only; a little proud of the wall)
  for (const [y, h, d] of [[0.3, 0.8, 0.16], [F2 - 0.15, 0.3, 0.1], [F1 - 0.15, 0.24, 0.07]]) {
    B([0, y, -O], [2 * O + 2 * d, h, 2 * d], { solid: false, col: C_TRIM });
    B([-O, y, 0], [2 * d, h, 2 * O], { solid: false, col: C_TRIM });
    B([O, y, 0], [2 * d, h, 2 * O], { solid: false, col: C_TRIM });
    const fy = y < 1 ? 0 : y;                                  // the front's plinth stops at the door
    if (!fy) { B([lx - 0.08, y, O], [lw - 0.16, h, 2 * d], { solid: false, col: C_TRIM }); B([rx + 0.08, y, O], [rw - 0.16, h, 2 * d], { solid: false, col: C_TRIM }); }
    else B([0, y, O], [2 * O + 2 * d, h, 2 * d], { solid: false, col: C_TRIM });
  }
  // arrow slits on every side, on both floors (not over the door)
  for (const y of [1.9, 6.1]) for (const a of [-3.6, 0, 3.6]) {
    B([a, y, -O - 0.02], [0.24, 1.2, 0.06], { solid: false, col: C_SLIT, lay: DARK });
    B([-O - 0.02, y, a], [0.06, 1.2, 0.24], { solid: false, col: C_SLIT, lay: DARK });
    B([O + 0.02, y, a], [0.06, 1.2, 0.24], { solid: false, col: C_SLIT, lay: DARK });
    if (a !== 0 || y > 3) B([a, y, O + 0.02], [0.24, 1.2, 0.06], { solid: false, col: C_SLIT, lay: DARK });
  }
  // the door frame: two posts and a lintel, a step of worn stone
  for (const s of [-1, 1]) B([s * (DOOR_W / 2 + 0.06), DOOR_H / 2, O + 0.04], [0.22, DOOR_H, 0.3], { solid: false, col: C_FRAME, lay: WOOD });
  B([0, DOOR_H + 0.12, O + 0.04], [DOOR_W + 0.6, 0.26, 0.34], { solid: false, col: C_FRAME, lay: WOOD });

  // ---------------------------------------------------------------- the floors
  // the ground floor: flagstones over the land (drawn only; you walk on the land, levelled under the castle)
  B([0, 0.02, 0], [2 * I, 0.04, 2 * I], { solid: false, col: C_GROUND });
  // the first floor (planks on top), all but the gap over stair 1
  slab(S1.x1, I, -I, I, F1, C_PLANK, C_UNDER, WOOD);
  slab(-I, S1.x1, -I, GAP1[0], F1, C_PLANK, C_UNDER, WOOD);
  slab(-I, S1.x1, GAP1[1], I, F1, C_PLANK, C_UNDER, WOOD);
  // the top (stone), all but the gap over stair 2
  slab(-I, S2.x0, -I, I, F2, C_FLOOR, C_UNDER);
  slab(S2.x0, I, -I, GAP2[0], F2, C_FLOOR, C_UNDER);
  slab(S2.x0, I, GAP2[1], I, F2, C_FLOOR, C_UNDER);

  // ---------------------------------------------------------------- the stairs
  // A stair: the box you walk on (its top is the slope, from the low end to the high), steps drawn on it, a low wall on
  // its open side (`open`: the x of that side).
  function stair(S, open) {
    const run = Math.abs(S.zHigh - S.zLow), rise = S.yHigh - S.yLow, dir = Math.sign(S.zHigh - S.zLow);   // dir: up is +z or -z
    const a = Math.atan2(rise, run), len = Math.hypot(run, rise);
    const ext = 0.4;                                               // the low end goes a little under the floor
    const [cx, sx] = span(S.x0, S.x1);
    // the walking box: centre on the slope's middle (moved back along it for the extra at the foot), 0.3 m under it
    const mid = (S.zLow + S.zHigh) / 2 - dir * Math.cos(a) * ext / 2, midY = (S.yLow + S.yHigh) / 2 - Math.sin(a) * ext / 2;
    const n = [0, Math.cos(a), -dir * Math.sin(a)];                // up from the slope
    // pitch and turn: the box's own +z points down the slope (yaw 0 when the low end is at +z, 180 when it is at -z)
    const yaw = dir < 0 ? 0 : 180, pitch = a / DEG;
    B([cx, midY - 0.15 * n[1], mid - 0.15 * n[2]], [sx, 0.3, len + ext], { pitch, yaw, vis: false });
    // drawn: its underside (a little lower, so it never shows through the steps) and the steps on top
    B([cx, midY - 0.4 * n[1], mid - 0.4 * n[2]], [sx - 0.02, 0.3, len + ext], { pitch, yaw, solid: false, col: C_UNDER });
    const steps = 12, sr = rise / steps, sz = run / steps;
    for (let k = 0; k < steps; k++) {
      const z0 = S.zLow + dir * k * sz, z1 = z0 + dir * sz, top = S.yLow + (k + 0.5) * sr, bot = S.yLow + k * sr - 0.32;
      const [zc, zl] = span(Math.min(z0, z1), Math.max(z0, z1));
      B([cx, (top + bot) / 2, zc], [sx - 0.04, top - bot, zl + 0.01], { solid: false, col: k % 2 ? C_STEP : C_TRIM.map((v) => v + 8) });
    }
    // the low wall on the open side: 0.9 m over the slope
    const wx = open + (open < cx ? 0.13 : -0.13);
    const wallMid = (S.zLow + S.zHigh) / 2, wallMidY = (S.yLow + S.yHigh) / 2;
    B([wx, wallMidY + 0.3 * n[1], wallMid + 0.3 * n[2]], [0.26, 1.2, len], { pitch, yaw, col: C_IN, cam: false });
    return { a: a / DEG, cx };
  }
  const st1 = stair(S1, S1.x1), st2 = stair(S2, S2.x0);
  // rails round the gaps (wooden, cam: false), 1 m high
  const rail = (c, s) => B(c, s, { col: C_FRAME, lay: WOOD, cam: false });
  rail([S1.x1 + 0.08, F1 + 0.5, (GAP1[0] + GAP1[1]) / 2], [0.16, 1.0, GAP1[1] - GAP1[0]]);
  rail([(-I + S1.x1) / 2, F1 + 0.5, GAP1[1] + 0.08], [RW, 1.0, 0.16]);
  rail([S2.x0 - 0.08, F2 + 0.5, (GAP2[0] + GAP2[1]) / 2], [0.16, 1.0, GAP2[1] - GAP2[0]]);
  rail([(S2.x0 + I) / 2, F2 + 0.5, GAP2[0] - 0.08], [RW, 1.0, 0.16]);

  // ---------------------------------------------------------------- the shape
  const P = [], COL = [], LAY = [];
  let shade = 11;
  const jit = (col, amt) => { shade = (shade * 16807) % 2147483647; const j = (shade / 2147483647 - 0.5) * 2 * amt; return col.map((v) => Math.max(0, Math.min(255, v + j))); };
  for (const b of boxes) {
    if (!b.vis) continue;
    const cp = Math.cos(b.pitch * DEG), sp = Math.sin(b.pitch * DEG), cy = Math.cos(b.yaw * DEG), sy = Math.sin(b.yaw * DEG);
    // Rx(pitch) then Ry(yaw), as the physics turns a box (YXZ)
    const turn = ([x, y, z]) => { const y1 = y * cp - z * sp, z1 = y * sp + z * cp; return [x * cy + z1 * sy, y1, -x * sy + z1 * cy]; };
    const h = b.s.map((v) => v / 2);
    const corner = (i, j, k) => { const p = turn([i * h[0], j * h[1], k * h[2]]); return [p[0] + b.c[0], p[1] + b.c[1], p[2] + b.c[2]]; };
    const faces = [
      [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
      [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
      [[0, 0, 1], [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]]], [[0, 0, -1], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]],
    ];
    for (const [nl, q] of faces) {
      const nw = turn(nl);
      if (nw[1] < -0.9 && b.c[1] - b.s[1] / 2 < 0.05) continue;          // the bottom of something on the ground
      const v = q.map(([i, j, k]) => corner(i, j, k));
      // the inside faces of the walls in the inside colour; the floors' undersides darker
      const fc = (b.c[0] + nw[0] * 0.01) ** 2 + (b.c[2] + nw[2] * 0.01) ** 2;
      let col = b.col;
      if (b.inner && fc < b.c[0] ** 2 + b.c[2] ** 2 && Math.abs(nw[1]) < 0.5) col = b.inner;
      if (b.under && nw[1] < -0.5) col = b.under;
      const c = jit(col, b.lay === DARK ? 1 : 4);
      // facing out: the corners go round anticlockwise seen from outside
      const e1 = v[1].map((x, i) => x - v[0][i]), e2 = v[2].map((x, i) => x - v[0][i]);
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const order = cr[0] * nw[0] + cr[1] * nw[1] + cr[2] * nw[2] < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (let t = 0; t < 2; t++) {
        for (let m = 0; m < 3; m++) P.push(...v[order[t * 3 + m]]);
        COL.push(...c); LAY.push(b.lay);
      }
    }
  }
  const i16 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
  const u8 = (arr) => Buffer.from(Uint8Array.from(arr.map((v) => Math.max(0, Math.min(255, Math.round(v)))))).toString('base64');
  const template = { p: i16(P.map((v) => v * 1000)), c: u8(COL), m: u8(LAY), shadow: true };

  // ---------------------------------------------------------------- where things stand inside (x, z, y, turn)
  const props = [
    // the ground floor: stores in the corner under stair 1's top and along the right wall
    ['crate', -5.3, -5.4, 0.4, 0.3, 0.8], ['barrel', -4.2, -5.6, 0, 1.1], ['sack', -5.6, -4.3, 0, 2.0],
    ['crate', 4.9, -5.2, 0.4, 0.1, 0.8], ['crate', 4.9, -5.2, 1.2, 0.8, 0.7], ['barrel', 3.6, -5.5, 0, 0.4], ['barrel', 5.4, -3.6, 0, 2.2],
    ['hay', 5.4, 1.2, 0, Math.PI / 2], ['sack', 4.8, 2.8, 0, 0.7], ['sack', 5.3, 3.4, 0, 2.6],
    ['brazier', 1.8, -2.4, 0, 0], ['flame', 1.8, -2.4, 1.0, 0, 0.7],
    // the first floor: the garrison's room
    ['map_table', -0.6, 1.8, F1, 0.2], ['armour_stand', -1.6, 5.6, F1, Math.PI], ['armour_stand', 0.2, 5.6, F1, Math.PI],
    ['rack', 2.6, 5.75, F1, Math.PI], ['barrel', 3.4, 2.4, F1, 0.6], ['crate', 3.5, 3.6, F1 + 0.4, 1.0, 0.8],
    ['brazier', -2.6, -1.4, F1, 0], ['flame', -2.6, -1.4, F1 + 1.0, 0, 0.7],
    // the top: braziers at three corners (not where stair 2 comes up), the lord's banners at the back
    ['brazier', -5.4, -5.4, F2, 0], ['flame', -5.4, -5.4, F2 + 1.0, 0, 0.7], ['brazier', 5.4, -5.4, F2, 0], ['flame', 5.4, -5.4, F2 + 1.0, 0, 0.7],
    ['brazier', -5.4, 5.4, F2, 0], ['flame', -5.4, 5.4, F2 + 1.0, 0, 0.7],
  ];
  // the props' boxes (crates and barrels block you; low things do not)
  const SOLID = { crate: [1, 1, 1], barrel: [0.68, 0.9, 0.7], map_table: [1.65, 0.96, 0.9], armour_stand: [0.6, 1.8, 0.5], rack: [2.0, 1.95, 0.66], brazier: [0.8, 1.06, 0.8], hay: [1.1, 0.5, 0.62] };
  for (const [id, x, z, y, yaw, s = 1] of props) {
    const sz = SOLID[id];
    if (!sz || (id === 'crate' && y % F1 > 1)) continue;           // (a crate on another crate: the one under it does)
    const base = id === 'crate' ? y - 0.5 * s : y;                   // (a crate's middle is its place)
    B([x, base + sz[1] * s / 2, z], sz.map((v) => v * s), { yaw: yaw / DEG, vis: false, cam: false });
  }
  return {
    template, boxes: boxes.filter((b) => b.solid), props, tris: P.length / 9,
    // for the castle and the walk test: the floors, the stairs, where the lord and the chest stand
    F1, F2, O, I, door: [0, O], stair1: { ...S1, slope: st1.a, x: st1.cx }, stair2: { ...S2, slope: st2.a, x: st2.cx }, gap1: GAP1, gap2: GAP2,
    lord: [0, 0.8], chest: [0, -5.2], banners: [[-2.6, O + 0.06], [2.6, O + 0.06]],
  };
}

module.exports = { keep };
