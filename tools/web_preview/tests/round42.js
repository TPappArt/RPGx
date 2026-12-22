// Test for round 42 (owner, 2026-12-22: "make the questlines more interactive and with a better player experience. fix the
// combat loop too"): your own strikes and the combo, a foe's guard, the breaker from level 1, a crowd taking turns; clues,
// leaders, deals, all kept in a save. (The look, the buttons, word by runner: check_round42.py.)
// Run: node tools/web_preview/tests/round42.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const C = require(path.join(HERE, 'combat.js')), S = require(path.join(HERE, 'sim.js')), Q = require(path.join(HERE, 'quests.js'));
const D = C.DATA, DT = 1 / 60;
let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const FLOOR = [{ pos: [0, -0.5, 0], size: [200, 1, 200] }];
function arena(foes, hp = 500) {
  const world = new S.World(FLOOR, null), pch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
  world.characters.push(pch);
  const cw = new C.CombatWorld(world, 42), pc = cw.addPlayer(pch);
  pch.controller = { updateIntent: (ch) => ch.setMoveInput(C.playerMove ? C.playerMove(pc, S.V.make()) : S.V.make(), true) };
  pc.maxHealth = pc.health = hp; pc.resKind = 'melee'; pc.setWeapon('sword');
  const list = foes.map(([id, at]) => { const f = cw.spawn(id, at, { yaw: Math.PI }); cw.becomeHostile(f, pc); return f; });
  const log = [];
  const run = (secs, each) => { for (let k = 0; k < secs * 60; k++) { world.step(DT); log.push(...cw.events.map((e) => Object.assign({ at: cw.time }, e))); cw.events.length = 0; if (each && each() === false) return cw.time; } return cw.time; };
  return { world, cw, pc, list, log, run };
}

// ------------------------------------------------------------------ the strike and the combo
{
  const A = arena([['bandit', [0, 0, 1.8]]]), f = A.list[0];
  f.maxHealth = f.health = 1e5; A.pc.maxHealth = A.pc.health = 1e5; A.cw.random = () => 0.5;
  A.pc.strike();                                             // (before the first step: no swing of its own first)
  A.run(6, () => { A.pc.strike(); f.poise = 0; });
  const mine = A.log.filter((e) => e.type === 'damage' && e.source === A.pc).map((e) => e.amount), heavy = A.log.filter((e) => e.type === 'heavy').length;
  check(mine.length >= 4 && Math.abs(mine[2] / mine[0] - D.combo.damage[2]) < 0.12 && Math.abs(mine[1] / mine[0] - D.combo.damage[1]) < 0.12, `three strikes make a combo, the third the heavy one (${mine.slice(0, 4).join(', ')})`);
  check(heavy >= 1, 'the heavy blow is told to the page (a kick, a sweep)');
}
const kill = (press) => {
  const A = arena([['bandit', [0, 0, 1.8]]]);
  A.pc.maxHealth = A.pc.health = 1e5; A.pc.engage(A.list[0]);
  A.run(40, () => { if (press) { if (A.pc.finishable()) A.pc.finish(); else A.pc.strike(); } if (A.list[0].dead) return false; });
  return A.cw.time;
};
const tAuto = kill(false), tPress = kill(true);
check(tPress < tAuto * 0.8 && tPress > tAuto * 0.35, `pressing is worth it, and doing nothing still works: a bandit falls in ${tPress.toFixed(1)} s against ${tAuto.toFixed(1)} s`);
{
  const A = arena([['bandit', [0, 0, 1.4]], ['bandit', [0.9, 0, 1.3]]]);
  A.list.forEach((f) => { f.maxHealth = f.health = 1e5; }); A.pc.maxHealth = A.pc.health = 1e5; A.pc.engage(A.list[0]);
  A.run(8, () => { A.pc.strike(); });
  check(A.log.some((e) => e.type === 'damage' && e.source === A.pc && e.target !== A.pc.target), 'the third blow catches the other one in front of you too');
}
{
  const A = arena([]);
  check(A.pc.strike() === 'none', 'nobody there: nothing to strike');
  const calm = A.cw.spawn('bandit', [0, 0, 9], {});
  check(A.pc.strike() === 'none' && calm.state !== 'hostile', 'someone minding their own business nine metres off is left alone');
}

// ------------------------------------------------------------------ the guard
{
  const A = arena([['bandit', [0, 0, 1.6]]]), f = A.list[0];
  f.maxHealth = f.health = 1e5;
  for (let k = 0; k < 20 && !f.broken(); k++) A.cw.dealDamage(A.pc, f, 5, { basic: true, strike: true });
  check(f.broken() && f.staggered() && A.pc.finishable() === f, 'an ordinary foe whose guard breaks reels, at any health, and can be executed');
  const E = arena([['bandit', [0, 0, 1.6]]]), e = E.list[0];
  C.makeElite(e); e.maxHealth = e.health = 1e5;
  for (let k = 0; k < 60 && !e.broken(); k++) E.cw.dealDamage(E.pc, e, 5, { basic: true, strike: true });
  check(e.broken() && !e.staggered() && !E.pc.finishable(), 'an elite only stands open: no execution');
  E.cw.random = () => 0.5;
  const open = E.cw.dealDamage(E.pc, e, 100, { basic: true }); e.brokenUntil = 0; const shut = E.cw.dealDamage(E.pc, e, 100, { basic: true });
  check(Math.abs(open / shut - D.guard.open) < 0.05, `and takes ${Math.round(D.guard.open * 100 - 100)}% more from everything (${open} against ${shut})`);
  check(!E.cw.wearGuard(e, 'heavy', E.pc) && (e.poise || 0) === 0, 'it cannot be broken again at once');
}
{
  const A = arena([['bandit', [0, 0, 1.6]]]), f = A.list[0], spec = D.specials[D.breakers.melee];
  f.maxHealth = f.health = 1e5;
  A.pc.abilityFor = (slot) => (slot === 1 ? { id: D.breakers.melee, spec, values: Object.assign({}, spec.params), name: spec.name, slot, cooldown: spec.cooldown, power: 1, refund: 0, free: true } : null);
  A.pc.engage(f); A.pc.res = 0;
  check(A.pc.useAbility(1) === 'ok', 'the breaker works with an empty bar, on any button');
  A.run(0.5);
  check((f.poise || 0) >= spec.params.breaker, `and wears down more guard than any blow (${Math.round(f.poise)} of ${D.guard.foe})`);
  check(['melee', 'ranged', 'magic'].every((k) => D.specials[D.breakers[k]]), 'each path has one');
}
{
  const A = arena([0, 1, 2, 3, 4].map((k) => ['bandit', [Math.sin(k * 1.25) * 1.3, 0, Math.cos(k * 1.25) * 1.3]]));
  A.pc.maxHealth = A.pc.health = 1e5; A.list.forEach((f) => { f.maxHealth = f.health = 1e5; });
  let most = 0, swings = 0;
  A.run(12, () => { most = Math.max(most, A.list.filter((f) => f.action && f.action.type === 'attack' && !f.action.fired).length); });
  swings = A.log.filter((e) => e.type === 'attack' && e.who !== A.pc).length;
  check(most <= D.combo.at_once && swings > 15, `five round you: never more than ${most} mid-swing at once, and they do keep coming (${swings} swings in 12 s)`);
}

// ------------------------------------------------------------------ quests
{
  const clued = Object.entries(D.quests).filter(([, q]) => q.goal.clues);
  check(clued.length >= 8 && clued.every(([, q]) => q.goal.count === q.goal.clues.length && q.goal.clues.every((c) => c.name && c.text.length > 30)), `${clued.length} places have three things to look at, each with its own words`);
  check(!/formless|ancients|worldbound|caretaker/i.test(clued.map(([, q]) => q.goal.clues.map((c) => c.text).join(' ')).join(' ')), 'they say what is there, never what it is');
  const id = clued.find(([, q]) => q.goal.place === 'ruin_hill')[0], log = new Q.QuestLog();
  log.state[id] = { stage: 'active', count: 0 };
  log.onReach('ruin_hill');
  check(log.count(id) === 0, 'walking up is not enough');
  check(log.onClue(id, 1) && !log.onClue(id, 1) && log.count(id) === 1, 'each counts once');
  const back = Q.QuestLog.load(log.save());
  check(back.count(id) === 1 && back.clues(id).includes(1) && back.onClue(id, 0) && back.onClue(id, 2) && back.stage(id) === 'ready', 'kept in a save; all three seen: ready');
  const old = Q.QuestLog.load({ [id]: { stage: 'active', count: 0 } });
  check(old.count(id) === 0 && old.stage(id) === 'active' && Q.QuestLog.load({ [id]: { stage: 'ready', count: 1 } }).stage(id) === 'ready', 'an older save goes on where it was');
}
{
  const led = Object.entries(D.quests).filter(([, q]) => q.goal.leader), log = new Q.QuestLog(), id = 'thinning_the_pack', q = D.quests[id];
  check(led.length >= 50, `${led.length} "defeat" quests end with whoever leads them`);
  log.accept(id);
  for (let k = 0; k < 10; k++) log.onDefeat({ wild: { species: q.goal.species } });
  check(log.count(id) === q.goal.count - 1 && log.stage(id) === 'active', `any number of the pack counts up to the last but one (${log.count(id)} of ${q.goal.count})`);
  log.onDefeat({ wild: { species: q.goal.species }, questLeader: id });
  check(log.stage(id) === 'ready', `${q.goal.leader} down: done`);
}
{
  const id = Object.keys(D.quests).find((k) => !D.quests[k].main && !D.quests[k].path && !(D.quests[k].requires || []).length && D.quests[k].reward.coins >= 20 && !D.quests[k].min_level && !D.quests[k].repeat), log = new Q.QuestLog(), base = log.reward(id).coins;
  log.accept(id); log.deal(id, 'more'); const more = log.reward(id).coins; log.deal(id, 'free'); const free = Q.QuestLog.load(log.save()).reward(id).coins;
  check(more === Math.round(base * 1.25) && free === 0 && D.deals.more.morale < 0 && D.deals.free.morale > 0, `a deal: ${base} coins, ${more} if you ask for more (morale down), none if you do it for nothing (morale up), kept in a save`);
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
