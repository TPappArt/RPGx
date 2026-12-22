// RPGx Lab: armour on the base bodies (leather, iron, steel; helmet, chest, gloves, legs, boots).
//
// Each piece is an offset shell of the body triangles it covers (the region map comes from
// tools/asset_gen/bases.py), with a rim that gives it thickness, coloured in bands like the
// style sheets (straps, trims and panels as coloured facets), plus a few rigid extras: belts,
// pauldrons, knee cops, a kettle-hat brim, a nasal guard. The body triangles under a piece are
// hidden, so a piece costs about what it hides plus its rim and extras.
// Every shell vertex keeps its body vertex's skin weights, so the armour bends with the body.
//
// buildArmour(base, look, sets, regions) -> { hide: [region codes], tris, pos, col (sRGB), sk, sw }
// (non-indexed: 3 corners per triangle). No three.js here: tested by test_looks.js.
(function (root) {
  'use strict';
  const SLOT_REGION = { helmet: 1, chest: 3, gloves: 4, legs: 5, boots: 6 };
  const HAIR = 2;
  const THICK = { helmet: 1.5, chest: 1.0, gloves: 0.8, legs: 0.9, boots: 1.3 };   // x set thickness

  // Round 27c (owner: "the chracters some look janky"): the bands of colour (belts, hems, cuffs, sashes, mail rows, the
  // strip down the front) were given whole triangles, so their edges ran in saw-teeth across the low-poly body. Now each
  // triangle is cut where a band starts or ends (and at the strip's sides), so every band has a straight edge.
  // u: heights (0 bottom of the region, 1 top); x: half-widths of a strip down the middle; side: where a sleeve starts.
  function cutsFor(set, slot) {
    const name = set.name.toLowerCase();
    if (set.plain) {
      if (slot === 'chest') return { u: [0.1, 0.8], x: [[0.012, 0.8, 1]] };
      if (slot === 'legs') return { u: [0.9], x: [] };
      if (slot === 'boots') return { u: [0.07, 0.84], x: [] };
      return { u: [], x: [] };
    }
    switch (slot) {
      case 'chest':
        if (name === 'leather') return { u: [0.1, 0.78], x: [[0.022, 0, 1]], side: true };
        if (name === 'cloth') return { u: [0.1, 0.38, 0.46], x: [[0.03, 0, 1]], side: true };
        if (name === 'iron') return { u: [0.1, 0.46, 0.53], x: [], side: true };
        return { u: [0.1, 0.6, 0.65], x: [[0.014, 0, 1]], side: true };
      case 'gloves': return { u: [], x: [] };                    // (one colour: they slant along the arm; the rim at the cuff is the trim)
      case 'legs': return { u: name === 'steel' ? [0.28, 0.38, 0.9] : [0.9], x: [] };
      case 'boots': return { u: [0.07, 0.82], x: [] };
      case 'helmet': return { u: name === 'leather' ? [0.85] : [], x: name === 'steel' ? [[0.014, 0, 1]] : [] };
      default: return { u: [], x: [] };
    }
  }
  // Split a polygon (corners {o: body position, s: shell position, k, w: skin}) by the plane o[axis] = val.
  function splitPoly(poly, axis, val) {
    const lo = [], hi = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const dp = p.o[axis] - val, dq = q.o[axis] - val;
      if (dp <= 0) lo.push(p);
      if (dp >= 0) hi.push(p);
      if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
        const t = dp / (dp - dq), near = t < 0.5 ? p : q;
        const m = { o: p.o.map((v, k) => v + (q.o[k] - v) * t), s: p.s.map((v, k) => v + (q.s[k] - v) * t), k: near.k, w: near.w };
        lo.push(m); hi.push(m);
      }
    }
    return [lo.length >= 3 ? lo : null, hi.length >= 3 ? hi : null];
  }
  const decoded = new Map();

  function b64bytes(s) {
    if (typeof atob === 'function') {
      const t = atob(s);
      const out = new Uint8Array(t.length);
      for (let i = 0; i < t.length; i++) out[i] = t.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(s, 'base64'));
  }

  // Positions (m), faces, skin, regions, smooth vertex normals and joint positions of a base.
  function decode(base) {
    if (decoded.has(base)) return decoded.get(base);
    const vb = b64bytes(base.v), fb = b64bytes(base.f);
    const vi = new Int16Array(vb.buffer, vb.byteOffset, vb.length >> 1);
    const F = new Uint16Array(fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.length));
    const V = new Float32Array(vi.length);
    for (let i = 0; i < vi.length; i++) V[i] = vi[i] / 1000;
    const N = new Float32Array(V.length);
    for (let t = 0; t < F.length; t += 3) {
      const a = F[t] * 3, b = F[t + 1] * 3, c = F[t + 2] * 3;
      const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2];
      const wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;   // area-weighted
      for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; }
    }
    for (let i = 0; i < N.length; i += 3) {
      const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
      N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
    }
    const J = {};
    base.joints.forEach((j, i) => {
      const p = j.p >= 0 ? J[base.joints[j.p].n] : [0, 0, 0];
      J[j.n] = [p[0] + j.t[0] / 1000, p[1] + j.t[1] / 1000, p[2] + j.t[2] / 1000, i];
    });
    const d = { V, F, N, SK: b64bytes(base.sk), SW: b64bytes(base.sw), RG: b64bytes(base.rg), J };
    decoded.set(base, d);
    return d;
  }

  const hash = (i) => { const h = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return h - Math.floor(h); };

  // The colour of one armour facet: u = 0 at the bottom of the region, 1 at the top.
  function facetColour(set, slot, c, u, x, z, front, side, i, rim) {
    const C = set.colors;
    const name = set.name.toLowerCase();
    if (rim) return C.trim;
    // round 22: plain clothes under no armour: a linen tunic (belt, laced neck, a darker hem), wool trousers, leather boots
    if (set.plain) {
      if (slot === 'chest') return u < 0.1 ? C.strap : (front && Math.abs(x) < 0.012 && u > 0.8 ? C.dark : C.base);   // (round 27c: no hem band)
      if (slot === 'legs') return u > 0.9 ? C.strap : C.dark;
      if (slot === 'boots') return u < 0.07 || u > 0.84 ? C.trim : C.strap;
      return C.base;
    }
    switch (slot) {
      case 'chest':
        if (u < 0.1) return C.strap;                                      // belt line
        if (side) return name === 'steel' ? C.strap : C.dark;             // sleeves (steel: cloth)
        if (name === 'leather') return (front && Math.abs(x) < 0.022) ? C.strap : (u > 0.78 ? C.dark : C.base);
        if (name === 'cloth') return u > 0.38 && u < 0.46 ? C.strap : (front && Math.abs(x) < 0.03 ? C.trim : C.base);   // a robe: sash, trim down the front
        if (name === 'iron') return u > 0.46 && u < 0.53 ? C.dark : C.base;    // mail with a dark band across (round 27c: was a random scatter of dark rings)
        if (front && Math.abs(x) < 0.014) return C.trim;                  // steel: ridge down the front
        return u > 0.6 && u < 0.65 ? C.dark : C.base;                    // (round 27c: one plate seam, not two)
      case 'gloves':
        return C.base;                                                   // (round 27c: bands measured upward ran askew along the arm)
      case 'legs':
        if (u > 0.9) return C.strap;                                      // waistband
        if (name === 'steel' && u > 0.28 && u < 0.38) return C.trim;     // knee (round 27c: steel only)
        return C.base;
      case 'boots':
        if (u < 0.07) return C.strap;                                     // sole
        if (u > 0.82) return name === 'leather' ? C.trim : C.dark;        // turned-down top / cuff
        return C.base;                                                    // (round 27c: no shin strap or toe cap: fewer, cleaner bands)
      case 'helmet':
        if (name === 'leather' && u > 0.85) return C.dark;
        if (name === 'steel' && Math.abs(x) < 0.014 && front) return C.trim;
        return C.base;
      default:
        return C.base;
    }
  }

  // is this corner the hand's (more than any other joint's)?
  function handVert(D, v) {
    let b = 0; for (let q = 1; q < 4; q++) if (D.SW[v * 4 + q] > D.SW[v * 4 + b]) b = q;
    const j = D.SK[v * 4 + b]; return j === D.J.HandL[3] || j === D.J.HandR[3];
  }
  function buildArmour(base, look, sets, regions) {
    const D = decode(base);
    const { V, F, N, SK, SW, RG, J } = D;
    const pos = [], col = [], sk = [], sw = [];
    const hide = [];
    const s = base.height / 1.83;
    const push = (p, c, k4, w4) => { pos.push(p[0], p[1], p[2]); col.push(c[0], c[1], c[2]); sk.push(...k4); sw.push(...w4); };
    const vertSkin = (v) => [[SK[v * 4], SK[v * 4 + 1], SK[v * 4 + 2], SK[v * 4 + 3]], [SW[v * 4], SW[v * 4 + 1], SW[v * 4 + 2], SW[v * 4 + 3]]];
    const shade = (c, i) => { const k = 0.95 + 0.1 * hash(i + 7); return [c[0] * k, c[1] * k, c[2] * k]; };

    for (const slot of Object.keys(SLOT_REGION)) {
      const setId = look && look[slot];
      const set = setId && sets[setId];
      if (!set) continue;
      const code = SLOT_REGION[slot];
      hide.push(code);
      if (slot === 'helmet') hide.push(HAIR);
      const t = set.thickness * THICK[slot];
      // the region's triangles and its height range
      const tris = [];
      let lo = Infinity, hi = -Infinity, cx = 0, n = 0;
      for (let f = 0; f < RG.length; f++) {
        if (RG[f] !== code) continue;
        if (slot === 'gloves' && [0, 1, 2].every((k) => handVert(D, F[f * 3 + k]))) continue;          // (round 42: closed fists: dress.js)
        tris.push(f);
        const y = (V[F[f * 3] * 3 + 1] + V[F[f * 3 + 1] * 3 + 1] + V[F[f * 3 + 2] * 3 + 1]) / 3;
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      for (const f of tris) for (let k = 0; k < 3; k++) { cx += V[F[f * 3 + k] * 3 + 2]; n++; }
      const midZ = cx / Math.max(1, n);
      const torsoHalf = slot === 'chest' ? chestHalfWidth(D) : 0;
      // (round 27c) a helmet sits snug under the brow and at the nape: where the head's surface faces down, the shell
      // stands off less (on the Brann's and Veyli's heavy brows it flared out into a mushroom's cap)
      const tOf = (v) => (slot === 'helmet' && N[v * 3 + 1] < 0 ? t * Math.max(0.2, 1 + 1.6 * N[v * 3 + 1]) : t);
      const off = (v) => { const tv = tOf(v); return [V[v * 3] + N[v * 3] * tv, V[v * 3 + 1] + N[v * 3 + 1] * tv, V[v * 3 + 2] + N[v * 3 + 2] * tv]; };
      const orig = (v) => [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]];
      // the shell
      const edges = new Map();
      const cuts = cutsFor(set, slot), span = Math.max(1e-3, hi - lo);
      for (const f of tris) {
        const vs = [F[f * 3], F[f * 3 + 1], F[f * 3 + 2]];
        // (round 27c) the triangle cut at every band's edge, then each piece coloured by where it lies
        let pieces = [vs.map((v) => { const [k4, w4] = vertSkin(v); return { o: orig(v), s: off(v), k: k4, w: w4 }; })];
        const mid = (pc, k) => pc.reduce((a, c) => a + c.o[k], 0) / pc.length;
        const strip = (pc, w) => { const [a, rest] = splitPoly(pc, 0, -w), out = a ? [a] : []; if (rest) out.push(...splitPoly(rest, 0, w).filter(Boolean)); return out; };
        // the sleeves first (they slant: bands across them would run askew), then the bands across the body only,
        // then the strip down the front
        if (cuts.side) pieces = pieces.flatMap((pc) => strip(pc, torsoHalf));
        const body = (pc) => !cuts.side || Math.abs(mid(pc, 0)) < torsoHalf;
        for (const u of cuts.u) pieces = pieces.flatMap((pc) => (body(pc) ? splitPoly(pc, 1, lo + u * span).filter(Boolean) : [pc]));
        for (const [w, u0, u1] of cuts.x) {
          pieces = pieces.flatMap((pc) => {
            const uc = (mid(pc, 1) - lo) / span;
            return uc < u0 || uc > u1 || mid(pc, 2) <= midZ || !body(pc) ? [pc] : strip(pc, w);
          });
        }
        for (const pc of pieces) {
          let cy = 0, cxx = 0, cz = 0;
          for (const q of pc) { cy += q.o[1] / pc.length; cxx += q.o[0] / pc.length; cz += q.o[2] / pc.length; }
          const u = (cy - lo) / span;
          const front = cz > midZ;
          const side = slot === 'chest' && Math.abs(cxx) > torsoHalf;
          const c = shade(facetColour(set, slot, [cxx, cy, cz], u, cxx, cz, front, side, f, false), f);
          for (let k = 1; k < pc.length - 1; k++) for (const q of [pc[0], pc[k], pc[k + 1]]) push(q.s, c, q.k, q.w);
        }
        for (let e = 0; e < 3; e++) {
          const a = vs[e], b = vs[(e + 1) % 3];
          const key = a < b ? a + ',' + b : b + ',' + a;
          if (edges.has(key)) edges.set(key, null); else edges.set(key, [a, b, f]);
        }
      }
      // the rim along the open edges (gives the piece its thickness)
      for (const e of edges.values()) {
        if (!e) continue;
        const [a, b, f] = e;
        const c = shade(facetColour(set, slot, null, 0, 0, 0, false, false, f, true), f + 3);
        const [ka, wa] = vertSkin(a), [kb, wb] = vertSkin(b);
        const A = orig(a), B = orig(b), A2 = off(a), B2 = off(b);
        push(A, c, ka, wa); push(B, c, kb, wb); push(B2, c, kb, wb);
        push(A, c, ka, wa); push(B2, c, kb, wb); push(A2, c, ka, wa);
      }
      const verts = new Set();
      for (const f of tris) for (let k = 0; k < 3; k++) verts.add(F[f * 3 + k]);
      extras(D, slot, setId, set, s, lo, hi, t, push, verts, midZ);
    }
    return { hide, tris: pos.length / 9, pos: new Float32Array(pos), col: new Float32Array(col), sk: new Uint16Array(sk), sw: new Float32Array(sw.map((x) => x / 255)) };
  }

  function chestHalfWidth(D) {
    // torso half width at chest height: the widest |x| of chest triangles near the middle that
    // are not arm triangles is hard to tell apart here, so use the Spine joint and shoulder spread
    const sl = D.J.ShoulderL, sr = D.J.ShoulderR;
    return Math.abs(sl[0] - sr[0]) / 2 * 0.86;
  }

  // ---- rigid extras, built around the joints
  function ringPoints(D, y, near, filterX, only) {
    // centre and radii of the body's cross-section at height y (vertices within `near` of y;
    // `only`: just these vertex indices)
    const { V } = D;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    // No vertex that close to y (the low-poly torso's rings are a few cm apart): look twice as far,
    // a few times. (Found in round 8: the leather chest's strap got no ring and NaN corners.)
    for (let tries = 0; tries < 5 && x0 === Infinity; tries++, near *= 2) {
      for (let i = 0; i < V.length; i += 3) {
        if (only && !only.has(i / 3)) continue;
        if (Math.abs(V[i + 1] - y) > near) continue;
        if (filterX && !filterX(V[i])) continue;
        x0 = Math.min(x0, V[i]); x1 = Math.max(x1, V[i]); z0 = Math.min(z0, V[i + 2]); z1 = Math.max(z1, V[i + 2]);
      }
    }
    if (x0 === Infinity) return { cx: 0, cz: 0, rx: 0, rz: 0 };
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 };
  }

  function extras(D, slot, setId, set, s, lo, hi, t, push, verts, midZ) {
    const C = set.colors;
    const J = D.J;
    const joint = (n) => [[J[n][3], 0, 0, 0], [255, 0, 0, 0]];
    const tri = (a, b, c, col, j) => { const [k, w] = joint(j); push(a, col, k, w); push(b, col, k, w); push(c, col, k, w); };
    const quad = (a, b, c, d, col, j) => { tri(a, b, c, col, j); tri(a, c, d, col, j); };
    // A band round the body: ring of `seg` quads from y0 to y1, `grow` metres out.
    const band = (ring, y0, y1, grow, col, j, seg = 12) => {
      for (let k = 0; k < seg; k++) {
        const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
        const p = (a, y, g) => [ring.cx + Math.sin(a) * (ring.rx + g), y, ring.cz + Math.cos(a) * (ring.rz + g)];
        quad(p(a0, y0, grow), p(a1, y0, grow), p(a1, y1, grow), p(a0, y1, grow), col, j);
        quad(p(a0, y1, grow), p(a1, y1, grow), p(a1, y1, 0), p(a0, y1, 0), col, j);         // top lip
      }
    };
    // A dome (open at the bottom): centre, radius, height, rings.
    const dome = (c, r, h, col, j, seg = 8, rings = 3, tilt = 0) => {
      const pt = (k, i) => {
        const a = (k / seg) * Math.PI * 2, e = (i / rings) * Math.PI / 2;
        const x = Math.sin(a) * Math.cos(e) * r, z = Math.cos(a) * Math.cos(e) * r, y = Math.sin(e) * h;
        return [c[0] + x * Math.cos(tilt) - y * Math.sin(tilt), c[1] + x * Math.sin(tilt) + y * Math.cos(tilt), c[2] + z];
      };
      for (let i = 0; i < rings; i++) {
        for (let k = 0; k < seg; k++) {
          const cc = i === 0 ? C.trim : col;
          if (i === rings - 1) tri(pt(k, i), pt(k + 1, i), pt(k, i + 1), cc, j);
          else quad(pt(k, i), pt(k + 1, i), pt(k + 1, i + 1), pt(k, i + 1), cc, j);
        }
      }
    };
    if (slot === 'chest') {
      // belt with a buckle at the bottom of the shell
      // (round 27c: round the waist only: the arms hang beside it at that height, and counting them made the belt a
      // hoop out past the hands on the slimmer bodies)
      const waist = chestHalfWidth(D) * 0.92;
      const ring = ringPoints(D, lo + 0.01, 0.025, (x) => Math.abs(x) < Math.min(waist, Math.abs(J.HipL[0]) * 2.2));
      const y0 = lo - 0.012 * s, y1 = lo + 0.045 * s;
      band(ring, y0, y1, t + 0.01, setId === 'steel' ? C.strap : (setId === 'iron' ? C.strap : C.dark), 'Hips');
      const fz = ring.cz + ring.rz + t + 0.016;
      quad([ring.cx - 0.03 * s, y0 - 0.004, fz], [ring.cx + 0.03 * s, y0 - 0.004, fz], [ring.cx + 0.03 * s, y1 + 0.004, fz], [ring.cx - 0.03 * s, y1 + 0.004, fz], C.metal, 'Hips');
      if (set.plain) {
        // (plain clothes: just the belt)
      } else if (setId !== 'leather') {
        for (const side of ['L', 'R']) {
          const sh = J['Shoulder' + side];
          const sign = side === 'L' ? 1 : -1;
          const r = (setId === 'steel' ? 0.115 : 0.1) * s;
          dome([sh[0] + sign * 0.02 * s, sh[1] - 0.005 * s, sh[2]], r, r * 0.7, C.base, 'Shoulder' + side, 8, 3, sign * -0.35);
          if (setId === 'steel') dome([sh[0] + sign * 0.05 * s, sh[1] - 0.06 * s, sh[2]], r * 0.85, r * 0.5, C.dark, 'Shoulder' + side, 8, 2, sign * -0.6);
        }
      } else {
        // a leather strap over the left shoulder down to the right hip
        const sh = J.ShoulderL, hp = J.HipR;
        const ringC = ringPoints(D, (sh[1] + lo) / 2, 0.03, (x) => Math.abs(x) < Math.abs(sh[0]) * 0.8);
        const fz = ringC.cz + ringC.rz + t + 0.006;
        const a = [sh[0] * 0.55, sh[1] + 0.02, fz - 0.03], b = [hp[0] * 0.8, lo + 0.05, fz];
        const w = 0.022 * s;
        quad([a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [b[0] + w, b[1], b[2]], [b[0] - w, b[1], b[2]], C.strap, 'Spine');
      }
    }
    if (slot === 'legs' && setId === 'steel') {
      for (const side of ['L', 'R']) {
        const k = J['Knee' + side];
        const ring = ringPoints(D, k[1], 0.02, (x) => Math.sign(x) === (side === 'L' ? 1 : -1));
        dome([k[0], k[1] - 0.01, ring.cz + ring.rz * 0.6 + t], 0.055 * s, 0.035 * s, C.base, 'Knee' + side, 6, 2, Math.PI / 2 * 0);
      }
    }
    if (slot === 'helmet') {
      // the cap's front edge sits at the brows (the back reaches lower, down to the neck)
      let brow = Infinity;
      for (const v of verts) if (D.V[v * 3 + 2] > midZ) brow = Math.min(brow, D.V[v * 3 + 1]);
      const ring = ringPoints(D, brow + 0.012, 0.014, () => true, verts);
      lo = brow;
      if (setId === 'iron') {
        // kettle-hat brim
        const seg = 12, y = lo + 0.012, out = 0.05 * s;
        for (let k = 0; k < seg; k++) {
          const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
          const p = (a, g, dy) => [ring.cx + Math.sin(a) * (ring.rx + g), y + dy, ring.cz + Math.cos(a) * (ring.rz + g)];
          quad(p(a0, t, 0.008), p(a1, t, 0.008), p(a1, out, -0.02 * s), p(a0, out, -0.02 * s), C.base, 'Head');
          quad(p(a0, out, -0.02 * s), p(a1, out, -0.02 * s), p(a1, t, 0.0), p(a0, t, 0.0), C.dark, 'Head');
        }
      } else if (setId === 'steel') {
        // nasal guard and a low crest
        const fz = ring.cz + ring.rz + t + 0.004;
        const w = 0.012 * s;
        quad([-w, lo + 0.03, fz], [w, lo + 0.03, fz], [w, lo - 0.045 * s, fz + 0.01], [-w, lo - 0.045 * s, fz + 0.01], C.trim, 'Head');
        const top = hi + t + 0.01;
        const c0 = ring.cz - ring.rz * 0.8, c1 = ring.cz + ring.rz * 0.8;
        quad([-w, top - 0.02, c0], [-w, top - 0.02, c1], [-w, top + 0.02 * s, c1 - 0.02], [-w, top + 0.02 * s, c0 + 0.02], C.trim, 'Head');
        quad([w, top - 0.02, c1], [w, top - 0.02, c0], [w, top + 0.02 * s, c0 + 0.02], [w, top + 0.02 * s, c1 - 0.02], C.trim, 'Head');
        quad([-w, top + 0.02 * s, c0 + 0.02], [-w, top + 0.02 * s, c1 - 0.02], [w, top + 0.02 * s, c1 - 0.02], [w, top + 0.02 * s, c0 + 0.02], C.trim, 'Head');
      } else {
        // leather: a band round the cap's edge
        band(ring, lo + 0.002, lo + 0.026 * s, t + 0.004, C.strap, 'Head', 10);
      }
    }
  }

  const api = { buildArmour, decode, handVert, SLOT_REGION };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxArmour = api;
})(typeof window !== 'undefined' ? window : globalThis);
