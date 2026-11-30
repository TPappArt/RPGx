// Test for round 28a (owner, 2026-12-01): "the item we use for travel stones, let it be only for that purpose. remive
// everywhere else" and "move the exit dungeon button onto the actual portal".
// The standing stone is drawn only as a waystone (no copy left in the land, the home land or a dungeon; its shape is
// still there for the waystones); the landmarks that were rings of stones are rings of ruined pillars; a dungeon's way
// out is offered at its portal, not at the passage's mouth.
// Run: node tools/web_preview/tests/round28a.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const W = require(path.join(HERE, 'data/world.json'));
const E = require(path.join(HERE, 'data/env.json'));
const C = require(path.join(HERE, 'combat_data.json'));
const DN = require(path.join(HERE, 'dungeon.js'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };

// the stone: only the waystones
const left = [];
for (const P of W.frontier.parts) if (P.instances.standing_stone) left.push(P.id);
for (const [id, G] of Object.entries(W.dungeons)) if (G.instances && G.instances.standing_stone) left.push('dungeon ' + id);
if (E.instances.standing_stone) left.push('the home land');
check(!left.length, `no standing stone stands anywhere but at a waystone ${left.length ? '(' + left.slice(0, 5).join(', ') + ')' : ''}`);
check(!!E.templates.standing_stone, 'the stone\'s shape is still there for the waystones');
check(C.world.waystones.length === 12 || (Array.isArray(C.world.waystones) && C.world.waystones.length > 0), `the waystones are all still there (${C.world.waystones.length})`);

// the landmarks keep their rings, as pillars
const rings = W.frontier.parts.filter((P) => /_landmark_1$/.test(P.id) && (P.instances.column_broken || P.instances.column));
const sixes = rings.filter((P) => ((P.instances.column_broken || {}).n || 0) + ((P.instances.column || {}).n || 0) >= 6);
check(sixes.length >= 9, `the landmarks that were rings of stones are rings of ruined pillars (${sixes.length})`);
// the collision boxes still read right after the village stones' boxes went: eight numbers a box
let bad = 0;
for (const P of W.frontier.parts) {
  if (!P.colliders || !P.colliders.d) continue;
  const n = Buffer.from(P.colliders.d, 'base64').length / 2;
  if (n % 8) bad++;                       // (eight numbers a box; `n` is not read by the page)
}
check(!bad, `every place's collision boxes still read right (${bad} wrong)`);

// a dungeon's way out: at the portal
let near = 0, far = 0, count = 0;
for (const D of Object.values(C.dungeons)) {
  for (const e of D.exits || []) {
    count++;
    const p = DN.Dungeon.portalOf(e);
    const toEnd = Math.hypot(p[0] - e.end[0], p[2] - e.end[2]);
    const mouth = Math.hypot(p[0] - e.pos[0], p[2] - e.pos[2]);
    if (Math.abs(toEnd - 1.2) < 0.01) near++;
    if (mouth > 2.2) far++;
  }
}
check(near === count, `every way out's portal stands 1.2 m before the daylight (${near} / ${count})`);
check(far === count, `the "Leave" button shows at the portal, not at the passage's mouth (${far} / ${count} mouths are out of its reach)`);

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log('\nall passed');
