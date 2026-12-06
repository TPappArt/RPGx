// The music, made while you play by the browser itself (Web Audio: no recorded files).
// Round 14 (owner, 2026-10-27: "make the music a bit better"): the first pieces. Round 35 (owner, 2026-12-06: "can we update
// the audio. use different music for danger or normal areas dungeons. give big areas individual audios. Think lotr meets
// pirates of the caraibean ... make epic audios"): an orchestra (strings, low strings driving, horns and brass, a choir,
// a harp, tin whistle, fiddle, taiko and timpani, cymbal swells) and pieces for each region: its own theme out in the
// land, in its towns, when the land turns dangerous, and in a fight; dungeons by kind; bosses, the raid, the menu.
//
// The pieces are data (combat_data.json "music", written by content/music35.js): a key and mode, a tempo, 4/4 or 6/8
// (`meter` 6: a bar of six eighths), chords a bar each, and layers: the chords held (strings, choir, pad), patterns on the
// chords (low strings, brass, harp, pluck, bass), tunes (`lead`, `lead2`: written out, or made new each time round on the
// chords) and drums. This file turns them into notes (the composer: plain functions, tested in node), plays them (the
// player: only in a browser) and picks the piece for where you are (the director).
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
  // Steps in a bar: 16 sixteenths in 4/4, 12 in 6/8 (`meter` 6). The strong beats: 0 and half way.
  const stepsOf = (theme) => (theme.meter === 6 ? 12 : 16);
  // A note on step `i` of the theme's scale (0 = the root; 7 = an octave up), `octave` octaves up.
  function scaleNote(theme, i, octave = 0) {
    const sc = M.modes[theme.mode] || M.modes.ionian || [0, 2, 4, 5, 7, 9, 11];
    const o = Math.floor(i / 7), k = ((i % 7) + 7) % 7;
    return midiOf(theme.root) + 12 * (octave + o) + sc[k];
  }
  // The chord on scale step `degree` (1-7): root, third, fifth, seventh as scale steps.
  const chordSteps = (degree) => [0, 2, 4, 6].map((x) => degree - 1 + x);
  const chordNotes = (theme, degree, octave = 0) => chordSteps(degree).map((s) => scaleNote(theme, s, octave));
  // Does layer L play bar `bar`? (`bars`: 'x' plays, anything else rests, over the chords and round again)
  const playsBar = (L, bar, n) => !L.bars || L.bars[bar % n % L.bars.length] === 'x';

  // A made-up tune (round 14) for one time round the chords: two short ideas, A and B, played A A B A, the last coming
  // home to the root. New each round (the seed), always on the chords at the strong beats.
  const RHYTHMS = {
    16: ['x...x...x.x.....', 'x.....x.x...x...', 'x...x.x.x.......', 'x.x.x...x...x...', 'x.......x.x.x...', 'x...x...x...x...', 'x.....x...x.x...', 'x.x...x.x.......'],
    12: ['x.....x.....', 'x.x.x.x.....', 'x...x.x.....', 'x.....x.x.x.', 'x.x...x.....', 'x...x.x...x.', 'x.....x...x.', 'x.x.x.x.x.x.'],
  };
  function tune(theme, round = 0, L = theme.layers.lead) {
    if (!L) return [];
    const S = stepsOf(theme), half = S / 2;
    const r = mulberry32(seedOf(theme.root + theme.mode + theme.bpm + (L.voice || '')) + round * 7919);
    const idea = () => {
      const bars = [];
      for (let b = 0; b < 2; b++) {
        const pool = RHYTHMS[S];
        let rh = pool[Math.floor(r() * pool.length)];
        // thinner when density is low: some notes drop out, and an idea's second bar may be one held note
        const dens = L.density || 0.5;
        if (b === 1 && r() > dens + 0.2) rh = 'x' + '.'.repeat(S - 1);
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
      const rh = last ? p.rh.slice(0, half) + 'x' + '.'.repeat(half - 1) : p.rh;  // the last bar comes home half way
      [...rh].forEach((c, i) => {
        if (c !== 'x' || ended) return;
        if (i === 0 || i === half || (last && i >= half)) {
          // a strong beat: the chord tone nearest to where the tune is (the very end: the root)
          const pool = last && i >= half ? [7] : tones.flatMap((t) => [t, t + 7]);
          step = pool.reduce((a, b) => (Math.abs(b - step) < Math.abs(a - step) ? b : a));
        } else step = Math.max(lo, Math.min(hi, step + p.moves[i]));
        let len = 1;
        while (i + len < S && rh[i + len] === '.') len++;
        const home = last && i >= half;
        out.push({ bar, at: i, len: home ? S - i : Math.min(len, 6), step });
        if (home) ended = true;
      });
    });
    return out;
  }

  // A written tune (round 35): `melody`, a bar each, in eighths (4/4: eight to a bar; 6/8: six): a scale step (0 = the
  // root, 7 an octave up, -1 the step under the root), '-' holds the note on, '.' is quiet. The bars go round with the
  // chords from the first (or from `from`).
  function melodyNotes(theme, L) {
    const S = stepsOf(theme), per = theme.meter === 6 ? 6 : 8, w = S / per, out = [];
    let cur = null;
    (L.melody || []).forEach((line, b) => {
      const toks = line.trim().split(/\s+/);
      toks.slice(0, per).forEach((tk, i) => {
        if (tk === '-') { if (cur) cur.len += w; return; }
        cur = null;
        if (tk === '.') return;
        const step = parseInt(tk, 10);
        if (Number.isNaN(step)) return;
        cur = { bar: b + (L.from || 0), at: i * w, len: w, step };
        out.push(cur);
      });
      // a note held over the bar line ends at it (the next bar starts clean)
      if (cur && cur.at + cur.len > S) cur.len = S - cur.at;
    });
    return out;
  }
  const leadNotes = (theme, L, round) => (L.melody ? melodyNotes(theme, L) : tune(theme, round, L));

  // Everything theme `theme` plays in bar `bar` of time round `round`: [{layer, at (steps), len (steps), midi | drum,
  // vol, voice}]. `tunes`: the round's tunes {lead, lead2} (made once a round).
  function barNotes(theme, bar, round, tunes) {
    if (Array.isArray(tunes)) tunes = { lead: tunes };                 // (round 14's callers)
    tunes = tunes || { lead: theme.layers.lead ? leadNotes(theme, theme.layers.lead, round) : [], lead2: theme.layers.lead2 ? leadNotes(theme, theme.layers.lead2, round) : [] };
    const S = stepsOf(theme), n = theme.chords.length, out = [], degree = theme.chords[bar % n], Ls = theme.layers;
    const chord = (oct) => chordNotes(theme, degree, oct);
    // held chords: the strings (and their low root), the choir, round 14's pad and drone
    for (const name of ['pad', 'strings', 'choir']) {
      const L = Ls[name];
      if (!L || !playsBar(L, bar, n)) continue;
      const notes = chord(L.octave || 0).slice(0, L.notes || 3);
      for (const m of notes) out.push({ layer: name, at: 0, len: S, midi: m, vol: L.vol, voice: name });
      if (name === 'strings' && L.low) out.push({ layer: name, at: 0, len: S, midi: chord((L.octave || 0) - 1)[0], vol: L.vol * L.low, voice: 'strings' });
    }
    if (Ls.drone && playsBar(Ls.drone, bar, n)) out.push({ layer: 'drone', at: 0, len: S, midi: scaleNote(theme, 0, Ls.drone.octave || 0), vol: Ls.drone.vol, voice: 'drone' });
    // patterns on the chords: a digit is a chord tone (0 root, 1 third, 2 fifth; 3, 4, 5 the same an octave up),
    // 'c' the chord at once (brass), '-' holds on, '.' is quiet; a pattern a bar long, or `patterns` a bar each
    for (const name of ['ostinato', 'brass', 'harp', 'pluck', 'bass', 'bell']) {
      const L = Ls[name];
      if (!L || !playsBar(L, bar, n)) continue;
      const pat = L.patterns ? L.patterns[bar % L.patterns.length] : L.pattern;
      if (!pat) continue;
      const tones = chord(L.octave || 0);
      [...pat].slice(0, S).forEach((c, i) => {
        if (!(c >= '0' && c <= '9') && c !== 'c') return;
        let len = 1;
        while (i + len < S && (pat[i + len] === '-' || (name !== 'brass' && name !== 'ostinato' && pat[i + len] === '.'))) len++;
        const midis = c === 'c' ? tones.slice(0, 3) : [tones[+c % 3] + 12 * Math.floor(+c / 3)];
        const accent = i === 0 || i === S / 2 ? 1 : 0.8;
        for (const m of midis) out.push({ layer: name, at: i, len, midi: m, vol: L.vol * accent, voice: name });
      });
    }
    if (Ls.drums && playsBar(Ls.drums, bar, n)) {
      const D = Ls.drums;
      for (const d of ['kick', 'snare', 'hat', 'tom', 'taiko', 'timp', 'frame', 'shaker']) {
        const pat = D[d];
        if (!pat) continue;
        [...pat].slice(0, S).forEach((c, i) => {
          if (c === 'x' || c === 'X') out.push({ layer: 'drums', at: i, len: 1, drum: d, vol: D.vol * (c === 'X' ? 1.35 : 1), midi: d === 'timp' ? chord(-2)[0] : undefined });
          else if (c === 'r') for (let k = 0; k < 3; k++) out.push({ layer: 'drums', at: i + k / 3, len: 1 / 3, drum: d, vol: D.vol * (0.55 + k * 0.15) });
        });
      }
      // a cymbal swelling into the next bar (`swell`: the bars it rises in) and a crash on the first (`crash`)
      if (D.swell && D.swell[bar % n % D.swell.length] === 'x') out.push({ layer: 'drums', at: 0, len: S, drum: 'swell', vol: D.vol });
      if (D.crash && D.crash[bar % n % D.crash.length] === 'x') out.push({ layer: 'drums', at: 0, len: 1, drum: 'crash', vol: D.vol });
    }
    for (const key of ['lead', 'lead2']) {
      const L = Ls[key];
      if (!L || (L.rest && round % L.rest === L.rest - 1) || !playsBar(L, bar, n)) continue;
      for (const nt of tunes[key] || []) {
        if (nt.bar !== bar % n) continue;
        out.push({ layer: key, at: nt.at, len: nt.len, midi: scaleNote(theme, nt.step, L.octave || 0), vol: L.vol, voice: L.voice || 'flute' });
      }
    }
    // (round 35) nothing under C2 (65 Hz): a low key's low parts come up an octave, where a speaker can still play them
    for (const x of out) if (x.midi !== undefined && x.layer !== 'drums') while (x.midi < 36) x.midi += 12;
    return out;
  }

  // ------------------------------------------------------------------ the director: which piece, where
  // s: {mode ('play' or a menu), shade, boss, bossTheme, fighting, raid, inDungeon, dungeon, town, danger, area, region}
  // A region's pieces (M.regions[region]): {explore, town, danger, combat}.
  const themeFor = (region, kind) => (region && M.regions && M.regions[region] && M.regions[region][kind]) || null;
  function pickTheme(s) {
    if (s.mode !== 'play') return 'menu';
    if (s.shade) return 'shade';
    if (s.boss) return (s.bossTheme && M.themes[s.bossTheme] && s.bossTheme) || 'boss';
    if (s.trial && M.themes.trial) return 'trial';             // (round 36: the Rift Trial, its waves; its Gatebreaker is a boss)
    const region = s.region || s.area;
    if (s.fighting) return themeFor(region, 'combat') || 'combat';
    if (s.raid) return 'raid';
    if (s.inDungeon) return (M.dungeons && M.dungeons[s.dungeon]) || 'dungeon';
    if (s.town) return themeFor(region, 'town') || 'town';
    if (s.danger) return themeFor(region, 'danger') || 'danger';
    return themeFor(region, 'explore') || M.areas[s.area || 'home'] || 'home';
  }
  const isFight = (id) => !!id && (id === 'combat' || id === 'boss' || id === 'shade' || id === 'trial' || /_combat$|^boss/.test(id));
  const isDanger = (id) => !!id && (id === 'danger' || /_danger$/.test(id));
  // Holds on to a fight's music a little after the fight (fade.fight_after s), danger's a while after it passes
  // (fade.danger_after), and a place's until you have been out of it a moment (walking along a border doesn't flip it).
  class Director {
    constructor() { this.theme = null; this.want = null; this.since = 0; this.fightUntil = -1; this.dangerUntil = -1; }
    update(s, now) {
      let want = pickTheme(s);
      const F = M.fade || {};
      const fight = isFight(want);
      if (fight) this.fightUntil = now + (F.fight_after || 6);
      else if (isFight(this.theme) && now < this.fightUntil && s.mode === 'play') want = this.theme;
      if (isDanger(want)) this.dangerUntil = now + (F.danger_after || 8);
      else if (isDanger(this.theme) && now < this.dangerUntil && s.mode === 'play' && !s.town && !s.inDungeon && !isFight(want)) want = this.theme;
      if (want !== this.want) { this.want = want; this.since = now; }
      const settle = fight || this.theme === null || s.mode !== 'play' ? 0 : 1.5;
      if (this.want !== this.theme && now - this.since >= settle) this.theme = this.want;
      return this.theme;
    }
  }

  // ------------------------------------------------------------------ the player (a browser only)
  class Player {
    // ctx: an AudioContext (or an OfflineAudioContext); out: where the music goes (Settings → Sound → Music)
    // light (round 27b): a phone: fewer voices in each instrument, no panning, the echo two short delays fed back
    // through a soft filter, not a convolution (heavy for a phone's sound thread: it crackles when it falls behind)
    constructor(ctx, out, { light = false } = {}) {
      this.ctx = ctx;
      this.out = out;
      this.light = light;
      this.playing = [];                          // [{id, theme, gain, next, bar, round, tunes}]
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (light) {
        this.reverb = ctx.createGain();
        this.wet = ctx.createGain(); this.wet.gain.value = 0.36;
        for (const [time, back] of [[0.113, 0.42], [0.171, 0.36], [0.237, 0.3]]) {
          const dl = ctx.createDelay(1), lp = ctx.createBiquadFilter(), fb = ctx.createGain();
          dl.delayTime.value = time; lp.type = 'lowpass'; lp.frequency.value = 2400; fb.gain.value = back;
          this.reverb.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(this.wet);
        }
        this.wet.connect(out);
        return;
      }
      // a great hall's echo, made up: three seconds of fading noise, darker as it fades
      this.reverb = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 3.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const x = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const f = i / len, k = 0.55 + 0.4 * f;                // (later in the tail: more low-passed)
          lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
          x[i] = lp * Math.pow(1 - f, 2.6) * 2.2;
        }
      }
      this.reverb.buffer = ir;
      this.wet = ctx.createGain(); this.wet.gain.value = 0.5;
      this.reverb.connect(this.wet); this.wet.connect(out);
    }
    // Fade to theme `id` (null: silence). A fight comes in quickly, with a hit (`stinger`).
    play(id) {
      const now = this.ctx.currentTime, F = M.fade || {};
      for (const p of this.playing) {
        if (p.id === id && !p.leaving) return;
        if (!p.leaving) {
          p.leaving = now + (isFight(id) ? Math.min(1.2, F.out || 3) : (F.out || 3));
          p.gain.gain.cancelScheduledValues(now);
          p.gain.gain.setValueAtTime(p.gain.gain.value, now);
          p.gain.gain.linearRampToValueAtTime(0.0001, p.leaving);
        }
      }
      const theme = id && M.themes[id];
      if (!theme) return;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(theme.gain || 1, now + (theme.fade_in || F.in || 2.5));
      const dry = this.ctx.createGain(); dry.gain.value = 0.82;
      gain.connect(dry); dry.connect(this.out); gain.connect(this.reverb);
      const p = { id, theme, gain, next: now + 0.12, bar: 0, round: 0, tunes: this._tunes(theme, 0) };
      this.playing.push(p);
      if (theme.stinger) this._stinger(p, now + 0.05);
    }
    _tunes(theme, round) {
      const Ls = theme.layers;
      return { lead: Ls.lead ? leadNotes(theme, Ls.lead, round) : [], lead2: Ls.lead2 ? leadNotes(theme, Ls.lead2, round) : [] };
    }
    // Call every frame: puts the next notes in, a little ahead of time.
    update() {
      const now = this.ctx.currentTime;
      for (const p of this.playing.slice()) {
        if (p.leaving && now > p.leaving + 0.5) { try { p.gain.disconnect(); } catch (e) { /* gone */ } this.playing.splice(this.playing.indexOf(p), 1); continue; }
        if (p.leaving) continue;
        this.fill(p, now + 0.35, now);
      }
    }
    // Put in the notes of `p` up to time `until` (also used to render a piece ahead, in the Lab and the checks)
    fill(p, until, now = this.ctx.currentTime) {
      const S = stepsOf(p.theme), step = 60 / p.theme.bpm / 4, n = p.theme.chords.length;
      // (round 14b: back from another app or a hidden tab, the music picks up from now instead of playing every bar it
      // missed at once, which froze phones)
      if (p.next < now - 0.25) p.next = now + 0.05;
      while (p.next < until) {
        for (const nt of barNotes(p.theme, p.bar, p.round, p.tunes)) this._note(p, nt, p.next + nt.at * step, nt.len * step);
        p.next += S * step;
        p.bar++;
        if (p.bar % n === 0) { p.round++; p.tunes = this._tunes(p.theme, p.round); }
      }
    }
    stop() { this.play(null); }

    // ---- building blocks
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
    _lp(dest, freq, q = 0.7) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q; f.connect(dest); return f; }
    _pan(dest, x) {
      if (this.light || !this.ctx.createStereoPanner || !x) return dest;
      const p = this.ctx.createStereoPanner(); p.pan.value = x; p.connect(dest); return p;
    }
    // a slow wobble in pitch, coming in once the note has settled
    _vibrato(oscs, t, end, rate, cents, delay) {
      const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
      lfo.frequency.value = rate; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(cents, t + delay);
      lfo.connect(depth); for (const o of oscs) depth.connect(o.detune);
      lfo.start(t); lfo.stop(end + 0.05);
    }
    _noise(dest, t, end, type, freq, q = 1) {
      const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
      src.buffer = this.noise; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
      src.connect(f); f.connect(dest); src.start(t, Math.random() * 0.5); src.stop(end + 0.05);
      return f;
    }
    _noiseHit(dest, t, type, freq, len, vol) {
      this._noise(this._env(dest, t, 0.002, 0, len, vol), t, t + len + 0.05, type, freq);
    }

    // ---- the instruments
    _note(p, n, t, dur) {
      const dest = p.gain, f = freqOf(n.midi || 60), v = n.vol, light = this.light;
      if (n.layer === 'drums') return this._drum(dest, n.drum, t, v, dur, n.midi, p);
      switch (n.voice) {
        case 'strings': {           // a string section: detuned saws, soft attack, a little vibrato, spread wide
          const end = t + dur + 1.1, pan = this._pan(dest, ((n.midi % 7) - 3) * 0.12);
          const g = this._env(pan, t, 0.45, Math.max(0.1, dur - 0.45), 1.0, v);
          const lp = this._lp(g, 1900);
          const det = light ? [-7, 7] : [-11, -4, 4, 11];
          const oscs = det.map((d) => this._osc('sawtooth', f, t, end, lp, d));
          this._vibrato(oscs, t, end, 5.3, 6, 0.5);
          return;
        }
        case 'choir': {             // voices on "ah": saws through the vowel's three resonances
          const end = t + dur + 1.5, g = this._env(this._pan(dest, ((n.midi % 5) - 2) * 0.15), t, 0.7, Math.max(0.1, dur - 0.7), 1.4, v);
          const forms = light ? [[750, 5, 1], [1150, 7, 0.55]] : [[750, 5, 1], [1150, 7, 0.6], [2700, 9, 0.22]];
          const mix = this.ctx.createGain(); mix.gain.value = 1;
          for (const [fq, q, a] of forms) {
            const bp = this.ctx.createBiquadFilter(), ga = this.ctx.createGain();
            bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q; ga.gain.value = a * 3.2;
            mix.connect(bp); bp.connect(ga); ga.connect(g);
          }
          const oscs = (light ? [0] : [-8, 8]).map((d) => this._osc('sawtooth', f, t, end, mix, d));
          this._vibrato(oscs, t, end, 4.8, 9, 0.8);
          return;
        }
        case 'ostinato': {          // low strings, short and driving: a saw bite closing fast
          const end = t + Math.min(dur, 0.32) + 0.2, g = this._env(dest, t, 0.006, Math.min(dur * 0.45, 0.09), 0.13, v);
          const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4;
          lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(650, t + 0.16); lp.connect(g);
          this._osc('sawtooth', f, t, end, lp, -5);
          if (!light) this._osc('sawtooth', f, t, end, lp, 5);
          this._osc('sine', f / 2, t, end, this._env(g, t, 0.006, 0.05, 0.12, 0.5));
          return;
        }
        case 'brass': case 'horn': {   // horns: a scoop up into the note, the tone opening as it swells
          const horn = n.voice === 'horn', end = t + dur + 0.45;
          const g = this._env(this._pan(dest, horn ? -0.15 : 0.18), t, horn ? 0.08 : 0.05, Math.max(0.05, dur - 0.08), horn ? 0.4 : 0.3, v);
          const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
          lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(horn ? 1500 : 2600, t + 0.09);
          lp.frequency.linearRampToValueAtTime(horn ? 1100 : 1700, t + 0.3); lp.connect(g);
          const a = this._osc('sawtooth', f, t, end, lp, -3), b = light ? null : this._osc('sawtooth', f, t, end, lp, 4);
          for (const o of [a, b]) if (o) { o.frequency.setValueAtTime(f * 0.982, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); }
          this._osc('square', f / 2, t, end, this._env(lp, t, 0.05, dur, 0.3, 0.18));
          this._vibrato([a, b].filter(Boolean), t, end, 4.6, 5, 0.4);
          return;
        }
        case 'harp': {              // a harp: a bright pluck ringing out
          const ring = Math.min(2.4, 0.9 + dur * 0.6), g = this._env(this._pan(dest, -0.3), t, 0.003, 0, ring, v);
          const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
          lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(900, t + ring * 0.6); lp.connect(g);
          this._osc('triangle', f, t, t + ring + 0.1, lp);
          this._osc('sine', f * 2, t, t + 0.5, this._env(lp, t, 0.002, 0, 0.35, 0.35));
          return;
        }
        case 'whistle': {           // a tin whistle: a pure, breathy tone with a lilt
          const end = t + dur + 0.25, g = this._env(this._pan(dest, 0.1), t, 0.025, Math.max(0.04, dur - 0.06), 0.16, v);
          const a = this._osc('sine', f, t, end, g);
          const b = this._osc('triangle', f, t, end, this._env(g, t, 0.02, dur, 0.15, 0.18));
          this._osc('sine', f * 2, t, end, this._env(g, t, 0.02, dur, 0.15, 0.07));
          this._noise(this._env(g, t, 0.01, 0.03, 0.08, 0.05), t, t + 0.15, 'bandpass', f * 2, 3);
          this._vibrato([a, b], t, end, 5.8, 11, Math.min(0.3, dur * 0.6));
          return;
        }
        case 'fiddle': {            // a fiddle: a bowed saw through the body's resonances, vibrato coming in
          const end = t + dur + 0.25, g = this._env(this._pan(dest, 0.22), t, 0.04, Math.max(0.04, dur - 0.06), 0.18, v);
          const lp = this._lp(g, 4200);
          let into = lp;
          for (const [fq, gain] of [[2900, 4], [1700, 5], [480, 6]]) {
            const pk = this.ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = fq; pk.Q.value = 1.6; pk.gain.value = gain;
            pk.connect(into); into = pk;
          }
          const a = this._osc('sawtooth', f, t, end, into, 0);
          this._vibrato([a], t, end, 6.2, 16, Math.min(0.25, dur * 0.5));
          return;
        }
        case 'bell': {
          const g = this._env(this._pan(dest, 0.3), t, 0.003, 0, 1.8, v);
          this._osc('sine', f, t, t + 2, g);
          this._osc('sine', f * 2.01, t, t + 1.2, this._env(g, t, 0.003, 0, 0.9, 0.35));
          this._osc('sine', f * 3.98, t, t + 0.6, this._env(g, t, 0.003, 0, 0.4, 0.15));
          return;
        }
        case 'pad': case 'drone': {   // (round 14) a soft synth pad, a low drone
          const pad = n.voice === 'pad', lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = pad ? 1100 : 500;
          const g = this._env(dest, t, pad ? 0.7 : 0.5, Math.max(0.1, dur - 0.6), 1.3, v);
          lp.connect(g);
          const type = pad ? 'sawtooth' : 'triangle', end = t + dur + 1.4;
          this._osc(type, f, t, end, lp, -7); this._osc(type, f, t, end, lp, 7);
          if (!pad) this._osc('sine', f * 1.5, t, end, lp);
          return;
        }
        case 'pluck': {
          const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
          lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.4);
          const g = this._env(dest, t, 0.004, 0, Math.min(1.2, 0.35 + dur * 0.5), v);
          lp.connect(g);
          this._osc('triangle', f, t, t + 1.4, lp); this._osc('square', f * 2, t, t + 0.3, this._env(lp, t, 0.002, 0, 0.12, 0.25));
          return;
        }
        case 'bass': {
          const g = this._env(dest, t, 0.01, Math.max(0.05, dur * 0.6), 0.25, v);
          this._osc('sine', f, t, t + dur + 0.3, g); this._osc('triangle', f * 2, t, t + dur + 0.3, this._env(g, t, 0.01, 0, 0.2, 0.3));
          return;
        }
        default: {                  // a flute (round 14's lead)
          const lp = this._lp(this._env(dest, t, 0.05, Math.max(0.05, dur - 0.1), 0.22, v), 2600);
          const o = this._osc('sine', f, t, t + dur + 0.3, lp);
          this._osc('triangle', f, t, t + dur + 0.3, this._env(lp, t, 0.05, dur, 0.2, 0.25));
          this._vibrato([o], t, t + dur + 0.3, 5.2, 7, Math.min(0.5, dur));
        }
      }
    }
    _drum(dest, kind, t, vol, dur, midi, p) {
      const ctx = this.ctx;
      switch (kind) {
        case 'taiko': {             // a great drum: a deep thud falling in pitch, and the skin's slap (heard on a phone too)
          const o = ctx.createOscillator(), g = this._env(dest, t, 0.003, 0.02, 1.0, vol * 1.9);
          o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.32);
          o.connect(g); o.start(t); o.stop(t + 1.2);
          this._osc('sine', 150, t, t + 0.3, this._env(dest, t, 0.002, 0, 0.22, vol * 0.7)).frequency.exponentialRampToValueAtTime(95, t + 0.2);
          this._noiseHit(dest, t, 'lowpass', 700, 0.12, vol * 0.8);
          return;
        }
        case 'timp': {              // timpani, tuned to the chord's root
          const f = freqOf(midi || 38);
          const g = this._env(dest, t, 0.004, 0.05, 1.3, vol * 1.3);
          const o = this._osc('sine', f * 1.02, t, t + 1.5, g); o.frequency.exponentialRampToValueAtTime(f, t + 0.15);
          this._osc('triangle', f * 2, t, t + 0.7, this._env(g, t, 0.004, 0, 0.5, 0.35));
          this._noiseHit(dest, t, 'bandpass', 380, 0.07, vol * 0.5);
          return;
        }
        case 'frame': {             // a frame drum: a soft hand-struck thump
          this._osc('sine', 120, t, t + 0.4, this._env(dest, t, 0.003, 0, 0.3, vol)).frequency.exponentialRampToValueAtTime(80, t + 0.2);
          this._noiseHit(dest, t, 'bandpass', 900, 0.06, vol * 0.45);
          return;
        }
        case 'shaker': this._noiseHit(dest, t, 'highpass', 6500, 0.05, vol * 0.35); return;
        case 'snare': {
          this._noiseHit(dest, t, 'bandpass', 2300, 0.16, vol * 0.85);
          this._osc('triangle', 185, t, t + 0.1, this._env(dest, t, 0.002, 0, 0.08, vol * 0.45));
          return;
        }
        case 'swell': {             // a cymbal rising through the bar into the next
          const len = Math.max(0.6, dur), g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.55, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.35);
          g.connect(this._pan(dest, 0.25));
          this._noise(g, t, t + len + 0.4, 'highpass', 4800, 0.8);
          return;
        }
        case 'crash': this._noiseHit(this._pan(dest, -0.25), t, 'highpass', 3800, 1.6, vol * 0.7); return;
        case 'kick': case 'tom': {
          const o = ctx.createOscillator(), g = this._env(dest, t, 0.002, 0, kind === 'kick' ? 0.32 : 0.4, vol * (kind === 'kick' ? 1.6 : 1.1));
          o.frequency.setValueAtTime(kind === 'kick' ? 150 : 190, t);
          o.frequency.exponentialRampToValueAtTime(kind === 'kick' ? 44 : 95, t + (kind === 'kick' ? 0.13 : 0.22));
          o.connect(g); o.start(t); o.stop(t + 0.5);
          if (kind === 'tom') this._noiseHit(dest, t, 'lowpass', 900, 0.08, vol * 0.4);
          return;
        }
        case 'hat': this._noiseHit(dest, t, 'highpass', 7200, 0.045, vol * 0.45);
      }
    }
    // A fight's first hit: the great drum, the brass on the chord, a crash
    _stinger(p, t) {
      const th = p.theme, v = (th.layers.drums && th.layers.drums.vol) || 0.08;
      this._drum(p.gain, 'taiko', t, v * 1.4);
      this._drum(p.gain, 'crash', t, v);
      for (const m of chordNotes(th, th.chords[0], 0).slice(0, 3)) this._note(p, { layer: 'brass', voice: 'brass', midi: m, vol: 0.06 }, t, 0.5);
    }
  }

  const api = { midiOf, freqOf, scaleNote, chordNotes, chordSteps, stepsOf, tune, melodyNotes, barNotes, pickTheme, themeFor, isFight, isDanger, Director, Player, MUSIC: M };
  if (typeof module !== 'undefined') module.exports = api;
  root.RPGxMusic = api;
})(typeof window !== 'undefined' ? window : globalThis);
