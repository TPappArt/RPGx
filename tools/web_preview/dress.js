// RPGx Lab: what people wear over the tight clothes (round 42, owner's Wakelanders board: heavy shapes, layers, straps,
// big buckles, pouches, torn cloth, thick boots and bracers, all in flat facets).
//
// armour.js makes shells that follow the body; this adds the loose and the thick: cowls and hoods, layered shoulder
// plates, a wide belt with its buckle and pouches, a strap across the chest, strips and tabards, long coats, bracers,
// boot cuffs and soles, a breastplate, knee plates. Everything is laid round the body's own outline, so it fits all ten
// bodies, and is carried by the same joints, so it moves with them.
//
// dress(base, armour, sets) -> { pos, col (linear), sk, sw } (non-indexed: 3 corners per triangle). Our own designs.
(function (root) {
  'use strict';
  const AR = root.RPGxArmour || require('./armour.js');
  const lin = (c) => c.map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const ACCENTS = [[0.62, 0.20, 0.15], [0.16, 0.40, 0.42], [0.72, 0.50, 0.18], [0.30, 0.42, 0.20], [0.42, 0.24, 0.42], [0.20, 0.30, 0.50]].map(lin);
  const HIDE = lin([0.45, 0.27, 0.15]), HIDE_D = lin([0.25, 0.15, 0.09]), STEEL = lin([0.70, 0.72, 0.76]), STEEL_D = lin([0.36, 0.38, 0.43]),
    BRASS = lin([0.86, 0.64, 0.28]), BONE = lin([0.86, 0.79, 0.62]), CLOTH = lin([0.66, 0.58, 0.42]), SOLE = lin([0.16, 0.10, 0.07]);
  const TAU = Math.PI * 2;

  function dress(base, armour, sets) {
    const out = { pos: [], col: [], sk: [], sw: [] };
    const D = AR.decode(base), { V, SK, SW, J } = D, s = base.height / 1.83, id = (n) => J[n][3];
    const setOf = (slot) => armour[slot] && sets[armour[slot]];
    const kindOf = (slot) => { const S = setOf(slot), k = armour[slot] || ''; return !S ? null : S.plain ? 'plain' : /steel/.test(k) ? 'steel' : /iron/.test(k) ? 'iron' : /cloth/.test(k) ? 'cloth' : /leather/.test(k) ? 'leather' : S.thickness > 0.018 ? 'steel' : S.thickness > 0.013 ? 'iron' : 'leather'; };
    let seed = [...JSON.stringify(armour) + base.name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const pick = seed, rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return (seed >>> 8) % 1000 / 1000; };
    const accent = armour.accent ? lin(armour.accent.map((x) => Math.min(1, x * 1.35 + 0.03))) : ACCENTS[pick % ACCENTS.length];

    // ---- drawing: a triangle, its facet a shade of its own
    const corner = (p, c, w) => {
      out.pos.push(p[0], p[1], p[2]); out.col.push(c[0], c[1], c[2]);
      const ks = Object.keys(w); let sum = 0; for (const k of ks) sum += w[k];
      for (let i = 0; i < 4; i++) { out.sk.push(ks[i] !== undefined ? id(ks[i]) : 0); out.sw.push(ks[i] !== undefined ? w[ks[i]] / sum : 0); }
    };
    const tri = (a, b, c, col, wa, wb, wc) => { const k = mul(col, 0.84 + 0.3 * rnd()); corner(a, k, wa); corner(b, k, wb || wa); corner(c, k, wc || wa); };
    const quad = (a, b, c, d, col, w, wt) => { tri(a, b, c, col, w, w, wt || w); tri(a, c, d, col, w, wt || w, wt || w); };   // (d, c the far edge: weights wt)

    // ---- the body's outline: at height y, seen from the joints given: how far it reaches in each of N directions
    const major = new Uint8Array(V.length / 3);
    for (let i = 0; i < major.length; i++) { let b = 0; for (let q = 1; q < 4; q++) if (SW[i * 4 + q] > SW[i * 4 + b]) b = q; major[i] = SK[i * 4 + b]; }
    const rings = new Map();
    function ring(joints, y, N, near = 0.03, xl = 9) {
      const key = joints.join() + '|' + y.toFixed(3) + '|' + N + '|' + xl;
      if (rings.has(key)) return rings.get(key);
      const ids = joints.map(id); let pts = [];
      for (let t = 0; t < 6 && pts.length < 6; t++, near *= 1.6) { pts = []; for (let i = 0; i < major.length; i++) if (Math.abs(V[i * 3 + 1] - y) < near && Math.abs(V[i * 3]) < xl && ids.includes(major[i])) pts.push([V[i * 3], V[i * 3 + 2]]); }
      let r = null;
      if (pts.length) {
        let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rx = Math.max(0.03, (x1 - x0) / 2), rz = Math.max(0.03, (z1 - z0) / 2), R = [];
        for (let k = 0; k < N; k++) { const a = k / N * TAU, X = Math.sin(a) / rx, Z = Math.cos(a) / rz; R.push(1 / Math.pow(Math.pow(Math.abs(X), 2.4) + Math.pow(Math.abs(Z), 2.4), 1 / 2.4)); }
        r = { cx, cz, rx, rz, R };
      }
      rings.set(key, r); return r;
    }
    const at = (r, a, y, add) => { const X = Math.sin(a) / r.rx, Z = Math.cos(a) / r.rz, R = 1 / Math.pow(Math.pow(Math.abs(X), 2.4) + Math.pow(Math.abs(Z), 2.4), 1 / 2.4) + add; return [r.cx + Math.sin(a) * R, y, r.cz + Math.cos(a) * R]; };
    // A tube of facets: rows [y, how far out, colour, weights], from the bottom up; closed lips top and bottom. `skip(k)`
    // leaves facets out (an open front), `both` draws the inside too.
    function tube(joints, rows, N, o = {}) {
      const P = rows.map(([y, add]) => { const r = ring(joints, o.ringY !== undefined ? o.ringY : y, N); if (!r) return null; return Array.from({ length: N }, (_, k) => at(r, (k + (o.twist || 0)) / N * TAU, y + (o.wave ? o.wave(k, y) : 0), add)); });
      if (P.some((p) => !p)) return;
      for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < N; k++) {
        if (o.skip && o.skip(k, i)) continue;
        const k2 = (k + 1) % N, w0 = rows[i][3], w1 = rows[i + 1][3], f = (w, q) => (typeof w === 'function' ? w((q + (o.twist || 0)) / N * TAU) : w);
        const c = typeof rows[i][2] === 'function' ? rows[i][2](k) : rows[i][2], A = P[i][k], B = P[i][k2], C = P[i + 1][k2], E = P[i + 1][k];
        tri(A, B, C, c, f(w0, k), f(w0, k2), f(w1, k2)); tri(A, C, E, c, f(w0, k), f(w1, k2), f(w1, k));
        if (o.both) { const d = mul(c, 0.42); tri(A, C, B, d, f(w0, k), f(w1, k2), f(w0, k2)); tri(A, E, C, d, f(w0, k), f(w1, k), f(w1, k2)); }
      }
    }
    // A block standing on the surface: centre, right and up axes and the way out, wide at the foot, cut in at the front.
    function block(c, right, up, outw, w, h, d, col, wt, cut = 0.72, side) {
      const p = (x, y, z) => [0, 1, 2].map((i) => c[i] + right[i] * x + up[i] * y + outw[i] * z), k = cut;
      const a = [p(-w, -h, 0), p(w, -h, 0), p(w, h, 0), p(-w, h, 0)], b = [p(-w * k, -h * k, d), p(w * k, -h * k, d), p(w * k, h * k, d), p(-w * k, h * k, d)], sc = side || mul(col, 0.72);
      quad(b[0], b[1], b[2], b[3], col, wt);
      for (let i = 0; i < 4; i++) quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], i === 2 ? mul(sc, 1.35) : i === 0 ? mul(sc, 0.7) : sc, wt);
    }
    const facing = (a) => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
    function gem(c, a, r, col, wt) {
      const [R, U, O] = facing(a), p = (x, y, z) => [0, 1, 2].map((i) => c[i] + R[i] * x + U[i] * y + O[i] * z), tip = p(0, 0, r * 0.55), q = [p(0, -r * 1.25, 0), p(r, 0, 0), p(0, r * 1.25, 0), p(-r, 0, 0)];
      for (let i = 0; i < 4; i++) tri(q[i], q[(i + 1) % 4], tip, mul(col, i === 2 || i === 3 ? 1.5 : 0.95), wt);
    }
    // a buckle: a frame of four blocks and its tongue, or a solid boss with a stone
    function buckle(c, a, w, h, col, wt, stone) {
      const [R, U, O] = facing(a), off = (x, y) => [0, 1, 2].map((i) => c[i] + R[i] * x + U[i] * y);
      if (stone) { block(c, R, U, O, w, h, 0.022 * s, col, wt, 0.7); gem([0, 1, 2].map((i) => c[i] + O[i] * 0.02 * s), a, h * 0.55, stone, wt); return; }
      const b = 0.011 * s;
      block(off(-w + b, 0), R, U, O, b, h, 0.018 * s, col, wt, 0.75); block(off(w - b, 0), R, U, O, b, h, 0.018 * s, col, wt, 0.75);
      block(off(0, h - b), R, U, O, w - b * 2, b, 0.018 * s, col, wt, 0.8); block(off(0, -h + b), R, U, O, w - b * 2, b, 0.018 * s, col, wt, 0.8);
      block(off(w * 0.15, 0), R, U, O, w * 0.8, b * 0.6, 0.02 * s, mul(col, 1.1), wt, 0.8);
    }

    const kc = kindOf('chest'), kh = kindOf('helmet'), kg = kindOf('gloves'), kl = kindOf('legs'), kb = kindOf('boots');
    const col = (slot, n) => lin((setOf(slot).colors || {})[n] || [0.5, 0.45, 0.4]), t = (slot) => (setOf(slot) ? setOf(slot).thickness : 0.006);
    const hipY = J.Hips[1], spineY = J.Spine[1], neckY = J.Neck[1], shY = (J.ShoulderL[1] + J.ShoulderR[1]) / 2, kneeY = J.KneeL[1], footY = J.FootL[1];
    const TORSO = ['Hips', 'Spine', 'HipL', 'HipR'], H = { Hips: 1 }, S1 = { Spine: 1 };
    const thigh = (k) => (a) => { const x = Math.sin(a); return Math.abs(x) < 0.22 ? { Hips: 1 - k * 0.6, HipL: k * 0.3, HipR: k * 0.3 } : { Hips: 1 - k, [x > 0 ? 'HipL' : 'HipR']: k }; };
    // the waist, with the arms (which hang beside it) left out
    const beltLo = hipY + 0.055 * s, beltHi = hipY + 0.135 * s, waist = ring(TORSO, (beltLo + beltHi) / 2, 12), seat = (() => { let m = null; for (const y of [hipY + 0.03, hipY - 0.04, hipY - 0.1]) { const q = ring(TORSO, y * 1, 12); if (q) m = m ? { x0: Math.min(m.x0, q.cx - q.rx), x1: Math.max(m.x1, q.cx + q.rx), z0: Math.min(m.z0, q.cz - q.rz), z1: Math.max(m.z1, q.cz + q.rz) } : { x0: q.cx - q.rx, x1: q.cx + q.rx, z0: q.cz - q.rz, z1: q.cz + q.rz }; } return m ? { cx: (m.x0 + m.x1) / 2, cz: (m.z0 + m.z1) / 2, rx: (m.x1 - m.x0) / 2, rz: (m.z1 - m.z0) / 2 } : waist; })();

    if (kc && waist) {
      const heavy = kc === 'steel' || kc === 'iron', T = t('chest'), B0 = T + 0.02 * s, base1 = mul(col('chest', 'base'), heavy ? (kc === 'steel' ? 0.62 : 0.85) : 1), dark = col('chest', 'dark'), trim = col('chest', 'trim');
      const leatherC = kc === 'cloth' ? mix(base1, HIDE_D, 0.4) : HIDE, metal = kc === 'cloth' ? BRASS : kc === 'steel' ? BRASS : kc === 'iron' ? STEEL : pick % 2 ? STEEL : BRASS;
      // ---- under the belt: strips, a tabard, or a long coat
      const strips = (n, from, to, len, c, flare, tatter, wide = 0.95) => {
        for (let k = 0; k < n; k++) {
          const a0 = from + (to - from) * k / n, a1 = a0 + (to - from) / n * wide, L = len * (1 - tatter * rnd()), y0 = beltLo + 0.03 * s, y1 = y0 - L, cc = typeof c === 'function' ? c(k) : c, w = thigh(0.55), jag = 0.045 * s * tatter * 2;
          const A = at(waist, a0, y0, B0), B = at(waist, a1, y0, B0), M0 = at(seat, a0, y0 - L * 0.4, B0 + flare * 0.3), M1 = at(seat, a1, y0 - L * 0.4, B0 + flare * 0.3), C = at(seat, a1, y1 + jag * rnd(), B0 + flare * 0.8), E = at(seat, a0, y1 + jag * rnd(), B0 + flare * 0.8), P = at(seat, (a0 + a1) / 2, y1 - jag * 0.8, B0 + flare * 0.8);
          const dk = mul(cc, 0.4), wa = w(a0), wb = w(a1);
          quad(M0, M1, B, A, cc, wa, H); quad(E, C, M1, M0, mul(cc, 0.86), wa); tri(E, P, C, mul(cc, 0.8), wa, wa, wb);
          quad(M1, M0, A, B, dk, wa, H); quad(C, E, M0, M1, dk, wa); tri(P, E, C, dk, wa);
        }
      };
      const tabard = (a, w, len, c, edge) => {
        const y0 = beltLo + 0.03 * s, y1 = y0 - len, f = 0.05 * s, z = 0.012 * s, W = { Hips: 0.7, HipL: 0.15, HipR: 0.15 };
        const p = (x, y, add) => { const v = Math.min(1, Math.max(0, (y0 - y) / (len * 0.4))), q1 = at(waist, a, y, B0 + add), q2 = at(seat, a, y, B0 + add * 0.8), q = q1.map((u, i) => u + (q2[i] - u) * v), [R] = facing(a); return [q[0] + R[0] * x, y, q[2] + R[2] * x]; };
        const e = 0.014 * s, tip = p(0, y1 - w * 0.55, f + z);
        quad(p(-w, y1, f + z), p(w, y1, f + z), p(w * 0.92, y0, z), p(-w * 0.92, y0, z), edge, W, H); tri(p(-w, y1, f + z), tip, p(w, y1, f + z), edge, W);
        const z2 = z + 0.006 * s; quad(p(-w + e, y1, f + z2), p(w - e, y1, f + z2), p(w * 0.92 - e, y0, z2), p(-w * 0.92 + e, y0, z2), c, W, H);
        tri(p(-w + e, y1, f + z2), p(0, y1 - w * 0.55 + e * 1.4, f + z2), p(w - e, y1, f + z2), mul(c, 0.85), W);
        const dk = mul(c, 0.35); quad(p(w, y1, f + z), p(-w, y1, f + z), p(-w * 0.92, y0, z), p(w * 0.92, y0, z), dk, W, H); tri(p(w, y1, f + z), tip, p(-w, y1, f + z), dk, W);
      };
      if (kc === 'cloth') {
        // a long coat, open in front, its hem and edges trimmed
        const N = 14, edge = (k) => k === 0 || k === N - 2, open = (k) => k === N - 1, low = kneeY - 0.12 * s, w1 = thigh(0.45), w2 = (a) => { const x = Math.sin(a), sd = x > 0 ? 'L' : 'R'; return Math.abs(x) < 0.3 ? { Hips: 0.5, HipL: 0.25, HipR: 0.25 } : { Hips: 0.35, ['Hip' + sd]: 0.45, ['Knee' + sd]: 0.2 }; };
        tube(TORSO, [[low, B0 + 0.125 * s, trim, w2], [low + 0.06 * s, B0 + 0.115 * s, (k) => (edge(k) ? trim : k % 3 ? base1 : mul(base1, 0.86)), w2], [(low + beltLo) / 2, B0 + 0.07 * s, (k) => (edge(k) ? trim : base1), w1], [beltLo - 0.09 * s, B0 + 0.045 * s, (k) => (edge(k) ? trim : base1), w1], [beltLo + 0.02 * s, B0, base1, H]], N, { ringY: beltLo, twist: 0.5, skip: open, both: true });
        tabard(0, 0.075 * s, 0.34 * s, accent, trim);
      } else if (kc === 'steel') {
        strips(5, 0.5, TAU - 0.5, 0.27 * s, mul(dark, 0.7), 0.06 * s, 0.1, 0.99);
        tabard(0, 0.095 * s, 0.33 * s, accent, trim); tabard(Math.PI, 0.105 * s, 0.33 * s, accent, trim);
        for (const a of [0.95, -0.95, 2.1, -2.1]) for (const [dy, dz, k] of [[-0.075, 0.03, 0.9], [-0.005, 0.018, 1]]) {
          const c = at(seat, a, beltLo + dy * s, B0 + dz * s), [R, U, O] = facing(a), w = { Hips: 0.5, [Math.sin(a) > 0 ? 'HipL' : 'HipR']: 0.5 };
          block(c, R, [O[0] * -0.28, 1, O[2] * -0.28], O, 0.082 * s * k, 0.055 * s, 0.018 * s, mix(base1, STEEL_D, dy < -0.05 ? 0.35 : 0), w, 0.8, trim);
        }
      } else if (kc === 'iron') {
        strips(9, 0.38, TAU - 0.38, 0.27 * s, (k) => (k % 2 ? HIDE : mul(HIDE, 0.72)), 0.055 * s, 0.18); tabard(0, 0.085 * s, 0.31 * s, mul(accent, 0.85), HIDE_D);
      } else {
        const c = kc === 'plain' ? base1 : CLOTH;
        strips(kc === 'plain' ? 8 : 10, 0.1, TAU + 0.1, (kc === 'plain' ? 0.27 : 0.25) * s, (k) => mul(c, k % 2 ? 1 : 0.78), 0.055 * s, kc === 'plain' ? 0.16 : 0.4);
        if (kc === 'leather') strips(4, 0.75, TAU - 0.75, 0.17 * s, HIDE, 0.07 * s, 0.25, 0.9);
      }
      // ---- the belt, its buckle, what hangs from it
      tube(TORSO, [[beltLo - 0.006 * s, B0 - 0.01 * s, mul(leatherC, 0.6), H], [beltLo, B0 + 0.016 * s, leatherC, H], [beltHi, B0 + 0.014 * s, mul(leatherC, 1.25), H], [beltHi + 0.006 * s, B0 - 0.016 * s, leatherC, H]], 12, { ringY: (beltLo + beltHi) / 2 });
      const mid = (beltLo + beltHi) / 2, front = (a, add, y = mid) => at(waist, a, y, B0 + add * s);
      buckle(front(0, 0.012), 0, 0.06 * s, 0.05 * s, metal, H, kc === 'steel' || kc === 'cloth' ? lin([0.25, 0.7, 0.95]) : null);
      const pouch = (a, w, h) => { const c = front(a, 0.012, mid - h * 0.75), [R, U, O] = facing(a), j = { Hips: 0.75, [Math.sin(a) > 0 ? 'HipL' : 'HipR']: 0.25 }; block(c, R, U, O, w, h, 0.05 * s, HIDE, j, 0.86); block([c[0] + O[0] * 0.012 * s, c[1] + h * 0.55, c[2] + O[2] * 0.012 * s], R, U, O, w * 1.08, h * 0.5, 0.048 * s, mul(HIDE, 1.45), j, 0.86); block([c[0] + O[0] * 0.058 * s, c[1] + h * 0.22, c[2] + O[2] * 0.058 * s], R, U, O, w * 0.2, h * 0.2, 0.008 * s, metal, j); };
      if (kc !== 'cloth') { pouch(0.98, 0.046 * s, 0.05 * s); if (!heavy) pouch(-1.0, 0.038 * s, 0.042 * s); if (pick % 3 === 0 && !heavy) pouch(2.4, 0.06 * s, 0.05 * s); }
      else { const c = front(-1.05, 0.03, mid - 0.09 * s), [R, U, O] = facing(-1.05), j = { Hips: 0.75, HipR: 0.25 }; block(c, R, U, O, 0.052 * s, 0.07 * s, 0.035 * s, accent, j, 0.96, BONE); buckle([c[0] + O[0] * 0.034 * s, c[1], c[2] + O[2] * 0.034 * s], -1.05, 0.016 * s, 0.022 * s, BRASS, j, null); }

      // ---- the chest
      const half0 = Math.abs(J.ShoulderL[0] - J.ShoulderR[0]) / 2, CH = ['Spine', 'Neck', 'ShoulderL', 'ShoulderR'], chest = (y) => ring(CH, y, 16, 0.03, half0 * 0.82), half = Math.abs(J.ShoulderL[0] - J.ShoulderR[0]) / 2;
      const surf = (x, y, sign, add) => { const r = chest(y); if (!r) return [x, y, 0]; const u = Math.min(0.97, Math.abs(x - r.cx) / Math.max(r.rx, half * 0.8)); return [x, y, r.cz + sign * (r.rz * Math.pow(1 - Math.pow(u, 2.4), 1 / 2.4) + add)]; };
      if (heavy) {
        // a breastplate: it stands out to a ridge down the middle
        const top = shY + 0.045 * s, bot = beltHi + 0.03 * s, X = [-0.86, -0.5, 0, 0.5, 0.86], Y = [0, 0.38, 0.74, 1], ridge = [0.03, 0.046, 0.085, 0.046, 0.03];
        for (const sg of [1, -1]) {
          const P = Y.map((v) => X.map((u, i) => surf(u * half * (0.78 + 0.22 * Math.sin(v * Math.PI * 0.8)), bot + (top - bot) * v - (sg > 0 && i === 2 && v === 1 ? 0.035 * s : 0), sg, T + (sg > 0 ? ridge[i] : 0.034) * s * (v === 1 ? 0.45 : v === 0 ? 0.6 : 1))));
          for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const q = [P[r][i], P[r][i + 1], P[r + 1][i + 1], P[r + 1][i]]; if (sg < 0) q.reverse(); quad(q[0], q[1], q[2], q[3], r === 0 ? mix(base1, dark, 0.7) : r === 2 ? mul(base1, 1.12) : base1, S1); }
          for (let i = 0; i < 4; i++) for (const r of [0, 3]) { const a = P[r][i], b = P[r][i + 1], up = (p, d, z) => [p[0], p[1] + d * s, p[2] + sg * z * s], q = [up(a, -0.012, 0.012), up(b, -0.012, 0.012), up(b, 0.014, 0.012), up(a, 0.014, 0.012)]; if (sg < 0) q.reverse(); quad(q[0], q[1], q[2], q[3], trim, S1); }
        }
        if (kc === 'steel') { const c = surf(0, bot + (top - bot) * 0.62, 1, T + 0.078 * s); block([c[0], c[1], c[2] - 0.012 * s], ...facing(0), 0.045 * s, 0.052 * s, 0.02 * s, trim, S1, 0.6); gem([c[0], c[1], c[2] + 0.006 * s], 0, 0.03 * s, lin([0.25, 0.7, 0.95]), S1); }
      } else if (kc !== 'cloth') {
        // a broad strap from the left shoulder to the right hip, front and back, with its own buckle
        const n = 6, w = 0.034 * s, c = kc === 'plain' ? mul(HIDE, 0.9) : HIDE_D, add = T + 0.02 * s;
        if (kc === 'leather' || pick % 2 === 0) {
          for (const sg of [1, -1]) {
            const P = []; for (let i = 0; i <= n; i++) { const v = i / n, x = half * (0.62 - 1.2 * v), y = shY + 0.06 * s + (beltHi - shY - 0.07 * s) * v; P.push([surf(x - w * 0.75, y - w * 0.55, sg, add), surf(x + w * 0.75, y + w * 0.55, sg, add)]); }
            for (let i = 0; i < n; i++) { const q = [P[i + 1][0], P[i + 1][1], P[i][1], P[i][0]]; if (sg < 0) q.reverse(); quad(q[0], q[1], q[2], q[3], i % 2 ? c : mul(c, 1.3), S1); }
          }
          const v = 0.42, m = surf(half * (0.62 - 1.2 * v), shY + 0.06 * s + (beltHi - shY - 0.07 * s) * v, 1, add); buckle(m, 0.12, 0.036 * s, 0.036 * s, metal, S1, null);
        }
        if (kc === 'leather') for (const [y0, k] of [[beltHi + 0.05 * s, 1], [beltHi + 0.13 * s, 0.8]]) tube(['Spine', 'Neck'], [[y0, T + 0.004 * s, mul(HIDE, 0.8 * k), S1], [y0 + 0.012 * s, T + 0.022 * s, mul(HIDE, 1.25 * k), S1], [y0 + 0.055 * s, T + 0.016 * s, mul(HIDE, k), S1], [y0 + 0.075 * s, T, HIDE_D, S1]], 12);
      }

      // ---- the shoulders: plates in layers, each with a lighter lip
      const plates = (side, layers, r0, c1, lip, spikes) => {
        const sh = J['Shoulder' + side], sg = side === 'L' ? 1 : -1, W = { ['Shoulder' + side]: 0.62, Spine: 0.38 }, N = 8;
        for (let i = layers - 1; i >= 0; i--) {
          const r = r0 * (1 - 0.07 * i), c = [sh[0] + sg * (0.012 + 0.022 * i) * s, sh[1] + (0.012 - 0.062 * i) * s, sh[2]], tilt = sg * -(0.32 + 0.16 * i), cs = Math.cos(tilt), sn = Math.sin(tilt);
          const p = (k, e, g = 0) => { const a = k / N * TAU + 0.39, x = Math.sin(a) * Math.cos(e) * (r + g), z = Math.cos(a) * Math.cos(e) * (r * 1.12 + g), y = Math.sin(e) * r * 0.82; return [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs, c[2] + z]; };
          const cc = i % 2 ? mul(c1, 0.8) : c1;
          for (let k = 0; k < N; k++) {
            quad(p(k, -0.16, 0.012 * s), p(k + 1, -0.16, 0.012 * s), p(k + 1, 0.1, 0.014 * s), p(k, 0.1, 0.014 * s), lip, W); quad(p(k, 0.1, 0.014 * s), p(k + 1, 0.1, 0.014 * s), p(k + 1, 0.14), p(k, 0.14), mul(lip, 1.2), W);
            if (i === 0) { quad(p(k, 0.14), p(k + 1, 0.14), p(k + 1, 0.85), p(k, 0.85), cc, W); tri(p(k, 0.85), p(k + 1, 0.85), p(0, Math.PI / 2), mul(cc, 1.12), W); } else quad(p(k, 0.14), p(k + 1, 0.14), p(k + 1, 0.6), p(k, 0.6), cc, W);
          }
          if (spikes && i === 0) for (const k of sg > 0 ? [0.4, 1.5, 2.6] : [4.4, 5.5, 6.6]) { const o = p(k, 0.5), u = p(k, 0.5, 0.09 * s), q = [p(k - 0.25, 0.35), p(k + 0.25, 0.35), p(k, 0.75)]; u[1] += 0.03 * s; for (let e = 0; e < 3; e++) tri(q[e], q[(e + 1) % 3], u, BONE, W); void o; }
        }
      };
      if (kc === 'steel') for (const sd of ['L', 'R']) plates(sd, 3, 0.152 * s, base1, trim, false);
      else if (kc === 'iron') { plates('L', 3, 0.146 * s, base1, STEEL_D, pick % 2 === 0); plates('R', 2, 0.136 * s, mix(base1, HIDE, 0.25), HIDE_D, false); }
      else if (kc === 'leather') { plates('L', 3, 0.132 * s, HIDE, mul(HIDE, 1.6), pick % 5 === 0); plates('R', 2, 0.124 * s, mul(HIDE, 0.85), mul(HIDE, 1.45), false); }
      // ---- round the neck: a gorget, a caped collar with its hood down, or a wound cowl with a tail
      const NK = ['Neck', 'Spine', 'Head'], NW = { Spine: 0.55, Neck: 0.45 }, neck = ring(NK, neckY + 0.02 * s, 12);
      const cowl = (c, big, tail) => {
        const g = 0.032 * s * big, wave = (k) => 0.024 * s * Math.cos(k / 12 * TAU + Math.PI) + (k % 2 ? 0.006 : -0.004) * s;
        tube(NK, [[neckY - 0.13 * s, g * 2.3, mul(c, 0.6), S1], [neckY - 0.085 * s, g * 2.9, mul(c, 1.05), S1], [neckY - 0.045 * s, g * 2.25, mul(c, 0.62), S1], [neckY - 0.03 * s, g * 2.05, mul(c, 1.15), S1], [neckY + 0.006 * s, g * 1.0, mul(c, 0.8), S1], [neckY - 0.002 * s, 0.002, mul(c, 0.45), S1]], 12, { ringY: neckY + 0.02 * s, wave });
        if (tail && neck) { const a = 0.55, p = at(neck, a, neckY - 0.1 * s, g * 2.7), W = 0.045 * s, L = (0.16 + 0.1 * rnd()) * s, q = [[p[0] - W, p[1], p[2]], [p[0] + W, p[1], p[2] - 0.012 * s], [p[0] + W * 1.25, p[1] - L, p[2] + 0.035 * s], [p[0], p[1] - L - 0.05 * s, p[2] + 0.04 * s], [p[0] - W, p[1] - L * 0.9, p[2] + 0.04 * s]]; for (const [x, y, z] of [[0, 4, 3], [0, 3, 1], [1, 3, 2]]) { tri(q[x], q[y], q[z], c, S1); tri(q[x], q[z], q[y], mul(c, 0.5), S1); } }
      };
      const hoodDown = (c, edge) => {
        if (!neck) return; const p = (a, y, g) => at(neck, a, neckY + (y - 0.05) * s, g * s), A = [Math.PI - 1.25, Math.PI - 0.62, Math.PI, Math.PI + 0.62, Math.PI + 1.25];
        const top = A.map((a, i) => p(a, 0.07 - 0.02 * Math.abs(i - 2), 0.045)), mid1 = A.map((a, i) => p(a, -0.02 - 0.035 * (2 - Math.abs(i - 2)), 0.075 + 0.045 * (2 - Math.abs(i - 2)))), tip = p(Math.PI, -0.23, 0.06);
        for (let i = 0; i < 4; i++) { quad(mid1[i], mid1[i + 1], top[i + 1], top[i], mul(c, i % 2 ? 1.1 : 0.9), S1); tri(tip, mid1[i + 1], mid1[i], mul(c, 0.72), S1); quad(top[i], top[i + 1], p(A[i + 1], 0.05, 0.01), p(A[i], 0.05, 0.01), edge, S1); }
      };
      if (kc === 'steel' || kc === 'iron') { const c = kc === 'steel' ? trim : STEEL_D; tube(NK, [[neckY - 0.085 * s, 0.075 * s, c, S1], [neckY - 0.06 * s, 0.07 * s, base1, S1], [neckY + 0.012 * s, 0.028 * s, c, NW], [neckY + 0.03 * s, 0.026 * s, c, NW], [neckY + 0.026 * s, 0.004, mul(c, 0.5), NW]], 10, { ringY: neckY + 0.02 * s }); if (kc === 'iron' && pick % 2) cowl(accent, 0.95, true); }
      else if (kc === 'cloth') {
        // a cape over both shoulders, trimmed, the hood lying on the back
        const ALL = ['Spine', 'Neck', 'ShoulderL', 'ShoulderR'], w = (a) => { const x = Math.sin(a); return Math.abs(x) < 0.35 ? S1 : { Spine: 0.72, [x > 0 ? 'ShoulderL' : 'ShoulderR']: 0.28 }; }, N = 14, open = (k) => k === N - 1;
        tube(ALL, [[shY - 0.13 * s, 0.052 * s, trim, w], [shY - 0.1 * s, 0.05 * s, (k) => (k === 0 || k === N - 2 ? trim : mul(base1, k % 2 ? 1.12 : 0.92)), w], [shY + 0.05 * s, -0.005 * s, (k) => mul(base1, k % 2 ? 1.25 : 1.02), w], [neckY - 0.0 * s, -0.12 * s, trim, S1], [neckY + 0.03 * s, -0.135 * s, trim, NW]], N, { ringY: shY - 0.03 * s, twist: 0.5, skip: open, both: true });
        if (kh !== 'cloth') { cowl(mul(base1, 1.15), 0.7, false); hoodDown(base1, trim); }
      } else { cowl(kc === 'plain' ? accent : mix(accent, CLOTH, 0.25), kc === 'plain' ? 0.85 : 1.05, true); if (kc === 'leather' && !kh) hoodDown(mix(accent, CLOTH, 0.25), mul(accent, 1.3)); }
      // ---- the plain and the poor: rolled sleeves, sometimes a bedroll on the back
      if (kc === 'plain') {
        for (const sd of ['L', 'R']) { const e = J['Elbow' + sd][1], w = { ['Shoulder' + sd]: 1 }; tube(['Shoulder' + sd], [[e + 0.03 * s, 0.006 * s, mul(base1, 0.7), w], [e + 0.036 * s, 0.03 * s, mul(base1, 1.15), w], [e + 0.095 * s, 0.026 * s, mul(base1, 0.9), w], [e + 0.105 * s, 0.004 * s, base1, w]], 7); }
        if (pick % 3 === 1) { const y = shY - 0.1 * s, r = 0.062 * s, L = half * 0.95, N = 7, zc = surf(0, y, -1, T + r * 0.9)[2], p = (x, k) => [x, y + Math.cos(k / N * TAU) * r, zc + Math.sin(k / N * TAU) * r]; for (let k = 0; k < N; k++) for (const [a, b, c] of [[-L, -L * 0.62, accent], [-L * 0.62, -L * 0.45, HIDE_D], [-L * 0.45, L * 0.45, accent], [L * 0.45, L * 0.62, HIDE_D], [L * 0.62, L, accent]]) quad(p(a, k), p(a, k + 1), p(b, k + 1), p(b, k), mix(c, CLOTH, 0.3), S1); for (const e of [-L, L]) for (let k = 0; k < N; k++) { const q = [[e, y, zc], p(e, k), p(e, k + 1)]; if (e > 0) q.reverse(); tri(q[0], q[1], q[2], CLOTH, S1); } }
      }
    }

    // ---- forearms: bracers that flare at the elbow, strapped
    for (const sd of ['L', 'R']) {
      const h = J['Hand' + sd][1], e = J['Elbow' + sd][1], w = { ['Elbow' + sd]: 1 }, JN = ['Elbow' + sd], k = kg || (kc === 'plain' ? 'wrap' : null);
      if (!k) continue;
      const T = kg ? t('gloves') : 0.003, L = e - h, y = (v) => h + L * v;
      if (k === 'wrap' || k === 'plain') { if (pick % 4 === 3) continue; tube(JN, [[y(0.06), T + 0.004 * s, HIDE_D, w], [y(0.08), T + 0.018 * s, HIDE, w], [y(0.34), T + 0.018 * s, mul(HIDE, 1.2), w], [y(0.37), T + 0.002, HIDE_D, w]], 7); continue; }
      const metal = k === 'steel' || k === 'iron', c = k === 'cloth' ? mix(col('gloves', 'base'), HIDE_D, 0.2) : metal ? mul(col('gloves', 'base'), k === 'steel' ? 0.62 : 0.85) : HIDE, lip = metal ? col('gloves', 'trim') : k === 'cloth' ? col('gloves', 'trim') : mul(HIDE, 1.7), st = metal ? STEEL_D : HIDE_D;
      tube(JN, [[y(0.03), T + 0.006 * s, lip, w], [y(0.07), T + 0.022 * s, c, w], [y(0.3), T + 0.02 * s, st, w], [y(0.32), T + 0.03 * s, st, w], [y(0.4), T + 0.03 * s, st, w], [y(0.42), T + 0.022 * s, mul(c, 1.15), w], [y(0.74), T + 0.05 * s, lip, w], [y(0.84), T + 0.058 * s, mul(lip, 1.2), w], [y(0.83), T + 0.012 * s, st, w]], 8);
      if (metal) { const r = ring(JN, y(0.55), 8), a = sd === 'L' ? Math.PI / 2 : -Math.PI / 2; if (r) block(at(r, a, y(0.58), T + 0.034 * s), ...facing(a), 0.04 * s, 0.05 * s, 0.02 * s, mul(c, 1.15), w, 0.6, lip); }
    }

    if (kg) { const k = mul(kg === 'leather' ? HIDE : col('gloves', 'base'), kg === 'steel' ? 0.62 : 0.9), f = fists(base, k); for (const n of ['pos', 'col', 'sk', 'sw']) for (const x of f[n]) out[n].push(x); }
    // ---- knees and boots: plates, turned-down cuffs, straps, thick soles and toecaps
    for (const sd of ['L', 'R']) {
      const kn = J['Knee' + sd], f = J['Foot' + sd][1], W = { ['Knee' + sd]: 1 }, F = { ['Foot' + sd]: 1 }, SH = ['Knee' + sd];
      if (kl === 'steel' || kl === 'iron') { const r = ring(['Knee' + sd, 'Hip' + sd], kn[1], 8); if (r) { const w = { ['Knee' + sd]: 0.6, ['Hip' + sd]: 0.4 }, T = t('legs'), c = mul(col('legs', 'base'), kl === 'steel' ? 0.62 : 0.85), l = kl === 'steel' ? col('legs', 'trim') : STEEL_D; block(at(r, 0, kn[1] + 0.012 * s, T + 0.004 * s), ...facing(0), 0.068 * s, 0.062 * s, 0.032 * s, mul(c, 1.2), w, 0.55, l); block(at(r, 0, kn[1] - 0.07 * s, T), ...facing(0), 0.05 * s, 0.035 * s, 0.022 * s, c, W, 0.7, l); } }
      else if (kl === 'leather') tube(['Hip' + sd], [[kn[1] + 0.17 * s, t('legs') + 0.004 * s, HIDE_D, { ['Hip' + sd]: 1 }], [kn[1] + 0.175 * s, t('legs') + 0.02 * s, HIDE_D, { ['Hip' + sd]: 1 }], [kn[1] + 0.21 * s, t('legs') + 0.018 * s, HIDE_D, { ['Hip' + sd]: 1 }], [kn[1] + 0.215 * s, t('legs'), HIDE_D, { ['Hip' + sd]: 1 }]], 8);
      if (!kb) continue;
      const T = t('boots'), metal = kb === 'steel' || kb === 'iron', c = kb === 'plain' ? HIDE : kb === 'cloth' ? mix(col('boots', 'base'), HIDE_D, 0.3) : metal ? mul(col('boots', 'base'), kb === 'steel' ? 0.62 : 0.85) : HIDE, lip = metal || kb === 'cloth' ? col('boots', 'trim') : mul(HIDE, 1.55), L = kn[1] - f, y = (v) => f + L * v;
      const jag = kb === 'leather' ? (k) => (k % 2 ? 0.022 : -0.012) * s : null;
      tube(SH, [[y(0.4), T + 0.008 * s, mul(lip, 0.75), W], [y(0.42), T + 0.045 * s, lip, W], [y(0.62), T + 0.04 * s, mul(lip, 1.15), W], [y(0.64), T + 0.006 * s, c, W]], 9, { wave: jag });
      tube(SH, [[y(0.12), T + 0.004 * s, HIDE_D, W], [y(0.13), T + 0.02 * s, metal ? STEEL_D : HIDE_D, W], [y(0.23), T + 0.02 * s, metal ? STEEL_D : HIDE_D, W], [y(0.24), T + 0.004 * s, HIDE_D, W]], 8);
      // the foot's own outline, from its lowest points
      let lo = 9; const ids = id('Foot' + sd); for (let i = 0; i < major.length; i++) if (major[i] === ids) lo = Math.min(lo, V[i * 3 + 1]);
      if (lo < 9) {
        tube(['Foot' + sd], [[lo + 0.001, T + 0.012 * s, SOLE, F], [lo + 0.034 * s, T + 0.018 * s, mul(SOLE, 1.6), F], [lo + 0.04 * s, T - 0.004 * s, SOLE, F]], 10, { ringY: lo + 0.02 * s });
        const r = ring(['Foot' + sd], lo + 0.035 * s, 10); if (r) { const p = [r.cx, lo + 0.05 * s, r.cz + r.rz * 0.62]; block(p, [1, 0, 0], [0, -0.25, 1], [0, 1, 0.2], r.rx * 1.02 + T, r.rz * 0.4, 0.05 * s, metal ? mul(c, 1.2) : mul(c, 0.85), F, 0.66, metal ? lip : mul(c, 0.7)); }
      }
    }

    // ---- the head: a closed helm (steel), a hood drawn up (cloth)
    if (kh === 'steel') {
      const c = mul(col('helmet', 'base'), 0.62), tr = col('helmet', 'trim'), hd = J.Head[1], N = 10, W = { Head: 1 }, dkc = lin([0.05, 0.05, 0.07]); let top = -9;
      for (let i = 0; i < major.length; i++) if (major[i] === id('Head')) top = Math.max(top, V[i * 3 + 1]);
      top = Math.min(top, hd + 0.3 * s); const h = top - hd, rY = hd + h * 0.55, eye = hd + h * 0.5, T = t('helmet'), fr = (k) => k === 0 || k === N - 1, g = T + 0.03 * s;
      const c2 = (k) => mul(c, k % 2 ? 1.1 : 0.88);
      // (as wide and as deep as the widest of the head, a long muzzle excepted: it looks out)
      { const r0 = ring(['Head'], rY, N, 0.03, 0.16 * s); let z1 = r0.cz + r0.rz, z0 = r0.cz - r0.rz, x = r0.rx; for (const v of [0, 0.15, 0.3, 0.45, 0.7, 0.85]) { const q = ring(['Head'], hd + h * v, N, 0.03, 0.16 * s); if (q) { z1 = Math.max(z1, Math.min(q.cz + q.rz, r0.cz + r0.rz + 0.07 * s)); z0 = Math.min(z0, q.cz - q.rz); x = Math.max(x, q.rx); } } rings.set('Head|' + rY.toFixed(3) + '|' + N + '|9', { cx: r0.cx, cz: (z0 + z1) / 2, rx: x, rz: (z1 - z0) / 2, R: r0.R }); }
      tube(['Head'], [[hd - 0.055 * s, g * 0.7, tr, W], [hd - 0.03 * s, g * 0.9, c2, W], [eye - 0.02 * s, g, (k) => (fr(k) || k === 1 || k === N - 2 ? dkc : c2(k)), W], [eye + 0.016 * s, g, tr, W], [eye + 0.05 * s, g, c2, W], [top - 0.02 * s, g * 0.55, c2, W], [top + 0.035 * s, -0.06 * s, c, W]], N, { ringY: rY, twist: 0 });
      const r = ring(['Head'], rY, N);
      if (r) {
        const f = at(r, 0, 0, g)[2], q = (x, y, z) => [r.cx + x * s, y, f + z * s];     // the ridge down the face, and a crest over the top
        for (const m of [1, -1]) { const a = [q(0, hd - 0.05 * s, 0.03), q(0.05 * m, hd - 0.04 * s, -0.012), q(0.04 * m, eye - 0.022 * s, -0.004), q(0, eye - 0.022 * s, 0.022)], b = [q(0, eye - 0.024 * s, 0.022), q(0.013 * m, eye - 0.024 * s, 0.004), q(0.013 * m, eye + 0.05 * s, 0.002), q(0, eye + 0.055 * s, 0.018)]; if (m < 0) { a.reverse(); b.reverse(); } quad(a[0], a[1], a[2], a[3], mul(c, 1.2), W); quad(b[0], b[1], b[2], b[3], tr, W); }
        const back = at(r, Math.PI, 0, g)[2], cr = [[f - 0.03 * s, top - 0.05 * s, 0.03], [f - 0.06 * s, top + 0.03 * s, 0.09], [r.cz, top + 0.05 * s, 0.11], [back + 0.04 * s, top + 0.0 * s, 0.1], [back - 0.01 * s, top - 0.14 * s, 0.07]];
        for (let i = 0; i < 4; i++) for (const m of [1, -1]) { const w = 0.016 * s * m, lo2 = (j) => [r.cx + w, cr[j][1] - 0.03 * s, cr[j][0]], hi2 = (j) => [r.cx + w * 0.3, cr[j][1] + cr[j][2] * s, cr[j][0] - 0.02 * s], qd = [lo2(i), lo2(i + 1), hi2(i + 1), hi2(i)]; if (m > 0) qd.reverse(); quad(qd[0], qd[1], qd[2], qd[3], i % 2 ? accent : mul(accent, 1.3), W); quad(qd[3], qd[2], qd[1], qd[0], mul(accent, 0.8), W); }
      }
    }
    if (kh === 'cloth') {
      const c = col('helmet', 'base'), tr = col('helmet', 'trim'), HD = ['Head'], hd = J.Head[1], N = 12, W = { Head: 1 }, LW = { Head: 0.5, Neck: 0.5 }; let top = -9, back = 9;
      for (let i = 0; i < major.length; i++) if (major[i] === id('Head')) { top = Math.max(top, V[i * 3 + 1]); back = Math.min(back, V[i * 3 + 2]); }
      top = Math.min(top, hd + 0.3 * s); const rY = hd + (top - hd) * 0.55, h = top - hd, face = (k, i) => i < 3 && (k <= 1 || k >= N - 2);
      tube(HD, [[neckY - 0.07 * s, 0.05 * s, mul(c, 0.8), { Spine: 1 }], [neckY + 0.03 * s, 0.028 * s, c, LW], [hd + h * 0.3, 0.04 * s, mul(c, 1.05), W], [hd + h * 0.8, 0.045 * s, mul(c, 1.15), W], [top + 0.03 * s, -0.025 * s, mul(c, 1.25), W], [top + 0.055 * s, -0.09 * s, c, W]], N, { ringY: rY, both: true, skip: (k, i) => i > 0 && face(k, i), wave: (k, y) => (y > top - 0.02 && Math.cos(k / N * TAU) < 0 ? 0.02 * s : 0) });
      const r = ring(HD, rY, N); if (r) for (const k of [2, N - 2]) { const a = k / N * TAU, sg = k === 2 ? 1 : -1, y0 = neckY + 0.03 * s, ys = [y0, hd + h * 0.3, hd + h * 0.8], g = [0.03, 0.044, 0.05]; for (let i = 0; i < 2; i++) { const A = at(r, a, ys[i], g[i] * s), B = at(r, a, ys[i + 1], g[i + 1] * s), A2 = at(r, a - sg * 0.13, ys[i], g[i] * s + 0.012 * s), B2 = at(r, a - sg * 0.13, ys[i + 1], g[i + 1] * s + 0.012 * s), q = [A2, A, B, B2]; if (sg < 0) q.reverse(); quad(q[0], q[1], q[2], q[3], tr, W); quad(q[3], q[2], q[1], q[0], mul(tr, 0.5), W); } }
    }
    return out;
  }

  // Closed fists, thumb over the fingers, round whatever they hold (the open hands of the bodies are left out).
  function fists(base, colour) {
    const out = { pos: [], col: [], sk: [], sw: [] }, { J } = AR.decode(base), s = 0.5 + 0.5 * base.height / 1.83; let n = 0;
    for (const sd of ['L', 'R']) {
      const j = J['Hand' + sd], sg = sd === 'L' ? 1 : -1;
      const tri = (a, b, c, o, k) => {                          // (turned to face away from o)
        const u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]), nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = a.map((x, i) => (x + b[i] + c[i]) / 3 - o[i]), f = nn[0] * m[0] + nn[1] * m[1] + nn[2] * m[2] < 0;
        const q = k * (0.88 + 0.24 * ((n++ * 7919) % 13) / 13);
        for (const p of f ? [a, c, b] : [a, b, c]) { out.pos.push(j[0] + p[0] * s, j[1] + p[1] * s, j[2] + p[2] * s); out.col.push(colour[0] * q, colour[1] * q, colour[2] * q); out.sk.push(j[3], 0, 0, 0); out.sw.push(1, 0, 0, 0); }
      };
      const quad = (a, b, c, d, o, k) => { tri(a, b, c, o, k); tri(a, c, d, o, k); };
      const C = [0, -0.086, 0], hexa = (z, r) => Array.from({ length: 6 }, (_, k) => { const a = (k + 0.5) / 6 * TAU; return [Math.sin(a) * r * 0.96, C[1] + Math.cos(a) * r * 1.08, z]; });
      const F = [[-0.056, 0.036], [-0.03, 0.05], [-0.027, 0.046], [0, 0.053], [0.003, 0.049], [0.03, 0.052], [0.033, 0.046], [0.056, 0.038]].map(([z, r]) => hexa(z, r));
      for (let i = 0; i + 1 < F.length; i++) for (let k = 0; k < 6; k++) quad(F[i][k], F[i][(k + 1) % 6], F[i + 1][(k + 1) % 6], F[i + 1][k], [0, C[1], (F[i][0][2] + F[i + 1][0][2]) / 2], i % 2 ? 0.7 : 1);
      for (const e of [F[0], F[7]]) for (let k = 1; k < 5; k++) tri(e[0], e[k], e[k + 1], C, 0.85);
      const box = (c, h, k) => { const p = (x, y, z) => [c[0] + h[0] * x, c[1] + h[1] * y, c[2] + h[2] * z]; for (const [q, t2] of [[[1, 0, 0], 1], [[-1, 0, 0], 1], [[0, 1, 0], 1.1], [[0, -1, 0], 0.8], [[0, 0, 1], 1], [[0, 0, -1], 0.85]]) { const ax = q.findIndex((v) => v), b = (ax + 1) % 3, d = (ax + 2) % 3, v = (x, y) => { const r = [0, 0, 0]; r[ax] = q[ax]; r[b] = x; r[d] = y; return p(...r); }; quad(v(-1, -1), v(1, -1), v(1, 1), v(-1, 1), c, k * t2); } };
      box([sg * -0.026, C[1] + 0.012, 0.046], [0.017, 0.03, 0.018], 1.08);           // the thumb
      const a = [[-0.036, 0.016, -0.036], [0.036, 0.016, -0.036], [0.036, 0.016, 0.036], [-0.036, 0.016, 0.036]], b = [[-0.042, -0.05, -0.044], [0.042, -0.05, -0.044], [0.042, -0.05, 0.044], [-0.042, -0.05, 0.044]];
      for (let i = 0; i < 4; i++) quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], [0, -0.02, 0], 0.95);
    }
    return out;
  }
  // The finish for every person and beast: facets that look up lighter, those that look down darker, each its own shade,
  // and the whole figure darker toward the feet: as if painted. pos, col: non-indexed triangles.
  function paint(pos, col, o = {}) {
    let y0 = 1e9, y1 = -1e9; for (let i = 1; i < pos.length; i += 3) { y0 = Math.min(y0, pos[i]); y1 = Math.max(y1, pos[i]); }
    const span = Math.max(0.05, y1 - y0), amt = o.facets === undefined ? 0.1 : o.facets;
    for (let i = 0, t = 0; i < pos.length; i += 9, t++) {
      const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2], wx = pos[i + 6] - pos[i], wy = pos[i + 7] - pos[i + 1], wz = pos[i + 8] - pos[i + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1, h = Math.sin(t * 12.9898 + 4.1) * 43758.5453, f = 1 + 0.2 * (ny / l) + amt * ((h - Math.floor(h)) * 2 - 1);
      for (let k = 0; k < 3; k++) {
        const v = (pos[i + k * 3 + 1] - y0) / span, g = f * (0.7 + 0.42 * Math.min(1, v * 1.35)), j = i + k * 3;
        // (the dark end leans blue, the light end warm)
        col[j] *= g * (0.95 + 0.07 * v); col[j + 1] *= g; col[j + 2] *= g * (1.1 - 0.12 * v);
      }
    }
  }
  const api = { dress, paint, fists };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RPGxDress = api;
})(typeof window !== 'undefined' ? window : globalThis);
