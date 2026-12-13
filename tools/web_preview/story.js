// Round 14 (owner, 2026-10-27): "Add a bit of story telling in parts. Events that make up a bit of a
// story. people saying things, bad guys giving up when they see a golden weapon stuff like that."
// Browser Lab only so far. The words and the scenes are data (combat_data.json "story", written from
// tools/asset_gen/story_events_data.py); this file decides who says what, and when.
//
// - Barks: what townsfolk, traders and bandits say in a bubble over their heads (pick a line, with a
//   rest between lines so nobody chatters).
// - Story: the small scenes. It never touches the 3D page itself: update() returns a list of things
//   for the page to do ({do: 'cast' | 'foes' | 'say' | 'fight' | 'give' | 'walk' | 'leave' | 'gone'}),
//   and the page tells it how many foes are still standing (ctx.foesLeft). That keeps it testable.
(function (root) {
  'use strict';
  const DATA = root.RPGX_COMBAT || require('./combat_data.json');
  const ST = DATA.story || { barks: {}, events: [], stages: [], voices: {}, yield: {} };

  const pickFrom = (list, random) => list[Math.floor(random() * list.length) % list.length];
  // How long a line stays up: long enough to read it (and, read aloud, to hear it).
  const lineTime = (text) => Math.max(2.4, Math.min(9, 1.1 + text.length * 0.058));

  // The story stage ('early', 'mid', 'late') from the main story quests handed in (a Set of ids).
  function stageOf(done) {
    let out = 'early';
    for (const [name, step] of ST.stages || []) if (!step || done.has(step)) out = name;
    return out;
  }

  // ------------------------------------------------------------------ barks
  class Barks {
    constructor(random = Math.random) {
      this.random = random;
      this.rest = new Map();        // who -> time they may speak again
      this.last = new Map();        // who -> the line they said last (never the same twice running)
    }
    // A townsperson at `place`: a line for the stage the story is at (lines of earlier stages count too).
    folk(who, place, stage, now) {
      const P = (ST.barks.folk || {})[place];
      if (!P) return null;
      // the lines of every stage reached count; those of the last two, twice (the news, more often)
      // (round 26: more stages: 'waking', 'dark', 'end')
      const lines = [...(P.any || [])], order = (ST.stages || []).map((s) => s[0]), at = order.indexOf(stage);
      for (let i = 1; i <= at; i++) { const L = P[order[i]] || []; lines.push(...L); if (i >= at - 1) lines.push(...L); }
      return this._say(who, lines, now, 25 + this.random() * 20);
    }
    trader(who, trader, now) { return this._say(who, (ST.barks.trader || {})[trader] || [], now, 90); }
    // A bandit of `group`: kind 'aggro' | 'hurt' | 'yield' | 'stand'; {weapon} is the golden weapon's name.
    bandit(who, group, kind, now, weapon = '') {
      const own = ((ST.barks[group] || {})[kind]) || [], all = ((ST.barks.bandit || {})[kind]) || [];
      const lines = own.length && this.random() < 0.5 ? own : all.concat(own);
      const line = this._say(who, lines, now, kind === 'yield' ? 0 : 6);
      return line && line.replace(/\{weapon\}/g, weapon || 'that');
    }
    _say(who, lines, now, rest) {
      if (!lines.length || (this.rest.get(who) || 0) > now) return null;
      let line = pickFrom(lines, this.random);
      if (lines.length > 1 && line === this.last.get(who)) line = lines[(lines.indexOf(line) + 1) % lines.length];
      this.rest.set(who, now + rest);
      this.last.set(who, line);
      return line;
    }
  }

  // ------------------------------------------------------------------ the scenes
  // Where a scene happens: {x, z} (and the way it faces, `yaw`), from its `at` (see the data file).
  // `places`: id -> {x, z}; `mouths`: dungeon id -> {x, z, yaw} (where you come out, facing away).
  function spotOf(at, places, mouths) {
    if (!at) return null;
    if (at.mouth) {
      const m = mouths[at.mouth];
      if (!m) return null;
      const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), along = at.along || 0, side = at.side || 0;
      return { x: m.x + fx * along - fz * side, z: m.z + fz * along + fx * side, yaw: m.yaw + Math.PI };
    }
    const p = places[at.place];
    if (!p) return null;
    const t = at.toward ? places[at.toward] : null;
    let fx = 0, fz = 1;
    if (t) { const l = Math.hypot(t.x - p.x, t.z - p.z) || 1; fx = (t.x - p.x) / l; fz = (t.z - p.z) / l; }
    const d = at.dist || 0, side = at.side || 0;
    return { x: p.x + fx * d - fz * side, z: p.z + fz * d + fx * side, yaw: Math.atan2(-fx, -fz) };
  }

  // Does a line's `if` hold? ctx: level, done (Set), wbossDown(id), raidDone.
  function holds(cond, ctx) {
    if (!cond) return true;
    if (cond.level_below != null && !(ctx.level < cond.level_below)) return false;
    if (cond.level_from != null && !(ctx.level >= cond.level_from)) return false;
    if (cond.done && !ctx.done.has(cond.done)) return false;
    if (cond.not_done && ctx.done.has(cond.not_done)) return false;
    if (cond.wboss_down && !ctx.wbossDown(cond.wboss_down)) return false;
    if (cond.wboss_up && ctx.wbossDown(cond.wboss_up)) return false;
    if (cond.raid_done && !ctx.raidDone) return false;
    if (cond.raid_not_done && ctx.raidDone) return false;
    return true;
  }
  function allowed(ev, ctx) {
    const w = ev.when || {};
    if (w.after && !ctx.done.has(w.after)) return false;
    if (w.before && ctx.done.has(w.before)) return false;
    if (w.level && (ctx.level < w.level[0] || ctx.level > w.level[1])) return false;
    return true;
  }

  const NEAR = 70, GONE = 110, MESSENGER_WAIT = 12, POST_REST = 75;

  class Story {
    // places / mouths: see spotOf. random: the page's random numbers.
    constructor({ places = {}, mouths = {}, random = Math.random, events = ST.events || [] } = {}) {
      this.places = places;
      this.mouths = mouths;
      this.random = random;
      this.events = events;
      this.done = new Set();          // scenes and messengers that have happened (saved)
      this.flags = new Set();         // things the page tells it ('raid_done', 'wboss:<id>' once one has fallen; saved)
      // Round 26: the hidden meter (owner: "the way you resolve some of the quests should influence the hidden meter").
      // One number from -100 to 100, never shown to the player: low, the road to the World Destroyer (hatred, greed,
      // taking what is not yours: the near-default fall); around the middle, refusing both (the old world returns over
      // the new); high, the hard road where old and new join and the Formless ends. Moved by the choices quests end with
      // (`choices` in a quest); `chose` keeps which you took (one each, saved).
      this.meter = 0;
      this.chose = {};
      this.live = new Map();          // event id -> what is going on with it now
      this.waitFor = new Map();       // messenger id -> when it may come (it waits a little after its step)
      this.out = [];
    }

    save() { return { done: [...this.done], flags: [...this.flags], meter: this.meter, chose: { ...this.chose } }; }
    load(data) {
      this.clear(); this.done = new Set((data && data.done) || []); this.flags = new Set((data && data.flags) || []); this.waitFor.clear();
      this.meter = (data && typeof data.meter === 'number') ? data.meter : ((ST.meter || {}).start || 0);
      this.chose = (data && data.chose) || {};
    }
    // Round 26: a quest ended with choice `c` ({id, meter, flag}): kept, the meter moved, its flags set. Gives the move
    // (0 when this quest's choice was made before).
    choose(questId, c) {
      if (!c || this.chose[questId]) return 0;
      this.chose[questId] = c.id;
      const M = ST.meter || { min: -100, max: 100 };
      const before = this.meter;
      this.meter = Math.max(M.min, Math.min(M.max, this.meter + (c.meter || 0)));
      for (const f of [].concat(c.flag || [])) this.flags.add(f);
      return this.meter - before;
    }
    // Where the meter leans now: 'fall' (toward the World Destroyer: where it starts, the near-default), 'refuse' (from
    // `refuse` up: the World Destroyer refused, the old world returns over the new), 'mend' (from `mend` up: old and new
    // together, the Formless ended). The last step's choice to refuse needs the meter at `refuse` or more.
    leaning() {
      const M = Object.assign({ refuse: 25, mend: 60 }, ST.meter || {});
      return this.meter >= M.mend ? 'mend' : this.meter >= M.refuse ? 'refuse' : 'fall';
    }
    // Lab tools: play this scene now, whatever the story says (again, if it has happened already).
    force(id) {
      if (this.live.has(id)) this._end(id, false);
      this.done.delete(id);
      this.forced = id;
      this.waitFor.set(id, -Infinity);
    }
    // Take everything out (going into a dungeon, loading a save): the page removes what it put in.
    clear() {
      for (const id of [...this.live.keys()]) this._end(id, false);
    }

    // ctx: {x, z, level, done (Set of main story quests handed in), inDungeon, fighting, wbossDown(id),
    //       raidDone, foesLeft(eventId), arrived(eventId) (a runner has reached you), now,
    //       area (the area you are in, or null in the dig camp's land)}
    update(dt, ctx) {
      for (const ev of this.events) {
        const L = this.live.get(ev.id);
        if (L) { this._run(ev, L, dt, ctx); continue; }
        if (ctx.inDungeon || this.done.has(ev.id) || (this.forced !== ev.id && !allowed(ev, ctx))) continue;
        if (ev.kind === 'messenger') this._maybeMessenger(ev, ctx);
        else this._maybeStart(ev, ctx);
      }
      const out = this.out;
      this.out = [];
      return out;
    }

    _maybeStart(ev, ctx) {
      const spot = spotOf(ev.at, this.places, this.mouths);
      if (!spot || Math.hypot(ctx.x - spot.x, ctx.z - spot.z) > NEAR) return;
      if (ev.kind === 'post' && !this._lines(ev.lines, ctx).length) return;
      const L = { spot, phase: 'wait', queue: [], t: 0, said: 0, restUntil: 0, saidKey: null };
      this.live.set(ev.id, L);
      for (const c of ev.cast || []) {
        const off = c.at || [0, 0], fx = Math.sin(spot.yaw), fz = Math.cos(spot.yaw);
        // `at` is [right, ahead] of the spot's facing
        this.out.push({ do: 'cast', ev: ev.id, who: c.id, spec: c, x: spot.x + fz * off[0] + fx * off[1], z: spot.z - fx * off[0] + fz * off[1],
          yaw: c.face ? spot.yaw + Math.atan2(c.face[0], c.face[1]) : spot.yaw });
      }
      if ((ev.foes || []).length) {
        const fx = Math.sin(spot.yaw), fz = Math.cos(spot.yaw);
        this.out.push({ do: 'foes', ev: ev.id, level: ev.level || 1,
          list: ev.foes.map((f, i) => ({ id: f.id, who: 'foe' + i, x: spot.x + fz * f.at[0] + fx * f.at[1], z: spot.z - fx * f.at[0] + fz * f.at[1], yaw: spot.yaw + Math.PI })) });
      }
    }

    _maybeMessenger(ev, ctx) {
      if (ctx.fighting || (ev.area !== undefined && ev.area !== ctx.area)) return;
      if (!this.waitFor.has(ev.id)) { this.waitFor.set(ev.id, ctx.now + MESSENGER_WAIT); return; }
      if (ctx.now < this.waitFor.get(ev.id)) return;
      // the runner comes from 16 m away, to one side of you
      const a = this.random() * Math.PI * 2, x = ctx.x + Math.sin(a) * 16, z = ctx.z + Math.cos(a) * 16;
      const L = { spot: { x, z, yaw: a + Math.PI }, phase: 'come', queue: [], t: 0, said: 0, restUntil: 0 };
      this.live.set(ev.id, L);
      const c = ev.cast[0];
      this.out.push({ do: 'cast', ev: ev.id, who: c.id, spec: c, x, z, yaw: a + Math.PI });
      this.out.push({ do: 'walk', ev: ev.id, who: c.id, to: 'player' });
    }

    _lines(lines, ctx) { return (lines || []).filter((l) => holds(l.if, ctx)); }

    // Queue lines to be said one after another (each waits for the one before to be read).
    _queue(L, lines) { for (const l of lines) L.queue.push(l); }

    _talk(ev, L, dt) {
      L.t -= dt;
      if (L.t > 0 || !L.queue.length) return;
      const l = L.queue.shift();
      if (l.give) this.out.push({ do: 'give', ev: ev.id, reward: l.give });
      this.out.push({ do: 'say', ev: ev.id, who: l.who, text: l.say, voice: !!l.voice, time: lineTime(l.say) });
      L.t = lineTime(l.say) + 0.35;
      L.said++;
    }

    _run(ev, L, dt, ctx) {
      const d = Math.hypot(ctx.x - L.spot.x, ctx.z - L.spot.z);
      if (ctx.inDungeon || d > GONE) {          // you went away: it ends (and, if it never got anywhere, comes again)
        this._end(ev.id, L.phase === 'over' || L.phase === 'after' || ev.kind === 'messenger');
        return;
      }
      this._talk(ev, L, dt);
      const talk = ev.talk || 10;
      if (ev.kind === 'post') {
        // says its piece each time you come up (a rest between), what fits where you are in the story
        if (L.phase === 'wait' && d < talk && ctx.now >= L.restUntil && !L.queue.length) {
          this._queue(L, this._lines(ev.lines, ctx));
          L.phase = 'talking';
        } else if (L.phase === 'talking' && !L.queue.length && L.t <= 0) {
          L.phase = 'wait';
          L.restUntil = ctx.now + POST_REST;
        }
        if (L.phase === 'wait' && d > talk + 12) L.restUntil = Math.min(L.restUntil, ctx.now);   // walk off and come back: they talk again
        return;
      }
      if (ev.kind === 'messenger') {
        if (L.phase === 'come' && ctx.arrived && ctx.arrived(ev.id)) { L.phase = 'talking'; this._queue(L, this._lines(ev.lines, ctx)); }
        else if (L.phase === 'talking' && !L.queue.length && L.t <= 0) {
          L.phase = 'over';
          this.done.add(ev.id);
          this.out.push({ do: 'leave', ev: ev.id });
          L.goneAt = ctx.now + 8;
        } else if (L.phase === 'over' && ctx.now > L.goneAt) this._end(ev.id, true);
        return;
      }
      // a scene
      const foes = (ev.foes || []).length;
      if (L.phase === 'wait' && d < talk) {
        L.phase = 'talking';
        this._queue(L, this._lines(ev.lines, ctx));
      } else if (L.phase === 'talking' && !L.queue.length && L.t <= 0) {
        if (foes) { L.phase = 'fight'; this.out.push({ do: 'fight', ev: ev.id }); }
        else this._after(ev, L, ctx);
      } else if (L.phase === 'talking' && foes && d < 6) {
        L.queue.length = 0; L.t = 0;                 // walk right up to them and the talking stops
        L.phase = 'fight';
        this.out.push({ do: 'fight', ev: ev.id });
      }
      if (L.phase === 'fight' && ctx.foesLeft(ev.id) === 0) this._after(ev, L, ctx);
      if (L.phase === 'after' && !L.queue.length && L.t <= 0) {
        L.phase = 'over';
        this.out.push({ do: 'leave', ev: ev.id });
        L.goneAt = ctx.now + (ev.stay || 10);
      }
      if (L.phase === 'over' && ctx.now > L.goneAt) this._end(ev.id, true);
    }

    _after(ev, L, ctx) {
      L.phase = 'after';
      this.done.add(ev.id);
      this._queue(L, this._lines(ev.won, ctx));
      this.out.push({ do: 'done', ev: ev.id, name: ev.name });
    }

    _end(id, done) {
      if (done) this.done.add(id);
      this.live.delete(id);
      this.out.push({ do: 'gone', ev: id });
    }
  }

  // Round 40 (owner, 2026-12-13: "Add a world that chamges visibly"): how dark the world looks. `steps`: main story steps
  // done, of `total`; `meter`: morale (-100..100); `M`: combat_data.json "mood". dread 0..1 (the story x M.story, low
  // morale x M.fall, less high morale x M.rise); hope 0..1 (morale above M.hope_from), less the dread.
  function mood(steps, total, meter, M) {
    if (!M) return { dread: 0, hope: 0 };
    const f = Math.max(0, Math.min(1, steps / Math.max(1, total)));
    const low = Math.max(0, -meter) / 100, high = Math.max(0, meter) / 100;
    const dread = Math.max(0, Math.min(1, f * M.story + low * M.fall - high * M.rise));
    const hope = Math.max(0, Math.min(1, (meter - (M.hope_from || 30)) / (100 - (M.hope_from || 30)))) * (1 - dread);
    return { dread, hope };
  }
  const api = { Barks, Story, stageOf, spotOf, holds, lineTime, mood, STORY: ST };
  if (typeof module !== 'undefined') module.exports = api;
  root.RPGxStory = api;
})(typeof window !== 'undefined' ? window : globalThis);
