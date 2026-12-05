// RPGx Lab: dungeons (Lab only so far). Round 7 made the Sandscar Den; round 8 made every dungeon a
// recipe (tools/asset_gen: world_data.py, dungeon_templates.py, dungeon_data.py, enemies_data.py),
// so this runs any of them.
//
// Owner, round 7: "Let's make a dungeon with a cave entrance somewhere. A loading that takes you to
// another level where the dungeon has 5 areas of mobs progressively harder and a boss at the end."
// Owner, round 8: "make the map builder and enemy system modular and easy to add levels and dungeons".
//
// Layout and who is where: combat_data.json "dungeons" (make_world.py); rock, floor and collision:
// the page's WORLD.dungeons. Each dungeon lies far from the open land (at its origin); app.js moves
// you there behind a loading screen.
//   Dungeon.enter(id) fills its chambers with the faction's bandits at each chamber's level (it
//                     resets every visit), and its boss in the last hall.
//   Dungeon.update()  a chamber's bandits wake together when you walk in (or when one is hit), and
//                     settle back if you leave; tells the game when a chamber is cleared.
//   The chief         in the last hall: fights with its weapon and its own moves; at a share of health it
//                     calls its gang (phase 2) and they cover it while they stand. Leave its hall for a
//                     few seconds (or fall) and it goes back and heals.
//   The beast         (2026-10-26) past the chief's hall, in a lair with four pillars: the second and
//                     last boss, a big creature with two phases. The dungeon is cleared when it falls
//                     ('beast_down'); the chief's fall is still 'chief_down'.
//   Both are boss fights (round 13: bossfight.js, one engine for every boss, data in bosses_data.py).
//   The raid        (round 13, raid_data.py) a dungeon with six guardians in their rooms (kind 'raid')
//                     and the Shade at the bottom (kind 'final'), Riftsworn chambers between: each
//                     guardian's fall is 'boss_down' (n of 7); the Shade's is 'raid_cleared'.
//                   Round 14d: a castle (raid_data.py): its rooms are a tree (each room's `from`); the
//                     Great Hall (kind 'hub') is safe, the Riftsworn turn back at its warden-fires; the
//                     seal on the north stair (spec.seal) keeps you on the hall's side until the guardians
//                     it names are down ('sealed' when you walk into it, 'seal_open' when it opens).
//   Every bandit inside is tougher than out in the land (the dungeon's `power`, dungeon_data.py).
// No rendering here: run `node tools/web_preview/test_dungeon.js`.
(function (root) {
  'use strict';
  const S = root.RPGxSim || require('./sim.js');
  const C = root.RPGxCombat || require('./combat.js');
  const B = root.RPGxBosses || require('./bossfight.js');
  const { V } = S;
  const DATA = C.DATA;
  const DUNGEONS = DATA.dungeons || {};
  const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // World position of a point given relative to a dungeon's origin.
  const worldAt = (d, x, z, y = 0) => V.make(d.origin[0] + x, d.origin[1] + y, d.origin[2] + z);
  // The id of the dungeon a world position is in, or null.
  function inside(pos) {
    for (const [id, d] of Object.entries(DUNGEONS)) {
      const b = d.bounds, o = d.origin;
      if (pos.x > o[0] + b[0] - 5 && pos.x < o[0] + b[1] + 5 && pos.z > o[2] + b[2] - 5 && pos.z < o[2] + b[3] + 5) return id;
    }
    return null;
  }

  const HEROIC = ((DATA && DATA.item_level) || {}).heroic_bonus || 5;
  // Round 28: the gear score a dungeon's Heroic door asks for (its top level)
  const heroicNeed = (d) => (d && d.levels ? d.levels[1] : 99);
  class Dungeon {
    constructor(cw) {
      this.cw = cw;
      this.id = null;
      this.spec = null;
      this.active = false;
      this.rooms = [];            // {spec, index, centre, members, awake, cleared}
      this.chief = null;          // the chief (its combatant)
      this.chiefFight = null;     // the chief's fight in the last hall (bossfight.js)
      this.beastFight = null;     // the beast's fight in the lair
      this.fights = [];
      this.raidFights = [];       // round 13: the raid's guardians and the Shade, in order
      this.sealWas = null;        // round 14d: whether the seal was open (to tell when it opens)
      this.sealTold = -1e9;       // when you were last told it is shut
      this.time = 0;
      this.events = [];           // {type: 'den', what: 'enter' | 'wake' | 'cleared' | 'chief_down' | 'beast_down' | 'leave', room?, left?, line?}
    }

    get arrival() { const a = this.spec.arrive.pos; return worldAt(this.spec, a[0], a[2], a[1]); }

    // Fill a dungeon (everything from an earlier visit is cleared away first).
    // Round 28 (owner: "add proposal 1": Heroic dungeons): `heroic` fills it with foes HEROIC levels higher (their drops
    // come at that level, and a little more: inventory.js lootFor).
    enter(id, heroic = false) {
      this.clear();
      const d = DUNGEONS[id];
      if (!d) return false;
      this.id = id;
      this.spec = d;
      this.active = true;
      this.heroic = !!heroic;
      const up = this.heroic ? HEROIC : 0;
      d.rooms.forEach((spec, index) => {
        if (!spec.spawns) return;
        const room = { spec, index, centre: worldAt(d, spec.x, spec.z), members: [], awake: false, cleared: false };
        if (spec.kind === 'raid' || spec.kind === 'final') {
          // round 13: a raid guardian (or the Shade at the bottom), in its own room
          const [x, z, yaw] = spec.spawns[0];
          const fight = new B.BossFight(this, room, spec.fight, spec.level + up);
          room.members.push(fight.spawn([d.origin[0] + x, d.origin[1], d.origin[2] + z], yaw));
          this.fights.push(fight);
          this.raidFights.push(fight);
        } else if (spec.kind === 'lair' || spec.boss) {
          // the chief in the last hall; past it (2026-10-26) the beast in its lair, last of all
          const [x, z, yaw] = spec.spawns[0];
          const fight = new B.BossFight(this, room, spec.kind === 'lair' ? spec.beast : spec.boss, spec.level + up);
          room.members.push(fight.spawn([d.origin[0] + x, d.origin[1], d.origin[2] + z], yaw));
          this.fights.push(fight);
          if (spec.kind === 'lair') this.beastFight = fight;
          else { this.chiefFight = fight; this.chief = fight.boss; }
        } else {
          spec.foes.forEach((foe, k) => {
            const [x, z, yaw] = spec.spawns[k];
            const c = this.cw.spawn(foe, [d.origin[0] + x, d.origin[1], d.origin[2] + z],
              { yaw, leash: spec.r + d.leash, group: room.members, level: spec.level + up });
            this._toughen(c);
            c.den = room;
            room.members.push(c);
          });
        }
        this.rooms.push(room);
      });
      // round 9: bandits on their own in the tunnels (out of reach of the chambers' groups)
      (d.loners || []).forEach((ln, k) => {
        const spec = { id: 'loner' + (k + 1), lone: true, x: ln.x, z: ln.z, r: ln.r || 6 };
        const room = { spec, index: -1, centre: worldAt(d, ln.x, ln.z), members: [], awake: false, cleared: false };
        const c = this.cw.spawn(ln.foe, [d.origin[0] + ln.x, d.origin[1], d.origin[2] + ln.z],
          { yaw: ln.yaw, leash: spec.r + d.leash, group: room.members, level: ln.level + up });
        this._toughen(c);
        c.den = room;
        room.members.push(c);
        this.rooms.push(room);
      });
      this.events.push({ type: 'den', what: 'enter', id, heroic: this.heroic });
      return true;
    }

    // 2026-10-26: a bandit in a dungeon is tougher than out in the land (the dungeon's `power`).
    toughen(c) { return this._toughen(c); }
    _toughen(c) {
      const pw = this.spec && this.spec.power;
      if (!pw) return c;
      c.maxHealth = c.health = Math.round(c.maxHealth * (pw.health || 1));
      c.hpExtra = (c.hpExtra || 1) * (pw.health || 1);
      c.power *= pw.damage || 1;
      return c;
    }

    leave() {
      const id = this.id;
      this.clear();
      this.active = false;
      this.heroic = false;
      this.id = null;
      this.events.push({ type: 'den', what: 'leave', id });
    }

    // Take every bandit out of the world.
    clear() {
      for (const room of this.rooms) for (const c of room.members) if (this.cw.combatants.indexOf(c) >= 0) this.cw.remove(c);
      for (const f of this.fights || []) f.clear();
      this.rooms = [];
      this.chief = null;
      this.chiefFight = null;
      this.beastFight = null;
      this.fights = [];
      this.raidFights = [];
      this.sealWas = null;
    }

    get raid() { return !!(this.spec && this.spec.raid); }

    // ---------------------------------------------------------------- round 14d: the castle
    // The room a tunnel leads into room `index` from (its `from`; else the room before).
    roomBefore(index) {
      const rooms = this.spec ? this.spec.rooms : [];
      const r = rooms[index];
      if (!r || index <= 0) return null;
      return r.from ? rooms.find((x) => x.id === r.from) || null : rooms[index - 1];
    }
    // The guardians the seal waits for that still stand: [{id, name}] (empty: it is open, or there is none).
    sealStanding() {
      const s = this.spec && this.spec.seal;
      if (!s) return [];
      return s.needs.map((id) => this.raidFights.find((f) => f.id === id)).filter((f) => f && f.boss && !f.boss.dead)
        .map((f) => ({ id: f.id, name: f.boss.name || f.spec.name }));
    }
    sealOpen() { return !this.sealStanding().length; }
    // Keep `ch` on the hall's side of a shut seal: a band across the doorway it cannot step into.
    _holdAtSeal(ch) {
      const s = this.spec.seal, o = this.spec.origin;
      const rx = ch.position.x - (o[0] + s.x), rz = ch.position.z - (o[2] + s.z);
      const along = rx * s.dir[0] + rz * s.dir[1], across = rz * s.dir[0] - rx * s.dir[1];
      if (Math.abs(across) > s.half + 0.4 || along < -0.7 || along > 5) return false;
      const back = -0.7 - along;
      ch.position = V.make(ch.position.x + s.dir[0] * back, ch.position.y, ch.position.z + s.dir[1] * back);
      if (ch.velocity) {
        const v = ch.velocity.x * s.dir[0] + ch.velocity.z * s.dir[1];
        if (v > 0) ch.velocity = V.make(ch.velocity.x - s.dir[0] * v, ch.velocity.y, ch.velocity.z - s.dir[1] * v);
      }
      return true;
    }
    // Whether a world position is inside a safe room (the raid's Great Hall), `pad` metres in from its walls.
    inSafeRoom(pos, pad = 0) {
      if (!this.spec) return false;
      const o = this.spec.origin;
      return this.spec.rooms.some((r) => r.kind === 'hub' &&
        Math.abs(pos.x - o[0] - r.x) < (r.w || r.r * 2) / 2 - pad && Math.abs(pos.z - o[2] - r.z) < (r.d || r.r * 2) / 2 - pad);
    }

    // The chief's fight (round 12 called it the boss: `den.boss.started`, `.adds`, `.enraged`).
    get boss() { return this.chiefFight; }

    // Chambers cleared so far and whether the chief and the beast are down.
    progress() {
      const camps = this.rooms.filter((r) => !r.spec.boss && !r.spec.lone && r.spec.kind === 'pack');
      const beast = this.beastFight && this.beastFight.beast;
      // (round 13: the raid: how many of its seven are down)
      const down = this.raidFights.filter((f) => f.boss && f.boss.dead).length;
      return { cleared: camps.filter((r) => r.cleared).length, total: camps.length, chief: !!(this.chief && this.chief.dead),
        beast: !!(beast && beast.dead), raid: this.raid ? { down, total: this.raidFights.length } : null };
    }

    get beast() { return this.beastFight ? this.beastFight.beast : null; }

    // (the chief's helpers are toughened too: bossfight.js's call goes through toughen)
    // The room at a world position (index into the spec's rooms), or -1 in a tunnel.
    roomAt(pos) {
      if (!this.spec) return -1;
      const d = this.spec;
      for (let i = 0; i < d.rooms.length; i++) {
        const r = d.rooms[i];
        if (Math.hypot(pos.x - d.origin[0] - r.x, pos.z - d.origin[2] - r.z) < r.r) return i;
      }
      return -1;
    }

    // A way out within reach of `pos`, or null. Round 28a (owner, 2026-12-01: "move the exit dungeon button onto the
    // actual portal"): measured from the warm portal across the passage (1.2 m before the daylight, app.js), not from the
    // passage's mouth 5 m before it; walking into the portal (within 0.9 m) takes you out.
    exitNear(pos, range = 2.2) {
      if (!this.active) return null;
      return this.spec.exits.find((e) => { const p = Dungeon.portalOf(e); return flatDist(pos, worldAt(this.spec, p[0], p[2])) < range; }) || null;
    }
    // Where a way out's portal stands (dungeon coordinates): 1.2 m before the passage's end, towards the dungeon
    static portalOf(e) {
      const nx = e.pos[0] - e.end[0], nz = e.pos[2] - e.end[2], nl = Math.hypot(nx, nz) || 1;
      return [e.end[0] + nx / nl * 1.2, 1.45, e.end[2] + nz / nl * 1.2];
    }

    update(dt) {
      if (!this.active) return;
      const p = this.cw.player;
      const alive = p && !p.dead;
      this.time += dt || 1 / 60;
      // round 14d: the seal on the north stair holds you back while its guardians stand, and opens when the last falls
      if (this.spec.seal) {
        const open = this.sealOpen();
        if (!open && p && this._holdAtSeal(p.ch) && this.time - this.sealTold > 6) {
          this.sealTold = this.time;
          this.events.push({ type: 'den', what: 'sealed', id: this.id, standing: this.sealStanding().map((f) => f.name) });
        }
        if (open && this.sealWas === false) this.events.push({ type: 'den', what: 'seal_open', id: this.id });
        this.sealWas = open;
      }
      // round 14d: the Riftsworn will not cross the warden-fires: anyone who comes into the Great Hall after you turns back
      if (this.spec.rooms.some((r) => r.kind === 'hub')) {
        for (const room of this.rooms) {
          if (room.spec.kind === 'raid' || room.spec.kind === 'final') continue;
          for (const m of room.members) {
            if (!m.dead && m.state === 'hostile' && this.inSafeRoom(m.ch.position, -0.5)) { m.state = 'returning'; m.target = null; }
          }
        }
      }
      for (const room of this.rooms) {
        if (room.spec.boss || room.spec.kind === 'lair' || room.spec.kind === 'raid' || room.spec.kind === 'final') continue;
        const d = alive ? flatDist(p.ch.position, room.centre) : Infinity;
        const living = room.members.filter((m) => !m.dead);
        if (!room.awake && living.length && d < room.spec.r - 1) {
          room.awake = true;
          for (const m of living) if (m.state === 'neutral') this.cw.becomeHostile(m, p);
          if (!room.spec.lone) this.events.push({ type: 'den', what: 'wake', room: room.index });
        } else if (room.awake && d > room.spec.r + 2 && living.every((m) => m.state === 'neutral')) {
          room.awake = false;                                // they went back to their fire
        }
        // you left the chamber well behind for a few seconds: they all go back (round 9: an archer at the
        // end of its leash could otherwise shoot into the next room for ever)
        room.away = room.awake && d > room.spec.r + this.spec.leash ? (room.away || 0) + (dt || 1 / 60) : 0;
        if (room.away > 3) {
          // (round 33, owner: "In dungeons, once you get agro either the mob dies or you"): one after you stays after you
          for (const m of living) if (m.state === 'hostile' && !this.cw.stays(m)) { m.state = 'returning'; m.target = null; }
          room.away = 0;
        }
        if (!room.cleared && !living.length) {
          room.cleared = true;
          if (room.spec.lone) continue;
          this.events.push({ type: 'den', what: 'cleared', room: room.index, left: this.progress().total - this.progress().cleared });
        }
      }
      for (const f of this.fights) {
        f.update(dt || 1 / 60);
        for (const ev of f.events) {
          if (ev.what !== 'down') continue;
          const n = this.raidFights.indexOf(f);
          if (n >= 0) {
            // round 13: a raid guardian falls; the last one, the Shade, clears the raid
            // (round 14d: the wings can be done in either order: n is how many are down now)
            const last = n === this.raidFights.length - 1;
            const left = this.raidFights.filter((g) => !(g.boss && g.boss.dead)).length;
            this.events.push({ type: 'den', what: last ? 'raid_cleared' : 'boss_down', id: this.id, line: ev.line, n: this.raidFights.length - left,
              total: this.raidFights.length, name: f.spec.name, left, seal: !!(this.spec.seal && this.spec.seal.needs.includes(f.id)) });
          } else this.events.push({ type: 'den', what: f === this.beastFight ? 'beast_down' : 'chief_down', id: this.id, line: ev.line });
        }
        f.events.length = 0;
      }
    }

    // What the boss bar shows for the chief: {phase, label, mechanic: 'guard' | null, markAt (the share of
    // health where phase 2 begins), hint}.
    chiefStatus() { return this.chiefFight ? this.chiefFight.status() : null; }

    // For the boss fights (bossfight.js): where a chief's gang comes in from, and at what level.
    wayIn(room, dist) { return this._towardWayIn(room, dist); }
    helperLevel() { return this._deepestLevel(); }

    _deepestLevel() {
      const levels = this.spec.rooms.filter((r) => r.kind === 'pack').map((r) => r.level);
      return levels.length ? levels[levels.length - 1] : this.spec.levels[1];
    }

    // An offset from a room's middle toward the way in (`dist` metres).
    _towardWayIn(room, dist) {
      const prev = this.roomBefore(room.index);
      if (!prev) return V.make(0, 0, dist);
      const d = V.norm(V.make(prev.x - room.spec.x, 0, prev.z - room.spec.z));
      return V.scale(d, dist);
    }

    // For the save slot: only which dungeon you are in (it fills afresh on every visit).
    save() { return this.active ? this.id : null; }
  }

  // Older pages had one dungeon: `new Den(cw)` and `den.enter()` still mean the Sandscar Den.
  class Den extends Dungeon {
    enter(id) { return super.enter(id || 'sandscar_den'); }
  }

  const api = { Dungeon, Den, inside, worldAt, DUNGEONS, BossFight: B.BossFight, BeastFight: B.BossFight, HEROIC, heroicNeed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxDungeon = api;
})(typeof window !== 'undefined' ? window : globalThis);
