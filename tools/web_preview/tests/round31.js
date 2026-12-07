// Test for round 31 (owner, 2026-12-01: merchants' icons; "aggressive enemies, that attack you and passive they only
// attack if provoked"; new building things in Wood, Stone and Misc: stairs, a palisade, a second floor, ground tiles,
// crenellations, windows, doors, a campfire to cook at (meat from animals, drakes and chitin; cooking gives buffs) and a
// bed: a home to get up at after a fall, up to three):
//   - a passive creature does not turn on you for coming near, only once you hit it (or its herd); an aggressive one does;
//   - the building rules: floors on walls, walls on floors, stairs, crenellations, tiles, things on floors, beds as homes,
//     what holds what up, saving;
//   - meat drops, cooking at a fire, food and its buffs.
// Run: node tools/web_preview/tests/round31.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const S = require(path.join(HERE, 'sim.js'));
const C = require(path.join(HERE, 'combat.js'));
const BU = require(path.join(HERE, 'build.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const D = require(path.join(HERE, 'combat_data.json'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const V = S.V;

// ---------------------------------------------------------------- aggressive and passive
{
  const world = new S.World([], null);
  const player = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
  world.characters.push(player);
  const cw = new C.CombatWorld(world, 3);
  const pc = cw.addPlayer(player);
  const wild = (species, x) => {
    const ch = new S.GameCharacter(S.DEFINITIONS.wanderer, [x, 0, 4], null);
    world.characters.push(ch);
    const c = cw.add(ch, Object.assign({ id: species }, D.wildlife[species]));
    c.wild = { pocket: { pos: [x, 0, 4] } };
    return c;
  };
  const a = wild('mossback', 0), b = wild('mossback', 2), hound = wild('thornhound', -3);
  a.group = b.group = [a, b];
  check(a.passive() && a.calm() && !hound.passive(), 'Mossbacks are passive, Thornhounds aggressive (combat_data.json wildlife temper)');
  cw.becomeHostile(a, pc);
  check(a.state !== 'hostile', 'coming near a passive one does not turn it on you');
  cw.becomeHostile(hound, pc);
  check(hound.state === 'hostile', '... an aggressive one does');
  cw.dealDamage(pc, a, 1, { roll: false });
  check(a.state === 'hostile' && !a.calm(), 'hit a passive one and it fights back');
  check(b.state === 'hostile', '... and its herd with it');
  const c = wild('craghorn', 6);
  c.force = true;
  cw.becomeHostile(c, pc);
  check(c.state === 'hostile', 'a story fight (force) makes even a passive kind fight');
  const passive = Object.entries(D.wildlife).filter(([, w]) => w.temper === 'passive').map(([k]) => k);
  check(passive.length >= 6 && passive.every((k) => ['grazer', 'territorial', 'spitter'].includes(D.wildlife[k].behaviour)) && !passive.some((k) => D.wildlife[k].behaviour === 'pack'),
    `the passive kinds are grazers and horned beasts, never pack hunters (${passive.join(', ')})`);
  // the pockets: passive herds out in the land, but most still aggressive
  const P = D.world.pockets, pass = P.filter((p) => (D.wildlife[p.species] || {}).temper === 'passive').length;
  check(pass > 150 && pass < P.length / 2, `${pass} of ${P.length} creature pockets are passive`);
}

// ---------------------------------------------------------------- building
const flat = () => 0;
const stand = (x, y, z) => ({ x, y, z });
const fwd = (dx, dz) => ({ x: dx, z: dz });
const rich = { count: () => 999, remove() {}, add() { return 999; }, roomFor: () => 999 };
const env = { places: [], roads: [], water: [], mouths: [], stones: [], camps: [], clearings: [], player: { x: 0, y: -50, z: 0 } };
{
  const all = BU.TABS.flatMap((t) => t.pieces);
  check(['Wood', 'Stone', 'Misc'].every((n) => BU.TABS.some((t) => t.name === n)) &&     // (round 37: Metal and Home too)
     all.length === Object.keys(BU.PIECES).length && new Set(all).size === all.length,
    `three tabs, every piece in one (${BU.TABS.map((t) => `${t.name} ${t.pieces.length}`).join(', ')})`);
  const want = ['palisade', 'wood_floor', 'wood_tile', 'wood_stairs', 'stone_floor', 'stone_tile', 'stone_stairs', 'crenellations', 'arrow_slit', 'stone_door', 'campfire', 'bed', 'torch', 'banner', 'table', 'bench', 'barrel'];
  check(want.every((t) => BU.PIECES[t] && BU.pieceShape(t, 'all', [0, 0, 0, 0]).p.length > 0), 'every new piece has a look');

  const B = new BU.Builds();
  const put = (type, from, dir, turn = 0) => {
    const s = B.spot(type, from, dir, turn, flat);
    const why = B.check(s, env, rich);
    return why ? { why, s } : { p: B.place(s, rich), s };
  };
  // a floor with nothing under it: no
  let r = put('wood_floor', stand(0, 0, 0), fwd(0, 1));
  check(r.why && /floor rests on walls/.test(r.why), `a floor needs walls under it (${r.why})`);
  // four walls round the square (0..2, 0..2) and a floor on them
  const W = [];
  W.push(put('wood_wall', stand(1, 0, -1.6), fwd(0, 1)).p);          // z = 0 edge
  W.push(put('wood_wall', stand(1, 0, 4.6), fwd(0, -1)).p);          // z = 2 edge
  W.push(put('wood_wall', stand(-1.6, 0, 1), fwd(1, 0)).p);          // x = 0 edge
  W.push(put('wood_wall', stand(3.6, 0, 1), fwd(-1, 0)).p);          // x = 2 edge
  check(W.every(Boolean) && W.length === 4, 'four walls round a square');
  r = put('wood_floor', stand(1, 0, -1.6), fwd(0, 1));
  check(r.p && Math.abs(r.p.y - (W[0].y + BU.WALL_H)) < 1e-6, `... and a floor rests on top of them (at ${r.p && r.p.y}, the walls' top)`);
  const floor = r.p;
  // a floor beside it, at its level (standing on the first)
  r = put('wood_floor', stand(1, floor.y, 1.2), fwd(0, 1));
  check(r.p && Math.abs(r.p.y - floor.y) < 1e-6 && r.p.z === 3, `a floor beside a floor, at its level (z ${r.p && r.p.z})`);
  const floor2 = r.p;
  // standing on that floor: a wall on its far edge (nothing under it) stands on the floor
  r = put('stone_wall', stand(1, floor.y, 1.4), fwd(0, 1));
  check(r.p && r.p.z === 4 && Math.abs(r.p.y - floor.y) < 1e-6, `standing on the floor, a wall on its edge stands on the floor (${r.why || 'y ' + (r.p && r.p.y)})`);
  // a bench on the floor (you stand on it)
  r = put('bench', stand(1, floor.y, -0.6), fwd(0, 1));
  check(r.p && Math.abs(r.p.y - floor.y) < 1e-6, `a bench on the floor you stand on (${r.why || 'y ' + (r.p && r.p.y)})`);
  // crenellations: on a wall, not on the ground; nothing on top of them
  r = put('crenellations', stand(9, 0, -1.6), fwd(0, 1));
  check(r.why && /on top of a wall/.test(r.why), `crenellations on the bare ground: no (${r.why})`);
  r = put('crenellations', stand(1, 0, 4.6), fwd(0, -1));
  check(r.p && Math.abs(r.p.y - (W[1].y + BU.WALL_H)) < 1e-6, 'crenellations on top of a wall');
  r = put('wood_wall', stand(1, 0, 4.6), fwd(0, -1));
  check(r.why && /Nothing goes on top/.test(r.why), `... and nothing goes on top of them (${r.why})`);
  // stairs: on the ground, up one wall's height over two squares; a ramp you can walk
  r = put('wood_stairs', stand(9, 0, 0), fwd(0, 1));
  const st = r.p, bl = st && BU.blocksOf(st)[0];
  check(st && BU.cellsOf(st).length === 2 && bl && Math.abs(bl.rot[0]) < 40 && Math.abs(bl.pos[1] - (st.y + BU.WALL_H / 2)) < 0.2,
    `stairs on the ground cover two squares and rise a wall's height as a walkable ramp (${bl && Math.abs(bl.rot[0]).toFixed(1)} degrees)`);
  // ground tiles follow the ground; you walk on the ground under them
  const B2 = new BU.Builds(), slope = (x, z) => 0.1 * x;
  const t = B2.spot('stone_tile', stand(20, 0, 20), fwd(0, 1), 0, slope);
  check(!B2.check(t, env, rich) && t.c && Math.abs(t.c[1] - t.c[0] - 0.2) < 0.02 && BU.blocksOf(B2.place(t, rich)).length === 0,
    `ground tiles lie on the ground, following it (corners ${t.c && t.c.join(', ')}), and are nothing to bump into`);
  // what holds what up: a wall under the floor alone can't go (the others hold it too: it can); the floor first
  const lone = new BU.Builds();
  const p1 = lone.place(lone.spot('wood_wall', stand(1, 0, -1.6), fwd(0, 1), 0, flat), rich);
  const f1 = lone.place(lone.spot('wood_floor', stand(1, 0, -1.6), fwd(0, 1), 0, flat), rich);
  const why = lone.removeBlock(p1, rich);
  check(f1 && /floor/i.test(why || ''), `a wall a floor rests on alone can't be taken down first (${why})`);
  check(!lone.removeBlock(f1, rich), '... the floor comes down first');
  check(!B.removeBlock(W[0], rich), 'a wall under a floor the other walls hold up too can come down');
  // beds: homes 1 to 3, no more; a home's number stays when another goes
  const H = new BU.Builds();
  const bed = (x) => { const s = H.spot('bed', stand(x, 0, 0), fwd(0, 1), 0, flat); const w = H.check(s, env, rich); return w ? w : H.place(s, rich); };
  const b1 = bed(0), b2 = bed(5), b3 = bed(10), b4 = bed(15);
  check(b1.home === 1 && b2.home === 2 && b3.home === 3 && typeof b4 === 'string' && /3 homes/.test(b4), `beds are Home 1, 2, 3, and no fourth (${b4})`);
  H.remove(b2, rich);
  const b5 = bed(20);
  check(b5.home === 2 && H.homes().map((x) => x.home).join() === '1,2,3', 'take Home 2 down and the next bed is Home 2');
  // saving keeps homes, tiles' corners, floors
  const back = BU.Builds.load(JSON.parse(JSON.stringify(H.save())));
  const back2 = BU.Builds.load(JSON.parse(JSON.stringify(B2.save())));
  check(back.homes().map((x) => x.home).join() === '1,2,3' && back2.pieces[0].c.join() === B2.pieces[0].c.join(), 'saved and loaded: the homes, a tile\'s corners');
  const back3 = BU.Builds.load(JSON.parse(JSON.stringify(B.save())));
  check(back3.pieces.length === B.pieces.length && back3.pieces.some((p) => p.type === 'wood_floor' && Math.abs(p.y - floor2.y) < 1e-6), 'and the house with its floors');
}

// ---------------------------------------------------------------- meat, cooking, food
{
  const meat = (t) => (D.loot[t].items || []).find((x) => ['raw_meat', 'drake_meat', 'chitin_meat'].includes(x.item));
  check(meat('mossback').item === 'raw_meat' && meat('stormthroat').item === 'drake_meat' && meat('shardmantis').item === 'chitin_meat' && meat('dunebore').chance === 1,
    'beasts drop raw meat, winged and scaled ones drake meat, shelled ones chitin meat (a boss always)');
  const inv = new INV.Inventory();
  const world = new S.World([], null), ch = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
  const cw = new C.CombatWorld(world, 5), pc = cw.addPlayer(ch);
  inv.add('raw_meat', 4); inv.add('drake_meat', 2);
  check(!inv.use('raw_meat', pc, { fire: false }) && inv.events.some((e) => e.type === 'need_fire') && inv.count('raw_meat') === 4, 'raw meat away from a fire: it waits for one');
  check(inv.use('raw_meat', pc, { fire: true }) && inv.count('raw_meat') === 0 && inv.count('roast_meat') === 4, 'by a fire: all of it cooks at once');
  const before = inv.damageTaken(cw.time);
  pc.health = pc.maxHealth * 0.5;
  inv.use('roast_meat', pc);
  check(pc.health > pc.maxHealth * 0.75 && inv.damageTaken(cw.time) < before * 0.97, `Roast Meat heals and you take less (${(inv.damageTaken(cw.time) / before).toFixed(2)} of before)`);
  inv.use('drake_meat', pc, { fire: true }); inv.use('drake_steak', pc);
  check(inv.foodDamage(cw.time) > 1.03 && Math.abs(inv.damageTaken(cw.time) - before) < 1e-9, 'Drake Steak: you hit harder, and it replaces the Roast Meat (one food at a time)');
  check(inv.foodDamage(cw.time + 601) === 1, 'after 10 minutes it wears off');
  inv.add('chitin_roast', 1); inv.use('chitin_roast', pc);
  check(inv.speedMultiplier(cw.time) > 1.02, 'Shell Roast: you run faster');      // (round 34: one meal, 3%; up to five add up)
}

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log('\nall passed');
