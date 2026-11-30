// RPGx web preview: movement simulation.
//
// A JavaScript mirror of the Godot character code, so the movement can be played in a
// browser before anyone installs Godot:
//   GameCharacter      <- systems/characters/game_character.gd
//   CharacterAnimator  <- systems/characters/character_animator.gd (pose maths, cape/tail)
//   WanderController   <- systems/characters/wander_controller.gd
//   DEFINITIONS        <- data/characters/*.tres
//   BLOCKS             <- scenes/maps/test_arena.gd
// When movement values or rules change in Godot, change them here too.
// Pure maths, no rendering: run `node tools/web_preview/test_sim.js` to test it.
(function (root) {
  'use strict';

  const DEG = Math.PI / 180;
  const PROJECT_GRAVITY = 9.8;          // Godot physics/3d/default_gravity
  const FLOOR_MAX_ANGLE = 45 * DEG;     // CharacterBody3D floor_max_angle
  const FLOOR_SNAP = 0.1;               // CharacterBody3D floor_snap_length
  const FLOOR_NORMAL_Y = Math.cos(FLOOR_MAX_ANGLE);
  const MAX_SUBSTEP = 0.12;             // metres per collision substep

  // ------------------------------------------------------------- vectors ({x,y,z})
  const V = {
    make: (x = 0, y = 0, z = 0) => ({ x, y, z }),
    copy: (a) => ({ x: a.x, y: a.y, z: a.z }),
    add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
    sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
    scale: (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s }),
    dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
    len: (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z),
    norm(a) { const l = V.len(a); return l > 1e-9 ? V.scale(a, 1 / l) : V.make(); },
    limit(a, max) { const l = V.len(a); return l > max ? V.scale(a, max / l) : V.copy(a); },
    moveToward(a, b, delta) {
      const d = V.sub(b, a); const l = V.len(d);
      return l <= delta || l < 1e-9 ? V.copy(b) : V.add(a, V.scale(d, delta / l));
    },
  };
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const lerp = (a, b, t) => a + (b - a) * t;
  function lerpAngle(from, to, t) {
    const diff = ((to - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    return from + diff * t;
  }

  // Godot Node3D rotation order YXZ: basis = Ry * Rx * Rz. Returns 3x3 row-major.
  function basisYXZ(rx, ry, rz) {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
    const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
    const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
    const mul = (A, B) => A.map((row, i) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
    return mul(mul(Ry, Rx), Rz);
  }
  const mulMat = (M, v) => ({
    x: M[0][0] * v.x + M[0][1] * v.y + M[0][2] * v.z,
    y: M[1][0] * v.x + M[1][1] * v.y + M[1][2] * v.z,
    z: M[2][0] * v.x + M[2][1] * v.y + M[2][2] * v.z,
  });
  const mulMatT = (M, v) => ({
    x: M[0][0] * v.x + M[1][0] * v.y + M[2][0] * v.z,
    y: M[0][1] * v.x + M[1][1] * v.y + M[2][1] * v.z,
    z: M[0][2] * v.x + M[1][2] * v.y + M[2][2] * v.z,
  });

  // ------------------------------------------------------------- data

  const DEFINITION_DEFAULTS = {
    id: 'unnamed', display_name: 'Unnamed', model_scale: 1.0, color_overrides: {},
    capsule_radius: 0.3, capsule_height: 1.8,
    move_speed: 6.0, sprint_speed: 9.5, acceleration: 45.0, deceleration: 55.0,
    air_control: 0.35, turn_speed: 14.0,
    jump_velocity: 7.0, gravity_scale: 1.6, fall_gravity_multiplier: 1.6,
    jump_cut_multiplier: 2.5, max_fall_speed: 30.0, coyote_time: 0.1, jump_buffer_time: 0.12,
    dash_speed: 20.0, dash_duration: 0.16, dash_cooldown: 0.55, air_dash: true,
  };

  // data/characters/*.tres. Body size comes from the race (applyRace).
  const VILLAGER = {
    move_speed: 3.5, sprint_speed: 6.0, acceleration: 25.0, deceleration: 30.0, turn_speed: 8.0,
    jump_velocity: 5.5, air_dash: false,
  };
  const DEFINITIONS = {
    wanderer: Object.assign({}, DEFINITION_DEFAULTS, { id: 'wanderer', display_name: 'Wanderer', race: 'human' }),
  };
  for (const race of ['brann', 'nymari', 'veyli', 'keth']) {
    DEFINITIONS[race + '_villager'] = Object.assign({}, DEFINITION_DEFAULTS, VILLAGER,
      { id: race + '_villager', display_name: 'Villager', race });
  }
  // data/races/*.tres capsule sizes (radius, height).
  const RACE_CAPSULES = {
    human: [0.3, 1.8], brann: [0.42, 1.9], nymari: [0.28, 1.92], veyli: [0.32, 1.8], keth: [0.28, 1.76],
  };
  function applyRace(def, raceId) {
    const capsule = RACE_CAPSULES[raceId] || [def.capsule_radius, def.capsule_height];
    def.race = raceId;
    def.capsule_radius = capsule[0];
    def.capsule_height = capsule[1];
    return def;
  }

  // Values the tuning panel can change: [property, label, min, max, step]
  const TUNABLES = [
    ['move_speed', 'Move speed', 1.0, 15.0, 0.5],
    ['sprint_speed', 'Sprint speed', 2.0, 20.0, 0.5],
    ['acceleration', 'Acceleration', 5.0, 120.0, 1.0],
    ['jump_velocity', 'Jump power', 2.0, 15.0, 0.1],
    ['gravity_scale', 'Gravity', 0.5, 4.0, 0.05],
    ['dash_speed', 'Dash speed', 5.0, 40.0, 0.5],
    ['dash_cooldown', 'Dash cooldown', 0.0, 3.0, 0.05],
    ['turn_speed', 'Turn speed', 2.0, 30.0, 0.5],
  ];

  const COLORS = {
    floor: [0.52, 0.55, 0.58], step: [0.86, 0.6, 0.3], ramp: [0.35, 0.6, 0.85],
    steep: [0.85, 0.35, 0.35], wall: [0.7, 0.7, 0.66], sand: [0.78, 0.68, 0.5], arena: [0.56, 0.5, 0.45],
    crate: [0.55, 0.38, 0.22],
  };
  // Same layout as scenes/maps/test_arena.gd. pos = centre, size in metres, rot in degrees.
  const BLOCKS = [
    // One floor under everything (x -30..70) so there is no seam to catch on at the arena gate.
    { pos: [20, -0.5, 0], size: [100, 1, 60], color: 'floor' },
    { pos: [6.0, 0.2, -4], size: [2, 0.4, 2], color: 'step' },
    { pos: [8.2, 0.4, -4], size: [2, 0.8, 2], color: 'step' },
    { pos: [10.4, 0.6, -4], size: [2, 1.2, 2], color: 'step' },
    { pos: [12.6, 0.8, -4], size: [2, 1.6, 2], color: 'step' },
    { pos: [12.6, 1.0, -7.2], size: [2, 2.0, 4.4], color: 'step' },
    { pos: [-8, 0.9, -6], size: [4, 0.3, 8], color: 'ramp', rot: [15, 0, 0] },
    { pos: [-8, 1.88, -12], size: [4, 0.4, 4.4], color: 'ramp' },
    { pos: [-14, 1.88, -12], size: [4, 0.4, 4.4], color: 'ramp' },
    { pos: [8, 2.25, 10], size: [3, 0.3, 6], color: 'steep', rot: [50, 0, 0] },
    { pos: [4, 1.5, 12], size: [1, 3, 1], color: 'wall' },
    { pos: [-4, 1.5, 12], size: [1, 3, 1], color: 'wall' },
    { pos: [0, 1.5, -18], size: [12, 3, 0.5], color: 'wall' },
    // Boundary walls with gaps out to the open land (Lab only so far): north x 10..16,
    // south x 2..8, west z -4..2.
    { pos: [-10, 1, -30], size: [40, 2, 1], color: 'wall' },
    { pos: [23, 1, -30], size: [14, 2, 1], color: 'wall' },
    { pos: [-14, 1, 30], size: [32, 2, 1], color: 'wall' },
    { pos: [19, 1, 30], size: [22, 2, 1], color: 'wall' },
    { pos: [-30, 1, -17], size: [1, 2, 26], color: 'wall' },
    { pos: [-30, 1, 16], size: [1, 2, 28], color: 'wall' },
    // East wall with the arena gate (z -2.5..2.5) in the middle.
    { pos: [30, 1, -16.25], size: [1, 2, 27.5], color: 'wall' },
    { pos: [30, 1, 16.25], size: [1, 2, 27.5], color: 'wall' },
    { pos: [30, 2, -3.2], size: [1.4, 4, 1.4], color: 'arena' },
    { pos: [30, 2, 3.2], size: [1.4, 4, 1.4], color: 'arena' },
    // Combat arena: 40 x 34 m of sand behind the gate, four pillars for cover.
    { pos: [50, -0.49, 0], size: [40, 1, 34], color: 'sand' },
    { pos: [50, 1.5, -17.5], size: [40, 3, 1], color: 'arena' },
    { pos: [50, 1.5, 17.5], size: [40, 3, 1], color: 'arena' },
    { pos: [70.5, 1.5, 0], size: [1, 3, 36], color: 'arena' },
    { pos: [42, 1.5, -7], size: [1.6, 3, 1.6], color: 'arena' },
    { pos: [42, 1.5, 7], size: [1.6, 3, 1.6], color: 'arena' },
    { pos: [58, 1.5, -7], size: [1.6, 3, 1.6], color: 'arena' },
    { pos: [58, 1.5, 7], size: [1.6, 3, 1.6], color: 'arena' },
    // (2026-10-26: the bandit camp's crates are gone; the watchtower stands there: env_data.json)
  ];
  const PLAYER_START = [0, 0.2, 4];
  // (round 20, Lab: owner "spread the important characters out a bit": Teren by the watchtower and its fire, the two
  // wanderers' homes apart; Hedda stays at her stall. townsfolk_data.py DIG_CAMP has the rest of the camp's people.)
  const NPCS = [
    { id: 'brann_villager', pos: [-9.1, 0.2, 4.6] }, { id: 'nymari_villager', pos: [-3, 0.2, -15] },
    { id: 'veyli_villager', pos: [-17, 0.2, 12] }, { id: 'keth_villager', pos: [12, 0.2, 4] },
  ];
  const FALL_RESET_Y = -15;

  // ------------------------------------------------------------- world & collision

  class Block {
    constructor(spec) {
      this.spec = spec;
      this.center = V.make(...spec.pos);
      this.half = V.make(spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2);
      const r = spec.rot || [0, 0, 0];
      this.basis = basisYXZ(r[0] * DEG, r[1] * DEG, r[2] * DEG);
      this.radius = V.len(this.half);          // bounding sphere, for a quick "too far away" check
    }
    toLocal(p) { return mulMatT(this.basis, V.sub(p, this.center)); }
    toWorldDir(d) { return mulMat(this.basis, d); }

    // Deepest overlap between a sphere and this box: {depth, normal} or null.
    sphereHit(p, radius) {
      const ox = p.x - this.center.x, oy = p.y - this.center.y, oz = p.z - this.center.z;
      const reach = this.radius + radius;
      if (ox * ox + oy * oy + oz * oz > reach * reach) return null;
      const q = this.toLocal(p), h = this.half;
      const c = V.make(clamp(q.x, -h.x, h.x), clamp(q.y, -h.y, h.y), clamp(q.z, -h.z, h.z));
      const d = V.sub(q, c);
      const dist = V.len(d);
      if (dist > 1e-6) {
        if (dist >= radius) return null;
        return { depth: radius - dist, normal: this.toWorldDir(V.scale(d, 1 / dist)) };
      }
      const ex = h.x - Math.abs(q.x), ey = h.y - Math.abs(q.y), ez = h.z - Math.abs(q.z);
      let n;
      let e = ex;
      n = V.make(Math.sign(q.x) || 1, 0, 0);
      if (ey < e) { e = ey; n = V.make(0, Math.sign(q.y) || 1, 0); }
      if (ez < e) { e = ez; n = V.make(0, 0, Math.sign(q.z) || 1); }
      return { depth: radius + e, normal: this.toWorldDir(n) };
    }

    // Distance along a ray to this box, or Infinity (slab method in local space).
    rayHit(origin, dir, maxDist) {
      const o = this.toLocal(origin), d = mulMatT(this.basis, dir), h = this.half;
      let tmin = 0, tmax = maxDist;
      for (const axis of ['x', 'y', 'z']) {
        if (Math.abs(d[axis]) < 1e-9) {
          if (o[axis] < -h[axis] || o[axis] > h[axis]) return Infinity;
          continue;
        }
        let t1 = (-h[axis] - o[axis]) / d[axis], t2 = (h[axis] - o[axis]) / d[axis];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return Infinity;
      }
      return tmin;
    }
  }

  // Round 20 (Lab): a standing disc you cannot walk into, as tall as anything (a thicket's, a hedge's or a ridge's
  // in the Frontier: frontier.js barriers). Blocks bodies, arrows and sight, and the camera unless spec.cam is false.
  // spec = {pos: [x, y, z], r, cam}. The same calls as Block, so World keeps both in one list.
  class Pillar {
    constructor(spec) {
      this.spec = spec;
      this.r = spec.r;
      this.center = V.make(spec.pos[0], spec.pos[1] || 0, spec.pos[2]);
      this.half = V.make(spec.r * 0.75, 0, spec.r * 0.75);     // (World's broad phase: a circle of radius r round it)
      this.radius = Infinity;
    }
    sphereHit(p, radius) {
      const dx = p.x - this.center.x, dz = p.z - this.center.z, reach = this.r + radius;
      if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) return null;
      const d = Math.hypot(dx, dz);
      if (d >= reach) return null;
      if (d < 1e-6) return { depth: reach, normal: V.make(1, 0, 0) };
      return { depth: reach - d, normal: V.make(dx / d, 0, dz / d) };
    }
    rayHit(origin, dir, maxDist) {
      const ox = origin.x - this.center.x, oz = origin.z - this.center.z, c = ox * ox + oz * oz - this.r * this.r;
      if (c <= 0) return 0;
      const a = dir.x * dir.x + dir.z * dir.z;
      if (a < 1e-12) return Infinity;
      const b = ox * dir.x + oz * dir.z, disc = b * b - a * c;
      if (disc < 0 || b > 0) return Infinity;
      const t = (-b - Math.sqrt(disc)) / a;
      return t <= maxDist ? t : Infinity;
    }
  }

  // Rolling ground outside the walls: a height grid, two triangles per cell with alternating
  // diagonals (the same triangles the Lab draws, from tools/asset_gen/environment.py).
  // spec = {x0, z0, cell, nx, nz, h: heights in metres, (nz+1) rows of (nx+1)}.
  class Ground {
    constructor(spec) {
      Object.assign(this, { x0: spec.x0, z0: spec.z0, cell: spec.cell, nx: spec.nx, nz: spec.nz });
      this.h = spec.h;
    }
    _v(i, j) { return V.make(this.x0 + i * this.cell, this.h[j * (this.nx + 1) + i], this.z0 + j * this.cell); }
    // {y, n} of the ground under (x, z), or null outside the grid.
    at(x, z) {
      const fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell;
      const i = Math.floor(fx), j = Math.floor(fz);
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return null;
      const u = fx - i, w = fz - j;
      const v00 = this._v(i, j), v10 = this._v(i + 1, j), v01 = this._v(i, j + 1), v11 = this._v(i + 1, j + 1);
      let a, b, c;
      if ((i + j) % 2 === 0) [a, b, c] = u <= w ? [v00, v01, v11] : [v00, v11, v10];
      else [a, b, c] = u + w <= 1 ? [v00, v01, v10] : [v10, v01, v11];
      const e1 = V.sub(b, a), e2 = V.sub(c, a);
      let n = V.norm(V.make(e1.y * e2.z - e1.z * e2.y, e1.z * e2.x - e1.x * e2.z, e1.x * e2.y - e1.y * e2.x));
      if (n.y < 0) n = V.scale(n, -1);
      const y = a.y - (n.x * (x - a.x) + n.z * (z - a.z)) / n.y;
      return { y, n };
    }
  }

  // Round 8 (Lab): several ground grids side by side (the home land and each area). They meet
  // edge to edge; a point uses the first grid it lies on.
  class GroundSet {
    constructor(specs) { this.grids = specs.map((s) => new Ground(s)); }
    at(x, z) {
      for (const g of this.grids) {
        const hit = g.at(x, z);
        if (hit) return hit;
      }
      return null;
    }
  }

  const GRID = 8;                    // metres per broad-phase cell (blocks are looked up by area)

  class World {
    constructor(blockSpecs = BLOCKS, groundSpec = null) {
      this.blocks = blockSpecs.map((s) => new Block(s));
      this.ground = Array.isArray(groundSpec) ? new GroundSet(groundSpec) : groundSpec ? new Ground(groundSpec) : null;
      this.characters = [];
      this.time = 0;
      this.combat = null;          // CombatWorld from combat.js, if combat is enabled
      // Broad phase: each block is listed in every grid cell its bounding circle touches.
      this.cells = new Map();
      this._stamp = 0;
      this.blocks.forEach((b) => this._index(b));
    }

    _cellsOf(b, fn) {
      const r = Math.hypot(b.half.x, b.half.y, b.half.z);
      for (let i = Math.floor((b.center.x - r) / GRID); i <= Math.floor((b.center.x + r) / GRID); i++) {
        for (let j = Math.floor((b.center.z - r) / GRID); j <= Math.floor((b.center.z + r) / GRID); j++) fn(i + ',' + j);
      }
    }
    _index(b) {
      b._stamp = 0;
      this._cellsOf(b, (key) => {
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(b);
      });
    }
    // Round 16 (Lab): blocks that come and go: what you build, a door that opens, a tree you fell.
    addBlock(spec) {
      const b = new Block(spec);
      this.blocks.push(b);
      this._index(b);
      return b;
    }
    addPillar(spec) {                        // (round 20: a barrier's disc, Pillar)
      const b = new Pillar(spec);
      this.blocks.push(b);
      this._index(b);
      return b;
    }
    removeBlock(b) {
      const i = this.blocks.indexOf(b);
      if (i < 0) return false;
      this.blocks.splice(i, 1);
      this._cellsOf(b, (key) => {
        const list = this.cells.get(key);
        const k = list ? list.indexOf(b) : -1;
        if (k >= 0) list.splice(k, 1);
      });
      return true;
    }

    // Round 17c (Lab): many at once (a piece of the Frontier going out of sight), one pass over the list.
    removeBlocks(list) {
      if (!list || !list.length) return 0;
      const gone = new Set(list), before = this.blocks.length;
      let w = 0;
      for (const b of this.blocks) if (!gone.has(b)) this.blocks[w++] = b;
      this.blocks.length = w;
      for (const b of gone) {
        this._cellsOf(b, (key) => {
          const cell = this.cells.get(key);
          const k = cell ? cell.indexOf(b) : -1;
          if (k >= 0) cell.splice(k, 1);
        });
      }
      return before - w;
    }

    // Blocks whose bounding circle may touch the square around (x, z) of half size r.
    nearbyBlocks(x, z, r) {
      const out = [];
      const stamp = ++this._stamp;
      for (let i = Math.floor((x - r) / GRID); i <= Math.floor((x + r) / GRID); i++) {
        for (let j = Math.floor((z - r) / GRID); j <= Math.floor((z + r) / GRID); j++) {
          const list = this.cells.get(i + ',' + j);
          if (!list) continue;
          for (const b of list) if (b._stamp !== stamp) { b._stamp = stamp; out.push(b); }
        }
      }
      return out;
    }

    // Blocks whose bounding circle may touch the rectangle x0..x1, z0..z1.
    blocksIn(x0, z0, x1, z1) {
      const out = [];
      const stamp = ++this._stamp;
      for (let i = Math.floor(x0 / GRID); i <= Math.floor(x1 / GRID); i++) {
        for (let j = Math.floor(z0 / GRID); j <= Math.floor(z1 / GRID); j++) {
          const list = this.cells.get(i + ',' + j);
          if (!list) continue;
          for (const b of list) if (b._stamp !== stamp) { b._stamp = stamp; out.push(b); }
        }
      }
      return out;
    }

    // Height of whatever is underfoot at (x, z): the ground grid (outside the walls), else 0.
    groundY(x, z) {
      const g = this.ground && this.ground.at(x, z);
      return g ? g.y : 0;
    }

    removeCharacter(ch) {
      const i = this.characters.indexOf(ch);
      if (i >= 0) this.characters.splice(i, 1);
    }

    // Capsule = spheres along the character's axis, from feet+r to head-r.
    _resolve(ch) {
      const r = ch.def.capsule_radius, h = ch.def.capsule_height;
      const near = this.nearbyBlocks(ch.position.x, ch.position.z, h + r + 1);
      const deepest = (block) => {
        let best = null;
        for (let i = 0; i <= 6; i++) {
          const y = r + (h - 2 * r) * (i / 6);
          const hit = block.sphereHit(V.make(ch.position.x, ch.position.y + y, ch.position.z), r);
          if (hit && (!best || hit.depth > best.depth)) best = hit;
        }
        return best && best.depth >= 1e-5 ? best : null;
      };
      for (let iter = 0; iter < 4; iter++) {
        let moved = false;
        if (this._groundHit(ch, r)) moved = true;
        // Lab, round 23: floors first, then walls. A floor made of several boxes side by side (the watchtower's
        // lookout floor, built floors) has box edges under your feet; met before the box you stand on lifted you
        // back up (after the floor snap), such an edge pushed you sideways like a wall.
        const later = [];
        for (const block of near) {
          const best = deepest(block);
          if (!best) continue;
          if (best.normal.y < FLOOR_NORMAL_Y) { later.push(block); continue; }
          moved = true;
          ch.position.y += Math.min(best.depth / best.normal.y, 0.5);
          ch._floorHit = true;
          if (ch.velocity.y < 0) ch.velocity.y = 0;
        }
        for (const block of later) {
          const best = deepest(block);
          if (!best) continue;
          moved = true;
          const n = best.normal;
          if (n.y >= FLOOR_NORMAL_Y) {
            // Walkable floor: lift straight up so slopes don't push the body sideways.
            ch.position.y += Math.min(best.depth / n.y, 0.5);
            ch._floorHit = true;
            if (ch.velocity.y < 0) ch.velocity.y = 0;
          } else if (n.y < -0.3) {
            // Ceiling or overhang: push out along the normal.
            ch.position = V.add(ch.position, V.scale(n, best.depth));
            const into = V.dot(ch.velocity, n);
            if (into < 0) ch.velocity = V.sub(ch.velocity, V.scale(n, into));
            ch._wallHit = true;
          } else {
            // Wall or too-steep slope: push out sideways only, so it can't be walked up
            // (Godot's floor_block_on_wall). Gravity still slides the body down it.
            const flat = V.norm(V.make(n.x, 0, n.z));
            const push = best.depth / Math.max(Math.hypot(n.x, n.z), 0.2);
            ch.position = V.add(ch.position, V.scale(flat, Math.min(push, 0.5)));
            const into = V.dot(ch.velocity, flat);
            if (into < 0) ch.velocity = V.sub(ch.velocity, V.scale(flat, into));
            ch._wallHit = true;
          }
        }
        if (!moved) break;
      }
    }

    // The ground grid against the lowest sphere of the capsule (like a block face).
    _groundHit(ch, r) {
      const g = this.ground && this.ground.at(ch.position.x, ch.position.z);
      if (!g) return false;
      const c = V.make(ch.position.x, ch.position.y + r, ch.position.z);
      const depth = r - ((c.y - g.y) * g.n.y);
      if (depth < 1e-5) return false;
      const n = g.n;
      if (n.y >= FLOOR_NORMAL_Y) {
        ch.position.y += Math.min(depth / n.y, 0.5);
        ch._floorHit = true;
        if (ch.velocity.y < 0) ch.velocity.y = 0;
      } else {
        const flat = V.norm(V.make(n.x, 0, n.z));
        ch.position = V.add(ch.position, V.scale(flat, Math.min(depth, 0.5)));
        ch.position.y = Math.max(ch.position.y, g.y - r * 0.5);
        const into = V.dot(ch.velocity, flat);
        if (into < 0) ch.velocity = V.sub(ch.velocity, V.scale(flat, into));
        ch._wallHit = true;
      }
      return true;
    }

    // Equivalent of CharacterBody3D.move_and_slide() for this arena.
    moveAndSlide(ch, dt) {
      const wasOnFloor = ch.onFloor;
      ch._floorHit = false;
      ch._wallHit = false;
      const steps = Math.max(1, Math.ceil(V.len(ch.velocity) * dt / MAX_SUBSTEP));
      for (let i = 0; i < steps; i++) {
        ch.position = V.add(ch.position, V.scale(ch.velocity, dt / steps));
        this._resolve(ch);
      }
      if (!ch._floorHit && wasOnFloor && ch.velocity.y <= 0) {
        const saved = V.copy(ch.position);
        ch.position.y -= FLOOR_SNAP;
        this._resolve(ch);
        if (!ch._floorHit) ch.position = saved;
      }
      ch.onFloor = ch._floorHit;
      ch.onWall = ch._wallHit;
    }

    // Characters push each other apart (capsules seen from above).
    separateCharacters() {
      // (Lab, round 17c: only the awake ones: hundreds rest far off, and resting ones are skipped below anyway)
      const list = this.characters.filter((c) => !c.asleep && !c.ghost);
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          if (a.asleep || b.asleep || a.ghost || b.ghost) continue;      // ghost: a boss under the ground or in the air (Lab, bossfight.js)
          if (Math.abs(b.position.x - a.position.x) > 3 || Math.abs(b.position.z - a.position.z) > 3) continue;
          if ((a.combat && a.combat.dead) || (b.combat && b.combat.dead)) continue;
          if (Math.abs(a.position.y - b.position.y) > 1.6) continue;
          const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
          const d = Math.hypot(dx, dz), min = a.def.capsule_radius + b.def.capsule_radius;
          if (d >= min || d < 1e-6) continue;
          const push = (min - d) / 2, nx = dx / d, nz = dz / d;
          a.position.x -= nx * push; a.position.z -= nz * push;
          b.position.x += nx * push; b.position.z += nz * push;
        }
      }
    }

    // Distance along a ray to the nearest block. The camera's spring arm passes forCamera, which
    // ignores thin things marked cam: false (tree trunks, posts, fences) so the view doesn't jump.
    raycast(origin, dir, maxDist, forCamera = false) {
      let best = maxDist;
      // Broad phase (Lab optimisation, same results): only blocks listed in the grid cells under the
      // ray's path. Very long rays still test every block.
      let list = this.blocks;
      if (Number.isFinite(maxDist)) {
        const ex = origin.x + dir.x * maxDist, ez = origin.z + dir.z * maxDist;
        const nx = Math.abs(Math.floor(ex / GRID) - Math.floor(origin.x / GRID)) + 1, nz = Math.abs(Math.floor(ez / GRID) - Math.floor(origin.z / GRID)) + 1;
        if (nx * nz <= 49) list = this.blocksIn(Math.min(origin.x, ex), Math.min(origin.z, ez), Math.max(origin.x, ex), Math.max(origin.z, ez));
      }
      for (const block of list) {
        if (forCamera && block.spec.cam === false) continue;
        best = Math.min(best, block.rayHit(origin, dir, best));
      }
      // hills: step along the ray and stop where it dips under the ground
      if (this.ground) {
        const step = 0.5;
        for (let t = step; t < best; t += step) {
          const x = origin.x + dir.x * t, z = origin.z + dir.z * t;
          const g = this.ground.at(x, z);
          if (g && origin.y + dir.y * t < g.y + 0.05) { best = Math.max(0, t - step * 0.5); break; }
        }
      }
      return best;
    }

    // True when a small sphere at p touches a block or the ground (arrows, bolts, fireballs).
    sphereBlocked(p, radius) {
      if (this.ground) {
        const g = this.ground.at(p.x, p.z);
        if (g && p.y - radius < g.y) return true;
      }
      for (const block of this.nearbyBlocks(p.x, p.z, radius + 1)) if (block.sphereHit(p, radius)) return true;
      return false;
    }

    step(dt) {
      this.time += dt;
      // `asleep`: Lab optimisation: creatures far from the player stand still and skip physics.
      for (const ch of this.characters.slice()) if (!ch.asleep) ch.physicsProcess(dt, this);
      this.separateCharacters();
      if (this.combat) this.combat.step(dt);
    }
  }

  // ------------------------------------------------------------- character (game_character.gd)

  const STATE = { IDLE: 'idle', MOVE: 'move', SPRINT: 'sprint', AIR: 'air', DASH: 'dash' };
  const HARD_LANDING_SPEED = 12.0;

  class GameCharacter {
    constructor(def, position, controller = null) {
      this.def = Object.assign({}, def);          // own copy, like CharacterHandler.spawn()
      this.position = V.make(...position);
      this.velocity = V.make();
      this.controller = controller;
      this.state = STATE.IDLE;
      this.onFloor = false;
      this.onWall = false;
      this.facingYaw = 0;                          // Visual.rotation.y; model faces +Z
      this.events = [];                            // 'jump', 'dash', 'land:<speed>' for the renderer
      this._moveDirection = V.make();
      this._sprintHeld = false;
      this._jumpHeld = false;
      this._jumpBufferLeft = 0;
      this._coyoteLeft = 0;
      this._dashRequested = false;
      this._dashTimeLeft = 0;
      this._dashCooldownLeft = 0;
      this._dashDirection = V.make(0, 0, 1);
      this._airDashUsed = false;
      this._wasOnFloor = false;
      this._fallSpeed = 0;
      this._faceDirection = null;                  // set by combat each frame to face a target
      this._knockLeft = 0;
      this._knockVelocity = V.make();
      this._dashSpeed = 0;                         // 0 = use def.dash_speed
      this.combat = null;                          // Combatant (combat.js) when the character can fight
      this.drift = null;                           // Lab: a pull this frame (bossfight.js), m/s
    }

    setMoveInput(direction, sprint) {
      this._moveDirection = V.limit(V.make(direction.x, 0, direction.z), 1);
      this._sprintHeld = sprint;
    }
    setJumpHeld(held) { this._jumpHeld = held; }
    requestJump() { this._jumpBufferLeft = this.def.jump_buffer_time; }
    requestDash() { this._dashRequested = true; }
    // Turn toward this direction this frame (combat: face the target while attacking).
    setFaceDirection(dir) { this._faceDirection = dir ? V.make(dir.x, 0, dir.z) : null; }
    // Shoved `distance` metres along `dir` over a quarter second; input is ignored meanwhile.
    applyKnockback(dir, distance) {
      const flat = V.norm(V.make(dir.x, 0, dir.z));
      this._knockLeft = 0.25;
      this._knockVelocity = V.scale(flat, distance / 0.25);
    }
    // A dash with its own speed and length (the spear's Lunge). Ignores the dash cooldown.
    forceDash(dir, speed, duration) {
      this._dashDirection = V.norm(V.make(dir.x, 0, dir.z));
      this._dashTimeLeft = duration;
      this._dashSpeed = speed;
      this.events.push('dash');
    }
    isInputLocked() { return this._knockLeft > 0 || (this.combat !== null && this.combat.isDisabled()); }

    getHorizontalSpeed() { return Math.hypot(this.velocity.x, this.velocity.z); }
    getFacingDirection() { return V.make(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw)); }
    getDashCooldownLeft() { return this._dashCooldownLeft; }

    physicsProcess(dt, world) {
      if (this.controller) this.controller.updateIntent(this, dt);
      if (this.isInputLocked()) {
        this._moveDirection = V.make();
        this._sprintHeld = false;
        this._jumpBufferLeft = 0;
        this._dashRequested = false;
        this._faceDirection = null;
      }
      const onFloor = this.onFloor;
      this._tickTimers(dt, onFloor);
      if (this._knockLeft > 0) {
        this._knockLeft -= dt;
        this.velocity.x = this._knockVelocity.x;
        this.velocity.z = this._knockVelocity.z;
        this._applyGravity(dt, onFloor);
      } else if (this._dashTimeLeft > 0) {
        this._processDash(dt);
      } else {
        this._applyGravity(dt, onFloor);
        this._tryJump(onFloor);
        this._applyHorizontalMovement(dt, onFloor);
        this._tryStartDash(onFloor);
      }
      if (!onFloor) this._fallSpeed = Math.max(this._fallSpeed, -this.velocity.y);
      // Lab (2026-10-26): a boss's pull drags you (`drift`, m/s, set each frame it pulls) on top of
      // your own movement; you can still run against it.
      const drift = this.drift;
      this.drift = null;
      if (drift) { this.velocity.x += drift.x; this.velocity.z += drift.z; }
      world.moveAndSlide(this, dt);
      if (drift) { this.velocity.x -= drift.x; this.velocity.z -= drift.z; }
      this._updateFacing(dt);
      this._checkLanding();
      this._updateState();
    }

    _tickTimers(dt, onFloor) {
      this._jumpBufferLeft = Math.max(this._jumpBufferLeft - dt, 0);
      this._dashCooldownLeft = Math.max(this._dashCooldownLeft - dt, 0);
      if (onFloor) {
        this._coyoteLeft = this.def.coyote_time;
        this._airDashUsed = false;
      } else {
        this._coyoteLeft = Math.max(this._coyoteLeft - dt, 0);
      }
    }

    _applyGravity(dt, onFloor) {
      if (onFloor && this.velocity.y <= 0) return;
      let gravity = PROJECT_GRAVITY * this.def.gravity_scale;
      if (this.velocity.y < 0) gravity *= this.def.fall_gravity_multiplier;
      else if (!this._jumpHeld) gravity *= this.def.jump_cut_multiplier;
      this.velocity.y = Math.max(this.velocity.y - gravity * dt, -this.def.max_fall_speed);
    }

    _tryJump(onFloor) {
      if (this._jumpBufferLeft <= 0) return;
      if (!onFloor && this._coyoteLeft <= 0) return;
      this.velocity.y = this.def.jump_velocity;
      this._jumpBufferLeft = 0;
      this._coyoteLeft = 0;
      this.events.push('jump');
    }

    _applyHorizontalMovement(dt, onFloor) {
      // speedScale: Lab only for now (a Swiftwind Brew sets it to 1.25 while it works).
      const topSpeed = (this._sprintHeld ? this.def.sprint_speed : this.def.move_speed) * (this.speedScale || 1);
      const target = V.scale(this._moveDirection, topSpeed);
      let rate = V.len(target) > 0.01 ? this.def.acceleration : this.def.deceleration;
      if (!onFloor) rate *= this.def.air_control;
      const current = V.moveToward(V.make(this.velocity.x, 0, this.velocity.z), target, rate * dt);
      this.velocity.x = current.x;
      this.velocity.z = current.z;
    }

    _tryStartDash(onFloor) {
      if (!this._dashRequested) return;
      this._dashRequested = false;
      if (this._dashCooldownLeft > 0) return;
      if (!onFloor && (this._airDashUsed || !this.def.air_dash)) return;
      this._dashDirection = V.len(this._moveDirection) > 0.1
        ? V.norm(this._moveDirection) : this.getFacingDirection();
      this._dashTimeLeft = this.def.dash_duration;
      this._dashCooldownLeft = this.def.dash_cooldown;
      if (!onFloor) this._airDashUsed = true;
      this.events.push('dash');
    }

    _processDash(dt) {
      this._dashTimeLeft -= dt;
      this.velocity = V.scale(this._dashDirection, this._dashSpeed || this.def.dash_speed);
      if (this._dashTimeLeft <= 0) {
        this._dashTimeLeft = 0;
        this._dashSpeed = 0;
        this.velocity = V.scale(this._dashDirection, this.def.sprint_speed);
      }
    }

    _updateFacing(dt) {
      let look = this._dashTimeLeft > 0 ? this._dashDirection : this._moveDirection;
      if (this._dashTimeLeft <= 0 && this._faceDirection && V.len(this._faceDirection) > 0.01) look = this._faceDirection;
      this._faceDirection = null;
      if (V.len(look) < 0.01) return;
      const target = Math.atan2(look.x, look.z);
      this.facingYaw = lerpAngle(this.facingYaw, target, 1 - Math.exp(-this.def.turn_speed * dt));
    }

    _checkLanding() {
      if (this.onFloor && !this._wasOnFloor) {
        this.events.push('land:' + this._fallSpeed.toFixed(2));
        if (this._fallSpeed > HARD_LANDING_SPEED) this.events.push('land_hard');
        this._fallSpeed = 0;
      }
      this._wasOnFloor = this.onFloor;
    }

    _updateState() {
      if (this._dashTimeLeft > 0) this.state = STATE.DASH;
      else if (!this.onFloor) this.state = STATE.AIR;
      else {
        const speed = this.getHorizontalSpeed();
        if (speed < 0.25) this.state = STATE.IDLE;
        else if (this._sprintHeld && speed > this.def.move_speed + 0.5) this.state = STATE.SPRINT;
        else this.state = STATE.MOVE;
      }
    }
  }

  // ------------------------------------------------------------- controllers

  class ScriptedController {
    constructor() { this.direction = V.make(); this.sprint = false; this.holdJump = true; }
    updateIntent(ch) { ch.setMoveInput(this.direction, this.sprint); ch.setJumpHeld(this.holdJump); }
  }

  // wander_controller.gd
  class WanderController {
    constructor(random = Math.random) {
      this.radius = 5; this.minPause = 1.5; this.maxPause = 4; this.strollSpeed = 0.45;
      this.giveUpAfter = 6; this.random = random;
      this.home = null; this._target = null; this._pauseLeft = 0; this._walkTime = 0;
    }
    _range(a, b) { return a + (b - a) * this.random(); }
    updateIntent(ch, dt) {
      if (!this.home) { this.home = V.copy(ch.position); this._pauseLeft = this._range(this.minPause, this.maxPause); }
      if (this._pauseLeft > 0) {
        this._pauseLeft -= dt;
        ch.setMoveInput(V.make(), false);
        if (this._pauseLeft <= 0) {
          const angle = this.random() * Math.PI * 2, dist = this._range(this.radius * 0.3, this.radius);
          this._target = V.add(this.home, V.make(Math.cos(angle) * dist, 0, Math.sin(angle) * dist));
          this._walkTime = 0;
        }
        return;
      }
      this._walkTime += dt;
      const to = V.sub(this._target, ch.position); to.y = 0;
      if (V.len(to) < 0.4 || this._walkTime > this.giveUpAfter) {
        this._pauseLeft = this._range(this.minPause, this.maxPause);
        ch.setMoveInput(V.make(), false);
        return;
      }
      ch.setMoveInput(V.scale(V.norm(to), this.strollSpeed), false);
    }
  }

  // Animation lives in anim.js (loaded after this file; it adds CharacterAnimator and the poses to
  // this module).

  // ------------------------------------------------------------- camera (camera_rig.gd)

  class CameraRig {
    constructor() {
      this.heightOffset = 1.45; this.distance = 4.5; this.followSharpness = 16;
      this.minPitch = -65 * DEG; this.maxPitch = 35 * DEG;
      this.yaw = 0; this.pitch = -15 * DEG;
      this.pivot = V.make(); this.armLength = this.distance; this.target = null;
    }
    setTarget(ch) { this.target = ch; this.pivot = V.add(ch.position, V.make(0, this.heightOffset, 0)); }
    addLookInput(dx, dy) {
      this.yaw -= dx;
      this.pitch = clamp(this.pitch - dy, this.minPitch, this.maxPitch);
    }
    // Follow camera (Lab setting, port later): while the character moves, swing round behind it.
    // Not while it stands still, and not when it walks back toward the camera (no spinning round).
    followBehind(facingYaw, speed, dt) {
      if (speed < 0.6) return;
      let d = facingYaw + Math.PI - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > 2.3) return;
      this.yaw += d * Math.min(1, dt * 2.4 * Math.min(1, speed / 5));
    }
    // Direction from pivot to camera: Ry(yaw) * Rx(pitch) * (0, 0, 1).
    armDirection() {
      const y = -Math.sin(this.pitch), z = Math.cos(this.pitch);
      return V.make(z * Math.sin(this.yaw), y, z * Math.cos(this.yaw));
    }
    // Camera-relative movement: Basis(UP, yaw) * (input.x, 0, input.y)
    moveDirection(inputX, inputY) {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      return V.make(inputX * c + inputY * s, 0, -inputX * s + inputY * c);
    }
    update(dt, world) {
      if (this.target) {
        const goal = V.add(this.target.position, V.make(0, this.heightOffset, 0));
        this.pivot = V.add(this.pivot, V.scale(V.sub(goal, this.pivot), 1 - Math.exp(-this.followSharpness * dt)));
      }
      const dir = this.armDirection();
      const hit = world ? world.raycast(this.pivot, dir, this.distance + 0.2, true) : Infinity;
      this.armLength = Math.max(0.4, Math.min(this.distance, hit - 0.2));
      return V.add(this.pivot, V.scale(dir, this.armLength));
    }
  }

  const api = {
    V, DEG, PROJECT_GRAVITY, STATE, DEFINITIONS, DEFINITION_DEFAULTS, TUNABLES, COLORS, BLOCKS,
    PLAYER_START, NPCS, FALL_RESET_Y, RACE_CAPSULES, applyRace,
    World, Block, Ground, GroundSet, GameCharacter, ScriptedController, WanderController, CameraRig,
    jumpHeight: (def) => def.jump_velocity * def.jump_velocity / (2 * PROJECT_GRAVITY * def.gravity_scale),
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
