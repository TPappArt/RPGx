// RPGx Lab: the talent trees, two for each path (Lab only so far; Godot on request).
//
// Owner, 2026-10-26: "lets add a simple talent tree for the characters ... these give special abilities".
// Round 21 (owner, 2026-11-06): "finish the talent tree to lvl 60. each class has 2 trees to chose from. one is a
// more defensive survival and the other full damage ... talent points still stay 2 levels each make you able to also
// mix talent trees but in that case no ultimate at the end of a tree. the ultimates are execute or lay on hands type
// spells. make 4 total attacks available by the end of it per weapon instead of 2."
//
// The trees are data (combat_data.json "talents", from tools/asset_gen/talents_data.py). Your path (Warrior,
// Ranger, Mage: chosen at the start) has two trees, a damage one and a survival one, each a column of twelve
// talents learned from the top down (a talent opens once the one above it is full; most have ranks). A point
// every 2 levels, thirty at level 60: enough for one whole tree, or some of both. An ultimate (the bottom of a
// tree) needs every point in its own tree, so mixing gives none, but both trees' abilities.
// The four ability buttons hold the abilities you have learned in the order you learned them; the ultimate is
// always the fourth. An ability takes the shape of the weapon in your hand (a sword spins, a hammer stomps).
// app.js hooks a Talents into the player's Combatant: abilityFor (the buttons), damage and attack speed (the
// stat hooks in progression.js), and health, damage taken, critical hits and lifesteal (applyStats).
// No rendering here: test_talents.js.
(function (root) {
  'use strict';
  const C = root.RPGxCombat || require('./combat.js');
  const DATA = C.DATA;
  const T = DATA.talents;
  const TREE_IDS = Object.keys(T.trees);                 // ['berserker', 'bulwark', 'sharpshooter', ...]
  const CLASSES = T.classes || {};
  const BUTTONS = 4;

  // The path a weapon belongs to ('melee' | 'ranged' | 'magic'; the dagger is a Ranger's).
  const classOfWeapon = (weaponId) => Object.keys(CLASSES).find((c) => CLASSES[c].weapons.includes(weaponId)) || null;
  // (older name, kept for the page: the path a weapon's talents come from)
  const treeOf = classOfWeapon;
  // A path's two trees (damage first), and the tree a talent is in.
  const treesOf = (cls) => (CLASSES[cls] && CLASSES[cls].trees) || [];
  const TALENT = {};
  for (const tid of TREE_IDS) T.trees[tid].talents.forEach((t, i) => { TALENT[t.id] = { t, tree: tid, index: i }; });
  // The nth ability of a tree (1-4; the ultimate is the 4th) for each ability talent.
  for (const tid of TREE_IDS) {
    let n = 0;
    for (const t of T.trees[tid].talents) if (t.kind !== 'passive') TALENT[t.id].n = ++n;
  }

  // Points earned by `level`: one at first_at, then every `every` levels (at most T.max).
  function earned(level) {
    const n = level >= T.first_at ? 1 + Math.floor((level - T.first_at) / T.every) : 0;
    return T.max ? Math.min(T.max, n) : n;
  }

  // The level that gives the next point after `level` (for "next point at level 6").
  function nextPointLevel(level) {
    if (level < T.first_at) return T.first_at;
    if (T.max && earned(level) >= T.max) return Infinity;
    return T.first_at + (Math.floor((level - T.first_at) / T.every) + 1) * T.every;
  }

  // An ability's name with this weapon (Execute is Heartseeker with a sword, Crushing Blow with a hammer).
  function abilityName(id, weaponId) {
    const spec = DATA.specials[id];
    return (spec.names && spec.names[weaponId]) || spec.name;
  }

  // May someone on path `cls` (null: no path yet) use item `it` (combat_data items entry)?
  function allows(cls, it) {
    if (!cls || !it || !CLASSES[cls]) return true;
    if (it.kind === 'weapon') return CLASSES[cls].weapons.includes(it.weapon);
    if (it.kind === 'armour') return CLASSES[cls].armour.includes(it.set);
    return true;
  }

  class Talents {
    constructor() {
      this.cls = null;                   // the path (round 20: chosen at the start; an old save's first talent picks it)
      this.ranks = {};                   // talent id -> ranks learned
      this.order = [];                   // the abilities learned (not the ultimates), in the order learned: the buttons
      this.migrated = false;             // an older save's points came back to spend (the page says so)
    }

    rank(id) { return this.ranks[id] || 0; }
    spentIn(tree) { return T.trees[tree].talents.reduce((n, t) => n + this.rank(t.id), 0); }
    spent() { return TREE_IDS.reduce((n, id) => n + this.spentIn(id), 0); }
    free(level) { return Math.max(0, earned(level) - this.spent()); }
    // the trees you can learn in now: your path's (without a path, every path's: the first talent picks it)
    open() { return this.cls ? treesOf(this.cls) : TREE_IDS; }

    // The first talent of `tree` that is not full (the one you can learn next there), or -1 when the tree is done.
    nextIn(tree) { return T.trees[tree].talents.findIndex((t) => this.rank(t.id) < t.ranks); }

    // Why the next talent of `tree` can't be learned now, or '' when it can.
    why(tree, level) {
      if (!this.open().includes(tree)) return 'Not your path';
      const i = this.nextIn(tree);
      if (i < 0) return 'Done';
      const t = T.trees[tree].talents[i];
      if (t.kind === 'ultimate') {
        const other = treesOf(T.trees[tree].cls).filter((x) => x !== tree);
        if (other.some((x) => this.spentIn(x) > 0)) return 'Ultimates need every point in one tree';
      }
      if (this.free(level) <= 0) return 'No point free';
      return '';
    }

    // The talents of a tree with what you can do about each: {t, rank, full, next (can be learned now), locked, why}.
    list(tree, level) {
      const i = this.nextIn(tree), why = this.why(tree, level);
      return T.trees[tree].talents.map((t, k) => ({
        t, rank: this.rank(t.id), full: this.rank(t.id) >= t.ranks, next: k === i && !why, locked: i >= 0 && k > i,
        why: k === i ? why : '',
      }));
    }

    has(talentId) { return this.rank(talentId) > 0; }

    // Learn one more rank of the next talent down `tree`. Returns {...talent, rank} or null.
    learn(tree, level) {
      if (!T.trees[tree] || this.why(tree, level)) return null;
      if (!this.cls) this.cls = T.trees[tree].cls;              // (an older save without a path: the first talent picks it)
      const t = T.trees[tree].talents[this.nextIn(tree)];
      this.ranks[t.id] = this.rank(t.id) + 1;
      if (t.kind === 'ability' && !this.order.includes(t.id)) this.order.push(t.id);
      return Object.assign({}, t, { rank: this.ranks[t.id], tree });
    }

    // Take every point back (free while testing). The path stays.
    reset() { this.ranks = {}; this.order = []; }

    // Every passive you have, added up: {damage, rate, crit, health, taken, lifesteal, boost: {tree: {n: {damage, cooldown, refund}}}}.
    effects() {
      const out = { damage: 0, rate: 0, crit: 0, health: 0, taken: 0, lifesteal: 0, boost: {} };
      for (const tid of TREE_IDS) {
        for (const t of T.trees[tid].talents) {
          const r = this.rank(t.id);
          if (!r || t.kind !== 'passive') continue;
          for (const [k, v] of Object.entries(t.effects || {})) {
            if (k === 'boost') {
              const b = ((out.boost[tid] = out.boost[tid] || {})[v.ability] = out.boost[tid][v.ability] || { damage: 0, cooldown: 0, refund: 0 });
              b.damage += (v.damage || 0) * r;
              b.cooldown += (v.cooldown || 0) * r;
              b.refund = Math.max(b.refund, v.refund || 0);
            } else if (k in out) out[k] += v * r;
          }
        }
      }
      out.taken = Math.min(0.6, out.taken);
      return out;
    }

    // Damage and attack speed multipliers with a weapon (the passives count with your path's weapons).
    damageFor(weaponId) { return this._mine(weaponId) ? 1 + this.effects().damage : 1; }
    rateFor(weaponId) { return this._mine(weaponId) ? 1 + this.effects().rate : 1; }
    _mine(weaponId) { return !!this.cls && classOfWeapon(weaponId) === this.cls; }

    // The four buttons: the ability talent ids on them (null: empty), in order.
    buttons() {
      const b = this.order.filter((id) => this.rank(id) > 0).slice(0, BUTTONS);
      const ult = this.open().map((tid) => T.trees[tid].talents.find((t) => t.kind === 'ultimate')).find((t) => t && this.rank(t.id) > 0);
      while (b.length < BUTTONS) b.push(null);
      if (ult) b[BUTTONS - 1] = ult.id;
      return b;
    }

    // What ability button `slot` (0 to 3) does with `weaponId`, for combat.js: {id, spec, values, cooldown, name,
    // power, refund, slot, talent, tree, ultimate}, or null (nothing learned there, or a weapon of another path).
    ability(slot, weaponId) {
      const id = this.buttons()[slot];
      if (!id) return null;
      const { t, tree, n } = TALENT[id];
      const form = t.forms[weaponId];
      if (!form || !DATA.specials[form]) return null;
      const spec = DATA.specials[form];
      const b = (this.effects().boost[tree] || {})[n] || { damage: 0, cooldown: 0, refund: 0 };
      return {
        id: form, spec, values: Object.assign({}, spec.params), name: abilityName(form, weaponId), slot, tree, talent: t,
        ultimate: t.kind === 'ultimate', cooldown: spec.cooldown * Math.max(0.2, 1 - b.cooldown), power: 1 + b.damage, refund: b.refund,
      };
    }

    // What a button holds (learned or not) for the HUD and the talent card: {id, name, tree, talent, learned}, or
    // for an empty button the next ability your main tree (the one with more points; the damage tree at first)
    // will give it, with the level that brings it: {..., learned: false, level}.
    preview(slot, weaponId) {
      const id = this.buttons()[slot];
      if (id) {
        const { t, tree } = TALENT[id];
        const form = t.forms[weaponId];
        return form ? { id: form, name: abilityName(form, weaponId), tree, talent: t, learned: true } : null;
      }
      const trees = this.open().length === 2 ? this.open() : (this.cls ? treesOf(this.cls) : []);
      if (!trees.length) return null;
      const main = trees.reduce((a, b) => (this.spentIn(b) > this.spentIn(a) ? b : a));
      let spent = 0, k = this.buttons().filter(Boolean).length;
      for (const t of T.trees[main].talents) {
        if (t.kind !== 'passive' && this.rank(t.id) === 0) {
          if (k === slot || (t.kind === 'ultimate' && slot === BUTTONS - 1)) {
            const form = t.forms[weaponId];
            const level = T.first_at + (this.spent() + (spent - this.spentIn(main))) * T.every;
            return form ? { id: form, name: abilityName(form, weaponId), tree: main, talent: t, learned: false, level: Math.max(level, T.first_at) } : null;
          }
          k++;
        }
        spent += t.ranks;
      }
      return null;
    }

    save() { return { cls: this.cls, ranks: Object.assign({}, this.ranks), order: this.order.slice() }; }

    // Back from a save. An older save (round 20 and before: {melee: 2, ranged: 0, magic: 0, cls}) keeps its path and
    // gets its points back to spend (`migrated`). A save that breaks the rules (more points than the level gives,
    // a talent learned before the one above it is full, an ultimate with points in the other tree) is taken back.
    static load(saved, level) {
      const t = new Talents();
      if (!saved || typeof saved !== 'object') return t;
      t.cls = CLASSES[saved.cls] ? saved.cls : null;
      if (!saved.ranks) {                                      // the old trees
        const old = { melee: saved.melee, ranged: saved.ranged, magic: saved.magic };
        const pts = Object.values(old).reduce((n, v) => n + (Math.floor(Number(v) || 0)), 0);
        if (!t.cls && pts > 0) t.cls = Object.keys(old).reduce((a, b) => ((Number(old[b]) || 0) > (Number(old[a]) || 0) ? b : a));
        t.migrated = pts > 0;
        return t;
      }
      let ok = true;
      for (const tid of treesOf(t.cls)) {
        let gap = false;
        for (const tal of T.trees[tid].talents) {
          const r = Math.max(0, Math.min(tal.ranks, Math.floor(Number(saved.ranks[tal.id]) || 0)));
          if (r && gap) ok = false;
          if (r) t.ranks[tal.id] = r;
          if (r < tal.ranks) gap = true;
        }
      }
      for (const tid of treesOf(t.cls)) {
        const u = T.trees[tid].talents.find((x) => x.kind === 'ultimate');
        if (u && t.rank(u.id) && treesOf(t.cls).some((x) => x !== tid && t.spentIn(x) > 0)) ok = false;
      }
      if (!ok || t.spent() > earned(level)) { t.reset(); return t; }
      const learned = (id) => TALENT[id] && TALENT[id].t.kind === 'ability' && t.rank(id) > 0;
      t.order = (Array.isArray(saved.order) ? saved.order : []).filter((id, i, a) => learned(id) && a.indexOf(id) === i);
      for (const tid of treesOf(t.cls)) for (const tal of T.trees[tid].talents) if (learned(tal.id) && !t.order.includes(tal.id)) t.order.push(tal.id);
      return t;
    }
  }

  const api = { Talents, TREE_IDS, TALENT, BUTTONS, treeOf, treesOf, earned, nextPointLevel, abilityName, T, CLASSES, classOfWeapon, allows };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxTalents = api;
})(typeof window !== 'undefined' ? window : globalThis);
