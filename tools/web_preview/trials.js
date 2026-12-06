// Round 36 (round 28's plan, which the owner said yes to; owner 2026-12-06: "continue"): Rift Trials and the new kinds of
// quest, the parts that need no 3D page (app.js draws them, spawns the foes and pays).
//
// - Rift Trials (combat_data.json "rift_trials"): a ticket bought at a rift gate (Millford, Tidemark, Brightwater) opens a
//   timed fight at your level on a stone floor out in the rift: waves, then the Gatebreaker, then a chest. TrialRun is
//   its clock and its waves: the page calls tick(dt, alive, dead) every frame and acts on what it says (`events`).
// - The new quest kinds (combat_data.json "quest_tasks"; the quests' goal.kind): 'defend' a place from waves, 'hold' a
//   spot while foes come, 'chase' a thief and catch them, 'rescue' a captive from their guards before time runs out.
//   Small rules here (how many come, how fast a thief runs, how holding fills); the page runs them where the quest's
//   spot is (world quest_spots).
(function (root) {
  'use strict';
  const DATA = root.RPGX_COMBAT || require('./combat_data.json');
  const RT = DATA.rift_trials || null;
  const TK = DATA.quest_tasks || null;
  const TASK_KINDS = ['defend', 'hold', 'chase', 'rescue'];

  // ------------------------------------------------------------------ Rift Trials
  // What a ticket costs at a level.
  const ticket = (L, spec = RT) => Math.round(spec.ticket.base + spec.ticket.per_level * L);
  // What a won trial pays at a level, `used` seconds after the first wave: coins, a share of a level's experience, and
  // the chest (pieces of gear, their colour at the least); under par it pays more (MU's Blood Castle: the quicker, the
  // better).
  function payOf(L, used, spec = RT) {
    const P = spec.pay, fast = used <= spec.par;
    return {
      coins: Math.round((P.coins_base + P.coins_per_level * L) * (fast ? P.fast_coins : 1)),
      xp: P.xp * (fast ? P.fast_xp : 1),
      pieces: P.pieces + (fast ? 1 : 0),
      floor: fast ? P.fast_floor : P.floor,
      fast,
    };
  }
  // The foes of wave `i` as a flat list: [{beast|enemy, elite?, boss?}].
  function waveFoes(i, spec = RT) {
    const out = [];
    for (const f of spec.waves[i].foes) for (let k = 0; k < f.n; k++) out.push(Object.assign({}, f, { n: 1, elite: !!f.elite && k === 0 }));
    return out;
  }

  class TrialRun {
    constructor(level = 1, spec = RT) {
      this.spec = spec;
      this.level = level;
      this.state = 'countdown';      // countdown, wave, break, won, failed
      this.timer = spec.countdown;   // to the next wave (countdown, break)
      this.wave = -1;                // the wave on now (0-based)
      this.left = spec.time;         // the clock: seconds left, from the first wave on
      this.used = 0;
      this.why = null;               // failed: 'time', 'fell', 'left'
      this.events = [];              // {what: 'wave', wave, boss} | {what: 'break', wave, heal} | {what: 'won', used} | {what: 'failed', why}
    }
    get over() { return this.state === 'won' || this.state === 'failed'; }
    get waves() { return this.spec.waves.length; }
    // Every frame. `alive`: how many of the wave's foes still stand; `dead`: you fell.
    tick(dt, alive, dead = false) {
      if (this.over) return;
      if (dead) { this.fail('fell'); return; }
      if (this.state !== 'countdown') {
        this.left -= dt; this.used += dt;
        if (this.left <= 0) { this.left = 0; this.fail('time'); return; }
      }
      if (this.state === 'countdown' || this.state === 'break') {
        if ((this.timer -= dt) <= 0) this.next();
        return;
      }
      if (this.state === 'wave' && alive <= 0) {
        if (this.wave + 1 >= this.waves) { this.state = 'won'; this.events.push({ what: 'won', used: this.used }); return; }
        this.state = 'break'; this.timer = this.spec.break;
        this.events.push({ what: 'break', wave: this.wave + 1, heal: this.spec.heal });
      }
    }
    next() {
      this.wave++;
      this.state = 'wave';
      const W = this.spec.waves[this.wave];
      this.events.push({ what: 'wave', wave: this.wave, boss: !!W.boss, name: W.name });
    }
    fail(why) {
      if (this.over) return;
      this.state = 'failed'; this.why = why;
      this.events.push({ what: 'failed', why });
    }
    // For the banner: where it stands now.
    status() {
      return { state: this.state, wave: this.wave + 1, waves: this.waves, left: this.left, used: this.used, timer: this.timer,
        name: this.wave >= 0 ? this.spec.waves[this.wave].name : '', boss: this.wave >= 0 && !!this.spec.waves[this.wave].boss };
    }
  }
  // m:ss
  const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

  // ------------------------------------------------------------------ the new kinds of quest
  // defend: how many foes come in wave `i` (0-based)
  const defendWave = (i, spec = TK) => spec.defend.foes[Math.min(i, spec.defend.foes.length - 1)];
  // hold: seconds held after a step (inside the ring it fills, outside it drains)
  function holdStep(held, dt, inside, need, spec = TK) {
    return Math.max(0, Math.min(need, held + (inside ? dt : -dt * spec.hold.drain)));
  }
  // hold: a group of foes every `every` seconds while you are at it
  const holdDue = (t, spec = TK) => Math.floor(t / spec.hold.every);
  // chase: how fast the thief runs `t` seconds after bolting (they tire)
  function thiefSpeed(t, spec = TK) {
    const C = spec.chase, k = Math.min(1, Math.max(0, t / C.tire_after));
    return C.speed * (1 - (1 - C.tired) * k);
  }
  // chase: which way a thief runs, given ways to try: away from you first, then turning more each try until `ok` says
  // the ground there is fine (dry land, not into a wall). `ok(dx, dz)`. Returns [dx, dz] (unit) or null (cornered).
  function fleeDir(ax, az, px, pz, ok, spec = TK) {
    let dx = ax - px, dz = az - pz;
    const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    for (const turn of spec.chase.turns) {
      for (const sg of turn ? [1, -1] : [1]) {
        const a = turn * sg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        const ux = dx * c - dz * s, uz = dx * s + dz * c;
        if (ok(ux, uz)) return [ux, uz];
      }
    }
    return null;
  }
  // rescue: what the clock says (seconds left); the clock starts when you come within `start` m
  const rescueLeft = (t, spec = TK) => Math.max(0, spec.rescue.time - t);

  const api = { RT, TK, TASK_KINDS, ticket, payOf, waveFoes, TrialRun, clock, defendWave, holdStep, holdDue, thiefSpeed, fleeDir, rescueLeft };
  if (typeof module !== 'undefined') module.exports = api;
  root.RPGxTrials = api;
})(typeof window !== 'undefined' ? window : globalThis);
