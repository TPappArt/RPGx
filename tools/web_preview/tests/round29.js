// Test for round 29 (owner, 2026-12-01: "furry weight finishers sounds good what about rangers?"): each path's bar
// (Fury, Focus, Arcana) fills as you fight and pays for your abilities; a weakened foe hit hard staggers (never a boss);
// a staggered foe is left for its finisher (your ordinary hits hold off); the finisher kills it, heals you and fills
// your bar; out of a fight the bar fades; a Ranger's Focus fills faster from far off and drops when hit.
// Run: node tools/web_preview/tests/round29.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const S = require(path.join(HERE, 'sim.js'));
const C = require(path.join(HERE, 'combat.js'));
const D = require(path.join(HERE, 'combat_data.json'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const V = S.V;

function arena(kind, weapon) {
  const world = new S.World([], null);
  const player = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
  world.characters.push(player);
  const cw = new C.CombatWorld(world, 7);
  const pc = cw.addPlayer(player);
  pc.setWeapon(weapon);
  pc.resKind = kind;
  pc.res = 0;
  const foe = cw.spawn('sandscar_cutthroat', [0, 0, 3], { level: 5 });
  cw.becomeHostile(foe, pc);
  pc.engage(foe);
  return { world, cw, pc, foe };
}

// ---- the bar fills from your hits; abilities need it; the first is free and fills it
{
  const { cw, pc, foe } = arena('melee', 'sword');
  cw.dealDamage(pc, foe, 1, { basic: true, roll: false });
  check(pc.res === D.resource.kinds.melee.on_hit, `a Warrior's ordinary hit fills Fury (${pc.res})`);
  const before = pc.res;
  cw.dealDamage(foe, pc, 1, { roll: false });
  check(pc.res === before + D.resource.kinds.melee.on_hurt, `being hit fills it too (${pc.res})`);
  pc.abilityFor = (slot) => (slot === 1 ? Object.assign({ name: 'Test', power: 1, refund: 0, slot: 1 }, pc.special()) : null);
  pc.res = 10;
  check(pc.useAbility(1) === 'resource', `an ability costing ${D.resource.cost[1]} waits while you have 10`);
  pc.res = 30;
  const r = pc.useAbility(1);
  check((r === 'ok' || r === 'queued') && (r !== 'ok' || pc.res === 30 - D.resource.cost[1]), `... and with 30 it goes, and costs ${D.resource.cost[1]} (${r}, ${pc.res})`);
}

// ---- a Ranger's Focus: more from far off, less when hit
{
  const { cw, pc, foe } = arena('ranged', 'bow');
  cw.dealDamage(pc, foe, 1, { basic: true, roll: false });
  const near = pc.res;
  foe.ch.position = V.make(0, 0, 15);
  cw.dealDamage(pc, foe, 1, { basic: true, roll: false });
  const far = pc.res - near;
  check(far > near, `a Ranger's Focus fills faster from 12 m or more (${near} close, ${far} far)`);
  const f0 = pc.res;
  cw.dealDamage(foe, pc, 1, { roll: false });
  check(pc.res < f0, `being hit costs Focus (${f0} -> ${pc.res})`);
}

// ---- stagger: a weakened foe hit hard; never a boss
{
  const { cw, pc, foe } = arena('melee', 'sword');
  foe.health = foe.maxHealth * 0.5;
  cw.dealDamage(pc, foe, 1, { kind: 'special', roll: false });
  check(!foe.staggered(), 'a foe at half its health does not stagger');
  foe.health = foe.maxHealth * 0.2;
  cw.dealDamage(pc, foe, 1, { basic: true, roll: false });
  check(!foe.staggered(), 'at a fifth, an ordinary hit does not stagger it ...');
  cw.dealDamage(pc, foe, 1, { kind: 'special', roll: false });
  check(foe.staggered() && foe.stunLeft > 0, '... an ability\'s hit does: it reels (and cannot act)');
  const hp = foe.health;
  pc._land(pc.attack(), foe);
  check(foe.health === hp, 'your ordinary hits hold off a reeling foe (left for its finisher)');
  const boss = cw.spawn('sandscar_cutthroat', [3, 0, 3], { level: 5 });
  boss.boss = true; boss.health = boss.maxHealth * 0.05;
  cw.dealDamage(pc, boss, 1, { kind: 'special', roll: false });
  check(!boss.staggered(), 'a boss never staggers');
}

// ---- the finisher: kills, heals, fills the bar
{
  for (const [kind, weapon] of [['melee', 'sword'], ['ranged', 'bow'], ['magic', 'staff']]) {
    const { cw, pc, foe } = arena(kind, weapon);
    foe.health = foe.maxHealth * 0.2;
    cw.dealDamage(pc, foe, 1, { kind: 'special', roll: false });
    pc.health = pc.maxHealth * 0.5; pc.res = 10;
    const target = pc.finishable();
    const r = pc.finish(target);
    for (let k = 0; k < 120 && !foe.dead; k++) { cw.step(1 / 60); }
    check(target === foe && r === 'ok' && foe.dead, `${kind}: F finishes the reeling foe`);
    check(pc.health >= pc.maxHealth * (0.5 + D.resource.finish_heal) - 2 && pc.res >= 10 + D.resource.finish_gain - 1,
      `${kind}: and heals you and fills your bar (health ${Math.round(pc.health)} / ${pc.maxHealth}, bar ${Math.round(pc.res)})`);
  }
}

// ---- out of a fight the bar fades
{
  const { cw, pc, foe } = arena('melee', 'sword');
  pc.res = 80;
  foe.ch.position = V.make(0, 0, 200);
  pc.disengage(); cw.kill(foe, null);
  pc.lastFight = -1e9;
  for (let k = 0; k < 600; k++) cw.step(1 / 60);
  check(pc.res < 80, `out of a fight Fury fades (80 -> ${Math.round(pc.res)} in 10 s)`);
}

// ---- without a path (tests, tools) nothing changes: no bar, no cost
{
  const { pc } = arena(null, 'sword');
  pc.resKind = null;
  check(pc.abilityCost(2) === 0 && pc.resSpec() === null, 'without a path there is no bar and no cost');
}

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log('\nall passed');
