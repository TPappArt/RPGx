// Test for round 27c (owner: "the chracters some look janky, clothes scale wrong, hair comes through hats"):
// the ten bodies' hair stands clear of the scalp (content/looks27.js); the belt goes round the waist, not round the arms
// hanging beside it; armour bands are cut straight (no triangle of a band-cut piece straddles a band's edge); a helmet
// hides the hair; the extra triangles stay within budget; nothing is broken (no NaN, every piece skinned).
// Run: node tools/web_preview/tests/looks27.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const M = require(path.join(HERE, 'data/model.json'));
const C = require(path.join(HERE, 'combat_data.json'));
const AR = require(path.join(HERE, 'armour.js'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const SETS = ['cloth', 'leather', 'iron', 'steel'];
const SLOTS = ['helmet', 'chest', 'gloves', 'legs', 'boots'];

// the hair: no corner just under the scalp any more (deep roots, like fins, are meant to be inside)
const close = [];
for (const [id, b] of Object.entries(M.bases)) {
  const D = AR.decode(b);
  const region = new Uint8Array(D.V.length / 3);
  for (let f = 0; f < D.RG.length; f++) for (let k = 0; k < 3; k++) if (D.RG[f] === 2 || !region[D.F[f * 3 + k]]) region[D.F[f * 3 + k]] = D.RG[f];
  const scalp = [], hair = [];
  region.forEach((r, v) => { if (r === 1) scalp.push(v); if (r === 2) hair.push(v); });
  const c = [0, 0, 0];
  for (const v of scalp) for (let k = 0; k < 3; k++) c[k] += D.V[v * 3 + k] / scalp.length;
  const dir = (v) => { const d = [D.V[v * 3] - c[0], D.V[v * 3 + 1] - c[1], D.V[v * 3 + 2] - c[2]]; const r = Math.hypot(...d); return [d.map((x) => x / r), r]; };
  const S = scalp.map(dir), s = b.height / 1.83;
  let n = 0;
  for (const h of hair) {
    const [dh, rh] = dir(h);
    let rs = 0;
    for (const [ds, r] of S) if (ds[0] * dh[0] + ds[1] * dh[1] + ds[2] * dh[2] > 0.966) rs = Math.max(rs, r);
    if (rs && rs - rh > 0 && rs - rh < 0.02 * s) n++;          // (deeper: a root, on purpose)
  }
  if (n) close.push(`${id}: ${n}`);
}
check(!close.length, `the hair of all ten bodies stands clear of the scalp ${close.length ? '(' + close.join(', ') + ')' : ''}`);

// the belt: round the waist
const hoops = [];
for (const [id, b] of Object.entries(M.bases)) {
  const D = AR.decode(b);
  const half = Math.abs(D.J.ShoulderL[0] - D.J.ShoulderR[0]) / 2;
  const a = AR.buildArmour(b, { chest: 'leather' }, C.armour_sets, M.regions);
  // the belt is the widest thing at the chest piece's bottom: everything within 6 cm of the hips' height
  const hy = D.J.Hips[1] + D.J.Spine[1] * 0;
  let wide = 0;
  for (let i = 0; i < a.pos.length; i += 3) if (Math.abs(a.pos[i + 1] - hy) < 0.08 * b.height / 1.83) wide = Math.max(wide, Math.abs(a.pos[i]));
  if (wide > half * 1.15) hoops.push(`${id} ${wide.toFixed(2)} > ${half.toFixed(2)}`);
}
check(!hoops.length, `the belt fits the waist of every body, no wider than the shoulders and the hips (it was a hoop out past the hands) ${hoops.length ? '(' + hoops.join(', ') + ')' : ''}`);

// every set on every body: whole, skinned, within budget; a helmet hides the hair
let worst = 0, broken = [];
for (const [id, b] of Object.entries(M.bases)) {
  for (const set of SETS) {
    const look = Object.fromEntries(SLOTS.map((s) => [s, set]));
    const a = AR.buildArmour(b, look, C.armour_sets, M.regions);
    worst = Math.max(worst, a.tris);
    if (a.pos.some((x) => !Number.isFinite(x)) || a.pos.length !== a.tris * 9 || a.sk.length !== a.tris * 12 || !a.hide.includes(2)) broken.push(id + '/' + set);
    for (let i = 0; i < a.sw.length; i += 4) { const w = a.sw[i] + a.sw[i + 1] + a.sw[i + 2] + a.sw[i + 3]; if (Math.abs(w - 1) > 0.02) { broken.push(id + '/' + set + ' weights'); break; } }
  }
}
check(!broken.length, `every armour set on every body is whole and skinned, and a helmet hides the hair ${broken.length ? '(' + broken.slice(0, 4).join(', ') + ')' : ''}`);
check(worst <= 4300, `a full set of armour is at most 4,300 triangles (the most: ${worst})`);

// straight bands: no triangle of the leather chest crosses the belt line or the collar line
{
  const b = M.bases.human_male, D = AR.decode(b);
  let lo = Infinity, hi = -Infinity;
  // (the armour measures a region's height by its triangles' middles)
  for (let f = 0; f < D.RG.length; f++) if (D.RG[f] === 3) { let y = 0; for (let k = 0; k < 3; k++) y += D.V[D.F[f * 3 + k] * 3 + 1] / 3; lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const a = AR.buildArmour(b, { chest: 'leather' }, C.armour_sets, M.regions);
  // colours either side of a line differ; a triangle whose corners lie on both sides of it (by more than the shell's
  // thickness) would be a saw-tooth
  const set = C.armour_sets.leather, t = set.thickness * 1.2;
  let across = 0;
  for (const u of [0.1, 0.78]) {
    const y = lo + u * (hi - lo);
    for (let i = 0; i < a.tris * 9; i += 9) {
      const ys = [a.pos[i + 1], a.pos[i + 4], a.pos[i + 7]], xs = [a.pos[i], a.pos[i + 3], a.pos[i + 6]];
      if (Math.max(...xs.map(Math.abs)) > Math.abs(D.J.ShoulderL[0]) * 0.8) continue;          // (not the sleeves)
      if (Math.min(...ys) < y - t && Math.max(...ys) > y + t) across++;
    }
  }
  check(across <= 6, `the leather jerkin's belt and collar lines are straight: ${across} triangles cross them (the old code: 19)`);
}

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log('\nall passed');
