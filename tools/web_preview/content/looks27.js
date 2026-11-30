// Round 27c (owner, 2026-11-30: "the chracters some look janky ... hair comes through hats"): the hair of the ten bodies
// is a shell of its own over the scalp, and in places the scalp stood out through it (pale spots in the hair, seen most
// on the Brann woman, the Keth woman and the human woman). Each hair corner just under or barely over the scalp is moved
// out along the line from the middle of the head until it is 5 mm clear (at a man's height); corners well inside the head
// are roots on purpose (the Veyli's and Nymari's fins and crests, the hairline) and stay. Nothing else moves.
// Safe to run again: it starts from the bodies as they were (content/.orig/looks27.json).
// Run: node tools/web_preview/content/looks27.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const MFILE = path.join(HERE, 'data', 'model.json');
const ORIG = path.join(__dirname, '.orig', 'looks27.json');
const M = JSON.parse(fs.readFileSync(MFILE, 'utf8'));
const HEAD = 1, HAIR = 2;

let orig = fs.existsSync(ORIG) ? JSON.parse(fs.readFileSync(ORIG, 'utf8')) : null;
if (orig) for (const [id, v] of Object.entries(orig)) M.bases[id].v = v;
else { orig = {}; for (const [id, b] of Object.entries(M.bases)) orig[id] = b.v; }

const report = [];
for (const [id, b] of Object.entries(M.bases)) {
  const vb = Buffer.from(b.v, 'base64'), fb = Buffer.from(b.f, 'base64'), rg = Buffer.from(b.rg, 'base64');
  const V = new Int16Array(vb.buffer.slice(vb.byteOffset, vb.byteOffset + vb.length));
  const F = new Uint16Array(fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.length));
  const region = new Uint8Array(V.length / 3);
  for (let f = 0; f < rg.length; f++) for (let k = 0; k < 3; k++) if (rg[f] === HAIR || !region[F[f * 3 + k]]) region[F[f * 3 + k]] = rg[f];
  const hair = [], scalp = [];
  for (let v = 0; v < region.length; v++) (region[v] === HAIR ? hair : region[v] === HEAD ? scalp : null)?.push(v);
  if (!hair.length || !scalp.length) continue;
  // the middle of the head: the middle of the scalp's corners
  const c = [0, 0, 0];
  for (const v of scalp) for (let k = 0; k < 3; k++) c[k] += V[v * 3 + k] / scalp.length;
  const s = b.height / 1.83, margin = 5 * s, deep = 22 * s;   // mm: how far clear; deeper than `deep` inside is a root (fins, crests, the hairline), left as it is
  const dirOf = (v) => { const d = [V[v * 3] - c[0], V[v * 3 + 1] - c[1], V[v * 3 + 2] - c[2]]; const r = Math.hypot(...d) || 1; return [d.map((x) => x / r), r]; };
  const S = scalp.map(dirOf);
  let moved = 0, most = 0;
  for (const h of hair) {
    const [dh, rh] = dirOf(h);
    let rs = 0;
    for (const [ds, r] of S) if (ds[0] * dh[0] + ds[1] * dh[1] + ds[2] * dh[2] > 0.966) rs = Math.max(rs, r);   // within about 15 degrees
    if (!rs || rh >= rs + margin || rs - rh > deep) continue;
    const r = rs + margin;
    for (let k = 0; k < 3; k++) V[h * 3 + k] = Math.round(c[k] + dh[k] * r);
    moved++; most = Math.max(most, r - rh);
  }
  b.v = Buffer.from(V.buffer).toString('base64');
  report.push(`${id} ${moved}/${hair.length} (up to ${most.toFixed(0)} mm)`);
}
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify(orig));
fs.writeFileSync(MFILE, JSON.stringify(M));
console.log('looks27: hair moved clear of the scalp: ' + report.join(', '));
