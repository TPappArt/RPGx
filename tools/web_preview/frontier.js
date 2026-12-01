// RPGx Lab: the Frontier, the continent plan as land you can walk (round 17, Lab only so far).
//
// Owner, 2026-11-01: "can we add the new map we developed as well. populate with current monsters for now".
//
// tools/asset_gen/lab_frontier.py (run by make_world.py) puts the plan's ground in WORLD.frontier: a height,
// a kind of land and a few marks (river, road, grove, fields, foul land, salt) every 50 m, and its towns,
// camps, ruins and lairs as ready-built parts. The world index (combat_data.json "world") holds the
// Frontier's places, waystones, folk, camps, packs and bosses like any area's, plus "frontier" (where the
// flat pads under the parts are, the roads and rivers, the twelve regions).
// This file holds the land's rules; app.js draws it near you and walks on it:
//   Land.heightAt(x, z)   the ground: the 50 m heights, small bumps by the kind of land (rough hills,
//                         calm marsh), flat pads under every part, never deeper than WADE under water
//   Land.at(x, z)         {y, n} of the drawn ground (4 m triangles, the same ones app.js draws):
//                         what you walk on (sim.js asks it like its own grids)
//   Land.chunk(i, j)      the triangles, colours and textures of one CHUNK m square of ground
//   Land.water(i, j)      the water squares in it (lakes at their level, the sea at 0)
//   Land.ribbons(i, j)    the roads and rivers through it, as strips laid on the ground
//   Land.props(i, j)      the trees, bushes and rocks on it (always the same ones), and which are solid
//   Land.segmentAt(x, z)  which of the twelve regions a point is in (-1 out at sea)
//   Land.deepSea(x, z)    too far out to wade (you turn back); round 30: any deep water, a lake's or the sea's
//   Land.depthAt(x, z)    round 30: how deep the water is there (0 on dry land): the shore is shallow, further out deep
//   Land.barrierAt(x, z)  round 20: how far into a natural barrier (thicket, hedge, bog, deadfall, ridge) {depth, b}
// Positions are the Lab's: the Frontier's middle is at `offset` (far past the dungeons).
// No rendering here: run `node tools/web_preview/test_frontier.js`.
(function (root) {
  'use strict';
  const STEP = 4;                 // metres between the drawn ground's corners
  const CHUNK = 128;              // metres of ground built (and drawn) as one piece (round 17b: was 64; fewer, bigger pieces: fewer draws)
  const WADE = 1.0;               // water is never deeper than this in the Lab for now: you wade
  const PAD_FADE = 12;            // metres over which a pad blends back into the land
  const DEEP_M = 60;              // sea this far all round is too deep to wade (before round 30's depths)
  // Round 30 (owner, 2026-12-01: "water bodies have a shore deep whater inaccessible"): content/water30.js gives each
  // water corner a depth (terrain.depth, decimetres): a shallow shore ~16 m wide, then a drop to ~3.8 m. You can't go
  // deeper than DEEP_AT; the bottom follows the depth from SHALLOW_TOP down.
  const DEEP_AT = 1.25;
  const SHALLOW_TOP = 1.05;
  const ROCK_SLOPE = 0.78;        // steeper than this (normal's y) shows bare rock
  const LAYER = { grass: 1, dirt: 2, sand: 3, rock: 4 };         // textures.py LAYERS
  const BIOME_LAYER = { desert: 'sand', mountain: 'rock', crags: 'rock', badlands: 'dirt', shattered: 'rock', blight: 'dirt', ruins: 'dirt', moor: 'grass' };
  const SHADE = 0.8;              // the map's colours are bright: the land is drawn a little darker
  // what grows where: [shape, share] for groves; scatter: [shape, how many per 50 m square on average]
  const GROVE = {
    meadow: [['oak_a', 0.5], ['birch_b', 0.3], ['oak_b', 0.2]], woodland: [['oak_a', 0.4], ['oak_b', 0.35], ['birch_a', 0.25]],
    deep_forest: [['pine_a', 0.4], ['pine_b', 0.35], ['old_tree', 0.25]], hills: [['pine_a', 0.5], ['oak_b', 0.5]],
    marsh: [['cypress', 0.5], ['birch_a', 0.3], ['dead_tree', 0.2]], moor: [['birch_b', 0.5], ['pine_b', 0.3], ['dead_tree', 0.2]],
    mountain: [['pine_a', 0.6], ['pine_b', 0.4]], steppe: [['oak_b', 0.6], ['desert_shrub', 0.4]], desert: [['desert_shrub', 0.7], ['dead_tree', 0.3]],
    badlands: [['dead_tree', 0.6], ['desert_shrub', 0.4]], ruins: [['oak_a', 0.5], ['dead_tree', 0.5]], crags: [['pine_b', 0.6], ['dead_tree', 0.4]],
    restored: [['oak_a', 0.4], ['birch_a', 0.3], ['cypress', 0.3]], blight: [['dead_tree', 1.0]], shattered: [['dead_tree', 1.0]],
  };
  const GROVE_N = { deep_forest: 9, woodland: 7 };              // trees per 50 m square of grove (else 5)
  const SMALL = 2.5;              // bushes, ferns, flowers and grass: this many times their SCATTER share (cheap: nothing solid)
  const GROVE_THICK = 1.6;        // round 17b (owner: "make sure we clump more"): groves this much thicker
  // (round 21, owner: "make more trees": about twice the lone trees on green land)
  const SCATTER = {
    meadow: [['oak_a', 0.9], ['oak_b', 0.3], ['bush_a', 1.2], ['bush_flower', 1.5], ['flowers_w', 1.5], ['grass_clump_dry', 1.0]],
    woodland: [['oak_b', 2.0], ['oak_a', 1.0], ['bush_b', 1.5], ['fern', 1.5], ['rock_b', 0.3]],
    deep_forest: [['pine_b', 2.0], ['pine_a', 0.8], ['fern', 2.5], ['bush_b', 0.8]],
    hills: [['rock_a', 1.2], ['pine_a', 1.0], ['bush_a', 1.2], ['heather', 1.2]], marsh: [['reeds', 3.5], ['cypress', 0.8], ['bush_b', 0.6]],
    moor: [['rock_b', 1.0], ['heather', 3.0], ['birch_b', 0.5]], mountain: [['rock_c', 1.6], ['rock_a', 1.4], ['pine_b', 0.3]],
    steppe: [['desert_shrub', 0.8], ['grass_clump_dry', 3.0], ['rock_b', 0.3]], desert: [['desert_shrub', 1.2], ['rock_b', 0.6], ['grass_clump_dry', 0.6]],
    badlands: [['rock_a', 1.8], ['rock_c', 0.9], ['dead_tree', 0.4], ['desert_shrub', 0.6]],
    ruins: [['rock_b', 0.8], ['column_broken', 0.4], ['bush_a', 1.0], ['grass_clump_dry', 1.0]],
    crags: [['rock_c', 2.0], ['rock_a', 1.5], ['pine_b', 0.3]], restored: [['bush_flower', 2.0], ['oak_a', 1.1], ['flowers_w', 2.0], ['fern', 1.0]],
    blight: [['dead_tree', 0.8], ['rock_b', 0.8], ['grass_clump_dry', 1.0]], shattered: [['rock_c', 1.8], ['rock_a', 1.5]],
  };
  // solid ones: [width, height, depth] of the box at scale 1 (trunks: thin; small plants: none)
  const SOLID = { oak_a: [0.6, 4, 0.6], oak_b: [0.6, 4, 0.6], birch_a: [0.4, 4, 0.4], birch_b: [0.4, 4, 0.4], pine_a: [0.5, 4, 0.5], pine_b: [0.5, 4, 0.5],
    old_tree: [0.9, 4, 0.9], cypress: [0.5, 4, 0.5], dead_tree: [0.4, 3, 0.4], rock_a: [1.5, 0.85, 1.4], rock_b: [1.9, 0.55, 1.55], rock_c: [1.05, 1.7, 1.0],
    column_broken: [0.8, 1.6, 0.8] };
  const TREE = new Set(['oak_a', 'oak_b', 'birch_a', 'birch_b', 'pine_a', 'pine_b', 'old_tree', 'cypress', 'dead_tree']);
  // Round 17c (owner, 2026-11-01: "its very sparse. Lets add some difinition. Add foresty bits ... Add some
  // variation"): woods, boulder fields and flower meadows wherever smooth noise (FIELD) rises past the
  // land's own threshold, besides the plan's groves. Trees per 50 m square in a wood, and what grows under them.
  // (round 21, owner: "make more trees": woods start sooner on green land; lab_frontier.py WOODS the same)
  const WOODS = { deep_forest: 0.31, woodland: 0.41, restored: 0.44, marsh: 0.5, meadow: 0.54, hills: 0.53, ruins: 0.55, moor: 0.62,
    mountain: 0.58, crags: 0.66, steppe: 0.76, blight: 0.6, badlands: 0.8, desert: 0.86, shattered: 0.8 };
  const WOOD_TREES = { deep_forest: 20, woodland: 16, restored: 15, marsh: 11, mountain: 11 };       // (else 10; round 21: a little thicker)
  const UNDER = [['fern', 0.9], ['bush_b', 0.5], ['mushrooms', 0.35], ['bush_berry', 0.25], ['log_mossy', 0.12], ['stump', 0.12]];
  const UNDER_DRY = [['desert_shrub', 0.6], ['grass_clump_dry', 0.8], ['stump', 0.1]];
  const ROCKY = { mountain: 0.5, crags: 0.45, badlands: 0.52, hills: 0.6, shattered: 0.48, moor: 0.64, desert: 0.66, blight: 0.6, ruins: 0.66, steppe: 0.72 };
  const BOULDERS = [['rock_a', 1.6], ['rock_b', 1.4], ['rock_c', 0.9], ['stone_a', 1.5], ['stone_b', 1.2], ['pebble', 2.0]];
  const BLOOM = { meadow: 0.6, restored: 0.55, woodland: 0.7, steppe: 0.74, hills: 0.72 };
  const FLOWERS = [['flowers_p', 2.0], ['flowers_y', 2.0], ['flowers_w', 1.5], ['tall_grass', 2.5], ['lavender', 0.8], ['grass_clump', 1.5]];
  const DRY = new Set(['desert', 'badlands', 'steppe', 'blight', 'shattered']);
  Object.assign(SOLID, { log_mossy: [2.0, 0.5, 0.5], stump: [0.6, 0.5, 0.6] });
  const SHAPES = [...new Set([].concat(...Object.values(GROVE).concat(Object.values(SCATTER), [UNDER, UNDER_DRY, BOULDERS, FLOWERS]).map((l) => l.map((e) => e[0]))))].sort();
  const ROAD_W = { road: 4.2, trail: 2.4 };

  const b64 = (s) => (typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(s, 'base64')) : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
  // a number in 0..1 for whole-number corners (always the same for the same corner)
  function hash2(i, j, k = 0) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // smooth random bumps (value noise): 0..1, one bump per unit
  function noise(x, z) {
    const i = Math.floor(x), j = Math.floor(z), u = x - i, w = z - j;
    const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w);
    const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
    return (a * (1 - su) + b * su) * (1 - sw) + (c * (1 - su) + d * su) * sw;
  }
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  // two octaves of smooth noise, 0..1, about `size` metres across (woods, boulder fields, meadows)
  const field = (x, z, size, salt) => noise(x / size + salt, z / size - salt) * 0.68 + noise(x / (size * 0.33) - salt, z / (size * 0.33) + salt * 0.5) * 0.32;

  class Land {
    // geo: WORLD.frontier (make_world.py world/frontier.json); meta: the world index's "frontier";
    // nodes: the trees, rocks and veins to gather that stand in it (world index "nodes": no scenery on them)
    constructor(geo, meta = {}, nodes = []) {
      const T = geo.terrain;
      this.sea = typeof T.sea === 'number' ? T.sea : 0;          // (round 17b: the land is moved, so the sea is too)
      this.ox = geo.offset[0];
      this.oz = geo.offset[1];
      this.cell = T.cell;
      this.nx = T.nx;
      this.nz = T.nz;
      this.x0 = T.x0 + this.ox;
      this.z0 = T.z0 + this.oz;
      this.x1 = this.x0 + this.nx * this.cell;
      this.z1 = this.z0 + this.nz * this.cell;
      const n = (this.nx + 1) * (this.nz + 1);
      const hb = b64(T.h), h16 = new Int16Array(hb.buffer.slice(hb.byteOffset, hb.byteOffset + hb.length));
      this.h = new Float32Array(n);
      for (let k = 0; k < n; k++) this.h[k] = h16[k] / 10;
      this.bs = b64(T.bs);
      this.lake = b64(T.lake);
      this.flags = b64(T.flags);
      this.biomes = T.biomes;
      this.levels = T.lakes;
      // round 30: the water's depth at each corner (null in an older world: wading depth everywhere, deep far out at sea)
      this.depth = null;
      if (T.depth) {
        const db = b64(T.depth);
        this.depth = new Float32Array(n);
        for (let k = 0; k < n; k++) this.depth[k] = db[k] / 10;
      }
      // per corner: how bumpy, how much field / foul land / salt / grove (blended between corners)
      this.rough = new Float32Array(n);
      this.mix = { fields: new Float32Array(n), foul: new Float32Array(n), salt: new Float32Array(n), grove: new Float32Array(n), road: new Float32Array(n) };
      this.wl = new Float32Array(n);            // water level at a corner (NaN: dry)
      for (let k = 0; k < n; k++) {
        const f = this.flags[k], b = this.biomes[this.bs[k] & 15];
        this.rough[k] = b.rough * (f & 2 ? 0.3 : 1) * (f & 1 ? 0.4 : 1);
        this.mix.fields[k] = f & 8 ? 1 : 0;
        this.mix.foul[k] = f & 16 ? 1 : 0;
        this.mix.salt[k] = f & 32 ? 1 : 0;
        this.mix.grove[k] = f & 4 ? 1 : 0;
        this.mix.road[k] = f & 2 ? 1 : 0;
        const l = this.lake[k];
        this.wl[k] = l === 255 ? this.sea : l > 0 ? this.levels[l - 1] : NaN;
      }
      // the dig camp (round 17b: the Frontier lies round it): dry, flat, no roads or trees in it
      this.hub = geo.hub || meta.hub || null;
      if (this.hub) {
        for (let k = 0; k < n; k++) {
          const x = this.x0 + (k % (this.nx + 1)) * this.cell, z = this.z0 + Math.floor(k / (this.nx + 1)) * this.cell;
          if (Math.hypot(x - this.hub[0], z - this.hub[1]) < this.hub[2] + this.cell) this.wl[k] = NaN;
        }
      }
      // the open sea: a sea corner with only sea within DEEP_M round it (too deep to wade)
      this.deep = new Uint8Array(n);
      const dn = Math.max(2, Math.ceil(DEEP_M / this.cell));
      for (let j = 0; j <= this.nz; j++) {
        for (let i = 0; i <= this.nx; i++) {
          let all = true;
          for (let dj = -dn; dj <= dn && all; dj += dn) {
            for (let di = -dn; di <= dn && all; di += dn) {
              const a = Math.min(this.nx, Math.max(0, i + di)), c = Math.min(this.nz, Math.max(0, j + dj));
              if (this.lake[c * (this.nx + 1) + a] !== 255) all = false;
            }
          }
          this.deep[j * (this.nx + 1) + i] = all ? 1 : 0;
        }
      }
      this.segments = meta.segments || [];
      // the flat pads under the parts ([x, z, r, y, fade?]; y null: the ground's own height at its middle,
      // as under a tree or vein to gather), looked up by 256 m square
      this.pads = new Map();
      for (const p of meta.pads || []) {
        const reach = p[2] + (p[4] || PAD_FADE);
        for (let a = Math.floor((p[0] - reach) / 256); a <= Math.floor((p[0] + reach) / 256); a++) {
          for (let c = Math.floor((p[1] - reach) / 256); c <= Math.floor((p[1] + reach) / 256); c++) {
            const key = a + ',' + c;
            if (!this.pads.has(key)) this.pads.set(key, []);
            this.pads.get(key).push(p);
          }
        }
      }
      // roads and rivers cut into short pieces, by chunk: [x0, z0, x1, z1, width, kind]
      this.pieces = new Map();
      const cut = (pts, w, kind) => {
        for (let k = 0; k + 1 < pts.length; k++) {
          const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
          const len = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(len / STEP));
          for (let s = 0; s < m; s++) {
            const p = [ax + (bx - ax) * s / m, az + (bz - az) * s / m, ax + (bx - ax) * (s + 1) / m, az + (bz - az) * (s + 1) / m, w, kind];
            const key = Math.floor(((p[0] + p[2]) / 2 - this.x0) / CHUNK) + ',' + Math.floor(((p[1] + p[3]) / 2 - this.z0) / CHUNK);
            if (!this.pieces.has(key)) this.pieces.set(key, []);
            this.pieces.get(key).push(p);
          }
        }
      };
      for (const r of meta.roads || []) cut(r.points || r, ROAD_W[r.kind] || ROAD_W.road, 'road');
      for (const r of meta.rivers || []) cut(r.points, r.width, 'river');
      this.nodes = new Map();
      for (const n of nodes) {
        const key = Math.floor((n.pos[0] - this.x0) / CHUNK) + ',' + Math.floor((n.pos[1] - this.z0) / CHUNK);
        if (!this.nodes.has(key)) this.nodes.set(key, []);
        this.nodes.get(key).push(n);
      }
      // Round 20 (owner, 2026-11-02: "make some areas on map innacessible because of a forest patch which you cant go into
      // or places like that ... create natural barriers"): thickets, thorn hedges, bogs, deadfalls and ridges
      // (lab_frontier.py Barriers, barriers_data.py), each a chain of discs [x, z, r]; by 64 m square and by chunk.
      this.barriers = meta.barriers || [];
      const BK = meta.barrier_kinds || {};
      this.barKinds = BK.kinds || {};
      this.barLooks = BK.looks || {};
      this.blockIn = BK.block_in || 1.2;
      this.barHash = new Map();
      this.barChunks = new Map();
      this.barriers.forEach((b, bi) => {
        const box = [Infinity, Infinity, -Infinity, -Infinity];
        for (const [x, z, r] of b.discs) {
          box[0] = Math.min(box[0], x - r); box[1] = Math.min(box[1], z - r); box[2] = Math.max(box[2], x + r); box[3] = Math.max(box[3], z + r);
          const R = r + 4;
          for (let a = Math.floor((x - R) / 64); a <= Math.floor((x + R) / 64); a++) {
            for (let c = Math.floor((z - R) / 64); c <= Math.floor((z + R) / 64); c++) {
              const key = a + ',' + c;
              if (!this.barHash.has(key)) this.barHash.set(key, []);
              this.barHash.get(key).push([x, z, r, bi]);
            }
          }
        }
        b.box = box;
        for (let a = Math.floor((box[0] - 3 - this.x0) / CHUNK); a <= Math.floor((box[2] + 3 - this.x0) / CHUNK); a++) {
          for (let c = Math.floor((box[1] - 3 - this.z0) / CHUNK); c <= Math.floor((box[3] + 3 - this.z0) / CHUNK); c++) {
            const key = a + ',' + c;
            if (!this.barChunks.has(key)) this.barChunks.set(key, []);
            this.barChunks.get(key).push(bi);
          }
        }
      });
      this._cache = new Map();
    }

    // Round 20: how far (x, z) is inside a barrier ({depth: metres in from its edge, negative outside; b: its index}),
    // or null with none near. You are stopped `blockIn` m inside the edge (app.js: a sim.js Pillar per disc).
    barrierAt(x, z) {
      const list = this.barHash.get(Math.floor(x / 64) + ',' + Math.floor(z / 64));
      if (!list) return null;
      let best = null;
      for (const d of list) {
        const dep = d[2] - Math.hypot(x - d[0], z - d[1]);
        if (!best || dep > best.depth) best = { depth: dep, b: d[3] };
      }
      return best;
    }
    _barDepth(b, x, z) {
      let best = -Infinity;
      for (const d of b.discs) best = Math.max(best, d[2] - Math.hypot(x - d[0], z - d[1]));
      return best;
    }
    // the barriers in chunk (ci, cj) (their indices)
    barriersIn(ci, cj) { return this.barChunks.get(ci + ',' + cj) || []; }

    inside(x, z) { return x >= this.x0 && x < this.x1 && z >= this.z0 && z < this.z1; }
    _corner(x, z) {
      const i = Math.round((x - this.x0) / this.cell), j = Math.round((z - this.z0) / this.cell);
      return Math.min(this.nz, Math.max(0, j)) * (this.nx + 1) + Math.min(this.nx, Math.max(0, i));
    }
    // a value blended between the four corners round (x, z)
    _blend(arr, x, z) {
      const fx = Math.min(Math.max((x - this.x0) / this.cell, 0), this.nx - 1e-6), fz = Math.min(Math.max((z - this.z0) / this.cell, 0), this.nz - 1e-6);
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j, r = this.nx + 1;
      const k = j * r + i;
      return (arr[k] * (1 - u) + arr[k + 1] * u) * (1 - w) + (arr[k + r] * (1 - u) + arr[k + r + 1] * u) * w;
    }
    biomeAt(x, z) { return this.biomes[this.bs[this._corner(x, z)] & 15].id; }
    segmentAt(x, z) {
      if (!this.inside(x, z)) return -1;
      const s = this.bs[this._corner(x, z)] >> 4;
      return s === 15 ? -1 : s;
    }
    segment(x, z) { const s = this.segmentAt(x, z); return s >= 0 ? this.segments[s] || null : null; }
    waterAt(x, z) { const v = this.wl[this._corner(x, z)]; return Number.isNaN(v) ? null : v; }
    inHub(x, z, pad = 0) { return !!this.hub && Math.hypot(x - this.hub[0], z - this.hub[1]) < this.hub[2] + pad; }
    deepSea(x, z) {
      if (!this.inside(x, z)) return true;
      if (!this.depth) return this.deep[this._corner(x, z)] === 1;
      return this.waterAt(x, z) !== null && this._blend(this.depth, x, z) > DEEP_AT;
    }
    // round 30: the water's depth at (x, z): 0 on dry land (between corners, blended: the shore slopes in)
    depthAt(x, z) {
      if (!this.inside(x, z) || this.waterAt(x, z) === null) return 0;
      return this.depth ? this._blend(this.depth, x, z) : WADE;
    }
    // the pad (y, how much of it: 1 on it, fading to 0 at its edge) under (x, z), or null
    // (round 26: a pad whose height is 'clear' only keeps the land's own trees and rocks off, as over a city on a slope;
    // it does not level anything: `clearToo` asks for those as well)
    pad(x, z, clearToo = false) {
      const list = this.pads.get(Math.floor(x / 256) + ',' + Math.floor(z / 256));
      if (!list) return null;
      let best = null;
      for (const p of list) {
        if (p[3] === 'clear' && !clearToo) continue;
        const d = Math.hypot(x - p[0], z - p[1]), fade = p[4] || PAD_FADE;
        if (d >= p[2] + fade) continue;
        const t = 1 - smooth((d - p[2]) / fade);
        if (p[3] === null || p[3] === undefined) p[3] = this.rawHeight(p[0], p[1]);
        if (!best || t > best.t + 1e-9 || (Math.abs(t - best.t) <= 1e-9 && p[2] > best.r)) best = { y: p[3], t, r: p[2] };      // (a tie: the bigger pad)
      }
      return best;
    }
    // the land's height with its bumps, before pads and water
    rawHeight(x, z) {
      let y = this._blend(this.h, x, z);
      const r = this._blend(this.rough, x, z);
      if (r > 0) y += r * ((noise(x / 23, z / 23) - 0.5) + (noise(x / 9 + 31.7, z / 9 + 17.3) - 0.5) * 0.3);
      return y;
    }
    // The ground's height at (x, z) (between corners of the drawn grid it is the triangles' instead: at()).
    heightAt(x, z) {
      let y = this.rawHeight(x, z);
      const bar = this.barriers.length ? this.barrierAt(x, z) : null;          // (round 20: a ridge's rock rises; a thicket's a little)
      if (bar && bar.depth > -1) {
        const K = this.barKinds[this.barriers[bar.b].kind];
        if (K && K.rise) y += K.rise > 1 ? K.rise * smooth((bar.depth - this.blockIn - 0.4) / 9) : K.rise * smooth((bar.depth + 1) / 5);
      }
      const p = this.pad(x, z);
      if (p) y += (p.y - y) * p.t;
      const wl = this.waterAt(x, z);
      if (wl !== null && !this.depth && y < wl - WADE) y = wl - WADE;
      else if (wl !== null && this.depth) {
        // round 30: the shore never deeper than its depth; further out the bottom drops to the deep water's depth
        const dep = Math.max(0.15, this._blend(this.depth, x, z)), floor = wl - dep;
        const lifted = Math.max(y, floor), t = smooth((dep - SHALLOW_TOP) / 0.8);
        y = lifted + (floor - lifted) * t;
      }
      return y;
    }
    // the height at a corner of the drawn grid (kept for a while: everything asks the same corners)
    corner(i, j) {
      const key = i * 131072 + j;
      let y = this._cache.get(key);
      if (y === undefined) {
        if (this._cache.size > 60000) this._cache.clear();
        y = this.heightAt(this.x0 + i * STEP, this.z0 + j * STEP);
        this._cache.set(key, y);
      }
      return y;
    }
    // {y, n} of the drawn ground under (x, z) (null off the Frontier): the same split as sim.js Ground.
    at(x, z) {
      if (!this.inside(x, z)) return null;
      const fx = (x - this.x0) / STEP, fz = (z - this.z0) / STEP;
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j;
      const X0 = this.x0 + i * STEP, Z0 = this.z0 + j * STEP;
      const v00 = [X0, this.corner(i, j), Z0], v10 = [X0 + STEP, this.corner(i + 1, j), Z0];
      const v01 = [X0, this.corner(i, j + 1), Z0 + STEP], v11 = [X0 + STEP, this.corner(i + 1, j + 1), Z0 + STEP];
      let a, b, c;
      if ((i + j) % 2 === 0) [a, b, c] = u <= w ? [v00, v01, v11] : [v00, v11, v10];
      else [a, b, c] = u + w <= 1 ? [v00, v01, v10] : [v10, v01, v11];
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
      const L = Math.hypot(nx, ny, nz) || 1;
      nx /= L; ny /= L; nz /= L;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      return { y: a[1] - (nx * (x - a[0]) + nz * (z - a[2])) / ny, n: { x: nx, y: ny, z: nz } };
    }
    groundY(x, z) { const g = this.at(x, z); return g ? g.y : 0; }

    // The chunk (i, j) covers x0 + i*CHUNK .. +CHUNK (and the same in z). Its ground: triangle corners
    // (pos, 9 numbers a triangle), a colour (3 bytes) and a texture (1 byte) per triangle.
    chunkCount() { return [Math.ceil((this.x1 - this.x0) / CHUNK), Math.ceil((this.z1 - this.z0) / CHUNK)]; }
    chunkAt(x, z) { return [Math.floor((x - this.x0) / CHUNK), Math.floor((z - this.z0) / CHUNK)]; }
    chunk(ci, cj) {
      const per = CHUNK / STEP, I0 = ci * per, J0 = cj * per;
      const pos = new Float32Array(per * per * 18), col = new Uint8Array(per * per * 6), lay = new Uint8Array(per * per * 2);
      let t = 0;
      for (let j = J0; j < J0 + per; j++) {
        for (let i = I0; i < I0 + per; i++) {
          const X = this.x0 + i * STEP, Z = this.z0 + j * STEP;
          const a = [X, this.corner(i, j), Z], b = [X + STEP, this.corner(i + 1, j), Z];
          const c = [X, this.corner(i, j + 1), Z + STEP], d = [X + STEP, this.corner(i + 1, j + 1), Z + STEP];
          const tris = (i + j) % 2 === 0 ? [a, c, d, a, d, b] : [a, c, b, b, c, d];      // as sim.js Ground and at()
          for (let k = 0; k < 2; k++, t++) {
            const p = tris.slice(k * 3, k * 3 + 3);
            for (let v = 0; v < 3; v++) pos.set(p[v], t * 9 + v * 3);
            this._paint(p, col, lay, t);
          }
        }
      }
      return { pos, col, lay, x0: this.x0 + ci * CHUNK, z0: this.z0 + cj * CHUNK };
    }
    // a triangle's colour and texture: its kind of land (blended), slope, fields, foul land, salt, roads
    _paint(p, col, lay, t) {
      const cx = (p[0][0] + p[1][0] + p[2][0]) / 3, cy = (p[0][1] + p[1][1] + p[2][1]) / 3, cz = (p[0][2] + p[1][2] + p[2][2]) / 3;
      const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
      const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
      const up = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
      // the kind of land: the four corners' colours blended
      const fx = Math.min(Math.max((cx - this.x0) / this.cell, 0), this.nx - 1e-6), fz = Math.min(Math.max((cz - this.z0) / this.cell, 0), this.nz - 1e-6);
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j, r = this.nx + 1, k = j * r + i;
      const wts = [(1 - u) * (1 - w), u * (1 - w), (1 - u) * w, u * w], ks = [k, k + 1, k + r, k + r + 1];
      let R = 0, G = 0, B = 0, best = 0, bestW = -1;
      for (let q = 0; q < 4; q++) {
        const bi = this.bs[ks[q]] & 15, c = this.biomes[bi].colour;
        R += c[0] * wts[q]; G += c[1] * wts[q]; B += c[2] * wts[q];
        if (wts[q] > bestW) { bestW = wts[q]; best = bi; }
      }
      // (round 22 art pass: the texture is chosen once for the whole 4 m square, at its middle nudged by a little noise, not
      // per triangle: where two kinds of land meet, the two triangles of a square no longer flip between grass and dirt in a
      // checkerboard; the edge between them wanders instead)
      {
        const qi = Math.floor((cx - this.x0) / STEP), qj = Math.floor((cz - this.z0) / STEP);
        const jx = (hash2(qi, qj, 41) - 0.5) * STEP * 1.6, jz = (hash2(qi, qj, 43) - 0.5) * STEP * 1.6;
        const gx = Math.min(Math.max((this.x0 + (qi + 0.5) * STEP + jx - this.x0) / this.cell, 0), this.nx - 1e-6);
        const gz = Math.min(Math.max((this.z0 + (qj + 0.5) * STEP + jz - this.z0) / this.cell, 0), this.nz - 1e-6);
        const gi = Math.floor(gx), gj = Math.floor(gz), gu = gx - gi, gw = gz - gj, gk = gj * r + gi;
        const gw4 = [(1 - gu) * (1 - gw), gu * (1 - gw), (1 - gu) * gw, gu * gw], gks = [gk, gk + 1, gk + r, gk + r + 1];
        let bw = -1;
        for (let q = 0; q < 4; q++) if (gw4[q] > bw) { bw = gw4[q]; best = this.bs[gks[q]] & 15; }
      }
      const biome = this.biomes[best].id;
      let layer = LAYER[BIOME_LAYER[biome] || 'grass'];
      const m = (name) => this._blend(this.mix[name], cx, cz);
      const mixTo = (c, s) => { R += (c[0] - R) * s; G += (c[1] - G) * s; B += (c[2] - B) * s; };
      const fields = m('fields'), foul = m('foul'), salt = m('salt'), grove = m('grove');
      if (fields > 0) mixTo([176, 168, 92], fields * 0.35);
      if (grove > 0) mixTo([R * 0.78, G * 0.82, B * 0.74], grove * 0.6);
      if (foul > 0) mixTo([96, 84, 96], foul * 0.3);
      if (salt > 0) mixTo([214, 210, 196], salt * 0.6);
      const bar = this.barriers.length ? this.barrierAt(cx, cz) : null;        // (round 20: a barrier's own ground)
      if (bar && bar.depth > -3) {
        const K = this.barKinds[this.barriers[bar.b].kind];
        if (K) mixTo(K.ground, (K.ground_mix || 0.7) * smooth((bar.depth + 3) / 5));
      }
      // under water: the bed, dark and silty
      const wl = this.waterAt(cx, cz);
      if (wl !== null && cy < wl - 0.05) { mixTo([92, 98, 84], 0.7); layer = LAYER.sand; }
      // steep: bare rock. (Round 22 art pass: judged on the slope of the land round the triangle, not the triangle alone, and
      // eased in over a wider band, so a rolling hillside no longer turns into a patchwork of grass and rock triangles.)
      const s2 = STEP * 1.5, gx = (this.groundY(cx + s2, cz) - this.groundY(cx - s2, cz)) / (2 * s2);
      const gz = (this.groundY(cx, cz + s2) - this.groundY(cx, cz - s2)) / (2 * s2), upLand = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      const upR = 0.3 * up + 0.7 * upLand;
      if (upR < ROCK_SLOPE) {
        const rock = smooth((ROCK_SLOPE - upR) / 0.2);
        mixTo([128, 122, 116], rock);
        if (rock > 0.45) layer = LAYER.rock;
      }
      const sh = SHADE * (0.94 + 0.12 * hash2(Math.round(cx * 4), Math.round(cz * 4), 7)) * (0.82 + 0.18 * up);
      col[t * 3] = Math.min(255, R * sh);
      col[t * 3 + 1] = Math.min(255, G * sh);
      col[t * 3 + 2] = Math.min(255, B * sh);
      lay[t] = layer;
    }

    // Water in chunk (ci, cj): one square per water corner in it ([x, z, size, level, depth]).
    water(ci, cj) {
      const out = [], X0 = this.x0 + ci * CHUNK, Z0 = this.z0 + cj * CHUNK;
      const i0 = Math.ceil((X0 - this.x0) / this.cell - 1e-9), i1 = Math.ceil((X0 + CHUNK - this.x0) / this.cell - 1e-9);
      const j0 = Math.ceil((Z0 - this.z0) / this.cell - 1e-9), j1 = Math.ceil((Z0 + CHUNK - this.z0) / this.cell - 1e-9);
      for (let j = j0; j < j1 && j <= this.nz; j++) {
        for (let i = i0; i < i1 && i <= this.nx; i++) {
          const v = this.wl[j * (this.nx + 1) + i];
          if (!Number.isNaN(v)) out.push([this.x0 + i * this.cell, this.z0 + j * this.cell, this.cell * 1.02, v, this.depth ? this.depth[j * (this.nx + 1) + i] : WADE]);
        }
      }
      return out;
    }

    // Roads and rivers in chunk (ci, cj): strips laid on the ground. {road: pos, river: pos} (6 corners a piece).
    ribbons(ci, cj) {
      const out = { road: [], river: [] };
      for (const p of this.pieces.get(ci + ',' + cj) || []) {
        const [ax, az, bx, bz, w, kind] = p;
        if (this.inHub((ax + bx) / 2, (az + bz) / 2, 4)) continue;
        const len = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / len, dz = (bz - az) / len;
        const ex = dx * 0.4, ez = dz * 0.4;                           // a little longer: no gaps at bends
        const sx = -dz * w / 2, sz = dx * w / 2;
        const lift = kind === 'river' ? 0.14 : 0.1;
        const pt = (x, z) => [x, this.groundY(x, z) + lift, z];
        const A = pt(ax - ex + sx, az - ez + sz), B = pt(ax - ex - sx, az - ez - sz), Cc = pt(bx + ex - sx, bz + ez - sz), D = pt(bx + ex + sx, bz + ez + sz);
        for (const v of [A, Cc, B, A, D, Cc]) out[kind].push(v[0], v[1], v[2]);          // (facing up)
      }
      return out;
    }
    // how far (x, z) is from the nearest road or river piece edge (Infinity if none near)
    roadDist(x, z) {
      const [ci, cj] = this.chunkAt(x, z);
      let best = Infinity;
      for (let a = ci - 1; a <= ci + 1; a++) {
        for (let c = cj - 1; c <= cj + 1; c++) {
          for (const p of this.pieces.get(a + ',' + c) || []) {
            const [ax, az, bx, bz, w] = p, vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
            const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
            best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t) - w / 2);
          }
        }
      }
      return best;
    }

    // Round 17c: how far into a wood (> 0) or a boulder field the point is (lab_frontier.py places the trees and
    // rocks to take by the same numbers).
    woodAt(x, z) { const k = this._corner(x, z); return k < 0 ? -1 : (this.flags[k] & 4 ? 1 : field(x, z, 70, 11) - (WOODS[this.biomes[this.bs[k] & 15].id] || 0.9)); }
    rockyAt(x, z) { const k = this._corner(x, z); return k < 0 ? -1 : field(x, z, 55, 47) - (ROCKY[this.biomes[this.bs[k] & 15].id] || 0.9); }
    _corner(x, z) {
      const i = Math.round((x - this.x0) / this.cell), j = Math.round((z - this.z0) / this.cell);
      return i < 0 || j < 0 || i > this.nx || j > this.nz ? -1 : j * (this.nx + 1) + i;
    }

    // The trees, bushes and rocks in chunk (ci, cj): [{id, x, y, z, yaw, s, solid: [w, h, d] | null}].
    // Groves are thick with trees, the rest of the land has a few of its own; none on pads, roads or water.
    props(ci, cj) {
      const out = [], X0 = this.x0 + ci * CHUNK, Z0 = this.z0 + cj * CHUNK;
      const i0 = Math.ceil((X0 - this.x0) / this.cell - 1e-9), i1 = Math.ceil((X0 + CHUNK - this.x0) / this.cell - 1e-9);
      const j0 = Math.ceil((Z0 - this.z0) / this.cell - 1e-9), j1 = Math.ceil((Z0 + CHUNK - this.z0) / this.cell - 1e-9);
      for (let j = j0; j < j1 && j <= this.nz; j++) {
        for (let i = i0; i < i1 && i <= this.nx; i++) {
          const k = j * (this.nx + 1) + i;
          if (this.lake[k]) continue;
          const biome = this.biomes[this.bs[k] & 15].id;
          const list = [], per = this.cell * this.cell / 2500;     // (the numbers are for a 50 m square)
          const cx = this.x0 + i * this.cell, cz = this.z0 + j * this.cell;
          if (this.hub && Math.hypot(cx - this.hub[0], cz - this.hub[1]) < this.hub[2] + 8) continue;
          const count = (mean, salt) => Math.floor(mean) + (hash2(i, j, salt) < mean - Math.floor(mean) ? 1 : 0);
          const wood = field(cx, cz, 70, 11) - (WOODS[biome] || 0.9);
          if (this.flags[k] & 4 || wood > 0) {                    // a wood: trees close together, and what grows under them
            const thick = this.flags[k] & 4 ? 1 : Math.min(1, 0.45 + wood * 5);
            const n = count((WOOD_TREES[biome] || GROVE_N[biome] || 10) * per * GROVE_THICK * thick, 99);
            for (let q = 0; q < n; q++) list.push(pick(GROVE[biome], hash2(i, j, 100 + q)));
            for (const [id, m] of DRY.has(biome) ? UNDER_DRY : UNDER) for (let q = count(m * 3 * per * 4 * thick, 170 + id.length); q > 0; q--) list.push(id);
          } else {
            for (const [id, m0] of SCATTER[biome] || []) {
              const n = count(m0 * (SOLID[id] ? 1 : SMALL) * per, id.length * 31);
              for (let q = 0; q < n; q++) list.push(id);
            }
          }
          const rocky = field(cx, cz, 55, 47) - (ROCKY[biome] || 0.9);
          if (rocky > 0) for (const [id, m] of BOULDERS) for (let q = count(m * per * 4 * Math.min(1, 0.4 + rocky * 5), 230 + id.length); q > 0; q--) list.push(id);
          const bloom = field(cx, cz, 40, 83) - (BLOOM[biome] || 0.9);
          if (bloom > 0 && wood <= 0) for (const [id, m] of FLOWERS) for (let q = count(m * per * 6, 260 + id.length); q > 0; q--) list.push(id);
          list.forEach((id, q) => {
            const x = this.x0 + (i + hash2(i, j, 300 + q) - 0.5) * this.cell, z = this.z0 + (j + hash2(i, j, 400 + q) - 0.5) * this.cell;
            if (x < X0 || x >= X0 + CHUNK || z < Z0 || z >= Z0 + CHUNK || !this.inside(x, z)) return;
            const p = this.pad(x, z, true);
            if (p && p.t > 0.02) return;
            if ((this.nodes.get(ci + ',' + cj) || []).some((n) => Math.hypot(n.pos[0] - x, n.pos[1] - z) < 4)) return;
            if (this.roadDist(x, z) < (TREE.has(id) ? 3 : 1.5)) return;
            const bar = this.barriers.length ? this.barrierAt(x, z) : null;
            if (bar && bar.depth > -2.5) return;                         // (a barrier is filled with its own: _barrierProps)
            const g = this.at(x, z), wl = this.waterAt(x, z);
            if (wl !== null && g.y < wl + 0.3) return;
            if (TREE.has(id) && g.n.y < 0.82) return;
            const s = (TREE.has(id) ? 0.85 : 0.7) + hash2(i, j, 500 + q) * 0.5;
            const solid = SOLID[id] ? [SOLID[id][0] * s, SOLID[id][1] * s, SOLID[id][2] * s] : null;
            out.push({ id, x, y: g.y - (TREE.has(id) ? 0.15 : 0.08), z, yaw: hash2(i, j, 600 + q) * Math.PI * 2, s, solid });
          });
        }
      }
      for (const bi of this.barriersIn(ci, cj)) this._barrierProps(bi, X0, Z0, out);
      return out;
    }

    // Round 20: a barrier's trees, bushes or rocks in the chunk at (X0, Z0): on lattices (BAR_LAYERS) of their own
    // spacing, kept where the point is the layer's depth into the barrier: a rim of bushes (or stones), a wall of
    // trees (or rocks) just inside, and its inner mass bigger and further apart (you never get in to see it close).
    _barrierProps(bi, X0, Z0, out) {
      const b = this.barriers[bi], look = this.barLooks[b.look];
      if (!look) return;
      const layers = BAR_LAYERS[b.kind] || BAR_LAYERS.thicket;
      const bx0 = Math.max(X0, b.box[0] - 2), bx1 = Math.min(X0 + CHUNK, b.box[2] + 2);
      const bz0 = Math.max(Z0, b.box[1] - 2), bz1 = Math.min(Z0 + CHUNK, b.box[3] + 2);
      if (bx0 >= bx1 || bz0 >= bz1) return;
      const rocky = b.kind === 'ridge';
      for (const [part, sp, d0, d1, s0, s1, salt] of layers) {
        const list = look[part];
        if (!list || !list.length) continue;
        const tot = list.reduce((acc, e) => acc + e[1], 0);
        for (let a = Math.floor(bx0 / sp); a * sp < bx1; a++) {
          for (let c = Math.floor(bz0 / sp); c * sp < bz1; c++) {
            const x = (a + 0.12 + 0.76 * hash2(a, c, salt)) * sp, z = (c + 0.12 + 0.76 * hash2(a, c, salt + 1)) * sp;
            if (x < X0 || x >= X0 + CHUNK || z < Z0 || z >= Z0 + CHUNK || !this.inside(x, z)) continue;
            const dep = this._barDepth(b, x, z);
            if (dep < d0 || dep > d1) continue;
            const id = pick(list, hash2(a, c, salt + 2) * tot);
            const g = this.at(x, z);
            if (!g) continue;
            const wl = this.waterAt(x, z);
            if (wl !== null && g.y < wl + 0.2 && b.kind !== 'bog') continue;
            const s = s0 + (s1 - s0) * (0.55 * hash2(a, c, salt + 4) + 0.45 * smooth((dep - d0) / 8));
            const sink = TREE.has(id) ? 0.2 : (/rock|stone|pebble/.test(id) ? (rocky ? 0.25 : 0.15) * s : 0.08);
            out.push({ id, x, y: g.y - sink, z, yaw: hash2(a, c, salt + 5) * Math.PI * 2, s, solid: null, tint: look.tint || null, bar: bi });
          }
        }
      }
    }
  }
  // Round 20: how a barrier is filled: [part of its look, spacing (m), from depth, to depth, smallest, biggest, salt]
  // (the trees stand a little in from the edge, so the camera, stopped at the edge like at a wall, is not in their crowns;
  // a ridge's rocks thick and big enough to read as rock, its slope under them)
  const BAR_LAYERS = {
    thicket: [['rim', 2.3, -1.5, 1.8, 0.8, 1.35, 11], ['edge', 3.0, 2.4, 5.6, 0.95, 1.4, 23], ['inner', 6.0, 5.0, 1e9, 1.25, 1.9, 37]],
    bog: [['rim', 2.1, -1.5, 2.0, 0.8, 1.3, 11], ['edge', 2.9, 2.4, 6.0, 0.9, 1.35, 23], ['inner', 5.8, 5.2, 1e9, 1.15, 1.8, 37]],
    deadfall: [['rim', 2.4, -1.5, 2.0, 0.8, 1.4, 11], ['edge', 2.9, 2.2, 5.8, 0.95, 1.4, 23], ['inner', 5.4, 5.0, 1e9, 1.1, 1.7, 37]],
    hedge: [['rim', 1.8, -1.4, 1.6, 0.9, 1.4, 11], ['edge', 2.2, 0.8, 1e9, 1.1, 1.7, 23], ['inner', 8.0, 3.6, 1e9, 1.0, 1.4, 37]],
    ridge: [['rim', 2.0, -1.6, 2.0, 1.0, 1.8, 11], ['edge', 2.8, 1.2, 6.0, 2.0, 3.4, 23], ['inner', 4.6, 4.6, 1e9, 3.0, 5.0, 37]],
  };
  function pick(list, r) {
    let acc = 0;
    for (const [id, share] of list) { acc += share; if (r < acc) return id; }
    return list[list.length - 1][0];
  }

  // The ground everywhere: the Frontier's where it lies, the Lab's own grids elsewhere (sim.js World.ground).
  class Composite {
    constructor(base, land) { this.base = base; this.land = land; }
    at(x, z) { return this.land.inside(x, z) ? this.land.at(x, z) : (this.base ? this.base.at(x, z) : null); }
  }

  const api = { Land, Composite, STEP, CHUNK, WADE, DEEP_AT, SHAPES, TREE, WOODS, ROCKY, BAR_LAYERS, noise, hash2, field };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxFrontier = api;
})(typeof window !== 'undefined' ? window : globalThis);
