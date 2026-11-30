// Walk test for a castle keep (round 25, content/keep25.js, placed by content/castles24.js): with a castle's real
// collision boxes (its frontier part in data/world.json, read as the page reads them), a player walks in by the door,
// up the first stair to the first floor, across the back and up the second stair to the top; then all the way back down
// and out; the rails round the gaps in the floors hold; the walls (and the parapet on the top) keep you in or out. For
// the thinnest and the broadest body (Nymari, Brann), in two castles that face different ways. And the castle's data:
// the lord on the top, always there; its chest there, locked by it; the loot table it rolls.
// Run: node tools/web_preview/tests/keep_walk.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const S = require(path.join(HERE, 'sim.js'));
const W = require(path.join(HERE, 'data/world.json'));
const D = require(path.join(HERE, 'combat_data.json'));
const { keep } = require(path.join(HERE, 'content/keep25.js'));
const K = keep();
const KX = 3.5, KZ = -9.0;               // the keep's place in a castle (content/castles24.js)

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };

// A part's boxes, as app.js blocksOf reads them (straight and tilted), with the castle's middle at 0 and its ground at 0.
const i16 = (b64) => { const u = Buffer.from(b64, 'base64'); return new Int16Array(u.buffer, u.byteOffset, u.length >> 1); };
function blocksOf(c) {
  const d = i16(c.d), out = [];
  for (let i = 0; i < d.length; i += 8) {
    const spec = { pos: [d[i] / 100, d[i + 1] / 100, d[i + 2] / 100], size: [d[i + 3] / 100, d[i + 4] / 100, d[i + 5] / 100] };
    if (d[i + 6]) spec.rot = [0, d[i + 6] / 100, 0];
    if (!d[i + 7]) spec.cam = false;
    out.push(spec);
  }
  const t = c.t ? i16(c.t) : [];
  for (let i = 0; i < t.length; i += 9) {
    const spec = { pos: [t[i] / 100, t[i + 1] / 100, t[i + 2] / 100], size: [t[i + 3] / 100, t[i + 4] / 100, t[i + 5] / 100], rot: [t[i + 6] / 100, t[i + 7] / 100, 0] };
    if (!t[i + 8]) spec.cam = false;
    out.push(spec);
  }
  return out;
}

function castle(id) {
  const part = W.frontier.parts.find((p) => p.id === id);
  const camp = D.world.camps.find((c) => c.id === id + '_garrison');
  const lord = D.world.world_bosses.find((b) => b.id === id + '_lord');
  // the castle's turn: from where its lord stands (the keep's middle, a little forward), as castles24.js `at` places it
  const [cx, cy, cz] = part.centre;
  const lx = KX + K.lord[0], lz = KZ + K.lord[1];
  const wx = lord.pos[0] - cx, wz = lord.pos[2] - cz;
  const psi = Math.atan2(wx, wz) - Math.atan2(lx, lz);
  // keep (x, z) to the castle's (the world's, less its middle)
  const at = (x, z, y = 0) => { const a = KX + x, b = KZ + z; return S.V.make(a * Math.cos(psi) + b * Math.sin(psi), y, -a * Math.sin(psi) + b * Math.cos(psi)); };
  const blocks = [{ pos: [0, -0.5, 0], size: [200, 1, 200] }].concat(blocksOf(part.colliders).map((b) => Object.assign(b, { pos: [b.pos[0], b.pos[1], b.pos[2]] })));
  return { part, camp, lord, psi, at, blocks, cy };
}

// Walk toward each point in turn; `near` = how close counts as there. Gives up after 4 s without headway.
function walk(C, race, start, points, near = 0.45) {
  const world = new S.World(C.blocks, null);
  const def = Object.assign({}, S.DEFINITIONS.wanderer);
  S.applyRace(def, race);
  const ctl = new S.ScriptedController();
  const ch = new S.GameCharacter(def, [start.x, start.y + 0.1, start.z], ctl);
  world.characters.push(ch);
  const dt = 1 / 60;
  let i = 0, t = 0, best = Infinity, bestAt = 0, maxY = -Infinity;
  while (i < points.length && t < 240) {
    const p = points[i], dx = p.x - ch.position.x, dz = p.z - ch.position.z, d = Math.hypot(dx, dz);
    if (d < near) { i++; best = Infinity; bestAt = t; continue; }
    if (d < best - 0.05) { best = d; bestAt = t; }
    if (t - bestAt > 4) break;
    ctl.direction = S.V.make(dx / d, 0, dz / d);
    world.step(dt);
    t += dt;
    maxY = Math.max(maxY, ch.position.y);
  }
  for (let k = 0; k < 90; k++) { ctl.direction = S.V.make(); world.step(dt); }
  return { reached: i, of: points.length, y: ch.position.y, maxY, t, pos: ch.position };
}

const X1 = K.stair1.x, X2 = K.stair2.x;                 // the middle of each stair's walking width
const s1 = K.stair1, s2 = K.stair2, F1 = K.F1, F2 = K.F2;
const along = (S0, x, n = 7) => { const out = []; for (let k = 1; k <= n; k++) out.push([x, S0.zLow + (S0.zHigh - S0.zLow) * k / n]); return out; };
const W1 = (X1 + (s1.x1 - 0.3)) / 2;                     // (a little in from the low wall: the walking line)
const W2 = (X2 + (s2.x0 + 0.3)) / 2;
const UP = [[0, 9.5], [0, 7.6], [0, 5.2], [-3.2, 5.2], [W1, 5.0], ...along(s1, W1), [W1, -4.7], [-2.5, -5.2], [2.5, -5.2], [W2, -5.0], ...along(s2, W2), [W2, 4.9], [2.0, 3.0], [0, -3.6]];
const DOWN = [[2.0, 3.0], [W2, 4.9], ...along(s2, W2).reverse(), [W2, -5.0], [2.5, -5.2], [-2.5, -5.2], [W1, -4.7], ...along(s1, W1).reverse(), [W1, 5.0], [-3.2, 5.2], [0, 5.2], [0, 7.6], [0, 9.5]];

for (const id of ['c24_thornwatch', 'c24_highcrag']) {
  const C = castle(id);
  const P = (list) => list.map(([x, z]) => C.at(x, z));
  for (const race of ['nymari', 'brann']) {
    // 1. in by the door and up both stairs to the top
    const a = walk(C, race, C.at(0, 11), P(UP));
    check(a.reached === a.of && Math.abs(a.y - F2) < 0.15, `${id} ${race}: in by the door, up both stairs to the top (${a.reached}/${a.of} points, ended at ${a.y.toFixed(2)} m, ${a.t.toFixed(0)} s)`);
    // 2. back down and out
    const b = walk(C, race, C.at(0, -3.6, F2), P(DOWN));
    check(b.reached === b.of && b.y < 0.15, `${id} ${race}: down both stairs and out of the door (${b.reached}/${b.of} points, ended at ${b.y.toFixed(2)} m)`);
    // 3. the rails round the gaps: walking straight at them you stay on the floor
    const r1 = walk(C, race, C.at(0, -1, F1), [C.at(-6.0, -1)]);
    check(Math.abs(r1.y - F1) < 0.1, `${id} ${race}: the rail round the first stair's gap holds (${r1.y.toFixed(2)} m)`);
    const r2 = walk(C, race, C.at(0, 1.4, F2), [C.at(6.0, 1.4)]);
    check(Math.abs(r2.y - F2) < 0.1, `${id} ${race}: the rail round the second stair's gap holds (${r2.y.toFixed(2)} m)`);
    // 4. all round the first floor and the top: nothing snags
    const round = (y) => [[-3.8, -5.4], [3.8, -5.4], [3.8, 0.0], [3.0, 5.4], [-3.0, 5.4], [-3.8, 1.6], [0, 0]].map(([x, z]) => C.at(x, z, y));
    const f1 = walk(C, race, C.at(0, 0, F1), round(F1).slice(0, 6).concat([C.at(0, 0)]));
    check(f1.reached === f1.of && Math.abs(f1.y - F1) < 0.1, `${id} ${race}: all round the first floor (${f1.reached}/${f1.of})`);
    const top = [[-5.4, -4.2], [-5.0, 4.2], [-3.6, 5.5], [3.8, 5.4], [3.6, -5.4], [-4.2, -5.6], [0, 0]].map(([x, z]) => C.at(x, z));
    const f2 = walk(C, race, C.at(0, 0, F2), top);
    check(f2.reached === f2.of && Math.abs(f2.y - F2) < 0.1, `${id} ${race}: all round the top (${f2.reached}/${f2.of})`);
  }
  // 5. walls: no way in through the back wall; the parapet keeps you on the top (even jumping at it)
  const w = walk(C, 'nymari', C.at(0, -11), [C.at(0, 0)]);
  const back = (w.pos.x - C.at(0, 0).x) * Math.sin(C.psi) + (w.pos.z - C.at(0, 0).z) * Math.cos(C.psi);
  check(back < -K.O + 0.1, `${id}: no way in through the back wall (stopped ${(-back).toFixed(2)} m behind the middle)`);
  {
    const world = new S.World(C.blocks, null);
    const def = Object.assign({}, S.DEFINITIONS.wanderer); S.applyRace(def, 'nymari');
    const ctl = new S.ScriptedController();
    const start = C.at(-3, 0, F2), ch = new S.GameCharacter(def, [start.x, start.y + 0.1, start.z], ctl);
    world.characters.push(ch);
    const to = C.at(-9, 0), d = Math.hypot(to.x - start.x, to.z - start.z);
    for (let k = 0; k < 360; k++) { ctl.direction = S.V.make((to.x - start.x) / d, 0, (to.z - start.z) / d); if (k % 40 === 0) ch.requestJump(); world.step(1 / 60); }
    for (let k = 0; k < 120; k++) { ctl.direction = S.V.make(); world.step(1 / 60); }
    const mid = C.at(0, 0), out = Math.hypot(ch.position.x - mid.x, ch.position.z - mid.z);
    check(Math.abs(ch.position.y - F2) < 0.1 && out < K.I, `${id}: jumping at the parapet you stay on the top (${ch.position.y.toFixed(2)} m, ${out.toFixed(2)} m from the middle)`);
  }
  // 6. the data: the lord on the top, always out; the chest there, locked by the lord, rolling its table
  check(C.lord.high === true && !C.lord.quest && Math.abs(C.lord.pos[1] - (C.cy + F2)) < 0.2, `${id}: its lord stands on the top of the keep, always there`);
  const chest = D.world.chests.find((c) => c.id === id + '_chest');
  check(!!chest && chest.guard === id + '_lord' && Math.abs(chest.pos[1] - (C.cy + F2)) < 0.05 && D.chests[chest.id] && D.loot[D.chests[chest.id].table],
    `${id}: its chest is on the top, locked by its lord, with a loot table`);
}

// 7. a chest with a table rolls it for your path when opened, again when it fills, and a save keeps it rolled
{
  global.DATA = D;
  const INV = require(path.join(HERE, 'inventory.js'));
  const spec = D.world.chests.find((c) => c.id === 'c24_highcrag_chest');
  const picks = new INV.Pickups([spec], []);
  const inv = new INV.Inventory(); inv.cls = 'magic';
  const p = picks.items[0];
  const got = picks.take(p, inv);
  const armour = got.items.filter((x) => typeof x === 'object' && INV.ITEMS[x.id] && INV.ITEMS[x.id].kind === 'armour');
  check(got.coins > 0 && armour.length === 1 && armour[0].r === 'blue' && inv.allowed(armour[0].id), `the chest gives coins and a blue piece a magic path can wear (${got.coins} coins, ${armour.map((x) => x.id).join(', ')})`);
  const saved = JSON.parse(JSON.stringify(picks.state()));
  const again = new INV.Pickups([spec], []); again.restore(saved);
  check(again.items[0].open && again.items[0].rolled, 'a save keeps the chest opened and rolled');
  picks.update(0, null); picks.update(D.chest_respawn + 1, null);
  check(!p.open && !p.rolled, 'it fills again later, to be rolled afresh');
}
process.exit(failed ? 1 : 0);
