// Test for round 40 (owner, 2026-12-13: "Add a world that chamges visibly ... Lets makr it start in the middle of a
// disaster like you mentioned"): the disaster's places and its first boss; the rift scars; the world's mood.
// (The scene itself, the sky, the towns: check_round40.py.)
// Run: node tools/web_preview/tests/round40.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const W = require(path.join(HERE, 'data/world.json'));
const FR = require(path.join(HERE, 'frontier.js'));
const C = require(path.join(HERE, 'combat.js'));
const S = require(path.join(HERE, 'sim.js'));
const B = require(path.join(HERE, 'bossfight.js'));
const STY = require(path.join(HERE, 'story.js'));
const V = S.V;

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);

// ------------------------------------------------------------------ the disaster
const O = D.opening, X = O.disaster;
{
  check(!!X && X.lines.length >= 3 && X.button && X.say && ['quake', 'wagon', 'tear', 'hounds', 'parry', 'boss', 'closed', 'beacon'].every((k) => X.say[k]),
    'a new game opens with the disaster: its words, and a line for each moment');
  const beacon = [478, 0, -44];
  check(flat(X.start, beacon) < 40 && flat(X.rift, beacon) < 40 && Math.abs(X.start[1] - land.groundY(478, -44)) < 4, 'up on the beacon\'s shoulder, by the beacon');
  const flatness = (p, r) => { let lo = 1e9, hi = -1e9; for (let a = 0; a < 16; a++) for (const k of [0.5, 1]) { const y = land.groundY(p[0] + Math.cos(a * Math.PI / 8) * r * k, p[2] + Math.sin(a * Math.PI / 8) * r * k); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
  check(flatness(X.centre, 9) < 1.2, `the shoulder is flat enough to fight on (${flatness(X.centre, 9).toFixed(2)} m over 9 m)`);
  check([X.start, X.rift, X.centre, X.oswin, X.lissa].every((p) => land.waterAt(p[0], p[2]) === null && Math.abs(land.groundY(p[0], p[2]) - p[1]) < 0.3), 'everyone stands on dry ground');
  check(flat(X.wagon.edge, beacon) < 20 && X.wagon.edge[1] < X.wagon.at[1], 'the wagon goes over the edge, downhill, by the beacon');
  check(X.quake.hurt > 0 && X.quake.hurt <= 0.12 && X.quake.rocks >= 5, `falling rocks hurt (${X.quake.hurt * 100}% each) but cannot kill a careful newcomer`);
  check(D.wildlife[X.hounds.species] && X.hounds.count === 3, 'three rift-touched thornhounds');
  const wb = D.world.world_bosses.find((b) => b.id === X.boss), bs = D.bosses[X.boss];
  check(wb && wb.opening && bs && flat(wb.pos, X.rift) < 1 && wb.r >= 9, `the Riftborn: a world boss of its own by the rift, out only for the disaster (r ${wb && wb.r})`);
  const kinds = bs.phases.flatMap((p) => p.moves.map((m) => m.kind));
  check(bs.phases.length === 2 && kinds.includes('cone') && kinds.includes('blink') && kinds.includes('ring') && kinds.includes('line'), `its kit: ${[...new Set(kinds)].join(', ')} (a cleave to parry, a charge, a pulse, a step through the rift)`);
  check(bs.phases.every((p) => p.moves.every((m) => (m.length || 0) <= wb.r && (m.radius || 0) <= 5)), 'its moves fit the shoulder');
  check(D.quests.o25_1 && D.quests.o25_1.goal.spot === 'o25_1', 'after it, the beacon (round 25\'s first step) is the first quest');
}
// the Riftborn fought through, headless: every move, no errors; a newcomer can stand it
{
  const id = X.boss, wb = D.world.world_bosses.find((b) => b.id === id);
  const world = new S.World([{ pos: [0, -0.5, 0], size: [80, 1, 80], color: 'floor' }], null);
  const pch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, -3], null);
  world.characters.push(pch);
  const cw = new C.CombatWorld(world, 40);
  const pc = cw.addPlayer(pch);
  pc.maxHealth = pc.health = 1e6;
  const f = new B.BossFight({ cw, spec: { origin: [0, 0, 0], levels: [wb.level] } }, { spec: { r: wb.r, kind: 'clearing', pillars: [] }, centre: V.make(0, 0, 0), index: -1, members: [] }, id, wb.level);
  const boss = f.spawn([0, 0, 2], Math.PI);
  cw.becomeHostile(boss, pc);
  const used = new Set();
  let worst = 0, err = null;
  for (let k = 0; k < 60 * 90 && !err; k++) {
    try { world.step(1 / 60); f.update(1 / 60); } catch (e) { err = e.message; }
    if (k % 20 === 0) { const a = k / 60 * 0.4; pch.position = V.make(Math.cos(a) * 4, 0, Math.sin(a) * 4); }
    if (f.move) used.add(`${f.phase}:${f.move.kind}`);
    for (const e of cw.events) if (e.type === 'damage' && e.target === pc) worst = Math.max(worst, e.amount);
    cw.events.length = 0;
    if (k === 60 * 45) boss.health = boss.maxHealth * 0.45;
    pc.health = pc.maxHealth;
  }
  const want = D.bosses[id].phases.flatMap((p, i) => p.moves.map((m) => `${i + 1}:${m.kind}`));
  check(!err && want.every((w) => used.has(w)), `the Riftborn uses its whole kit and never breaks${err ? ': ' + err : ''} (${[...used].join(' ')})`);
  check(worst >= 30 && worst <= 500 * 0.15, `its heaviest blow takes about a tenth of a new character's 500 health (${worst})`);
  check(boss.maxHealth >= 600 && boss.maxHealth <= 1400, `its health suits a first boss (${boss.maxHealth})`);
}

// ------------------------------------------------------------------ the rift scars
{
  const SC = D.world.scars, areas = D.world.areas.filter((a) => a.levels);
  check(SC.length === areas.length && new Set(SC.map((s) => s.area)).size === SC.length, `a rift scar in each region (${SC.length})`);
  const inArea = (s) => { const a = areas.find((x) => x.id === s.area); return s.pos[0] >= a.rect[0] && s.pos[0] < a.rect[1] && s.pos[2] >= a.rect[2] && s.pos[2] < a.rect[3]; };
  check(SC.every(inArea), 'each inside its region');
  check(SC.every((s) => land.waterAt(s.pos[0], s.pos[2]) === null && !land.deepSea(s.pos[0], s.pos[2])), 'each on dry land');
  const towns = D.world.places.filter((p) => ['town', 'camp', 'castle', 'dungeon'].includes(p.kind));
  const nearest = Math.min(...SC.map((s) => Math.min(...towns.map((t) => Math.hypot(t.pos[0] - s.pos[0], t.pos[1] - s.pos[2]) - (t.r || 20)))));
  check(nearest > 40, `clear of towns, camps, castles and dungeons (the nearest ${Math.round(nearest)} m past one's edge)`);
  const byLevel = SC.slice().sort((a, b) => a.level - b.level);
  check(byLevel.every((s, i) => !i || byLevel[i - 1].opens_at <= s.opens_at), 'they open as the story reaches their regions (earlier regions first)');
  check(SC.every((s) => s.opens_at >= 1 && s.opens_at <= 30 && s.level >= 1), 'each opens somewhere in the main story');
  const SCK = D.scar;
  check(SCK.guards.every((g) => g.every((id) => D.enemies[id])) && SCK.near > 20 && SCK.reward.coins[0] > 0 && SCK.sooner > 0, 'their guards are real riftsworn; closing one pays; low morale opens them sooner');
}

// ------------------------------------------------------------------ the world's mood
{
  const M = D.mood;
  const m = (s, v) => STY.mood(s, 30, v, M);
  check(m(0, 0).dread === 0 && m(0, 0).hope === 0, 'a new world: neither dark nor bright');
  check(m(10, 0).dread < m(20, 0).dread && m(20, 0).dread < m(30, 0).dread, `it darkens as the main story goes on (${[10, 20, 30].map((s) => m(s, 0).dread.toFixed(2)).join(', ')})`);
  check(m(15, -60).dread > m(15, 0).dread && m(15, 60).dread < m(15, 0).dread, 'low morale darkens it more; high morale holds it back');
  check(m(30, -100).dread === 1 && m(30, -100).dread > M.ash, 'at the worst: as dark as it goes, and ash falls');
  check(m(5, 90).hope > 0.5 && m(5, 10).hope === 0, 'high morale brightens it');
  check(M.rift >= 0.7, 'a rift tearing open nearby darkens the sky at once');
}

console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
