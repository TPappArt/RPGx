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
  const radiusOf = (n) => ({ tree: 0.35, breakable: 0.42 }[NODES[n.type].kind] || 0.85) * (n.scale || 1);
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
      if (slot === 'edge') {
        // a wall faces you; Turn swaps it round (and a door's hinge side every second press)
        const axis = ((Math.abs(dz) >= Math.abs(dx) ? 0 : 1) + turn) % 2;
        s.rot = axis + (PIECES[type].door ? 2 * (Math.floor(turn / 2) % 2) : 0);
        if (axis === 0) { s.z = Math.round(pz / G) * G; s.x = (Math.floor(px / G) + 0.5) * G; } else { s.x = Math.round(px / G) * G; s.z = (Math.floor(pz / G) + 0.5) * G; }
        const below = this.pieces.filter((p) => slotOf(p.type) === 'edge' && axisOf(p) === axis && same(p.x, s.x) && same(p.z, s.z));
        if (below.length) {
          s.y = Math.max(...below.map((p) => p.y)) + H;           // on top of what stands there
          s.full = below.length >= BD.stack;
        } else this._onGround(s, endsOf(s).concat([[s.x, s.z]]), groundAt);
      } else if (slot === 'cell') {
        s.x = (Math.floor(px / G) + 0.5) * G; s.z = (Math.floor(pz / G) + 0.5) * G;
        const base = Math.abs(dz) >= Math.abs(dx) ? (dz >= 0 ? 0 : 2) : (dx >= 0 ? 1 : 3);   // rises away from you
        s.rot = (base + turn) % 4;
        const y = this._roofBase(s.x, s.z);
        if (y === null) { s.unsupported = true; this._onGround(s, [[s.x, s.z]], groundAt); s.y += H; } else s.y = y;
      } else {
        s.x = Math.round(px * 2) / 2; s.z = Math.round(pz * 2) / 2; s.rot = turn % 4;
        const c = DATA.building.crate.size, hx = c[0] / 2, hz = c[2] / 2;
        this._onGround(s, [[s.x - hx, s.z - hz], [s.x + hx, s.z - hz], [s.x + hx, s.z + hz], [s.x - hx, s.z + hz], [s.x, s.z]], groundAt);
        s.y += 0.1;                                               // (a crate sits on the ground, not in it)
      }
      return s;
    }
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
        if (slotOf(p.type) === 'edge') {
          const onEdge = (axisOf(p) === 0 && same(p.x, x) && (same(p.z, z - h) || same(p.z, z + h)))
            || (axisOf(p) === 1 && same(p.z, z) && (same(p.x, x - h) || same(p.x, x + h)));
          if (onEdge) best = Math.max(best === null ? -Infinity : best, p.y + H);
        } else if (slotOf(p.type) === 'cell') {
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
        if (slot === 'edge') return slotOf(p.type) === 'edge' && axisOf(p) === axisOf(s) && same(p.x, s.x) && same(p.z, s.z) && Math.abs(p.y - s.y) < H * 0.5;
        if (slot === 'cell') return slotOf(p.type) === 'cell' && same(p.x, s.x) && same(p.z, s.z) && Math.abs(p.y - s.y) < 0.6;
        if (slotOf(p.type) === 'free') return flatLen(p.x - s.x, p.z - s.z) < 0.95;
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
      if (s.unsupported) return 'A roof needs a wall under it, or a roof beside it.';
      if (!s.ground) return 'You can\'t build here.';
      if (s.steep > R.steep) return 'Too steep here: find flatter ground.';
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
        const d = slotOf(p.type) === 'edge' ? segDist(px, pz, ...endsOf(p)[0], ...endsOf(p)[1]) : flatLen(px - p.x, pz - p.z) - (slotOf(p.type) === 'cell' ? 0.6 : 0);
        if (d < bestD - 0.05 || (best && Math.abs(d - bestD) < 0.05 && p.y > best.y)) { best = p; bestD = Math.min(d, bestD); }
      }
      return best;
    }
    // What a piece holds up: walls on top of it, roofs that rest on it alone.
    _restingOn(p) {
      if (slotOf(p.type) === 'edge') {
        const above = this.pieces.find((q) => q !== p && slotOf(q.type) === 'edge' && axisOf(q) === axisOf(p) && same(q.x, p.x) && same(q.z, p.z) && same(q.y, p.y + H));
        if (above) return above;
      }
      for (const q of this.pieces) {
        if (q === p || slotOf(q.type) !== 'cell') continue;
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
        if (!PIECES[p.type].door && !PIECES[p.type].store) continue;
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
        if (PIECES[type].store) p.items = (Array.isArray(row[k]) ? row[k] : []).filter((e) => e && DATA.items[e.id] && e.n > 0).map(copyEntry);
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
    if (slot === 'cell') return false;
    if (p.y + 1.8 < s.y || p.y > s.y + (slot === 'edge' ? H : 0.8)) return false;
    if (slot === 'edge') { const [[ax, az], [bx, bz]] = endsOf(s); return segDist(p.x, p.z, ax, az, bx, bz) < 0.55; }
    return flatLen(p.x - s.x, p.z - s.z) < 0.95;
  }
  // Points round a piece to test for anything solid in the way: [{x, y, z, r}].
  function probesOf(s) {
    const slot = slotOf(s.type);
    if (slot === 'edge') {
      const out = [], ax = axisOf(s);
      for (const k of [-0.6, 0, 0.6]) for (const h of [0.7, 1.7]) out.push({ x: s.x + (ax === 0 ? k : 0), y: s.y + h, z: s.z + (ax === 1 ? k : 0), r: 0.28 });
      return out;
    }
    if (slot === 'cell') return [{ x: s.x, y: s.y + RISE / 2, z: s.z, r: 0.3 }];
    return [{ x: s.x, y: s.y + 0.4, z: s.z, r: 0.38 }];
  }

  // The solid boxes of a piece (sim.js Block specs: pos, size, rot in degrees). A door's leaf only
  // while it is shut.
  function blocksOf(p) {
    const slot = slotOf(p.type), yaw = (axisOf(p) === 0 ? 0 : 90);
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
    const c = DATA.building.crate.size;
    return [{ pos: [p.x, p.y + c[1] / 2, p.z], size: c, rot: [0, p.rot * 90, 0] }];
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
  function pieceShape(type, part = 'all') {
    const P = PIECES[type], m = Mesh(), h = G / 2;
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
        box(m, -h, -h + 0.24, -0.3, H, -0.15, 0.15, WOOD_D, 'bark');
        box(m, h - 0.24, h, -0.3, H, -0.15, 0.15, WOOD_D, 'bark');
        box(m, -h, h, DOOR_H, H, -0.15, 0.15, WOOD_D, 'bark');
        box(m, -h + 0.24, h - 0.24, -0.3, 0.02, -0.12, 0.12, WOOD_D, 'bark');          // the step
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

  // A gathering node's look (in its own frame, standing at y = 0), or its stump / rubble once taken.
  function nodeShape(n, taken = false) {
    const m = Mesh(), seed = Math.abs(Math.round(n.pos[0] * 7 + n.pos[1] * 13)) + 1, s = n.scale || 1;
    const kind = NODES[n.type].kind;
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
  // The solid box of a standing node (a tree's trunk, a rock), sim.js Block spec.
  function nodeBlock(n, groundY) {
    const s = n.scale || 1;
    if (NODES[n.type].kind === 'tree') return { pos: [n.pos[0], groundY + 1.5, n.pos[1]], size: [0.5 * s, 3, 0.5 * s], cam: false };
    if (n.type === 'crate') return { pos: [n.pos[0], groundY + 0.5 * s, n.pos[1]], size: [s, s, s], rot: [0, (n.yaw || 0) * DEG, 0], cam: false };
    if (n.type === 'barrel') return { pos: [n.pos[0], groundY + 0.45 * s, n.pos[1]], size: [0.66 * s, 0.9 * s, 0.66 * s], cam: false };
    return { pos: [n.pos[0], groundY + 0.5 * s, n.pos[1]], size: [1.7 * s, 1.0 * s, 1.5 * s], rot: [0, (n.yaw || 0) * DEG, 0] };
  }

  const api = { Nodes, Builds, SPOTS, spot: (id) => SPOT_BY_ID.get(id) || null, NODES, PIECES, ORDER: BD.order, GRID: G, WALL_H: H, ROOF_RISE: RISE, DOOR_H,
    toolOf, radiusOf, smashLoot, blocksOf, probesOf, overlapsPlayer, roomFor, costText, shortOf, pieceShape, nodeShape, nodeBlock, roadDist, BD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxBuild = api;
})(typeof window !== 'undefined' ? window : globalThis);
