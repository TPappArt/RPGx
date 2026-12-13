// Test for round 39 (owner, 2026-12-13: "i never use the lab, you can take it out ... add fall damagr ... unlock things
// over time too. add the parry too"): the parry (blows, shots, a boss's wedge and charge; the wait after a miss; the
// riposte), a hurt no armour softens (a fall), the unlocks' data. (What you see: check_round39.py.)
// Run: node tools/web_preview/tests/round39.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const C = require(path.join(HERE, 'combat.js'));
const S = require(path.join(HERE, 'sim.js'));
const B = require(path.join(HERE, 'bossfight.js'));
const V = S.V;

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const FLOOR = [{ pos: [0, -0.5, 0], size: [160, 1, 160], color: 'floor' }];
const DT = 1 / 60;
const P = D.parry;

function arena(foeId, at = [0, 0, 1.6]) {
  const world = new S.World(FLOOR, null);
  const pch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
  world.characters.push(pch);
  const cw = new C.CombatWorld(world, 39);
  const pc = cw.addPlayer(pch);
  pc.maxHealth = pc.health = 5000;
  pc.resKind = Object.keys((D.resource || {}).kinds || { melee: 1 })[0];
  const foe = foeId ? cw.spawn(foeId, at, { yaw: Math.PI }) : null;
  if (foe) cw.becomeHostile(foe, pc);
  const run = (secs, each) => { for (let k = 0; k < secs * 60; k++) { world.step(DT); if (each && each(k * DT) === false) break; } };
  return { world, cw, pc, pch, foe, run };
}
const melee = Object.keys(D.enemies).find((k) => { const e = D.enemies[k]; return e.attack && !e.attack.ranged && e.behaviour !== 'ranged' && !/dummy/.test(k) && e.attack.windup >= 0.35; });
const ranged = Object.keys(D.enemies).find((k) => { const e = D.enemies[k]; return e.attack && (e.attack.ranged || e.behaviour === 'ranged') && !/dummy/.test(k); });

// ------------------------------------------------------------------ the data
check(P && P.window > 0 && P.cue >= P.window - 1e-9 && P.cooldown > P.window && P.riposte > 1 && P.reflect > 1,
  `the parry's numbers: a ${P.window} s window, the star shown ${P.cue} s before, ${P.cooldown} s after a miss, riposte x${P.riposte}, shots back x${P.reflect}`);

// ------------------------------------------------------------------ a blow parried
{
  const A = arena(melee);
  let parried = 0, hit = 0, pressed = false;
  const stunEvents = [];
  A.run(6, () => {
    const a = A.foe.action;
    if (!pressed && a && a.type === 'attack' && !a.fired && a.hitAt - a.t < P.cue * 0.6) { pressed = A.cw.parry(A.pc); }
    for (const e of A.cw.events) {
      if (e.type === 'parry') parried++;
      if (e.type === 'damage' && e.target === A.pc) hit++;
      if (e.type === 'stun' && e.who === A.foe) stunEvents.push(e.seconds);
    }
    A.cw.events.length = 0;
    if (parried) return false;
  });
  check(pressed && parried === 1 && hit === 0, `${melee}'s blow, parried as the star shows: it does nothing`);
  check(A.foe.stunLeft > 0 && stunEvents[0] === P.stun, `the foe reels (${P.stun} s)`);
  check(A.pc.riposteUntil > A.cw.time && A.pc.res >= P.fill - 1e-6, `your next hit is a riposte, and your bar fills (${A.pc.res})`);
  A.foe.maxHealth = A.foe.health = 1e5;
  const before = A.foe.health;
  const dealt = A.cw.dealDamage(A.pc, A.foe, 100, { roll: false });
  const again = A.cw.dealDamage(A.pc, A.foe, 100, { roll: false });
  check(dealt >= 100 * P.riposte - 1 && again < dealt && before > A.foe.health, `it does ${P.riposte} times (${dealt}), once (then ${again})`);
  A.run(0.1);
  check(A.cw.parry(A.pc), 'after a good parry you can parry again a moment later (chain them), not after the miss\'s wait');
}
{
  const A = arena(melee);
  A.cw.parry(A.pc);
  A.run(P.window + 0.05);
  check(!A.cw.parrying(A.pc) && !A.cw.parry(A.pc), `pressed with nothing coming: no parry again for ${P.cooldown} s`);
  A.run(P.cooldown);
  check(A.cw.parry(A.pc), '... then you can');
  // too early: the window is over before the blow lands
  const B2 = arena('brute');
  let hit = 0, pressed = false;
  B2.run(6, () => {
    const a = B2.foe.action;
    if (!pressed && a && a.type === 'attack' && !a.fired && a.t < 0.03 && a.hitAt > P.window + 0.1) pressed = B2.cw.parry(B2.pc);
    for (const e of B2.cw.events) if (e.type === 'damage' && e.target === B2.pc) hit++;
    B2.cw.events.length = 0;
    if (hit) return false;
  });
  check(pressed && hit === 1, 'pressed too early (as it starts its swing): the blow lands');
}
// ------------------------------------------------------------------ a shot parried flies back
if (ranged) {
  const A = arena(ranged, [0, 0, 12]);
  let flew = 0, back = 0, hurtMe = 0;
  A.run(8, () => {
    for (const s of A.cw.projectiles) {
      if (s.owner === A.foe && Math.hypot(s.pos.x - A.pch.position.x, s.pos.z - A.pch.position.z) < s.speed * P.cue * 0.5) A.cw.parry(A.pc);
    }
    for (const e of A.cw.events) {
      if (e.type === 'parry' && e.how === 'shot') flew++;
      if (e.type === 'damage' && e.target === A.foe && e.kind === 'parry') back++;
      if (e.type === 'damage' && e.target === A.pc) hurtMe++;
    }
    A.cw.events.length = 0;
    if (back) return false;
  });
  check(flew >= 1 && back === 1 && hurtMe === 0, `${ranged}'s shot, parried, flies back and hits it (${flew}, ${back})`);
} else check(false, 'a ranged foe to test with');

// ------------------------------------------------------------------ a boss's wedge and charge
function bossArena(moves) {
  const id = 'zz39_' + Math.random().toString(36).slice(2, 8);
  B.BOSSES[id] = { body: 'person', enemy: 'r23_garrow', name: 'Tester', level: 10, wake_in: 2, lines: { start: 's', reset: 'r', down: 'd' }, phases: [{ at: 1, moves }] };
  const A = arena(null);
  A.pch.position = V.make(0, 0, -3);
  const host = { cw: A.cw, spec: { origin: [0, 0, 0], levels: [10] } };
  const f = new B.BossFight(host, { spec: { r: 14 }, centre: V.make(0, 0, 0), index: 0, members: [] }, id, 10);
  const boss = f.spawn([0, 0, 1], Math.PI);
  boss.maxHealth = boss.health = 5000;
  A.cw.becomeHostile(boss, A.pc);
  A.runB = (secs, each) => { for (let k = 0; k < secs * 60; k++) { A.world.step(DT); f.update(DT); if (each && each() === false) break; } };
  return Object.assign(A, { f, boss });
}
{
  const A = bossArena([{ kind: 'cone', name: 'Sweep', range: 5, angle: 110, windup: 0.8, damage: 30, every: 30, first: 0.2 }]);
  let parried = 0, hit = 0;
  A.runB(3, () => {
    if (A.f.mood === 'cone' && !A.f.hit && A.f.wind - A.f.moodT < P.cue * 0.5) A.cw.parry(A.pc);
    for (const e of A.cw.events) { if (e.type === 'parry' && e.how === 'boss') parried++; if (e.type === 'damage' && e.target === A.pc && e.kind === 'cone') hit++; }
    A.cw.events.length = 0;
    if (parried) return false;
  });
  check(parried === 1 && hit === 0 && A.boss.stunLeft > 0, "a boss's wedge parried: nothing lands, it reels");
}
{
  const A = bossArena([{ kind: 'line', name: 'Charge', length: 12, width: 2.4, windup: 0.8, damage: 30, knockback: 4, every: 30, speed: 15, min_range: 2, past: 3, first: 0.2 }]);
  A.pch.position = V.make(0, 0, -6);
  let parried = 0, hit = 0;
  A.runB(4, () => {
    if (A.f.mood === 'line' && !A.f.hit && A.f.moodT > A.f.wind && C.edgeDist(A.boss.ch, A.pc.ch) < 15 * P.cue * 0.6) A.cw.parry(A.pc);
    for (const e of A.cw.events) { if (e.type === 'parry' && e.how === 'charge') parried++; if (e.type === 'damage' && e.target === A.pc && e.kind === 'charge') hit++; }
    A.cw.events.length = 0;
    if (parried) return false;
  });
  A.runB(0.1);
  check(parried === 1 && hit === 0 && A.f.mood === 'stunned', "a boss's charge into your parry: it reels as if it ran into a wall");
}

// ------------------------------------------------------------------ a hurt nothing softens (a fall)
{
  const A = arena(null);
  A.pc.takenMultiplier = () => 0.1;           // (heavy armour)
  A.pc.guardUntil = A.cw.time + 10; A.pc.guardCut = 0.5;
  const took = A.cw.hurt(A.pc, 1000, 'fall');
  check(took === 1000 && A.pc.health === 4000, 'a fall takes what it takes: no armour, no ward');
  A.cw.hurt(A.pc, 5000, 'fall');
  check(A.pc.dead && A.cw.events.some((e) => e.type === 'death' && e.who === A.pc && !e.killer), 'a fall can knock you out (nobody did it)');
  const F = D.fall;
  const at = (m) => Math.max(0, m - F.safe) * F.per_m;
  check(at(F.safe) === 0 && at(10) > 0.2 && at(10) < 0.35 && at(21) >= 1 && at(16) < 1, `falls: ${F.safe} m unhurt, 10 m takes ${Math.round(at(10) * 100)}%, about 20 m all of it`);
  check(F.fee > 0 && F.fee <= 0.1 && F.fee_cap_per_level > 0 && D.durability.death > 0, `knocked out: the healer takes ${F.fee * 100}% of your coins (at most ${F.fee_cap_per_level} a level); gear wears ${D.durability.death}%`);
}

// ------------------------------------------------------------------ the unlocks
{
  const U = D.unlocks;
  check(U.length >= 6 && U.every((u) => u.id && u.title && u.text && u.level >= 2), `things open over time: ${U.map((u) => `${u.title} (${u.level})`).join(', ')}`);
  check(U.every((u, i) => !i || U[i - 1].level <= u.level), 'in the order they open');
  check(D.start.held_back.every((id) => U.some((u) => (u.gives || []).includes(id)) && D.start.items.includes(id)), 'each tool held back from a new game comes with its unlock');
  check(U.every((u) => (u.gives || []).every((id) => D.items[id])), 'and is a real item');
  const den = U.find((u) => u.id === 'dungeon');
  const firstDen = Math.min(...Object.values(D.dungeons).map((d) => (d.levels || [99])[0]));
  check(den && den.level <= firstDen, `dungeons open by the first dungeon's level (${den && den.level} <= ${firstDen})`);
}

console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
