// Test for the opening (round 25, content/opening25.js): where a new game starts, the four quests and how they chain on
// to the main story, the tips, the hounds, the strongbox; and, with the real land (frontier.js, levelled under the wreck
// and the beacon) and the wreck's boxes, that you can climb from the start to the beacon and back, and get down to the
// strongbox. For the thinnest and the broadest body.
// Run: node tools/web_preview/tests/opening.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const S = require(path.join(HERE, 'sim.js'));
const FR = require(path.join(HERE, 'frontier.js'));
const W = require(path.join(HERE, 'data/world.json'));
const D = require(path.join(HERE, 'combat_data.json'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const O = D.opening;
if (!O) { console.log('FAIL: no opening in combat_data.json (run content/opening25.js)'); process.exit(1); }

// ------------------------------------------------------------------ the data
const ids = ['o25_1', 'o25_2', 'o25_3', 'o25_4'];
check(ids.every((id) => D.quests[id]) && ids.every((id, i) => (D.quests[id].requires || []).join() === (i ? ids[i - 1] : '')), 'four quests, each after the one before');
check(O.first === 'o25_1' && O.giver === 'o25_oswin' && D.quest_givers.o25_oswin && D.world.npcs.some((n) => n.id === 'o25_oswin' && n.role === 'giver'), 'Oswin gives the first, and stands by the broken wagon');
check(D.quests.o25_4.turn_in === 'veyli_villager' && D.quests.o25_4.then === 'thinning_the_pack' && D.quests.thinning_the_pack.giver === 'veyli_villager' &&
  !(D.quests.thinning_the_pack.requires || []).length, 'the last is handed in to Teren, who then offers the main story (still open to anyone)');
check(['o25_1', 'o25_2', 'o25_3'].every((id) => D.quests[id].tip && D.quests[id].tip.keys && D.quests[id].tip.touch) && D.quests.o25_4.tip_done, 'every step teaches something, for keys and for touch');
check(['o25_1', 'o25_3', 'o25_4'].every((id) => D.world.quest_spots[id]), 'the beacon, the ledger and Lissa have their spots');
const hounds = D.world.pockets.filter((p) => p.o25);
check(hounds.length === 1 && hounds[0].species === 'thornhound' && hounds[0].level === 1 && hounds[0].n === 3, 'three level-1 thornhounds down the hill');
const lines = Object.values(D.quests).filter((q) => q.opening).map((q) => Object.values(q.talk).join(' ')).join(' ') + O.lines.join(' ');
check(!/formless|worldbound/i.test(lines), 'nobody on the hill speaks of what they cannot know');
// nothing that hunts within 40 m of the beacon, the wreck or the strongbox but the opening's own hounds
const HUNT = new Set(['thornhound', 'thornspitter', 'sporeback', 'stonetosser', 'craghorn', 'greyhorn', 'shardmantis']);
const spots = [O.start, D.world.quest_spots.o25_1.pos, D.world.chests.find((c) => c.id === 'o25_strongbox').pos];
const near = D.world.pockets.filter((p) => !p.o25 && HUNT.has(p.species) && spots.some((s) => Math.hypot(p.pos[0] - s[0], p.pos[p.pos.length - 1] - s[2]) < 40));
check(!near.length, `no other hunters near the start, the beacon or the strongbox (${near.length})`);
check(!D.world.camps.some((c) => Math.hypot(c.pos[0] - O.start[0], c.pos[2] - O.start[2]) < 110), 'no bandit camp within 110 m of the start');

// ------------------------------------------------------------------ the strongbox rolls a coat for every path
{
  const INV = require(path.join(HERE, 'inventory.js'));
  const spec = D.world.chests.find((c) => c.id === 'o25_strongbox');
  for (const cls of ['melee', 'ranged', 'magic']) {
    const picks = new INV.Pickups([spec], []);
    const inv = new INV.Inventory(); inv.cls = cls;
    const got = picks.take(picks.items[0], inv);
    const coat = got.items.find((x) => typeof x === 'object' && /_chest$/.test(x.id));
    const draughts = got.items.filter((x) => (typeof x === 'string' ? x : x.id) === 'healing_draught').length;
    check(coat && coat.r === 'green' && inv.allowed(coat.id) && draughts === 2, `the strongbox: a green coat ${cls} can wear (${coat && coat.id}) and two draughts`);
  }
}

// ------------------------------------------------------------------ walking it, on the real land
const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const i16 = (b64) => { const u = Buffer.from(b64, 'base64'); return new Int16Array(u.buffer, u.byteOffset, u.length >> 1); };
const part = W.frontier.parts.find((p) => p.id === 'o25_wreck');
const blocks = [];
{
  const d = i16(part.colliders.d), o = part.colliders.o;
  for (let i = 0; i < d.length; i += 8) {
    const b = { pos: [o[0] + d[i] / 100, o[1] + d[i + 1] / 100, o[2] + d[i + 2] / 100], size: [d[i + 3] / 100, d[i + 4] / 100, d[i + 5] / 100] };
    if (d[i + 6]) b.rot = [0, d[i + 6] / 100, 0];
    blocks.push(b);
  }
}
function walk(race, start, points, near = 0.6) {
  const world = new S.World(blocks, null);
  world.ground = land;
  const def = Object.assign({}, S.DEFINITIONS.wanderer);
  S.applyRace(def, race);
  const ctl = new S.ScriptedController();
  const y0 = land.groundY(start[0], start[2]);
  const ch = new S.GameCharacter(def, [start[0], y0 + 0.2, start[2]], ctl);
  world.characters.push(ch);
  const dt = 1 / 60;
  let i = 0, t = 0, best = Infinity, bestAt = 0;
  while (i < points.length && t < 240) {
    const p = points[i], dx = p[0] - ch.position.x, dz = p[1] - ch.position.z, d = Math.hypot(dx, dz);
    if (d < near) { i++; best = Infinity; bestAt = t; continue; }
    if (d < best - 0.05) { best = d; bestAt = t; }
    if (t - bestAt > 5) break;
    ctl.direction = S.V.make(dx / d, 0, dz / d);
    world.step(dt);
    t += dt;
  }
  return { reached: i, of: points.length, t, pos: ch.position, ground: land.groundY(ch.position.x, ch.position.z) };
}
const line = (a, b, n) => { const out = []; for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); return out; };
const start = [O.start[0], O.start[1], O.start[2]];
const beacon = D.world.quest_spots.o25_1.pos, box = D.world.quest_spots.o25_3.pos;
// (round 44: it starts up on the shoulder, by the broken wagon; the strongbox and the hounds are down the slope)
blocks.push({ pos: [O.wagon.at[0], O.wagon.at[1] + 0.75, O.wagon.at[2]], size: O.disaster.wagon.broken.block, rot: [0, O.wagon.yaw * 180 / Math.PI, 0] });
const oswin = D.world.npcs.find((n) => n.id === 'o25_oswin').pos, pack = hounds[0].pos;
check([oswin, O.start, O.respawn, D.world.quest_spots.o25_4.pos].every((p) => Math.hypot(p[0] - O.wagon.at[0], p[2] - O.wagon.at[2]) < 7), 'you, Oswin and Lissa are all by the broken wagon');
check(!/rolled|over the edge with|on this leg. Listen: up/.test(lines) && /my strongbox went over the edge/i.test(D.quests.o25_3.talk.offer), 'nobody says the wagon rolled down the hill any more');
for (const race of ['nymari', 'brann']) {
  const bk = [beacon[0], beacon[2]], st = [start[0], start[2]], bx = [box[0] + 1.2, box[2]];
  const over = walk(race, start, line(st, bk, 6));
  check(over.reached === over.of && Math.abs(over.pos.y - beacon[1]) < 0.6, `${race}: from the wagon along the shoulder to the beacon (${over.reached}/${over.of}, ${over.t.toFixed(0)} s)`);
  const back = walk(race, beacon, line(bk, st, 6));
  check(back.reached === back.of, `${race}: and back to Oswin (${back.reached}/${back.of})`);
  const off = [bk[0], bk[1] + 5], sb = walk(race, start, [...line(st, off, 6), ...line(off, bx, 10)]);
  check(sb.reached === sb.of, `${race}: down the slope to the strongbox (${sb.reached}/${sb.of}, ${sb.t.toFixed(0)} s)`);
  const hd = walk(race, [box[0], 0, box[2] + 2], line([box[0], box[2] + 2], [pack[0], pack[2]], 6), 1.5);
  check(hd.reached === hd.of, `${race}: on down to the hounds (${hd.reached}/${hd.of})`);
  const climb = walk(race, [box[0] + 1.2, 0, box[2]], [...line(bx, off, 10), ...line(off, st, 6)]);
  check(climb.reached === climb.of, `${race}: and back up to the wagon (${climb.reached}/${climb.of}, ${climb.t.toFixed(0)} s)`);
}
// the way down to the camp: there is one (on a 3 m grid, round barriers and slopes too steep to walk), and it is not
// much longer than the straight line
{
  const G = 3, x0 = Math.min(0, start[0]) - 150, x1 = Math.max(0, start[0]) + 150, z0 = Math.min(0, start[2]) - 150, z1 = Math.max(0, start[2]) + 150;
  const nx = Math.ceil((x1 - x0) / G), nz = Math.ceil((z1 - z0) / G), seen = new Int32Array(nx * nz).fill(-1);
  const cell = (x, z) => [Math.round((x - x0) / G), Math.round((z - z0) / G)];
  const free = (i, j) => { const x = x0 + i * G, z = z0 + j * G; return land.inside(x, z) && !land.barrierAt(x, z); };
  const [si, sj] = cell(start[0], start[2]), [ti, tj] = cell(0, 0);
  const q = [si + sj * nx]; seen[q[0]] = 0;
  let found = -1;
  for (let h = 0; h < q.length && found < 0; h++) {
    const k = q[h], i = k % nx, j = (k - i) / nx, y = land.groundY(x0 + i * G, z0 + j * G);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, n = a + b * nx;
      if (a < 0 || b < 0 || a >= nx || b >= nz || seen[n] >= 0 || !free(a, b)) continue;
      if (Math.abs(land.groundY(x0 + a * G, z0 + b * G) - y) > G * Math.tan(44 * Math.PI / 180)) continue;
      seen[n] = seen[k] + 1;
      if (Math.hypot(a - ti, b - tj) * G < 25) { found = seen[n] * G; break; }
      q.push(n);
    }
  }
  const straight = Math.hypot(start[0], start[2]);
  check(found > 0 && found < straight * 1.8, `there is a way down to the camp on foot (${found > 0 ? Math.round(found) + ' m on the grid, ' + Math.round(straight) + ' m as the crow flies' : 'none found'})`);
}
process.exit(failed ? 1 : 0);
