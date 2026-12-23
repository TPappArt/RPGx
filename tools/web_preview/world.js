// RPGx Lab: the world beyond the home land (round 8, Lab only so far). Round 17b: the world is the
// Frontier (lab_frontier.py); its twelve regions are the areas here.
//
// Owner, round 8: "using this let's generate areas on each side of the map, left, right, north,
// south, each with a dungeon or 2 and a ruin or city. A bigger map where you can track locations."
//
// What is where comes from combat_data.json "world" (tools/asset_gen/make_world.py: the areas,
// their places, people, bandit camps, creature pockets, chests). This file holds the rules:
//   areaAt(x, z), placeAt(x, z)   which area and which place a point is in (minimap, toasts)
//   Atlas                         the places you have found, and the one you track (saved per slot);
//                                 update(pos) finds places as you come near them
//   Camps                         bandit camps out in the open: their bandits are only in the world
//                                 while you are near (90 m), wake together when you walk into the camp,
//                                 and come back a while after they fall (when you are away)
//                                 (round 13: some camps have a leader, an elite: C.makeElite)
//   WorldBosses                   (round 13) one big boss in each area, out in the open in its clearing:
//                                 in the world while you are near, a boss fight (bossfight.js) when you
//                                 walk in or hit it, back RESPAWN seconds after it falls
//   targetOf(quest, stage, ...)   where a quest wants you to go: the place, the dungeon's way in,
//                                 the nearest camp or pocket of what it asks for, or back to the giver
//   STONES, stoneNear, travelBlock, arrival   (round 15c) fast travel: the waystones (make_world.py,
//                                 lab_waystones.py); touch one and the Atlas remembers it (saved per
//                                 slot); from any stone you travel to any you have touched, not in a
//                                 fight or a dungeon
// No rendering here: run `node tools/web_preview/test_world.js`.
(function (root) {
  'use strict';
  const S = root.RPGxSim || require('./sim.js');
  const C = root.RPGxCombat || require('./combat.js');
  const B = root.RPGxBosses || require('./bossfight.js');
  const { V } = S;
  const DATA = C.DATA;
  const W = DATA.world || { areas: [], places: [], home: [], npcs: [], camps: [], pockets: [], chests: [], traders: {}, givers: {} };
  const AREAS = W.areas || [];
  const PLACES = (W.home || []).concat(W.places || []);
  const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
  // round 15c (owner: "lets implement fast travel too"): the waystones
  const STONES = W.waystones || [];
  const STONE_BY_ID = new Map(STONES.map((s) => [s.id, s]));
  const STONE_REACH = 2.8;                 // how near you must be to touch one (G)
  const ARRIVE = 2.6;                      // you arrive this far in front of a stone, facing away from it
  const flat = (a, x, z) => Math.hypot(a.x - x, a.z - z);

  // Round 17b: the areas are the Frontier's twelve regions; which one a point is in comes from their map
  // (every 25 m: W.frontier.segs, lab_frontier.py), not from rectangles.
  const SEGS = (() => {
    const g = W.frontier && W.frontier.segs;
    if (!g) return null;
    const d = typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(g.d, 'base64')) : Uint8Array.from(atob(g.d), (c) => c.charCodeAt(0));
    const bySeg = new Map(AREAS.filter((a) => typeof a.seg === 'number').map((a) => [a.seg, a]));
    return Object.assign({}, g, { d, bySeg });
  })();
  function areaAt(x, z) {
    if (SEGS) {
      const i = Math.round((x - SEGS.x0) / SEGS.cell), j = Math.round((z - SEGS.z0) / SEGS.cell);
      if (i < 0 || j < 0 || i > SEGS.nx || j > SEGS.nz) return null;
      return SEGS.bySeg.get(SEGS.d[j * (SEGS.nx + 1) + i]) || null;
    }
    for (const a of AREAS) {
      const [x0, x1, z0, z1] = a.rect;
      if (x > x0 && x < x1 && z > z0 && z < z1) return a;
    }
    return null;
  }
  // The place a point is in (within its radius; the smallest wins), or null.
  function placeAt(x, z, pad = 0) {
    let best = null;
    for (const p of PLACES) {
      const d = Math.hypot(x - p.pos[0], z - p.pos[1]);
      if (d < p.r + pad && (!best || p.r < best.r)) best = p;
    }
    return best;
  }
  const place = (id) => BY_ID.get(id) || null;

  // ------------------------------------------------------------- found places and tracking

  // Round 30 (owner, 2026-12-01: "put fog of war on the map, just let it peak through the map a bit without any points"):
  // the Frontier in FOG.cell m squares; a square is seen once you have been within FOG.see m of it. The world map covers
  // the rest in a fog (app.js) and shows no marks under it. Saved with the atlas, one bit a square.
  const FOG = (() => {
    const sg = (W.frontier || {}).segs;
    if (!sg) return null;
    const cell = 32, w = sg.nx * sg.cell, h = sg.nz * sg.cell;
    return { x0: sg.x0, z0: sg.z0, cell, nx: Math.ceil(w / cell), nz: Math.ceil(h / cell), see: 140 };
  })();
  const b64of = (bytes) => { let s = ''; for (const v of bytes) s += String.fromCharCode(v); return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64'); };
  const bytesOfB64 = (str) => { const s = typeof atob === 'function' ? atob(str) : Buffer.from(str, 'base64').toString('binary'); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };

  class Atlas {
    constructor() {
      this.found = new Set(PLACES.filter((p) => p.known).map((p) => p.id));
      // waystones you have touched (the dig camp's from the start)
      this.stones = new Set(STONES.filter((s) => s.known).map((s) => s.id));
      this.tracked = null;              // a place id, or 'quest:<id>' to follow a quest's goal
      this.area = null;                 // the area you are in (id) or null in the home land
      this.areas = new Set();           // areas you have been to (the world map veils the others)
      this.near = [];                   // ids of the places you are at right now (within their finding distance)
      this.events = [];                 // {type: 'atlas', what: 'found' | 'area', place?, area?}
      this._t = 0;
      // round 30: the fog of war: the squares you have seen (a new game sees round the places it knows)
      this.fog = FOG ? new Uint8Array(Math.ceil((FOG.nx * FOG.nz) / 8)) : null;
      this.fogRev = 0;                  // goes up whenever more is seen (the map redraws its fog)
      for (const p of PLACES) if (this.found.has(p.id)) this.reveal(p.pos[0], p.pos[1], Math.max(FOG ? FOG.see : 0, (p.discover || 0) * 1.5));
    }

    // round 30: see the squares within r m of (x, z); true if any was new
    reveal(x, z, r = FOG ? FOG.see : 0) {
      if (!this.fog) return false;
      const c = FOG.cell, i0 = Math.max(0, Math.floor((x - r - FOG.x0) / c)), i1 = Math.min(FOG.nx - 1, Math.floor((x + r - FOG.x0) / c));
      const j0 = Math.max(0, Math.floor((z - r - FOG.z0) / c)), j1 = Math.min(FOG.nz - 1, Math.floor((z + r - FOG.z0) / c));
      let fresh = false;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (Math.hypot(FOG.x0 + (i + 0.5) * c - x, FOG.z0 + (j + 0.5) * c - z) > r + c * 0.5) continue;
          const k = j * FOG.nx + i;
          if (this.fog[k >> 3] & (1 << (k & 7))) continue;
          this.fog[k >> 3] |= 1 << (k & 7);
          fresh = true;
        }
      }
      if (fresh) this.fogRev++;
      return fresh;
    }
    // round 30: has the square at (x, z) been seen? (anywhere off the Frontier's grid: yes)
    seen(x, z) {
      if (!this.fog) return true;
      const i = Math.floor((x - FOG.x0) / FOG.cell), j = Math.floor((z - FOG.z0) / FOG.cell);
      if (i < 0 || j < 0 || i >= FOG.nx || j >= FOG.nz) return true;
      const k = j * FOG.nx + i;
      return !!(this.fog[k >> 3] & (1 << (k & 7)));
    }
    // round 30: how much of the Frontier you have seen (0..1)
    seenShare() {
      if (!this.fog) return 1;
      let n = 0;
      for (let k = 0; k < FOG.nx * FOG.nz; k++) if (this.fog[k >> 3] & (1 << (k & 7))) n++;
      return n / (FOG.nx * FOG.nz);
    }
    // round 30 (the Lab): see everything, or nothing but round the dig camp
    clearFog(all) {
      if (!this.fog) return;
      this.fog.fill(all ? 255 : 0);
      if (!all) for (const p of PLACES) if (p.known) this.reveal(p.pos[0], p.pos[1], Math.max(FOG.see, (p.discover || 0) * 1.5));
      this.fogRev++;
    }

    // Call often (it checks four times a second): finds places as you come near and notes the area.
    update(pos, dt = 0.25) {
      this._t -= dt;
      if (this._t > 0) return;
      this._t = 0.25;
      this.near = [];
      this.reveal(pos.x, pos.z);                      // (round 30: the fog clears round you)
      for (const p of PLACES) {
        if (Math.hypot(pos.x - p.pos[0], pos.z - p.pos[1]) >= (p.discover || p.r + 18)) continue;
        this.near.push(p.id);
        if (this.found.has(p.id)) continue;
        this.found.add(p.id);
        this.events.push({ type: 'atlas', what: 'found', place: p });
      }
      const a = areaAt(pos.x, pos.z);
      const id = a ? a.id : null;
      if (id) this.areas.add(id);
      if (id !== this.area) {
        this.area = id;
        this.events.push({ type: 'atlas', what: 'area', area: a });
      }
    }

    has(id) { return this.found.has(id); }
    // Touch a waystone: true if it is new to you.
    touchStone(id) {
      if (!STONE_BY_ID.has(id) || this.stones.has(id)) return false;
      this.stones.add(id);
      this.events.push({ type: 'atlas', what: 'stone', stone: STONE_BY_ID.get(id) });
      return true;
    }
    knowsStone(id) { return this.stones.has(id); }
    // The stones you can travel to from `from` (a stone id): every one you have touched but that one.
    destinations(from) { return STONES.filter((s) => this.stones.has(s.id) && s.id !== from); }
    track(id) { this.tracked = id || null; }
    isTracked(id) { return this.tracked === id; }

    save() { return { found: [...this.found], areas: [...this.areas], tracked: this.tracked, stones: [...this.stones], fog: this.fog ? b64of(this.fog) : undefined }; }

    static load(saved) {
      const a = new Atlas();
      if (!saved || typeof saved !== 'object') return a;
      for (const id of Array.isArray(saved.found) ? saved.found : []) if (BY_ID.has(id)) a.found.add(id);
      for (const id of Array.isArray(saved.areas) ? saved.areas : []) if (AREAS.some((x) => x.id === id)) a.areas.add(id);
      const t = saved.tracked;
      if (typeof t === 'string' && (BY_ID.has(t) || t.startsWith('quest:') || t.startsWith('giver:') || (t.startsWith('ws:') && STONE_BY_ID.has(t.slice(3))))) a.tracked = t;
      for (const id of Array.isArray(saved.stones) ? saved.stones : []) if (STONE_BY_ID.has(id)) a.stones.add(id);
      // round 30: the fog as saved; a save from before it sees round every place found and every stone touched
      let fog = null;
      try { fog = typeof saved.fog === 'string' && a.fog ? bytesOfB64(saved.fog) : null; } catch (e) { fog = null; }
      if (fog && fog.length === a.fog.length) a.fog.set(fog);
      else if (a.fog) {
        for (const p of PLACES) if (a.found.has(p.id)) a.reveal(p.pos[0], p.pos[1], Math.max(FOG.see, (p.discover || 0) * 1.5));
        for (const s of STONES) if (a.stones.has(s.id)) a.reveal(s.pos[0], s.pos[1], FOG.see);
      }
      return a;
    }
  }

  // ------------------------------------------------------------- bandit camps out in the open

  // (round 14b, owner: "slower respawn time but exists": a fallen bandit's place fills after RESPAWN s, was 180;
  // round 22, owner 2026-11-29: "respawn faster a bit": 280 s, was 420)
  const NEAR = 90, FAR = 130, RESPAWN = 280, RESPAWN_AWAY = 50, WAKE = 11;

  class Camps {
    constructor(cw, specs = W.camps || []) {
      this.cw = cw;
      this.camps = specs.map((spec) => ({
        spec, members: [], present: false, awake: false,
        slots: spec.members.map((m) => ({ id: m.id, pos: m.pos, yaw: m.yaw, elite: !!m.elite, chief: m.chief || null, member: null, respawnAt: 0 })),
      }));
      this.events = [];                 // {type: 'camp', what: 'wake' | 'cleared', camp}
      cw.encounters.push(this);
    }

    _spawn(camp, slot) {
      const c = this.cw.spawn(slot.id, slot.pos, { yaw: slot.yaw, leash: 22, despawn: true, group: camp.members, level: camp.spec.level });
      if (slot.elite) C.makeElite(c);
      if (slot.chief) C.makeChief(c, slot.chief);                       // (round 20: a bandit hold's warlord)
      c.camp = camp;
      slot.member = c;
      camp.members.push(c);
    }

    // Every physics step (CombatWorld runs encounters).
    update() {
      const p = this.cw.player, now = this.cw.time;
      const pp = p ? p.ch.position : null;
      for (const camp of this.camps) {
        const at = camp.spec.pos, d = pp ? Math.hypot(pp.x - at[0], pp.z - at[2]) : Infinity;
        for (const slot of camp.slots) {
          const m = slot.member;
          if (m && m.dead && !slot.respawnAt) slot.respawnAt = now + RESPAWN;
        }
        if (!camp.present && d < NEAR) {
          camp.present = true;
          for (const slot of camp.slots) if (!slot.member || (slot.respawnAt && now >= slot.respawnAt)) this._fill(camp, slot);
        } else if (camp.present && d > FAR && camp.members.every((m) => m.dead || m.state !== 'hostile')) {
          camp.present = false;                       // out of sight: take the living ones out (they keep their places)
          camp.awake = false;
          for (const slot of camp.slots) {
            const m = slot.member;
            if (m && !m.dead && this.cw.combatants.indexOf(m) >= 0) { this.cw.remove(m); slot.member = null; }
          }
          camp.members.length = 0;
          for (const slot of camp.slots) if (slot.member) camp.members.push(slot.member);
        } else if (camp.present) {
          for (const slot of camp.slots) if (slot.respawnAt && now >= slot.respawnAt && d > RESPAWN_AWAY) this._fill(camp, slot);
        }
        // walk into the camp and they all get up (a bandit on its own: when you come closer, round 9)
        const living = camp.members.filter((m) => !m.dead), wake = camp.spec.wake || WAKE;
        if (camp.present && !camp.awake && living.length && d < wake && p && !p.dead) {
          camp.awake = true;
          for (const m of living) if (m.state === 'neutral') this.cw.becomeHostile(m, p);
          this.events.push({ type: 'camp', what: 'wake', camp });
        } else if (camp.awake && d > wake + 14 && living.every((m) => m.state !== 'hostile')) {
          camp.awake = false;
        }
      }
    }

    _fill(camp, slot) {
      const old = slot.member;
      if (old) {
        const i = camp.members.indexOf(old);
        if (i >= 0) camp.members.splice(i, 1);
        if (this.cw.combatants.indexOf(old) >= 0) this.cw.remove(old);
      }
      slot.respawnAt = 0;
      this._spawn(camp, slot);
    }

    // Where the camps of a faction are (for quest tracking): [{x, z}].
    of(faction) { return this.camps.filter((c) => c.spec.faction === faction && !c.spec.lone).map((c) => ({ x: c.spec.pos[0], z: c.spec.pos[2] })); }
  }

  // ------------------------------------------------------------- world bosses (round 13)

  // Owner, 2026-10-26: "even add a few world bosses". Each area's boss (combat_data.json "world"
  // "world_bosses": where; "bosses": how it fights, bosses_data.py) waits in its clearing. It is only in
  // the world while you are within NEAR m (or fighting it); it wakes when you walk into its clearing
  // (the Hollow King only when you hit it); leave the clearing for a few seconds and it goes back and
  // heals (bossfight.js); fallen, it is back `respawn` s later, once you are away.
  const BOSS_NEAR = 140, BOSS_FAR = 170;
  class WorldBosses {
    constructor(cw, specs = W.world_bosses || []) {
      this.cw = cw;
      const R = DATA.world_bosses || {};
      this.respawn = R.respawn || 600;
      // (round 17: a Frontier boss is a copy of one of today's (`base`) at its region's `level`)
      this.spots = specs.filter((s) => B.BOSSES[s.base || s.id]).map((spec) => {
        const lv = spec.level || B.BOSSES[spec.base || spec.id].level;
        const host = { cw, spec: { origin: [0, 0, 0], levels: [lv - 4, lv] },
          groundY: (x, z) => cw.world.groundY(x, z) };
        // (round 25: `high`: it stands up on a floor (a castle keep's top), so it only sees you, and its helpers only come,
        // on that floor)
        const room = { spec: { r: spec.r, pillars: [], kind: 'clearing', high: !!spec.high }, centre: V.make(spec.pos[0], spec.pos[1], spec.pos[2]), index: -1, members: [] };
        return { spec, host, room, fight: null, downAt: 0 };
      });
      this.events = [];                 // {type: 'world_boss', what: 'down', id, line}
      // (round 23) whether a spot's boss may be in the world now: the page says no to a quest's boss (`quest`) unless
      // that quest is under way
      this.allow = null;
      cw.encounters.push(this);
    }

    get fights() { return this.spots.map((s) => s.fight).filter(Boolean); }
    at(id) { return this.spots.find((s) => s.spec.id === id) || null; }

    // Every physics step (CombatWorld runs encounters).
    update(dt) {
      const p = this.cw.player, now = this.cw.time;
      const pp = p ? p.ch.position : null;
      for (const s of this.spots) {
        const d = pp ? Math.hypot(pp.x - s.spec.pos[0], pp.z - s.spec.pos[2]) : Infinity;
        const f = s.fight;
        if (!f) {
          if (this.allow && !this.allow(s.spec)) continue;
          if (d < BOSS_NEAR && (!s.downAt || (now >= s.downAt + this.respawn && d > s.spec.r + 40))) this._spawn(s);
          continue;
        }
        f.update(dt || 1 / 60);
        for (const ev of f.events) {
          if (ev.what === 'down') { s.downAt = now; this.events.push({ type: 'world_boss', what: 'down', id: s.spec.id, line: ev.line }); }
        }
        f.events.length = 0;
        // out of sight and not fighting (or fallen and its body gone): out of the world
        const boss = f.boss;
        if (d > BOSS_FAR && (!boss || boss.dead || boss.state !== 'hostile')) {
          if (!boss || !boss.dead) f.clear(); else for (const b of f.brood.concat(f.pylons)) if (this.cw.combatants.indexOf(b) >= 0) this.cw.remove(b);
          s.fight = null;
        }
      }
    }

    _spawn(s) {
      const B0 = B.BOSSES[s.spec.base || s.spec.id];
      s.fight = new B.BossFight(s.host, s.room, s.spec.base || s.spec.id, s.spec.level || B0.level);
      s.fight.spawn([s.spec.pos[0], s.spec.pos[1], s.spec.pos[2]], s.spec.yaw || 0);
      s.downAt = 0;
    }

    // Round 46: out of the world now, fighting or not (another game begins, or is loaded).
    drop(id) {
      for (const s of this.spots) {
        if ((id && s.spec.id !== id) || !s.fight) continue;
        s.fight.clear(); s.fight = null;
      }
    }

    // For the save slot: when each fell (it stays down until its time is up).
    save() {
      const out = {};
      for (const s of this.spots) if (s.downAt) out[s.spec.id] = Math.max(0, Math.round(s.downAt + this.respawn - this.cw.time));
      return out;
    }
    load(saved) {
      if (!saved || typeof saved !== 'object') return;
      for (const s of this.spots) {
        const left = saved[s.spec.id];
        if (typeof left === 'number' && left > 0) s.downAt = this.cw.time - this.respawn + left;
      }
    }
  }

  // ------------------------------------------------------------- where a quest wants you to go

  // {x, z, label} for a quest at its stage, or null. `giverAt(id)` gives a quest giver's position.
  // Round 18: where a 'find' quest's thing lies, or an 'escort' quest's person waits ({pos: [x, y, z], yaw, area, near}).
  const questSpot = (id) => (W.quest_spots || {})[id] || null;
  function targetOf(q, stage, from, giverAt, following = false) {
    if (!q) return null;
    if (stage === 'ready') {
      const who = q.turn_in || q.giver;            // a "talk" step: the person it sends you to
      const g = giverAt(who);
      return g ? { x: g.x, z: g.z, label: (W.givers[who] || {}).name || (DATA.quest_givers && DATA.quest_givers[who] || {}).name || 'The quest giver' } : null;
    }
    if (stage !== 'active') return null;
    const goal = q.goal;
    if (goal.kind === 'persuade') {                // (round 32: the one to talk round)
      const g = giverAt(goal.target);
      return g ? { x: g.x, z: g.z, label: (DATA.quest_givers && DATA.quest_givers[goal.target] || {}).name || 'them' } : null;
    }
    if (goal.kind === 'reach') {
      const p = place(goal.place);
      return p ? { x: p.pos[0], z: p.pos[1], label: p.name } : null;
    }
    // (round 23) a quest's own boss: where it waits
    if (goal.kind === 'arena') return { x: 40, z: 0, label: 'The arena' };     // (round 24: the arena, east of the dig camp)
    if (goal.kind === 'slay') {
      const b = (W.world_bosses || []).find((x) => x.id === goal.boss);
      return b ? { x: b.pos[0], z: b.pos[2], label: goal.label } : null;
    }
    if (goal.kind === 'clear') {
      const p = place(goal.dungeon);
      if (!p) return null;
      const m = p.mouth ? p.mouth.enter : [p.pos[0], 0, p.pos[1]];
      return { x: m[0], z: m[2], label: p.name };
    }
    // (round 18) a thing to find; someone to bring home (where they wait, then where they're going); things to bring
    // (round 36) defend, hold, chase, rescue: where it happens
    if (['defend', 'hold', 'chase', 'rescue'].includes(goal.kind)) {
      const sp = questSpot(goal.spot);
      return sp ? { x: sp.pos[0], z: sp.pos[2], label: goal.label } : null;
    }
    if (goal.kind === 'find' || (goal.kind === 'escort' && !following)) {
      const sp = questSpot(q.id || goal.spot);
      return sp ? { x: sp.pos[0], z: sp.pos[2], label: goal.kind === 'find' ? goal.item : goal.person.name } : null;
    }
    if (goal.kind === 'escort') {
      const p = place(goal.to);
      return p ? { x: p.pos[0], z: p.pos[1], label: p.name } : null;
    }
    if (goal.kind === 'bring') {
      let spots = [];
      if (goal.from && goal.from.node) spots = (W.nodes || []).filter((n) => n.kind === goal.from.node).map((n) => ({ x: n.pos[0], z: n.pos[1], area: n.area }));
      else if (goal.from && goal.from.species) spots = (W.pockets || []).filter((pk) => pk.species === goal.from.species).map((pk) => ({ x: pk.pos[0], z: pk.pos[2], area: pk.area }));
      if (!spots.length) return null;
      spots.sort((a, b) => flat(from, a.x, a.z) - flat(from, b.x, b.z));
      return { x: spots[0].x, z: spots[0].z, label: goal.label };
    }
    // defeat: the nearest camp of the faction, or pocket of the creature (in the quest's area first)
    let spots = [];
    if (goal.faction) spots = (W.camps || []).filter((c) => c.faction === goal.faction && !c.lone).map((c) => ({ x: c.pos[0], z: c.pos[2], area: c.area }));
    else {
      spots = (W.pockets || []).filter((pk) => pk.species === goal.species).map((pk) => ({ x: pk.pos[0], z: pk.pos[2], area: pk.area }));
      if (!spots.length) spots = (W.camps || []).filter((c) => c.members.some((m) => m.id === goal.species)).map((c) => ({ x: c.pos[0], z: c.pos[2], area: c.area }));
    }
    if (goal.area) {
      const here = spots.filter((s) => s.area === goal.area);
      if (here.length) spots = here;
    }
    if (!spots.length && goal.faction) {
      // round 14d: a faction that only lives in a dungeon (the raid's Riftsworn): its way in
      const D = Object.values(DATA.dungeons || {}).find((d) => d.faction === goal.faction && d.mouth);
      if (D) return { x: D.mouth.enter[0], z: D.mouth.enter[2], label: goal.label };
    }
    if (!spots.length) return null;
    spots.sort((a, b) => flat(from, a.x, a.z) - flat(from, b.x, b.z));
    return { x: spots[0].x, z: spots[0].z, label: goal.label };
  }

  // The people of the towns and camps (W.npcs) that should be in the world around `pos` (within
  // `near` metres; those already there stay until `far`).
  function npcsNear(pos, present, near = 100, far = 130) {
    return (W.npcs || []).filter((n) => {
      const d = Math.hypot(pos.x - n.pos[0], pos.z - n.pos[2]);
      return d < near || (present.has(n.id) && d < far);
    });
  }

  // ------------------------------------------------------------- waystones (round 15c)

  // The stone within reach of `pos` (the nearest), or null.
  function stoneNear(pos, reach = STONE_REACH) {
    let best = null, bestD = reach;
    for (const s of STONES) {
      const d = Math.hypot(pos.x - s.pos[0], pos.z - s.pos[1]);
      if (d < bestD) { best = s; bestD = d; }
    }
    return best;
  }
  // Why you can't travel right now (a line to show), or null when you can.
  function travelBlock({ fighting = false, inDungeon = false, dead = false } = {}) {
    if (dead) return 'You can\'t travel while you are down.';
    if (inDungeon) return 'The waystones don\'t reach into the dark: leave the dungeon first.';
    if (fighting) return 'Not in a fight: the stone won\'t answer while something is after you.';
    return null;
  }
  // Where you stand after travelling to a stone: in front of it, facing away from it.
  function arrival(stone) {
    const y = stone.yaw || 0;
    return { x: stone.pos[0] + Math.sin(y) * ARRIVE, z: stone.pos[1] + Math.cos(y) * ARRIVE, yaw: y };
  }
  const stone = (id) => STONE_BY_ID.get(id) || null;

  const api = { Atlas, FOG, Camps, WorldBosses, areaAt, placeAt, place, targetOf, questSpot, npcsNear, AREAS, PLACES, W,
    STONES, stone, stoneNear, travelBlock, arrival, STONE_REACH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxWorld = api;
})(typeof window !== 'undefined' ? window : globalThis);
