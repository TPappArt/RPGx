// Test for round 38 (owner, 2026-12-08: "rift portals look bad glitchy , gibe bosses some different abilities . old
// grayhorn sometimes doesent attack you and when he summons help, they are 2 far. should be in combat alrready.
// multiplet type of food can be used at the same time").
// (The rift's look is checked in the browser: check_round38.py.)
// Run: node tools/web_preview/tests/round38.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const C = require(path.join(HERE, 'combat.js'));
const S = require(path.join(HERE, 'sim.js'));
const B = require(path.join(HERE, 'bossfight.js'));
const WL = require(path.join(HERE, 'wildlife.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const CREATURES = require(path.join(HERE, 'data/creatures.json')).species;
const V = S.V;

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FLOOR = [{ pos: [0, -0.5, 0], size: [160, 1, 160], color: 'floor' }];
const DT = 1 / 60;

// ------------------------------------------------------------------ Old Greyhorn
function hollow() {
  const world = new S.World(FLOOR, null);
  const pch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, -60], null);
  world.characters.push(pch);
  const cw = new C.CombatWorld(world, 38);
  const pc = cw.addPlayer(pch);
  pc.maxHealth = pc.health = 1e6;
  const wilds = new WL.Wilds(cw, { wildlife: [{ species: 'greyhorn', pos: [0, 0, 0], r: 10, n: 1, level: 6 }], water: null }, CREATURES, {});
  const g = cw.combatants.find((c) => c.wild && c.wild.species === 'greyhorn');
  const run = (secs, each) => { for (let k = 0; k < secs * 60; k++) { world.step(DT); if (each) each(k * DT); } };
  return { world, cw, pc, pch, wilds, g, run };
}
{
  const H = hollow(), G = D.wildlife.greyhorn;
  check(!!H.g && H.g.state !== 'hostile', 'Old Greyhorn grazes in his hollow while you are far off');
  // he has wandered off the middle of his hollow; you come near him, but not near the middle
  H.g.ch.position = V.make(14, 0, 0);
  H.pch.position = V.make(14, 0, 12);
  H.run(0.3);
  check(flat(H.pch.position, V.make(0, 0, 0)) > G.notice && H.g.state === 'hostile',
    `near him (12 m), though ${Math.round(flat(H.pch.position, V.make(0, 0, 0)))} m from his hollow's middle, he comes for you (it took the middle before: "sometimes doesent attack you")`);
}
{
  const H = hollow();
  H.pch.position = V.make(0, 0, -8);
  H.run(0.5);
  check(H.g.state === 'hostile', 'into his hollow: he comes for you');
  H.g.health = Math.floor(H.g.maxHealth * 0.59);
  let near = null;
  H.run(4, () => {
    const herd = (H.g.wild.summoned || []).filter((c) => !c.dead);
    if (herd.length && !near) near = herd.map((c) => ({ d: flat(c.ch.position, H.pch.position), hostile: c.state === 'hostile', on: c.target === H.pc, force: !!c.force, home: flat(c.ch.position, V.make(0, 0, 0)) }));
  });
  check(near && near.length === D.wildlife.greyhorn.herd, `under 60% he calls his herd: ${near ? near.length : 0} Crag Horns`);
  check(near && near.every((h) => h.d < 9.5), `they come in beside you, not 25 m off on his far side ("they are 2 far"): ${near ? near.map((h) => h.d.toFixed(1)).join(', ') : '-'} m`);
  check(near && near.every((h) => h.hostile && h.on && h.force), 'they are in the fight at once, on you, though Crag Horns are passive in the land ("should be in combat already")');
  check(near && near.every((h) => h.home <= D.wildlife.greyhorn.arena - 2 + 0.5), 'they come in inside his hollow');
  const herd = H.g.wild.summoned.filter((c) => !c.dead);
  const hp = H.pc.health;
  H.run(6);
  check(H.pc.health < hp && herd.some((c) => c.exchangeAt > 0), 'and they fight you');
  // you back off to 30 m from his hollow's middle (his reach is 36): they keep after you (a Crag Horn's own leash is 22)
  H.pch.position = V.make(0, 0, -30);
  let home = 0;
  H.run(5, () => { H.pch.position = V.make(0, 0, -30); if (herd.some((c) => c.state === 'returning')) home++; });
  check(!home && herd.every((c) => c.state === 'hostile' && flat(c.ch.position, V.make(0, 0, 0)) > D.wildlife.craghorn.leash),
    `back off to 30 m and his herd keeps after you, past a Crag Horn's own leash (${D.wildlife.craghorn.leash} m): ${herd.map((c) => flat(c.ch.position, V.make(0, 0, 0)).toFixed(0)).join(', ')} m out`);
  H.pch.position = V.make(0, 0, -80);
  H.run(D.wildlife.greyhorn.leash_grace + 3);
  check(H.g.state !== 'hostile' && herd.every((c) => H.cw.combatants.indexOf(c) < 0), 'leave his hollow for good: he walks home and his herd goes with him');
}
{
  // a charge carries him just over his hollow's edge, with you right there: he fights you, he doesn't walk home past you
  const H = hollow(), G = D.wildlife.greyhorn;
  H.pch.position = V.make(0, 0, -8);
  H.run(0.5);
  H.g.wild.started = true; H.g.wild.herdCalled = true; H.g.wild.mood = 'fight';
  H.g.ch.position = V.make(0, 0, G.arena + 2);
  H.pch.position = V.make(0, 0, G.arena + 2 + H.g.ch.def.capsule_radius + 1.0);
  H.run(0.4);
  check(!H.g.wild.homing, `a step over his hollow's edge (${G.arena + 2} m) with you in reach: he stays and fights`);
  H.g.ch.position = V.make(0, 0, G.arena + 6);
  H.pch.position = V.make(0, 0, G.arena - 6);
  H.g.wild.mood = 'fight';
  H.run(0.2);
  check(H.g.wild.homing === true, `well over it (${G.arena + 6} m) with you out of reach: he walks back in`);
}
{
  // anything called up to fight fights, even a passive kind
  const H = hollow();
  const crag = H.wilds.summon(H.wilds.pockets[0], 'craghorn', [4, 0, -55], H.pc);
  check(D.wildlife.craghorn.temper === 'passive' && crag.state === 'hostile' && crag.target === H.pc, 'a passive kind summoned to fight is hostile at once (summon forces it)');
  new WL.Wilds(H.cw, { wildlife: [{ species: 'craghorn', pos: [0, 0, -52], r: 4, n: 1 }], water: null }, CREATURES, {});
  const land = H.cw.combatants.find((c) => c.wild && c.wild.species === 'craghorn' && c !== crag);
  H.run(1.5);
  check(land && !land.force && land.state !== 'hostile' && flat(land.ch.position, H.pch.position) < 14, 'a Crag Horn out in the land, near you, stays passive: only a summons makes one fight');
}

// ------------------------------------------------------------------ meals: one of each kind at once
{
  const cw = { time: 0, events: [] }, pc = { maxHealth: 100, health: 50, dead: false, cw };
  const inv = INV.Inventory.starting();
  const foods = Object.keys(D.items).filter((k) => D.items[k].food);
  check(foods.length === 5 && new Set(foods.map((k) => D.items[k].food.effect)).size === 5, `five meals, each of its own kind (${foods.join(', ')})`);
  check(foods.every((k) => / Works alongside your other meals\.$/.test(D.items[k].text)), 'each meal says it works alongside the others');
  const base = { taken: inv.damageTaken(0), dealt: inv.foodDamage(0), speed: inv.speedMultiplier(0) };
  for (const k of foods) { inv.add(k, 2); inv.use(k, pc); cw.time += 1; }
  const now = cw.time;
  check(inv.fedMeals(now) === 5 && inv.meals(now).length === 5, `all five at once (${inv.meals(now).map((m) => m.effect).join(', ')})`);
  check(inv.meals(now)[0].id === foods[foods.length - 1], 'the last eaten comes first');
  check(inv.damageTaken(now) < base.taken && inv.foodDamage(now) > base.dealt && inv.speedMultiplier(now) > base.speed && inv.foodRegen(now) > 0,
    'each one works: less damage taken, more dealt, quicker, health back');
  inv.use('roast_meat', pc);
  check(inv.fedMeals(now, 'hearty') === 2 && inv.fedMeals(now) === 5, 'the same meal again still adds to itself (two Roast Meats), beside the others');
  cw.time += D.items.roast_meat.food.seconds + 10;
  check(inv.fedMeals(cw.time) === 0, 'and they wear off in their time');
}

// ------------------------------------------------------------------ the bosses' kits
const KITS = Object.keys(D.bosses).filter((k) => D.bosses[k].kit38);
const NEWER = new Set(['blink', 'guard', 'snare', 'traps', 'mend', 'tether', 'quake']);
const KNOWN = new Set(['ring', 'cone', 'line', 'leap', 'hazards', 'pools', 'volley', 'pull', 'burrow', 'aloft', 'brood', 'call', 'blink', 'guard', 'snare', 'traps', 'mend', 'tether', 'quake']);
const LOOKALIKE = ['r23_garrow', 'r23_hask', 'r23_morrow', 'r23_corran', 'r23_merek', 'r23_kell', 'c24_thornwatch_lord', 'c24_briarhold_lord', 'c24_redsand_lord',
  'c24_highcrag_lord', 'c24_saltmarrow_lord', 'c24_greenhallow_lord', 'c24_cinderfall_lord', 'r23_grizzlemane', 'r23_ironhorn', 'r23_ash_mother'];
{
  check(LOOKALIKE.every((k) => KITS.includes(k)) && KITS.length === 16, `the sixteen look-alike bosses each have a kit of their own (${KITS.length})`);
  const sig = (b) => b.phases.map((p) => p.moves.map((m) => m.name).sort().join('+')).join(' | ');
  const sigs = KITS.map((k) => sig(D.bosses[k]));
  check(new Set(sigs).size === KITS.length, 'no two fight alike (their moves differ, phase by phase)');
  const others = Object.keys(D.bosses).filter((k) => !KITS.includes(k)).map((k) => sig(D.bosses[k]));
  check(KITS.every((k) => !others.includes(sig(D.bosses[k]))), 'nor like any other boss');
  const bad = [];
  for (const k of KITS) {
    const b = D.bosses[k], kinds = new Set(b.phases.flatMap((p) => p.moves.concat(p.enter || []).map((m) => m.kind)));
    const newer = [...kinds].filter((x) => NEWER.has(x)).length + b.phases.flatMap((p) => p.moves).filter((m) => m.count > 1 && m.kind === 'cone' || m.trail).length;
    if (kinds.size < 4 || !newer) bad.push(`${k}: ${[...kinds].join(',')}`);
    if (![...kinds].every((x) => KNOWN.has(x) || x === 'pylons')) bad.push(`${k}: an unknown kind`);
    if (b.phases.slice(1).some((p) => !p.hint)) bad.push(`${k}: a phase without a hint`);
    if (b.phases.some((p) => !p.moves.every((m) => m.every > 0 || m.kind === 'brood' || m.kind === 'call'))) bad.push(`${k}: a move with no 'every'`);
  }
  check(!bad.length, `each uses at least four kinds of move, a newer one among them, and says what to do in each phase${bad.length ? ': ' + bad.join('; ') : ''}`);
  const used = new Set(KITS.flatMap((k) => D.bosses[k].phases.flatMap((p) => p.moves.map((m) => m.kind))));
  check([...NEWER].every((x) => used.has(x)), `every newer move is in someone's kit (${[...NEWER].join(', ')})`);
  // the lords fight on a keep's top (6.5 m): their moves fit in there
  const tight = [];
  for (const k of KITS.filter((x) => x.startsWith('c24_'))) {
    for (const m of D.bosses[k].phases.flatMap((p) => p.moves)) {
      if (m.kind === 'line' && m.length > 9) tight.push(`${k} ${m.name}`);
      if (m.kind === 'quake' && m.length > 10) tight.push(`${k} ${m.name}`);
      if (m.kind === 'tether' && m.range > 5.5) tight.push(`${k} ${m.name}`);
      if ((m.kind === 'ring' || m.kind === 'leap') && (m.radius || 0) > 4.6) tight.push(`${k} ${m.name}`);
    }
  }
  check(!tight.length, `the castle lords' moves fit the top of a keep${tight.length ? ': ' + tight.join(', ') : ''}`);
  const words = JSON.stringify([D.bosses.r23_grizzlemane.lines, D.bosses.r23_grizzlemane.phases.map((p) => [p.line, p.hint]), D.bosses.r23_ironhorn.lines, D.bosses.r23_ironhorn.phases.map((p) => [p.line, p.hint]),
    D.bosses.r23_ash_mother.lines, D.bosses.r23_ash_mother.phases.map((p) => [p.line, p.hint])]);
  check(!/Bramblemaw|Redhorn|Mother Silt/.test(words), 'Grizzlemane, Old Ironhorn and the Ash-Mother say their own words now (not Bramblemaw\'s, Redhorn\'s, Mother Silt\'s)');
  check(KITS.filter((k) => k.startsWith('c24_')).every((k) => D.bosses[k].lines.start), 'each castle lord has words to start the fight');
  check(D.wildlife.ashhound && D.bosses.r23_ash_mother.brood_size.ashhound, 'the Ash-Mother\'s hounds are Ashhounds, with a size');
}

// ------------------------------------------------------------------ the newer moves, one by one
function fight(moves, opts = {}) {
  const id = 'zz38_' + Math.random().toString(36).slice(2, 8);
  B.BOSSES[id] = { body: opts.body || 'person', enemy: 'r23_garrow', name: 'Tester', level: 10, wake_in: 2, lines: { start: 's', reset: 'r', down: 'd' }, phases: [{ at: 1, moves }] };
  const world = new S.World(FLOOR, null);
  const pch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, -4], null);
  world.characters.push(pch);
  const cw = new C.CombatWorld(world, 9);
  const pc = cw.addPlayer(pch);
  pc.maxHealth = pc.health = 1e6;
  const host = { cw, spec: { origin: [0, 0, 0], levels: [10] } };
  const room = { spec: { r: opts.r || 14 }, centre: V.make(0, 0, 0), index: 0, members: [] };
  const f = new B.BossFight(host, room, id, 10);
  const boss = f.spawn([0, 0, 3], Math.PI);
  boss.maxHealth = boss.health = 5000;
  cw.becomeHostile(boss, pc);
  const run = (secs, each) => { for (let k = 0; k < secs * 60; k++) { world.step(DT); f.update(DT); if (each) each(k * DT); } };
  const evs = (what) => cw.events.filter((e) => e.type === 'boss' && e.what === what);
  return { world, cw, pc, pch, f, boss, run, evs };
}
{
  const F = fight([{ kind: 'blink', name: 'Shadow Step', radius: 2.4, behind: 1.6, windup: 0.9, damage: 30, every: 30, first: 0.2, count: 2 }]);
  let hidden = 0;
  F.run(1.0, () => { if (F.boss.vanish) hidden++; });
  check(hidden > 10 && F.boss.hidden && F.cw.dealDamage(F.pc, F.boss, 100, { roll: false }) === 0, 'blink: it vanishes (no hitting it then)');
  const tel = F.cw.events.filter((e) => e.type === 'telegraph' && e.shape === 'ring').pop();
  const behind = V.add(F.pch.position, V.scale(F.pch.getFacingDirection(), -1.6));
  check(tel && flat(tel.at, behind) < 0.6, 'a ring shows behind you, where it will come out');
  const hp = F.pc.health;
  F.run(3);
  check(F.evs('strike').length === 2 && F.pc.health < hp && flat(F.boss.ch.position, F.pch.position) < 3.5, 'it comes out of it and strikes, twice (count 2), right by you');
  check(!F.boss.vanish && !F.boss.hidden && F.f.mood === null, 'and it is back in the open after');
}
{
  const F = fight([{ kind: 'guard', name: 'Shield Wall', time: 3, taken: 0.15, arc: 140, turn: 80, walk: 0.45, every: 30, first: 0.2, bash: { name: 'Bash', range: 4, angle: 90, windup: 0.6, damage: 30, knockback: 4 } }]);
  F.run(0.5);
  check(F.f.mood === 'guard' && F.f.status().mechanic === 'shield' && /behind/.test(F.f.status().label), `guard: shield up, and the bar says so ("${F.f.status().label}")`);
  const front = F.cw.dealDamage(F.pc, F.boss, 100, { roll: false });
  const dot = F.cw.dealDamage(F.pc, F.boss, 100, { roll: false, kind: 'burn' });
  const f = F.boss.ch.getFacingDirection();
  F.pch.position = V.make(F.boss.ch.position.x - f.x * 3, 0, F.boss.ch.position.z - f.z * 3);
  const back = F.cw.dealDamage(F.pc, F.boss, 100, { roll: false });
  check(front === 15 && back === 100 && dot === 100 && F.evs('blocked').length === 1, `a blow from in front lands 15%, from behind all of it (${front}, ${back}; burning is not blocked: ${dot})`);
  F.pch.position = V.make(F.boss.ch.position.x + f.x * 2.5, 0, F.boss.ch.position.z + f.z * 2.5);
  const hp = F.pc.health;
  F.run(4);
  check(F.evs('guard_down').length === 1 && F.pc.health < hp && F.f.mood === null && F.boss.ch.speedScale === 1, 'it lowers the shield with a bash, then fights as before');
  // it turns slowly: the way round it
  const G = fight([{ kind: 'guard', name: 'Shield Wall', time: 4, taken: 0.15, arc: 140, turn: 60, walk: 0, every: 30, first: 0.2 }]);
  G.run(0.6);
  const yaw0 = Math.atan2(G.boss.ch.getFacingDirection().x, G.boss.ch.getFacingDirection().z);
  G.pch.position = V.make(0, 0, 8);       // round behind it
  G.run(0.5);
  const yaw1 = Math.atan2(G.boss.ch.getFacingDirection().x, G.boss.ch.getFacingDirection().z);
  let turned = Math.abs(yaw1 - yaw0); if (turned > Math.PI) turned = 2 * Math.PI - turned;
  check(turned < 60 * Math.PI / 180 * 0.5 + 0.2, `it turns to you slowly (${Math.round(turned * 180 / Math.PI)} degrees in half a second): there is time to get round`);
}
{
  const mend = { kind: 'mend', name: 'Water Skin', time: 4, heal: 0.12, breaks: 0.04, dazed: 2, every: 30, first: 0.2 };
  const F = fight([mend]);
  F.run(1);
  check(F.f.mood !== 'mend', 'mend: not at full health');
  F.boss.health = 2500;
  F.run(5);
  const healed = F.cw.events.filter((e) => e.type === 'heal' && e.who === F.boss).reduce((n, e) => n + e.amount, 0);
  check(healed === 600 && F.evs('mended').length === 1, `left alone it heals ${mend.heal * 100}% of its health (${healed} of 5000)`);
  const G = fight([mend]);
  G.boss.health = 2500;
  G.run(1);
  check(G.f.status().mechanic === 'mend', `the bar says to hit it ("${G.f.status().label}")`);
  G.cw.dealDamage(G.pc, G.boss, 250, { roll: false });
  G.run(0.2);
  check(G.evs('mend_broken').length === 1 && G.f.stage === 'dazed' && G.boss.stunLeft > 0, 'hit hard enough meanwhile, it breaks and it reels');
  const H = fight([mend]);
  H.boss.health = 2500;
  H.run(1);
  H.cw.stun(H.boss, 1);
  H.run(0.1);
  check(H.evs('mend_broken').length === 1, 'a stun breaks it too');
}
{
  const F = fight([{ kind: 'tether', name: 'Grave Grip', range: 6, time: 5, dps: 14, leech: 0.01, dazed: 1.5, every: 30, first: 0.2 }]);
  F.boss.health = 4000;
  const hp = F.pc.health;
  F.run(2);
  check(F.f.mood === 'tether' && F.pc.health < hp && F.boss.health > 4000 && F.f.status().mechanic === 'tether', 'tether: it grips you, drains you and heals itself');
  F.pch.position = V.make(0, 0, -6);
  F.run(0.1);
  check(F.evs('tether_snap').length === 1 && F.f.stage === 'dazed', 'get away past its reach and the grip snaps: it staggers');
}
{
  const F = fight([{ kind: 'quake', name: 'Fault Line', length: 14, step: 2, radius: 1.6, gap: 0.12, windup: 1, damage: 30, knockback: 3, every: 30, first: 0.2, rows: 3, fan: 22 }]);
  F.run(0.3);
  const n = F.f.hazards.length, t0 = F.f.hazards.map((h) => h.t0);
  check(n >= 12 && Math.max(...t0) - Math.min(...t0) > 0.3, `quake: rows of bursts (${n}), one after another`);
  const hp = F.pc.health;
  F.run(3);
  const hits = F.cw.events.filter((e) => e.type === 'damage' && e.target === F.pc && e.kind === 'hazard').length;
  check(hits === 1 && F.pc.health < hp, `standing in its path you are hit once by its row, not by every burst (${hits})`);
  const G = fight([{ kind: 'quake', name: 'Fault Line', length: 14, step: 2, radius: 1.6, gap: 0.12, windup: 1, damage: 30, every: 30, first: 0.2 }]);
  G.run(0.3);
  G.pch.position = V.make(5, 0, -4);
  G.run(3);
  check(!G.cw.events.some((e) => e.type === 'damage' && e.target === G.pc && e.kind === 'hazard'), 'stepped to the side, it misses');
}
{
  const F = fight([{ kind: 'snare', name: 'Bola', count: 1, radius: 1.8, windup: 0.9, damage: 16, hold: 2, slow: 0.15, every: 30, first: 0.2, range: 16 }]);
  F.run(1.6);
  check(F.pc.snareUntil > F.cw.time && F.pc.snareSlow === 0.15 && F.evs('snared').length === 1, 'snare: caught, you are held (15% of your pace) for two seconds');
  F.run(2.2);
  check(!(F.pc.snareUntil > F.cw.time), '... then free');
  const G = fight([{ kind: 'snare', name: 'Bola', count: 1, radius: 1.8, windup: 0.9, damage: 16, hold: 2, every: 30, first: 0.2, range: 16 }]);
  G.run(0.4);
  G.pch.position = V.make(4, 0, -6);
  G.run(1.5);
  check(!(G.pc.snareUntil > G.cw.time), 'out of its ring, it misses');
}
{
  const F = fight([{ kind: 'traps', name: 'Snap Traps', count: 3, spread: 5, radius: 1.0, arm: 1, life: 20, damage: 22, hold: 2, slow: 0.1, most: 4, every: 3, first: 0.2 }]);
  F.run(0.4);
  check(F.f.traps.length === 3 && F.f.traps.every((t) => flat(t.at, F.pch.position) > 1.0), 'traps: three set round you, none under you');
  const tr = F.f.traps[0];
  F.pch.position = V.make(tr.at.x, 0, tr.at.z);
  F.run(0.1);
  check(F.f.traps.length === 3 && !(F.pc.snareUntil > F.cw.time), 'not armed yet: stepping on one does nothing');
  F.run(1);
  check(F.evs('trap').length === 1 && F.pc.snareUntil > F.cw.time && F.f.traps.length >= 2, 'armed, it springs: you are hurt and held');
  F.pch.position = V.make(0, 0, -11);
  F.run(8);
  check(F.f.traps.length <= 4, `at most four at once (${F.f.traps.length})`);
  F.f._reset();
  check(F.f.traps.length === 0, 'they go when it resets');
}
{
  const F = fight([{ kind: 'cone', name: 'Flurry', count: 3, gap: 0.5, range: 5, angle: 90, windup: 0.7, damage: 20, every: 30, first: 0.2 }]);
  F.pch.position = V.make(0, 0, 0.5);
  F.run(4.5);
  check(F.evs('cone').length === 3 && F.evs('flurry').length === 1, 'a cone with count 3: a flurry of three blows');
  const G = fight([{ kind: 'line', name: 'Burning Charge', length: 12, width: 2.4, windup: 0.8, damage: 30, knockback: 4, every: 30, speed: 15, min_range: 3, past: 2, first: 0.2, trail: { every: 2, radius: 1.4, life: 6, dps: 12, fx: 'fire' } }]);
  G.pch.position = V.make(0, 0, -7);
  G.run(2.5);
  check(G.f.pools.length >= 3, `a charge with a trail leaves fire behind (${G.f.pools.length})`);
}

// ------------------------------------------------------------------ every kit, fought through
{
  const report = [];
  for (const id of KITS) {
    const wb = D.world.world_bosses.find((b) => b.id === id);
    const world = new S.World(FLOOR, null);
    const pch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, -3], null);
    world.characters.push(pch);
    const cw = new C.CombatWorld(world, 11);
    const pc = cw.addPlayer(pch);
    pc.maxHealth = pc.health = 1e7;
    const host = { cw, spec: { origin: [0, 0, 0], levels: [wb.level] } };
    const room = { spec: { r: wb.r, kind: 'clearing', high: !!wb.high, pillars: [] }, centre: V.make(0, 0, 0), index: -1, members: [] };
    const f = new B.BossFight(host, room, id, wb.level);
    const boss = f.spawn([0, 0, 2], Math.PI);
    cw.becomeHostile(boss, pc);
    const used = new Set();
    let err = null;
    for (let k = 0; k < 60 * 150 && !err; k++) {
      try { world.step(DT); f.update(DT); } catch (e) { err = e.message; }
      if (k % 20 === 0) { const a = k * DT * 0.35, rr = Math.min(wb.r - 1.5, 4.5); pch.position = V.make(Math.cos(a) * rr, 0, Math.sin(a) * rr); }
      if (f.move) used.add(`${f.phase}:${f.move.kind}`);
      cw.events.length = 0;
      if (k === 60 * 40) boss.health = boss.maxHealth * 0.58;
      if (k === 60 * 85) boss.health = boss.maxHealth * 0.28;
      if (k % 600 === 0) for (const b of f.broodAlive()) cw.kill(b, pc);
      if (k % 600 === 300) for (const b of f.pylonsAlive()) cw.kill(b, pc);
      pc.health = pc.maxHealth;
    }
    const want = D.bosses[id].phases.flatMap((p, i) => p.moves.filter((m) => m.kind !== 'brood' && m.kind !== 'call').map((m) => `${i + 1}:${m.kind}`));
    const missed = want.filter((w) => !used.has(w));
    if (err || missed.length || f.phase !== D.bosses[id].phases.length) report.push(`${id}: ${err || ''} ${missed.join(' ')} phase ${f.phase}`);
  }
  check(!report.length, `each of the sixteen, fought through its phases, uses every move in its kit and never breaks${report.length ? ': ' + report.join('; ') : ''}`);
}

console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
