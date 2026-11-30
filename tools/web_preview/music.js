// Round 14 (owner, 2026-10-27: "make the music a bit better"): music for the Lab, made while you play
// by the browser itself (Web Audio: no recorded files). The pieces are data (combat_data.json "music",
// written from tools/asset_gen/music_data.py): chords, patterns and a key for each place; this file
// turns them into notes (the composer: plain functions, tested in node) and plays them (the player:
// only in a browser), and picks which piece fits where you are (the director).
(function (root) {
  'use strict';
  const DATA = root.RPGX_COMBAT || require('./combat_data.json');
  const M = DATA.music || { themes: {}, modes: {}, areas: {}, fade: {} };
  const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

  function midiOf(name) {
    const m = /^([A-G]#?)(-?\d)$/.exec(name);
    return m ? 12 * (+m[2] + 1) + NOTE[m[1]] : 60;
  }
  const freqOf = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const seedOf = (text) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

  // ------------------------------------------------------------------ the composer (no sound here)
  // A note on step `i` of the theme's scale (0 = the root; 7 = an octave up), `octave` octaves up.
  function scaleNote(theme, i, octave = 0) {
    const sc = M.modes[theme.mode] || M.modes.ionian || [0, 2, 4, 5, 7, 9, 11];
    const o = Math.floor(i / 7), k = ((i % 7) + 7) % 7;
    return midiOf(theme.root) + 12 * (octave + o) + sc[k];
  }
  // The chord on scale step `degree` (1-7): root, third, fifth, seventh as scale steps.
  const chordSteps = (degree) => [0, 2, 4, 6].map((x) => degree - 1 + x);
  const chordNotes = (theme, degree, octave = 0) => chordSteps(degree).map((s) => scaleNote(theme, s, octave));

  // The tune (the lead layer) for one time round the chords: two short ideas, A and B, played
  // A A B A (the last one coming home to the root). New each round (the seed), always on the chords.
  const RHYTHMS = [
    'x...x...x.x.....', 'x.....x.x...x...', 'x...x.x.x.......', 'x.x.x...x...x...', 'x.......x.x.x...',
    'x...x...x...x...', 'x.....x...x.x...', 'x.x...x.x.......',
  ];
  function tune(theme, round = 0) {
    const L = theme.layers.lead;
    if (!L) return [];
    const r = mulberry32(seedOf(theme.root + theme.mode + theme.bpm) + round * 7919);
    const idea = () => {
      const bars = [];
      for (let b = 0; b < 2; b++) {
        let rh = RHYTHMS[Math.floor(r() * RHYTHMS.length)];
        // thinner when density is low: some notes drop out, and an idea's second bar may be one held note
        const dens = L.density || 0.5;
        if (b === 1 && r() > dens + 0.2) rh = 'x...............';
        rh = [...rh].map((c, i) => (c === 'x' && i > 0 && r() > dens + 0.35 ? '.' : c)).join('');
        const moves = [...rh].map(() => [-2, -1, -1, 1, 1, 2, 0, 3][Math.floor(r() * 8)]);
        bars.push({ rh, moves });
      }
      return bars;
    };
    const A = idea(), B = idea(), plan = [A[0], A[1], A[0], A[1], B[0], B[1], A[0], A[1]];
    const out = [];
    let step = 4;                                               // where the tune is, in scale steps
    const lo = 0, hi = 11;
    theme.chords.forEach((degree, bar) => {
      const p = plan[bar % plan.length], tones = chordSteps(degree).slice(0, 3);
      const last = bar === theme.chords.length - 1;
      let ended = false;
      const rh = last ? p.rh.slice(0, 8) + 'x.......' : p.rh;  // the last bar comes home on its third beat
      [...rh].forEach((c, i) => {
        if (c !== 'x' || ended) return;
        if (i === 0 || (last && i >= 8)) {
          // a strong beat: the chord tone nearest to where the tune is (the very end: the root)
          const pool = last && i >= 8 ? [7] : tones.flatMap((t) => [t, t + 7]);
          step = pool.reduce((a, b) => (Math.abs(b - step) < Math.abs(a - step) ? b : a));
        } else step = Math.max(lo, Math.min(hi, step + p.moves[i]));
        let len = 1;
        while (i + len < 16 && rh[i + len] === '.') len++;
        const home = last && i >= 8;                            // (one long last note, home on the root)
        out.push({ bar, at: i, len: home ? 16 - i : Math.min(len, 6), step });
        if (home) ended = true;
      });
    });
    return out;
  }

  // Everything theme `theme` plays in bar `bar` of time round `round`: [{layer, at (16ths), len (16ths),
  // midi | drum, vol, voice}]. `tuneCache`: the round's tune (made once per round).
  function barNotes(theme, bar, round, tuneNotes = tune(theme, round)) {
    const out = [], degree = theme.chords[bar % theme.chords.length], Ls = theme.layers;
    const chord = (oct) => chordNotes(theme, degree, oct);
    if (Ls.pad) for (const m of chord(Ls.pad.octave || 0).slice(0, 3)) out.push({ layer: 'pad', at: 0, len: 16, midi: m, vol: Ls.pad.vol });
    if (Ls.drone) out.push({ layer: 'drone', at: 0, len: 16, midi: scaleNote(theme, 0, Ls.drone.octave || 0), vol: Ls.drone.vol });
    for (const name of ['pluck', 'bass', 'bell']) {
      const L = Ls[name];
      if (!L || !L.pattern) continue;
      const tones = chord(L.octave || 0);
      [...L.pattern].forEach((c, i) => {
        if (c < '0' || c > '9') return;
        let len = 1;
        while (i + len < 16 && L.pattern[i + len] === '.') len++;
        out.push({ layer: name, at: i, len, midi: tones[+c % tones.length] + (+c >= tones.length ? 12 : 0), vol: L.vol });
      });
    }
    if (Ls.drums) {
      for (const d of ['kick', 'snare', 'hat', 'tom']) {
        const pat = Ls.drums[d];
        if (pat) [...pat].forEach((c, i) => { if (c === 'x') out.push({ layer: 'drums', at: i, len: 1, drum: d, vol: Ls.drums.vol }); });
      }
    }
    const L = Ls.lead;
    if (L && !(L.rest && round % L.rest === L.rest - 1)) {
      for (const n of tuneNotes) if (n.bar === bar % theme.chords.length) out.push({ layer: 'lead', at: n.at, len: n.len, midi: scaleNote(theme, n.step, L.octave || 0), vol: L.vol, voice: L.voice || 'flute' });
    }
    return out;
  }

  // ------------------------------------------------------------------ the director: which piece, where
  // s: {mode ('play' or a menu), shade, boss, fighting, raid, inDungeon, town, area}
  function pickTheme(s) {
    if (s.mode !== 'play') return 'menu';
    if (s.shade) return 'shade';
    if (s.boss) return 'boss';
    if (s.fighting) return 'combat';
    if (s.raid) return 'raid';
    if (s.inDungeon) return 'dungeon';
    if (s.town) return 'town';
    return M.areas[s.area || 'home'] || 'home';
  }
  // Holds on to a fight's music a little after the fight (fade.fight_after s), and on to a place's
  // until you have been out of it for a moment (so walking along a border doesn't flip the music).
  class Director {
    constructor() { this.theme = null; this.want = null; this.since = 0; this.fightUntil = -1; }
    update(s, now) {
      let want = pickTheme(s);
      const fight = want === 'combat' || want === 'boss' || want === 'shade';
      if (fight) this.fightUntil = now + ((M.fade && M.fade.fight_after) || 6);
      else if ((this.theme === 'combat' || this.theme === 'boss') && now < this.fightUntil && s.mode === 'play') want = this.theme;
      if (want !== this.want) { this.want = want; this.since = now; }
      const settle = fight || this.theme === null || s.mode !== 'play' ? 0 : 1.5;
      if (this.want !== this.theme && now - this.since >= settle) this.theme = this.want;
      return this.theme;
    }
  }

  // ------------------------------------------------------------------ the player (a browser only)
  class Player {
    // ctx: an AudioContext; out: where the music goes (Settings → Sound → Music)
    // light (round 27b): a phone: the echo is two short delays fed back through a soft filter, not a convolution (a 2.6 s
    // stereo convolution is heavy work for a phone's sound thread; when it falls behind, the sound crackles and buzzes)
    constructor(ctx, out, { light = false } = {}) {
      this.ctx = ctx;
      this.out = out;
      this.playing = [];                          // [{id, theme, gain, next, bar, round, tune}]
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (light) {
        this.reverb = ctx.createGain();
        this.wet = ctx.createGain(); this.wet.gain.value = 0.32;
        for (const [time, back] of [[0.113, 0.38], [0.171, 0.33]]) {
          const dl = ctx.createDelay(1), lp = ctx.createBiquadFilter(), fb = ctx.createGain();
          dl.delayTime.value = time; lp.type = 'lowpass'; lp.frequency.value = 2400; fb.gain.value = back;
          this.reverb.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(this.wet);
        }
        this.wet.connect(out);
        return;
      }
      // a hall's echo, made up: two seconds and a half of fading noise
      this.reverb = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const x = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
      this.reverb.buffer = ir;
      this.wet = ctx.createGain(); this.wet.gain.value = 0.42;
      this.reverb.connect(this.wet); this.wet.connect(out);
    }
    // Fade to theme `id` (null: silence).
    play(id) {
      const now = this.ctx.currentTime, F = M.fade || {};
      for (const p of this.playing) {
        if (p.id === id && !p.leaving) return;
        if (!p.leaving) {
          p.leaving = now + (F.out || 3);
          p.gain.gain.cancelScheduledValues(now);
          p.gain.gain.setValueAtTime(p.gain.gain.value, now);
          p.gain.gain.linearRampToValueAtTime(0.0001, p.leaving);
        }
      }
      const theme = id && M.themes[id];
      if (!theme) return;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(theme.gain || 1, now + (F.in || 2.5));
      const dry = this.ctx.createGain(); dry.gain.value = 0.85;
      gain.connect(dry); dry.connect(this.out); gain.connect(this.reverb);
      this.playing.push({ id, theme, gain, next: now + 0.12, bar: 0, round: 0, tune: tune(theme, 0) });
    }
    // Call every frame: puts the next notes in, a little ahead of time.
    update() {
      const now = this.ctx.currentTime;
      for (const p of this.playing.slice()) {
        if (p.leaving && now > p.leaving + 0.5) { try { p.gain.disconnect(); } catch (e) { /* gone */ } this.playing.splice(this.playing.indexOf(p), 1); continue; }
        if (p.leaving) continue;
        const sixteenth = 60 / p.theme.bpm / 4;
        // (round 14b: back from another app or a hidden tab, the music picks up from now instead of
        // playing every bar it missed at once, which froze phones)
        if (p.next < now - 0.25) p.next = now + 0.05;
        while (p.next < now + 0.35) {
          for (const n of barNotes(p.theme, p.bar, p.round, p.tune)) this._note(p, n, p.next + n.at * sixteenth, n.len * sixteenth);
          p.next += 16 * sixteenth;
          p.bar++;
          if (p.bar % p.theme.chords.length === 0) { p.round++; p.tune = tune(p.theme, p.round); }
        }
      }
    }
    stop() { this.play(null); }

    _env(dest, t, attack, hold, release, peak) {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.setValueAtTime(peak, t + attack + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
      g.connect(dest);
      return g;
    }
    _osc(type, freq, t, end, dest, detune = 0) {
      const o = this.ctx.createOscillator();
      o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
      o.connect(dest); o.start(t); o.stop(end + 0.05);
      return o;
    }
    _note(p, n, t, dur) {
      const ctx = this.ctx, dest = p.gain;
      if (n.layer === 'drums') return this._drum(dest, n.drum, t, n.vol);
      const f = freqOf(n.midi);
      if (n.layer === 'pad' || n.layer === 'drone') {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = n.layer === 'pad' ? 1100 : 500;
        const g = this._env(dest, t, n.layer === 'pad' ? 0.7 : 0.5, Math.max(0.1, dur - 0.6), 1.3, n.vol);
        lp.connect(g);
        const type = n.layer === 'pad' ? 'sawtooth' : 'triangle', end = t + dur + 1.4;
        this._osc(type, f, t, end, lp, -7); this._osc(type, f, t, end, lp, 7);
        if (n.layer === 'drone') this._osc('sine', f * 1.5, t, end, lp);
      } else if (n.layer === 'pluck') {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.4);
        const g = this._env(dest, t, 0.004, 0, Math.min(1.2, 0.35 + dur * 0.5), n.vol);
        lp.connect(g);
        this._osc('triangle', f, t, t + 1.4, lp); this._osc('square', f * 2, t, t + 0.3, this._env(lp, t, 0.002, 0, 0.12, 0.25));
      } else if (n.layer === 'bass') {
        const g = this._env(dest, t, 0.01, Math.max(0.05, dur * 0.6), 0.25, n.vol);
        this._osc('sine', f, t, t + dur + 0.3, g); this._osc('triangle', f * 2, t, t + dur + 0.3, this._env(g, t, 0.01, 0, 0.2, 0.3));
      } else if (n.layer === 'bell' || (n.layer === 'lead' && n.voice === 'bell')) {
        const g = this._env(dest, t, 0.003, 0, 1.8, n.vol);
        this._osc('sine', f, t, t + 2, g);
        this._osc('sine', f * 2.01, t, t + 1.2, this._env(g, t, 0.003, 0, 0.9, 0.35));
        this._osc('sine', f * 3.98, t, t + 0.6, this._env(g, t, 0.003, 0, 0.4, 0.15));
      } else if (n.layer === 'lead') {
        const horn = n.voice === 'horn';
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = horn ? 1300 : 2600;
        const g = this._env(dest, t, horn ? 0.09 : 0.05, Math.max(0.05, dur - 0.1), 0.22, n.vol);
        lp.connect(g);
        const o = this._osc(horn ? 'sawtooth' : 'sine', f, t, t + dur + 0.3, lp);
        if (!horn) this._osc('triangle', f, t, t + dur + 0.3, this._env(lp, t, 0.05, dur, 0.2, 0.25));
        // a little vibrato once the note has settled
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        lfo.frequency.value = 5.2; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(horn ? 4 : 7, t + Math.min(0.5, dur));
        lfo.connect(depth); depth.connect(o.detune); lfo.start(t); lfo.stop(t + dur + 0.35);
      }
    }
    _drum(dest, kind, t, vol) {
      const ctx = this.ctx;
      if (kind === 'kick' || kind === 'tom') {
        const o = ctx.createOscillator(), g = this._env(dest, t, 0.002, 0, kind === 'kick' ? 0.32 : 0.4, vol * (kind === 'kick' ? 1.6 : 1.1));
        o.frequency.setValueAtTime(kind === 'kick' ? 150 : 190, t);
        o.frequency.exponentialRampToValueAtTime(kind === 'kick' ? 44 : 95, t + (kind === 'kick' ? 0.13 : 0.22));
        o.connect(g); o.start(t); o.stop(t + 0.5);
        if (kind === 'tom') this._noiseHit(dest, t, 'lowpass', 900, 0.08, vol * 0.4);
      } else if (kind === 'snare') {
        this._noiseHit(dest, t, 'bandpass', 1900, 0.17, vol * 0.9);
        this._osc('triangle', 190, t, t + 0.12, this._env(dest, t, 0.002, 0, 0.1, vol * 0.5));
      } else if (kind === 'hat') {
        this._noiseHit(dest, t, 'highpass', 7200, 0.045, vol * 0.45);
      }
    }
    _noiseHit(dest, t, type, freq, len, vol) {
      const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
      src.buffer = this.noise; f.type = type; f.frequency.value = freq;
      src.connect(f); f.connect(this._env(dest, t, 0.002, 0, len, vol));
      src.start(t, Math.random() * 0.5); src.stop(t + len + 0.05);
    }
  }

  const api = { midiOf, freqOf, scaleNote, chordNotes, tune, barNotes, pickTheme, Director, Player, MUSIC: M };
  if (typeof module !== 'undefined') module.exports = api;
  root.RPGxMusic = api;
})(typeof window !== 'undefined' ? window : globalThis);
