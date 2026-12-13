// RPGx Lab: every boss fight runs here (Lab only so far): the dungeon chiefs, the dungeon beasts, the
// world bosses out in the land and the raid's bosses. One engine with one library of moves, so a
// new boss is data (combat_data.json "bosses", from tools/asset_gen/bosses_data.py).
//
// Owner, 2026-10-26: "make the fights have 2 phases and a bit more coordonation to pass" and later the
// same day "let's add a few different skills to bosses, they are very repetitive". Round 12 had two
// engines (dungeon.js ran the chiefs, beasts.js the beasts); round 13 made this one, with more moves.
//
// A fight's spec:
//   body       'creature' (a creatures.py `model`) or 'person' (an enemy id from combat_data "enemies",
//              for its looks, weapon and bite: `enemy`, else the boss id)
//   phases     [{at, moves, mechanic?, roar?, enter?, line?, hint?}]: phase 1 from the start; each next
//              one when its health share drops below `at`, with a roar of `roar` s (it can't be hurt
//              then), `enter` moves done at once (a call for help, pylons), its words and the hint the
//              boss bar shows for it
//   rage       {at, rate}: below `at` it attacks and moves `rate` times as often
//   lines      start, reset, down (and crack, ward for the mechanics)
// Moves (all numbers data; every one is shown on the ground first, 'telegraph' events):
//   ring     a ring fills round it, then everyone inside is hit and thrown out
//   cone     a wedge fills in front of it (breath, a cleave), then everyone in it is hit
//   line     a line fills toward you, then it rushes along it, on `past` m beyond where you stood;
//            `cracks`: stunned that long if it runs into a pillar or the wall (shell); `count` > 1:
//            it rushes again, aimed afresh, `gap` s later (a chain of charges)
//   leap     it crouches, jumps and lands where you stood (a ring there shows where)
//   hazards  rings fall round you (shards, rocks, sand, silt, shadow), the first on you
//   pools    like hazards, but what lands stays: burning or rotten ground that hurts while you stand in it
//   volley   a fan of shots that fly straight: step out of their way (`waves` of them, turning a little)
//   pull     it drags everyone near it in for `time` s, then strikes round itself: run out, or dash
//   burrow   it sinks out of reach, a rumble follows you, stops, and it bursts up there
//   aloft    (a flyer) it rises out of reach, drops things on you, then dives at you along a line
//            and lands, dazed for a moment
//   brood    creatures of `species` come running (pups), at most `most` alive
//   call     bandits of the boss's gang (`roles`) come running from the way in
//   pylons   (an `enter` move) `count` crystal pylons rise round the room (see ward)
// Round 38 (owner, 2026-12-08: "gibe bosses some different abilities"): more moves, so no two bosses fight alike.
//   cone     `count` > 1: a flurry, each blow aimed afresh `gap` s after the last
//   line     `trail`: {every, radius, life, dps, fx}: what it rushes over burns (pools along its path)
//   quake    a row of bursts runs from it toward you, `step` m apart, each `gap` s after the last (`rows` fans
//            them `fan` degrees apart; `pool`: each leaves burning ground)
//   snare    a net, a bola, roots: rings fall on you (like hazards); whoever is caught is held `hold` s,
//            moving at `slow` of their speed
//   traps    it sets `count` snap traps round you (at most `most`); each arms after `arm` s and springs on
//            whoever steps on it (hurt and held like a snare); gone after `life` s
//   blink    it vanishes (smoke, a flash, the dark), a ring shows behind you, and it strikes out of it
//            (`count`: again and again)
//   guard    shield up (or horns down) `time` s: it turns slowly to face you, and blows from in front of
//            it (`arc` degrees) land only `taken`; go round it. It ends with a `bash` (a cone) if it has one
//   mend     it stops and heals `heal` of its health over `time` s (only below `below`); hurt it `breaks`
//            of its health meanwhile (or stun it) and the mending breaks: it reels `dazed` s
//   tether   a dark grip on you for `time` s: within `range` m it drains `dps` and heals `leech` of its
//            health a tick; get past `range` and it snaps (it staggers `dazed` s)
// Mechanics (a phase's `mechanic`, what to work out):
//   bristle  while any of its brood or called helpers live it takes only `taken` of a blow (`label`)
//   shell    it takes only `taken` until a `cracks` rush runs into a pillar; then it is stunned and
//            takes `open` x for `open_for` s
//   ward     it can't be hurt at all while any of its pylons stand; when the last falls it is stunned
// It fights in its room (the arena) and doesn't follow you out of it; well out of it for a few
// seconds (or fallen) and it goes back to its place, heals, and starts over.
// No rendering here: node tools/web_preview/test_beasts.js, test_dungeon.js, test_bosses.js.
(function (root) {
  'use strict';
  const S = root.RPGxSim || require('./sim.js');
  const C = root.RPGxCombat || require('./combat.js');
  const { V } = S;
  const DATA = C.DATA;
  const BOSSES = DATA.bosses || {};
  const WILD = DATA.wildlife || {};
  const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const flatTo = (a, b) => { const d = V.make(b.x - a.x, 0, b.z - a.z); const l = Math.hypot(d.x, d.z); return l > 1e-6 ? V.scale(d, 1 / l) : V.make(); };
  const AWAY_RESET = 4.0;          // seconds well out of its room (out of its reach, not fighting its helpers) before it resets
  const AWAY_OUT = 5.0;            // "well out": this far past the room's edge (m)
  const DEG = Math.PI / 180;

  // Its brain is the fight's; this only hands over each frame.
  class BossController {
    updateIntent(ch, dt) {
      const c = ch.combat;
      if (c && !c.dead && c.bossFight) c.bossFight.intent(dt || 1 / 60);
      else ch.setMoveInput(V.make(), false);
    }
  }

  // The brood (pups, shadelings): run at you and bite, nothing more.
  class BroodController {
    updateIntent(ch) {
      const c = ch.combat;
      if (!c || c.dead) { ch.setMoveInput(V.make(), false); return; }
      const t = c.target;
      if (c.state !== 'hostile' || !t || t.dead) { ch.setMoveInput(V.make(), false); c.wild.anim = 'idle'; return; }
      const gap = C.edgeDist(ch, t.ch), to = flatTo(ch.position, t.ch.position);
      if (c.action || gap <= c.attack().reach * 0.8) { ch.setMoveInput(V.make(), false); ch.setFaceDirection(to); }
      else ch.setMoveInput(to, true);
      c.wild.anim = c.action ? 'attack' : (ch.getHorizontalSpeed() > 0.4 ? 'run' : 'idle');
      c.wild.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0;
    }
  }

  // A pylon stands still (the ward mechanic).
  class StillController { updateIntent(ch) { ch.setMoveInput(V.make(), false); } }

  class BossFight {
    // host: whoever holds the fight ({cw, spec: {origin, levels, faction?}, toughen?(c), wayIn?(arena, dist)}:
    // a Dungeon, the world bosses, the raid). arena: its room {spec: {r, kind}, centre, index, members}.
    // id: a bosses_data id; level: its level.
    constructor(host, arena, id, level) {
      this.host = host;
      this.dg = host;                       // (older name)
      this.cw = host.cw;
      this.room = arena;
      this.id = id;
      this.spec = BOSSES[id];
      if (!this.spec) throw new Error('no boss ' + id);
      this.level = level;
      const o = (host.spec && host.spec.origin) || [0, 0, 0];
      this.pillars = (arena.spec.pillars || []).map(([x, z]) => V.make(o[0] + x, o[1], o[2] + z));
      this.beast = null;                    // the boss's combatant (older name; `boss` too)
      this.brood = [];                      // pups and helpers called so far
      this.party = [];                      // the boss and its helpers: one group (combat.js: the stall rule, help)
      this.pylons = [];
      this.hazards = [];                    // falling rings: {at, radius, t0, wind, damage, fx, pool?}
      this.pools = [];                      // what stays on the ground: {at, radius, until, dps, fx, tick}
      this.traps = [];                      // (round 38) snap traps: {id, at, radius, armAt, until, damage, hold, slow, fx}
      this.trapSeq = 0;
      this.events = [];                     // for the host: {what: 'down', line}
      this._fresh();
    }

    get boss() { return this.beast; }
    get adds() { return this.brood; }                           // (round 12's chiefs called them adds)
    get phases() { return this.spec.phases; }
    get phaseSpec() { return this.spec.phases[this.phase - 1]; }
    get enraged() { return this._enraged; }

    _fresh() {
      this.started = false;
      this.phase = 1;
      this.mood = null;            // null (fighting) | roar | ring | cone | line | leap | cast | pull | burrow | aloft | stunned
      this.moodT = 0;
      this.move = null;
      this.next = {};              // `${phase}:${i}` -> time the move may come again
      this.away = 0;
      this.openUntil = 0;          // shell: cracked until then
      this._enraged = false;
      this.dir = null;
      this.down = false;
      this.chainLeft = 0;
    }

    // ---------------------------------------------------------------- spawning
    // Put the boss in its room (on entering a dungeon, or when a world boss comes back).
    spawn(pos, yaw) {
      const s = this.spec, cw = this.cw;
      let c;
      if (s.body === 'person') {
        const enemy = s.enemy || this.id;
        c = cw.spawn(enemy, pos, { yaw, leash: (this.room.spec.r || 14) * 2 + 4, level: this.level });
        // its fight's numbers are for `level` (a raid's people: 20, not their profile's 10); its own bite
        if (s.level) c.power = C.levelPower(s.level, this.level);
        if (s.attack) c.profile = Object.assign({}, c.profile, { attack: Object.assign({}, c.profile.attack, s.attack) });
        if (this.host.toughen) this.host.toughen(c);
        if (s.max_health) { c.hpScale = C.levelHealth(s.level, this.level); c.maxHealth = c.health = Math.round(s.max_health * cw.diff().enemy_health * c.hpScale); }
        c.ch.controller = new BossController();
      } else {
        const size = s.size || { height: 2, radius: 1.2 };
        const def = Object.assign({}, S.DEFINITION_DEFAULTS, {
          id: this.id, display_name: s.name, move_speed: s.move_speed, sprint_speed: s.run_speed, acceleration: 12, deceleration: 16,
          turn_speed: 4.5, air_dash: false, jump_velocity: 0,
          capsule_radius: Math.min(1.6, Math.max(0.6, size.radius * 0.8)), capsule_height: Math.max(1.0, size.height),
        });
        const ch = new S.GameCharacter(def, [pos[0], pos[1] + 0.05, pos[2]], new BossController());
        ch.facingYaw = yaw;
        cw.world.characters.push(ch);
        c = cw.add(ch, Object.assign({ id: this.id }, s, { faction: 'enemy', behaviour: 'beast', loot: s.loot || this.id }));
        c.level = this.level;
        c.power = C.levelPower(s.level, this.level);
        c.hpScale = C.levelHealth(s.level, this.level);
        c.maxHealth = c.health = Math.round(s.max_health * cw.diff().enemy_health * c.hpScale);
        c.wild = { species: s.model, beast: this.id, anim: 'idle', act: 0, sink: 0, lift: 0, seed: cw.random(), t: 0 };
        cw.events.push({ type: 'spawn', ch, who: c, id: this.id });
      }
      c.homeYaw = yaw;
      c.home = V.copy(c.ch.position);
      c.boss = true;
      c.bossFight = c.beastFight = this;
      c.den = this.room;
      c.title = s.title || null;
      if (s.loot) c.lootTable = s.loot;
      c.takenMultiplier = (src, opts) => this.taken(src, opts);
      this.beast = c;
      this.party = [c];
      return c;
    }

    // Take it and its helpers out of the world (leaving a dungeon).
    clear() {
      const cw = this.cw;
      for (const c of this.brood.concat(this.pylons, this.beast ? [this.beast] : [])) if (cw.combatants.indexOf(c) >= 0) cw.remove(c);
      this.brood = [];
      this.party = [];
      this.pylons = [];
      this.hazards = [];
      this.pools = [];
      this.traps = [];
    }

    // ---------------------------------------------------------------- what it takes, what the bar says
    // (round 38: `src` hit it; with its shield up, a blow from in front of it barely lands: guard)
    taken(src, opts) {
      const k = this._mechTaken();
      const g = this.move, c = this.beast;
      if (this.mood !== 'guard' || this.stage !== 'up' || !g || !src || src === c || !src.ch) return k;
      const kind = opts && opts.kind;
      if (kind === 'bleed' || kind === 'burn') return k;
      const f = c.ch.getFacingDirection(), to = flatTo(c.ch.position, src.ch.position);
      if (Math.acos(Math.max(-1, Math.min(1, f.x * to.x + f.z * to.z))) > (g.arc || 140) / 2 * DEG) return k;
      if (src.isPlayer && this.cw.time - (this.blockedAt || -9) > 0.5) {
        this.blockedAt = this.cw.time;
        this.cw.events.push({ type: 'boss', what: 'blocked', who: c });
      }
      return k * (g.taken !== undefined ? g.taken : 0.15);
    }

    _mechTaken() {
      const m = this.phaseSpec.mechanic;
      if (!m) return 1;
      if (m.kind === 'bristle') return this.broodAlive().length ? m.taken : 1;
      if (m.kind === 'shell') return this.cw.time < this.openUntil ? m.open : m.taken;
      if (m.kind === 'ward') return this.pylonsAlive().length ? 0 : 1;
      return 1;
    }

    broodAlive() { return this.brood.filter((b) => !b.dead && this.cw.combatants.indexOf(b) >= 0); }
    pylonsAlive() { return this.pylons.filter((b) => !b.dead && this.cw.combatants.indexOf(b) >= 0); }

    // What the boss bar shows: {phase, phases, label, mechanic, markAt (where the next phase begins), hint}.
    status() {
      const c = this.beast, s = this.spec, ph = this.phaseSpec, m = ph.mechanic;
      const nextAt = this.phase < s.phases.length ? s.phases[this.phase].at : null;
      const out = { phase: this.phase, phases: s.phases.length, label: `Phase ${this.phase}`, mechanic: null, markAt: nextAt, hint: ph.hint || null };
      if (!c) return out;
      if (this.mood === 'roar') return Object.assign(out, { label: 'Roaring' });
      if (this.mood === 'aloft') return Object.assign(out, { label: 'In the air', mechanic: 'aloft' });
      // (round 38) the new moves: what to do now
      if (this.mood === 'blink' && c.vanish) return Object.assign(out, { label: 'Vanished: watch for the ring', mechanic: 'vanish' });
      if (this.mood === 'guard' && this.stage === 'up') return Object.assign(out, { label: this.move.label || 'Shield up: strike from behind', mechanic: 'shield' });
      if (this.mood === 'mend' && this.stage !== 'dazed') return Object.assign(out, { label: 'Mending: hit it hard!', mechanic: 'mend' });
      if (this.mood === 'tether' && this.stage !== 'dazed') return Object.assign(out, { label: 'Draining you: get away!', mechanic: 'tether' });
      if ((this.mood === 'mend' || this.mood === 'tether') && this.stage === 'dazed') return Object.assign(out, { label: 'Reeling', mechanic: 'stunned' });
      if (c.hidden) return Object.assign(out, { label: 'Under the ground', mechanic: 'under' });
      if (m && m.kind === 'shell' && this.cw.time < this.openUntil) return Object.assign(out, { label: 'Shell cracked!', mechanic: 'open' });
      if (c.stunLeft > 0 || this.mood === 'stunned') return Object.assign(out, { label: 'Stunned', mechanic: 'stunned' });
      if (m && m.kind === 'shell') return Object.assign(out, { label: m.label || 'Shell closed', mechanic: 'shell' });
      if (m && m.kind === 'bristle' && this.broodAlive().length) return Object.assign(out, { label: m.label || 'Bristling', mechanic: m.icon || 'bristle' });
      if (m && m.kind === 'ward' && this.pylonsAlive().length) return Object.assign(out, { label: m.label || 'Warded', mechanic: 'ward' });
      if (this._enraged) out.label = 'Enraged';
      return out;
    }

    // ---------------------------------------------------------------- every physics step
    // Falling rings land, pools burn, a fallen boss is reported (the host calls this).
    update(dt) {
      const cw = this.cw, c = this.beast;
      if (!c) return;
      for (const h of this.hazards.slice()) {
        if (cw.time < h.t0 + h.wind) continue;
        this.hazards.splice(this.hazards.indexOf(h), 1);
        if (c.dead) continue;
        for (const o of cw.enemiesOf(c)) {
          if (flatDist(o.ch.position, h.at) - o.ch.def.capsule_radius > h.radius) continue;
          if (h.group) { if (h.group.has(o)) continue; h.group.add(o); }      // (round 38: a quake's row hits you once)
          cw.dealDamage(c, o, h.damage * c.power * cw.diff().enemy_damage, { kind: 'hazard' });
          if (h.snare && !o.dead) this._snare(o, h.snare);
          if (h.knock && !o.dead) { const away = flatTo(h.at, o.ch.position); o.ch.applyKnockback(V.len(away) > 1e-3 ? away : V.make(1, 0, 0), h.knock); }
        }
        cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(h.at), radius: h.radius, color: h.fx || 'stone' });
        cw.events.push({ type: 'boss', what: 'hazard', who: c, at: V.copy(h.at) });
        if (h.pool) {
          this.pools.push({ at: V.copy(h.at), radius: h.radius, until: cw.time + h.pool.life, dps: h.pool.dps, fx: h.fx, tick: 0 });
          cw.events.push({ type: 'fx', fx: 'pool', at: V.copy(h.at), radius: h.radius, life: h.pool.life, color: h.fx || 'fire' });
        }
      }
      // what stays on the ground hurts every half second you stand in it
      for (const pl of this.pools.slice()) {
        if (cw.time >= pl.until || c.dead) { this.pools.splice(this.pools.indexOf(pl), 1); continue; }
        pl.tick -= dt;
        if (pl.tick > 0) continue;
        pl.tick = 0.5;
        for (const o of cw.enemiesOf(c)) {
          if (flatDist(o.ch.position, pl.at) - o.ch.def.capsule_radius * 0.5 > pl.radius) continue;
          cw.dealDamage(c, o, pl.dps * 0.5 * c.power * cw.diff().enemy_damage, { kind: 'pool' });
        }
      }
      // (round 38) snap traps: armed after a moment, they spring on whoever steps on them
      for (const tr of this.traps.slice()) {
        if (cw.time >= tr.until || c.dead) { this.traps.splice(this.traps.indexOf(tr), 1); continue; }
        if (cw.time < tr.armAt) continue;
        for (const o of cw.enemiesOf(c)) {
          if (o.dead || flatDist(o.ch.position, tr.at) - o.ch.def.capsule_radius * 0.5 > tr.radius) continue;
          cw.dealDamage(c, o, tr.damage * c.power * cw.diff().enemy_damage, { kind: 'trap' });
          if (!o.dead) this._snare(o, tr);
          this.traps.splice(this.traps.indexOf(tr), 1);
          cw.events.push({ type: 'boss', what: 'trap', who: c, at: V.copy(tr.at), target: o });
          break;
        }
      }
      // the ward breaks when its last pylon falls: stunned a moment
      if (this.wardUp && !this.pylonsAlive().length && !c.dead) {
        this.wardUp = false;
        const m = this.phaseSpec.mechanic || {};
        this.mood = 'stunned'; this.moodT = 0; this.stunFor = m.stun || 3;
        c.stunLeft = Math.max(c.stunLeft, this.stunFor);
        cw.events.push({ type: 'boss', what: 'ward_down', who: c, line: this.spec.lines.ward_down || `${this.spec.name}'s ward breaks: it reels!` });
      }
      if (c.dead && !this.down) {
        this.down = true;
        this.hazards = [];
        this.pools = [];
        this.traps = [];
        c.vanish = false;
        for (const b of this.broodAlive().concat(this.pylonsAlive())) cw.kill(b, null);   // its helpers run (or crumble) with it
        this.events.push({ what: 'down', line: this.spec.lines.down });
      }
    }

    // ---------------------------------------------------------------- the brain
    intent(dt) {
      const c = this.beast, ch = c.ch, cw = this.cw, s = this.spec, w = c.wild || {};
      const p = cw.player, alive = p && !p.dead;
      const r = this.room.spec.r, centre = this.room.centre;
      // (round 25: a boss up on a floor (`high`) does not see you on the floors below)
      const level = !this.room.spec.high || (alive && Math.abs(p.ch.position.y - centre.y) < 2.6);
      const pd = alive && level ? flatDist(p.ch.position, centre) : Infinity;
      w.t = (w.t || 0) + dt;
      this.moodT += dt;
      // a flyer hangs in the air a little when it isn't up high or diving (`hover` m)
      if (c.wild && s.hover && this.mood !== 'aloft' && this.mood !== 'leap') w.lift = s.hover;
      // it gets up when you are well inside its room (or when you hit it; `wake_in` null: only then)
      const wakeIn = s.wake_in === null ? null : (s.wake_in || 3.5);
      if (c.state === 'neutral' && !this.started && wakeIn !== null && pd < r - wakeIn) cw.becomeHostile(c, p);
      if (c.state === 'hostile' && !this.started) {
        this.started = true;
        this._schedule(1, 2.5);
        cw.events.push({ type: 'boss', what: 'start', who: c, line: s.lines.start });
        this._enter(1);
      }
      // you left (out of the room, out of its reach, not fighting its helpers out there) or fell:
      // it goes back to its place and heals
      const near = alive && level && C.edgeDist(ch, p.ch) <= c.attack().reach + 0.6;
      const helpersBusy = this.broodAlive().some((b) => cw.time - b.exchangeAt < 2);
      this.away = c.state === 'hostile' && pd > r + AWAY_OUT && !near && !helpersBusy && !c.hidden && this.mood !== 'aloft' ? this.away + dt : 0;
      if (this.started && (this.away > AWAY_RESET || !alive)) { this._reset(); return; }
      // (anything else that sends it home mid-fight: a full reset, so it starts over properly)
      if (c.state === 'returning' && this.started) { this._reset(); return; }
      if (c.state === 'returning') { this._goHome(dt); return; }
      if (c.state !== 'hostile') { ch.setMoveInput(V.make(), false); w.anim = 'idle'; w.act = 0; return; }
      const t = alive ? p : null;
      if (!t) return;
      c.target = t;
      const frac = c.health / c.maxHealth;
      // the next phase: a roar (no hurting it), then it fights differently
      if (this.phase < s.phases.length && frac < s.phases[this.phase].at && !this.mood) {
        this.phase += 1;
        const ph = this.phaseSpec;
        this.moodT = 0;
        c.action = null;
        if (ph.roar) { this.mood = 'roar'; c.immune = true; }
        cw.events.push({ type: 'boss', what: 'phase2', n: this.phase, who: c, line: ph.line, hint: ph.hint });
        if (!ph.roar) { this._schedule(this.phase, 1.5); this._enter(this.phase); }
      }
      if (s.rage && !this._enraged && frac < s.rage.at) {
        this._enraged = true;
        c.rate = s.rage.rate;
        cw.events.push({ type: 'boss', what: 'enrage', who: c, line: s.lines.rage || `${s.name} is in a fury: it comes faster.` });
      }
      switch (this.mood) {
        case 'roar': this._roar(dt); return;
        case 'ring': this._ring(dt); return;
        case 'cone': this._cone(dt); return;
        case 'line': this._line(dt); return;
        case 'leap': this._leap(dt); return;
        case 'cast': this._cast(dt); return;
        case 'volley': this._volley(dt); return;
        case 'pull': this._pull(dt); return;
        case 'burrow': this._burrow(dt); return;
        case 'aloft': this._aloft(dt); return;
        case 'blink': this._blink(dt); return;
        case 'guard': this._guard(dt); return;
        case 'mend': this._mend(dt); return;
        case 'tether': this._tether(dt); return;
        case 'stunned': this._stunned(dt); return;
        default: break;
      }
      if (c.stunLeft > 0) { ch.setMoveInput(V.make(), false); w.anim = 'stunned'; return; }
      if (!c.action && this._pickMove(t)) return;
      this._chase(t, dt);
    }

    _quick() { return this._enraged ? 1 / this.spec.rage.rate : 1; }
    _moves() { return this.phaseSpec.moves; }

    // What a phase does the moment it begins: a call for help, pylons.
    _enter(n) {
      const ph = this.spec.phases[n - 1], t = this.cw.player;
      for (const m of ph.enter || []) {
        if (m.kind === 'call' || m.kind === 'brood') this._callBrood(m, t);
        if (m.kind === 'pylons') this._raisePylons(m);
      }
    }

    // When each of a phase's moves may first come (a little apart).
    _schedule(phase, delay) {
      const now = this.cw.time;
      this.spec.phases[phase - 1].moves.forEach((m, i) => {
        const first = m.first !== undefined ? m.first : m.kind === 'brood' || m.kind === 'call' ? 0.5 :
          m.kind === 'line' || m.kind === 'leap' ? delay : m.kind === 'ring' || m.kind === 'cone' ? delay + 2.5 : delay + 3 + i * 1.5;
        this.next[`${phase}:${i}`] = now + first;
      });
    }

    _again(m, i) {
      this.next[`${this.phase}:${i}`] = this.cw.time + m.every * this._quick() * (0.85 + 0.3 * this.cw.random());
    }

    _pickMove(t) {
      const c = this.beast, ch = c.ch, cw = this.cw;
      const dist = flatDist(ch.position, t.ch.position);
      const moves = this._moves();
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i], key = `${this.phase}:${i}`;
        if (cw.time < (this.next[key] || 0)) continue;
        if (m.kind === 'brood' || m.kind === 'call') {
          if (this.broodAlive().length >= (m.most || 99)) { this._again(m, i); continue; }
          this._callBrood(m, t);
          this._again(m, i);
          return false;                    // a howl or a whistle doesn't stop it
        }
        if (m.kind === 'ring' && dist < (m.range || m.radius + 1)) return this._start('ring', m, i, t);
        if (m.kind === 'cone' && dist < (m.range || 6) + 1) return this._start('cone', m, i, t);
        if (m.kind === 'line' && dist >= (m.min_range || 0) && dist <= m.length + 2) return this._start('line', m, i, t);
        if (m.kind === 'leap' && dist >= (m.min_range || 0) && dist <= (m.range || 14)) return this._start('leap', m, i, t);
        if (m.kind === 'hazards' || m.kind === 'pools') return this._start('cast', m, i, t);
        if (m.kind === 'volley' && dist <= (m.range || 22)) return this._start('volley', m, i, t);
        if (m.kind === 'pull' && dist <= m.radius) return this._start('pull', m, i, t);
        if (m.kind === 'burrow') return this._start('burrow', m, i, t);
        if (m.kind === 'aloft') return this._start('aloft', m, i, t);
        // (round 38)
        if (m.kind === 'quake' && dist <= (m.length || 14) + 2) return this._start('cast', m, i, t);
        if (m.kind === 'snare' && dist <= (m.range || 16)) return this._start('cast', m, i, t);
        if (m.kind === 'traps') {
          if (this.traps.length >= (m.most || 6)) { this._again(m, i); continue; }
          return this._start('cast', m, i, t);
        }
        if (m.kind === 'blink' && dist >= (m.min_range || 0)) return this._start('blink', m, i, t);
        if (m.kind === 'guard' && dist <= (m.range || 9)) return this._start('guard', m, i, t);
        if (m.kind === 'mend' && c.health < c.maxHealth * (m.below || 0.85)) return this._start('mend', m, i, t);
        if (m.kind === 'tether' && dist <= (m.range || 9) - 1.5) return this._start('tether', m, i, t);
      }
      return false;
    }

    _wind(m) { return m.windup * this.cw.diff().enemy_windup * this._quick(); }

    _start(mood, m, i, t) {
      const c = this.beast, ch = c.ch, cw = this.cw;
      this.mood = mood;
      this.move = m;
      this.moveIndex = i;
      this.moodT = 0;
      this.hit = false;
      c.action = null;
      ch.setMoveInput(V.make(), false);
      const wind = this._wind(m);
      this.wind = wind;
      if (mood === 'ring') {
        cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(ch.position), radius: m.radius, time: wind, who: c });
      } else if (mood === 'cone') {
        this.dir = flatTo(ch.position, t.ch.position);
        this.chainLeft = (m.count || 1) - 1;
        ch.setFaceDirection(this.dir);
        cw.events.push({ type: 'telegraph', shape: 'cone', at: V.copy(ch.position), dir: V.copy(this.dir), range: m.range, angle: m.angle, time: wind, who: c });
        if (m.count > 1) cw.events.push({ type: 'boss', what: 'flurry', who: c, name: m.name });
      } else if (mood === 'line') {
        this.chainLeft = (m.count || 1) - 1;
        this._aimLine(m, t, wind);
      } else if (mood === 'leap') {
        this.from = V.copy(ch.position);
        this.to = this._insideRoom(V.copy(t.ch.position), 1.0);
        this.stage = 'crouch';
        ch.setFaceDirection(flatTo(ch.position, this.to));
        cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(this.to), radius: m.radius, time: wind, who: c });
        cw.events.push({ type: 'boss', what: 'leap', who: c, name: m.name });
      } else if (mood === 'cast') {
        if (m.kind === 'traps') this._layTraps(m, t);
        else if (m.kind === 'quake') this._quake(m, t);
        else this._dropRings(m, t);
      } else if (mood === 'volley') {
        this.dir = flatTo(ch.position, t.ch.position);
        this.wave = 0;
        ch.setFaceDirection(this.dir);
        cw.events.push({ type: 'telegraph', shape: 'cone', at: V.copy(ch.position), dir: V.copy(this.dir), range: Math.min(m.range || 18, 9),
          angle: m.spread || 50, time: wind, who: c, faint: true, count: m.count || 5, waves: m.waves || 1, turn: m.turn || 0 });
        cw.events.push({ type: 'boss', what: 'cast', who: c, name: m.name, fx: m.fx });
      } else if (mood === 'pull') {
        this.wind = (m.time || 2.0) * this._quick();
        cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(ch.position), radius: m.hit_radius || 4, time: this.wind, who: c });
        cw.events.push({ type: 'boss', what: 'pull', who: c, name: m.name, radius: m.radius, time: this.wind });
      } else if (mood === 'burrow') {
        this.stage = 'down';
        cw.events.push({ type: 'boss', what: 'burrow', who: c, line: `${this.spec.name} sinks out of sight. Keep moving!` });
      } else if (mood === 'aloft') {
        this.stage = 'up';
        this.dropAt = 0;
        cw.events.push({ type: 'boss', what: 'aloft', who: c, line: m.line || `${this.spec.name} takes to the air!` });
      // (round 38)
      } else if (mood === 'blink') {
        this.stage = 'fade';
        this.chainLeft = (m.count || 1) - 1;
        cw.events.push({ type: 'boss', what: 'blink', who: c, name: m.name, at: V.copy(ch.position), fx: m.fx || 'shadow' });
      } else if (mood === 'guard') {
        this.stage = 'up';
        this.wind = (m.time || 4) * this._quick();
        this.dir = flatTo(ch.position, t.ch.position);
        ch.setFaceDirection(this.dir);
        cw.events.push({ type: 'boss', what: 'guard', who: c, name: m.name, line: m.line, time: this.wind, arc: m.arc || 140 });
      } else if (mood === 'mend') {
        this.stage = 'mend';
        this.wind = m.time || 4.5;
        this.mendBase = c.health;
        this.mendHealed = 0;
        this.tick = 0.5;
        cw.events.push({ type: 'boss', what: 'mend', who: c, name: m.name, line: m.line || `${this.spec.name} begins to mend: hit it hard to break it!`, time: this.wind });
      } else if (mood === 'tether') {
        this.stage = 'grip';
        this.wind = (m.time || 5) * this._quick();
        this.tick = 0.5;
        cw.events.push({ type: 'boss', what: 'tether', who: c, name: m.name, line: m.line || `${this.spec.name} grips you: get away from it!`, time: this.wind, range: m.range || 9 });
      }
      return true;
    }

    _aimLine(m, t, wind) {
      const c = this.beast, ch = c.ch, cw = this.cw;
      const dir = flatTo(ch.position, t.ch.position);
      const dist = flatDist(ch.position, t.ch.position);
      this.dir = dir;
      this.from = V.copy(ch.position);
      this.len = Math.min(m.length, dist + (m.past || 0));
      this.trailAt = 0;
      this.wind = wind;
      this.moodT = 0;
      this.hit = false;
      ch.setFaceDirection(dir);
      cw.events.push({ type: 'telegraph', shape: 'line', at: V.copy(ch.position), dir: V.copy(dir), length: this.len, width: m.width, time: wind, who: c });
    }

    _done() {
      this._again(this.move, this.moveIndex);
      this.mood = null;
      this.move = null;
      this.stage = null;
      const c = this.beast;
      c.vanish = false;
      c.ch.speedScale = 1;
      c.ch.def.sprint_speed = this.spec.run_speed || c.ch.def.sprint_speed;
      c.swingLeft = Math.max(c.swingLeft, 0.4);
    }

    // A point kept inside the room (rings that would fall in the rock come in a little).
    _insideRoom(at, margin) {
      const centre = this.room.centre, r = this.room.spec.r - 1.0 - margin;
      const d = flatDist(at, centre);
      if (d <= r) return at;
      const k = r / d;
      return V.make(centre.x + (at.x - centre.x) * k, at.y, centre.z + (at.z - centre.z) * k);
    }
    _insideLair(at, margin) { return this._insideRoom(at, margin); }

    _hold(anim, act) {
      const c = this.beast;
      c.ch.setMoveInput(V.make(), false);
      c.action = null;
      c.swingLeft = Math.max(c.swingLeft, 0.3);
      if (c.wild) { c.wild.anim = anim; c.wild.act = act; }
    }

    // everyone of `c`'s foes within `radius` of `at` takes `damage` and is thrown `knock` m away
    _blast(at, radius, damage, knock, kind) {
      const c = this.beast, cw = this.cw;
      for (const o of cw.enemiesOf(c)) {
        if (flatDist(o.ch.position, at) - o.ch.def.capsule_radius > radius) continue;
        cw.dealDamage(c, o, damage * c.power * cw.diff().enemy_damage, { kind });
        const away = flatTo(at, o.ch.position);
        if (!o.dead && knock) o.ch.applyKnockback(V.len(away) > 1e-3 ? away : V.make(1, 0, 0), knock);
      }
    }

    _roar() {
      const c = this.beast;
      this._hold('roar', Math.min(1, this.moodT / 0.4));
      if (this.moodT >= this.phaseSpec.roar) {
        c.immune = false;
        this.mood = null;
        this._schedule(this.phase, 1.5);
        this._enter(this.phase);
      }
    }

    _ring() {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move;
      this._hold(this.hit ? 'attack' : 'warn', this.hit ? Math.min(1, 0.62 + (this.moodT - this.wind) * 0.8) : Math.min(1, this.moodT / this.wind));
      if (!this.hit && this.moodT >= this.wind) {
        this.hit = true;
        if (m.spin) c.spin = cw.time;                       // a person boss whirls (app.js spins its model)
        this._blast(ch.position, m.radius, m.damage, m.knockback, m.spin ? 'whirl' : 'stomp');
        cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(ch.position), radius: m.radius, color: m.fx || 'stone' });
        cw.events.push({ type: 'boss', what: m.spin ? 'whirl' : 'stomp', who: c });
      }
      if (this.moodT >= this.wind + 0.5) this._done();
    }

    // A wedge in front: breath, a cleave, a spray.
    _cone() {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move, t = cw.player;
      ch.setFaceDirection(this.dir);
      this._hold(this.hit ? 'attack' : 'warn', this.hit ? 0.7 : Math.min(1, this.moodT / this.wind));
      if (!this.hit && this.moodT >= this.wind) {
        this.hit = true;
        this._coneStrike(m);
      }
      if (this.moodT >= this.wind + 0.45) {
        // (round 38) a flurry: the next blow, aimed afresh
        if (this.chainLeft > 0 && t && !t.dead) {
          this.chainLeft--;
          this.dir = flatTo(ch.position, t.ch.position);
          this.wind = (m.gap || 0.55) * cw.diff().enemy_windup * this._quick();
          this.moodT = 0;
          this.hit = false;
          cw.events.push({ type: 'telegraph', shape: 'cone', at: V.copy(ch.position), dir: V.copy(this.dir), range: m.range, angle: m.angle, time: this.wind, who: c });
          return;
        }
        this._done();
      }
    }

    // A wedge's blow lands (`m`: range, angle, damage, knockback, burn?, fx), along this.dir.
    _coneStrike(m) {
      const c = this.beast, ch = c.ch, cw = this.cw;
      const half = (m.angle || 70) / 2 * DEG;
      for (const o of cw.enemiesOf(c)) {
        const to = V.make(o.ch.position.x - ch.position.x, 0, o.ch.position.z - ch.position.z);
        const d = V.len(to);
        if (d - o.ch.def.capsule_radius > m.range) continue;
        if (d > 0.5 && Math.acos(Math.max(-1, Math.min(1, (to.x * this.dir.x + to.z * this.dir.z) / d))) > half + 0.12) continue;
        if (cw.parrying(o)) { cw.parried(o, c, 'boss'); continue; }          // (round 39: a wedge's blow can be parried)
        cw.dealDamage(c, o, m.damage * c.power * cw.diff().enemy_damage, { kind: 'cone' });
        if (!o.dead && m.knockback) o.ch.applyKnockback(d > 1e-3 ? V.scale(to, 1 / d) : this.dir, m.knockback);
        if (m.burn && !o.dead) cw.addStatus(o, c, 'burn', m.burn * c.power * cw.diff().enemy_damage, 3);
      }
      cw.events.push({ type: 'fx', fx: 'cone', at: V.copy(ch.position), dir: V.copy(this.dir), range: m.range, angle: m.angle || 70, color: m.fx || 'blast' });
      cw.events.push({ type: 'boss', what: 'cone', who: c, name: m.name });
    }

    // Dig in while the line shows, then rush along it. Into a pillar or the wall: a stagger, or (a
    // shell's `cracks` rush) stunned with its shell open. A chain (`count`) rushes again, aimed afresh.
    _line() {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move, w = c.wild, t = cw.player;
      c.action = null;
      c.swingLeft = Math.max(c.swingLeft, 0.3);
      if (this.moodT < this.wind) {
        ch.setMoveInput(V.make(), false);
        ch.setFaceDirection(this.dir);
        if (w) { w.anim = m.roll ? 'hide' : 'warn'; w.act = Math.min(1, this.moodT / this.wind); }
        return;
      }
      ch.def.sprint_speed = m.speed;
      ch.setMoveInput(this.dir, true);
      ch.setFaceDirection(this.dir);
      if (w) { w.anim = m.roll ? 'hide' : 'charge'; w.act = 1; }
      // (round 38) what it rushes over burns
      if (m.trail) {
        const ranNow = flatDist(ch.position, this.from);
        if (ranNow - this.trailAt >= (m.trail.every || 2)) {
          this.trailAt = ranNow;
          const T = m.trail, at = V.copy(ch.position);
          at.y = this._floorY(at.x, at.z);
          this.pools.push({ at, radius: T.radius || 1.4, until: cw.time + (T.life || 6), dps: T.dps || 10, fx: T.fx || 'fire', tick: 0.4 });
          cw.events.push({ type: 'fx', fx: 'pool', at: V.copy(at), radius: T.radius || 1.4, life: T.life || 6, color: T.fx || 'fire' });
        }
      }
      if (!this.hit && t && !t.dead && C.edgeDist(ch, t.ch) < 0.5) {
        this.hit = true;
        // (round 39) it charged into your parry: it reels, as if it had run into a wall
        if (cw.parrying(t)) { cw.parried(t, c, 'charge'); this._impact(); return; }
        cw.dealDamage(c, t, m.damage * c.power * cw.diff().enemy_damage, { kind: 'charge' });
        if (!t.dead) { t.ch.applyKnockback(this.dir, m.knockback); cw.stun(t, 0.5); }
      }
      const ran = flatDist(ch.position, this.from);
      // (round 13) it doesn't run out of its room (a raid room's way in and way on are open): the rush
      // ends at the edge, as if it had run its length
      const off = V.make(ch.position.x - this.room.centre.x, 0, ch.position.z - this.room.centre.z);
      const leaving = V.len(off) > this.room.spec.r - ch.def.capsule_radius - 0.3 && off.x * this.dir.x + off.z * this.dir.z > 0;
      // something solid ahead (a pillar, the wall)?
      const from = V.make(ch.position.x, ch.position.y + Math.min(1.0, ch.def.capsule_height * 0.4), ch.position.z);
      const ahead = cw.world.raycast(from, this.dir, ch.def.capsule_radius + 0.8);
      const blocked = ran > 1.0 && ahead < ch.def.capsule_radius + 0.45;
      if (blocked) { this._impact(); return; }
      if (ran >= this.len || leaving || this.moodT > this.wind + this.len / m.speed + 0.8) {
        cw.events.push({ type: 'boss', what: 'rush', who: c });
        if (this.chainLeft > 0 && t && !t.dead) { this.chainLeft--; ch.setMoveInput(V.make(), false); this._aimLine(m, t, (m.gap || 0.7) * cw.diff().enemy_windup); return; }
        this._done();
      }
    }

    _impact() {
      const c = this.beast, cw = this.cw, m = this.move, s = this.phaseSpec;
      const at = V.add(c.ch.position, V.scale(this.dir, c.ch.def.capsule_radius));
      cw.events.push({ type: 'fx', fx: 'ring', at, radius: 2.4, color: 'stone' });
      cw.events.push({ type: 'boss', what: 'stomp', who: c });
      const shell = s.mechanic && s.mechanic.kind === 'shell' && m.cracks;
      this.chainLeft = 0;
      this._done();
      this.mood = 'stunned';
      this.moodT = 0;
      if (shell) {
        this.openUntil = cw.time + s.mechanic.open_for;
        c.stunLeft = Math.max(c.stunLeft, m.cracks);
        this.stunFor = m.cracks;
        cw.events.push({ type: 'boss', what: 'crack', who: c, line: this.spec.lines.crack });
        cw.events.push({ type: 'stun', who: c });
      } else this.stunFor = 0.9;              // a short stagger
    }

    _stunned() {
      this._hold('stunned', 0);
      if (this.moodT >= this.stunFor) { this.mood = null; this.beast.stunLeft = 0; }
    }

    // Crouch, jump (out of reach in the air) and land where you stood.
    _leap(dt) {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move;
      const crouch = Math.min(0.45, this.wind * 0.4), air = Math.max(0.3, this.wind - crouch);
      if (this.stage === 'crouch') {
        this._hold('warn', Math.min(1, this.moodT / crouch));
        if (this.moodT >= crouch) { this.stage = 'air'; ch.ghost = true; c.hidden = true; }
        return;
      }
      if (this.stage === 'air') {
        const k = Math.min(1, (this.moodT - crouch) / air);
        ch.position = V.make(this.from.x + (this.to.x - this.from.x) * k, ch.position.y, this.from.z + (this.to.z - this.from.z) * k);
        ch.velocity = V.make();
        const lift = Math.sin(k * Math.PI) * (m.height || 3.5);
        if (c.wild) c.wild.lift = lift; else c.lift = lift;
        this._hold('charge', 1);
        if (k >= 1) {
          this.stage = 'land';
          ch.ghost = false; c.hidden = false;
          if (c.wild) c.wild.lift = 0; else c.lift = 0;
          this._blast(this.to, m.radius, m.damage, m.knockback, 'leap');
          cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.to), radius: m.radius, color: m.fx || 'stone' });
          cw.events.push({ type: 'boss', what: 'surface', who: c });
          this.moodT = 0;
        }
        return;
      }
      this._hold('attack', 0.8);
      if (this.moodT >= 0.5) this._done();
    }

    // Rings fall round you (shards, rocks, sand, shadow): the first on you. Pools stay where they land.
    _dropRings(m, t) {
      const c = this.beast, cw = this.cw;
      this.wind = 0.6;
      cw.events.push({ type: 'boss', what: 'cast', who: c, name: m.name, fx: m.fx });
      const hw = m.windup * cw.diff().enemy_windup;
      const spots = [V.copy(t.ch.position)];
      for (let k = 1; k < (m.count || 1); k++) {
        const a = cw.random() * Math.PI * 2, d = m.spread * (0.5 + 0.5 * cw.random());
        spots.push(V.make(t.ch.position.x + Math.cos(a) * d, t.ch.position.y, t.ch.position.z + Math.sin(a) * d));
      }
      spots.forEach((at, k) => {
        at = this._insideRoom(at, m.radius * 0.5);
        const h = { at, radius: m.radius, t0: cw.time + k * 0.18, wind: hw, damage: m.damage, fx: m.fx,
          pool: m.kind === 'pools' ? { life: m.life || 8, dps: m.dps || 10 } : null,
          snare: m.kind === 'snare' ? { hold: m.hold || 2, slow: m.slow !== undefined ? m.slow : 0.2, fx: m.fx || 'thorn' } : null };
        this.hazards.push(h);
        cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(at), radius: m.radius, time: hw + k * 0.18, who: c, fx: m.fx });
        if (m.kind === 'hazards') cw.events.push({ type: 'fx', fx: 'fall', at: V.copy(at), time: hw + k * 0.18, color: m.fx });
      });
    }

    // A screech or a stamp while the rings appear (they land in update()).
    _cast() {
      this._hold('roar', Math.min(1, this.moodT / 0.3));
      if (this.moodT >= this.wind) this._done();
    }

    // A fan of shots that fly straight (dodge them): `count` a wave, `waves` waves `every_wave` s apart,
    // each turned `turn` degrees from the last.
    _volley() {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move;
      this._hold('roar', Math.min(1, this.moodT / Math.max(0.1, this.wind)));
      const waves = m.waves || 1, gap = m.every_wave || 0.5;
      while (this.wave < waves && this.moodT >= this.wind + this.wave * gap) {
        // (aimed where the warning pointed, when it began: step out of the fan while it shows)
        const base = Math.atan2(this.dir.x, this.dir.z) + (m.turn || 0) * DEG * this.wave;
        const n = m.count || 5, spread = (m.spread || 50) * DEG;
        for (let k = 0; k < n; k++) {
          const a = base + (n > 1 ? (k / (n - 1) - 0.5) * spread : 0);
          const dir = V.make(Math.sin(a), 0, Math.cos(a));
          cw.fire(c, { kind: m.shot || 'arrow', speed: m.speed || 12, homing: false }, null, m.damage * c.power * cw.diff().enemy_damage,
            { dir, range: m.range || 22, kind: 'volley' });
        }
        this.wave++;
        cw.events.push({ type: 'boss', what: 'volley', who: c });
      }
      if (this.wave >= waves && this.moodT >= this.wind + waves * gap + 0.2) this._done();
    }

    // Drag everyone near in (a whirlpool, a gale, a shadow's grip), then strike round itself.
    _pull(dt) {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move;
      this._hold('roar', Math.min(1, this.moodT / 0.3));
      if (!this.hit && this.moodT < this.wind) {
        for (const o of cw.enemiesOf(c)) {
          const d = flatDist(o.ch.position, ch.position);
          if (d > m.radius || d < 0.8) continue;
          const to = flatTo(o.ch.position, ch.position);
          o.ch.drift = V.scale(to, (m.strength || 3.0) * (1 - 0.5 * d / m.radius));
        }
        return;
      }
      if (!this.hit) {
        this.hit = true;
        this._blast(ch.position, m.hit_radius || 4, m.damage, m.knockback || 4, 'pull');
        cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(ch.position), radius: m.hit_radius || 4, color: m.fx || 'stone' });
        cw.events.push({ type: 'boss', what: 'stomp', who: c });
      }
      if (this.moodT >= this.wind + 0.4) this._done();
    }

    // Sink, follow you for a while (a rumble under your feet), stop, burst up there.
    _burrow() {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move, w = c.wild || {}, t = cw.player;
      c.action = null;
      c.swingLeft = Math.max(c.swingLeft, 0.3);
      ch.setMoveInput(V.make(), false);
      if (this.stage === 'down') {
        w.anim = 'hide';
        w.sink = Math.min(1, this.moodT / 0.8);
        if (this.moodT >= 0.8) { c.hidden = true; ch.ghost = true; this.stage = 'track'; this.moodT = 0; this.rumbleAt = 0; }
        return;
      }
      if (this.stage === 'track') {
        w.sink = 1;
        if (t && !t.dead && this.moodT >= this.rumbleAt) {
          this.rumbleAt = this.moodT + 0.35;
          cw.events.push({ type: 'fx', fx: 'rumble', at: V.copy(t.ch.position), color: m.fx || 'sand' });
        }
        if (this.moodT >= m.track * this._quick()) {
          const at = this._insideRoom(t && !t.dead ? V.copy(t.ch.position) : V.copy(ch.position), 1.5);
          this.burstAt = at;
          this.wind = m.windup * cw.diff().enemy_windup;
          cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(at), radius: m.radius, time: this.wind, who: c });
          this.stage = 'lock';
          this.moodT = 0;
        }
        return;
      }
      if (this.stage === 'lock') {
        if (this.moodT >= this.wind) {
          ch.position = V.make(this.burstAt.x, ch.position.y, this.burstAt.z);
          ch.velocity = V.make();
          c.hidden = false;
          this._blast(this.burstAt, m.radius, m.damage, m.knockback, 'burrow');
          cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.burstAt), radius: m.radius, color: m.fx || 'sand' });
          cw.events.push({ type: 'boss', what: 'surface', who: c });
          this.stage = 'up';
          this.moodT = 0;
        }
        return;
      }
      w.anim = 'roar';
      w.sink = Math.max(0, 1 - this.moodT / 0.5);
      if (this.moodT >= 0.6) { ch.ghost = false; w.sink = 0; this._done(); }
    }

    // A flyer rises out of reach, circles over you dropping things, then dives along a line and lands.
    _aloft() {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move, w = c.wild || {}, t = cw.player;
      c.action = null;
      c.swingLeft = Math.max(c.swingLeft, 0.3);
      const h = m.height || 7;
      if (this.stage === 'up') {
        ch.setMoveInput(V.make(), false);
        w.anim = 'flap'; w.lift = h * Math.min(1, this.moodT / 1.0);
        if (this.moodT >= 1.0) { c.hidden = true; ch.ghost = true; this.stage = 'circle'; this.moodT = 0; this.dropAt = 0.6; }
        return;
      }
      if (this.stage === 'circle') {
        w.anim = 'glide'; w.lift = h;
        // drift over you (out of reach), dropping rings
        if (t && !t.dead) {
          const to = V.make(t.ch.position.x - ch.position.x, 0, t.ch.position.z - ch.position.z);
          const d = V.len(to);
          if (d > 2) ch.position = V.add(ch.position, V.scale(to, Math.min(d - 2, (m.speed || 5) / 60) / d));
          ch.setFaceDirection(to);
        }
        if (this.moodT >= this.dropAt && t && !t.dead) {
          this.dropAt = this.moodT + (m.drop_every || 1.6);
          const drop = m.drop || { count: 1, radius: 2.4, spread: 0, windup: 1.1, damage: 30, fx: 'rocks' };
          const at = this._insideRoom(V.copy(t.ch.position), drop.radius * 0.5);
          const hw = drop.windup * cw.diff().enemy_windup;
          this.hazards.push({ at, radius: drop.radius, t0: cw.time, wind: hw, damage: drop.damage, fx: drop.fx });
          cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(at), radius: drop.radius, time: hw, who: c });
          cw.events.push({ type: 'fx', fx: 'fall', at: V.copy(at), time: hw, color: drop.fx });
        }
        if (this.moodT >= (m.time || 7) * this._quick()) {
          // dive: a line from where it is (on the ground below it) toward you
          this.stage = 'dive';
          const d = m.dive || { length: 12, width: 2.6, windup: 1.0, damage: 40, knockback: 5, speed: 16 };
          this.diveSpec = d;
          const tt = t && !t.dead ? t : null;
          this.dir = tt ? flatTo(ch.position, tt.ch.position) : V.make(0, 0, 1);
          this.from = V.copy(ch.position);
          this.len = Math.min(d.length, (tt ? flatDist(ch.position, tt.ch.position) : 0) + 4);
          // (it lands inside its room)
          while (this.len > 2 && flatDist(V.add(this.from, V.scale(this.dir, this.len)), this.room.centre) > this.room.spec.r - 2) this.len -= 0.5;
          this.wind = d.windup * cw.diff().enemy_windup;
          this.moodT = 0;
          this.hit = false;
          cw.events.push({ type: 'telegraph', shape: 'line', at: V.copy(ch.position), dir: V.copy(this.dir), length: this.len, width: d.width, time: this.wind, who: c });
        }
        return;
      }
      if (this.stage === 'dive') {
        const d = this.diveSpec;
        ch.setFaceDirection(this.dir);
        if (this.moodT < this.wind) { w.anim = 'glide'; w.lift = h * (1 - 0.3 * this.moodT / this.wind); return; }
        const k = Math.min(1, (this.moodT - this.wind) / (this.len / d.speed));
        ch.position = V.make(this.from.x + this.dir.x * this.len * k, ch.position.y, this.from.z + this.dir.z * this.len * k);
        w.anim = 'glide'; w.lift = h * 0.7 * (1 - k);
        if (k > 0.5) { c.hidden = false; }
        if (!this.hit && t && !t.dead && k > 0.3 && C.edgeDist(ch, t.ch) < 0.6) {
          this.hit = true;
          cw.dealDamage(c, t, d.damage * c.power * cw.diff().enemy_damage, { kind: 'charge' });
          if (!t.dead) t.ch.applyKnockback(this.dir, d.knockback);
        }
        if (k >= 1) {
          ch.ghost = false; c.hidden = false; w.lift = 0;
          cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(ch.position), radius: 2.6, color: 'stone' });
          cw.events.push({ type: 'boss', what: 'land', who: c, line: m.land_line || `${this.spec.name} crashes down: it's dazed!` });
          this.stage = 'dazed';
          this.moodT = 0;
        }
        return;
      }
      // dazed on the ground: the time to hit it
      w.anim = 'stunned'; w.lift = 0;
      ch.setMoveInput(V.make(), false);
      if (this.moodT >= (m.dazed || 3)) this._done();
    }

    // ---------------------------------------------------------------- round 38: the newer moves
    // A row of bursts from it toward you (and on past you): roots, a crack in the stone, slag. Each lands `gap` s
    // after the one before, so the row runs at you: step to the side.
    _quake(m, t) {
      const c = this.beast, ch = c.ch, cw = this.cw;
      this.wind = 0.7;
      cw.events.push({ type: 'boss', what: 'cast', who: c, name: m.name, fx: m.fx });
      const hw = m.windup * cw.diff().enemy_windup, step = m.step || 2, gap = m.gap || 0.12, R = m.radius || 1.6;
      const dir0 = flatTo(ch.position, t.ch.position), len = Math.min(m.length || 14, flatDist(ch.position, t.ch.position) + (m.past || 4));
      const rows = m.rows || 1, base = Math.atan2(dir0.x, dir0.z);
      ch.setFaceDirection(dir0);
      for (let r = 0; r < rows; r++) {
        const a = base + (rows > 1 ? (r / (rows - 1) - 0.5) * 2 * (m.fan || 25) * DEG : 0);
        const dir = V.make(Math.sin(a), 0, Math.cos(a)), group = new Set();
        let last = null;
        for (let k = 0, d = Math.max(step, ch.def.capsule_radius + R * 0.6); d <= len + 1e-6; k++, d += step) {
          const at = this._insideRoom(V.make(ch.position.x + dir.x * d, t.ch.position.y, ch.position.z + dir.z * d), R * 0.5);
          if (last && flatDist(at, last) < step * 0.5) break;           // (up against the room's edge)
          last = at;
          const h = { at, radius: R, t0: cw.time + k * gap, wind: hw, damage: m.damage, fx: m.fx, group, knock: m.knockback || 0,
            pool: m.pool ? { life: m.pool.life || 4, dps: m.pool.dps || 10 } : null };
          this.hazards.push(h);
          cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(at), radius: R, time: hw + k * gap, who: c, fx: m.fx });
        }
      }
    }

    // Caught in a net, a bola, roots (`s`: hold s, slow: what share of your speed you keep).
    _snare(o, s) {
      const cw = this.cw, hold = s.hold || 2;
      o.snareUntil = Math.max(o.snareUntil || 0, cw.time + hold);
      o.snareSlow = s.slow !== undefined ? s.slow : 0.2;
      cw.events.push({ type: 'boss', what: 'snared', who: this.beast, target: o, hold, fx: s.fx || 'thorn' });
    }

    // Snap traps round you (not right under you): they arm after a moment (update() springs them).
    _layTraps(m, t) {
      const c = this.beast, cw = this.cw;
      this.wind = 0.6;
      cw.events.push({ type: 'boss', what: 'cast', who: c, name: m.name, fx: m.fx || 'steel' });
      const n = Math.min(m.count || 3, (m.most || 6) - this.traps.length), spread = m.spread || 5;
      const a0 = cw.random() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / Math.max(1, n)) * Math.PI * 2 + (cw.random() - 0.5) * 0.8, d = spread * (0.45 + 0.55 * cw.random());
        const at = this._insideRoom(V.make(t.ch.position.x + Math.cos(a) * d, 0, t.ch.position.z + Math.sin(a) * d), 0.6);
        at.y = this._floorY(at.x, at.z);
        const tr = { id: ++this.trapSeq, at, radius: m.radius || 1.0, armAt: cw.time + (m.arm || 1.0), until: cw.time + (m.life || 20),
          damage: m.damage, hold: m.hold || 2, slow: m.slow !== undefined ? m.slow : 0.1, fx: m.fx || 'steel' };
        this.traps.push(tr);
        cw.events.push({ type: 'fx', fx: 'trap', trap: tr, fight: this, at: V.copy(at), radius: tr.radius, color: tr.fx });
      }
    }

    // Vanish, a ring behind you, and it strikes out of it (`count`: again).
    _blink() {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move, t = cw.player;
      c.action = null;
      c.swingLeft = Math.max(c.swingLeft, 0.3);
      ch.setMoveInput(V.make(), false);
      if (this.stage === 'fade') {
        this._hold('warn', Math.min(1, this.moodT / 0.35));
        if (this.moodT >= 0.35) {
          if (!t || t.dead) { this._done(); return; }
          c.hidden = true; c.vanish = true; ch.ghost = true;
          this.stage = 'lock';
          this._aimBlink(m, t);
        }
        return;
      }
      if (this.stage === 'lock') {
        if (this.moodT >= this.wind) {
          ch.position = V.make(this.to.x, this.to.y + 0.05, this.to.z);
          ch.velocity = V.make();
          c.hidden = false; c.vanish = false; ch.ghost = false;
          if (t && !t.dead) ch.setFaceDirection(flatTo(ch.position, t.ch.position));
          this._blast(this.to, m.radius, m.damage, m.knockback || 2, 'blink');
          cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.to), radius: m.radius, color: m.fx || 'shadow' });
          cw.events.push({ type: 'boss', what: 'strike', who: c, name: m.name, at: V.copy(this.to), fx: m.fx || 'shadow' });
          this.stage = 'after';
          this.moodT = 0;
        }
        return;
      }
      this._hold('attack', 0.8);
      if (this.moodT >= 0.5) {
        if (this.chainLeft > 0 && t && !t.dead) {
          this.chainLeft--;
          c.hidden = true; c.vanish = true; ch.ghost = true;
          cw.events.push({ type: 'boss', what: 'blink', who: c, name: m.name, at: V.copy(ch.position), fx: m.fx || 'shadow', again: true });
          this.stage = 'lock';
          this._aimBlink(m, t);
          return;
        }
        this._done();
      }
    }

    // Where it comes out: `behind` m behind you (from where you face; or past you, from where it stood).
    _aimBlink(m, t) {
      const c = this.beast, cw = this.cw;
      let back = V.scale(t.ch.getFacingDirection(), -1);
      if (Math.hypot(back.x, back.z) < 0.1) back = flatTo(c.ch.position, t.ch.position);
      const b = m.behind || 1.8;
      const at = this._insideRoom(V.make(t.ch.position.x + back.x * b, 0, t.ch.position.z + back.z * b), 0.8);
      at.y = this._floorY(at.x, at.z);
      this.to = at;
      this.wind = this._wind(m);
      this.moodT = 0;
      cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(at), radius: m.radius, time: this.wind, who: c, fx: m.fx });
    }

    // Shield up: it turns to you slowly (`turn` degrees a second) and walks in (`walk` of its pace); blows from
    // in front barely land (taken()). Then it lowers the shield and bashes what's in front (`bash`).
    _guard(dt) {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move, t = cw.player, w = c.wild;
      c.action = null;
      c.swingLeft = Math.max(c.swingLeft, 0.3);
      if (this.stage === 'up') {
        if (t && !t.dead) {
          const f = this.dir || ch.getFacingDirection(), want = flatTo(ch.position, t.ch.position);
          const a0 = Math.atan2(f.x, f.z), a1 = Math.atan2(want.x, want.z);
          let d = a1 - a0;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const turn = (m.turn || 80) * DEG * dt, a = a0 + Math.max(-turn, Math.min(turn, d));
          this.dir = V.make(Math.sin(a), 0, Math.cos(a));
          ch.setFaceDirection(this.dir);
          ch.speedScale = m.walk || 0.45;
          ch.setMoveInput(C.edgeDist(ch, t.ch) > 1.0 && Math.abs(d) < 0.5 ? this.dir : V.make(), false);
        } else ch.setMoveInput(V.make(), false);
        if (w) { w.anim = ch.getHorizontalSpeed() > 0.3 ? 'walk' : 'warn'; w.act = 0.6; }
        if (this.moodT >= this.wind) {
          ch.speedScale = 1;
          ch.setMoveInput(V.make(), false);
          if (!m.bash) { this._done(); return; }
          this.stage = 'bash';
          this.moodT = 0;
          this.hit = false;
          this.bashWind = (m.bash.windup || 0.6) * cw.diff().enemy_windup * this._quick();
          cw.events.push({ type: 'telegraph', shape: 'cone', at: V.copy(ch.position), dir: V.copy(this.dir), range: m.bash.range || 4, angle: m.bash.angle || 90, time: this.bashWind, who: c });
          cw.events.push({ type: 'boss', what: 'guard_down', who: c, name: m.bash.name });
        }
        return;
      }
      ch.setFaceDirection(this.dir);
      this._hold(this.hit ? 'attack' : 'warn', this.hit ? 0.7 : Math.min(1, this.moodT / this.bashWind));
      if (!this.hit && this.moodT >= this.bashWind) {
        this.hit = true;
        this._coneStrike(Object.assign({ range: 4, angle: 90, damage: 30, knockback: 4, fx: 'steel' }, m.bash));
      }
      if (this.moodT >= this.bashWind + 0.45) this._done();
    }

    // It stops and heals; hurt it enough meanwhile (or stun it) and the mending breaks.
    _mend(dt) {
      const c = this.beast, cw = this.cw, m = this.move;
      if (this.stage === 'dazed') {
        this._hold('stunned', 0);
        if (this.moodT >= (m.dazed || 2.5)) this._done();
        return;
      }
      this._hold('roar', 0.35 + 0.15 * Math.sin(this.moodT * 5));
      const lost = this.mendBase + this.mendHealed - c.health;
      if (lost >= c.maxHealth * (m.breaks || 0.04) || c.stunLeft > 0) {
        this.stage = 'dazed';
        this.moodT = 0;
        c.stunLeft = Math.max(c.stunLeft, m.dazed || 2.5);
        cw.events.push({ type: 'boss', what: 'mend_broken', who: c, line: m.broken_line || `${this.spec.name}'s mending breaks: it reels!` });
        cw.events.push({ type: 'stun', who: c, seconds: m.dazed || 2.5 });
        return;
      }
      this.tick -= dt;
      if (this.tick <= 0) {
        this.tick += 0.5;
        this.mendHealed += cw.heal(c, c.maxHealth * (m.heal || 0.12) * 0.5 / this.wind);
      }
      if (this.moodT >= this.wind) {
        cw.events.push({ type: 'boss', what: 'mended', who: c, healed: this.mendHealed });
        this._done();
      }
    }

    // A grip on you: drains you while you stay near; get far enough away and it snaps.
    _tether(dt) {
      const c = this.beast, ch = c.ch, cw = this.cw, m = this.move, t = cw.player;
      if (this.stage === 'dazed') {
        this._hold('stunned', 0);
        if (this.moodT >= (m.dazed || 1.5)) this._done();
        return;
      }
      if (!t || t.dead) { this._done(); return; }
      ch.setFaceDirection(flatTo(ch.position, t.ch.position));
      this._hold('roar', 0.6);
      if (flatDist(ch.position, t.ch.position) > (m.range || 9)) {
        this.stage = 'dazed';
        this.moodT = 0;
        c.stunLeft = Math.max(c.stunLeft, m.dazed || 1.5);
        cw.events.push({ type: 'boss', what: 'tether_snap', who: c, line: m.snap_line || `The grip snaps: ${this.spec.name} staggers!` });
        return;
      }
      this.tick -= dt;
      if (this.tick <= 0) {
        this.tick += 0.5;
        const got = cw.dealDamage(c, t, (m.dps || 12) * 0.5 * c.power * cw.diff().enemy_damage, { kind: 'drain', roll: false });
        if (got > 0 && m.leech) cw.heal(c, c.maxHealth * m.leech);
      }
      if (this.moodT >= this.wind) this._done();
    }

    // The floor's height at (x, z): the land's (a world boss: the host knows it) or the dungeon's.
    _floorY(x, z) {
      if (this.room.spec.high) return this.room.centre.y;                 // (round 25: its floor, up in a keep)
      if (this.host.groundY) return this.host.groundY(x, z);
      return ((this.host.spec && this.host.spec.origin) || [0, 0, 0])[1];
    }

    _callBrood(m, t) {
      const cw = this.cw, c = this.beast, room = this.room;
      const n = Math.min(m.count || (m.roles ? m.roles.length : 2), (m.most || 99) - this.broodAlive().length);
      if (n <= 0) return;
      for (let k = 0; k < n; k++) {
        let pos;
        if (m.roles && this.host.wayIn) {
          // bandits come running in from the way in
          const back = this.host.wayIn(room, room.spec.r - 2.5);
          const x = room.centre.x + back.x + (k - (n - 1) / 2) * 2.2 * (back.z / (V.len(back) || 1));
          const z = room.centre.z + back.z - (k - (n - 1) / 2) * 2.2 * (back.x / (V.len(back) || 1));
          pos = V.make(x, this._floorY(x, z), z);
        } else {
          // from the edge of the room, on the far side from you
          const a = Math.atan2(t.ch.position.z - room.centre.z, t.ch.position.x - room.centre.x) + Math.PI + (k - (n - 1) / 2) * 0.7;
          pos = this._insideRoom(V.make(room.centre.x + Math.cos(a) * room.spec.r, 0, room.centre.z + Math.sin(a) * room.spec.r), 0.8);
          pos.y = this._floorY(pos.x, pos.z);
        }
        if (m.roles) this.brood.push(this._spawnHelper(m.roles[k % m.roles.length], pos, t, m));
        else if (WILD[m.species]) this.brood.push(this._spawnPup(m.species, WILD[m.species], pos, t));
      }
      cw.events.push({ type: 'boss', what: 'call', who: c, line: m.line || this.spec.lines.call || `${this.spec.name} calls for help!` });
    }

    // A bandit of the boss's gang (a chief's call), on its usual brain.
    _spawnHelper(role, pos, t, m) {
      const cw = this.cw, c = this.beast;
      const faction = m.faction || this.spec.faction || (this.host.spec && this.host.spec.faction);
      const id = `${faction}_${role}`;
      const level = m.level || (this.host.helperLevel ? this.host.helperLevel() : this.level);
      const back = flatTo(pos, this.room.centre);
      // the boss and its helpers are one group, so a helper that can't get a hit in stays in the fight
      // while the boss trades blows with you (combat.js stall_give_up)
      const a = cw.spawn(id, [pos.x, pos.y, pos.z], { yaw: Math.atan2(back.x, back.z), leash: this.room.spec.r + 8, level, hostileTo: t, group: this.party });
      if (this.host.toughen) this.host.toughen(a);
      a.den = this.room;
      a.helperOf = c;
      this.party.push(a);
      return a;
    }

    _spawnPup(species, prof, pos, t) {
      const cw = this.cw, size = (this.spec.brood_size || {})[species] || { height: 1, radius: 0.5 };
      const def = Object.assign({}, S.DEFINITION_DEFAULTS, {
        id: species, display_name: prof.name, move_speed: prof.move_speed, sprint_speed: prof.run_speed, acceleration: 14,
        deceleration: 18, turn_speed: 6, air_dash: false, jump_velocity: 0,
        capsule_radius: Math.min(0.6, size.radius * 0.75), capsule_height: Math.max(0.6, size.height),
      });
      const ch = new S.GameCharacter(def, [pos.x, pos.y + 0.05, pos.z], new BroodController());
      cw.world.characters.push(ch);
      const c = cw.add(ch, Object.assign({ id: species }, prof, { faction: 'enemy', behaviour: 'brood' }));
      // a pup is a level under the first chambers (or the boss's level less five out in the land)
      const L = DATA.levels, lv = Math.max(1, ((this.host.spec && this.host.spec.levels) || [this.level - 4])[0] - 1);
      c.level = lv;
      c.power = L ? C.levelPower((L.wild || {})[species] || 1, lv) : 1;
      c.hpScale = L ? C.levelHealth((L.wild || {})[species] || 1, lv) : 1;
      c.maxHealth = c.health = Math.round(prof.max_health * cw.diff().enemy_health * c.hpScale);
      c.group = this.party;
      this.party.push(c);
      c.wild = { species, anim: 'run', act: 0, seed: cw.random(), t: 0, brood: true };
      c.despawn = true;
      cw.events.push({ type: 'spawn', ch, who: c, id: species });
      cw.becomeHostile(c, t);
      return c;
    }

    // The ward: `count` pylons rise round the room; while any stands the boss can't be hurt.
    _raisePylons(m) {
      const cw = this.cw, room = this.room, c = this.beast;
      const prof = { name: m.name || 'Pylon', max_health: m.health || 600, faction: 'enemy', behaviour: 'totem',
        attack: { damage: 0, interval: 99, reach: 0, windup: 0.1 }, move_speed: 0, run_speed: 0 };
      for (let k = 0; k < m.count; k++) {
        const a = (k / m.count) * Math.PI * 2 + 0.4;
        const px = room.centre.x + Math.cos(a) * room.spec.r * (m.at || 0.62), pz = room.centre.z + Math.sin(a) * room.spec.r * (m.at || 0.62);
        const pos = V.make(px, this._floorY(px, pz), pz);
        const def = Object.assign({}, S.DEFINITION_DEFAULTS, { id: 'pylon', display_name: prof.name, move_speed: 0, sprint_speed: 0,
          acceleration: 0, deceleration: 99, turn_speed: 0, air_dash: false, jump_velocity: 0, capsule_radius: 0.7, capsule_height: 2.6 });
        const ch = new S.GameCharacter(def, [pos.x, pos.y + 0.05, pos.z], new StillController());
        cw.world.characters.push(ch);
        const p = cw.add(ch, Object.assign({ id: 'pylon' }, prof));
        p.maxHealth = p.health = Math.round(prof.max_health * cw.diff().enemy_health * c.hpScale);
        p.wild = { species: m.model || 'riftpylon', anim: 'idle', act: 0, seed: cw.random(), t: 0, totem: true };
        p.group = this.party;
        cw.events.push({ type: 'spawn', ch, who: p, id: 'pylon' });
        this.pylons.push(p);
      }
      this.wardUp = true;
      cw.events.push({ type: 'boss', what: 'ward', who: c, line: m.line || this.spec.lines.ward || `${this.spec.name} raises a ward: break the pylons!` });
    }

    // Stay in its room: chase you inside it; wait at its edge if you are outside (you come back to it).
    _chase(t, dt) {
      const c = this.beast, ch = c.ch, w = c.wild;
      const gap = C.edgeDist(ch, t.ch), to = flatTo(ch.position, t.ch.position);
      const out = V.make(ch.position.x - this.room.centre.x, 0, ch.position.z - this.room.centre.z);
      const edge = this.room.spec.r - ch.def.capsule_radius - 0.5;
      const outward = V.len(out) > edge && out.x * to.x + out.z * to.z > 0;
      if (c.action || gap <= c.attack().reach * 0.8 || outward) {
        ch.setMoveInput(V.make(), false);
        ch.setFaceDirection(to);
        this.stuck = 0;
      } else {
        // pressed against a pillar between you and it: round it
        this.stuck = ch.getHorizontalSpeed() < 0.3 ? (this.stuck || 0) + dt : 0;
        if (this.stuck > 0.5 && !this.round) {
          const side = this.cw.random() < 0.5 ? 1 : -1;
          this.round = { dir: V.make(-to.z * side, 0, to.x * side), until: this.cw.time + 0.9 };
        }
        if (this.round && this.cw.time < this.round.until) ch.setMoveInput(V.norm(V.add(this.round.dir, V.scale(to, 0.35))), true);
        else { this.round = null; ch.setMoveInput(to, gap > 6); }
      }
      if (w) {
        w.anim = c.action ? 'attack' : (ch.getHorizontalSpeed() > 0.4 ? (gap > 6 ? 'run' : 'walk') : 'idle');
        w.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0;
      }
    }

    _reset() {
      const c = this.beast, cw = this.cw;
      for (const b of this.brood.concat(this.pylons)) if (cw.combatants.indexOf(b) >= 0) cw.remove(b);
      this.brood = [];
      this.party = [c];
      this.pylons = [];
      this.hazards = [];
      this.pools = [];
      this.traps = [];
      this.wardUp = false;
      c.vanish = false;
      c.ch.speedScale = 1;
      c.hidden = false;
      c.immune = false;
      c.ch.ghost = false;
      if (c.wild) { c.wild.sink = 0; c.wild.lift = 0; } else c.lift = 0;
      c.rate = 1;
      c.spin = 0;
      c.stunLeft = 0;
      if (this.spec.run_speed) c.ch.def.sprint_speed = this.spec.run_speed;
      c.state = 'returning';
      c.target = null;
      c.action = null;
      this._fresh();
      cw.events.push({ type: 'boss', what: 'reset', who: c, line: this.spec.lines.reset });
    }

    _goHome(dt) {
      const c = this.beast, ch = c.ch, w = c.wild;
      // (round 25: a boss up on a floor that came down off it (or can't find its way back) is back in its place after a moment)
      if (this.room.spec.high) {
        this.homeT = (this.homeT || 0) + (dt || 1 / 60);
        if (Math.abs(ch.position.y - c.home.y) > 1.5 || this.homeT > 8) {
          ch.position.x = c.home.x; ch.position.y = c.home.y + 0.05; ch.position.z = c.home.z;
          if (ch.velocity) { ch.velocity.x = 0; ch.velocity.y = 0; ch.velocity.z = 0; }
        }
      }
      const to = V.make(c.home.x - ch.position.x, 0, c.home.z - ch.position.z);
      if (Math.hypot(to.x, to.z) < 0.8) {
        this.homeT = 0;
        c.state = 'neutral';
        c.health = c.maxHealth;
        ch.setMoveInput(V.make(), false);
        ch.setFaceDirection(V.make(Math.sin(c.homeYaw), 0, Math.cos(c.homeYaw)));
        if (w) w.anim = 'idle';
        return;
      }
      ch.setMoveInput(V.norm(to), false);
      if (w) w.anim = 'walk';
    }
  }

  const api = { BossFight, BeastFight: BossFight, BossController, BeastController: BossController, BroodController, BOSSES, BEASTS: BOSSES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxBosses = api;
})(typeof window !== 'undefined' ? window : globalThis);
