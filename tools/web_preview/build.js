// RPGx Lab: gathering and building (round 16, Lab only so far).
//
// Owner, 2026-10-31: "we also want the trees to be farmable like in Valheim more or less. Trees and ore
// for now. You would be able to build walls with wood or stone, doors windows roofs and storage crates."
// Then: "players build ... outside dungeon cities roads. no workbench needed just a hammer that you buy.
// doesnt break like valheim. same for cutting trees and ore a pickaxe and a axe. Enemies dont attack
// builds. ore can travel through waystone".
//
// The numbers: tools/asset_gen/building_data.py (combat_data.json "building"); where the trees, rocks and
// veins stand: lab_gathering.py (world "nodes"). This file holds the rules; app.js draws and plays them.
//   Nodes      the trees, rocks and veins: standing or taken, what one gives, coming back (only while you
//              are away), saved with the slot
//   Builds     what you built: where a piece would go (snapped to the 2 m grid), whether it may go there
//              (and why not), placing (it costs), taking down (all of it back), doors, crates that hold
//              things, each piece's solid boxes, saved with the slot. Nothing attacks it.
//   shapes     how the pieces, trees and rocks look, as triangles (app.js makes them meshes)
// No rendering here: run `node tools/web_preview/test_build.js`.
(function (root) {
  'use strict';
  const C = root.RPGxCombat || require('./combat.js');
  const DATA = C.DATA;
  const BD = DATA.building;
  const W = DATA.world || {};
  const SPOTS = W.nodes || [];
  const SPOT_BY_ID = new Map(SPOTS.map((n) => [n.id, n]));
  const PIECES = BD.pieces, NODES = BD.nodes, G = BD.grid, H = BD.wall_h, RISE = BD.roof_rise, RULES = BD.rules;
  const DEG = 180 / Math.PI;
  const flatLen = (x, z) => Math.hypot(x, z);

  // ------------------------------------------------------------- gathering

  // How far a node reaches out from where it stands (a tree's trunk, a rock's edge).
  const radiusOf = (n) => ({ tree: 0.35, breakable: 0.42, crop: 0.9 }[NODES[n.type].kind] || 0.85) * (n.scale || 1);   // (round 32: a crop's bed)
  const toolOf = (n) => NODES[n.type].tool;          // (null: a barrel or a crate, broken with whatever you hold)
  // Round 17c (owner: "Make barrels and crates breakble"): what a smashed barrel or crate had in it besides its
  // wood: a few coins, now and then a draught (building_data.py NODES "loot"). {coins, items: [item id]}
  function smashLoot(n, random = Math.random) {
    const L = NODES[n.type].loot || {}, [lo, hi] = L.coins || [0, 0];
    const out = { coins: lo + Math.floor(random() * (hi - lo + 1)), items: [] };
    for (const [id, chance] of L.items || []) if (random() < chance) out.items.push(id);
    return out;
  }

  class Nodes {
    constructor() {
      this.left = new Map();              // node id -> seconds until it can come back (taken ones only)
      this.events = [];                   // {type: 'taken' | 'back', node}
    }
    up(id) { return !this.left.has(id); }
    // The standing node you are in reach of (the nearest), or null.
    near(pos, reach = BD.reach) {
      let best = null, bestD = Infinity;
      for (const n of SPOTS) {
        if (!this.up(n.id)) continue;
        const d = flatLen(pos.x - n.pos[0], pos.z - n.pos[1]) - radiusOf(n);
        if (d < reach && d < bestD) { best = n; bestD = d; }
      }
      return best;
    }
    // Take it: {item, n} it gives; it is gone until it comes back.
    take(id, random = Math.random) {
      const n = SPOT_BY_ID.get(id);
      if (!n || !this.up(id)) return null;
      const spec = NODES[n.type], [item, lo, hi] = spec.gives;
      this.left.set(id, spec.regrow);
      this.events.push({ type: 'taken', node: n });
      return { item, n: lo + Math.floor(random() * (hi - lo + 1)) };
    }
    // Time passes (seconds of play); a node whose time is up comes back once you are away from it.
    update(dt, pos = null) {
      for (const [id, t] of this.left) {
        const n = SPOT_BY_ID.get(id);
        const left = Math.max(0, t - dt);
        if (left <= 0 && (!pos || flatLen(pos.x - n.pos[0], pos.z - n.pos[1]) > BD.away)) {
          this.left.delete(id);
          this.events.push({ type: 'back', node: n });
        } else this.left.set(id, left);
      }
    }
    save() { const o = {}; for (const [id, t] of this.left) o[id] = Math.round(t); return o; }
    static load(saved) {
      const ns = new Nodes();
      if (saved && typeof saved === 'object') {
        for (const [id, t] of Object.entries(saved)) if (SPOT_BY_ID.has(id) && Number.isFinite(t)) ns.left.set(id, Math.max(0, t));
      }
      return ns;
    }
  }

  // ------------------------------------------------------------- building: where a piece goes

  const slotOf = (type) => PIECES[type].slot;
  const axisOf = (p) => p.rot % 2;                 // an edge piece: 0 runs along x, 1 along z
  // Round 31: what kind of piece (edge: a wall, a door, a window, a palisade, crenellations; cell: a roof, a floor, a
  // ground tile, stairs; free: a crate, a campfire, a bed and the rest), and how tall an edge piece is
  const hOf = (type) => PIECES[type].h || H;
  const isFloor = (type) => !!PIECES[type].floor, isTile = (type) => !!PIECES[type].tile, isStairs = (type) => !!PIECES[type].stairs;
  const isRoof = (type) => slotOf(type) === 'cell' && !isFloor(type) && !isTile(type) && !isStairs(type);
  const isWall = (type) => slotOf(type) === 'edge' && !PIECES[type].battlement;
  const FLOOR_T = 0.2;                             // a floor's thickness (its y is its top, where you walk)
  const REACH_Y = 1.6;                             // a floor near your feet (within this) is what you build on
  const sizeOf = (type) => PIECES[type].size || BD.crate.size;
  // the squares a cell piece covers (stairs: their own and the next one up their rise)
  function cellsOf(p) {
    if (!isStairs(p.type)) return [[p.x, p.z]];
    const [dx, dz] = RISE_DIR[p.rot % 4];
    return [[p.x, p.z], [p.x + dx * G, p.z + dz * G]];
  }
  // how high a cell piece reaches [from, to]
  function spanOf(p) {
    if (isFloor(p.type)) return [p.y - FLOOR_T, p.y];
    if (isTile(p.type)) return [p.y - 0.1, p.y + 0.1];
    if (isStairs(p.type)) return [p.y, p.y + H];
    return [p.y, p.y + RISE];
  }
  // An edge piece's two ends (x, z).
  function endsOf(p) {
    const h = G / 2;
    return axisOf(p) === 0 ? [[p.x - h, p.z], [p.x + h, p.z]] : [[p.x, p.z - h], [p.x, p.z + h]];
  }
  // The way a roof rises (rot 0: toward +z, 1: +x, 2: -z, 3: -x), as a unit step.
  const RISE_DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const same = (a, b) => Math.abs(a - b) < 0.05;

  function segDist(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
    return flatLen(px - ax - t * dx, pz - az - t * dz);
  }
  function roadDist(x, z, roads) {
    let d = Infinity;
    for (const r of roads) for (let k = 0; k < r.length - 1; k++) d = Math.min(d, segDist(x, z, r[k][0], r[k][1], r[k + 1][0], r[k + 1][1]));
    return d;
  }
  // Where the cost is short: '' or "4 wood (you have 2)".
  function shortOf(type, inv) {
    const out = [];
    for (const [id, n] of Object.entries(PIECES[type].cost)) {
      const have = inv ? inv.count(id) : 0;
      if (have < n) out.push(`${n} ${DATA.items[id].name.toLowerCase()} (you have ${have})`);
    }
    return out.join(', ');
  }
  const costText = (type) => Object.entries(PIECES[type].cost).map(([id, n]) => `${n} ${DATA.items[id].name.toLowerCase()}`).join(', ');

  class Builds {
    constructor() {
      this.pieces = [];                   // {id, type, x, y, z, rot, open (doors), items (crates)}
      this.nextId = 1;
      this.events = [];                   // {type: 'placed' | 'removed' | 'door', piece}
    }

    // Where a piece of `type` would go if you placed it now: you stand at `from` looking along `dir`
    // (both {x, z}); `turn` counts presses of Turn. `groundAt(x, z)` is the ground's height (or null).
    // Returns {type, x, y, z, rot, steep, full, unsupported, ground}.
    spot(type, from, dir, turn, groundAt) {
      const L = flatLen(dir.x, dir.z) || 1, dx = dir.x / L, dz = dir.z / L;
      const slot = slotOf(type);
      const px = from.x + dx * (slot === 'free' ? 1.8 : 2.6), pz = from.z + dz * (slot === 'free' ? 1.8 : 2.6);
      const s = { type, x: 0, y: 0, z: 0, rot: 0, steep: 0, full: false, unsupported: false, ground: true };
      const feet = Number.isFinite(from.y) ? from.y : null;
      if (slot === 'edge') {
        // a wall faces you; Turn swaps it round (and a door's hinge side every second press)
        const axis = ((Math.abs(dz) >= Math.abs(dx) ? 0 : 1) + turn) % 2;
        s.rot = axis + (PIECES[type].door ? 2 * (Math.floor(turn / 2) % 2) : 0);
        if (axis === 0) { s.z = Math.round(pz / G) * G; s.x = (Math.floor(px / G) + 0.5) * G; } else { s.x = Math.round(px / G) * G; s.z = (Math.floor(pz / G) + 0.5) * G; }
        const below = this.pieces.filter((p) => slotOf(p.type) === 'edge' && axisOf(p) === axis && same(p.x, s.x) && same(p.z, s.z));
        if (below.length) {
          const top = below.reduce((a, b) => (b.y > a.y ? b : a));
          s.y = top.y + hOf(top.type);                            // on top of what stands there
          if (PIECES[top.type].top) s.capped = PIECES[top.type].name;     // (round 31: nothing goes on crenellations or a palisade)
          s.full = !PIECES[type].battlement && below.filter((p) => isWall(p.type)).length >= BD.stack;
        } else {
          // (round 31: on a floor, where you stand on it; else on the ground)
          const fl = this._floorsAtEdge(s.x, s.z, axis).filter((f) => feet === null || Math.abs(f.y - feet) < REACH_Y)
            .sort((a, b) => Math.abs(a.y - (feet || 0)) - Math.abs(b.y - (feet || 0)))[0];
          if (fl) s.y = fl.y;
          else {
            this._onGround(s, endsOf(s).concat([[s.x, s.z]]), groundAt);
            if (PIECES[type].battlement && !PIECES[type].fence) s.needs = 'Crenellations go on top of a wall (or the edge of a floor).';   // (round 37: a fence, a railing: anywhere)
          }
        }
      } else if (slot === 'cell') {
        s.x = (Math.floor(px / G) + 0.5) * G; s.z = (Math.floor(pz / G) + 0.5) * G;
        const base = Math.abs(dz) >= Math.abs(dx) ? (dz >= 0 ? 0 : 2) : (dx >= 0 ? 1 : 3);   // rises away from you
        s.rot = (base + turn) % 4;
        if (isFloor(type)) {
          // (round 31) a floor: on the walls round its square, or level with a floor beside it; the level just above
          // your feet first (so from the ground inside, the walls' top; standing on a floor, beside it)
          const ys = this._floorBases(s.x, s.z);
          if (!ys.length) { s.unsupported = true; s.needs = 'A floor rests on walls round its square, or beside another floor. On the ground, lay tiles.'; this._onGround(s, [[s.x, s.z]], groundAt); s.y += H; }
          else { const up = ys.filter((y) => feet === null || y >= feet - 0.5).sort((a, b) => a - b); s.y = up.length ? up[0] : Math.max(...ys); }
        } else if (isTile(type)) {
          // (round 31) ground tiles lie on the ground itself, following it (they hold nothing up)
          const h = G / 2;
          this._onGround(s, [[s.x - h, s.z - h], [s.x + h, s.z - h], [s.x + h, s.z + h], [s.x - h, s.z + h], [s.x, s.z]], groundAt);
          if (s.ground) {
            s.y = groundAt(s.x, s.z);
            // the corners' heights in the tile's own frame (it is turned by rot): x, z of (-h,-h) (h,-h) (h,h) (-h,h)
            const c = Math.cos(s.rot * Math.PI / 2), sn = Math.sin(s.rot * Math.PI / 2);
            s.c = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([lx, lz]) => Math.round((groundAt(s.x + lx * c + lz * sn, s.z - lx * sn + lz * c) - s.y) * 100) / 100);
          }
        } else if (isStairs(type)) {
          // (round 31) stairs: from their foot (on a floor you stand on, or the ground) up one wall's height over two squares
          const fl = this._floorAt(s.x, s.z, feet);
          if (fl) s.y = fl.y;
          else { const [ddx, ddz] = RISE_DIR[s.rot]; this._onGround(s, [[s.x, s.z], [s.x + ddx * G * 0.5, s.z + ddz * G * 0.5]], groundAt); s.y += 0.1; }
        } else {
          const y = this._roofBase(s.x, s.z);
          if (y === null) { s.unsupported = true; this._onGround(s, [[s.x, s.z]], groundAt); s.y += H; } else s.y = y;
        }
      } else {
        s.x = Math.round(px * 2) / 2; s.z = Math.round(pz * 2) / 2; s.rot = turn % 4;
        const c = sizeOf(type), hx = c[0] / 2, hz = c[2] / 2;
        const fl = this._floorAt(s.x, s.z, feet);                 // (round 31: on a floor you stand on)
        if (fl) s.y = fl.y;
        else {
          const r = s.rot % 2 ? [hz, hx] : [hx, hz];
          this._onGround(s, [[s.x - r[0], s.z - r[1]], [s.x + r[0], s.z - r[1]], [s.x + r[0], s.z + r[1]], [s.x - r[0], s.z + r[1]], [s.x, s.z]], groundAt);
          s.y += 0.1;                                             // (a crate sits on the ground, not in it)
        }
        if (PIECES[type].bed && this.homes().length >= BD.homes.max) s.needs = `You have ${BD.homes.max} homes (beds) already: take one down first.`;
      }
      return s;
    }
    // Round 31: the floors whose square has the edge at (x, z) on its border (an edge piece's axis)
    _floorsAtEdge(x, z, axis) {
      const h = G / 2;
      return this.pieces.filter((f) => isFloor(f.type) && (axis === 0 ? same(f.x, x) && (same(f.z, z - h) || same(f.z, z + h)) : same(f.z, z) && (same(f.x, x - h) || same(f.x, x + h))));
    }
    // ... the floor over the point (x, z) nearest your feet (within reach), or null
    _floorAt(x, z, feet) {
      const h = G / 2 + 0.01;
      return this.pieces.filter((f) => isFloor(f.type) && Math.abs(f.x - x) <= h && Math.abs(f.z - z) <= h && (feet === null || Math.abs(f.y - feet) < REACH_Y))
        .sort((a, b) => Math.abs(a.y - (feet || 0)) - Math.abs(b.y - (feet || 0)))[0] || null;
    }
    // ... where a floor over the square at (x, z) can rest: the tops of the walls round it, floors beside it
    _floorBases(x, z) {
      const h = G / 2, out = [];
      for (const p of this.pieces) {
        if (isWall(p.type)) {
          const onEdge = (axisOf(p) === 0 && same(p.x, x) && (same(p.z, z - h) || same(p.z, z + h))) || (axisOf(p) === 1 && same(p.z, z) && (same(p.x, x - h) || same(p.x, x + h)));
          if (onEdge) out.push(p.y + hOf(p.type));
        } else if (isFloor(p.type) && Math.abs(p.x - x) + Math.abs(p.z - z) > G * 0.9 && Math.abs(p.x - x) + Math.abs(p.z - z) < G * 1.1) out.push(p.y);
      }
      return [...new Set(out.map((y) => Math.round(y * 1000) / 1000))];
    }
    // Round 31: your homes: the beds, in the order of their home number
    homes() { return this.pieces.filter((p) => PIECES[p.type].bed).sort((a, b) => (a.home || 9) - (b.home || 9)); }
    _onGround(s, pts, groundAt) {
      const ys = pts.map(([x, z]) => groundAt(x, z));
      if (ys.some((y) => y === null || y === undefined)) { s.ground = false; s.y = 0; return; }
      s.y = Math.min(...ys) - 0.1;
      s.steep = Math.max(...ys) - Math.min(...ys);
    }
    // How high a roof over the square at (x, z) sits: on the highest wall round it, else beside a roof
    // next to it (where that one's edge is). null when nothing holds it up.
    _roofBase(x, z) {
      const h = G / 2;
      let best = null;
      for (const p of this.pieces) {
        if (isWall(p.type)) {
          const onEdge = (axisOf(p) === 0 && same(p.x, x) && (same(p.z, z - h) || same(p.z, z + h)))
            || (axisOf(p) === 1 && same(p.z, z) && (same(p.x, x - h) || same(p.x, x + h)));
          if (onEdge) best = Math.max(best === null ? -Infinity : best, p.y + hOf(p.type));
        } else if (isRoof(p.type)) {
          const ox = Math.round((x - p.x) / G), oz = Math.round((z - p.z) / G);
          if (Math.abs(ox) + Math.abs(oz) !== 1 || !same(Math.abs(x - p.x) + Math.abs(z - p.z), G)) continue;
          const [rx, rz] = RISE_DIR[p.rot];
          // beside its high edge: start at its top; beside its low edge: at its foot; beside its sides: level with it
          const y = rx === ox && rz === oz ? p.y + RISE : rx === -ox && rz === -oz ? p.y - RISE : p.y;
          best = Math.max(best === null ? -Infinity : best, y);
        }
      }
      return best;
    }
    // The pieces at the same place as spot `s` (an edge at the same height, a square at the same height,
    // a crate that overlaps).
    _clash(s) {
      const slot = slotOf(s.type);
      return this.pieces.filter((p) => {
        if (slot === 'edge') return slotOf(p.type) === 'edge' && axisOf(p) === axisOf(s) && same(p.x, s.x) && same(p.z, s.z) && Math.abs(p.y - s.y) < 0.5;
        if (slot === 'cell') {
          // (round 31: two cell pieces on a common square, reaching over the same heights; stairs over ground tiles is fine)
          if (slotOf(p.type) !== 'cell' || (isTile(p.type) !== isTile(s.type) && (isStairs(p.type) || isStairs(s.type) || isFloor(p.type) || isFloor(s.type)))) return false;
          if (!cellsOf(p).some(([a, b]) => cellsOf(s).some(([c, d]) => same(a, c) && same(b, d)))) return false;
          const [a0, a1] = spanOf(p), [b0, b1] = spanOf(s);
          return Math.min(a1, b1) - Math.max(a0, b0) > -0.05 && !(isRoof(p.type) && isRoof(s.type) && Math.abs(p.y - s.y) >= 0.6);
        }
        if (slotOf(p.type) === 'free') {
          const ra = Math.hypot(sizeOf(p.type)[0], sizeOf(p.type)[2]) / 2, rb = Math.hypot(sizeOf(s.type)[0], sizeOf(s.type)[2]) / 2;
          return flatLen(p.x - s.x, p.z - s.z) < Math.max(0.95, (ra + rb) * 0.7) && Math.abs(p.y - s.y) < 1.2;
        }
        if (slotOf(p.type) === 'edge') {
          const [[ax, az], [bx, bz]] = endsOf(p);
          return segDist(s.x, s.z, ax, az, bx, bz) < 0.6 && s.y < p.y + H && s.y + 0.8 > p.y;
        }
        return false;
      });
    }

    // Why spot `s` can't take its piece (a line to show), or null when it can. `env`: what is round about,
    // from app.js: {inDungeon, places [{name, pos: [x, z], r}], roads [[[x, z], ...]], water [{x, z, r}],
    // mouths [{name, x, z}], stones [{x, z}], camps [{x, z}], clearings [{name, x, z, r}],
    // blocked(s) (something solid in the way), player {x, y, z}}; `inv` pays.
    check(s, env, inv) {
      const R = RULES, pts = [[s.x, s.z]].concat(slotOf(s.type) === 'edge' ? endsOf(s) : []);
      if (env.inDungeon) return 'No building in a dungeon.';
      if (s.full) return `Walls go no higher than ${BD.stack}.`;
      if (s.capped) return `Nothing goes on top of the ${s.capped.toLowerCase()}.`;          // (round 31)
      if (s.needs) return s.needs;
      if (s.unsupported) return 'A roof needs a wall under it, or a roof beside it.';
      if (!s.ground) return 'You can\'t build here.';
      if (s.steep > (isTile(s.type) ? BD.tile_steep || 0.6 : R.steep)) return 'Too steep here: find flatter ground.';
      for (const w of env.water || []) if (pts.some(([x, z]) => flatLen(x - w.x, z - w.z) < w.r + R.water)) return 'Not in the water.';
      if (env.wet && pts.some(([x, z]) => env.wet(x, z))) return 'Not in the water.';            // (round 17: the Frontier's water)
      for (const p of env.places || []) if (flatLen(s.x - p.pos[0], s.z - p.pos[1]) < p.r + R.town) return `Not in ${p.name}: build outside it.`;
      if (pts.some(([x, z]) => roadDist(x, z, env.roads || []) < R.road)) return 'Not on the road.';
      for (const m of env.mouths || []) if (flatLen(s.x - m.x, s.z - m.z) < R.mouth) return `Too near the way into ${m.name}.`;
      for (const w of env.stones || []) if (flatLen(s.x - w.x, s.z - w.z) < R.waystone) return 'Leave room round the waystone.';
      for (const c of env.camps || []) if (flatLen(s.x - c.x, s.z - c.z) < R.camp) return 'Not in a bandit camp.';
      for (const c of env.clearings || []) if (flatLen(s.x - c.x, s.z - c.z) < c.r + R.clearing) return `Not in ${c.name}'s clearing.`;
      if (this._clash(s).length) return 'Something is built there already.';
      if (env.blocked && env.blocked(s)) return 'Something is in the way.';
      if (env.player && overlapsPlayer(s, env.player)) return 'Step out of the way first.';
      const short = shortOf(s.type, inv);
      if (short) return `Needs ${short}.`;
      return null;
    }

    // Put the piece there (after check() said yes): it costs its materials. Returns the piece.
    place(s, inv) {
      for (const [id, n] of Object.entries(PIECES[s.type].cost)) inv.remove(id, n);
      const p = { id: this.nextId++, type: s.type, x: s.x, y: Math.round(s.y * 1000) / 1000, z: s.z, rot: s.rot };
      if (PIECES[s.type].door) p.open = false;
      if (PIECES[s.type].store) p.items = [];
      if (isTile(s.type)) p.c = (s.c || [0, 0, 0, 0]).slice();                      // (round 31: a tile follows the ground)
      if (PIECES[s.type].bed) { const used = this.homes().map((b) => b.home); p.home = [1, 2, 3, 4, 5].find((k) => !used.includes(k)); }
      this.pieces.push(p);
      this.events.push({ type: 'placed', piece: p });
      return p;
    }
    // The piece you are looking at (from `from` along `dir`): the nearest to a point 1.8 m ahead, the top
    // one where they stack. null if none within reach.
    pick(from, dir) {
      const L = flatLen(dir.x, dir.z) || 1, px = from.x + dir.x / L * 1.8, pz = from.z + dir.z / L * 1.8;
      let best = null, bestD = 1.6;
      for (const p of this.pieces) {
        const d = slotOf(p.type) === 'edge' ? segDist(px, pz, ...endsOf(p)[0], ...endsOf(p)[1]) : Math.min(...cellsOf(p).map(([x, z]) => flatLen(px - x, pz - z))) - (slotOf(p.type) === 'cell' ? 0.6 : 0);
        if (d < bestD - 0.05 || (best && Math.abs(d - bestD) < 0.05 && p.y > best.y)) { best = p; bestD = Math.min(d, bestD); }
      }
      return best;
    }
    // Round 31: the pieces `q` stands on (none: it stands on the ground): an edge on the wall under it or a floor's edge;
    // a floor on the walls round it or a floor beside it; stairs or a free piece on a floor under it.
    restsOn(q) {
      const slot = slotOf(q.type), h = G / 2;
      if (slot === 'edge') {
        const out = this.pieces.filter((w) => w !== q && slotOf(w.type) === 'edge' && axisOf(w) === axisOf(q) && same(w.x, q.x) && same(w.z, q.z) && same(w.y + hOf(w.type), q.y));
        return out.concat(this._floorsAtEdge(q.x, q.z, axisOf(q)).filter((f) => same(f.y, q.y)));
      }
      if (isFloor(q.type)) {
        return this.pieces.filter((p) => p !== q && ((isWall(p.type) && same(p.y + hOf(p.type), q.y)
          && ((axisOf(p) === 0 && same(p.x, q.x) && (same(p.z, q.z - h) || same(p.z, q.z + h))) || (axisOf(p) === 1 && same(p.z, q.z) && (same(p.x, q.x - h) || same(p.x, q.x + h)))))
          || (isFloor(p.type) && same(p.y, q.y) && Math.abs(Math.abs(p.x - q.x) + Math.abs(p.z - q.z) - G) < 0.1)));
      }
      if (isStairs(q.type) || slot === 'free') return this.pieces.filter((f) => f !== q && isFloor(f.type) && same(f.y, q.y) && Math.abs(f.x - q.x) <= h + 0.01 && Math.abs(f.z - q.z) <= h + 0.01);
      return [];
    }
    // What a piece holds up: walls on top of it, roofs that rest on it alone (round 31: anything that stands on it alone).
    _restingOn(p) {
      for (const q of this.pieces) {
        if (q === p || isRoof(q.type)) continue;
        const on = this.restsOn(q);
        if (on.length && on.every((x) => x === p)) return q;
      }
      for (const q of this.pieces) {
        if (q === p || !isRoof(q.type)) continue;
        const before = this._roofBase(q.x, q.z);
        const i = this.pieces.indexOf(p);
        this.pieces.splice(i, 1);
        const after = this._roofBase(q.x, q.z);
        this.pieces.splice(i, 0, p);
        if (before !== null && after === null) return q;
      }
      return null;
    }
    // Why the piece can't come down (a line), or null.
    removeBlock(p, inv) {
      if (p.items && p.items.length) return 'Empty the crate first.';
      const on = this._restingOn(p);
      if (on) return `Take down the ${PIECES[on.type].name.toLowerCase()} it holds up first.`;
      for (const [id, n] of Object.entries(PIECES[p.type].cost)) if (roomFor(inv, id) < n) return 'Your bag is too full to take it down.';
      return null;
    }
    // Take it down: all its materials back in the bag.
    remove(p, inv) {
      const why = this.removeBlock(p, inv);
      if (why) return why;
      for (const [id, n] of Object.entries(PIECES[p.type].cost)) inv.add(id, n);
      this.pieces.splice(this.pieces.indexOf(p), 1);
      this.events.push({ type: 'removed', piece: p });
      return null;
    }
    toggleDoor(p) {
      if (!PIECES[p.type].door) return false;
      p.open = !p.open;
      this.events.push({ type: 'door', piece: p });
      return true;
    }
    // The piece you can use (a door to open, a crate to open) within reach of `pos`, or null. With `dir`
    // (the way you face, {x, z}), what is in front of you comes before what is beside or behind you.
    usable(pos, reach = 1.9, dir = null) {
      let best = null, bestS = Infinity;
      const L = dir ? flatLen(dir.x, dir.z) || 1 : 1;
      for (const p of this.pieces) {
        if (!PIECES[p.type].door && !PIECES[p.type].store && !PIECES[p.type].bed && !PIECES[p.type].use) continue;       // (round 31: a bed: rest; round 37: an anvil, a bell)
        if (Math.abs(pos.y - p.y) > 2.2) continue;
        const dx = p.x - pos.x, dz = p.z - pos.z, d = flatLen(dx, dz);
        if (d >= reach) continue;
        const ahead = dir && d > 1e-6 ? (dx * dir.x + dz * dir.z) / (d * L) : 0;
        const score = d - (ahead > 0.3 ? 1.0 : 0);
        if (score < bestS) { best = p; bestS = score; }
      }
      return best;
    }

    // A crate: put the stack at bag position `index` in (true if it went), or take the crate's stack at
    // `index` out into the bag (as much as fits). `which`: 'bag' or 'mats' (round 21b: the materials bag).
    store(p, inv, index, which = 'bag') {
      const L = inv.list ? inv.list(which) : inv.bag, e = L[index], cap = PIECES[p.type].store;
      if (!e || !p.items) return false;
      const x = copyEntry(e);
      const same_ = p.items.find((q) => q.id === x.id && !q.r && !x.r && (DATA.items[x.id].kind === 'material' || DATA.items[x.id].kind === 'consumable'));
      if (same_) same_.n += x.n;
      else if (p.items.length < cap) p.items.push(x);
      else return false;
      L.splice(index, 1);
      return true;
    }
    takeOut(p, inv, index) {
      const x = p.items && p.items[index];
      if (!x) return 0;
      // (round 28: a piece keeps its item level and wear in a crate)
      const item = x.r || x.il ? { id: x.id, r: x.r || 'grey', s: x.s || {}, u: x.u || 0, leg: x.leg || null, il: x.il || 0, d: x.d === undefined ? 100 : x.d } : x.id;
      const got = inv.add(item, x.n);
      x.n -= got;
      if (!x.n) p.items.splice(index, 1);
      return got;
    }

    save() {
      return { next: this.nextId, pieces: this.pieces.map((p) => {
        const o = [p.type, p.x, p.y, p.z, p.rot];
        if (p.open !== undefined) o.push(p.open ? 1 : 0);
        if (p.items) o.push(p.items.map(copyEntry));
        if (p.c || p.home) o.push(p.c ? { c: p.c } : { home: p.home });            // (round 31: a tile's corners, a bed's home)
        return o;
      }) };
    }
    static load(saved) {
      const b = new Builds();
      if (!saved || !Array.isArray(saved.pieces)) return b;
      for (const row of saved.pieces) {
        const [type, x, y, z, rot] = row;
        if (!PIECES[type] || ![x, y, z, rot].every(Number.isFinite)) continue;
        const p = { id: b.nextId++, type, x, y, z, rot: ((rot % 4) + 4) % 4 };
        let k = 5;
        if (PIECES[type].door) p.open = !!row[k++];
        if (PIECES[type].store) p.items = (Array.isArray(row[k++]) ? row[k - 1] : []).filter((e) => e && DATA.items[e.id] && e.n > 0).map(copyEntry);
        const x2 = row[k] && typeof row[k] === 'object' && !Array.isArray(row[k]) ? row[k] : {};
        if (isTile(type)) p.c = Array.isArray(x2.c) && x2.c.length === 4 && x2.c.every(Number.isFinite) ? x2.c.slice() : [0, 0, 0, 0];
        if (PIECES[type].bed) { const used = b.pieces.filter((q) => q.home).map((q) => q.home); p.home = Number.isInteger(x2.home) && !used.includes(x2.home) ? x2.home : [1, 2, 3, 4, 5].find((n) => !used.includes(n)); }
        b.pieces.push(p);
      }
      return b;
    }
  }

  function copyEntry(e) {
    const o = { id: e.id, n: e.n };
    if (e.r) { o.r = e.r; o.s = Object.assign({}, e.s); if (e.u) o.u = e.u; if (e.leg) o.leg = e.leg; }
    if (e.il) o.il = e.il;                                 // (round 28: item level and wear)
    if (e.d !== undefined && e.d < 100) o.d = e.d;
    return o;
  }
  // How many more of `id` the bag takes (round 21b: its own bag's room: inventory.js roomFor).
  function roomFor(inv, id) {
    if (inv.roomFor) return inv.roomFor(id);
    const it = DATA.items[id], stack = (it && it.stack) || DATA.stack;
    let n = (DATA.bag_size - inv.bag.length) * stack;
    for (const e of inv.bag) if (e.id === id && !e.r) n += Math.max(0, stack - e.n);
    return n;
  }
  // Is the player (a capsule standing at p) where the piece would be?
  function overlapsPlayer(s, p) {
    const slot = slotOf(s.type);
    if (slot === 'cell') return isStairs(s.type) && Math.abs(p.y - s.y) < 1 && cellsOf(s).some(([x, z]) => Math.abs(p.x - x) < G / 2 && Math.abs(p.z - z) < G / 2);
    if (p.y + 1.8 < s.y || p.y > s.y + (slot === 'edge' ? hOf(s.type) : sizeOf(s.type)[1])) return false;
    if (slot === 'edge') { const [[ax, az], [bx, bz]] = endsOf(s); return segDist(p.x, p.z, ax, az, bx, bz) < 0.55; }
    const z = sizeOf(s.type);
    return flatLen(p.x - s.x, p.z - s.z) < Math.max(0.95, Math.hypot(z[0], z[2]) / 2 + 0.3);
  }
  // Points round a piece to test for anything solid in the way: [{x, y, z, r}].
  function probesOf(s) {
    const slot = slotOf(s.type);
    if (slot === 'edge') {
      const out = [], ax = axisOf(s);
      for (const k of [-0.6, 0, 0.6]) for (const h of [0.7, 1.7]) out.push({ x: s.x + (ax === 0 ? k : 0), y: s.y + h, z: s.z + (ax === 1 ? k : 0), r: 0.28 });
      return out;
    }
    if (isStairs(s.type)) { const [dx, dz] = RISE_DIR[s.rot % 4]; return [0.3, 0.6, 0.9].map((t) => ({ x: s.x + dx * (t * 2 - 0.5) * G, y: s.y + t * H + 0.5, z: s.z + dz * (t * 2 - 0.5) * G, r: 0.3 })); }
    if (isFloor(s.type)) return [{ x: s.x, y: s.y - 0.1, z: s.z, r: 0.25 }];
    if (isTile(s.type)) return [];
    if (slot === 'cell') return [{ x: s.x, y: s.y + RISE / 2, z: s.z, r: 0.3 }];
    // a free piece: its middle, and its ends when it is long (a bed, a table, a bench)
    const z = sizeOf(s.type), long = Math.max(z[0], z[2]), along = (z[2] >= z[0]) !== (s.rot % 2 === 1) ? [0, 1] : [1, 0];
    const pts = [[0, 0]].concat(long > 1.2 ? [[-1, -1], [1, 1]].map(([a]) => [along[0] * a * (long / 2 - 0.35), along[1] * a * (long / 2 - 0.35)]) : []);
    return pts.map(([ox, oz]) => ({ x: s.x + ox, y: s.y + Math.min(0.4, z[1] / 2), z: s.z + oz, r: Math.min(0.38, Math.min(z[0], z[2]) / 2) }));
  }

  // The solid boxes of a piece (sim.js Block specs: pos, size, rot in degrees). A door's leaf only
  // while it is shut.
  function blocksOf(p) {
    const slot = slotOf(p.type), yaw = (axisOf(p) === 0 ? 0 : 90), P = PIECES[p.type];
    // round 31: crenellations (a low wall of merlons), a palisade (thicker logs), floors, ground tiles (nothing: you walk
    // on the ground under them), stairs (a ramp you walk up), and the free pieces by their size (a campfire is low)
    if (P.battlement) return [{ pos: [p.x, p.y + hOf(p.type) / 2, p.z], size: [G, hOf(p.type), P.fence ? 0.16 : 0.36], rot: [0, yaw, 0] }];   // (round 37: a fence is thin)
    if (P.palisade) return [{ pos: [p.x, p.y + H / 2, p.z], size: [G, H, 0.36], rot: [0, yaw, 0] }];
    if (isFloor(p.type)) return [{ pos: [p.x, p.y - FLOOR_T / 2, p.z], size: [G + 0.02, FLOOR_T, G + 0.02], rot: [0, 0, 0] }];
    if (isTile(p.type)) return [];
    if (isStairs(p.type)) {
      const [dx, dz] = RISE_DIR[p.rot % 4], pitch = Math.atan2(H, 2 * G) * DEG, len = Math.hypot(2 * G, H);
      return [{ pos: [p.x + dx * G / 2, p.y + H / 2 - 0.05, p.z + dz * G / 2], size: [G - 0.1, 0.16, len], rot: [-pitch, (p.rot % 4) * 90, 0], cam: false }];
    }
    if (slot === 'free' && P.fire && !P.solid) return [{ pos: [p.x, p.y + 0.15, p.z], size: [0.9, 0.3, 0.9], cam: false }];
    if (slot === 'free' && P.light) return [{ pos: [p.x, p.y + 1, p.z], size: [0.22, 2, 0.22], cam: false }];
    if (slot === 'free' && p.type === 'banner') return [{ pos: [p.x, p.y + 1.5, p.z], size: [0.18, 3, 0.18], rot: [0, p.rot * 90, 0], cam: false }];
    if (slot === 'edge') {
      const thick = PIECES[p.type].look === 'stone' ? 0.3 : 0.22;
      if (!PIECES[p.type].door) return [{ pos: [p.x, p.y + H / 2, p.z], size: [G, H, thick], rot: [0, yaw, 0] }];
      const ux = axisOf(p) === 0 ? 1 : 0, uz = 1 - ux, post = 0.24, h = (G - post) / 2;
      const out = [
        { pos: [p.x - ux * h, p.y + H / 2, p.z - uz * h], size: [post, H, 0.3], rot: [0, yaw, 0] },
        { pos: [p.x + ux * h, p.y + H / 2, p.z + uz * h], size: [post, H, 0.3], rot: [0, yaw, 0] },
        { pos: [p.x, p.y + (H + DOOR_H) / 2, p.z], size: [G, H - DOOR_H, 0.3], rot: [0, yaw, 0] },
      ];
      if (!p.open) out.push({ pos: [p.x, p.y + DOOR_H / 2, p.z], size: [G - 2 * post, DOOR_H, 0.12], rot: [0, yaw, 0] });
      return out;
    }
    if (slot === 'cell') {
      const pitch = Math.atan2(RISE, G) * DEG;
      return [{ pos: [p.x, p.y + RISE / 2 + 0.07, p.z], size: [G + 0.1, 0.16, Math.hypot(G, RISE) + 0.1], rot: [-pitch, p.rot * 90, 0], cam: false }];
    }
    const c = sizeOf(p.type);
    return [{ pos: [p.x, p.y + c[1] / 2, p.z], size: c, rot: [0, p.rot * 90, 0], cam: p.type === 'crate' ? undefined : false }];
  }
  const DOOR_H = 2.15;

  // ------------------------------------------------------------- shapes (triangles, sRGB colours, texture names)

  function Mesh() { return { p: [], c: [], l: [] }; }
  function tri(m, a, b, c, col, layer) { m.p.push(...a, ...b, ...c); m.c.push(...col); m.l.push(layer); }
  function quad(m, a, b, c, d, col, layer) { tri(m, a, b, c, col, layer); tri(m, a, c, d, col, layer); }
  // Eight corners: bottom 0-3 then top 4-7, each ring counter-clockwise seen from above.
  function hexa(m, v, col, layer, top = col) {
    quad(m, v[4], v[5], v[6], v[7], top, layer);          // top (seen from above: counter-clockwise)
    quad(m, v[0], v[3], v[2], v[1], col, layer);          // bottom
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(m, v[i], v[j], v[j + 4], v[i + 4], col, layer);
    }
  }
  function box(m, x0, x1, y0, y1, z0, z1, col, layer, top) {
    hexa(m, [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], col, layer, top);
  }
  // A prism round the y axis (a trunk, a cone when r1 is 0).
  function prism(m, cx, cz, r0, r1, y0, y1, sides, col, layer, a0 = 0, top = col) {
    for (let i = 0; i < sides; i++) {
      const a = a0 + i / sides * Math.PI * 2, b = a0 + (i + 1) / sides * Math.PI * 2;
      const p0 = [cx + Math.sin(a) * r0, y0, cz + Math.cos(a) * r0], p1 = [cx + Math.sin(b) * r0, y0, cz + Math.cos(b) * r0];
      const q0 = [cx + Math.sin(a) * r1, y1, cz + Math.cos(a) * r1], q1 = [cx + Math.sin(b) * r1, y1, cz + Math.cos(b) * r1];
      if (r1 > 1e-6) quad(m, p0, p1, q1, q0, col, layer); else tri(m, p0, p1, q0, col, layer);
      if (r1 > 1e-6) tri(m, [cx, y1, cz], q0, q1, top, layer);
      tri(m, [cx, y0, cz], p1, p0, col, layer);
    }
  }
  // A lumpy ball (an icosahedron, pushed about a little): a canopy, a rock.
  const ICO = (() => {
    const t = (1 + Math.sqrt(5)) / 2;
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
      .map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; });
    const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    return { v, f };
  })();
  function blob(m, cx, cy, cz, rx, ry, rz, col, layer, seed = 1, jitter = 0.14, flatBottom = false) {
    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const v = ICO.v.map(([x, y, z]) => {
      const k = 1 + (rnd() - 0.5) * 2 * jitter;
      const yy = flatBottom ? Math.max(y, -0.35) : y;
      return [cx + x * rx * k, cy + yy * ry * k, cz + z * rz * k];
    });
    // (round 22, owner 2026-11-29: "some tree texture normals are inverted": the corners were taken the wrong way round,
    // so every blob, the trees' crowns, the rocks and the ore, was drawn inside out)
    for (const [a, b, c] of ICO.f) tri(m, v[a], v[b], v[c], col, layer);
  }
  function shift(m, dx, dy, dz, from = 0) {
    for (let i = from; i < m.p.length; i += 3) { m.p[i] += dx; m.p[i + 1] += dy; m.p[i + 2] += dz; }
  }
  function rotY(m, yaw, from = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = from; i < m.p.length; i += 3) {
      const x = m.p[i], z = m.p[i + 2];
      m.p[i] = x * c + z * s; m.p[i + 2] = -x * s + z * c;
    }
  }

  const WOOD = [150, 104, 62], WOOD_D = [88, 58, 34], WOOD_L = [176, 128, 80], STONE = [150, 146, 138], STONE_D = [116, 112, 106], STONE_L = [172, 168, 160];
  const SHINGLE = [112, 72, 44], SLATE = [82, 88, 100];

  // A piece's look, in its own frame: x along the wall (or across a roof square), y up from its base,
  // z through the wall (a roof rises toward +z). app.js turns it by the piece's rot.
  function pieceShape(type, part = 'all', corners = null) {
    const P = PIECES[type], m = Mesh(), h = G / 2;
    const r37 = pieceShape37(type, part);                    // (round 37: copper and iron, the home)
    if (r37) return r37;
    const r31 = pieceShape31(type, part, corners);           // (round 31: the new pieces)
    if (r31) return r31;
    if (P.slot === 'edge') {
      const stone = P.look === 'stone', t = stone ? 0.15 : 0.11, body = stone ? STONE : WOOD, layer = stone ? 'masonry' : 'planks';
      const frame = stone ? STONE_D : WOOD_D, frameLayer = stone ? 'masonry' : 'bark';
      if (P.door) {
        if (part === 'leaf') {
          const w = G - 0.48;                                   // hinged at x = 0
          box(m, 0.02, w - 0.02, 0.02, DOOR_H - 0.02, -0.05, 0.05, WOOD_L, 'planks');
          box(m, 0.1, w - 0.1, 0.42, 0.56, 0.05, 0.09, WOOD_D, 'bark');
          box(m, 0.1, w - 0.1, 1.56, 1.7, 0.05, 0.09, WOOD_D, 'bark');
          box(m, w - 0.24, w - 0.14, 1.0, 1.12, 0.05, 0.12, [60, 58, 56], 'flat');
          return m;
        }
        const post = stone ? STONE_D : WOOD_D, postLayer = stone ? 'masonry' : 'bark';            // (round 31: the stone door)
        box(m, -h, -h + 0.24, -0.3, H, -0.15, 0.15, post, postLayer);
        box(m, h - 0.24, h, -0.3, H, -0.15, 0.15, post, postLayer);
        box(m, -h, h, DOOR_H, H, -0.15, 0.15, stone ? STONE : post, postLayer);
        if (stone) box(m, -h - 0.02, h + 0.02, H - 0.16, H, -0.17, 0.17, STONE_L, 'masonry');
        box(m, -h + 0.24, h - 0.24, -0.3, 0.02, -0.12, 0.12, post, postLayer);          // the step
        return m;
      }
      if (P.window) {
        const w0 = -0.42, w1 = 0.42, y0 = 1.0, y1 = 1.78;
        box(m, -h + 0.12, h - 0.12, -0.3, y0, -t + 0.03, t - 0.03, body, layer);
        box(m, -h + 0.12, h - 0.12, y1, H - 0.12, -t + 0.03, t - 0.03, body, layer);
        box(m, -h + 0.12, w0, y0, y1, -t + 0.03, t - 0.03, body, layer);
        box(m, w1, h - 0.12, y0, y1, -t + 0.03, t - 0.03, body, layer);
        box(m, w0 - 0.06, w1 + 0.06, y0 - 0.08, y0, -t - 0.04, t + 0.04, frame, frameLayer);
        box(m, w0 - 0.06, w1 + 0.06, y1, y1 + 0.07, -t - 0.02, t + 0.02, frame, frameLayer);
        box(m, -0.03, 0.03, y0, y1, -0.04, 0.04, WOOD_D, 'bark');
        box(m, w0, w1, (y0 + y1) / 2 - 0.025, (y0 + y1) / 2 + 0.025, -0.04, 0.04, WOOD_D, 'bark');
      } else {
        box(m, -h + 0.12, h - 0.12, -0.3, H - 0.12, -t + 0.03, t - 0.03, body, layer);
      }
      box(m, -h, -h + 0.14, -0.3, H, -t, t, frame, frameLayer);
      box(m, h - 0.14, h, -0.3, H, -t, t, frame, frameLayer);
      box(m, -h, h, H - 0.14, H, -t - 0.01, t + 0.01, stone ? STONE_L : frame, frameLayer);
      if (stone) box(m, -h - 0.02, h + 0.02, -0.3, 0.32, -t - 0.03, t + 0.03, STONE_D, 'masonry');
      return m;
    }
    if (P.slot === 'cell') {
      // a slab from its low edge (z = -1, at the base, with an overhang) to its high edge (z = +1, RISE up)
      const col = P.look === 'stone' ? SLATE : SHINGLE, layer = P.look === 'stone' ? 'rock' : 'thatch', th = 0.14, o = 0.3;
      const yAt = (z) => (z + h) / G * RISE;
      const z0 = -h - o, z1 = h, x0 = -h - 0.06, x1 = h + 0.06;
      // (round 22: corners in box()'s order; the other way round the slab was drawn inside out)
      hexa(m, [[x0, yAt(z1), z1], [x1, yAt(z1), z1], [x1, yAt(z0), z0], [x0, yAt(z0), z0],
        [x0, yAt(z1) + th, z1], [x1, yAt(z1) + th, z1], [x1, yAt(z0) + th, z0], [x0, yAt(z0) + th, z0]], col, layer);
      // battens across it (shingle rows / slate courses)
      for (let k = 1; k < 4; k++) {
        const z = z0 + (z1 - z0) * k / 4;
        box(m, x0, x1, yAt(z) + th, yAt(z) + th + 0.035, z - 0.04, z + 0.04, P.look === 'stone' ? [66, 70, 80] : [90, 58, 36], layer);
      }
      return m;
    }
    return m;           // (the crate is the land's crate shape: app.js)
  }


  // Round 37 (owner, 2026-12-07: "more buildimg stuff. use copper and iron too for additional stuff"): the new pieces'
  // looks, in their own frames (as pieceShape). null for the others.
  const IRON_L = [108, 106, 102], IRON_D = [40, 38, 37], COPPER = [182, 104, 58], COPPER_L = [214, 142, 86];
  const VERD = [88, 152, 128], VERD_D = [60, 112, 96], GLASS = [255, 214, 140], EMBER = [255, 122, 44], WATER = [96, 150, 178];
  const OAK = [120, 82, 48];
  // the shape from vertex `from` on, stretched along x (an oval tub)
  function stretchX(m, k, from = 0) { for (let i = from; i < m.p.length; i += 3) m.p[i] *= k; }
  function doorFrame(m, post, layer, stone = false) {
    const h = G / 2;
    box(m, -h, -h + 0.24, -0.3, H, -0.15, 0.15, post, layer);
    box(m, h - 0.24, h, -0.3, H, -0.15, 0.15, post, layer);
    box(m, -h, h, DOOR_H, H, -0.15, 0.15, post, layer);
    box(m, -h + 0.24, h - 0.24, -0.3, 0.02, -0.12, 0.12, stone ? STONE_D : post, layer);
  }
  function pieceShape37(type, part) {
    const P = PIECES[type], m = Mesh(), h = G / 2;
    if (!P || !['iron_door', 'iron_gate', 'barred_window', 'iron_railing', 'wood_fence', 'copper_roof', 'copper_lantern', 'iron_stove', 'anvil', 'iron_chest',
      'chair', 'shelves', 'weapon_rack', 'armour_stand', 'copper_bell', 'copper_bath', 'stone_pillar'].includes(type)) return null;
    if (type === 'iron_door') {                         // dark planks, three iron straps, studs, a ring
      if (part === 'leaf') {
        const w = G - 0.48;
        box(m, 0.02, w - 0.02, 0.02, DOOR_H - 0.02, -0.05, 0.05, OAK, 'planks');
        for (const y of [0.32, 1.06, 1.8]) {
          box(m, 0.0, w - 0.12, y, y + 0.1, 0.05, 0.08, IRON, 'flat');
          box(m, 0.0, w - 0.12, y, y + 0.1, -0.08, -0.05, IRON, 'flat');
          for (let k = 0; k < 4; k++) box(m, 0.2 + k * (w - 0.45) / 3 - 0.025, 0.2 + k * (w - 0.45) / 3 + 0.025, y + 0.025, y + 0.075, 0.08, 0.1, IRON_L, 'flat');
        }
        prism(m, w - 0.24, 0.1, 0.07, 0.07, 1.0, 1.03, 8, IRON_L, 'flat');
        box(m, w - 0.3, w - 0.18, 1.06, 1.2, 0.05, 0.09, IRON_D, 'flat');
        return m;
      }
      doorFrame(m, WOOD_D, 'bark');
      box(m, -h - 0.02, h + 0.02, DOOR_H - 0.06, DOOR_H + 0.04, -0.17, 0.17, IRON, 'flat');
      return m;
    }
    if (type === 'iron_gate') {                         // a gate of bars with spear tips, iron posts, a barred transom
      if (part === 'leaf') {
        const w = G - 0.48, n = 8;
        for (const x of [0.02, w - 0.06]) box(m, x, x + 0.05, 0.06, DOOR_H - 0.06, -0.03, 0.03, IRON, 'flat');
        for (const y of [0.12, 1.0, DOOR_H - 0.16]) box(m, 0.02, w - 0.02, y, y + 0.05, -0.035, 0.035, IRON, 'flat');
        for (let k = 1; k < n; k++) {
          const x = k * w / n;
          box(m, x - 0.018, x + 0.018, 0.06, DOOR_H - 0.2, -0.018, 0.018, IRON, 'flat');
          prism(m, x, 0, 0.04, 0, DOOR_H - 0.2, DOOR_H - 0.04, 4, IRON_L, 'flat', Math.PI / 4);
        }
        box(m, w - 0.2, w - 0.08, 1.06, 1.16, 0.035, 0.06, IRON_L, 'flat');
        return m;
      }
      for (const x of [-h + 0.12, h - 0.12]) {
        box(m, x - 0.1, x + 0.1, -0.3, H - 0.08, -0.1, 0.1, IRON_D, 'flat');
        prism(m, x, 0, 0.11, 0.0, H - 0.08, H + 0.18, 4, IRON_L, 'flat', Math.PI / 4);
      }
      box(m, -h + 0.12, h - 0.12, DOOR_H + 0.02, DOOR_H + 0.1, -0.05, 0.05, IRON, 'flat');
      box(m, -h + 0.12, h - 0.12, H - 0.2, H - 0.12, -0.05, 0.05, IRON, 'flat');
      for (let k = 1; k < 8; k++) { const x = -h + 0.12 + k * (G - 0.24) / 8; box(m, x - 0.015, x + 0.015, DOOR_H + 0.1, H - 0.2, -0.015, 0.015, IRON, 'flat'); }
      box(m, -h + 0.24, h - 0.24, -0.3, 0.02, -0.14, 0.14, STONE_D, 'masonry');
      return m;
    }
    if (type === 'barred_window') {                     // a stone wall, an open window with five iron bars
      const t = 0.15, w0 = -0.42, w1 = 0.42, y0 = 1.0, y1 = 1.78;
      box(m, -h + 0.12, h - 0.12, -0.3, y0, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, -h + 0.12, h - 0.12, y1, H - 0.12, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, -h + 0.12, w0, y0, y1, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, w1, h - 0.12, y0, y1, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, w0 - 0.06, w1 + 0.06, y0 - 0.08, y0, -t - 0.04, t + 0.04, STONE_L, 'masonry');
      box(m, w0 - 0.06, w1 + 0.06, y1, y1 + 0.07, -t - 0.02, t + 0.02, STONE_L, 'masonry');
      for (let k = 0; k < 5; k++) { const x = w0 + (k + 0.5) * (w1 - w0) / 5; box(m, x - 0.018, x + 0.018, y0, y1, -0.018, 0.018, IRON, 'flat'); }
      box(m, w0, w1, (y0 + y1) / 2 - 0.02, (y0 + y1) / 2 + 0.02, -0.025, 0.025, IRON, 'flat');
      box(m, -h, -h + 0.14, -0.3, H, -t, t, STONE_D, 'masonry');
      box(m, h - 0.14, h, -0.3, H, -t, t, STONE_D, 'masonry');
      box(m, -h, h, H - 0.14, H, -t - 0.01, t + 0.01, STONE_L, 'masonry');
      box(m, -h - 0.02, h + 0.02, -0.3, 0.32, -t - 0.03, t + 0.03, STONE_D, 'masonry');
      return m;
    }
    if (type === 'iron_railing') {                      // posts with knobs, two rails, thin bars between
      const top = P.h;
      for (const x of [-h + 0.05, 0, h - 0.05]) {
        box(m, x - 0.035, x + 0.035, -0.2, top, -0.035, 0.035, IRON_D, 'flat');
        blob(m, x, top + 0.04, 0, 0.055, 0.055, 0.055, IRON_L, 'flat', 3, 0.05);
      }
      box(m, -h, h, top - 0.1, top - 0.05, -0.03, 0.03, IRON, 'flat');
      box(m, -h, h, 0.1, 0.14, -0.025, 0.025, IRON, 'flat');
      for (let k = 1; k < 12; k++) { const x = -h + k * G / 12; if (Math.abs(x) < 0.05) continue; box(m, x - 0.012, x + 0.012, 0.14, top - 0.1, -0.012, 0.012, IRON, 'flat'); }
      return m;
    }
    if (type === 'wood_fence') {                        // three posts, two rails
      const top = P.h;
      for (const [x, k] of [[-h + 0.06, 0], [0, 1], [h - 0.06, 2]]) {
        box(m, x - 0.06, x + 0.06, -0.25, top - 0.06, -0.06, 0.06, WOOD_D, 'bark');
        prism(m, x, 0, 0.085, 0, top - 0.06, top + 0.08, 4, WOOD_D, 'bark', Math.PI / 4 + k);
      }
      for (const y of [0.38, 0.82]) box(m, -h, h, y, y + 0.1, 0.06, 0.12, k2(y) ? WOOD : WOOD_L, 'planks');
      return m;
    }
    if (type === 'copper_roof') {                       // a sheet of green copper, standing seams down the slope
      const th = 0.1, o = 0.3, yAt = (z) => (z + h) / G * RISE;
      const z0 = -h - o, z1 = h, x0 = -h - 0.06, x1 = h + 0.06;
      hexa(m, [[x0, yAt(z1), z1], [x1, yAt(z1), z1], [x1, yAt(z0), z0], [x0, yAt(z0), z0],
        [x0, yAt(z1) + th, z1], [x1, yAt(z1) + th, z1], [x1, yAt(z0) + th, z0], [x0, yAt(z0) + th, z0]], VERD, 'flat');
      for (let k = 0; k < 6; k++) { const x = x0 + 0.17 + k * (x1 - x0 - 0.34) / 5; slopeBeam(m, x, 0.022, z0, yAt(z0) + th, z1, yAt(z1) + th, 0.045, VERD_D, 'flat'); }
      box(m, x0, x1, yAt(z0) - 0.02, yAt(z0) + th + 0.03, z0 - 0.05, z0 + 0.03, COPPER, 'flat');
      return m;
    }
    if (type === 'copper_lantern') {                    // a post, an iron arm, a copper lantern hanging from it
      prism(m, 0, 0, 0.065, 0.055, -0.2, 2.15, 6, WOOD_D, 'bark');
      prism(m, 0, 0, 0.09, 0.04, 2.15, 2.25, 6, COPPER, 'flat');
      box(m, 0, 0.5, 2.03, 2.08, -0.025, 0.025, IRON, 'flat');
      box(m, 0.41, 0.43, 1.95, 2.03, -0.01, 0.01, IRON_D, 'flat');
      prism(m, 0.42, 0, 0.15, 0.03, 1.88, 1.98, 6, COPPER, 'flat');
      prism(m, 0.42, 0, 0.1, 0.1, 1.62, 1.88, 6, GLASS, 'flat');
      for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * Math.PI * 2; box(m, 0.42 + Math.sin(a) * 0.1 - 0.012, 0.42 + Math.sin(a) * 0.1 + 0.012, 1.62, 1.88, Math.cos(a) * 0.1 - 0.012, Math.cos(a) * 0.1 + 0.012, COPPER_L, 'flat'); }
      prism(m, 0.42, 0, 0.12, 0.12, 1.57, 1.62, 6, COPPER, 'flat');
      prism(m, 0.42, 0, 0.04, 0, 1.5, 1.57, 6, COPPER, 'flat');
      return m;
    }
    if (type === 'iron_stove') {                        // a cast-iron stove on feet, the fire behind its grate, a pipe
      for (const [x, z] of [[-0.36, -0.28], [0.36, -0.28], [-0.36, 0.28], [0.36, 0.28]]) box(m, x - 0.05, x + 0.05, 0, 0.12, z - 0.05, z + 0.05, IRON_D, 'flat');
      box(m, -0.42, 0.42, 0.12, 0.86, -0.33, 0.33, IRON, 'flat');
      box(m, -0.45, 0.45, 0.86, 0.92, -0.36, 0.36, IRON_D, 'flat');
      box(m, -0.22, 0.22, 0.16, 0.5, 0.33, 0.36, IRON_L, 'flat');
      box(m, -0.16, 0.16, 0.21, 0.45, 0.36, 0.365, EMBER, 'flat');
      for (let k = 0; k < 4; k++) { const x = -0.12 + k * 0.08; box(m, x - 0.01, x + 0.01, 0.21, 0.45, 0.365, 0.375, IRON_D, 'flat'); }
      box(m, -0.22, 0.22, 0.56, 0.78, 0.33, 0.35, IRON_L, 'flat');
      box(m, 0.12, 0.2, 0.64, 0.7, 0.35, 0.39, IRON_D, 'flat');
      prism(m, 0.2, -0.16, 0.08, 0.08, 0.92, 2.35, 8, IRON_D, 'flat');
      prism(m, 0.2, -0.16, 0.14, 0.05, 2.35, 2.46, 8, IRON, 'flat');
      return m;
    }
    if (type === 'anvil') {                             // a stump, the anvil on it (a horn to one side), a hammer on its face
      prism(m, 0, 0, 0.3, 0.33, 0, 0.42, 8, [128, 90, 54], 'bark', 0.2, WOOD_L);
      box(m, -0.24, 0.24, 0.42, 0.52, -0.16, 0.16, IRON_D, 'flat');
      box(m, -0.13, 0.13, 0.52, 0.66, -0.1, 0.1, IRON, 'flat');
      box(m, -0.36, 0.3, 0.66, 0.8, -0.13, 0.13, IRON, 'flat', IRON_L);
      hexa(m, [[0.3, 0.68, 0.11], [0.55, 0.76, 0.012], [0.55, 0.76, -0.012], [0.3, 0.68, -0.11],
        [0.3, 0.8, 0.11], [0.55, 0.785, 0.012], [0.55, 0.785, -0.012], [0.3, 0.8, -0.11]], IRON, 'flat');
      box(m, -0.3, 0.05, 0.8, 0.83, 0.04, 0.07, [150, 108, 64], 'planks');
      box(m, -0.36, -0.24, 0.8, 0.88, 0.0, 0.11, IRON_D, 'flat');
      return m;
    }
    if (type === 'iron_chest') {                        // a chest of oak, iron straps and corners, a lock plate
      box(m, -0.6, 0.6, 0, 0.52, -0.36, 0.36, OAK, 'planks');
      box(m, -0.62, 0.62, 0.52, 0.76, -0.38, 0.38, WOOD, 'planks', WOOD_L);
      for (const x of [-0.38, 0.38]) box(m, x - 0.05, x + 0.05, -0.01, 0.78, -0.39, 0.39, IRON, 'flat');
      for (const x of [-0.6, 0.6]) box(m, x - 0.03, x + 0.03, -0.01, 0.78, -0.39, 0.39, IRON_D, 'flat');
      box(m, -0.62, 0.62, 0.5, 0.55, -0.385, 0.385, IRON_D, 'flat');
      box(m, -0.08, 0.08, 0.36, 0.58, 0.38, 0.41, IRON_L, 'flat');
      box(m, -0.025, 0.025, 0.42, 0.5, 0.41, 0.42, IRON_D, 'flat');
      return m;
    }
    if (type === 'chair') {
      box(m, -0.22, 0.22, 0.42, 0.48, -0.22, 0.22, WOOD_L, 'planks');
      for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) box(m, x - 0.03, x + 0.03, 0, 0.42, z - 0.03, z + 0.03, WOOD_D, 'bark');
      for (const x of [-0.18, 0.18]) box(m, x - 0.03, x + 0.03, 0.48, 1.0, -0.21, -0.15, WOOD_D, 'bark');
      for (const y of [0.66, 0.86]) box(m, -0.18, 0.18, y, y + 0.07, -0.2, -0.16, WOOD, 'planks');
      return m;
    }
    if (type === 'shelves') {                           // two uprights, four boards, jars and pots
      for (const x of [-0.58, 0.58]) box(m, x - 0.035, x + 0.035, 0, 1.8, -0.18, 0.18, WOOD_D, 'bark');
      for (const y of [0.08, 0.6, 1.12, 1.64]) box(m, -0.6, 0.6, y, y + 0.05, -0.18, 0.18, WOOD_L, 'planks');
      const POTS = [[-0.36, 0.13, [168, 92, 56], 0.11, 0.2], [-0.08, 0.13, [204, 190, 160], 0.08, 0.26], [0.3, 0.13, [96, 120, 150], 0.1, 0.18],
        [-0.3, 0.65, COPPER, 0.09, 0.22], [0.12, 0.65, [140, 160, 110], 0.08, 0.16], [0.38, 0.65, [190, 170, 120], 0.07, 0.24],
        [-0.4, 1.17, [118, 82, 140], 0.07, 0.18], [0.0, 1.17, [168, 92, 56], 0.11, 0.24], [0.34, 1.17, [214, 200, 170], 0.08, 0.14], [-0.1, 1.69, COPPER_L, 0.08, 0.18]];
      for (const [x, y, c, r, hh] of POTS) { prism(m, x, 0, r, r * 0.8, y, y + hh, 6, c, 'flat'); prism(m, x, 0, r * 0.55, r * 0.6, y + hh, y + hh + 0.04, 6, c, 'flat'); }
      return m;
    }
    if (type === 'weapon_rack') {                       // a frame of wood; a sword, an axe and a spear on it
      box(m, -0.64, 0.64, 0, 0.1, -0.18, 0.18, WOOD_D, 'bark');
      for (const x of [-0.6, 0.6]) box(m, x - 0.04, x + 0.04, 0.1, 1.55, -0.04, 0.04, WOOD_D, 'bark');
      box(m, -0.62, 0.62, 1.4, 1.48, -0.06, 0.06, WOOD, 'planks');
      box(m, -0.62, 0.62, 0.5, 0.56, -0.08, 0.08, WOOD, 'planks');
      // the sword (point down), the axe, the spear
      box(m, -0.37, -0.33, 0.12, 1.12, 0.06, 0.08, IRON_L, 'flat');
      box(m, -0.46, -0.24, 1.12, 1.16, 0.05, 0.09, IRON, 'flat');
      box(m, -0.37, -0.33, 1.16, 1.36, 0.05, 0.09, [90, 54, 30], 'bark');
      blob(m, -0.35, 1.39, 0.07, 0.03, 0.03, 0.03, GOLD, 'flat', 2, 0.05);
      box(m, -0.03, 0.03, 0.12, 1.42, 0.07, 0.11, [130, 92, 56], 'bark');
      hexa(m, [[0.03, 1.08, 0.12], [0.24, 1.0, 0.12], [0.24, 1.0, 0.07], [0.03, 1.08, 0.07], [0.03, 1.3, 0.12], [0.24, 1.38, 0.12], [0.24, 1.38, 0.07], [0.03, 1.3, 0.07]], IRON_L, 'flat');
      box(m, 0.33, 0.37, 0.12, 1.5, 0.06, 0.1, [130, 92, 56], 'bark');
      prism(m, 0.35, 0.08, 0.05, 0, 1.5, 1.72, 4, IRON_L, 'flat', Math.PI / 4);
      return m;
    }
    if (type === 'armour_stand') {                      // a cross foot, a post, shoulders, a breastplate and a helm
      box(m, -0.34, 0.34, 0, 0.08, -0.06, 0.06, WOOD_D, 'bark');
      box(m, -0.06, 0.06, 0, 0.08, -0.24, 0.24, WOOD_D, 'bark');
      prism(m, 0, 0, 0.04, 0.04, 0.08, 1.5, 6, WOOD_D, 'bark');
      box(m, -0.3, 0.3, 1.34, 1.4, -0.04, 0.04, WOOD, 'planks');
      hexa(m, [[-0.2, 0.86, 0.13], [0.2, 0.86, 0.13], [0.2, 0.86, -0.1], [-0.2, 0.86, -0.1], [-0.27, 1.38, 0.15], [0.27, 1.38, 0.15], [0.27, 1.38, -0.12], [-0.27, 1.38, -0.12]], IRON_L, 'flat');
      box(m, -0.26, 0.26, 0.86, 0.92, -0.11, 0.14, IRON, 'flat');
      for (const x of [-0.31, 0.31]) blob(m, x, 1.33, 0, 0.11, 0.08, 0.13, IRON, 'flat', 4, 0.06);
      blob(m, 0, 1.62, 0, 0.15, 0.17, 0.16, IRON, 'flat', 5, 0.05);
      box(m, -0.13, 0.13, 1.56, 1.6, 0.11, 0.16, IRON_D, 'flat');
      box(m, -0.012, 0.012, 1.5, 1.7, 0.13, 0.17, IRON_D, 'flat');
      return m;
    }
    if (type === 'copper_bell') {                       // a frame of two posts and a beam; a copper bell hangs from it
      for (const x of [-0.62, 0.62]) { box(m, x - 0.07, x + 0.07, 0, 2.2, -0.07, 0.07, WOOD_D, 'bark'); box(m, x - 0.16, x + 0.16, 0, 0.1, -0.2, 0.2, WOOD_D, 'bark'); }
      box(m, -0.74, 0.74, 2.1, 2.26, -0.09, 0.09, WOOD, 'planks');
      box(m, -0.03, 0.03, 1.86, 2.1, -0.03, 0.03, IRON_D, 'flat');
      prism(m, 0, 0, 0.36, 0.2, 1.12, 1.64, 12, COPPER, 'flat');
      prism(m, 0, 0, 0.2, 0.07, 1.64, 1.86, 12, COPPER, 'flat');
      prism(m, 0, 0, 0.385, 0.385, 1.08, 1.15, 12, COPPER_L, 'flat');
      prism(m, 0, 0, 0.012, 0.012, 0.98, 1.14, 4, IRON_D, 'flat');
      blob(m, 0, 0.96, 0, 0.06, 0.06, 0.06, IRON_D, 'flat', 6, 0.05);
      return m;
    }
    if (type === 'copper_bath') {                       // an oval copper tub on four feet, full of water
      const from = m.p.length;
      prism(m, 0, 0, 0.44, 0.48, 0.12, 0.56, 14, COPPER, 'flat', 0, WATER);
      prism(m, 0, 0, 0.5, 0.5, 0.56, 0.63, 14, COPPER_L, 'flat', 0, WATER);
      stretchX(m, 1.72, from);
      for (const [x, z] of [[-0.62, -0.3], [0.62, -0.3], [-0.62, 0.3], [0.62, 0.3]]) blob(m, x, 0.07, z, 0.07, 0.08, 0.07, COPPER_L, 'flat', 7, 0.05, true);
      return m;
    }
    if (type === 'stone_pillar') {                      // a base, an eight-sided shaft, a square capital
      box(m, -0.35, 0.35, 0, 0.2, -0.35, 0.35, STONE_D, 'masonry', STONE_L);
      prism(m, 0, 0, 0.26, 0.24, 0.2, 0.3, 8, STONE_L, 'masonry');
      prism(m, 0, 0, 0.23, 0.21, 0.3, 2.3, 8, STONE, 'masonry', Math.PI / 8);
      prism(m, 0, 0, 0.24, 0.28, 2.3, 2.4, 8, STONE_L, 'masonry');
      box(m, -0.34, 0.34, 2.4, 2.6, -0.34, 0.34, STONE, 'masonry', STONE_L);
      return m;
    }
    return null;
  }
  const k2 = (y) => y > 0.5;

  // Round 31: the new pieces' looks, in their own frames (as pieceShape). null for the others.
  const CLOTH = [222, 210, 182], RED = [150, 46, 40], GOLD = [214, 170, 80], IRON = [62, 60, 58], ASH = [44, 40, 36];
  // a beam between two points' ends: a box of `w` x `t` along z from z0 (height y0) to z1 (height y1), at x
  function slopeBeam(m, x, w, z0, y0, z1, y1, t, col, layer) {
    hexa(m, [[x - w, y1, z1], [x + w, y1, z1], [x + w, y0, z0], [x - w, y0, z0], [x - w, y1 + t, z1], [x + w, y1 + t, z1], [x + w, y0 + t, z0], [x - w, y0 + t, z0]], col, layer);
  }
  function pieceShape31(type, part, corners) {
    const P = PIECES[type], m = Mesh(), h = G / 2;
    const stone = P.look === 'stone';
    if (P.palisade) {                                     // sharpened logs, two rails behind
      for (let k = 0; k < 7; k++) {
        const x = -h + 0.14 + k * (G - 0.28) / 6, top = H + (k % 2 ? 0.05 : 0.2);
        prism(m, x, 0, 0.15, 0.14, -0.3, top, 6, k % 2 ? WOOD : [138, 96, 58], 'bark', k * 0.4);
        prism(m, x, 0, 0.14, 0, top, top + 0.42, 6, WOOD_L, 'planks', k * 0.4);
      }
      for (const y of [0.75, 1.95]) box(m, -h, h, y, y + 0.16, -0.26, -0.14, WOOD_D, 'bark');
      return m;
    }
    if (P.battlement) {                                   // a course of stone, two merlons, gaps between
      const t = 0.18, hh = P.h;
      box(m, -h, h, -0.06, 0.36, -t, t, STONE, 'masonry');
      box(m, -h - 0.02, h + 0.02, 0.3, 0.38, -t - 0.03, t + 0.03, STONE_L, 'masonry');
      for (const [a, b] of [[-0.88, -0.26], [0.26, 0.88]]) {
        box(m, a, b, 0.38, hh - 0.07, -t + 0.01, t - 0.01, STONE, 'masonry');
        box(m, a - 0.03, b + 0.03, hh - 0.07, hh, -t - 0.02, t + 0.02, STONE_L, 'masonry');
      }
      return m;
    }
    if (P.slit) {                                         // a stone wall with a tall narrow slit, splayed on the inside
      const t = 0.15, x0 = -0.07, x1 = 0.07, y0 = 0.9, y1 = 1.95;
      box(m, -h + 0.12, x0, -0.3, H - 0.12, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, x1, h - 0.12, -0.3, H - 0.12, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, x0, x1, -0.3, y0, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, x0, x1, y1, H - 0.12, -t + 0.03, t - 0.03, STONE, 'masonry');
      box(m, x0 - 0.12, x0, y0 - 0.06, y1 + 0.06, -t - 0.04, t + 0.04, STONE_D, 'masonry');
      box(m, x1, x1 + 0.12, y0 - 0.06, y1 + 0.06, -t - 0.04, t + 0.04, STONE_D, 'masonry');
      box(m, x0 - 0.12, x1 + 0.12, y0 - 0.1, y0, -t - 0.05, t + 0.05, STONE_L, 'masonry');
      box(m, x0 - 0.12, x1 + 0.12, y1, y1 + 0.1, -t - 0.05, t + 0.05, STONE_L, 'masonry');
      box(m, -h, -h + 0.14, -0.3, H, -t, t, STONE_D, 'masonry');
      box(m, h - 0.14, h, -0.3, H, -t, t, STONE_D, 'masonry');
      box(m, -h, h, H - 0.14, H, -t - 0.01, t + 0.01, STONE_L, 'masonry');
      box(m, -h - 0.02, h + 0.02, -0.3, 0.32, -t - 0.03, t + 0.03, STONE_D, 'masonry');
      return m;
    }
    if (P.floor) {                                        // a slab (its top at y = 0), planks or flags on top, beams under
      if (stone) {
        box(m, -h, h, -FLOOR_T, 0, -h, h, STONE, 'masonry', STONE_L);
        for (const k of [-0.5, 0, 0.5]) { box(m, -h, h, 0, 0.012, k - 0.02, k + 0.02, STONE_D, 'masonry'); box(m, (k + 0.25) - 0.02, (k + 0.25) + 0.02, 0, 0.012, -h, h, STONE_D, 'masonry'); }
      } else {
        box(m, -h, h, -FLOOR_T, 0, -h, h, WOOD_L, 'planks');
        for (let k = 1; k < 8; k++) box(m, -h, h, 0, 0.01, -h + k * G / 8 - 0.012, -h + k * G / 8 + 0.012, WOOD_D, 'bark');
        for (const x of [-h + 0.3, h - 0.3]) box(m, x - 0.08, x + 0.08, -FLOOR_T - 0.16, -FLOOR_T, -h, h, WOOD_D, 'bark');
      }
      return m;
    }
    if (P.tile) {                                         // lies on the ground: its corners at the ground's heights
      const c = corners || [0, 0, 0, 0], lift = 0.05;
      const at = (lx, lz) => { const u = (lx + h) / G, v = (lz + h) / G; return (c[0] * (1 - u) + c[1] * u) * (1 - v) + (c[3] * (1 - u) + c[2] * u) * v + lift; };
      const col = stone ? STONE : WOOD_L, seam = stone ? STONE_D : WOOD_D, layer = stone ? 'masonry' : 'planks';
      const pt = (lx, lz, dy = 0) => [lx, at(lx, lz) + dy, lz];
      const n = 4;                                        // a 4 x 4 grid of small quads, so the surface follows the ground
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const a = -h + i * G / n, b = a + G / n, d = -h + j * G / n, e = d + G / n;
        quad(m, pt(a, e), pt(b, e), pt(b, d), pt(a, d), col, layer);
      }
      // a skirt round the edge, down into the ground (no gap on a slope)
      for (const [[x0, z0], [x1, z1]] of [[[-h, h], [h, h]], [[h, h], [h, -h]], [[h, -h], [-h, -h]], [[-h, -h], [-h, h]]]) quad(m, pt(x0, z0, -0.35), pt(x1, z1, -0.35), pt(x1, z1), pt(x0, z0), seam, layer);
      // seams: planks across, or four flags
      const seams = stone ? [[-h, 0, h, 0], [0, -h, 0, h]] : [1, 2, 3, 4, 5, 6, 7].map((k) => [-h, -h + k * G / 8, h, -h + k * G / 8]);
      for (const [x0, z0, x1, z1] of seams) {
        const w = 0.02, ax = z0 === z1;
        for (let t = 0; t < 4; t++) {
          const p0 = ax ? [x0 + (x1 - x0) * t / 4, z0] : [x0, z0 + (z1 - z0) * t / 4], p1 = ax ? [x0 + (x1 - x0) * (t + 1) / 4, z0] : [x0, z0 + (z1 - z0) * (t + 1) / 4];
          const ox = ax ? 0 : w, oz = ax ? w : 0;
          quad(m, pt(p0[0] - ox, p0[1] + oz, 0.006), pt(p1[0] - ox, p1[1] + oz, 0.006), pt(p1[0] + ox, p1[1] - oz, 0.006), pt(p0[0] + ox, p0[1] - oz, 0.006), seam, layer);
        }
      }
      return m;
    }
    if (P.stairs) {                                       // from y = 0 at z = -h up to H at z = 3h (two squares)
      const n = 8, run = 2 * G / n, rise = H / n;
      if (stone) {
        for (let k = 0; k < n; k++) box(m, -h + 0.05, h - 0.05, -0.2, (k + 1) * rise, -h + k * run, -h + (k + 1) * run, STONE, 'masonry', STONE_L);
      } else {
        for (let k = 0; k < n; k++) box(m, -h + 0.14, h - 0.14, (k + 1) * rise - 0.08, (k + 1) * rise, -h + k * run - 0.02, -h + (k + 1) * run + 0.04, WOOD_L, 'planks');
        for (const x of [-h + 0.08, h - 0.08]) slopeBeam(m, x, 0.07, -h, -0.35, 3 * h, H - 0.35, 0.4, WOOD_D, 'bark');
      }
      return m;
    }
    if (P.fire) {                                         // a ring of stones, crossed logs, ash
      prism(m, 0, 0, 0.42, 0.42, 0, 0.03, 10, ASH, 'flat');
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; blob(m, Math.sin(a) * 0.52, 0.08, Math.cos(a) * 0.52, 0.14, 0.11, 0.13, k % 2 ? STONE : STONE_D, 'rock', k + 3, 0.2, true); }
      for (let k = 0; k < 4; k++) {
        const from = m.p.length;
        box(m, -0.06, 0.06, 0, 0.12, -0.34, 0.34, k % 2 ? WOOD_D : [70, 46, 28], 'bark');
        rotY(m, k * Math.PI / 4 + 0.3, from);
        shift(m, 0, 0.05 + 0.04 * k, 0, from);
      }
      return m;
    }
    if (P.bed) {                                          // long along z: the head at -z
      box(m, -0.55, 0.55, 0.14, 0.34, -1.05, 1.05, WOOD, 'planks');
      for (const [x, z] of [[-0.5, -1.0], [0.5, -1.0], [-0.5, 1.0], [0.5, 1.0]]) box(m, x - 0.05, x + 0.05, 0, 0.16, z - 0.05, z + 0.05, WOOD_D, 'bark');
      box(m, -0.5, 0.5, 0.34, 0.48, -0.98, 0.98, CLOTH, 'flat');
      box(m, -0.53, 0.53, 0.42, 0.53, -0.25, 0.99, RED, 'flat');
      box(m, -0.53, 0.53, 0.5, 0.535, -0.27, -0.2, [196, 150, 70], 'flat');
      box(m, -0.36, 0.36, 0.48, 0.6, -0.95, -0.62, [236, 230, 214], 'flat');
      box(m, -0.56, 0.56, 0, 1.02, -1.1, -1.0, WOOD_D, 'bark');
      box(m, -0.56, 0.56, 0, 0.62, 1.0, 1.08, WOOD_D, 'bark');
      return m;
    }
    if (P.light) {                                        // a post, an iron cup, a torch head (the flame is the page's)
      prism(m, 0, 0, 0.07, 0.055, -0.2, 1.65, 6, WOOD_D, 'bark');
      prism(m, 0, 0, 0.07, 0.12, 1.6, 1.78, 8, IRON, 'flat');
      prism(m, 0, 0, 0.1, 0.09, 1.7, 1.86, 8, [96, 70, 40], 'bark');
      return m;
    }
    if (type === 'banner') {                              // a pole, a crossbar, red cloth with a gold mark
      prism(m, 0, 0, 0.05, 0.045, -0.2, 3.0, 6, WOOD_D, 'bark');
      prism(m, 0, 0, 0.07, 0, 3.0, 3.16, 6, GOLD, 'flat');
      box(m, -0.46, 0.46, 2.72, 2.8, 0.03, 0.09, WOOD_D, 'bark');
      box(m, -0.4, 0.4, 1.25, 2.72, 0.04, 0.07, RED, 'flat');
      box(m, -0.4, 0.4, 1.19, 1.25, 0.035, 0.075, GOLD, 'flat');
      const from = m.p.length;
      box(m, -0.12, 0.12, -0.12, 0.12, 0.07, 0.085, GOLD, 'flat');
      for (let i = from; i < m.p.length; i += 3) { const x = m.p[i], y = m.p[i + 1]; m.p[i] = (x - y) * 0.7071; m.p[i + 1] = (x + y) * 0.7071 + 2.05; }
      return m;
    }
    if (type === 'table') {
      box(m, -0.8, 0.8, 0.75, 0.85, -0.45, 0.45, WOOD_L, 'planks');
      for (const [x, z] of [[-0.7, -0.36], [0.7, -0.36], [-0.7, 0.36], [0.7, 0.36]]) box(m, x - 0.05, x + 0.05, 0, 0.75, z - 0.05, z + 0.05, WOOD_D, 'bark');
      box(m, -0.7, 0.7, 0.2, 0.27, -0.03, 0.03, WOOD_D, 'bark');
      return m;
    }
    if (type === 'bench') {
      box(m, -0.75, 0.75, 0.4, 0.48, -0.22, 0.22, WOOD_L, 'planks');
      for (const x of [-0.6, 0.6]) box(m, x - 0.05, x + 0.05, 0, 0.4, -0.2, 0.2, WOOD_D, 'bark');
      return m;
    }
    if (type === 'barrel') {
      const wood = [150, 108, 64], band = [70, 66, 62];
      prism(m, 0, 0, 0.3, 0.35, 0, 0.47, 10, wood, 'planks');
      prism(m, 0, 0, 0.35, 0.3, 0.47, 0.95, 10, wood, 'planks');
      for (const y of [0.16, 0.78]) prism(m, 0, 0, 0.335, 0.335, y, y + 0.05, 10, band, 'flat');
      return m;
    }
    return null;
  }

  // A gathering node's look (in its own frame, standing at y = 0), or its stump / rubble once taken.
  function nodeShape(n, taken = false) {
    const m = Mesh(), seed = Math.abs(Math.round(n.pos[0] * 7 + n.pos[1] * 13)) + 1, s = n.scale || 1;
    const kind = NODES[n.type].kind;
    if (kind === 'crop') return cropShape(n, taken, seed, s);
    if (kind === 'breakable') {                       // a barrel or a crate (the page draws the land's own), or its boards
      const wood = [150, 108, 64], dark = [104, 72, 44], band = [70, 66, 62];
      if (taken) {
        for (let k = 0; k < 6; k++) {
          const a = k * 1.27 + (seed % 5), r = (0.18 + (k % 3) * 0.17) * s, from = m.p.length;
          box(m, -0.05 * s, 0.05 * s, 0, 0.035 * s, -0.28 * s, 0.28 * s, k % 2 ? wood : dark, 'planks');
          rotY(m, a * 1.9, from);
          shift(m, Math.sin(a) * r, 0.005 * k, Math.cos(a) * r, from);
        }
        if (n.type === 'barrel') prism(m, 0.15 * s, -0.1 * s, 0.3 * s, 0.3 * s, 0, 0.05 * s, 10, band, 'flat');
        return m;
      }
      if (n.type === 'barrel') {
        prism(m, 0, 0, 0.3 * s, 0.34 * s, 0, 0.45 * s, 10, wood, 'planks');
        prism(m, 0, 0, 0.34 * s, 0.3 * s, 0.45 * s, 0.9 * s, 10, wood, 'planks');
        for (const y of [0.16, 0.74]) prism(m, 0, 0, 0.325 * s, 0.325 * s, y * s, (y + 0.05) * s, 10, band, 'flat');
      } else box(m, -0.5 * s, 0.5 * s, 0, s, -0.5 * s, 0.5 * s, wood, 'planks');
      rotY(m, n.yaw || 0);
      return m;
    }
    if (kind === 'tree') {
      const bark = n.type === 'birch' ? [222, 218, 206] : n.type === 'scrub' ? [104, 84, 60] : [96, 70, 46];
      if (taken) {
        prism(m, 0, 0, 0.32 * s, 0.28 * s, -0.2, 0.45, 7, bark, 'bark', 0.3, [204, 168, 116]);
        return m;
      }
      if (n.type === 'pine') {
        prism(m, 0, 0, 0.26 * s, 0.16 * s, -0.2, 1.8 * s, 7, bark, 'bark');
        prism(m, 0, 0, 1.7 * s, 0, 1.2 * s, 3.4 * s, 8, [46, 86, 58], 'leaves', 0.2);
        prism(m, 0, 0, 1.35 * s, 0, 2.4 * s, 4.5 * s, 8, [52, 96, 62], 'leaves', 0.6);
        prism(m, 0, 0, 0.9 * s, 0, 3.6 * s, 5.5 * s, 8, [60, 106, 66], 'leaves', 0.1);
      } else if (n.type === 'birch') {
        prism(m, 0, 0, 0.18 * s, 0.12 * s, -0.2, 3.8 * s, 6, bark, 'bark');
        for (const [y, w] of [[1.2, 0.08], [2.1, 0.06], [2.9, 0.07]]) prism(m, 0, 0, 0.19 * s, 0.17 * s, y * s, (y + w) * s, 6, [50, 48, 44], 'bark');
        blob(m, 0, 3.9 * s, 0, 1.2 * s, 1.4 * s, 1.2 * s, [146, 170, 70], 'leaves', seed);
        blob(m, 0.5 * s, 3.2 * s, 0.3 * s, 0.8 * s, 0.9 * s, 0.8 * s, [128, 158, 62], 'leaves', seed + 1);
      } else if (n.type === 'scrub') {
        prism(m, 0, 0, 0.2 * s, 0.13 * s, -0.2, 1.1 * s, 6, bark, 'bark');
        blob(m, 0, 1.5 * s, 0, 1.5 * s, 0.7 * s, 1.3 * s, [126, 118, 64], 'leaves', seed, 0.2);
        blob(m, 0.7 * s, 1.2 * s, -0.4 * s, 0.7 * s, 0.45 * s, 0.6 * s, [112, 106, 58], 'leaves', seed + 2, 0.2);
      } else {
        prism(m, 0, 0, 0.32 * s, 0.22 * s, -0.2, 2.6 * s, 7, bark, 'bark');
        blob(m, 0, 3.5 * s, 0, 1.8 * s, 1.35 * s, 1.8 * s, [84, 126, 56], 'leaves', seed);
        blob(m, 0.7 * s, 4.3 * s, 0.3 * s, 1.15 * s, 0.95 * s, 1.15 * s, [96, 138, 62], 'leaves', seed + 1);
        blob(m, -0.8 * s, 4.0 * s, -0.4 * s, 1.05 * s, 0.85 * s, 1.05 * s, [72, 112, 50], 'leaves', seed + 2);
      }
      rotY(m, n.yaw || 0);
      return m;
    }
    const rock = n.type === 'iron' ? [92, 86, 82] : n.type === 'copper' ? [116, 110, 102] : [132, 128, 120];
    if (taken) {
      for (let k = 0; k < 3; k++) blob(m, Math.sin(k * 2.1) * 0.6 * s, 0.1, Math.cos(k * 2.1) * 0.5 * s, 0.32 * s, 0.22 * s, 0.3 * s, rock, 'rock', seed + k, 0.25);
      return m;
    }
    blob(m, 0, 0.35 * s, 0, 1.15 * s, 0.85 * s, 1.0 * s, rock, 'rock', seed, 0.2, true);
    blob(m, 0.55 * s, 0.25 * s, 0.5 * s, 0.6 * s, 0.5 * s, 0.55 * s, rock.map((c) => c - 10), 'rock', seed + 3, 0.2, true);
    if (NODES[n.type].kind === 'ore') {
      const fleck = n.type === 'copper' ? [[64, 170, 136], [226, 142, 70]] : [[160, 76, 44], [184, 96, 56]];
      for (let k = 0; k < 6; k++) {
        const a = k * 1.05 + seed % 7, y = 0.45 + (k % 3) * 0.28;
        const r = Math.sqrt(Math.max(0.05, 1 - Math.pow((y - 0.35) / 0.85, 2))) * 1.05 * s;
        blob(m, Math.sin(a) * r, y * s, Math.cos(a) * r * 0.9, 0.2 * s, 0.14 * s, 0.2 * s, fleck[k % 2], 'flat', seed + 10 + k, 0.3);
      }
    }
    rotY(m, n.yaw || 0);
    return m;
  }
  // Round 32 (owner: "put some fields of food stuff aroumd cities and towns"): a square of a field: a bed of dark earth
  // with wheat, cabbages or a berry bush on it; taken, the stubble, the leaves left, the bush without its berries.
  function cropShape(n, taken, seed, s) {
    const m = Mesh();
    let r = seed;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const soil = [96, 68, 44], furrow = [78, 54, 36];
    if (n.type !== 'berry') {
      box(m, -1.05 * s, 1.05 * s, -0.05, 0.07, -1.05 * s, 1.05 * s, soil, 'flat');
      for (const z of [-0.55, 0, 0.55]) box(m, -1.0 * s, 1.0 * s, 0.07, 0.1, (z - 0.06) * s, (z + 0.06) * s, furrow, 'flat');
    }
    if (n.type === 'wheat') {
      for (let k = 0; k < 10; k++) {
        const x = (rnd() * 1.8 - 0.9) * s, z = (rnd() * 1.8 - 0.9) * s;
        if (taken) { if (k < 5) prism(m, x, z, 0.04 * s, 0.03 * s, 0.07, 0.22, 4, [176, 148, 82], 'flat'); continue; }
        const h = (0.85 + rnd() * 0.3) * s, lean = (rnd() - 0.5) * 0.12;
        prism(m, x, z, 0.035 * s, 0.02 * s, 0.07, h, 4, [198, 170, 92], 'flat');
        prism(m, x + lean, z, 0.07 * s, 0.0, h - 0.05, h + 0.24 * s, 5, [232, 200, 112], 'flat');
      }
    } else if (n.type === 'cabbage') {
      for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        const jx = x * s + (rnd() - 0.5) * 0.12, jz = z * s + (rnd() - 0.5) * 0.12;
        if (taken) { blob(m, jx, 0.1, jz, 0.12 * s, 0.05 * s, 0.12 * s, [96, 132, 64], 'flat', r % 97 + 1, 0.3); continue; }
        blob(m, jx, 0.28 * s, jz, 0.3 * s, 0.24 * s, 0.3 * s, [96, 150, 70], 'flat', r % 97 + 1, 0.18, true);
        blob(m, jx, 0.4 * s, jz, 0.2 * s, 0.14 * s, 0.2 * s, [150, 196, 112], 'flat', r % 89 + 2, 0.2);
      }
    } else {                                                  // a berry bush
      blob(m, 0, 0.55 * s, 0, 0.75 * s, 0.6 * s, 0.7 * s, taken ? [62, 92, 52] : [52, 98, 54], 'leaves', seed, 0.22, true);
      blob(m, 0.45 * s, 0.45 * s, 0.25 * s, 0.45 * s, 0.4 * s, 0.4 * s, [60, 108, 58], 'leaves', seed + 3, 0.22, true);
      if (!taken) {
        for (let k = 0; k < 16; k++) {
          const a = rnd() * Math.PI * 2, y = 0.3 + rnd() * 0.65, rr = Math.sqrt(Math.max(0.05, 1 - Math.pow((y - 0.55) / 0.62, 2))) * 0.74;
          blob(m, Math.sin(a) * rr * s, y * s, Math.cos(a) * rr * s, 0.07 * s, 0.07 * s, 0.07 * s, k % 3 ? [182, 32, 64] : [120, 40, 120], 'flat', seed + 20 + k, 0.1);
        }
      }
    }
    rotY(m, n.yaw || 0);
    return m;
  }

  // Round 33: a town's notice board (two posts, a board with a frame and a little roof, notes pinned to it), facing +z;
  // a merchant's wagon (a bed on four wheels, a hooped cover, crates); both on the ground at 0.
  function boardShape(seed = 1) {
    const m = Mesh();
    let r = seed;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    for (const x of [-0.98, 0.98]) box(m, x - 0.08, x + 0.08, 0, 2.45, -0.08, 0.08, WOOD_D, 'planks');
    box(m, -1.05, 1.05, 0.9, 2.15, -0.05, 0.03, WOOD, 'planks');                                    // the board
    box(m, -1.1, 1.1, 2.1, 2.2, -0.08, 0.08, WOOD_D, 'planks');                                     // its frame
    box(m, -1.1, 1.1, 0.84, 0.92, -0.08, 0.08, WOOD_D, 'planks');
    // a little roof: two slanted boards
    const roof = (z0, z1, y0, y1) => quad(m, [-1.25, y0, z0], [1.25, y0, z0], [1.25, y1, z1], [-1.25, y1, z1], [120, 70, 44], 'planks');
    roof(0.45, 0, 2.25, 2.62); roof(0, -0.45, 2.62, 2.25); roof(-0.45, 0, 2.25, 2.62); roof(0, 0.45, 2.62, 2.25);
    // notes
    const papers = [[236, 226, 198], [226, 214, 180], [242, 236, 216]];
    for (let k = 0; k < 7; k++) {
      const w = 0.26 + rnd() * 0.14, h = 0.3 + rnd() * 0.16, x = -0.82 + (k % 4) * 0.5 + rnd() * 0.1, y = 1.08 + Math.floor(k / 4) * 0.5 + rnd() * 0.06;
      box(m, x - w / 2, x + w / 2, y, y + h, 0.03, 0.045, papers[k % 3], 'flat');
      box(m, x - 0.025, x + 0.025, y + h - 0.07, y + h - 0.02, 0.045, 0.06, [168, 40, 34], 'flat');            // a red pin
    }
    return m;
  }
  // Round 44: `broken`: a wheel and the shaft gone, the cover torn open (the page leans it on that corner; wagonBits lie round it).
  function wagonShape(broken = false) {
    const m = Mesh();
    box(m, -0.75, 0.75, 0.55, 0.75, -1.4, 1.4, WOOD, 'planks');                                    // the bed
    for (const x of [-0.78, 0.78]) box(m, x - 0.04, x + 0.04, 0.75, 1.1, -1.4, 1.4, WOOD_D, 'planks');
    for (const z of [-1.42, 1.42]) box(m, -0.78, 0.78, 0.75, 1.0, z - 0.04, z + 0.04, WOOD_D, 'planks');
    // wheels: an eight-sided disc each side, front and back
    for (const x of [-0.86, 0.86]) for (const z of [-0.9, 0.9]) {
      if (broken && x < 0 && z < 0) continue;
      const R = 0.52, n = 8, col = [96, 64, 38];
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, y0 = 0.52;
        const p = (a, dx) => [x + dx, y0 + Math.sin(a) * R, z + Math.cos(a) * R];
        tri(m, [x + 0.07, y0, z], p(a0, 0.07), p(a1, 0.07), col, 'planks');
        tri(m, [x - 0.07, y0, z], p(a1, -0.07), p(a0, -0.07), col, 'planks');
        quad(m, p(a0, 0.07), p(a0, -0.07), p(a1, -0.07), p(a1, 0.07), [70, 46, 28], 'planks');
      }
    }
    box(m, -0.06, 0.06, 0.5, 0.62, broken ? -1.75 : -2.3, -1.4, WOOD_D, 'planks');                                  // the shaft
    // the hooped cover
    const cloth = [214, 202, 170];
    if (broken) for (const z of [-1.2, 0, 1.2]) for (let k = 0; k < 6; k++) {              // the bare hoops
      const a = ((k + 0.5) / 6) * Math.PI, x = Math.cos(a) * 0.8, y = 1.0 + Math.sin(a) * 0.72;
      box(m, x - 0.05, x + 0.05, y - 0.2, y + 0.2, z - 0.03, z + 0.03, WOOD_D, 'planks');
    }
    for (let k = 0; k < 6; k++) {
      if (broken && (k < 2 || k === 3)) continue;
      const a0 = (k / 6) * Math.PI, a1 = ((k + 1) / 6) * Math.PI, R = 0.8, y = 1.0;
      const p = (a, z) => [Math.cos(a) * R, y + Math.sin(a) * R * 0.9, z];
      quad(m, p(a0, -1.2), p(a1, -1.2), p(a1, 1.2), p(a0, 1.2), k % 2 ? cloth : [204, 190, 156], 'flat');
      quad(m, p(a0, 1.2), p(a1, 1.2), p(a1, -1.2), p(a0, -1.2), [150, 136, 106], 'flat');
    }
    if (broken) return m;
    box(m, -0.5, 0.1, 0.75, 1.25, 1.45, 2.0, [140, 100, 60], 'planks');                            // crates spilled behind
    box(m, 0.2, 0.7, 0, 0.45, 1.9, 2.4, [126, 90, 54], 'planks');
    return m;
  }

  // what lies round it: the wheel, the snapped shaft, boards, crates, a sack, the boulder that did it
  function wagonBits() {
    const m = Mesh();
    const R = 0.52, n = 8, cx = -1.9, cz = -0.6, y = 0.14, col = [96, 64, 38];
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, p = (a, dy) => [cx + Math.cos(a) * R, y + dy + Math.cos(a) * 0.07, cz + Math.sin(a) * R];
      tri(m, [cx, y + 0.07, cz], p(a1, 0.07), p(a0, 0.07), col, 'planks');
      quad(m, p(a0, -0.07), p(a0, 0.07), p(a1, 0.07), p(a1, -0.07), [70, 46, 28], 'planks');
    }
    box(m, -0.75, -0.63, 0.02, 0.14, -3.1, -1.9, WOOD_D, 'planks');
    for (const [x, z, w, d] of [[-1.5, 0.7, 0.22, 1.1], [1.2, 2.3, 0.9, 0.2], [1.5, -1.2, 0.2, 0.9]]) box(m, x - w / 2, x + w / 2, 0.02, 0.09, z - d / 2, z + d / 2, WOOD, 'planks');
    box(m, -0.9, -0.3, 0, 0.6, 2.0, 2.6, [140, 100, 60], 'planks');
    box(m, -1.8, -1.35, 0, 0.45, 1.3, 1.75, [126, 90, 54], 'planks');
    // the boulder, by the corner it broke: a squat six-sided stone
    const bx = -1.35, bz = -1.95, rock = [118, 112, 106], H = 6;
    for (let k = 0; k < H; k++) {
      const a0 = (k / H) * Math.PI * 2, a1 = ((k + 1) / H) * Math.PI * 2, r = (q) => 0.42 + 0.1 * Math.sin(q * 2.3 + 1);
      const p = (a, s, yy) => [bx + Math.cos(a) * r(a) * s, yy, bz + Math.sin(a) * r(a) * s];
      if (k === H - 1) { const q0 = p(a0, 1, 0), q1 = p(0, 1, 0), u0 = p(a0, 0.75, 0.5), u1 = p(0, 0.75, 0.5); quad(m, q0, u0, u1, q1, rock, 'flat'); tri(m, [bx, 0.72, bz], u1, u0, [134, 128, 121], 'flat'); continue; }
      quad(m, p(a0, 1, 0), p(a0, 0.75, 0.5), p(a1, 0.75, 0.5), p(a1, 1, 0), rock, 'flat');
      tri(m, [bx, 0.72, bz], p(a1, 0.75, 0.5), p(a0, 0.75, 0.5), [134, 128, 121], 'flat');
    }
    return m;
  }

  // The solid box of a standing node (a tree's trunk, a rock), sim.js Block spec. (Round 32: none for a crop: you walk
  // through a field.)
  function nodeBlock(n, groundY) {
    const s = n.scale || 1;
    if (NODES[n.type].kind === 'crop') return null;
    if (NODES[n.type].kind === 'tree') return { pos: [n.pos[0], groundY + 1.5, n.pos[1]], size: [0.5 * s, 3, 0.5 * s], cam: false };
    if (n.type === 'crate') return { pos: [n.pos[0], groundY + 0.5 * s, n.pos[1]], size: [s, s, s], rot: [0, (n.yaw || 0) * DEG, 0], cam: false };
    if (n.type === 'barrel') return { pos: [n.pos[0], groundY + 0.45 * s, n.pos[1]], size: [0.66 * s, 0.9 * s, 0.66 * s], cam: false };
    return { pos: [n.pos[0], groundY + 0.5 * s, n.pos[1]], size: [1.7 * s, 1.0 * s, 1.5 * s], rot: [0, (n.yaw || 0) * DEG, 0] };
  }

  const api = { boardShape, wagonShape, wagonBits, Nodes, Builds, SPOTS, spot: (id) => SPOT_BY_ID.get(id) || null, NODES, PIECES, ORDER: BD.order, TABS: BD.tabs || [{ id: 'all', name: 'All', pieces: BD.order }], GRID: G, WALL_H: H, ROOF_RISE: RISE, DOOR_H,
    hOf, isFloor, isTile, isStairs, isRoof, cellsOf, sizeOf, RISE_DIR,
    toolOf, radiusOf, smashLoot, blocksOf, probesOf, overlapsPlayer, roomFor, costText, shortOf, pieceShape, nodeShape, nodeBlock, roadDist, BD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxBuild = api;
})(typeof window !== 'undefined' ? window : globalThis);
