// Round 26: shapes for the capitals (content/capitals26.js), made from boxes and tapered columns into kit templates
// (the same packing as data/world.json `kit`: positions in mm as int16, a colour per triangle, a texture layer per
// triangle; `glow: 'glyph'` draws it unlit, pulsing, in its own colours).
//   ship     a two-masted ship, 17 m long, for Tidemark's harbour
//   spire    an Ancient spire, 38 m tall, eight-sided, pale stone with violet bands (Brightwater)
//   spire_glow   the spire's bands and crown, glowing
//   ring     a ring of light, 10 m across, to hang in the air round the spire
//   throne   a stone throne on a stepped dais
//   lamp     a street lamp with a glowing head (the head: lamp_glow)
'use strict';

const DEG = Math.PI / 180;
const STONE = 6, WOOD = 7, DARK = 0, CLOTH = 2;

// Boxes: {c: [x, y, z], s: [sx, sy, sz], yaw, pitch, roll (degrees), col: [r, g, b], lay}. Columns: {col: true...}
function build(parts, { shadow = true, glow = null } = {}) {
  const P = [], C = [], L = [];
  let seed = 7;
  const jit = (c, a) => { seed = (seed * 16807) % 2147483647; const j = (seed / 2147483647 - 0.5) * 2 * a; return c.map((v) => Math.max(0, Math.min(255, v + j))); };
  const tri = (a, b, c, col, lay) => { P.push(...a, ...b, ...c); C.push(...col); L.push(lay); };
  for (const b of parts) {
    if (b.prism) { prism(b, tri, jit); continue; }
    const cy = Math.cos((b.yaw || 0) * DEG), sy = Math.sin((b.yaw || 0) * DEG);
    const cp = Math.cos((b.pitch || 0) * DEG), sp = Math.sin((b.pitch || 0) * DEG);
    const cr = Math.cos((b.roll || 0) * DEG), sr = Math.sin((b.roll || 0) * DEG);
    // roll (z), then pitch (x), then yaw (y): the physics' order
    const turn = ([x, y, z]) => {
      const x1 = x * cr - y * sr, y1 = x * sr + y * cr;
      const y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
      return [x1 * cy + z2 * sy, y2, -x1 * sy + z2 * cy];
    };
    const h = b.s.map((v) => v / 2);
    const corner = (i, j, k) => { const p = turn([i * h[0], j * h[1], k * h[2]]); return [p[0] + b.c[0], p[1] + b.c[1], p[2] + b.c[2]]; };
    const faces = [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],
      [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]],
      [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]];
    const normals = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    faces.forEach((q, f) => {
      if (b.noBottom && f === 3) return;
      const v = q.map(([i, j, k]) => corner(i, j, k)), n = turn(normals[f]);
      const col = jit(f === 2 && b.top ? b.top : b.col, glow ? 0 : 5);
      // outward: anticlockwise seen from outside
      const e1 = v[1].map((x, i) => x - v[0][i]), e2 = v[2].map((x, i) => x - v[0][i]);
      const cx = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (cx[0] * n[0] + cx[1] * n[1] + cx[2] * n[2] < 0) { tri(v[0], v[2], v[1], col, b.lay ?? STONE); tri(v[0], v[3], v[2], col, b.lay ?? STONE); }
      else { tri(v[0], v[1], v[2], col, b.lay ?? STONE); tri(v[0], v[2], v[3], col, b.lay ?? STONE); }
    });
  }
  const i16 = (a) => Buffer.from(new Int16Array(a.map((v) => Math.max(-32768, Math.min(32767, Math.round(v * 1000))))).buffer).toString('base64');
  const u8 = (a) => Buffer.from(Uint8Array.from(a.map((v) => Math.max(0, Math.min(255, Math.round(v)))))).toString('base64');
  const t = { p: i16(P), c: u8(C), m: u8(L), shadow };
  if (glow) t.glow = glow;
  return t;
}
// A tapered column: {prism: n sides, c: [x, y0, z] (its foot), h, r0 (radius at the foot), r1 (at the top), col, lay, cap}
function prism(b, tri, jit) {
  const n = b.prism, [x, y0, z] = b.c, y1 = y0 + b.h, a0 = (b.turn || 0) * DEG;
  const ring = (r, y) => Array.from({ length: n }, (_, i) => [x + Math.cos(a0 + (i / n) * 2 * Math.PI) * r, y, z + Math.sin(a0 + (i / n) * 2 * Math.PI) * r]);
  const lo = ring(b.r0, y0), hi = ring(b.r1, y1), lay = b.lay ?? STONE;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, col = jit(b.col, 4);
    tri(lo[i], hi[j], lo[j], col, lay); tri(lo[i], hi[i], hi[j], col, lay);        // the side (outward)
    if (b.cap !== false && b.r1 > 0.01) tri([x, y1, z], hi[j], hi[i], jit(b.top || b.col, 3), lay);   // the top
  }
}

const shapes = {
  ship() {
    const W = [96, 66, 40], W2 = [120, 84, 52], SAIL = [226, 214, 188], ROPE = [70, 52, 34];
    const parts = [];
    // the hull: a keel box, two sides leaning out, a tapered bow and stern
    parts.push({ c: [0, 0.9, 0], s: [3.6, 1.8, 12], col: W, top: W2, lay: WOOD });
    for (const s of [-1, 1]) parts.push({ c: [s * 2.0, 1.55, 0], s: [0.3, 1.9, 12.4], roll: -s * 12, col: W, lay: WOOD });
    parts.push({ c: [0, 1.0, 7.1], s: [2.6, 2.0, 2.8], yaw: 45, col: W, top: W2, lay: WOOD });          // bow
    parts.push({ c: [0, 1.6, 8.6], s: [0.35, 0.35, 2.6], pitch: -22, col: W, lay: WOOD });              // the bowsprit
    parts.push({ c: [0, 1.6, -6.6], s: [4.0, 2.8, 2.4], col: W, top: W2, lay: WOOD });                 // the stern castle
    parts.push({ c: [0, 1.85, 0], s: [3.9, 0.12, 12.2], col: W2, lay: WOOD });                         // the deck
    // two masts with their yards and sails, a flag
    for (const [z, h] of [[2.2, 11], [-2.6, 9]]) {
      parts.push({ prism: 6, c: [0, 1.8, z], h, r0: 0.2, r1: 0.12, col: W, lay: WOOD });
      parts.push({ c: [0, 1.8 + h * 0.82, z], s: [5.6, 0.2, 0.2], col: W, lay: WOOD });
      parts.push({ c: [0, 1.8 + h * 0.48, z], s: [6.2, 0.2, 0.2], col: W, lay: WOOD });
      parts.push({ c: [0, 1.8 + h * 0.65, z + 0.25], s: [5.2, h * 0.32, 0.08], col: SAIL, lay: CLOTH });
    }
    parts.push({ c: [0, 1.85 + 11.4, 2.2], s: [0.05, 0.7, 1.2], col: [60, 92, 150], lay: CLOTH });
    // rails
    for (const s of [-1, 1]) parts.push({ c: [s * 1.95, 2.25, 0], s: [0.12, 0.5, 11.8], col: ROPE, lay: WOOD });
    return build(parts);
  },
  spire() {
    const ST = [214, 206, 196], ST2 = [190, 182, 176], parts = [];
    parts.push({ prism: 8, c: [0, -0.5, 0], h: 2.5, r0: 7.5, r1: 7.0, col: ST2, top: ST2, turn: 22.5 });        // the plinth
    parts.push({ prism: 8, c: [0, 2.0, 0], h: 1.2, r0: 6.0, r1: 5.6, col: ST, turn: 22.5 });                    // a step
    parts.push({ prism: 8, c: [0, 3.2, 0], h: 14, r0: 4.2, r1: 3.2, col: ST, turn: 22.5 });
    parts.push({ prism: 8, c: [0, 17.2, 0], h: 1.0, r0: 3.9, r1: 3.6, col: ST2, turn: 22.5 });
    parts.push({ prism: 8, c: [0, 18.2, 0], h: 12, r0: 3.1, r1: 1.9, col: ST, turn: 22.5 });
    parts.push({ prism: 8, c: [0, 30.2, 0], h: 0.8, r0: 2.4, r1: 2.2, col: ST2, turn: 22.5 });
    parts.push({ prism: 8, c: [0, 31.0, 0], h: 7, r0: 1.7, r1: 0.05, col: ST, turn: 22.5 });
    // four buttresses
    for (let k = 0; k < 4; k++) {
      const a = k * 90 + 45;
      parts.push({ c: [Math.sin(a * DEG) * 5.2, 4.5, Math.cos(a * DEG) * 5.2], s: [1.4, 9, 2.6], yaw: a, pitch: 0, roll: 0, col: ST2 });
    }
    return build(parts);
  },
  spire_glow() {
    const V = [196, 132, 255], V2 = [232, 196, 255], parts = [];
    for (const [y, r] of [[6.0, 4.08], [11.0, 3.72], [21.5, 2.78], [26.5, 2.3]]) parts.push({ prism: 8, c: [0, y, 0], h: 0.45, r0: r + 0.04, r1: r - 0.01, col: V, cap: false, turn: 22.5 });
    parts.push({ prism: 6, c: [0, 37.2, 0], h: 3.4, r0: 0.75, r1: 0.02, col: V2 });                                 // the crown's crystal
    parts.push({ prism: 6, c: [0, 35.8, 0], h: 1.4, r0: 0.02, r1: 0.75, col: V, cap: false });
    // the door: a tall glowing arch shape on one face
    parts.push({ c: [0, 5.6, 4.08], s: [1.8, 4.6, 0.12], col: V2 });
    return build(parts, { shadow: false, glow: 'glyph' });
  },
  ring() {
    const V = [180, 120, 255], parts = [];
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * 360;
      parts.push({ c: [Math.sin(a * DEG) * 5, 0, Math.cos(a * DEG) * 5], s: [1.62, 0.18, 0.3], yaw: a + 90, col: V });
    }
    return build(parts, { shadow: false, glow: 'glyph' });
  },
  throne() {
    const ST = [176, 168, 154], GOLD = [196, 160, 80], RED = [128, 34, 30], parts = [];
    parts.push({ c: [0, 0.2, 0], s: [5.2, 0.4, 4.0], col: ST });
    parts.push({ c: [0, 0.6, -0.3], s: [4.0, 0.4, 3.0], col: ST });
    parts.push({ c: [0, 1.0, -0.6], s: [2.8, 0.4, 2.0], col: ST });
    parts.push({ c: [0, 1.0, 1.2], s: [1.6, 0.42, 1.8], col: RED, lay: CLOTH });                    // a runner down the steps
    parts.push({ c: [0, 1.55, -0.9], s: [1.3, 0.7, 1.0], col: ST, top: RED });                       // the seat
    parts.push({ c: [0, 2.6, -1.35], s: [1.4, 2.4, 0.25], col: ST });                                 // its back
    parts.push({ c: [0, 3.95, -1.35], s: [0.9, 0.5, 0.26], col: GOLD });
    for (const s of [-1, 1]) parts.push({ c: [s * 0.72, 1.95, -0.9], s: [0.18, 0.5, 1.0], col: GOLD });
    return build(parts);
  },
  lamp() {
    const IRON = [52, 50, 48], parts = [];
    parts.push({ c: [0, 1.6, 0], s: [0.14, 3.2, 0.14], col: IRON, lay: DARK });
    parts.push({ c: [0, 0.15, 0], s: [0.4, 0.3, 0.4], col: IRON, lay: DARK });
    parts.push({ c: [0, 3.25, 0], s: [0.46, 0.08, 0.46], col: IRON, lay: DARK });
    parts.push({ c: [0, 3.82, 0], s: [0.5, 0.08, 0.5], col: IRON, lay: DARK });
    return build(parts, { shadow: false });
  },
  carpet() { return build([{ c: [0, 0.02, 0], s: [1, 0.04, 1], col: [146, 36, 34], top: [156, 42, 38], lay: CLOTH, noBottom: true }, { c: [0, 0.025, 0], s: [0.82, 0.042, 0.94], col: [196, 160, 80], lay: CLOTH, noBottom: true }], { shadow: false }); },
  lamp_glow() { return build([{ c: [0, 3.55, 0], s: [0.34, 0.48, 0.34], col: [255, 214, 140] }], { shadow: false, glow: 'glyph' }); },
};

module.exports = { build, shapes };
