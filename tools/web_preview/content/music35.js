// Round 35 (owner, 2026-12-06: "can we update the audio. use different music for danger or normal areas dungeons. give
// big areas individual audios. Think lotr meets pirates of the caraibean ... make epic audios :)"; "in combat music too"):
// the music, in combat_data.json "music" (music.js plays it).
//
// Each region has its own theme (a key, a mode, a tempo, 4/4 or a rolling 6/8, chords and a written tune, all new and
// our own) arranged four ways:
//   explore   out in the land: the tune on the region's own instrument over strings and harp, a choir and a second
//             tune in the second half, light drums
//   town      in its towns and camps: the same tune quicker and brighter, a dance on fiddle or whistle
//   danger    when the land turns on you (ground above your level, a territory's heart, a bandit camp, an event on the
//             road): the key darkened, low strings pulsing, a slow great drum like a heartbeat, a far horn
//   combat    a fight: low strings driving, horns and brass, taiko and snare, cymbals swelling every four bars, a
//             choir in the second half; it comes in at once with a hit
// Dungeons by kind (a den, a crypt, a forge, a grotto), the bosses (one for dungeon and raid bosses, one for the great
// beasts out in the land), the raid, the Shade, and the menu's main theme.
// Safe to run again.   node tools/web_preview/content/music35.js
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.resolve(__dirname, '..', 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const say = (...a) => console.log('music35:', ...a);

const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], hijaz: [0, 1, 4, 5, 7, 8, 10],
};

// ------------------------------------------------------------------ the regions' themes
// chords: 16 bars (two halves of 8); melody: 8 bars over the first half, in eighths (6/8: six to a bar; 4/4: eight); a
// scale step (0 the root), '-' held, '.' quiet. lead: the instrument out in the land; town: in its towns.
const R = {
  dig_country: {   // fields, copses and slow rivers: a pastoral 6/8 on tin whistle
    root: 'D3', mode: 'mixolydian', meter: 6, bpm: 96, lead: 'whistle', leadOct: 2, town: 'fiddle', flavour: 'pastoral',
    chords: [1, 4, 1, 5, 1, 4, 6, 5, 4, 1, 7, 4, 6, 4, 5, 1],
    melody: ['4 - 2 0 - 2', '3 - 5 7 - 5', '4 - 2 4 5 4', '6 - - 4 - .', '7 - 6 4 - 2', '3 - 2 3 5 7', '5 - 4 2 - 1', '4 - - - - .'],
  },
  hollow_vale: {   // a long valley over a buried city: wonder, harp and bells, a flute
    root: 'A3', mode: 'dorian', meter: 4, bpm: 72, lead: 'flute', leadOct: 1, town: 'whistle', flavour: 'wonder',
    chords: [1, 7, 4, 1, 3, 4, 5, 1, 4, 7, 1, 5, 3, 7, 4, 1],
    melody: ['4 - - - 2 - 0 -', '1 - 3 - 6 - - -', '5 - 4 - 3 - - -', '2 - 0 - 4 - - -', '6 - 5 4 2 - - -', '3 - 5 - 7 - 5 -', '8 - 6 - 4 - 3 -', '4 - - - - - . .'],
  },
  reedmere: {      // marsh and smugglers' channels: misty, a low whistle over a slow 6/8
    root: 'E3', mode: 'aeolian', meter: 6, bpm: 84, lead: 'whistle', leadOct: 1, town: 'fiddle', flavour: 'mist',
    chords: [1, 1, 6, 7, 1, 4, 5, 1, 6, 6, 7, 7, 1, 4, 7, 1],
    melody: ['0 - - 2 1 0', '4 - 2 0 - .', '5 - 4 2 - 0', '6 - 5 3 - 1', '4 - 5 4 2 0', '3 - 2 0 - .', '1 - 0 -1 - -', '0 - - - - .'],
  },
  thornwood: {     // old forest, hound packs, hidden groves: dark woods, a far horn, wooden drums
    root: 'B2', mode: 'aeolian', meter: 4, bpm: 76, lead: 'horn', leadOct: 1, town: 'whistle', flavour: 'woods',
    chords: [1, 7, 6, 7, 1, 6, 4, 5, 6, 7, 1, 1, 4, 6, 5, 1],
    melody: ['0 - - - 4 - - -', '3 - - 1 6 - - -', '5 - 4 - 2 - - -', '1 - - - 3 - 1 -', '4 - 5 - 7 - - -', '9 - 7 - 5 - 4 -', '3 - 2 - 0 - -1 -', '1 - - - - - . .'],
  },
  ochre_wastes: {  // dry grass to sand and mesas, caravans: the desert's scale, frame drum, a fiddle like an oud
    root: 'D3', mode: 'hijaz', meter: 4, bpm: 92, lead: 'fiddle', leadOct: 1, town: 'fiddle', flavour: 'desert',
    chords: [1, 2, 1, 1, 7, 2, 1, 1, 4, 4, 2, 1, 7, 7, 2, 1],
    melody: ['4 - 3 - 2 - 1 -', '1 - - - 3 - 1 -', '2 - 1 0 - - - -', '0 - 2 - 4 - 5 4', '6 - 5 4 3 - - -', '5 - 4 - 3 - 1 -', '2 - 1 - 0 - - -', '0 - - - - - . .'],
  },
  greyspine: {     // moor under the range, stone holds and deep mines: horns and a deep choir
    root: 'C3', mode: 'aeolian', meter: 4, bpm: 84, lead: 'horn', leadOct: 1, town: 'whistle', flavour: 'mountain',
    chords: [1, 6, 7, 1, 1, 6, 3, 7, 6, 3, 7, 1, 4, 6, 5, 1],
    melody: ['0 - - 0 4 - - -', '5 - - - 7 - - -', '6 - 5 - 3 - - -', '2 - 1 - 0 - - -', '4 - 5 - 7 - - -', '7 - 5 - 9 - - -', '9 - 8 - 6 - - -', '6 - - - 8 - - -'],
  },
  drowned_coast: { // flooded shore, wreckers on the reefs: a sea-rover's 6/8 on fiddle
    root: 'D3', mode: 'aeolian', meter: 6, bpm: 120, lead: 'fiddle', leadOct: 1, town: 'fiddle', flavour: 'sea',
    chords: [1, 6, 7, 1, 1, 6, 4, 5, 3, 7, 1, 1, 4, 6, 5, 1],
    melody: ['0 - 2 4 - 7', '7 - 5 2 - 0', '6 - 4 1 - 3', '2 - 1 0 - -', '4 - 4 7 - 6', '5 - 4 2 - 0', '3 - 5 7 - 5', '4 - - 1 - -'],
  },
  bellkite_crags: { // cliffs over the northern sea, calls across the gorges: soaring horns, bells
    root: 'F3', mode: 'lydian', meter: 4, bpm: 96, lead: 'horn', leadOct: 1, town: 'whistle', flavour: 'sky',
    chords: [1, 2, 1, 2, 6, 5, 2, 1, 3, 6, 2, 5, 1, 2, 5, 1],
    melody: ['0 - - 4 7 - - -', '8 - - - 5 - 3 -', '4 - 5 - 7 - - -', '8 - 10 - 8 - 5 -', '9 - 7 - 5 - - -', '6 - 4 - 8 - - -', '8 - 5 - 3 - 1 -', '0 - - - - - . .'],
  },
  sunken_sands: {  // deep desert over a buried city: a lone voice, the desert's scale in 6/8
    root: 'E3', mode: 'hijaz', meter: 6, bpm: 100, lead: 'choir', leadOct: 1, town: 'fiddle', flavour: 'desert',
    chords: [1, 1, 2, 1, 4, 2, 1, 1, 7, 7, 2, 1, 4, 4, 2, 1],
    melody: ['4 - 3 2 - 1', '0 - - 2 - -', '1 - 3 5 - 3', '2 - 1 0 - -', '3 - 5 7 - 5', '5 - 3 1 - -', '2 - 1 0 - 1', '0 - - - - .'],
  },
  the_greening: {  // the old world taking the land back: high voices, harp, bright and strange
    root: 'G3', mode: 'lydian', meter: 4, bpm: 66, lead: 'choir', leadOct: 1, town: 'whistle', flavour: 'ethereal',
    chords: [1, 2, 6, 5, 1, 2, 3, 2, 6, 3, 2, 1, 6, 5, 2, 1],
    melody: ['4 - - - 2 - 4 -', '5 - - 3 1 - - -', '7 - - - 9 - - -', '8 - 6 - 4 - - -', '4 - 7 - 9 - - -', '8 - 10 - 12 - - -', '11 - 9 - 6 - - -', '8 - - - - - . .'],
  },
  ashen_marches: { // the grey creeping out of the Reach, the last holds: grim and brave, low brass
    root: 'G2', mode: 'aeolian', meter: 4, bpm: 80, lead: 'horn', leadOct: 1, town: 'fiddle', townMode: 'dorian', flavour: 'grim',
    chords: [1, 6, 3, 7, 1, 6, 4, 5, 6, 7, 1, 1, 4, 6, 7, 1],
    melody: ['0 - - - 2 - 4 -', '5 - - - 7 - - -', '6 - 4 - 2 - - -', '3 - 1 - -1 - - -', '0 - 2 - 4 - 7 -', '7 - 5 - 9 - - -', '10 - 7 - 5 - 3 -', '4 - - - - - . .'],
  },
  shattered_reach: { // dead land, violet veins: low voices, a drone, the slow drum
    root: 'C#3', mode: 'phrygian', meter: 4, bpm: 64, lead: 'choir', leadOct: 0, town: 'horn', flavour: 'doom',
    chords: [1, 2, 1, 2, 6, 7, 2, 1, 4, 2, 1, 1, 6, 2, 7, 1],
    melody: ['0 - - - 2 - 1 -', '1 - - - 3 - - -', '4 - - 2 0 - - -', '1 - - - - - . .', '5 - - - 7 - - -', '6 - - 8 10 - - -', '8 - - - 5 - - -', '7 - - - - - . .'],
  },
};

// ------------------------------------------------------------------ helpers
const ALL = (n) => 'x'.repeat(n);
// an octave down, unless the key is already low (a root under C3: the low parts stay where a speaker can play them)
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const midi = (name) => { const m = /^([A-G]#?)(-?\d)$/.exec(name); return 12 * (+m[2] + 1) + NOTE[m[1]]; };
const down = (root) => (midi(root) < 48 ? 0 : -1);
const FIRST = 'xxxxxxxx........', SECOND = '........xxxxxxxx';
const half = (meter) => (meter === 6 ? 6 : 8);
const darker = { ionian: 'aeolian', mixolydian: 'dorian', lydian: 'aeolian', dorian: 'aeolian', aeolian: 'aeolian', harmonic: 'harmonic', phrygian: 'phrygian', hijaz: 'hijaz' };
const fierce = { ionian: 'harmonic', mixolydian: 'harmonic', lydian: 'harmonic', dorian: 'harmonic', aeolian: 'harmonic', harmonic: 'harmonic', phrygian: 'phrygian', hijaz: 'hijaz' };
// chords that sit well in each mode (no diminished chord held under a whole bar)
const PROG = {
  danger: { aeolian: [1, 1, 6, 6, 1, 1, 7, 7, 4, 4, 6, 6, 1, 7, 6, 5], harmonic: [1, 1, 6, 6, 1, 1, 5, 5, 4, 4, 6, 6, 1, 6, 5, 5],
    phrygian: [1, 1, 2, 2, 1, 1, 7, 2, 4, 4, 2, 2, 1, 7, 2, 1], hijaz: [1, 1, 2, 2, 1, 1, 7, 1, 4, 4, 2, 2, 1, 7, 2, 1] },
  combat: { harmonic: [1, 1, 6, 6, 4, 4, 5, 5, 1, 6, 4, 5, 1, 6, 5, 1], aeolian: [1, 1, 6, 7, 1, 1, 4, 5, 6, 7, 1, 1, 6, 4, 5, 1],
    phrygian: [1, 2, 1, 2, 1, 7, 2, 1, 4, 2, 1, 2, 6, 7, 2, 1], hijaz: [1, 2, 1, 7, 4, 2, 1, 1, 1, 2, 4, 2, 7, 7, 2, 1] },
};
const prog = (kind, mode) => PROG[kind][mode] || PROG[kind].aeolian;
// patterns by meter (6/8: twelve sixteenths; 4/4: sixteen)
const P = {
  6: { harp: '0.1.2.4.2.1.', harpTown: '0.2.4.0.2.4.', bass: '0.....2.....', bassTown: '0.....0.2...', ost: '0.00.00.00.0', ostDanger: '0.....0.....', ostCombat: '0.00.00.00.0',
    brassCombat: 'c-----c--c--', frame: 'x.....x.....', frameTown: 'x..x..x..x..', shaker: '..x..x..x..x', taikoDanger: 'X...........', taikoCombat: 'X.....x..x..',
    snareCombat: '...x.....xrx', timp: '..........xx' },
  4: { harp: '0.1.2.4.5.4.2.1.', harpTown: '0.2.4.2.0.2.4.2.', bass: '0.......2.......', bassTown: '0...0...2...0...', ost: '0.0.0.0.0.0.0.0.', ostDanger: '0.......0.......', ostCombat: '0.000.000.000.00',
    brassCombat: 'c-------c---c---', frame: 'x.......x.......', frameTown: 'x...x.x.x...x.x.', shaker: '..x...x...x...x.', taikoDanger: 'X.......x.......', taikoCombat: 'X.....x...x.x...',
    snareCombat: '....x.......x.rx', timp: '............x.x.' },
};
const DRUMS_EXPLORE = {
  pastoral: (m) => ({ vol: 0.045, frame: P[m].frame, shaker: P[m].shaker, bars: SECOND }),
  wonder: (m) => ({ vol: 0.04, frame: P[m].frame, bars: SECOND }),
  mist: (m) => ({ vol: 0.04, frame: P[m].frame, bars: SECOND }),
  woods: (m) => ({ vol: 0.05, tom: m === 6 ? 'x.....x..x..' : 'x.......x..x....', bars: ALL(16) }),
  desert: (m) => ({ vol: 0.055, frame: m === 6 ? 'x..x..x.x...' : 'x..x..x.x...x...', shaker: P[m].shaker }),
  mountain: (m) => ({ vol: 0.05, timp: m === 6 ? 'x...........' : 'x.......x.......', bars: SECOND }),
  sea: (m) => ({ vol: 0.05, frame: P[m].frameTown, snare: m === 6 ? '.....x.....x' : '....x.......x...', bars: SECOND }),
  sky: (m) => ({ vol: 0.045, timp: m === 6 ? 'x...........' : 'x...............', swell: '.......x.......x' }),
  ethereal: (m) => ({ vol: 0.035, swell: '...x...x...x...x' }),
  grim: (m) => ({ vol: 0.06, taiko: m === 6 ? 'x.....x.....' : 'x.......x.......', swell: '.......x.......x' }),
  doom: (m) => ({ vol: 0.065, taiko: m === 6 ? 'X...........' : 'X...............', swell: '...x...x...x...x' }),
};

// ------------------------------------------------------------------ the four arrangements
function explore(id, s) {
  const m = s.meter, dark = s.flavour === 'grim' || s.flavour === 'doom' || s.flavour === 'woods';
  const layers = {
    strings: { vol: 0.03, octave: 0, low: 0.7 },
    harp: { vol: dark ? 0.04 : 0.055, octave: 1, pattern: P[m].harp, bars: dark ? SECOND : ALL(16) },
    bass: { vol: 0.06, octave: -1, pattern: P[m].bass },
    lead: { vol: s.lead === 'choir' ? 0.05 : s.lead === 'horn' ? 0.055 : 0.065, octave: s.leadOct, voice: s.lead, melody: s.melody, bars: FIRST },
    lead2: { vol: 0.045, octave: s.lead === 'choir' ? 1 : 1, voice: s.lead === 'horn' ? 'strings' : s.lead === 'choir' ? 'whistle' : 'horn', density: 0.42, bars: SECOND, rest: 3 },
    choir: { vol: 0.022, octave: 1, bars: SECOND },
    drums: DRUMS_EXPLORE[s.flavour](m),
  };
  if (s.flavour === 'wonder' || s.flavour === 'sky' || s.flavour === 'ethereal') layers.bell = { vol: 0.03, octave: 1, pattern: m === 6 ? '4...........' : '4.......2.......', bars: 'x.x.x.x.x.x.x.x.' };
  if (s.flavour === 'desert' || s.flavour === 'doom' || s.flavour === 'mist') layers.drone = { vol: 0.04, octave: down(s.root) };
  if (s.flavour === 'mountain' || s.flavour === 'grim') layers.brass = { vol: 0.03, octave: 0, pattern: 'c' + '-'.repeat(P[m].harp.length - 1), bars: SECOND };
  return { name: `${s.name}: out in the land`, bpm: s.bpm, root: s.root, mode: s.mode, meter: m, chords: s.chords, gain: 1, layers };
}
function town(id, s) {
  const m = s.meter, mode = s.townMode || s.mode;
  return { name: `${s.name}: in town`, bpm: Math.round(s.bpm * (m === 6 ? 1.18 : 1.15)), root: s.root, mode, meter: m, chords: s.chords, gain: 1,
    layers: {
      strings: { vol: 0.022, octave: 0, bars: SECOND },
      harp: { vol: 0.05, octave: 1, pattern: P[m].harpTown },
      bass: { vol: 0.065, octave: -1, pattern: P[m].bassTown },
      lead: { vol: s.town === 'horn' ? 0.05 : 0.06, octave: s.town === 'fiddle' ? 1 : 2, voice: s.town, melody: s.melody, bars: FIRST },
      lead2: { vol: 0.045, octave: 2, voice: s.town === 'fiddle' ? 'whistle' : 'fiddle', density: 0.6, bars: SECOND, rest: 4 },
      drums: { vol: 0.05, frame: P[m].frameTown, shaker: P[m].shaker },
    } };
}
function danger(id, s) {
  const m = s.meter, mode = darker[s.mode];
  return { name: `${s.name}: danger`, bpm: Math.round(s.bpm * 0.9), root: s.root, mode, meter: m, chords: prog('danger', mode), gain: 1,
    layers: {
      strings: { vol: 0.03, octave: down(s.root), low: 0.8 },
      choir: { vol: 0.02, octave: 0, bars: 'xx..xx..xx..xxxx' },
      ostinato: { vol: 0.03, octave: 0, pattern: P[m].ostDanger, bars: '....xxxxxxxxxxxx' },
      drone: { vol: 0.035, octave: down(s.root) },
      lead: { vol: 0.04, octave: 0, voice: 'horn', density: 0.28, rest: 2, bars: '..xx..xx..xx..xx' },
      bell: { vol: 0.02, octave: 1, pattern: m === 6 ? '.....4......' : '........4.......', bars: 'x...x...x...x...' },
      drums: { vol: 0.055, taiko: P[m].taikoDanger, swell: '...x...x...x...x' },
    } };
}
function combat(id, s) {
  const m = s.combatMeter || (s.flavour === 'sea' || s.flavour === 'pastoral' || s.meter === 6 ? 6 : 4);
  const mode = s.combatMode || (s.flavour === 'sea' ? 'aeolian' : fierce[s.mode]);
  return { name: `${s.name}: a fight`, bpm: m === 6 ? 156 : 138, root: s.root, mode, meter: m, chords: prog('combat', mode), gain: 1, stinger: true, fade_in: 0.6,
    layers: {
      ostinato: { vol: 0.05, octave: 0, pattern: P[m].ostCombat },
      strings: { vol: 0.028, octave: 0, low: 0.6 },
      brass: { vol: 0.04, octave: 0, pattern: P[m].brassCombat, bars: '..xx..xx..xxxxxx' },
      lead: { vol: 0.06, octave: 1, voice: 'brass', density: 0.62, bars: FIRST },
      lead2: { vol: 0.05, octave: s.flavour === 'sea' ? 1 : 1, voice: s.flavour === 'sea' || s.flavour === 'desert' ? 'fiddle' : 'horn', density: 0.7, bars: SECOND },
      choir: { vol: 0.024, octave: 1, bars: SECOND },
      bass: { vol: 0.06, octave: -1, pattern: m === 6 ? '0.....0..0..' : '0.......0...0...' },
      drums: { vol: 0.07, taiko: P[m].taikoCombat, snare: P[m].snareCombat, timp: P[m].timp, swell: '...x...x...x...x', crash: 'x.......x.......' },
    } };
}

// ------------------------------------------------------------------ the regions' names, and the pieces
const AREAS = new Map(D.world.areas.map((a) => [a.id, a]));
const themes = {}, regions = {};
for (const [id, s] of Object.entries(R)) {
  s.name = (AREAS.get(id) || { name: id }).name;
  if (s.chords.length !== 16 || s.melody.length !== 8) throw new Error(id + ': 16 chords and 8 bars of tune');
  const set = { explore: explore(id, s), town: town(id, s), danger: danger(id, s), combat: combat(id, s) };
  regions[id] = {};
  for (const [k, th] of Object.entries(set)) { const tid = k === 'explore' ? id : `${id}_${k}`; themes[tid] = th; regions[id][k] = tid; }
}

// ------------------------------------------------------------------ the menu's main theme (6/8, horns and choir)
themes.menu = {
  name: 'Wakelands: the main theme', bpm: 104, root: 'D3', mode: 'aeolian', meter: 6, gain: 1,
  chords: [1, 6, 3, 7, 1, 6, 4, 5, 6, 7, 1, 5, 6, 7, 1, 1],
  layers: {
    strings: { vol: 0.032, octave: 0, low: 0.7 },
    ostinato: { vol: 0.035, octave: 0, pattern: '0.00.00.00.0', bars: '....xxxxxxxxxxxx' },
    harp: { vol: 0.04, octave: 1, pattern: '0.1.2.4.2.1.', bars: 'xxxx............' },
    lead: { vol: 0.06, octave: 1, voice: 'horn', melody: ['0 - - 4 - -', '5 - 4 2 - -', '2 - 4 6 - 4', '3 - - 1 - -', '0 - 2 4 - 7', '7 - 5 9 - 7', '10 - 7 5 - 3', '4 - - - - -'], bars: FIRST },
    lead2: { vol: 0.045, octave: 1, voice: 'fiddle', density: 0.6, bars: SECOND, rest: 3 },
    choir: { vol: 0.026, octave: 1, bars: '....xxxxxxxxxxxx' },
    brass: { vol: 0.03, octave: 0, pattern: 'c-----c-----', bars: SECOND },
    bass: { vol: 0.06, octave: -1, pattern: '0.....0..2..' },
    drums: { vol: 0.055, taiko: 'X.....x.....', timp: '..........xx', swell: '...x...x...x...x', bars: '....xxxxxxxxxxxx' },
  },
};
// ------------------------------------------------------------------ bosses, the raid, the Shade
themes.boss = {      // a dungeon's or the raid's boss: E harmonic minor, full force, a written brass call
  name: 'A boss', bpm: 140, root: 'E3', mode: 'harmonic', meter: 4, gain: 1, stinger: true, fade_in: 0.5,
  chords: [1, 6, 4, 5, 1, 6, 4, 5, 6, 4, 1, 5, 6, 4, 5, 5],
  layers: {
    ostinato: { vol: 0.055, octave: 0, pattern: '0.000.000.000.00' },
    strings: { vol: 0.03, octave: 0, low: 0.7 },
    choir: { vol: 0.03, octave: 1, bars: 'xxxxxxxxxxxxxxxx' },
    brass: { vol: 0.045, octave: 0, pattern: 'c-------c---c---', bars: SECOND },
    lead: { vol: 0.065, octave: 1, voice: 'brass', melody: ['0 - 0 - 4 - - -', '5 - 4 - 2 - 0 -', '3 - - 5 7 - - -', '6 - 4 - 1 - - -', '7 - 7 - 11 - - -', '12 - 11 - 9 - 7 -', '10 - - 12 14 - - -', '13 - 11 - 8 - - -'], bars: FIRST },
    lead2: { vol: 0.05, octave: 1, voice: 'horn', density: 0.7, bars: SECOND },
    bass: { vol: 0.065, octave: -1, pattern: '0..0..0.0..0..0.' },
    drums: { vol: 0.08, taiko: 'X..x..x.X..x..x.', snare: '....x.......x.rx', timp: '..........x.x.xx', swell: '...x...x...x...x', crash: 'x...x...x...x...' },
  },
};
themes.boss_world = { // a great beast out in the land: a rolling 6/8 for the hunt
  name: 'A great beast', bpm: 150, root: 'D3', mode: 'harmonic', meter: 6, gain: 1, stinger: true, fade_in: 0.5,
  chords: [1, 1, 6, 6, 4, 4, 5, 5, 6, 4, 1, 5, 6, 4, 5, 1],
  layers: {
    ostinato: { vol: 0.055, octave: 0, pattern: '0.00.00.00.0' },
    strings: { vol: 0.03, octave: 0, low: 0.7 },
    choir: { vol: 0.028, octave: 1, bars: SECOND },
    brass: { vol: 0.045, octave: 0, pattern: 'c-----c--c--', bars: '..xx..xxxxxxxxxx' },
    lead: { vol: 0.06, octave: 1, voice: 'brass', density: 0.65, bars: FIRST },
    lead2: { vol: 0.05, octave: 1, voice: 'fiddle', density: 0.75, bars: SECOND },
    bass: { vol: 0.065, octave: -1, pattern: '0..0..0..0..' },
    drums: { vol: 0.08, taiko: 'X..x..X..x..', snare: '...x.....xrx', timp: '..........xx', swell: '...x...x...x...x', crash: 'x.......x.......' },
  },
};
themes.raid = {      // the sealed rift: dread and grandeur, a slow march of drums and voices
  name: 'The Sealed Rift', bpm: 112, root: 'F#2', mode: 'phrygian', meter: 4, gain: 1,
  chords: [1, 2, 1, 2, 1, 7, 2, 1, 4, 2, 1, 2, 6, 7, 2, 1],
  layers: {
    strings: { vol: 0.032, octave: 0, low: 0.8 },
    choir: { vol: 0.03, octave: 1 },
    ostinato: { vol: 0.04, octave: 1, pattern: '0.0.0.0.0.0.0.0.', bars: '....xxxxxxxxxxxx' },
    brass: { vol: 0.04, octave: 0, pattern: 'c-------c-------', bars: SECOND },
    lead: { vol: 0.05, octave: 1, voice: 'horn', density: 0.4, rest: 3 },
    drone: { vol: 0.04, octave: -1 },
    drums: { vol: 0.07, taiko: 'X.......x...x...', timp: '............xxxx', swell: '.......x.......x' },
  },
};
themes.shade = {     // the Shade at the rift's bottom: low voices, the slow drum, nothing kind
  name: 'The Shade', bpm: 96, root: 'B2', mode: 'phrygian', meter: 4, gain: 1, stinger: true, fade_in: 0.5,
  chords: [1, 2, 1, 2, 7, 2, 1, 1, 4, 2, 7, 2, 1, 2, 7, 1],
  layers: {
    choir: { vol: 0.034, octave: 0 },
    strings: { vol: 0.03, octave: -1, low: 0.8 },
    ostinato: { vol: 0.05, octave: 0, pattern: '0.000.000.000.00', bars: '....xxxxxxxxxxxx' },
    brass: { vol: 0.045, octave: -1, pattern: 'c-------c---c---' },
    lead: { vol: 0.05, octave: 0, voice: 'horn', density: 0.45 },
    drone: { vol: 0.045, octave: -1 },
    drums: { vol: 0.085, taiko: 'X.....x...X.....', timp: '............xxxx', swell: '...x...x...x...x', crash: 'x.......x.......' },
  },
};
// (round 36) the Rift Trial: a race against the rift's clock, driving low strings and voices over the great drums
themes.trial = {
  name: 'The Rift Trial', bpm: 132, root: 'A2', mode: 'phrygian', meter: 4, gain: 1, stinger: true, fade_in: 0.5,
  chords: [1, 2, 1, 7, 1, 2, 4, 5, 6, 2, 1, 7, 6, 7, 2, 1],
  layers: {
    ostinato: { vol: 0.05, octave: 1, pattern: '0.00.00.0.00.00.' },
    strings: { vol: 0.03, octave: 0, low: 0.75 },
    choir: { vol: 0.03, octave: 1, bars: SECOND },
    brass: { vol: 0.04, octave: 0, pattern: 'c-------c---c---', bars: '..xx..xx..xxxxxx' },
    lead: { vol: 0.055, octave: 1, voice: 'horn', density: 0.55, bars: FIRST },
    lead2: { vol: 0.045, octave: 1, voice: 'brass', density: 0.6, bars: SECOND },
    bass: { vol: 0.06, octave: 0, pattern: '0.0.0.0.0.0.0.00' },
    drums: { vol: 0.08, taiko: 'X...x.x.X...x.x.', snare: '....x.......x.rx', timp: '..............xx', swell: '.......x.......x', crash: 'x.......x.......' },
  },
};
// ------------------------------------------------------------------ dungeons by kind
const den = (name, root, mode, bpm, extra) => Object.assign({ name, bpm, root, mode, meter: 4, gain: 1, chords: prog('danger', mode) }, extra);
themes.dungeon_den = den('A den', 'A2', 'phrygian', 70, { layers: {   // beasts' caves: low drone, far drums, drips
  drone: { vol: 0.045, octave: -1 }, strings: { vol: 0.026, octave: -1, low: 0.8 },
  bell: { vol: 0.025, octave: 2, pattern: '..4.......2.....', bars: 'x.x.x.x.x.x.x.x.' },
  lead: { vol: 0.035, octave: 0, voice: 'horn', density: 0.25, rest: 2, bars: '....xxxx....xxxx' },
  drums: { vol: 0.055, taiko: 'X.......x.......', tom: '..........x.....', bars: '....xxxxxxxxxxxx' } } });
themes.dungeon_crypt = den('A crypt', 'F#2', 'aeolian', 58, { layers: {  // tombs and vaults: voices, bells, cold strings
  choir: { vol: 0.03, octave: 1 }, strings: { vol: 0.026, octave: 0, low: 0.8 },
  bell: { vol: 0.03, octave: 2, pattern: '4.......2.......', bars: 'x...x...x...x...' },
  lead: { vol: 0.04, octave: 1, voice: 'choir', density: 0.3, rest: 2, bars: SECOND },
  drone: { vol: 0.035, octave: -1 },
  drums: { vol: 0.045, swell: '.......x.......x', timp: 'x...............', bars: SECOND } } });
themes.dungeon_forge = den('A forge-mine', 'C2', 'phrygian', 84, { layers: {  // forge-mines and red delves: hammering drums, low brass
  ostinato: { vol: 0.035, octave: 1, pattern: '0.......0.0.....', bars: '....xxxxxxxxxxxx' },
  strings: { vol: 0.026, octave: 0, low: 0.8 }, brass: { vol: 0.035, octave: 0, pattern: 'c-------........', bars: '..xx..xx..xx..xx' },
  drone: { vol: 0.04, octave: 0 },
  lead: { vol: 0.04, octave: 1, voice: 'horn', density: 0.3, rest: 2 },
  drums: { vol: 0.06, taiko: 'X.......x.......', timp: '....x.......x...', frame: '..x...x...x...x.' } } });
themes.dungeon_grotto = den('A grotto', 'E3', 'dorian', 66, { chords: [1, 7, 1, 7, 4, 4, 1, 1, 7, 4, 1, 7, 4, 7, 1, 1], layers: {  // water caves: harp, bells, a soft pad
  harp: { vol: 0.045, octave: 1, pattern: '0.1.2.4.5.4.2.1.' }, strings: { vol: 0.025, octave: 0, low: 0.6 },
  bell: { vol: 0.03, octave: 1, pattern: '4.......5.......', bars: 'x.x.x.x.x.x.x.x.' },
  lead: { vol: 0.045, octave: 1, voice: 'whistle', density: 0.35, rest: 2, bars: SECOND },
  drone: { vol: 0.03, octave: -1 },
  drums: { vol: 0.035, frame: 'x.......x.......', bars: SECOND } } });
const DUNGEON_KIND = {
  sandscar_den: 'dungeon_den', mirewater_grotto: 'dungeon_grotto', slagborn_delve: 'dungeon_forge', sandscar_hold: 'dungeon_forge',
  colonnade_undercroft: 'dungeon_crypt', tombcutter_dig: 'dungeon_crypt', buried_stair: 'dungeon_crypt', leaning_grotto: 'dungeon_grotto',
  broken_grotto: 'dungeon_grotto', long_grotto: 'dungeon_grotto', split_stair: 'dungeon_crypt', twin_grotto: 'dungeon_crypt', red_delve: 'dungeon_forge',
};
const dungeons = {};
for (const id of Object.keys(D.dungeons)) if (!D.dungeons[id].raid) dungeons[id] = DUNGEON_KIND[id] || 'dungeon_crypt';
// each piece's loudness, evened out (measured by rendering each one: out in the land and in town about the same, danger a
// little under, a fight and the bosses over; none near clipping)
const GAINS = {"dig_country": 1.34, "dig_country_town": 1.75, "dig_country_danger": 1.16, "dig_country_combat": 1.18, "hollow_vale": 1.25, "hollow_vale_town": 1.87, "hollow_vale_danger": 1.19, "hollow_vale_combat": 1.16, "reedmere": 1.25, "reedmere_town": 1.84, "reedmere_danger": 1.13, "reedmere_combat": 1.1, "thornwood": 1.51, "thornwood_town": 2.03, "thornwood_danger": 1.26, "thornwood_combat": 1.17, "ochre_wastes": 1.2, "ochre_wastes_town": 1.91, "ochre_wastes_danger": 1.27, "ochre_wastes_combat": 1.16, "greyspine": 1.46, "greyspine_town": 1.87, "greyspine_danger": 1.22, "greyspine_combat": 1.15, "drowned_coast": 1.4, "drowned_coast_town": 1.8, "drowned_coast_danger": 1.15, "drowned_coast_combat": 1.15, "bellkite_crags": 1.52, "bellkite_crags_town": 1.88, "bellkite_crags_danger": 1.26, "bellkite_crags_combat": 1.24, "sunken_sands": 1.3, "sunken_sands_town": 1.76, "sunken_sands_danger": 1.19, "sunken_sands_combat": 1.1, "the_greening": 1.48, "the_greening_town": 1.77, "the_greening_danger": 1.29, "the_greening_combat": 1.13, "ashen_marches": 1.5, "ashen_marches_town": 1.79, "ashen_marches_danger": 1.25, "ashen_marches_combat": 1.24, "shattered_reach": 1.13, "shattered_reach_town": 2.09, "shattered_reach_danger": 1.2, "shattered_reach_combat": 1.21, "menu": 1.56, "boss": 0.98, "boss_world": 1.09, "raid": 1.28, "shade": 1.09, "dungeon_den": 1.44, "dungeon_crypt": 1.4, "dungeon_forge": 1.1, "dungeon_grotto": 1.48, "trial": 1.1};
for (const [k, v] of Object.entries(GAINS)) if (themes[k]) themes[k].gain = v;
// (the old names, for anything that asks for them: the start's pieces)
themes.home = themes.dig_country; themes.town = themes.dig_country_town; themes.danger = themes.dig_country_danger;
themes.combat = themes.dig_country_combat; themes.dungeon = themes.dungeon_crypt;

D.music = {
  version: 2, modes: MODES, themes, regions, dungeons,
  areas: Object.fromEntries(Object.keys(R).map((k) => [k, k]).concat([['home', 'dig_country']])),
  fade: { in: 2.5, out: 3, fight_after: 6, danger_after: 8 },
  danger: { above: 3, heart: 0.55, camp: 35, event: 90, kinds: ['bandit_hold', 'hound_run', 'mire', 'ruins'] },
  _: "Round 35 (owner: \"use different music for danger or normal areas dungeons. give big areas individual audios. Think lotr meets pirates of the caraibean\"; \"in combat music too\"): each region's theme arranged four ways (regions[id]: explore, town, danger, combat); dungeons by kind (dungeons[id]); boss (a dungeon's or the raid's), boss_world (a great beast in the land), raid, shade, menu. danger: ground whose lowest level is `above` over yours, the inner `heart` of a hostile territory, `camp` m of a bandit camp, `event` m of a road event.",
};
say(`${Object.keys(themes).length} pieces: ${Object.keys(R).length} regions x 4, ${Object.keys(themes).filter((k) => k.startsWith('dungeon_')).length} dungeons, menu, boss, boss_world, raid, shade`);
fs.writeFileSync(FILE, JSON.stringify(D));
say('done');
