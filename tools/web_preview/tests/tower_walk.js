// Walk test for the dig camp's watchtower (round 23, content/tower23.js): with the real collision boxes (sim.js and
// data/env.json), a player walks in through the door and up the stair inside to the lookout floor; then up the ramp
// round the outside; then back down the stair and out; and the rail round the hatch holds. Each for the thinnest and the
// broadest body (Nymari, Brann).
// Run: node tools/web_preview/tests/tower_walk.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const S = require(path.join(HERE, 'sim.js'));
const ENV = require(path.join(HERE, 'data/env.json'));
const W = ENV.r23_tower && ENV.r23_tower.walk;
if (!W) { console.log('FAIL: no tower record in data/env.json (run content/tower23.js)'); process.exit(1); }
const DEG = Math.PI / 180, [CX, , CZ] = W.C;
const at = (r, deg, y = 0) => S.V.make(CX + r * Math.cos(deg * DEG), y, CZ + r * Math.sin(deg * DEG));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };

// Walk toward each point in turn (only across the ground: the stair and the ramp take you up). `near` = how close
// counts as there. Gives up if it makes no headway for 4 s.
function walk(race, start, points, near = 0.45) {
  const world = new S.World(S.BLOCKS.concat(ENV.colliders), null);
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
  for (let k = 0; k < 90; k++) { ctl.direction = S.V.make(); world.step(dt); }      // stand still and settle
  const r = Math.hypot(ch.position.x - CX, ch.position.z - CZ), th = Math.atan2(ch.position.z - CZ, ch.position.x - CX) / DEG;
  return { reached: i, of: points.length, y: ch.position.y, maxY, t, at: ch.position, where: `r ${r.toFixed(2)} at ${th.toFixed(0)} deg` };
}

const doorOut = at(7, W.door), door = [at(4.8, W.door), at(1.4, W.door)];
for (const race of ['nymari', 'brann']) {
  // 1. in by the door, up the stair inside
  const stair = [at(2.5, W.stair_from - 14)];
  for (let phi = 6; phi <= W.stair_turn; phi += 9) stair.push(at(W.stair_mid, W.stair_from + phi));
  const top = [at(2.6, W.stair_from + W.stair_turn + 22), at(1.0, W.stair_from + W.stair_turn + 90)];
  const a = walk(race, doorOut, door.concat(stair, top));
  check(a.reached === a.of && Math.abs(a.y - W.H) < 0.2, `${race}: door and inside stair to the lookout floor (${a.reached}/${a.of} points, ended at ${a.y.toFixed(2)} m, ${a.where}, ${a.t.toFixed(0)} s)`);
  // 2. the ramp round the outside, as before (only bigger)
  const ramp = [at(W.ramp_mid + 0.6, W.ramp_foot + 14), at(W.ramp_mid, W.ramp_foot + 2)];
  for (let th = W.ramp_foot - 8; th >= W.ramp_top - 360; th -= 9) ramp.push(at(W.ramp_mid, th));
  // to the ramp's top end, then in across the landing (as the old one: its last plank meets the landing at its end)
  ramp.push(at(W.ramp_mid, W.ramp_top - 360), at(W.ramp_mid, W.ramp_top - 368), at(3.3, W.ramp_top - 6), at(1.2, W.ramp_top));
  const b = walk(race, at(8, W.ramp_foot + 25), ramp);
  check(b.reached === b.of && Math.abs(b.y - W.H) < 0.2, `${race}: ramp round the outside to the lookout floor (${b.reached}/${b.of} points, ended at ${b.y.toFixed(2)} m)`);
  // 3. back down: from the lookout floor down the stair and out of the door
  const down = [at(2.6, W.stair_from + W.stair_turn + 12)];
  for (let phi = W.stair_turn - 4; phi >= 6; phi -= 9) down.push(at(W.stair_mid, W.stair_from + phi));
  down.push(at(2.5, W.stair_from - 14), at(1.4, W.door), at(4.8, W.door), at(7, W.door));
  const c = walk(race, at(1.0, W.stair_from + W.stair_turn + 90, W.H), down);
  check(c.reached === c.of && c.y < 0.2, `${race}: down the stair and out of the door (${c.reached}/${c.of} points, ended at ${c.y.toFixed(2)} m)`);
  // 4. the rail round the hatch: walking from the middle of the floor straight at it, you stay up
  const e = walk(race, at(0.6, W.stair_from + W.stair_turn - 60, W.H), [at(2.7, W.stair_from + W.stair_turn - 60)]);
  check(e.y > W.H - 0.1, `${race}: the hatch rail keeps you on the lookout floor (${e.y.toFixed(2)} m)`);
  // 5. all round the lookout floor (its boxes meet edge to edge: none may stop you), out to the ramp's landing
  const end = W.stair_from + W.stair_turn, round = [];
  for (let th = end + 25; th <= end + 225; th += 25) round.push(at(2.6, th), at(0.4, th + 12));
  round.push(at(3.3, W.ramp_top), at(0, 0));
  const f = walk(race, at(2.6, end + 10, W.H), round);
  check(f.reached === f.of && Math.abs(f.y - W.H) < 0.1, `${race}: all round the lookout floor (${f.reached}/${f.of} points, ${f.where})`);
}
// 6. the door is a way in, the walls are not: walking straight at the middle from the far side stops at the wall
{
  const d = walk('nymari', at(7, W.door + 180), [at(0, 0)]);
  const r = Math.hypot(d.at.x - CX, d.at.z - CZ);
  check(r > 3.7, `no way in through the back wall (stopped ${r.toFixed(2)} m from the middle)`);
}
process.exit(failed ? 1 : 0);
