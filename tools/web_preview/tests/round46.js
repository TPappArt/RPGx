// Test for round 46 (owner, 2026-12-23, a list after playing): Execute (only a weakened foe, never from a guard breaker, not
// again for a while); beasts called up have a body; the levels things open at, the two lowest dungeons and the quests into
// them; what the Riftborn leaves.   Run: node tools/web_preview/tests/round46.js
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json')), C = require(path.join(HERE, 'combat.js')), S = require(path.join(HERE, 'sim.js'));
const WL = require(path.join(HERE, 'wildlife.js')), CR = require(path.join(HERE, 'data/creatures.json')).species, IC = require(path.join(HERE, 'icons.js'));
let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
function arena(n = 1) {
  const world = new S.World([{ pos: [0, -0.5, 0], size: [80, 1, 80], color: 'floor' }], null);
  const you = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null); world.characters.push(you);
  const cw = new C.CombatWorld(world, 46), pc = cw.addPlayer(you); pc.setWeapon('sword'); pc.maxHealth = pc.health = 1e5;
  const foes = []; for (let k = 0; k < n; k++) foes.push(cw.spawn('bandit', [k * 1.2 - 0.6, 0, 1.5], { hostileTo: pc }));
  return { world, cw, pc, foes };
}
// ---- Execute
{
  const { cw, pc, foes: [f] } = arena(); cw.random = () => 0.5;
  for (let k = 0; k < 12 && !f.broken(); k++) { f.health = f.maxHealth; cw.dealDamage(pc, f, 5, { kind: 'special', breaker: 48, roll: false }); }
  check(f.broken() && !f.staggered() && !pc.finishable(), 'a broken guard at full health: open, but no Execute');
  const g = arena().cw && arena(), h = g.foes[0]; h.guardMax = () => 0;
  h.health = Math.floor(h.maxHealth * 0.15);
  g.cw.dealDamage(g.pc, h, 1, { kind: 'special', breaker: 48, roll: false });
  check(!h.staggered(), 'Shoulder Charge on a weakened foe: no Execute either');
  g.cw.dealDamage(g.pc, h, 1, { kind: 'special', roll: false });
  check(h.staggered() && g.pc.finishable() === h, 'any other hard hit on a foe at a fifth of its health: Execute');
}
{
  const { cw, pc, world, foes: [a, b] } = arena(2); cw.random = () => 0.5;
  for (const f of [a, b]) { f.guardMax = () => 0; f.health = Math.floor(f.maxHealth * 0.15); }
  cw.dealDamage(pc, a, 1, { kind: 'special', roll: false }); pc.finish(a);
  for (let k = 0; k < 90; k++) world.step(1 / 60);
  b.health = Math.floor(b.maxHealth * 0.15); cw.dealDamage(pc, b, 1, { kind: 'special', roll: false });
  check(a.dead && !b.staggered(), 'right after one execution, not another');
  for (let k = 0; k < 60 * D.weight.finish_every; k++) { b.health = b.maxHealth; pc.engaged = false; world.step(1 / 60); }
  b.health = Math.floor(b.maxHealth * 0.15); cw.dealDamage(pc, b, 1, { kind: 'special', roll: false });
  check(b.staggered(), `${D.weight.finish_every} s later, yes`);
}
// ---- a body for everything that can be called up
{
  const { cw, pc } = arena(0), w = new WL.Wilds(cw, { wildlife: [] }, CR), none = [];
  for (const sp of Object.keys(D.wildlife)) {
    if (!D.wildlife[sp].attack || !CR[D.wildlife[sp].model || sp]) continue;
    const c = w.summon({ level: 5, members: [], species: sp, pos: [0, 0, 8], r: 8 }, sp, [0, 0, 8], pc);
    if (!CR[c.wild.model]) none.push(sp);
  }
  check(!none.length, `every beast called into a fight has a body${none.length ? ': not ' + none.join(', ') : ''}`);
}
// ---- what opens when; dungeons and their quests
{
  const L = Object.fromEntries(D.unlocks.map((u) => [u.id, u.level]));
  check(L.dungeon === 6 && L.skill === 3 && L.build === 5, `dungeons at 6, your first skill at 3, building at 5 (${JSON.stringify(L)})`);
  check(Object.values(D.dungeons).every((G) => G.levels[0] >= 6 && G.rooms.every((r) => !r.level || (r.level >= G.levels[0] && r.level <= G.levels[1])) && (G.loners || []).every((l) => l.level >= G.levels[0] && l.level <= G.levels[1])), 'no dungeon is below that, and every room is within its dungeon\'s levels');
  const cl = Object.entries(D.quests).filter(([, q]) => q.goal.kind === 'clear');
  check(cl.length > 10 && cl.every(([, q]) => D.dungeons[q.goal.dungeon] && D.dungeons[q.goal.dungeon].levels), `each of the ${cl.length} quests into a dungeon knows its levels`);
  check(Object.values(D.breakers).every((id) => IC.SHAPES.abilities.includes(id)) && new Set(Object.values(D.breakers)).size === 3, 'each path\'s first skill has its own picture');
}
// ---- the Riftborn's gift
{
  const X = D.opening.disaster;
  for (const [cid, P] of Object.entries(D.talents.classes)) check(P.weapons.includes(X.prize[cid].id) && X.prize[cid].r === 'green' && P.line && P.about && P.bars, `${P.name}: a better ${X.prize[cid].id}, and words for the path screen`);
  check(['hounds', 'wave', 'breath', 'down', 'both'].every((k) => X.say[k].length <= 44), 'the first fight\'s lines are short');
}
process.exit(failed ? 1 : 0);
