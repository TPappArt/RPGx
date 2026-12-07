// Test for round 37 (owner, 2026-12-07: "more buildimg stuff. use copper and iron too for additional stuff"): 17 new
// pieces in five tabs (Wood, Stone, Metal, Home, Misc): an iron-bound door, an iron gate, a barred window, an iron
// railing, a copper roof, a copper lantern, an iron stove (cook at it), an anvil (the smith's work at home), an
// iron-bound chest (32 places); a chair, shelves, a weapon rack, an armour stand, a copper bell, a copper bath, a stone
// pillar; a wood fence.
// Run: node tools/web_preview/tests/round37.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const BU = require(path.join(HERE, 'build.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const D = require(path.join(HERE, 'combat_data.json'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const flat = () => 0;
const stand = (x, y, z) => ({ x, y, z });
const fwd = (dx, dz) => ({ x: dx, z: dz });
const rich = { count: () => 999, remove() {}, add() { return 999; }, roomFor: () => 999 };
const env = { places: [], roads: [], water: [], mouths: [], stones: [], camps: [], clearings: [], player: { x: 0, y: -50, z: 0 } };
const NEW = ['iron_door', 'iron_gate', 'barred_window', 'iron_railing', 'copper_roof', 'copper_lantern', 'iron_stove', 'anvil', 'iron_chest',
  'chair', 'shelves', 'weapon_rack', 'armour_stand', 'copper_bell', 'copper_bath', 'stone_pillar', 'wood_fence'];

// ---------------------------------------------------------------- the tabs and what the pieces cost
{
  const all = BU.TABS.flatMap((t) => t.pieces);
  check(BU.TABS.map((t) => t.name).join(',') === 'Wood,Stone,Metal,Home,Misc' && BU.TABS.every((t) => t.pieces.length <= 9),
    `five tabs, none over nine (number keys 1-9): ${BU.TABS.map((t) => `${t.name} ${t.pieces.length}`).join(', ')}`);
  check(NEW.every((t) => BU.PIECES[t]) && all.length === Object.keys(BU.PIECES).length && new Set(all).size === all.length, `17 new pieces, every piece in one tab (${all.length})`);
  const copper = NEW.filter((t) => BU.PIECES[t].cost.copper_ore), iron = NEW.filter((t) => BU.PIECES[t].cost.iron_ore);
  check(copper.length >= 4 && iron.length >= 8, `copper builds ${copper.length} (${copper.join(', ')}); iron ${iron.length}`);
  check(BU.TABS.find((t) => t.id === 'metal').pieces.every((t) => BU.PIECES[t].cost.copper_ore || BU.PIECES[t].cost.iron_ore), 'everything in the Metal tab takes copper or iron');
  const inv = INV.Inventory.starting();
  inv.add('wood', 5);
  const s = { type: 'anvil', x: 0, y: 0, z: 0, rot: 0, ground: true };
  const why = new BU.Builds().check(s, env, inv);
  check(/5 iron ore \(you have 0\)/.test(why || '') && /2 stone/.test(why || ''), `short of iron: the hint says so (${why})`);
  check(/Build with it/.test(D.items.copper_ore.text) && /Build with it/.test(D.items.iron_ore.text), 'copper and iron ore say what they build');
  check(INV.isMat('copper_ore') && INV.isMat('iron_ore'), '... and live in the materials bag');
}

// ---------------------------------------------------------------- their looks
{
  const bad = [];
  for (const t of NEW) {
    const P = BU.PIECES[t];
    for (const part of P.door ? ['all', 'leaf'] : ['all']) {
      const m = BU.pieceShape(t, part, [0, 0, 0, 0]);
      if (!m.p.length || m.p.some((v) => !Number.isFinite(v)) || m.c.length * 3 !== m.p.length) { bad.push(`${t}/${part}`); continue; }
      if (P.slot === 'free') {                      // inside its size (a little over for knobs and flames)
        const [sx, sy, sz] = P.size;
        for (let i = 0; i < m.p.length; i += 3) {
          const top = t === 'iron_stove' ? 2.5 : sy + 0.25;          // (the stove's pipe rises over its body)
          if (Math.abs(m.p[i]) > sx / 2 + 0.2 || m.p[i + 1] > top || Math.abs(m.p[i + 2]) > sz / 2 + 0.2) { bad.push(`${t} outside its size`); break; }
        }
      }
    }
  }
  check(!bad.length, `every new piece has a look (doors and the gate a leaf too), within its size (${bad.join(', ') || 'all'})`);
  check(NEW.every((t) => BU.pieceShape(t).p.length / 9 < 700), 'none too heavy for a phone (under 700 triangles each)');
}

// ---------------------------------------------------------------- where they go
{
  const B = new BU.Builds();
  const put = (type, from, dir, turn = 0) => {
    const s = B.spot(type, from, dir, turn, flat);
    const why = B.check(s, env, rich);
    return why ? { why, s } : { p: B.place(s, rich), s };
  };
  // a fence or a railing stands on the ground (crenellations don't); nothing goes on top of it
  let r = put('wood_fence', stand(9, 0, -1.6), fwd(0, 1));
  check(r.p && r.p.y < 0, `a wood fence on the bare ground (${r.why || 'y ' + r.p.y})`);
  r = put('wood_wall', stand(9, 0, -1.6), fwd(0, 1));
  check(r.why && /Nothing goes on top/.test(r.why), `... nothing on top of it (${r.why})`);
  r = put('iron_railing', stand(13, 0, -1.6), fwd(0, 1));
  check(r.p && BU.blocksOf(r.p)[0].size[2] <= 0.2 && Math.abs(BU.blocksOf(r.p)[0].size[1] - 1.1) < 1e-9, 'an iron railing on the ground: a thin, waist-high bar to bump into');
  // a railing round a floor's edge, up on the walls
  const W = [[1, 0, 0], [1, 2, 0], [0, 1, 1], [2, 1, 1]].map(([x, z, rot]) => B.place({ type: 'stone_wall', x, y: -0.1, z, rot }, rich));
  const floor = put('stone_floor', stand(1, 0, -1.6), fwd(0, 1)).p;
  r = put('iron_railing', stand(1, floor.y, -0.6), fwd(0, 1));
  check(W.every(Boolean) && floor && r.p && Math.abs(r.p.y - floor.y) < 1e-6, `an iron railing round the edge of a floor, up on the walls (${r.why || 'y ' + r.p.y.toFixed(2)})`);
  // a copper roof on walls, like any roof
  const R = new BU.Builds();
  const w = R.place(R.spot('wood_wall', stand(1, 0, -1.6), fwd(0, 1), 0, flat), rich);
  const roof = R.spot('copper_roof', stand(1, 0, -1.6), fwd(0, 1), 0, flat);
  check(!R.check(roof, env, rich) && Math.abs(roof.y - (w.y + BU.WALL_H)) < 1e-6, 'a copper roof on a wall, like any roof');
  // a barred window and an iron-bound door in a wall's place
  r = put('barred_window', stand(21, 0, -1.6), fwd(0, 1));
  check(r.p && BU.blocksOf(r.p).length === 1, 'a barred window stands where a wall would (solid: the bars keep you out)');
  // doors and the gate: open and shut
  r = put('iron_gate', stand(25, 0, -1.6), fwd(0, 1));
  const g = r.p, shut = BU.blocksOf(g).length;
  B.toggleDoor(g);
  check(g && g.open && shut === 4 && BU.blocksOf(g).length === 3, `the iron gate swings open and shut (${shut} blocks shut, ${BU.blocksOf(g).length} open)`);
  r = put('iron_door', stand(29, 0, -1.6), fwd(0, 1));
  check(r.p && r.p.open === false && B.toggleDoor(r.p) && r.p.open, 'the iron-bound door too');
  // free pieces: a stove is solid all over, a lantern only its post; the anvil and the bell are G-able, a chair is not
  const at = (type, x) => B.place({ type, x, y: 0, z: 20, rot: 0 }, rich);
  const stove = at('iron_stove', 0), lamp = at('copper_lantern', 4), anvil = at('anvil', 8), bell = at('copper_bell', 12), chair = at('chair', 16), chest = at('iron_chest', 20);
  const sb = BU.blocksOf(stove)[0];
  check(BU.PIECES.iron_stove.fire && Math.abs(sb.size[1] - 1.1) < 1e-9 && sb.size[0] === 0.9, 'the iron stove: a fire to cook at, its body solid (a campfire you can walk over)');
  check(BU.PIECES.copper_lantern.light && BU.blocksOf(lamp)[0].size[0] < 0.3, 'the copper lantern: a light; only its post to bump into');
  check(B.usable(stand(8, 0, 19), 1.9) === anvil && B.usable(stand(12, 0, 19), 1.9) === bell && B.usable(stand(16, 0, 19), 1.9) !== chair,
    'G at the anvil and at the bell; not at a chair');
  check(BU.PIECES.anvil.use === 'anvil' && BU.PIECES.copper_bell.use === 'bell', '... the anvil: the smith\'s work; the bell: it rings');
  // the iron-bound chest: twice a crate
  const inv = INV.Inventory.starting();
  const ids = Object.keys(D.items).filter((k) => D.items[k].kind === 'consumable' || D.items[k].kind === 'material').slice(0, 33);
  let n = 0;
  for (const id of ids) { inv.bag.length = 0; inv.mats.length = 0; inv.add(id, 1); const which = inv.whichOf ? inv.whichOf(id) : 'bag'; if (B.store(chest, inv, 0, which)) n++; }
  check(BU.PIECES.iron_chest.store === 2 * BU.PIECES.crate.store && n === 32 && chest.items.length === 32, `the iron-bound chest holds 32 different things, a crate 16 (${n} went in of 33)`);
  // taken down: the copper and iron come back
  const bag = INV.Inventory.starting();
  bag.add('copper_ore', 6);
  const B2 = new BU.Builds();
  const bath = B2.place({ type: 'copper_bath', x: 0, y: 0, z: 0, rot: 0 }, bag);
  check(bag.count('copper_ore') === 0 && !B2.remove(bath, bag) && bag.count('copper_ore') === 6, 'a copper bath costs 6 copper ore; taken down, it gives them back');
  // saved and loaded: every new piece, the doors' state, the chest's things
  const back = BU.Builds.load(B.save());
  const types = (b) => b.pieces.map((p) => p.type).sort().join(',');
  const lc = back.pieces.find((p) => p.type === 'iron_chest'), lg = back.pieces.find((p) => p.type === 'iron_gate');
  check(types(back) === types(B) && lc && lc.items.length === 32 && lg.open === true, `saved and loaded: every piece (${back.pieces.length}), the open gate, the chest's 32 things`);
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
