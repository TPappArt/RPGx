// Round 41 (owner, 2026-12-14: "I want to make a video intro similar to darkest dungeon. also the starting event boss
// is hard to beat for a complete new player without a tutorial. so first attack from the boss, freeze time and tel user
// to use parry because damage. same way when a new thing unlocks freze time and show that. would be good everything to
// be grayscale except wht you need to do. the finisher button looks a bit crap. write execute instead and use a nice
// icon. add some more sound design throughout"): the data, in combat_data.json.
//
//   intro      the narrated opening before a new game: shots of the world, the narrator's lines (their sound in
//              data/voice41.json, made by art/make_voice41.py), the title
//   narrator   the same voice at big moments in play (a parry, a boss down, knocked out, a rift...), now and then
//   teach      moments where time stops, the world goes grey but for what you need, and a line says what to do
// Proposed (not canon until the owner says so): the narrator is nobody in particular, an old frontier voice; nothing
// said tells more than a player knows by then (wonder, then unease: the world overview's order).
// Run after r40.js. Safe to run again.
//   node tools/web_preview/content/r41.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const DFILE = path.join(HERE, 'combat_data.json');
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));

// ------------------------------------------------------------------ the intro
// Each beat: a line (its id; its sound is voice41[id]) over a shot (a camera move from `from` to `to`, each
// [x, height over the ground, z, look x, look height, look z]); `pad` s after the line. `look`: the shot's light
// ('dawn', 'day', 'dusk', 'night', 'rift'). `props`: what stands in it for the shot (the rift, the wagon).
D.intro = {
  title: 'Wakelands',
  skip: 'Skip',
  lines: {
    i1: 'They say the frontier was empty when the first carts came up the high road.',
    i2: 'Green hills. Clean water. Land for anyone with an axe, and the nerve to use it.',
    i3: 'So we came. We built our towns, and we dug our wells.',
    i4: 'And when the wells came up full of carved stone... we kept digging.',
    i5: 'Under the hills, there are streets. Under the streets, more streets. Doors older than any kingdom.',
    i6: 'And behind some of those doors... something is sleeping.',
    i7: 'Lately, the ground hums at night. The old folk in the river towns say it is only the earth, settling.',
    i8: 'They are wrong.',
    i9: 'You came up the high road with a carter, his niece, and a load of lamp oil. You thought you were looking for work.',
    i10: 'The frontier... was looking for you.',
  },
  // (round 41b, owner: "Use mostly closeups of the scenes": close and low, a slow push or slide; heights over the ground)
  beats: [
    { line: 'i1', look: 'dawn', lead: 1.3, pad: 1.2, shot: { from: [40, 0.7, -158, 46, 1.1, -168], to: [43, 0.65, -160, 49, 1.1, -170] } },
    { line: 'i2', look: 'day', shot: { from: [216, 0.7, -87, 219, 0.2, -77], to: [219.5, 0.65, -87, 222.5, 0.2, -77] } },
    { line: 'i3', look: 'day', shot: { from: [-148.5, 1.7, 216.5, -154.5, 0.8, 212.2], to: [-149.8, 1.5, 215.2, -154.8, 0.7, 211.8] } },
    { line: 'i4', look: 'dusk', shot: { from: [106.3, 0.6, -186, 110.7, 2.6, -190.2], to: [107.3, 0.5, -187, 110.7, 2.9, -190.2] } },
    { line: 'i5', look: 'dusk', shot: { from: [121.8, 1.7, 373, 121.8, 1.5, 383], to: [121.8, 1.6, 379, 121.8, 1.4, 389] } },
    { line: 'i6', look: 'night', pad: 1.4, shot: { from: [666.4, 1.7, 503.2, 673.4, 1.4, 495.9], to: [668.4, 1.6, 501.1, 673.4, 1.3, 495.9] } },
    { line: 'i7', look: 'night', shot: { from: [192.6, 1.75, -110.6, 191, 1.65, -110], to: [192.2, 1.75, -110.45, 191, 1.65, -110] } },
    { line: 'i8', look: 'rift', boom: 1, lead: 1.2, pad: 1.6, shot: { from: [502.3, 2, -49.2, 506.27, 3, -51.71], to: [503.6, 2.2, -50, 506.27, 3.1, -51.71] },
      props: [{ kind: 'rift', at: [506.27, 0, -51.71], lift: 3, scale: 1.8 }] },
    { line: 'i9', look: 'dawn', shot: { from: [493.6, 1.7, -46.6, 498, 1.3, -45.8], to: [494.6, 1.6, -46.3, 498, 1.3, -45.8] },
      props: [{ kind: 'wagon', at: [499.12, 0, -45.61], yaw: 0.27 }] },
    { line: 'i10', lead: 0.8, pad: 1.4 },
  ],
};
// Oswin and Lissa by the wagon in the last shot (where the disaster puts them), half turned to the camera
{
  const Z = D.opening && D.opening.disaster, b = D.intro.beats[8];
  if (Z) b.props.push({ kind: 'person', id: 'event_o41_oswin', base: 'human_male', at: Z.oswin, yaw: -1.0, wear: { chest: 'leather', boots: 'leather' } },
    { kind: 'person', id: 'event_o41_lissa', base: 'human_female', at: Z.lissa, yaw: -2.0, wear: { chest: 'cloth', boots: 'leather' } });
}

// ------------------------------------------------------------------ time stops to teach
// title, text ({name}, {move}, {damage}, {health} filled in), what to press with a keyboard (`desk`: [E] shows as a
// key) and on a phone (`touch`), a line after (`after`). Unlocks (round 39's `unlocks`) get `spot`: what to show.
D.teach = {
  rocks: { title: 'Falling rocks!', text: 'The ground is breaking up. Rocks come down where a ring shows: {damage} of your {health} health each.',
    desk: 'Get out of the ring: move with [W] [A] [S] [D], or dash with [Q]', touch: 'Get out of the ring: move with the stick, or tap DASH',
    after: 'Out of the ring: falling rocks only hit what is inside it.' },
  parry: { title: 'Parry it!', text: '{name} is about to strike: {damage} damage, of your {health} health. The gold star over it says when.',
    desk: 'Press [E] (or right-click) now, and the blow does nothing', touch: 'Tap PARRY now, and the blow does nothing',
    after: 'Parried! It reels: hit back now, your next blow does double.' },
  dodge: { title: 'Get out!', text: '{move}: {damage} damage, and this one cannot be parried. Get out of the ring before it lands.',
    desk: 'Move with [W] [A] [S] [D], or dash with [Q]', touch: 'Move with the stick, or tap DASH' },
};
const SPOT = { gather: ['#me-face'], dungeon: ['#map-btn', '.minimap'], cook: ['#me-face'], build: ['#build-btn'], trial: ['#map-btn'], heroic: ['#map-btn'] };
for (const u of D.unlocks || []) { if (SPOT[u.id]) u.spot = SPOT[u.id]; else delete u.spot; }

// (the Riftborn's ground: wider, so it comes out for you anywhere on the shoulder)
{ const wb = D.world.world_bosses.find((b) => b.id === 'o40_riftborn'); if (wb) wb.r = 18; }

// ------------------------------------------------------------------ the narrator in play
// key: { lines, once (only the first time in a save), chance (0..1 each time it could) }; `gap` s at least between
// any two lines.
D.narrator = {
  gap: 25,
  keys: {
    quake:        { once: true, lines: { n_quake: 'And so it begins: not with a war cry, but with a hum.' } },
    first_parry:  { once: true, lines: { n_parry: 'Steel meets steel, and the blow is turned aside. Remember that.' } },
    riftborn:     { once: true, lines: { n_riftborn: 'It comes apart like smoke. And whoever sent it, will send more.' } },
    knocked_out:  { chance: 0.8, lines: { n_down1: 'Down, but not done. The frontier is patient. Be more patient.', n_down2: 'Get up. The dead dig no more.' } },
    low_health:   { chance: 0.35, lines: { n_low1: 'Careful. One more blow, and the frontier keeps you.', n_low2: 'You are bleeding. Mind the next swing.' } },
    level_up:     { chance: 0.4, lines: { n_level1: 'Stronger. Not yet strong enough.', n_level2: 'Every scar a lesson. Every lesson, a little more time.' } },
    rift_open:    { chance: 1, lines: { n_rift_open: 'Another wound in the world. Someone will have to close it.' } },
    rift_closed:  { chance: 1, lines: { n_rift_closed: 'The wound closes. In time, the grass will forget.' } },
    dungeon:      { chance: 0.5, lines: { n_deep1: 'Down into the dark, where the old stone remembers.', n_deep2: 'Mind your light. Down here, it is the only friend you have.' } },
    boss:         { chance: 0.6, lines: { n_boss1: 'Something old, and angry. Watch it closely: every blow is announced, if you know how to look.' } },
    town_saved:   { chance: 1, lines: { n_town: 'Banners and lanterns. Let them have their night.' } },
    execute:      { once: true, lines: { n_execute: 'Finish it. Cleanly.' } },
  },
};

fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`r41: the intro (${Object.keys(D.intro.lines).length} lines), the narrator (${Object.values(D.narrator.keys).reduce((n, k) => n + Object.keys(k.lines).length, 0)} lines)`);
