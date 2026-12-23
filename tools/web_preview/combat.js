// RPGx web preview: combat simulation.
//
// A JavaScript mirror of the Godot combat code, so fights can be played and balanced in a
// browser:
//   Combatant        <- systems/combat/combatant.gd  (health, auto-attack, specials, statuses)
//   CombatWorld      <- systems/combat/combat_system.gd (damage, projectiles, targeting, spawning)
//   EnemyController  <- systems/combat/enemy_controller.gd
//   ArenaChallenge   <- systems/combat/arena_challenge.gd
//   EnemyCamp        <- systems/combat/enemy_camp.gd
// All numbers come from combat_data.json, written by tools/asset_gen/make_combat.py from
// combat_data.py, the same source the Godot .tres files come from.
// Pure maths, no rendering: run `node tools/web_preview/test_combat.js`.
(function (root) {
  'use strict';

  const S = root.RPGxSim || require('./sim.js');
  const DATA = root.RPGX_COMBAT || require('./combat_data.json');
  const { V } = S;
  const R = DATA.rules;
  const U = DATA.upgrades;
  const YIELD = (DATA.story && DATA.story.yield) || {};      // round 14: bandits who give up (story_events_data.py)
  const DEG = Math.PI / 180;
  const DOT_TICK = 0.5;            // bleeding and burning deal damage every half second
  const PLAYER_REVIVE = 3.0;       // seconds after falling before the player stands up again
  const PROVOKED = 45;             // round 31: seconds a passive one stays angry after a hit (on it or its herd)

  // Small repeatable random generator, so tests and the balance report give the same numbers.
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const flat = (v) => V.make(v.x, 0, v.z);
  const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // Gap between two bodies (capsule edge to capsule edge, seen from above).
  const edgeDist = (a, b) => flatDist(a.position, b.position) - a.def.capsule_radius - b.def.capsule_radius;
  const chest = (ch) => V.add(ch.position, V.make(0, ch.def.capsule_height * 0.62, 0));
  const HQ_CALL = 40;              // round 21: hit one of a headquarters and the rest within this many metres come
  function rotateY(v, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return V.make(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
  }
  function angleBetween(a, b) {
    const la = Math.hypot(a.x, a.z), lb = Math.hypot(b.x, b.z);
    if (la < 1e-6 || lb < 1e-6) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.z * b.z) / (la * lb))));
  }

  // ------------------------------------------------------------- one fighter (combatant.gd)

  // Round 29 (owner, 2026-12-01: "furry weight finishers sounds good what about rangers?"): each path's bar (Fury,
  // Focus, Arcana) and the weight of a hit: stagger and finishers (DATA.resource, DATA.weight).
  const RES = DATA.resource || null;
  const WT = DATA.weight || null;

  class Combatant {
    constructor(ch, cw, profile) {
      this.ch = ch;
      this.cw = cw;
      ch.combat = this;
      this.profile = profile;
      this.id = profile.id;
      this.name = profile.name;
      this.faction = profile.faction;
      this.behaviour = profile.behaviour;
      this.maxHealth = profile.max_health;
      this.health = this.maxHealth;
      this.dead = false;
      this.deadTime = 0;
      this.weaponId = profile.weapon || null;
      this.levels = {};                 // weapon id -> upgrade level (0..max)
      this.itemLevel = 0;               // player: the held weapon's +1 / +2 (inventory.js, 2026-10-26)
      this.proc = null;                 // player: a legendary weapon's extra on ordinary hits (items_data LEGENDARY proc)
      this.procHits = 0;
      this.target = null;               // who we fight
      this.engaged = false;             // player: attacking the target
      this.state = this.behaviour === 'player' ? 'player' : 'neutral';   // neutral, hostile, returning
      this.swingLeft = 0;               // until the next auto-attack may start
      this.abilityLeft = [0, 0, 0, 0];  // cooldowns of the four ability buttons (round 21; slot 0 is the old special)
      this.abilityFor = null;           // player: (slot, weaponId) -> ability from the talent trees (talents.js), or null
      this.queuedSpecialUntil = 0;      // special pressed while too far: use it on arrival
      this.action = null;               // the swing or special being performed
      this.stunLeft = 0;
      this.statuses = [];               // bleeding / burning
      this.lastFight = -1e9;            // time of the last hit dealt or taken
      this.exchangeAt = -1e9;           // enemy: time of the last hit between it and the player (stall_give_up)
      this.hitFlash = 0;                // > 0 right after being hit (flinch)
      this.hitFrom = null;              // flat direction toward whoever hit us last (flinch direction)
      this.swings = 0;                  // swing counter: animations alternate forehand / backhand
      this.home = V.copy(ch.position);
      this.homeYaw = ch.facingYaw;
      this.leash = 0;
      this.despawn = false;
      this.encounter = null;
      this.group = null;
      this.dps = { start: 0, total: 0, last: -1e9 };   // dummies show this
      this.autoApproach = true;         // player: walk into range when not steering
      this.autoTarget = true;           // player: self-defence (attack whoever turns on you)
      this.defendPaused = false;        // player: stopped on purpose (X); back on when hit again
      this.targetChosen = false;        // player: current target picked by the player, not by self-defence
      this.engagedAt = -1e9;            // player: when the current target was picked
      // Lab only (round 7, see Port to Godot on the board): stats and dungeon tiers.
      this.statDamage = null;           // player: weaponId -> damage multiplier from stats (progression.js)
      this.attackRate = null;           // player: () -> attack speed multiplier from Agility
      this.bonusRegen = 0;              // player: health regained every second, in and out of a fight (Intellect)
      this.power = 1;                   // enemy: damage multiplier (its level; deeper dungeon chambers)
      this.hpScale = 1;                 // enemy: health multiplier (round 14: its level, at its own rate)
      this.rate = 1;                    // enemy: attack speed multiplier (a boss in a rage)
      // Round 21 (talents to level 60): the player's passives and wards
      this.critBonus = 0;               // + chance of a critical hit
      this.lifesteal = 0;               // share of all damage dealt that heals you
      this.guardUntil = 0;              // a ward (Stand Fast, Arcane Ward, the ultimates): until then ...
      this.guardCut = 0;                // ... this share of every hit is taken off
      // Round 29
      this.resKind = null;              // player: 'melee' | 'ranged' | 'magic' (the path's bar: Fury, Focus, Arcana); set by the page
      this.res = 0;                     // player: how full it is (0..RES.max)
      this.staggerUntil = 0;            // a foe: reeling until then (it can be finished)
      this.provokedAt = -1e9;           // round 31: when you last hit it (or its herd): a passive one fights back
      this.force = false;               // round 31: aggressive whatever its kind (a story fight)
    }

    // Round 29: the path's bar
    resSpec() { return RES && this.resKind ? RES.kinds[this.resKind] || null : null; }
    gain(n) { if (this.resSpec() && n) this.res = Math.max(0, Math.min(RES.max, this.res + n)); }
    abilityCost(slot) { const a = this.resSpec() ? this.ability(slot) : null; return a && !a.free ? (RES.cost[slot] || 0) : 0; }
    staggered(now = this.cw.time) { return !this.dead && this.staggerUntil > now; }
    // Round 31: a passive one (its kind's temper, combat_data.json wildlife) fights only once provoked: hit by you, or
    // its herd hit, in the last PROVOKED seconds. `force` (a story fight, a test) makes it aggressive.
    passive() { return !this.force && !!this.profile && this.profile.temper === 'passive'; }
    provoked(now = this.cw.time) { return this.provokedAt > -1e8 && now - this.provokedAt < PROVOKED; }
    calm(now = this.cw.time) { return this.passive() && !this.provoked(now); }
    // Round 42: the guard. Every foe has one (combat_data.json "guard": an ordinary one, an elite, a boss); blows wear it
    // down, it comes back when you leave off. Broken: an ordinary foe reels and can be executed; an elite or a boss
    // stands open for a while and takes more from everything.
    guardMax() { const G = DATA.guard; return !G || this.isPlayer || this.isDummy || this.helper ? 0 : this.boss || this.bossFight ? G.boss : this.elite ? G.elite : G.foe; }
    broken(now = this.cw.time) { return !this.dead && (this.brokenUntil || 0) > now; }
    // Round 42 (owner: "fix the combat loop"): the player's own swing, asked for now: 'ok', 'queued' (comes as this one
    // ends, or once you are in reach), 'busy', 'blocked' or 'none' (nobody to hit). Three in time make a combo: the third
    // is a heavy blow that catches everyone in front of you.
    strike() {
      const K = DATA.combo;
      if (!this.isPlayer || !K || this.isDisabled()) return 'blocked';
      if (this.action && this.action.type === 'special') return 'busy';
      const atk = this.attack(), now = this.cw.time, melee = atk.kind === 'melee';
      let t = this.target && !this.target.dead && !this.target.hidden ? this.target : null;
      const after = this.cw.nextAttacker(this);                  // (whoever is after you; a beast that minds its own business only right in front of you)
      if (t && after && !this.inReach(t, atk.reach + 6) && this.inReach(after, atk.reach + 2)) t = after;
      if (!t) t = after || this.cw.nearestEnemy(this, { maxDist: atk.reach + (melee ? 2.2 : 0), cone: 80 });
      if (!t) return 'none';
      if (this.target !== t || !this.engaged) this.engage(t);
      this.strikeUntil = now + K.buffer;
      return this._strikeNow() ? 'ok' : 'queued';
    }
    _strikeNow() {
      const K = DATA.combo, now = this.cw.time, t = this.target, base = this.attack();
      if (!t || t.dead || t.hidden || t.staggered(now) || this.action || this.stunLeft > 0) return false;
      if (now < (this.nextStrikeAt || 0)) return false;
      const melee = base.kind === 'melee';
      if (!this.inReach(t, base.reach + (melee ? K.step_in : 0)) || (!melee && !this.canHit(t, base))) return false;
      const step = now - (this.comboAt === undefined ? -9 : this.comboAt) < K.window + base.interval * K.rate ? (this.comboStep + 1) % 3 : 0, heavy = step === 2;
      if (melee && !this.inReach(t, base.reach * 0.9)) {           // a step in, so the swing lands
        const to = flat(V.sub(t.ch.position, this.ch.position)), gap = edgeDist(this.ch, t.ch) - base.reach * 0.7;
        if (V.len(to) > 1e-6 && gap > 0.1) this.ch.forceDash(to, gap / 0.14, 0.14);
      }
      this.comboStep = step; this.comboAt = now; this.strikeUntil = 0;
      const atk = Object.assign({}, base, { damage: base.damage * K.damage[step], windup: base.windup * (heavy ? 1.15 : 0.7), interval: base.interval * (heavy ? 1.1 : K.rate), strike: true, heavy });
      this.nextStrikeAt = now + atk.interval;
      this._startAttack(atk);
      this.swingLeft = Math.max(atk.interval, base.interval);
      if (this.action) { this.action.combo = step; this.action.duration = Math.min(this.action.duration, atk.interval * 0.92); }
      return true;
    }
    // 'melee', 'ranged' or 'magic': how the held weapon fights (a finisher's kind and reach)
    fightKind() { const w = this.weapon(); return !w || w.kind === 'melee' ? 'melee' : (this.weaponId === 'staff' || this.weaponId === 'wand') ? 'magic' : 'ranged'; }
    finishReach() { return WT ? WT.finish_reach[this.fightKind()] || 7 : 7; }
    // The staggered foe you can finish now (your target first, else the nearest in reach), or null.
    finishable() {
      if (!this.isPlayer || this.dead || !WT) return null;
      const reach = this.finishReach(), now = this.cw.time;
      if (this.target && this.target.staggered(now) && this.inReach(this.target, reach) && this.cw.hostile(this, this.target)) return this.target;
      let best = null, bd = 1e9;
      for (const e of this.cw.enemiesOf(this)) {
        if (!e.staggered(now) || !this.inReach(e, reach)) continue;
        const d = edgeDist(this.ch, e.ch);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }
    // Round 29: one blow that ends a staggered foe ('ok', 'none', 'busy', 'blocked'): a Warrior leaps to it and
    // brings the weapon down; a Ranger looses one heavy shot; a Mage freezes it and shatters it.
    finish(target = this.finishable()) {
      if (!this.isPlayer || this.isDisabled()) return 'blocked';
      if (this.action && this.action.type === 'special') return 'busy';
      if (!target || !target.staggered()) return 'none';
      const kind = this.fightKind();
      if (this.target !== target) this.engage(target);
      const to = flat(V.sub(target.ch.position, this.ch.position)), d = edgeDist(this.ch, target.ch);
      if (kind === 'melee' && d > 1.2 && V.len(to) > 1e-6) this.ch.forceDash(to, Math.max(8, (d - 0.9) / 0.22), 0.22);   // the leap
      target.staggerUntil = Math.max(target.staggerUntil, this.cw.time + 1.5);      // it waits for the blow
      this.cw.stun(target, 1.5);
      this.cw.guard(this, 0.9, 1.0);                                                   // you are hard to hurt while you do it
      this.action = {
        type: 'special', id: 'finisher', impl: 'finisher', slot: -1, power: 1, refund: 0, style: this.attack().style, t: 0,
        duration: kind === 'melee' ? 0.72 : 0.62, values: { hit_at: kind === 'melee' ? 0.34 : 0.3 }, finish: kind,
        target, aim: V.len(to) > 1e-6 ? V.norm(to) : this.ch.getFacingDirection(), hits: new Set(), fired: 0,
      };
      this.cw.events.push({ type: 'finish_start', who: this, target, kind });
      return 'ok';
    }

    get isPlayer() { return this.behaviour === 'player'; }
    get isDummy() { return this.behaviour === 'dummy' || this.behaviour === 'sparring'; }
    isDisabled() { return this.dead || this.stunLeft > 0; }
    // (2026-10-26: plus the held weapon's own +1 / +2, itemLevel, set from the bag by the page)
    level() { return Math.min(U.max_level, (this.levels[this.weaponId] || 0) + (this.itemLevel || 0)); }
    weapon() { return this.weaponId ? DATA.weapons[this.weaponId] : null; }
    damageMultiplier() { return (1 + U.damage_per_level * this.level()) * (this.statDamage ? this.statDamage(this.weaponId) : 1); }

    // Numbers for one auto-attack.
    attack() {
      const w = this.weapon();
      if (this.isPlayer) {
        const windup = w.kind === 'melee' ? Math.min(0.38, w.interval * 0.25) : Math.min(0.25, w.interval * 0.35);
        return {
          damage: w.damage * this.damageMultiplier(), interval: w.interval / (this.attackRate ? this.attackRate() : 1), reach: w.reach, windup,
          kind: w.kind, style: w.style,
          projectile: w.projectile ? { kind: w.projectile.kind, speed: w.projectile.speed, homing: true } : null,
        };
      }
      if (this.helper) return this.cw.helperBlow(this);
      const a = this.profile.attack;
      if (!a) return null;
      const ranged = this.behaviour === 'ranged' || !!a.ranged;              // (round 21: the ranged beasts)
      return {
        // difficulty: harder hits, more often, with less warning (or the other way round)
        damage: a.damage * this.cw.diff().enemy_damage * this.power, interval: a.interval / (this.cw.diff().enemy_rate * this.rate),
        reach: a.reach, windup: a.windup * this.cw.diff().enemy_windup,
        kind: ranged ? 'ranged' : 'melee', style: w ? w.style : 'slash',
        projectile: ranged ? { kind: a.projectile || ((w && w.projectile) ? w.projectile.kind : 'arrow'), speed: a.projectile_speed || 22, homing: false } : null,
        stunChance: a.stun_chance || 0, stunTime: a.stun_time || 1.0,         // (round 21: a Mossback's head-butt may stun you)
      };
    }

    // The ability buttons' cooldowns; `specialLeft` is the first one (the old special button).
    get specialLeft() { return this.abilityLeft[0]; }
    set specialLeft(v) { this.abilityLeft[0] = v; }

    // What an ability button does now: {id, spec, values, cooldown, name, power, refund, slot} or null.
    // With the talent trees (app.js sets abilityFor) both buttons come from the talents; without them
    // (tests, tools) the first button is the weapon's own special and the second is empty.
    ability(slot = 0) {
      if (!this.isPlayer || !this.weapon()) return null;
      if (this.abilityFor) return this.abilityFor(slot, this.weaponId);
      if (slot !== 0) return null;
      return Object.assign({ name: this.special().spec.name, power: 1, refund: 0, slot: 0 }, this.special());
    }

    // The weapon's special at the current upgrade level: {id, spec, values, cooldown}.
    special() {
      const w = this.weapon();
      if (!w || !this.isPlayer) return null;
      const spec = DATA.specials[w.special];
      const lvl = this.level();
      const values = Object.assign({}, spec.params, lvl >= U.special_level ? spec.upgraded : {});
      const cooldown = spec.cooldown * (lvl >= U.cooldown_level ? U.cooldown_multiplier : 1);
      return { id: w.special, spec, values, cooldown };
    }

    inReach(other, reach) { return edgeDist(this.ch, other.ch) <= reach; }

    // In reach, and for ranged attacks nothing solid in the way.
    canHit(other, atk) {
      if (!this.inReach(other, atk.reach)) return false;
      return atk.kind === 'melee' || this.cw.lineOfSight(this.ch, other.ch);
    }

    inCombat() {
      if (this.dead) return false;
      if (this.cw.time - this.lastFight < R.combat_timeout) return true;
      // (round 33: not one far off that lost you and stands, unsimulated, out of sight: a beast boss you walked away from)
      return this.cw.combatants.some((o) => !o.dead && o.state === 'hostile' && o.target === this && flatDist(o.ch.position, this.ch.position) < (R.combat_far || 120));
    }

    // Player: start attacking `other`. A neutral enemy only fights back once it is hit.
    // `chosen` = the player picked it (self-defence won't switch away from a chosen enemy).
    engage(other, chosen = true) {
      if (!other || other.dead || !this.cw.hostile(this, other)) return false;
      this.target = other;
      this.engaged = true;
      this.engagedAt = this.cw.time;
      this.targetChosen = chosen;
      this.defendPaused = false;
      this.cw.events.push({ type: 'target', who: this, target: other });
      return true;
    }

    // True while `other` is an enemy that is fighting this fighter back.
    isFightingBack(other) {
      return !!other && !other.dead && other.state === 'hostile' && other.target === this;
    }

    // Player self-defence: if an enemy is after you, attack it, unless you are already fighting an
    // enemy that fights back or one you picked yourself (a dummy doesn't count). Runs every frame.
    defend() {
      if (!this.isPlayer || !this.autoTarget || this.defendPaused || this.dead) return;
      const t = this.target;
      const alive = this.engaged && t && !t.dead;
      // the player's own pick stays, unless it doesn't fight back, is out of reach and someone else is
      // attacking us (2026-10-26: a pick that ran off left you standing while others bit you)
      if (alive && this.targetChosen && !t.isDummy) {
        const fresh = this.cw.time - Math.max(t.exchangeAt, this.engagedAt) < 4;     // just picked or just hit
        if (fresh || this.isFightingBack(t) || this.inReach(t, this.attack().reach + 1)) return;
      }
      const attacker = this.cw.nextAttacker(this);                     // nearest enemy that is after us
      if (!attacker || (attacker === t && this.engaged)) return;
      if (alive && this.isFightingBack(t)) {
        // already fighting one that fights back: only switch to a clearly closer attacker while the
        // current one is out of reach (a wave spawning far away shouldn't pull us across the arena)
        if (this.inReach(t, this.attack().reach) || edgeDist(this.ch, attacker.ch) + 2 > edgeDist(this.ch, t.ch)) return;
      }
      this.engage(attacker, false);
    }

    disengage() {
      this.target = null;
      this.engaged = false;
      this.queuedSpecialUntil = 0;
      this.defendPaused = true;
      this.cw.events.push({ type: 'target', who: this, target: null });
    }

    setWeapon(id) {
      if (!DATA.weapons[id]) return;
      this.weaponId = id;
      this.action = null;
      this.swingLeft = 0;
      this.abilityLeft = [0, 0, 0, 0];
      this.cw.events.push({ type: 'weapon', who: this });
    }

    // The upgrade level as a whole (the Lab's test upgrade is what is left over the weapon's own +1 / +2).
    setLevel(level) {
      this.levels[this.weaponId] = Math.max(0, Math.min(U.max_level, level) - (this.itemLevel || 0));
      this.cw.events.push({ type: 'weapon', who: this });
    }

    // The special button (the first ability button).
    useSpecial() { return this.useAbility(0); }

    // An ability button (slot 0 to 3). Returns 'ok', 'cooldown', 'no_target', 'queued', 'busy',
    // 'blocked' or 'none' (nothing on that button yet: talents).
    useAbility(slot = 0) {
      if (!this.isPlayer || this.isDisabled()) return 'blocked';
      if (this.action && this.action.type === 'special') return 'busy';
      const sp = this.ability(slot);
      if (!sp) return 'none';
      if (this.abilityLeft[slot] > 0) return 'cooldown';
      if (this.abilityCost(slot) > this.res + 1e-6) return 'resource';            // (round 29: Fury, Focus, Arcana)
      const reach = this.attack().reach + (sp.values.reach_bonus || 0);
      let target = this.target && !this.target.dead ? this.target : null;
      if (sp.spec.needs_target) {
        if (!target) target = this.cw.nearestEnemy(this, { maxDist: reach + 6, cone: 140 });
        if (!target) return 'no_target';
        if (this.target !== target || !this.engaged) this.engage(target);
        if (!this.inReach(target, reach + (this.weapon().kind === 'melee' ? R.melee_grace : 0))) {
          this.queuedSpecialUntil = this.cw.time + 3;
          this.queuedSlot = slot;
          return 'queued';
        }
      }
      this.queuedSpecialUntil = 0;
      this.abilityLeft[slot] = sp.cooldown;
      if (this.resSpec()) { this.res -= this.abilityCost(slot); if (slot === 0) this.gain(this.resSpec().builder || 0); }
      let duration = sp.spec.duration;
      if (sp.id === 'flurry') duration = 0.1 + sp.values.hits * sp.values.gap + 0.15;
      const aim = target ? flat(V.sub(target.ch.position, this.ch.position)) : this.ch.getFacingDirection();
      this.action = {
        type: 'special', id: sp.id, impl: sp.spec.impl || sp.id, slot, power: sp.power || 1, refund: sp.refund || 0,
        style: this.attack().style, t: 0, duration, values: sp.values,
        target, aim: V.len(aim) > 1e-6 ? V.norm(aim) : this.ch.getFacingDirection(), hits: new Set(), fired: 0,
      };
      this.cw.events.push({ type: 'special', who: this, id: sp.id, slot });
      return 'ok';
    }

    // An ability that finished a foe gives back part of its wait (talents: Killing Edge and the like).
    _refund(a, target) {
      if (a.refund > 0 && target && target.dead) this.abilityLeft[a.slot] *= 1 - a.refund;
    }

    update(dt) {
      if (this.dead) return;
      const cw = this.cw, now = cw.time;
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      for (let i = 0; i < this.abilityLeft.length; i++) this.abilityLeft[i] = Math.max(0, this.abilityLeft[i] - dt);
      this.swingLeft = Math.max(0, this.swingLeft - dt);
      if (this.stunLeft > 0) {
        this.stunLeft = Math.max(0, this.stunLeft - dt);
        if (this.action && this.action.type === 'attack') this.action = null;
      }
      this._tickStatuses(dt);
      if (this.dead) return;

      if (this.isPlayer && !this.inCombat() && now - this.lastFight > R.regen_delay && this.health < this.maxHealth) {
        this.health = Math.min(this.maxHealth, this.health + this.maxHealth * R.regen_rate * cw.diff().player_regen * dt);
      }
      if (this.bonusRegen > 0 && this.health < this.maxHealth) this.health = Math.min(this.maxHealth, this.health + this.bonusRegen * dt);
      // (round 29) out of a fight the bar fades
      const K = this.resSpec();
      if (K && !this.inCombat() && now - this.lastFight > K.decay_after && this.res > 0) this.res = Math.max(0, this.res - K.decay * dt);
      if (this.isDummy && this.state !== 'neutral' && now - this.lastFight > R.dummy_reset) {
        this.health = this.maxHealth;
        this.state = 'neutral';
        this.target = null;
      }
      if (this.target && (this.target.dead || cw.combatants.indexOf(this.target) < 0)) {
        this.target = null;
        this.engaged = false;
        cw.events.push({ type: 'target', who: this, target: null });
      }
      // a foe walking home (its leash, or it gave up): stop going after it (hit it to start again)
      if (this.isPlayer && this.engaged && this.target && this.target.state === 'returning' && !this.target.isDummy) {
        this.engaged = false;
        cw.events.push({ type: 'target', who: this, target: this.target });
      }
      this.defend();
      if (this.action) {
        this._runAction(dt);
        return;
      }
      if (this.stunLeft > 0) return;
      if (this.isPlayer && this.queuedSpecialUntil > now && this.target &&
        this.inReach(this.target, this.attack().reach)) {
        if (this.useAbility(this.queuedSlot || 0) === 'ok') return;
      }
      if (this.isPlayer && this.strikeUntil > now && this._strikeNow()) return;             // (round 42)
      const fighting = this.isPlayer || this.helper ? this.engaged : this.state === 'hostile';
      if (!fighting || !this.target || this.target.hidden) return;
      if (this.isPlayer && this.target.staggered(now)) return;          // (round 29: a reeling foe waits for its finisher)
      const atk = this.attack();
      if (!atk) return;
      if (this.swingLeft <= 1e-6 && this.canHit(this.target, atk)) {
        // (round 42: a crowd takes turns: at most two of them are swinging at you at once, so each blow can be read)
        if (!this.isPlayer && atk.kind === 'melee' && this.target.isPlayer && !this.bossFight && DATA.combo) {
          let n = 0;
          for (const o of cw.combatants) if (o !== this && o.target === this.target && o.action && o.action.type === 'attack' && !o.action.fired && o.action.atk.kind === 'melee') n++;
          if (n >= DATA.combo.at_once) { this.swingLeft = 0.22; return; }
        }
        this._startAttack(atk);
      }
    }

    _startAttack(atk) {
      this.swingLeft = atk.interval;
      this.action = {
        type: 'attack', style: atk.style, variant: this.swings++, t: 0, hitAt: atk.windup,
        duration: Math.min(atk.interval * 0.92, atk.windup + 0.4), atk, target: this.target, fired: false,
      };
      this.cw.events.push({ type: 'attack', who: this });
    }

    _runAction(dt) {
      const a = this.action;
      a.t += dt;
      if (a.target && !a.target.dead && a.id !== 'lunge') this.ch.setFaceDirection(V.sub(a.target.ch.position, this.ch.position));
      if (a.type === 'attack') {
        if (!a.fired && a.t >= a.hitAt) {
          a.fired = true;
          this._land(a.atk, a.target);
        }
      } else {
        this._runSpecial(a);
      }
      if (this.action === a && a.t >= a.duration) this.action = null;
    }

    _land(atk, target) {
      if (!target || target.dead) return;
      if (this.isPlayer && target.staggered()) return;       // (round 29: a reeling foe is left for its finisher)
      if (atk.kind === 'melee') {
        if (this.inReach(target, atk.reach + R.melee_grace)) {
          if (this.cw.parrying(target)) { this.cw.parried(target, this, 'blow'); return; }       // (round 39: the parry)
          const dealt = this.cw.dealDamage(this, target, atk.damage, { basic: true, strike: atk.strike, heavy: atk.heavy });
          if (atk.heavy) {                                     // (round 42: the third blow catches everyone in front)
            const f = this.ch.getFacingDirection();
            for (const e of this.cw.enemiesOf(this)) {
              if (e === target || e.state !== 'hostile' || !this.inReach(e, atk.reach + 0.7) || angleBetween(f, V.sub(e.ch.position, this.ch.position)) > 75 * DEG) continue;
              this.cw.dealDamage(this, e, atk.damage * DATA.combo.sweep, { basic: true, strike: true });
            }
            this.cw.events.push({ type: 'heavy', who: this, target });
          }
          if (this.proc) this.cw.procHit(this, target, this.proc, dealt);
          if (dealt && atk.stunChance && !target.dead && this.cw.random() < atk.stunChance) this.cw.stun(target, atk.stunTime);
        } else this.cw.events.push({ type: 'miss', who: this, target });
      } else {
        this.cw.fire(this, atk.projectile, target, atk.damage, { basic: true, strike: atk.strike, heavy: atk.heavy });
      }
    }

    // ------------------------------------------------ specials (one block per special id)
    _runSpecial(a) {
      const v = a.values, cw = this.cw;
      const weaponDamage = this.attack().damage * (a.power || 1);      // talents can make an ability hit harder
      const once = (at) => {
        if (a.fired === 0 && a.t >= at) { a.fired = 1; return true; }
        return false;
      };
      const enemies = () => cw.enemiesOf(this);
      // Round 21: one blow of an ability on `e`, with what it carries: more on a badly hurt foe (the
      // executes), healing you (lifesteal), bleeding, burning, a stun. Returns the damage done.
      const strikeOn = (e, amount) => {
        const low = v.low_health && e.health < e.maxHealth * v.low_health;
        const dealt = cw.dealDamage(this, e, amount * (low ? v.low_bonus || 1 : 1), { kind: 'special', breaker: v.breaker });
        if (dealt && v.lifesteal) cw.heal(this, dealt * v.lifesteal);
        if (e.dead) return dealt;
        if (v.bleed) cw.addStatus(e, this, 'bleed', weaponDamage * v.bleed, v.bleed_time);
        if (v.burn) cw.addStatus(e, this, 'burn', weaponDamage * v.burn, v.burn_time);
        if (v.stun) cw.stun(e, v.stun);
        return dealt;
      };
      // ... and a ward on you (Stand Fast, Arcane Ward, the survival ultimates)
      const ward = () => { if (v.guard) cw.guard(this, v.guard, v.guard_time || 5); };
      switch (a.impl || a.id) {
        case 'finisher': {          // round 29
          const t = a.target;
          if (!once(v.hit_at) || !t || t.dead) break;
          t.staggerUntil = 0;
          this.executeAt = cw.time + (WT.finish_every || 0);
          cw.dealDamage(this, t, t.health + t.maxHealth, { roll: false, kind: 'finisher' });
          cw.heal(this, this.maxHealth * ((RES && RES.finish_heal) || 0.1));
          this.gain((RES && RES.finish_gain) || 0);
          // the blow throws the others near it back (a Mage's shatter slows them: the page shows the frost)
          for (const e of enemies()) {
            if (e === t || e.dead || e.isDummy || e.boss) continue;
            if (flatDist(e.ch.position, t.ch.position) > 4) continue;
            e.ch.applyKnockback(V.sub(e.ch.position, t.ch.position), 2.2);
          }
          cw.events.push({ type: 'finisher', who: this, target: t, kind: a.finish, at: V.copy(t.ch.position) });
          break;
        }
        case 'sweep':
          // round you (shape 'ring') or in front (shape 'cone', `angle` wide): Shockwave, Cleave ...
          if (once(v.hit_at)) {
            for (const e of enemies()) {
              const to = V.sub(e.ch.position, this.ch.position);
              if (flatDist(e.ch.position, this.ch.position) - e.ch.def.capsule_radius > v.radius) continue;
              if (v.shape === 'cone' && angleBetween(a.aim, to) > v.angle / 2 * DEG) continue;
              strikeOn(e, weaponDamage * v.multiplier);
              if (e.dead) continue;
              if (v.knockback && !e.isDummy) e.ch.applyKnockback(to, v.knockback);
            }
            ward();
            if (v.shape === 'cone') cw.events.push({ type: 'fx', fx: 'cone', at: V.copy(this.ch.position), dir: a.aim, range: v.radius, angle: v.angle, color: v.fx });
            else cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.ch.position), radius: v.radius, color: v.fx || 'steel' });
          }
          break;
        case 'execute':
          // a long wind-up, then one huge blow; more on a badly hurt foe
          if (once(v.hit_at)) {
            const t = a.target;
            if (t && !t.dead && this.inReach(t, this.attack().reach + (v.reach_bonus || 0) + R.melee_grace)) {
              strikeOn(t, weaponDamage * v.multiplier);
              cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(t.ch.position), radius: 1.4, color: v.fx || 'steel' });
              this._refund(a, t);
            } else if (t) cw.events.push({ type: 'miss', who: this, target: t });
          }
          break;
        case 'shot':
          // careful aim, then one shot that goes through everything on its way
          if (once(v.release_at) && a.target && !a.target.dead) {
            const w = this.weapon(), t = a.target;
            const p = cw.fire(this, { kind: (w.projectile && w.projectile.kind) || 'arrow', speed: v.speed, homing: true }, t,
              weaponDamage * v.multiplier, { kind: 'special', pierce: !v.stun && !v.lifesteal, range: flatDist(this.ch.position, t.ch.position) + 12,
                stun: v.stun || 0, lifesteal: v.lifesteal || 0, low: v.low_health ? { health: v.low_health, bonus: v.low_bonus || 1 } : null });
            p.onKill = (victim) => { if (victim === t) this._refund(a, t); };
          }
          break;
        case 'nuke':
          // a strike that falls on the target's spot a moment later (a ring on the ground warns)
          if (once(v.cast_at) && a.target && !a.target.dead) {
            const t = a.target, spot = V.copy(t.ch.position), r = v.radius || 0;
            cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(spot), radius: Math.max(1.2, r), color: v.fx || 'fire', warn: v.delay });
            const amount = weaponDamage * v.multiplier;
            cw.later(v.delay, () => {
              const hit = r > 0 ? cw.enemiesOf(this).filter((e) => flatDist(e.ch.position, spot) - e.ch.def.capsule_radius <= r) : (t.dead ? [] : [t]);
              for (const e of hit) strikeOn(e, amount);
              cw.events.push({ type: 'fx', fx: r > 0 ? 'ring' : 'chain', at: V.copy(spot), radius: Math.max(1.2, r), color: v.fx || 'fire',
                points: r > 0 ? undefined : [V.add(spot, V.make(0, 9, 0)), V.add(t.dead ? spot : t.ch.position, V.make(0, 1, 0))] });
              this._refund(a, t);
            });
          }
          break;
        case 'flurry': {
          while (a.fired < v.hits && a.t >= 0.1 + a.fired * v.gap) {
            a.fired++;
            const t = a.target;
            if (t && !t.dead && this.inReach(t, this.attack().reach + R.melee_grace)) {
              cw.dealDamage(this, t, weaponDamage * v.multiplier, { kind: 'special' });
            }
          }
          break;
        }
        case 'whirlwind':
          if (once(v.hit_at)) {
            for (const e of enemies()) {
              if (flatDist(e.ch.position, this.ch.position) - e.ch.def.capsule_radius <= v.radius) {
                cw.dealDamage(this, e, weaponDamage * v.multiplier, { kind: 'special' });
              }
            }
            cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.ch.position), radius: v.radius, color: 'steel' });
          }
          break;
        case 'rend':
        case 'concuss':
          if (once(v.hit_at)) {
            const t = a.target;
            if (t && !t.dead && this.inReach(t, this.attack().reach + R.melee_grace)) {
              cw.dealDamage(this, t, weaponDamage * v.multiplier, { kind: 'special' });
              if (a.id === 'rend' && !t.dead) cw.addStatus(t, this, 'bleed', weaponDamage * v.bleed, v.bleed_time);
              if (a.id === 'concuss' && !t.dead) cw.stun(t, v.stun);
            }
          }
          break;
        case 'lunge': {
          if (a.fired === 0) {
            a.fired = 1;
            const dur = Math.max(0.12, a.duration - 0.05);
            this.ch.forceDash(a.aim, v.distance / dur, dur);
          }
          for (const e of enemies()) {
            if (a.hits.has(e)) continue;
            if (flatDist(e.ch.position, this.ch.position) <= v.width / 2 + e.ch.def.capsule_radius + this.ch.def.capsule_radius) {
              a.hits.add(e);
              cw.dealDamage(this, e, weaponDamage * v.multiplier, { kind: 'special' });
            }
          }
          break;
        }
        case 'earthshaker':
          if (once(v.hit_at)) {
            for (const e of enemies()) {
              const d = flatDist(e.ch.position, this.ch.position) - e.ch.def.capsule_radius;
              if (d > v.radius) continue;
              cw.dealDamage(this, e, weaponDamage * v.multiplier, { kind: 'special' });
              if (e.dead) continue;
              cw.stun(e, v.stun);
              if (!e.isDummy) e.ch.applyKnockback(V.sub(e.ch.position, this.ch.position), v.knockback);
            }
            cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.ch.position), radius: v.radius, color: 'earth' });
          }
          break;
        case 'chain_lightning':
          if (once(v.hit_at)) {
            let current = a.target, amount = weaponDamage * v.multiplier;
            const hit = [], points = [chest(this.ch)];
            for (let j = 0; j <= v.jumps && current; j++) {
              hit.push(current);
              points.push(chest(current.ch));
              cw.dealDamage(this, current, amount, { kind: 'special' });
              amount *= v.falloff;
              let best = null, bestD = v.jump_range;
              for (const e of enemies()) {
                if (hit.indexOf(e) >= 0) continue;
                const d = flatDist(e.ch.position, current.ch.position);
                if (d <= bestD) { best = e; bestD = d; }
              }
              current = best;
            }
            cw.events.push({ type: 'fx', fx: 'chain', points });
          }
          break;
        case 'volley':
          if (once(v.release_at)) {
            const w = this.weapon();
            for (let i = 0; i < v.arrows; i++) {
              const angle = (-v.spread / 2 + v.spread * i / Math.max(1, v.arrows - 1)) * DEG;
              cw.fire(this, { kind: v.kind || 'arrow', speed: w.projectile.speed, homing: false }, null,
                weaponDamage * v.multiplier, { kind: 'special', dir: rotateY(a.aim, angle), range: w.reach, pierce: !!v.pierce });
            }
          }
          break;
        case 'fireball':
          if (once(v.release_at) && a.target && !a.target.dead) {
            cw.fire(this, { kind: 'fireball', speed: v.speed, homing: true }, a.target, weaponDamage * v.multiplier, {
              kind: 'special', splash: { radius: v.splash_radius, amount: weaponDamage * v.splash },
              burn: { total: weaponDamage * v.burn, time: v.burn_time },
            });
          }
          break;
        case 'piercing_bolt':
          if (once(v.release_at)) {
            cw.fire(this, { kind: v.kind || 'pbolt', speed: v.speed, homing: false }, null, weaponDamage * v.multiplier, {
              kind: 'special', dir: a.aim, range: v.range, pierce: true,
              bleed: v.bleed > 0 ? { total: weaponDamage * v.bleed, time: v.bleed_time } : null,
            });
          }
          break;
        case 'scatter_blast':
          if (once(v.hit_at)) {
            for (const e of enemies()) {
              const to = V.sub(e.ch.position, this.ch.position);
              if (flatDist(e.ch.position, this.ch.position) - e.ch.def.capsule_radius > v.range) continue;
              if (angleBetween(a.aim, to) > v.angle / 2 * DEG) continue;
              cw.dealDamage(this, e, weaponDamage * v.multiplier, { kind: 'special' });
              if (!e.dead && !e.isDummy) e.ch.applyKnockback(to, v.knockback);
            }
            cw.events.push({ type: 'fx', fx: 'cone', at: V.copy(this.ch.position), dir: a.aim, range: v.range, angle: v.angle });
          }
          break;
        case 'strike':
          // Round 21: one blow on the target (a ranged weapon: a hit at its reach) with what the ability carries
          if (once(v.hit_at)) {
            const t = a.target, w = this.weapon();
            const reach = this.attack().reach + (v.reach_bonus || 0) + (w.kind === 'melee' ? R.melee_grace : 0);
            if (t && !t.dead && this.inReach(t, reach) && (w.kind === 'melee' || cw.lineOfSight(this.ch, t.ch))) {
              strikeOn(t, weaponDamage * v.multiplier);
              if (v.knockback && !t.dead && !t.isDummy) t.ch.applyKnockback(V.sub(t.ch.position, this.ch.position), v.knockback);
              cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(t.ch.position), radius: 1.2, color: v.fx || 'steel' });
              this._refund(a, t);
            } else if (t) cw.events.push({ type: 'miss', who: this, target: t });
            ward();
          }
          break;
        case 'storm':
          // Round 21 (Bladestorm): spin, hitting everything round you `ticks` times, `gap` s apart
          while (a.fired < v.ticks && a.t >= v.first_at + a.fired * v.gap) {
            a.fired++;
            for (const e of enemies()) {
              if (flatDist(e.ch.position, this.ch.position) - e.ch.def.capsule_radius > v.radius) continue;
              strikeOn(e, weaponDamage * v.multiplier);
            }
            cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.ch.position), radius: v.radius, color: v.fx || 'steel' });
          }
          break;
        case 'heal':
          // Round 21 (the survival ultimates, lay on hands): heal yourself (a share of your health) and ward
          if (once(v.cast_at)) {
            cw.heal(this, this.maxHealth * (v.heal || 0));
            ward();
            cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.ch.position), radius: 1.6, color: v.fx || 'heal' });
          }
          break;
        default:
          break;
      }
    }

    _tickStatuses(dt) {
      for (const s of this.statuses.slice()) {
        s.tick -= dt;
        while (s.tick <= 0 && s.left > 0 && !this.dead) {
          s.tick += DOT_TICK;
          s.left--;
          this.cw.dealDamage(s.source, this, s.per, { roll: false, kind: s.kind });
        }
        if (s.left <= 0) this.statuses.splice(this.statuses.indexOf(s), 1);
      }
    }
  }

  // ------------------------------------------------------------- the fight as a whole (combat_system.gd)

  class CombatWorld {
    constructor(world, seed = 1) {
      this.world = world;
      world.combat = this;
      this.random = mulberry32(seed);
      this.combatants = [];
      this.projectiles = [];
      this.events = [];             // for the renderer and tests; cleared by whoever reads them
      this.encounters = [];
      this.player = null;
      this.respawnPoint = V.make(...S.PLAYER_START);
      this._nextProjectile = 1;
      this.timers = [];             // [{at, fn}]: things that happen a moment later (a meteor falling)
      this.difficulty = DATA.default_difficulty || 'normal';
    }

    get time() { return this.world.time; }

    // The difficulty in use: multipliers from combat_data.json (easy / normal / hard).
    diff() { return DATA.difficulties[this.difficulty] || DATA.difficulties.normal; }

    // Change difficulty. Enemies already in the world keep their share of health on the new scale.
    setDifficulty(id) {
      if (!DATA.difficulties[id] || id === this.difficulty) return;
      this.difficulty = id;
      for (const c of this.combatants) {
        if (c.isPlayer || c.isDummy) continue;
        const share = c.health / c.maxHealth;
        c.maxHealth = Math.round(c.profile.max_health * this.diff().enemy_health * c.hpScale * (c.hpExtra || 1));
        if (!c.dead) c.health = Math.max(1, Math.round(share * c.maxHealth));
      }
      this.events.push({ type: 'difficulty', id });
    }

    add(ch, profile) {
      const c = new Combatant(ch, this, profile);
      this.combatants.push(c);
      return c;
    }

    addPlayer(ch) {
      const p = DATA.player;
      this.player = this.add(ch, { id: p.id, name: 'You', faction: 'player', behaviour: 'player', max_health: p.max_health, weapon: p.weapon });
      return this.player;
    }

    remove(c) {
      const i = this.combatants.indexOf(c);
      if (i >= 0) this.combatants.splice(i, 1);
      this.world.removeCharacter(c.ch);
      c.ch.combat = c;   // keep the link for anyone still holding it
      this.events.push({ type: 'despawn', ch: c.ch, who: c });
    }

    // Round 44 (owner, 2026-12-23: "they help you in the fight each does 20% of your damage"): someone who fights beside you.
    // `ch` is a person already in the world; `spec`: name, weapon, health, share (of your damage), post [x, z] (where they
    // stand and how far (`roam`) they go from it), every (s between blows). At 0 health they are knocked down, not killed
    // ('helper_down'); helperUp() gets them on their feet. dismiss() makes them an ordinary person again.
    addHelper(ch, spec) {
      const c = this.add(ch, { id: spec.id, name: spec.name, faction: 'player', behaviour: 'helper', max_health: spec.health, weapon: spec.weapon });
      c.helper = spec; c.state = 'helping'; c.autoTarget = false;
      c.oldController = ch.controller;
      ch.controller = new HelperController();
      return c;
    }
    helpers() { return this.combatants.filter((c) => c.helper); }
    helperUp(c, share = 1) {
      c.dead = false; c.health = Math.max(1, Math.round(c.maxHealth * share)); c.statuses = []; c.stunLeft = 0; c.action = null; c.upAt = this.time;
      this.events.push({ type: 'helper_up', who: c });
    }
    dismiss(c) {
      const i = this.combatants.indexOf(c);
      if (i >= 0) this.combatants.splice(i, 1);
      c.ch.controller = c.oldController; c.ch.combat = null; c.dead = false;
      for (const o of this.combatants) if (o.target === c) o.target = null;
    }
    // A helper's blow: `share` of what you do in the same time, striking steadily with what you hold (all three blows of
    // the combo), whatever your weapon, level and gear.
    helperBlow(c) {
      const p = this.player, base = p.attack(), K = DATA.combo, w = c.weapon(), every = c.helper.every || w.interval;
      const mean = K ? K.damage.reduce((s, v) => s + v, 0) / K.damage.length : 1, pace = K ? base.interval * (2 * K.rate + 1.1) / 3 : base.interval;
      return {
        damage: base.damage * mean / pace * every * c.helper.share, interval: every, reach: w.kind === 'melee' ? w.reach + 0.3 : 16, windup: 0.35, kind: w.kind, style: w.style,
        projectile: w.projectile ? { kind: w.projectile.kind, speed: w.projectile.speed, homing: true } : null,
      };
    }
    // Foes with nobody to fight (the one they were after is down) turn on the nearest of `sides`.
    findFight(foes, sides) {
      const up = sides.filter((s) => s && !s.dead);
      if (!up.length) return;
      for (const f of foes) {
        if (f.dead || this.combatants.indexOf(f) < 0) continue;
        if (f.state === 'hostile' && f.target && !f.target.dead && this.combatants.indexOf(f.target) >= 0) continue;
        const t = up.reduce((a, b) => (flatDist(a.ch.position, f.ch.position) <= flatDist(b.ch.position, f.ch.position) ? a : b));
        this.becomeHostile(f, t);
      }
    }

    // Create an enemy or dummy from combat_data.json.
    spawn(id, pos, opts = {}) {
      const e = DATA.enemies[id];
      const speed = e.move_speed || 0.1;
      const def = Object.assign({}, S.DEFINITION_DEFAULTS, {
        id, display_name: e.name, move_speed: speed, sprint_speed: speed + 1.5, acceleration: 30,
        deceleration: 35, turn_speed: 10, air_dash: false,
      });
      if (e.model === 'dummy') { def.capsule_radius = e.capsule[0]; def.capsule_height = e.capsule[1]; } else S.applyRace(def, e.race);
      const controller = (e.behaviour === 'melee' || e.behaviour === 'ranged') ? new EnemyController() : null;
      const ch = new S.GameCharacter(def, [pos[0], pos[1] + 0.05, pos[2]], controller);
      if (typeof opts.yaw === 'number') ch.facingYaw = opts.yaw;
      this.world.characters.push(ch);
      const c = this.add(ch, Object.assign({ id }, e));
      c.power = c.hpScale = opts.power || 1;    // Lab: deeper dungeon chambers
      // Lab (round 8): a level makes it tougher (round 14: damage and health each x their own growth per
      // level above its own)
      if (opts.level) { c.level = opts.level; c.power = levelPower(e.level, opts.level); c.hpScale = levelHealth(e.level, opts.level); }
      if (!c.isDummy) c.maxHealth = c.health = Math.round(e.max_health * this.diff().enemy_health * c.hpScale);
      c.homeYaw = ch.facingYaw;
      c.leash = opts.leash || 0;
      c.despawn = !!opts.despawn;
      c.encounter = opts.encounter || null;
      c.group = opts.group || null;
      this.events.push({ type: 'spawn', ch, who: c, id });
      if (opts.hostileTo) this.becomeHostile(c, opts.hostileTo);
      return c;
    }

    // True when a straight line from chest to chest doesn't hit a wall or pillar.
    lineOfSight(a, b) {
      const from = chest(a), to = chest(b);
      const d = V.sub(to, from);
      const dist = V.len(d);
      if (dist < 0.5) return true;
      return this.world.raycast(from, V.scale(d, 1 / dist), dist) >= dist - 0.3;
    }

    hostile(a, b) {
      return a !== b && a.faction !== b.faction && a.faction !== 'friendly' && b.faction !== 'friendly';
    }

    // (2026-10-26: a beast under the ground, `hidden`, is nobody's enemy until it comes up)
    enemiesOf(c) {
      return this.combatants.filter((o) => !o.dead && !o.hidden && o.state !== 'yielding' && this.hostile(c, o));
    }

    // Nearest living enemy, optionally only within `cone` degrees of the way `c` faces.
    nearestEnemy(c, { maxDist = 30, cone = 360 } = {}) {
      const facing = c.ch.getFacingDirection();
      let best = null, bestScore = Infinity;
      for (const e of this.enemiesOf(c)) {
        const to = V.sub(e.ch.position, c.ch.position);
        const d = Math.hypot(to.x, to.z);
        if (d > maxDist) continue;
        const ang = angleBetween(facing, to);
        if (ang > cone / 2 * DEG) continue;
        const score = d + ang * 2;
        if (score < bestScore) { best = e; bestScore = score; }
      }
      return best;
    }

    // Next target in front, sorted by distance (Tab / gamepad Y). Wraps around.
    cycleTarget(c, maxDist = 30) {
      const facing = c.ch.getFacingDirection();
      const list = this.enemiesOf(c)
        .filter((e) => flatDist(e.ch.position, c.ch.position) <= maxDist)
        .map((e) => ({ e, d: flatDist(e.ch.position, c.ch.position) + angleBetween(facing, V.sub(e.ch.position, c.ch.position)) * 3 }))
        .sort((a, b) => a.d - b.d)
        .map((x) => x.e);
      if (!list.length) return null;
      const i = list.indexOf(c.target);
      return list[(i + 1) % list.length];
    }

    // The closest enemy that is attacking `c` (used to keep fighting when a target falls).
    nextAttacker(c) {
      let best = null, bestD = 25;
      for (const e of this.enemiesOf(c)) {
        if (e.state !== 'hostile' || e.target !== c) continue;
        const d = flatDist(e.ch.position, c.ch.position);
        if (d < bestD) { best = e; bestD = d; }
      }
      return best;
    }

    // Which character a ray (tap, click or crosshair) points at, or null.
    pick(origin, dir, filter, maxDist = 60, slack = 0.2) {
      let best = null, bestT = maxDist;
      const d = V.norm(dir);
      for (const c of this.combatants) {
        if (c.dead || (filter && !filter(c))) continue;
        const r = c.ch.def.capsule_radius + slack;
        const a = V.add(c.ch.position, V.make(0, r, 0));
        const b = V.add(c.ch.position, V.make(0, c.ch.def.capsule_height - r, 0));
        // closest points between the ray and the body's centre line
        const u = d, w = V.sub(b, a), w0 = V.sub(origin, a);
        const A = V.dot(u, u), B = V.dot(u, w), C = V.dot(w, w), D = V.dot(u, w0), E = V.dot(w, w0);
        const den = A * C - B * B;
        let s = den > 1e-9 ? (B * E - C * D) / den : 0;
        let t = den > 1e-9 ? (A * E - B * D) / den : 0;
        t = Math.max(0, Math.min(1, t));
        s = Math.max(0, (V.dot(V.sub(V.add(a, V.scale(w, t)), origin), u)) / A);
        const p = V.add(origin, V.scale(u, s)), q = V.add(a, V.scale(w, t));
        if (V.len(V.sub(p, q)) <= r && s < bestT) { best = c; bestT = s; }
      }
      return best;
    }

    // ------------------------------------------------ damage
    dealDamage(src, tgt, amount, opts = {}) {
      if (!tgt || tgt.dead) return 0;
      // 2026-10-26: a beast under the ground or roaring between its phases can't be hurt
      if (tgt.hidden || tgt.immune) {
        if (src && src.isPlayer) this.events.push({ type: 'immune', target: tgt, source: src });
        return 0;
      }
      // (round 39) the hit after a good parry: `riposte` times, once
      if (src && src.riposteUntil > this.time && opts.kind !== 'bleed' && opts.kind !== 'burn') {
        amount *= (DATA.parry && DATA.parry.riposte) || 2;
        src.riposteUntil = 0;
        opts = Object.assign({}, opts, { riposte: true });
      }
      let crit = false;
      if (opts.roll !== false) {
        amount *= 1 + (this.random() * 2 - 1) * R.variance;
        if (this.random() < R.crit_chance + ((src && src.critBonus) || 0)) { amount *= R.crit_multiplier; crit = true; }
      }
      // round 21: a ward (Stand Fast, Arcane Ward, the survival ultimates) takes its share off
      if (tgt.guardUntil > this.time && tgt.guardCut > 0) amount *= 1 - tgt.guardCut;
      // armour (the player's worn armour) or a creature hiding in its shell takes less; (round 13) a boss
      // behind its ward takes nothing at all
      if (tgt.takenMultiplier) {
        const k = tgt.takenMultiplier(src, opts);         // (round 38: who hit it, and how: a boss's raised shield)
        if (k <= 0) {
          if (src && src.isPlayer) { this.events.push({ type: 'immune', target: tgt, source: src }); tgt.provokedAt = this.time; }
          if (src && src !== tgt && !src.dead) this.provoke(tgt, src);
          return 0;
        }
        amount *= k;
      }
      const riposted = !!opts.riposte;
      if (src && src.isPlayer && tgt.broken()) amount *= DATA.guard.open;                     // (round 42: an open guard)
      amount = Math.max(1, Math.round(amount));
      tgt.health -= amount;
      const now = this.time;
      tgt.lastFight = now;
      tgt.hitFlash = 0.25;
      if (src && src !== tgt) {
        const away = flat(V.sub(src.ch.position, tgt.ch.position));
        tgt.hitFrom = V.len(away) > 1e-6 ? V.norm(away) : null;
      }
      if (src) src.lastFight = now;
      if (src && src.isPlayer) { tgt.exchangeAt = now; tgt.struck = true; }    // (round 33: one you hit keeps after you: stays())
      if (tgt.isPlayer && src) src.exchangeAt = now;
      if (tgt.isDummy) {
        if (now - tgt.dps.last > R.dummy_reset) { tgt.dps.start = now; tgt.dps.total = 0; }
        tgt.dps.total += amount;
        tgt.dps.last = now;
      }
      if (src && src.isPlayer && tgt.target && tgt.target.helper && tgt.state === 'hostile') tgt.target = src;      // (round 44: hit one that is after a friend, and it comes for you)
      if (src && src !== tgt && src.isPlayer) tgt.provokedAt = now;       // (round 31: you hit it: even a passive one fights back)
      this.events.push({ type: 'damage', target: tgt, source: src, amount, crit, kind: opts.kind || 'hit', basic: !!opts.basic, riposte: !!opts.riposte });
      // round 21: the talents' lifesteal (a share of every hit you deal heals you; not bleeding or burning)
      if (src && src !== tgt && src.lifesteal > 0 && !src.dead && opts.kind !== 'bleed' && opts.kind !== 'burn') this.heal(src, amount * src.lifesteal);
      if (src && src !== tgt && !src.dead) this.provoke(tgt, src);
      // round 29: your bar fills from your hits (and changes when you are hit)
      const kind = opts.kind || 'hit';
      if (src && src !== tgt && src.isPlayer && src.resSpec() && (kind === 'hit' || kind === 'special')) {
        const K = src.resSpec();
        let g = opts.basic ? K.on_hit : K.on_hit * (K.ability_share || 0);
        if (crit) g += K.on_crit || 0;
        if (K.far && flatDist(src.ch.position, tgt.ch.position) >= K.far_from) g += K.far;
        src.gain(g);
      }
      if (tgt.isPlayer && tgt.resSpec() && src && src !== tgt && tgt.resSpec().on_hurt) tgt.gain(tgt.resSpec().on_hurt);
      if (tgt.health <= 0) {
        if (tgt.isDummy) tgt.health = tgt.maxHealth;      // dummies never fall over
        else this.kill(tgt, src);
      } else if (src && src.isPlayer && kind !== 'bleed' && kind !== 'burn' &&
        this.wearGuard(tgt, riposted ? 'riposte' : opts.heavy ? 'heavy' : opts.strike ? 'strike' : opts.basic ? 'auto' : 'ability', src, opts.breaker)) {
        // (round 42: its guard gave way: wearGuard has done the rest)
      } else if (WT && src && src.isPlayer && !tgt.isPlayer && !tgt.isDummy && !tgt.boss && !tgt.bossFight && kind !== 'bleed' && kind !== 'burn') {
        // round 29: weight. A crit throws an ordinary foe back; a weakened one hit hard staggers (and can be finished).
        if (crit && !tgt.elite && tgt.ch.applyKnockback) tgt.ch.applyKnockback(V.sub(tgt.ch.position, src.ch.position), WT.crit_push);
        const frac = tgt.health / tgt.maxHealth, at = tgt.elite ? WT.stagger_elite : WT.stagger_at;
        // (round 46, owner: "shouldercharge triggers execute ... everything is so easy with that execute": not from a guard
        // breaker, and not again for `finish_every` s after the last one)
        if (!opts.breaker && now >= (src.executeAt || 0) && frac <= at && (crit || opts.heavy || !opts.basic || frac <= WT.stagger_always) && !tgt.staggered(now)) {
          tgt.staggerUntil = now + WT.stagger_time;
          this.stun(tgt, WT.stagger_time);
          this.events.push({ type: 'stagger', who: tgt, by: src });
        }
      }
      return amount;
    }

    // Round 42: a blow of a kind ('auto', 'strike', 'heavy', 'ability', 'riposte', 'parry') wears `c`'s guard down. True when
    // it breaks: an ordinary foe reels and can be executed; an elite or a boss is stunned a moment and stands open.
    wearGuard(c, how, by, extra = 0) {
      const G = DATA.guard, max = c.guardMax ? c.guardMax() : 0, now = this.time;
      if (!max || c.dead || c.hidden || c.immune || c.broken(now) || c.staggered(now) || now < (c.guardBackAt || 0)) return false;
      const since = now - (c.guardHitAt === undefined ? now : c.guardHitAt);
      if (since > G.rest) c.poise = Math.max(0, (c.poise || 0) - (since - G.rest) * G.back * max / 100);
      c.guardHitAt = now;
      c.poise = (c.poise || 0) + (G.wear[how] || 0) + (extra || 0);
      if (c.poise < max) return false;
      const big = c.boss || c.bossFight || c.elite, T = big ? G.open_time : G.open_small || 3;
      c.poise = 0; c.brokenFor = T; c.brokenUntil = now + T; c.guardBackAt = now + T + G.again;
      this.stun(c, big ? G.stun : G.stun_small || 1.1);           // (round 46: it stands open; only a weakened foe can be executed)
      this.events.push({ type: 'broken', who: c, by });
      return true;
    }

    // Being hit starts the fight: the victim turns on the attacker and its group joins in.
    // (round 31: a passive one too, and its herd with it: a hit is what provokes them; see becomeHostile)
    provoke(victim, attacker) {
      if (victim.helper) return;                                   // (round 44: a helper picks its own foes)
      if (victim.isPlayer) {
        victim.defendPaused = false;      // being hit always switches self-defence back on
        victim.defend();
        return;
      }
      if (victim.behaviour === 'dummy' || victim.state === 'yielding') return;    // (one who gave up only runs)
      const hit = victim.provoked(this.time);
      if (victim.state !== 'hostile') this.becomeHostile(victim, attacker);
      if (victim.group) {
        for (const ally of victim.group) {
          if (ally === victim || ally.dead || ally.state === 'hostile' || ally.state === 'yielding') continue;
          if (flatDist(ally.ch.position, victim.ch.position) <= ally.profile.help_radius) { if (hit) ally.provokedAt = this.time; this.becomeHostile(ally, attacker); }
        }
      }
      // round 21: a headquarters (its chief and both rings, wildlife.js) fights as one
      if (victim.hq) {
        for (const ally of victim.hq) {
          if (ally === victim || ally.dead || ally.state === 'hostile' || ally.state === 'yielding' || this.combatants.indexOf(ally) < 0) continue;
          if (flatDist(ally.ch.position, victim.ch.position) <= HQ_CALL) { if (hit) ally.provokedAt = this.time; this.becomeHostile(ally, attacker); }
        }
      }
    }

    becomeHostile(c, target) {
      if (c.state === 'yielding') return;
      // round 31 (owner: "aggressive enemies, that attack you and passive they only attack if provoked"): a passive
      // one does not turn on you for coming near, only for a hit on it or its herd (or one scripted to: force)
      if (target && target.isPlayer && c.calm(this.time)) return;
      if (target && target.isPlayer && this.canYield(c, target) && this.random() < (YIELD.chance || 0)) { this.yieldTo(c, target); return; }
      c.state = 'hostile';
      c.target = target;
      c.lastFight = this.time;
      c.exchangeAt = this.time;
      this.events.push({ type: 'aggro', who: c, target });
      if (target && target.isPlayer) target.defend();   // the player defends straight away
    }

    // Round 14 (owner, 2026-10-27: "bad guys giving up when they see a golden weapon"): a bandit who
    // turns on a player holding an orange legendary (`golden`: its name) may throw down instead, out in
    // the open land: it runs (YIELD.run s, or YIELD.away m from you) and is gone, and a purse falls where
    // it stood (the page drops it on the 'yield' event). Leaders (elites), chiefs, bosses, beasts,
    // creatures and anyone in a dungeon or the raid stand and fight, and so does a bandit above your
    // level (`charLevel`). story_events_data.py YIELD.
    canYield(c, p) {
      if (!p || !p.golden || c.dead || c.isPlayer || c.wild || c.elite || c.den || c.bossFight || c.beastFight) return false;
      const e = c.profile || {};
      if (c.behaviour === 'boss' || e.moves || e.role === 'chief' || (YIELD.groups || []).indexOf(e.group) < 0) return false;
      return (c.level || e.level || 1) <= (p.charLevel || 1);
    }

    yieldTo(c, from) {
      if (c.dead || c.state === 'yielding') return;
      c.state = 'yielding';
      c.target = null;
      c.action = null;
      c.yieldFrom = V.copy(from.ch.position);
      c.yieldAt = this.time;
      c.yieldHome = V.copy(c.ch.position);
      if (from.target === c) { from.target = null; from.engaged = false; }
      this.events.push({ type: 'yield', who: c, from, weapon: from.golden, at: V.copy(c.ch.position) });
    }

    kill(c, killer) {
      c.dead = true;
      c.health = 0;
      c.deadTime = this.time;
      c.action = null;
      c.statuses = [];
      c.stunLeft = 0;
      c.ch.setMoveInput(V.make(), false);
      if (c.helper) { c.engaged = false; c.target = null; this.events.push({ type: 'helper_down', who: c, by: killer }); return; }   // (round 44: knocked down, never killed)
      this.events.push({ type: 'death', who: c, killer });
    }

    // Round 39: a hurt that no armour or ward softens (a fall). Returns what it took.
    hurt(c, amount, kind = 'fall') {
      if (!c || c.dead) return 0;
      const n = Math.max(1, Math.round(amount));
      c.health -= n;
      c.lastFight = this.time;
      this.events.push({ type: 'damage', target: c, source: null, amount: n, crit: false, kind });
      if (c.health <= 0) { c.health = 0; this.kill(c, null); }
      return n;
    }

    // ------------------------------------------------ round 39: the parry
    // (owner, 2026-12-13: "add the parry too"). Press it as a blow is about to land (the foe flashes first, the
    // page's cue: `cue` s before): for `window` s (scaled by the difficulty's warning) a blow, a shot or a boss's
    // wedge or charge does nothing to you; the foe reels (`stun`, a boss `boss_stun`), your next hit does `riposte`
    // times (within `riposte_time` s), your path's bar fills (`fill`) and you can parry again at once. A shot flies
    // back at whoever loosed it (`reflect` times). Pressed with nothing coming: `cooldown` s before the next.
    // combat_data.json "parry" (content/r39.js).
    parry(c) {
      const P = DATA.parry || {}, now = this.time;
      if (!c || c.dead || c.stunLeft > 0 || now < (c.parryReadyAt || 0)) return false;
      c.parryUntil = now + (P.window || 0.35) * Math.max(0.7, this.diff().enemy_windup || 1);
      c.parryReadyAt = now + (P.cooldown || 0.75);
      this.events.push({ type: 'parry_try', who: c });
      return true;
    }
    parrying(c) { return !!c && !c.dead && c.parryUntil > this.time; }
    parried(c, from, how) {
      const P = DATA.parry || {}, now = this.time;
      c.parryUntil = 0;
      c.parryReadyAt = now + 0.08;                     // a good parry: ready again at once (chain them)
      c.riposteUntil = now + (P.riposte_time || 3);
      c.nextStrikeAt = 0;
      c.swingLeft = Math.min(c.swingLeft, 0.15);       // and you strike back straight away
      c.parries = (c.parries || 0) + 1;
      c.gain(P.fill || 25);
      if (from && !from.dead && how !== 'shot') this.wearGuard(from, 'parry', c);                   // (round 42)
      if (from) from.parriedAt = now;
      if (from && !from.dead && !from.isDummy && how !== 'shot') {
        this.stun(from, from.bossFight ? (P.boss_stun || 0.8) : (P.stun || 1.2));
        from.ch.applyKnockback(V.norm(V.make(from.ch.position.x - c.ch.position.x || 1e-3, 0, from.ch.position.z - c.ch.position.z)), P.knock || 2.5);
      }
      if (from && !from.dead && from.state !== 'hostile' && !from.isDummy) this.provoke(from, c);
      this.events.push({ type: 'parry', who: c, from, how });
    }

    stun(c, seconds) {
      if (c.isDummy) return;
      c.stunLeft = Math.max(c.stunLeft, seconds);
      if (c.action && c.action.type === 'attack') c.action = null;
      this.events.push({ type: 'stun', who: c, seconds });
    }

    // Round 21: health back to `c` (lifesteal, the survival ultimates), and a ward: `cut` of every hit taken off
    // for `seconds` (a stronger ward replaces a weaker one; the same again lasts longer).
    heal(c, amount) {
      const n = Math.round(Math.max(0, amount));
      if (!n || c.dead || c.health >= c.maxHealth) return 0;
      const got = Math.min(n, c.maxHealth - c.health);
      c.health += got;
      this.events.push({ type: 'heal', who: c, amount: got });
      return got;
    }

    guard(c, cut, seconds) {
      if (c.dead) return;
      if (this.time >= c.guardUntil || cut >= c.guardCut) c.guardCut = cut;
      c.guardUntil = Math.max(c.guardUntil, this.time + seconds);
      this.events.push({ type: 'guard', who: c, cut: c.guardCut, until: c.guardUntil });
    }

    addStatus(target, source, kind, total, time) {
      const ticks = Math.max(1, Math.round(time / DOT_TICK));
      const existing = target.statuses.find((s) => s.kind === kind && s.source === source);
      const status = { kind, source, per: total / ticks, left: ticks, tick: DOT_TICK };
      if (existing) Object.assign(existing, status);
      else target.statuses.push(status);
    }

    // ------------------------------------------------ projectiles
    // Player shots home in on their target; enemy shots fly straight, so they can be dodged.
    fire(owner, proj, target, damage, opts) {
      const from = V.add(chest(owner.ch), V.scale(owner.ch.getFacingDirection(), 0.45));
      let dir = opts.dir || (target ? V.sub(chest(target.ch), from) : owner.ch.getFacingDirection());
      dir = V.norm(dir);
      const range = opts.range || (target ? flatDist(from, target.ch.position) + 10 : 30);
      const p = {
        id: this._nextProjectile++, owner, kind: proj.kind, pos: from, dir, speed: proj.speed,
        target: proj.homing ? target : null, damage, life: range / proj.speed + 0.3,
        strike: !!opts.strike, heavy: !!opts.heavy, pierce: !!opts.pierce, hits: new Set(), dmgKind: opts.kind || 'hit', basic: !!opts.basic,
        splash: opts.splash || null, burn: opts.burn || null, bleed: opts.bleed || null,
        stun: opts.stun || 0, lifesteal: opts.lifesteal || 0, low: opts.low || null,            // (round 21)
      };
      this.projectiles.push(p);
      this.events.push({ type: 'shot', projectile: p });
      return p;
    }

    _stepProjectiles(dt) {
      for (const p of this.projectiles.slice()) {
        p.life -= dt;
        if (p.target && !p.target.dead) p.dir = V.norm(V.sub(chest(p.target.ch), p.pos));
        const steps = Math.max(1, Math.ceil(p.speed * dt / 0.4));
        let done = p.life <= 0;
        for (let i = 0; i < steps && !done; i++) {
          p.pos = V.add(p.pos, V.scale(p.dir, p.speed * dt / steps));
          if (this.world.sphereBlocked(p.pos, 0.04)) done = true;
          if (done) { this.events.push({ type: 'impact', at: V.copy(p.pos), kind: p.kind }); break; }
          for (const c of this.combatants) {
            if (c.dead || c.hidden || p.hits.has(c) || !this.hostile(p.owner, c)) continue;
            const r = c.ch.def.capsule_radius + 0.12;
            const base = c.ch.position;
            const y = Math.max(base.y + r, Math.min(base.y + c.ch.def.capsule_height - r, p.pos.y));
            if (Math.hypot(p.pos.x - base.x, p.pos.y - y, p.pos.z - base.z) > r) continue;
            // (round 39) a shot parried flies back at whoever loosed it, harder
            if (this.parrying(c) && p.owner && !p.owner.dead && p.owner !== c && !p.owner.isDummy) {
              const back = p.owner;
              this.parried(c, back, 'shot');
              p.owner = c; p.target = back; p.hits = new Set([c]); p.basic = false; p.dmgKind = 'parry';
              p.damage *= (DATA.parry && DATA.parry.reflect) || 1.5;
              p.life = Math.max(p.life, flatDist(p.pos, back.ch.position) / p.speed + 0.6);
              p.dir = V.norm(V.sub(chest(back.ch), p.pos));
              break;
            }
            p.hits.add(c);
            this._projectileHit(p, c);
            if (!p.pierce) { done = true; break; }
          }
        }
        if (done) this.projectiles.splice(this.projectiles.indexOf(p), 1);
      }
    }

    _projectileHit(p, c) {
      if (p.basic && p.owner && p.owner.isPlayer && c.staggered()) { this.events.push({ type: 'impact', at: V.copy(p.pos), kind: p.kind, target: c }); return; }   // (round 29)
      const low = p.low && c.health < c.maxHealth * p.low.health;
      const dealt = this.dealDamage(p.owner, c, p.damage * (low ? p.low.bonus : 1), { kind: p.dmgKind, basic: p.basic, strike: p.strike, heavy: p.heavy });
      if (dealt && p.lifesteal && p.owner && !p.owner.dead) this.heal(p.owner, dealt * p.lifesteal);
      if (p.stun && !c.dead) this.stun(c, p.stun);
      if (p.basic && p.owner && p.owner.proc && !p.owner.dead) this.procHit(p.owner, c, p.owner.proc, dealt);
      if (c.dead && p.onKill) p.onKill(c);
      if (p.burn && !c.dead) this.addStatus(c, p.owner, 'burn', p.burn.total, p.burn.time);
      if (p.bleed && !c.dead) this.addStatus(c, p.owner, 'bleed', p.bleed.total, p.bleed.time);
      if (p.splash) {
        for (const o of this.enemiesOf(p.owner)) {
          if (o === c) continue;
          if (flatDist(o.ch.position, c.ch.position) - o.ch.def.capsule_radius > p.splash.radius) continue;
          this.dealDamage(p.owner, o, p.splash.amount, { kind: p.dmgKind });
          if (p.burn && !o.dead) this.addStatus(o, p.owner, 'burn', p.burn.total, p.burn.time);
        }
        this.events.push({ type: 'fx', fx: 'ring', at: V.copy(c.ch.position), radius: p.splash.radius, color: 'fire' });
      }
      this.events.push({ type: 'impact', at: V.copy(p.pos), kind: p.kind, target: c });
    }

    // 2026-10-26: a legendary weapon's extra on an ordinary hit of `owner` on `target`
    // (items_data.py LEGENDARY proc): 'nova' every `every` hits, a burst round the target that burns;
    // 'chain' with `chance`, lightning on the target that jumps to `jumps` more foes within `range`.
    // Round 18 (named weapons, items_data.py NAMED): every `every` ordinary hits, 'whirlwind' (you spin: all
    // round you), 'bleed', 'shockwave' (a slam round the target that dazes), 'cleave' (all in front of you),
    // 'split' (more foes near the target), 'leech' (heal from the hit: `dealt` is what it did), 'crush'
    // (a heavy blow); each sends {type: 'proc', kind, at, who, target} for the page's effects.
    procHit(owner, target, proc = owner.proc, dealt = 0) {
      if (!proc || !target) return false;
      const base = owner.attack().damage;
      if (proc.every) {
        owner.procHits = (owner.procHits || 0) + 1;
        if (owner.procHits % proc.every !== 0) return false;
      }
      const near = (at, r) => this.enemiesOf(owner).filter((o) => !o.dead && flatDist(o.ch.position, at) - o.ch.def.capsule_radius <= r);
      const done = (kind, at, extra = {}) => { this.events.push(Object.assign({ type: 'proc', who: owner, kind, at: V.copy(at), target }, extra)); return true; };
      if (proc.kind === 'whirlwind') {
        const at = owner.ch.position;
        for (const o of near(at, proc.radius)) this.dealDamage(owner, o, base * proc.damage + (proc.bonus || 0), { kind: 'proc' });
        this.events.push({ type: 'fx', fx: 'ring', at: V.copy(at), radius: proc.radius, color: 'steel' });
        return done('whirlwind', at, { radius: proc.radius });
      }
      if (proc.kind === 'bleed') {
        if (!target.dead) this.addStatus(target, owner, 'bleed', base * proc.bleed, proc.time || 4);
        return done('bleed', target.ch.position);
      }
      if (proc.kind === 'shockwave') {
        const at = target.ch.position;
        for (const o of near(at, proc.radius)) {
          this.dealDamage(owner, o, base * proc.damage + (proc.bonus || 0), { kind: 'proc' });
          if (!o.dead && proc.stun && !o.boss) this.stun(o, proc.stun);
        }
        this.events.push({ type: 'fx', fx: 'ring', at: V.copy(at), radius: proc.radius, color: 'sand' });
        return done('shockwave', at, { radius: proc.radius });
      }
      if (proc.kind === 'cleave') {
        const at = owner.ch.position, face = owner.ch.getFacingDirection(), half = (proc.arc || 120) / 2 * Math.PI / 180;
        for (const o of near(at, proc.radius)) {
          const d = flat(V.sub(o.ch.position, at)), L = V.len(d);
          if (o !== target && L > 1e-6 && Math.acos(Math.max(-1, Math.min(1, (d.x * face.x + d.z * face.z) / L))) > half) continue;
          this.dealDamage(owner, o, base * proc.damage + (proc.bonus || 0), { kind: 'proc' });
        }
        return done('cleave', at, { radius: proc.radius, dir: V.copy(face) });
      }
      if (proc.kind === 'split') {
        const at = target.ch.position, hit = near(at, proc.range).filter((o) => o !== target)
          .sort((a, b) => flatDist(a.ch.position, at) - flatDist(b.ch.position, at)).slice(0, proc.count || 2);
        const points = [];
        for (const o of hit) { this.dealDamage(owner, o, base * proc.damage, { kind: 'proc' }); points.push(V.add(o.ch.position, V.make(0, 1, 0))); }
        return done('split', at, { points });
      }
      if (proc.kind === 'leech') {
        const heal = Math.round(Math.max(0, dealt) * proc.heal);
        if (heal > 0 && !owner.dead) {
          owner.health = Math.min(owner.maxHealth, owner.health + heal);
          this.events.push({ type: 'heal', who: owner, amount: heal });
        }
        return done('leech', target.ch.position, { amount: heal });
      }
      if (proc.kind === 'crush') {
        if (!target.dead) this.dealDamage(owner, target, base * proc.damage + (proc.bonus || 0), { kind: 'proc' });
        return done('crush', target.ch.position);
      }
      if (proc.kind === 'nova') {
        const at = V.copy(target.ch.position);
        for (const o of this.enemiesOf(owner)) {
          if (flatDist(o.ch.position, at) - o.ch.def.capsule_radius > proc.radius) continue;
          this.dealDamage(owner, o, base * proc.damage, { kind: 'proc' });
          if (proc.burn && !o.dead) this.addStatus(o, owner, 'burn', base * proc.burn, proc.burn_time || 4);
        }
        this.events.push({ type: 'fx', fx: 'ring', at, radius: proc.radius, color: proc.fx || 'fire' });
        this.events.push({ type: 'proc', who: owner, kind: 'nova', at });
        return true;
      }
      if (proc.kind === 'chain') {
        if (this.random() >= proc.chance) return false;
        const hit = [target], points = [V.add(target.ch.position, V.make(0, 6, 0)), V.add(target.ch.position, V.make(0, 1, 0))];
        if (!target.dead) this.dealDamage(owner, target, base * proc.damage, { kind: 'proc' });
        let from = target;
        for (let k = 0; k < (proc.jumps || 0); k++) {
          let best = null, bestD = proc.range;
          for (const o of this.enemiesOf(owner)) {
            if (hit.includes(o)) continue;
            const d = flatDist(o.ch.position, from.ch.position);
            if (d < bestD) { best = o; bestD = d; }
          }
          if (!best) break;
          hit.push(best);
          this.dealDamage(owner, best, base * proc.damage * 0.8, { kind: 'proc' });
          points.push(V.add(best.ch.position, V.make(0, 1, 0)));
          from = best;
        }
        this.events.push({ type: 'fx', fx: 'chain', points, color: 'chain' });
        this.events.push({ type: 'proc', who: owner, kind: 'chain', at: V.copy(target.ch.position) });
        return true;
      }
      return false;
    }

    // Run `fn` after `seconds` (in the fight's own time).
    later(seconds, fn) { this.timers.push({ at: this.time + seconds, fn }); }

    // ------------------------------------------------ every physics frame
    step(dt) {
      for (const c of this.combatants.slice()) c.update(dt);
      if (this.timers.length) {
        const due = this.timers.filter((t) => t.at <= this.time);
        this.timers = this.timers.filter((t) => t.at > this.time);
        for (const t of due) t.fn();
      }
      this._stepProjectiles(dt);
      for (const enc of this.encounters) enc.update(dt);
      const now = this.time;
      for (const c of this.combatants.slice()) {
        if (c.dead && c.despawn && now - c.deadTime > R.corpse_time) this.remove(c);
        // one who gave up is gone once it is far enough away (counted as fallen: its camp fills its place later)
        else if (c.state === 'yielding' && (now - c.yieldAt > (YIELD.run || 7) || flatDist(c.ch.position, c.yieldFrom) > (YIELD.away || 28))) {
          c.dead = true; c.yielded = true; c.deadTime = now; c.health = 0;
          this.remove(c);
        }
      }
      const p = this.player;
      if (p && p.dead && !this.holdRevive && now - p.deadTime > PLAYER_REVIVE) this.revive(p);     // (round 31: unless you are choosing where)
      this._giveUp(dt);
    }

    // Round 9 (Lab): a foe running away from you, or one you have left far behind (give_up_distance
    // for give_up_after seconds), stops fighting: it goes home (or calms down where it is), and you
    // leave combat combat_timeout seconds after the last blow. Leashes and bosses have their own
    // rules too; this catches everything else (a fleeing grazer, a camp with no leash).
    _giveUp(dt) {
      const p = this.player;
      if (!p) return;
      const far = R.give_up_distance || 35, after = R.give_up_after || 2, stall = R.stall_give_up || 12;
      const now = this.time;
      for (const c of this.combatants) {
        if (c === p || c.dead || c.state !== 'hostile' || c.target !== p) { c.farFor = 0; if (c.state !== 'hostile') c.struck = false; continue; }
        if (c.behaviour === 'boss' || c.beastFight || (c.profile && c.profile.moves)) continue;   // bosses reset themselves (wildlife.js, bossfight.js)
        const fleeing = !!(c.wild && c.wild.mood === 'flee');
        // (round 33) in a dungeon a foe fighting you never gives up; out in the land one you have hit only does once it
        // has lost you altogether (chase_lost_distance m away for chase_lost_after s: you ran far, or travelled)
        if (!fleeing && this.holdAggro) { c.farFor = 0; continue; }
        if (!fleeing && c.struck) {
          c.farFor = flatDist(c.ch.position, p.ch.position) > (R.chase_lost_distance || 90) ? (c.farFor || 0) + dt : 0;
          if (c.farFor <= (R.chase_lost_after || 5)) continue;
          c.state = 'returning'; c.target = null; c.farFor = 0; c.struck = false;
          if (p.target === c) p.engaged = false;
          this.events.push({ type: 'give_up', who: c, why: 'lost' });
          continue;
        }
        c.farFor = flatDist(c.ch.position, p.ch.position) > far ? (c.farFor || 0) + dt : 0;
        // 2026-10-26: nobody on either side (its pack or camp counts with it) landed a hit for a while
        const stalled = now - this.lastExchange(c) > stall;
        if (!fleeing && c.farFor <= after && !stalled) continue;
        c.state = fleeing || c.behaviour === 'grazer' ? 'neutral' : 'returning';     // grazers have no home to walk to
        c.target = null;
        c.farFor = 0;
        if (p.target === c) p.engaged = false;                 // and you stop going after it (hit it to start again)
        this.events.push({ type: 'give_up', who: c, why: fleeing ? 'fled' : stalled ? 'stalled' : 'far' });
      }
    }

    // Round 33 (owner, 2026-12-05: "you can pull mobs to a point where they start running back to their place ... can we
    // make the mob that is being hit to still follow you ... any ones you dont attack can reset. In dungeons, once you get
    // agro either the mob dies or you. you never lose agro"): true while `c` is after you and must not turn back at its
    // leash: in a dungeon (holdAggro, set by the page), any foe fighting you; out in the land, one you have hit.
    stays(c) {
      const p = this.player;
      return !!p && !p.dead && !c.dead && c.state === 'hostile' && c.target === p && (this.holdAggro || !!c.struck);
    }

    // The last hit between the player and `c` or anyone in its group (a pack, a camp), the fallen too:
    // the blow that felled the archer's last friend is still part of the fight.
    lastExchange(c) {
      let t = c.exchangeAt;
      if (c.group) for (const m of c.group) if (m.exchangeAt > t) t = m.exchangeAt;
      return t;
    }

    revive(c) {
      c.dead = false;
      c.health = c.maxHealth;
      c.statuses = [];
      c.stunLeft = 0;
      c.action = null;
      c.target = null;
      c.engaged = false;
      c.ch.position = V.copy(this.respawnPoint);
      c.ch.velocity = V.make();
      this.events.push({ type: 'revive', who: c });
    }
  }

  // ------------------------------------------------------------- enemy brain (enemy_controller.gd)

  class EnemyController {
    updateIntent(ch) {
      const c = ch.combat;
      const stop = () => ch.setMoveInput(V.make(), false);
      if (!c || c.dead) { stop(); return; }
      if (c.state === 'yielding') {          // round 14: it gave up: run, away from where you stood
        const away = flat(V.sub(ch.position, c.yieldFrom));
        ch.setMoveInput(V.len(away) > 0.01 ? V.norm(away) : V.make(1, 0, 0), true);
        return;
      }
      if (c.state === 'returning') {
        const to = flat(V.sub(c.home, ch.position));
        if (V.len(to) < 0.6) {
          c.state = 'neutral';
          c.health = c.maxHealth;
          c.target = null;
          stop();
          ch.setFaceDirection(V.make(Math.sin(c.homeYaw), 0, Math.cos(c.homeYaw)));
          return;
        }
        ch.setMoveInput(V.norm(to), false);
        return;
      }
      const t = c.target;
      if (c.state !== 'hostile' || !t || t.dead) {
        if (c.state === 'hostile') { c.state = c.leash ? 'returning' : 'neutral'; c.target = null; }
        stop();
        return;
      }
      if (c.leash && flatDist(ch.position, c.home) > c.leash && !c.cw.stays(c)) {      // (round 33: not one you hit)
        c.state = 'returning';
        c.target = null;
        return;
      }
      const atk = c.attack();
      const to = flat(V.sub(t.ch.position, ch.position));
      const centre = V.len(to);
      const gap = edgeDist(ch, t.ch);
      let move = V.make();
      if (c.behaviour === 'ranged') {
        const [near, far] = c.profile.keep_distance;
        if (centre > far || gap > atk.reach || !c.cw.lineOfSight(ch, t.ch)) move = V.norm(to);
        else if (centre < near) move = V.scale(V.norm(to), -1);
      } else if (gap > atk.reach * 0.8) {
        move = V.norm(to);
      }
      if (c.action) move = V.make();      // plant the feet while swinging
      ch.setMoveInput(move, false);
      if (V.len(move) < 0.01) ch.setFaceDirection(to);
    }
  }

  // Round 44: someone fighting beside you. Whoever is after them first, then whoever is after the other friend, then the one
  // you fight, then the nearest; never far from their post; an archer keeps out of reach. Nobody left: back to the post.
  class HelperController {
    updateIntent(ch) {
      const c = ch.combat, stop = () => ch.setMoveInput(V.make(), false);
      if (!c || !c.helper || c.dead) { stop(); return; }
      const cw = c.cw, H = c.helper, post = V.make(H.post[0], 0, H.post[1]), roam = H.roam || 8, atk = c.attack();
      const foes = cw.enemiesOf(c).filter((e) => e.state === 'hostile' && !e.isDummy && flatDist(e.ch.position, post) < roam + atk.reach + 1);
      const rank = (e) => (e.target === c ? 0 : e.target && e.target.helper ? 6 : e === cw.player.target ? 9 : 14) + flatDist(e.ch.position, ch.position) + (e === c.target ? -2 : 0);
      const t = foes.length ? foes.reduce((a, b) => (rank(a) <= rank(b) ? a : b)) : null;
      c.target = t; c.engaged = !!t;
      const home = flat(V.sub(post, ch.position)), away = V.len(home);
      if (!t) {
        if (away > 0.7) ch.setMoveInput(V.norm(home), false);
        else { stop(); if (H.face) ch.setFaceDirection(V.make(H.face[0] - ch.position.x, 0, H.face[1] - ch.position.z)); }
        return;
      }
      const to = flat(V.sub(t.ch.position, ch.position)), gap = edgeDist(ch, t.ch);
      let move = V.make();
      if (atk.kind === 'melee') { if (gap > atk.reach * 0.8 && flatDist(t.ch.position, post) < roam + 1) move = V.norm(to); }
      else if (gap < 3 && away < roam) move = V.scale(V.norm(to), -1);
      else if (gap > atk.reach || !cw.lineOfSight(ch, t.ch)) move = V.norm(to);
      if (away > roam && V.dot(move, home) < 0) move = V.make();
      if (c.action) move = V.make();
      ch.setMoveInput(move, false);
      if (V.len(move) < 0.01) ch.setFaceDirection(to);
    }
  }

  // Player movement with combat: walks into range of the target when you are not steering.
  // `input` is the direction from the keys/stick/touch (already camera-relative).
  function playerMove(c, input) {
    if (!c || c.dead || V.len(input) > 0.05 || !c.engaged || !c.target || c.target.dead || c.target.hidden) return input;
    const atk = c.attack();
    const gap = edgeDist(c.ch, c.target.ch);
    const to = flat(V.sub(c.target.ch.position, c.ch.position));
    const queued = c.queuedSpecialUntil > c.cw.time;
    const clear = atk.kind === 'melee' || c.cw.lineOfSight(c.ch, c.target.ch);
    if (gap <= atk.reach * 0.85 && clear) {
      c.ch.setFaceDirection(to);
      return V.make();
    }
    if (!c.autoApproach && !queued) return input;
    return V.norm(to);
  }

  // ------------------------------------------------------------- the arena (arena_challenge.gd)

  class ArenaChallenge {
    constructor(cw, spec = DATA.arena) {
      this.cw = cw;
      this.spec = spec;
      this.state = 'idle';     // idle, countdown, wave, break, cleared, failed
      this.wave = -1;
      this.timer = 0;
      this.started = 0;
      this.finishedIn = 0;
      this.enemies = [];
      this.defeated = 0;
      this.total = spec.waves.reduce((n, w) => n + w.length, 0);
      // Round 24 (owner: "make the arena a quest with a cooldown"): the page says when the gate is open (the arena
      // master's quest is under way) and at what level the fighters come (yours)
      this.allow = null;       // () => true when you may fight
      this.levelOf = null;     // () => the fighters' level
      this._toldClosed = false;
      cw.encounters.push(this);
    }

    inside(pos) {
      const [x0, x1, z0, z1] = this.spec.bounds;
      return pos.x >= x0 && pos.x <= x1 && pos.z >= z0 && pos.z <= z1;
    }

    status() {
      const left = this.total - this.defeated;
      return { state: this.state, wave: this.wave + 1, waves: this.spec.waves.length, left, total: this.total,
        timer: this.timer, time: this.state === 'cleared' ? this.finishedIn : (this.started ? this.cw.time - this.started : 0) };
    }

    update(dt) {
      const p = this.cw.player;
      if (!p) return;
      const inside = !p.dead && this.inside(p.ch.position);
      switch (this.state) {
        case 'idle':
          if (inside && this.allow && !this.allow()) {
            if (!this._toldClosed) { this._toldClosed = true; this.cw.events.push({ type: 'arena', state: 'closed' }); }
            break;
          }
          if (!inside) this._toldClosed = false;
          if (inside) {
            this.state = 'countdown';
            this.timer = this.spec.countdown;
            this.wave = -1;
            this.defeated = 0;
            this.started = 0;
            this.cw.events.push({ type: 'arena', state: 'countdown' });
          }
          break;
        case 'countdown':
        case 'break':
          if (!inside) { this._end('idle'); break; }
          this.timer -= dt;
          if (this.timer <= 0) this._spawnWave(this.wave + 1);
          break;
        case 'wave': {
          if (p.dead) { this._end('failed'); break; }
          if (!inside) { this._end('idle'); break; }
          this.defeated = this.total - this._remaining();
          const alive = this.enemies.filter((e) => !e.dead).length;
          if (alive === 0) {
            const last = this.wave + 1 >= this.spec.waves.length;
            const heal = last ? 0 : p.maxHealth * (this.spec.wave_heal || 0) * this.cw.diff().wave_heal;
            if (heal > 0) {
              p.health = Math.min(p.maxHealth, p.health + heal);
              this.cw.events.push({ type: 'heal', who: p, amount: Math.round(heal) });
            }
            if (this.wave + 1 < this.spec.waves.length) {
              this.state = 'break';
              this.timer = this.spec.break;
              this.cw.events.push({ type: 'arena', state: 'break', wave: this.wave + 1 });
            } else {
              this.finishedIn = this.cw.time - this.started;
              this._end('cleared');
            }
          }
          break;
        }
        case 'cleared':
        case 'failed':
          if (!p.dead && p.ch.position.x < this.spec.gate_x - 0.5) {
            this.state = 'idle';
            this.cw.events.push({ type: 'arena', state: 'idle' });
          }
          break;
        case 'strike':
          // Round 21: one blow on the target (a ranged weapon: a hit at its reach) with what the ability carries
          if (once(v.hit_at)) {
            const t = a.target, w = this.weapon();
            const reach = this.attack().reach + (v.reach_bonus || 0) + (w.kind === 'melee' ? R.melee_grace : 0);
            if (t && !t.dead && this.inReach(t, reach) && (w.kind === 'melee' || cw.lineOfSight(this.ch, t.ch))) {
              strikeOn(t, weaponDamage * v.multiplier);
              if (v.knockback && !t.dead && !t.isDummy) t.ch.applyKnockback(V.sub(t.ch.position, this.ch.position), v.knockback);
              cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(t.ch.position), radius: 1.2, color: v.fx || 'steel' });
              this._refund(a, t);
            } else if (t) cw.events.push({ type: 'miss', who: this, target: t });
            ward();
          }
          break;
        case 'storm':
          // Round 21 (Bladestorm): spin, hitting everything round you `ticks` times, `gap` s apart
          while (a.fired < v.ticks && a.t >= v.first_at + a.fired * v.gap) {
            a.fired++;
            for (const e of enemies()) {
              if (flatDist(e.ch.position, this.ch.position) - e.ch.def.capsule_radius > v.radius) continue;
              strikeOn(e, weaponDamage * v.multiplier);
            }
            cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.ch.position), radius: v.radius, color: v.fx || 'steel' });
          }
          break;
        case 'heal':
          // Round 21 (the survival ultimates, lay on hands): heal yourself (a share of your health) and ward
          if (once(v.cast_at)) {
            cw.heal(this, this.maxHealth * (v.heal || 0));
            ward();
            cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(this.ch.position), radius: 1.6, color: v.fx || 'heal' });
          }
          break;
        default:
          break;
      }
    }

    _remaining() {
      let later = 0;
      for (let w = this.wave + 1; w < this.spec.waves.length; w++) later += this.spec.waves[w].length;
      return later + this.enemies.filter((e) => !e.dead).length;
    }

    _spawnWave(index) {
      this.wave = index;
      this.state = 'wave';
      if (!this.started) this.started = this.cw.time;
      const ids = this.spec.waves[index];
      const points = this.spec.spawn_points;
      ids.forEach((id, i) => {
        const pt = points[(i + index) % points.length];
        const level = this.levelOf ? this.levelOf() : 0;
        const c = this.cw.spawn(id, pt, { despawn: true, encounter: this, hostileTo: this.cw.player, yaw: (this.spec.facing || 0) * DEG, level: level || undefined });
        this.enemies.push(c);
      });
      this.cw.events.push({ type: 'arena', state: 'wave', wave: index + 1 });
    }

    _end(state) {
      for (const e of this.enemies) {
        if (this.cw.combatants.indexOf(e) >= 0 && (state !== 'cleared' || !e.dead)) this.cw.remove(e);
      }
      this.enemies = [];
      if (state === 'idle') this.defeated = 0;
      this.state = state;
      this.cw.events.push({ type: 'arena', state });
    }
  }

  // Lab (round 8): how much tougher a fighter is at `level` than at its own level `base`
  // (combat_data.json "levels", tools/asset_gen/enemies_data.py).
  // (round 14: this is its damage; levelHealth its health, each growing at its own rate)
  function levelPower(base, level) {
    const L = DATA.levels;
    if (!L || !level) return 1;
    return Math.pow(L.growth_damage || L.growth, level - (base || L.base));
  }
  function levelHealth(base, level) {
    const L = DATA.levels;
    if (!L || !level) return 1;
    return Math.pow(L.growth_health || L.growth, level - (base || L.base));
  }

  // Lab (round 13): an elite leads a camp or a pack (world_data.py `leader`): bigger, tougher, hits
  // harder, a name of its own (shown in gold), more experience and a better drop (combat_data.json
  // "levels" "elite", tools/asset_gen/enemies_data.py ELITE).
  function makeElite(c) {
    const E = DATA.levels && DATA.levels.elite;
    if (!E || c.elite) return c;
    c.elite = true;
    c.maxHealth = c.health = Math.round(c.maxHealth * E.health);
    c.hpExtra = (c.hpExtra || 1) * E.health;
    c.power *= E.damage;
    c.name = (E.names || {})[c.id] || c.name;
    c.size = E.size;
    c.ch.def.capsule_radius *= E.size;
    c.ch.def.capsule_height *= E.size;
    return c;
  }

  // Round 20 (owner, 2026-11-05: "12 to 20 normal mobs then a small boss in the same area"): a territory's chief, a
  // small boss: an elite and more (combat_data.json "levels" "chief", enemies_data.py CHIEF), with its own name
  // (`spec`: {name, title}, territories_data.py). Shown and dropped as an elite, with a chief's rolls and named chance.
  function makeChief(c, spec = {}) {
    const E = DATA.levels && DATA.levels.elite, K = DATA.levels && DATA.levels.chief;
    if (!K || c.chief) return c;
    if (!c.elite) makeElite(c);
    // (round 21: a chief is a small boss, so not the 10% every other foe got: combat_data.MOB_HARDER)
    const M = DATA.mob_harder || { health: 1, damage: 1 };
    const hp = K.health / ((E && E.health) || 1) / M.health, size = K.size / ((E && E.size) || 1);
    c.chief = true;
    c.maxHealth = c.health = Math.round(c.maxHealth * hp);
    c.hpExtra = (c.hpExtra || 1) * hp;
    c.power *= K.damage / ((E && E.damage) || 1) / M.damage;
    if (spec.name) c.name = spec.name;
    c.title = spec.title || null;
    c.size = K.size;
    c.ch.def.capsule_radius *= size;
    c.ch.def.capsule_height *= size;
    return c;
  }

  // ------------------------------------------------------------- neutral camp (enemy_camp.gd)

  class EnemyCamp {
    constructor(cw, spec = DATA.bandit_camp) {
      this.cw = cw;
      this.spec = spec;
      this.members = [];
      this.slots = spec.members.map((m) => ({ id: m.id, pos: m.pos, member: null, respawnAt: 0 }));
      for (const slot of this.slots) this._spawn(slot);
      cw.encounters.push(this);
    }

    _spawn(slot) {
      const c = this.cw.spawn(slot.id, slot.pos, { leash: this.spec.leash, despawn: true, encounter: this, group: this.members, yaw: (this.spec.facing || 0) * DEG });
      slot.member = c;
      this.members.push(c);
    }

    update() {
      const now = this.cw.time;
      for (const slot of this.slots) {
        const m = slot.member;
        if (m && m.dead && !slot.respawnAt) slot.respawnAt = now + this.spec.respawn;
        if (m && this.cw.combatants.indexOf(m) < 0 && slot.respawnAt && now >= slot.respawnAt) {
          this.members.splice(this.members.indexOf(m), 1);
          slot.respawnAt = 0;
          this._spawn(slot);
        }
      }
    }
  }

  function placeTrainingYard(cw, spots = DATA.training_yard) {
    return spots.map((s) => cw.spawn(s.id, s.pos, { yaw: 0 }));
  }

  const api = {
    HelperController,
    DATA, Combatant, CombatWorld, EnemyController, ArenaChallenge, EnemyCamp, placeTrainingYard, playerMove,
    edgeDist, flatDist, chest, mulberry32, levelPower, levelHealth, makeElite, makeChief,
  };
  Object.assign(S, { combat: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxCombat = api;
})(typeof window !== 'undefined' ? window : globalThis);
