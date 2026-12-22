// RPGx Lab: three save slots and the player's settings, kept in the browser (localStorage).
// Owner, 2026-10-17: "reset new game menu with 3 save slots, char selection there".
//
// A slot holds one game: the character's look and name, the bag (inventory.js save()), weapon
// upgrade levels, difficulty, where you stand, time played, and which chests are opened and which
// weapons lying in the land are taken. Settings (camera, combat options) are shared by all slots;
// sound has its own key (app.js). Games from before the slots existed move into slot 1 once.
// No rendering here: run `node tools/web_preview/test_saves.js`.
(function (root) {
  'use strict';
  const SLOTS = 3;
  const KEY = (n) => 'rpgx-lab-slot-' + n;
  const LAST_KEY = 'rpgx-lab-last-slot';
  const MIGRATED_KEY = 'rpgx-lab-slots-v1';
  const SETTINGS_KEY = 'rpgx-lab-settings';
  const LEGACY = { look: 'rpgx-movement-lab-look', inventory: 'rpgx-lab-inventory', combat: 'rpgx-lab-combat' };
  const SETTINGS_DEFAULTS = { fov: 70, follow: false, autoApproach: true, autoTarget: true, power: '', autoRide: true, painted: true };   // (round 28: ride by yourself)   // (round 25: power '' = the device's own default)
  const FOV_RANGE = [50, 100];

  function browserStorage() {
    try { return root.localStorage || null; } catch (e) { return null; }      // blocked in some private windows
  }

  class Saves {
    constructor(storage) { this.store = storage === undefined ? browserStorage() : storage; }

    _raw(key) { try { return this.store ? this.store.getItem(key) : null; } catch (e) { return null; } }
    _get(key) { const v = this._raw(key); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
    _put(key, value) {
      try { if (!this.store) return false; this.store.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); return true; } catch (e) { return false; }
    }
    _drop(key) { try { if (this.store) this.store.removeItem(key); } catch (e) { /* storage unavailable */ } }

    // ---- slots 1..3
    read(n) {
      const v = this._get(KEY(n));
      return v && v.v === 1 && v.look && typeof v.look.base === 'string' ? v : null;
    }
    write(n, data, now = Date.now()) {
      if (!(n >= 1 && n <= SLOTS)) return false;
      return this._put(KEY(n), Object.assign({}, data, { v: 1, saved: now }));
    }
    remove(n) {
      this._drop(KEY(n));
      if (this.last() === n) this._drop(LAST_KEY);
    }
    list() { const out = []; for (let n = 1; n <= SLOTS; n++) out.push({ n, data: this.read(n) }); return out; }
    last() { const n = Number(this._raw(LAST_KEY)); return n >= 1 && n <= SLOTS && this.read(n) ? n : 0; }
    setLast(n) { this._put(LAST_KEY, String(n)); }
    any() { return this.list().some((s) => s.data); }

    // A game from before the slots (look, bag and combat kept separately) becomes slot 1, once.
    migrate() {
      if (this._raw(MIGRATED_KEY)) return false;
      this._put(MIGRATED_KEY, '1');
      if (this.any()) return false;
      const look = this._get(LEGACY.look), inventory = this._get(LEGACY.inventory), combat = this._get(LEGACY.combat) || {};
      if (!look && !inventory) return false;
      const data = fresh(look && look.base ? { base: look.base, skin: look.skin || 0, name: look.name || '' } : null);
      if (inventory) data.inventory = inventory;
      if (combat.levels) data.levels = combat.levels;
      if (combat.difficulty) data.difficulty = combat.difficulty;
      if (inventory && inventory.equipped && !inventory.equipped.weapon && combat.weapon) data.inventory.equipped.weapon = combat.weapon;
      this.write(1, data);
      this.setLast(1);
      return true;
    }

    // ---- settings shared by every slot (older pages kept the combat options with the combat key)
    settings() {
      const out = Object.assign({}, SETTINGS_DEFAULTS);
      const old = this._get(LEGACY.combat) || {};
      for (const k of ['autoApproach', 'autoTarget']) if (typeof old[k] === 'boolean') out[k] = old[k];
      const v = this._get(SETTINGS_KEY) || {};
      for (const k of Object.keys(SETTINGS_DEFAULTS)) if (typeof v[k] === typeof SETTINGS_DEFAULTS[k]) out[k] = v[k];
      out.fov = Math.min(FOV_RANGE[1], Math.max(FOV_RANGE[0], Math.round(out.fov)));
      return out;
    }
    storeSettings(v) {
      const out = {};
      for (const k of Object.keys(SETTINGS_DEFAULTS)) out[k] = v[k];
      return this._put(SETTINGS_KEY, out);
    }
  }

  // A new game: no bag yet (inventory.js starts one), normal difficulty, at the start, level 1
  // (progress: progression.js), out in the open land (den: true while inside the Sandscar Den).
  function fresh(look) {
    return { v: 1, look: look || { base: 'human_male', skin: 0, name: '' }, inventory: null, levels: {}, difficulty: 'normal',
      pos: null, yaw: null, played: 0, world: { chests: {}, ground: [] }, progress: null, den: false };
  }

  // "12 min", "1 h 05 min"
  function playedText(seconds) {
    const m = Math.floor((seconds || 0) / 60);
    if (m < 1) return 'under a minute';
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
  }
  // "today 09:40", "yesterday 18:02", "12 Oct"
  function savedText(ms, now = Date.now()) {
    if (!ms) return '';
    const d = new Date(ms), n = new Date(now);
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(n) - day(d)) / 86400000);
    if (diff === 0) return 'today ' + hm;
    if (diff === 1) return 'yesterday ' + hm;
    return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  }

  const api = { Saves, fresh, playedText, savedText, SLOTS, SETTINGS_DEFAULTS, FOV_RANGE, KEYS: { slot: KEY, last: LAST_KEY, settings: SETTINGS_KEY, legacy: LEGACY } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxSaves = api;
})(typeof window !== 'undefined' ? window : globalThis);
