// RPGx Lab: levels, experience and the three stats (Lab only so far).
//
// Owner, round 7: "a simple stat and exp system, you can reach lvl 20, which is the cap for now,
// after 5.5 h of constant play ... strength, intellect and agi. Strength increases your hit damage
// with melee weapons and health, agi increases your hit speed and walk speed, and intellect
// increases damage with staff and wand and health regen. Start with 5 base in each. Every lvl up
// you can add a point."
//
// All numbers come from combat_data.json "progression" (tools/asset_gen/progression_data.py):
// the XP needed for each level, XP for each kill, what one point above 5 does. Bonuses on worn
// gear (green and blue items, inventory.js gearStats()) add to the stats you have put points in.
// app.js applies effects(): max health, damage and attack speed per weapon (combat.js hooks
// statDamage / attackRate), move speed, and health regained every second.
// No rendering here: run `node tools/web_preview/test_progression.js`.
(function (root) {
  'use strict';
  const C = root.RPGxCombat || require('./combat.js');
  const TL = root.RPGxTalents || require('./talents.js');     // the talent trees (2026-10-26)
  const DATA = C.DATA;
  const P = DATA.progression;
  const STATS = Object.keys(P.stat_names);            // ['str', 'agi', 'int']
  const MELEE = new Set(P.melee), MAGIC = new Set(P.magic);

  class Progress {
    constructor() {
      this.level = 1;
      this.xp = 0;                      // into the current level
      this.points = 0;                  // stat points not spent yet
      this.stats = {};
      for (const s of STATS) this.stats[s] = P.stat_base;
      this.talents = new TL.Talents();  // points in the Melee, Ranged and Magic trees (a point every 3 levels)
      this.events = [];                 // {type: 'xp', amount} | {type: 'level', level, points} | {type: 'stat', stat, value}
    }

    // XP still to earn for the next level (0 at the cap), and the whole step.
    toNext() { return this.level >= P.level_cap ? 0 : P.xp_to_next[this.level - 1]; }
    atCap() { return this.level >= P.level_cap; }
    share() { return this.atCap() ? 1 : this.xp / this.toNext(); }

    // Earn experience; may go up one level or more. Returns the number of levels gained.
    gain(amount) {
      amount = Math.max(0, Math.round(amount || 0));
      if (!amount || this.atCap()) return 0;
      this.xp += amount;
      this.events.push({ type: 'xp', amount });
      let up = 0;
      while (!this.atCap() && this.xp >= this.toNext()) {
        this.xp -= this.toNext();
        this.level += 1;
        this.points += P.points_per_level;
        up += 1;
        this.events.push({ type: 'level', level: this.level, points: this.points, talent: TL.earned(this.level) > TL.earned(this.level - 1) });
      }
      if (this.atCap()) this.xp = 0;
      return up;
    }

    // Put one free point into a stat ('str' | 'agi' | 'int').
    spend(stat) {
      if (this.points <= 0 || !(stat in this.stats)) return false;
      this.stats[stat] += 1;
      this.points -= 1;
      this.events.push({ type: 'stat', stat, value: this.stats[stat] });
      return true;
    }

    // Stats with gear bonuses ({str, agi, int}).
    total(gear = {}) {
      const out = {};
      for (const s of STATS) out[s] = this.stats[s] + Math.max(0, Math.round(gear[s] || 0));
      return out;
    }

    // What the stats do right now (points above the base of 5 count).
    // (round 17b, cap 60: past P.growth_from your health grows as fast as a foe's hits and your damage as
    // fast as a foe's health, combat.js levelPower / levelHealth: a level-50 fight feels like a level-20 one)
    // (round 32, owner: "balance the stats to the max lvl": a point is worth a little less each level past 10, as gear
    // brings far more of them (Progress.statScale); Agility's speeds have a top)
    effects(gear = {}) {
      const t = this.total(gear), k = P.per_point, g = Progress.growth(this.level), sc = Progress.statScale(this.level), SS = P.stat_scale || {};
      const above = (s) => Math.max(0, t[s] - P.stat_base) * sc;
      return {
        stats: t,
        scale: sc,                                              // what a point is worth now (1 up to level 10)
        health: Math.round((DATA.player.max_health + above('str') * k.str.health) * g.health),
        power: g.damage,                                        // damage x with every weapon (past level 20)
        melee: (1 + above('str') * k.str.melee_damage) * g.damage,         // damage x with melee weapons
        magic: (1 + above('int') * k.int.magic_damage) * g.damage,         // damage x with staff and wand
        rate: 1 + Math.min(SS.rate_max || Infinity, above('agi') * k.agi.attack_speed),   // attacks per second x (every weapon)
        speed: 1 + Math.min(SS.speed_max || Infinity, above('agi') * k.agi.move_speed),   // walk and run speed x
        regen: above('int') * k.int.regen,                    // health a second, always
      };
    }
    // Round 32: what one point above the base does at `level`: 1 up to stat_scale.from, then / (1 + a (level - from)^p)
    static statScale(level) {
      const S = P.stat_scale;
      if (!S) return 1;
      const n = Math.max(0, (level || 1) - S.from);
      return 1 / (1 + S.a * Math.pow(n, S.p));
    }

    // Damage multiplier for a weapon: melee from Strength, staff and wand from Intellect; bows,
    // crossbows and the cannon only get faster (Agility).
    static damageFor(effects, weaponId) {
      if (MELEE.has(weaponId)) return effects.melee;
      if (MAGIC.has(weaponId)) return effects.magic;
      return effects.power || 1;
    }
    // How much your health and damage grow at `level` (1 up to P.growth_from).
    static growth(level) {
      const L = DATA.levels || {}, n = Math.max(0, (level || 1) - (P.growth_from || Infinity));
      return { health: Math.pow(L.growth_damage || 1, n), damage: Math.pow(L.growth_health || 1, n) };
    }

    // XP for a fallen fighter: a creature by species, an enemy by id; deeper dungeon chambers give
    // more (their tier). Dummies and the player give nothing.
    static xpFor(c) {
      if (!c || c.isPlayer || c.isDummy) return 0;
      const kind = c.wild ? (c.wild.beast || c.wild.species) : c.id;      // (a dungeon beast: its own id, not its model)
      const base = P.kill_xp[kind] || 0;
      const elite = c.chief && DATA.levels && DATA.levels.chief ? DATA.levels.chief.xp          // (round 20: a territory's chief)
        : c.elite && DATA.levels && DATA.levels.elite ? DATA.levels.elite.xp : 1;    // (round 13: an elite)
      return Math.round(base * Progress.xpScale(c) * elite / 5) * 5;
    }

    // Round 8: a fighter above its own level is worth more (combat_data.json "levels": +xp_per_level a
    // level); without a level, its power (round 7's dungeon tiers).
    static xpScale(c) {
      const L = DATA.levels;
      if (!c.level || !L) return c.power || 1;
      const own = c.wild && !c.wild.beast ? (L.wild[c.wild.species] || 1) : ((c.profile && c.profile.level) || L.base);
      return Math.max(0.5, 1 + L.xp_per_level * (c.level - own));
    }

    // XP from level 1 to reach `level` (for tests and the Lab tools).
    static xpToReach(level) {
      let n = 0;
      for (let l = 1; l < Math.min(level, P.level_cap); l++) n += P.xp_to_next[l - 1];
      return n;
    }

    // Talent points not spent yet, and learning one (tree: 'melee' | 'ranged' | 'magic').
    talentPoints() { return this.talents.free(this.level); }
    learn(tree) {
      const t = this.talents.learn(tree, this.level);
      if (t) this.events.push({ type: 'talent', tree, talent: t.id });
      return t;
    }

    save() { return { level: this.level, xp: this.xp, points: this.points, stats: Object.assign({}, this.stats), talents: this.talents.save(), retrains: this.retrains || 0 }; }

    static load(saved) {
      const p = new Progress();
      if (!saved || typeof saved !== 'object') return p;
      p.level = Math.max(1, Math.min(P.level_cap, Math.floor(Number(saved.level) || 1)));
      p.retrains = Math.max(0, Math.min(99, Math.floor(Number(saved.retrains) || 0)));     // (round 28: retraining costs more each time)
      p.xp = p.atCap() ? 0 : Math.max(0, Math.min(p.toNext() - 1, Math.floor(Number(saved.xp) || 0)));
      let spent = 0;
      for (const s of STATS) {
        const v = Math.max(P.stat_base, Math.floor(Number(saved.stats && saved.stats[s]) || P.stat_base));
        p.stats[s] = v;
        spent += v - P.stat_base;
      }
      // never more points than the levels gave (a damaged save can't make you stronger)
      const earned = (p.level - 1) * P.points_per_level;
      if (spent > earned) { for (const s of STATS) p.stats[s] = P.stat_base; spent = 0; }
      p.points = earned - spent;            // points not put into a stat yet
      p.talents = TL.Talents.load(saved.talents, p.level);
      return p;
    }
  }

  const api = { Progress, STATS, P, Talents: TL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxProgress = api;
})(typeof window !== 'undefined' ? window : globalThis);
