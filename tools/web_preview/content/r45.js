// Round 45 (owner, 2026-12-23: "make the intro much quicker first person, introduces you faster to everything. add a bit of
// saturation to the intro, very dark"): the intro again, seen through your own eyes and walking: eight short beats (about
// half a minute; it was about a minute and a half), still dark, with more colour. All lines are proposed.
// Beats as in r41.js, and: `walk` (you walk: an even pace, your steps in the picture), `hand` ('torch' or 'sword' in it),
// `dur` (at least so long), props of kind 'beast' (`species`, from `at` to `to`, over the shot).
// Run after r44.js (and art/make_voice41.py after it, for the voice). Safe to run again.  node tools/web_preview/content/r45.js
'use strict';
const fs = require('fs');
const path = require('path');
const DFILE = path.resolve(__dirname, '..', 'combat_data.json');
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const I = D.intro, X = D.opening.disaster;
I.lines = {
  i1: 'They said the frontier was empty.',
  i2: 'So we built towns. We dug wells.',
  i3: 'The wells came up full of carved stone.',
  i4: 'There are streets down there. And doors.',
  i5: 'Behind the doors, something is stirring.',
  i6: 'It has found a way up.',
  i7: 'You only came here looking for work.',
  i8: 'Hold on to something.',
};
const person = (id, base, at, yaw, chest) => ({ kind: 'person', id, base, at, yaw, wear: { chest, boots: 'leather' } });
I.beats = [
  { line: 'i1', look: 'dawn', walk: true, shot: { from: [38, 1.65, -152, 46, 1.4, -168], to: [41.5, 1.65, -159, 49.5, 1.4, -175] },
    props: [{ kind: 'beast', species: 'mossback', state: 'walk', at: [48.5, 0, -165], to: [46.6, 0, -166.6] },
      { kind: 'beast', species: 'craghorn', state: 'walk', at: [40.5, 0, -169.5], to: [43.4, 0, -171] }, { kind: 'beast', species: 'craghorn', state: 'walk', at: [43.4, 0, -174], to: [46, 0, -175.5] }] },
  { line: 'i2', look: 'day', walk: true, shot: { from: [214, 1.65, -91, 204, 1.7, -107], to: [209.5, 1.65, -98, 199.5, 1.7, -114] } },
  { line: 'i3', look: 'dusk', walk: true, hand: 'torch', shot: { from: [103.5, 1.65, -183, 110.7, 1.9, -190.2], to: [106.8, 1.65, -186.3, 110.7, 2.4, -190.2] } },
  { line: 'i4', look: 'dusk', walk: true, hand: 'torch', shot: { from: [121.8, 1.65, 370, 121.8, 1.5, 383], to: [121.8, 1.65, 379, 121.8, 1.5, 392] } },
  { line: 'i5', look: 'night', walk: true, hand: 'torch', shot: { from: [665, 1.65, 504.6, 673.4, 1.4, 495.9], to: [669, 1.65, 500.5, 673.4, 1.3, 495.9] } },
  { line: 'i6', look: 'rift', boom: 1, hand: 'sword', dur: 2.9, shot: { from: [497.4, 1.65, -48.8, 506.27, 2.3, -51.71], to: [496.6, 1.6, -48.5, 503.5, 1.2, -50.9] },
    props: [{ kind: 'rift', at: X.rift, lift: 3, scale: 1.8 }, { kind: 'beast', species: 'thornhound', at: [506.6, 0, -51.4], to: [499.2, 0, -49.4] },
      { kind: 'beast', species: 'thornhound', at: [508, 0, -53.6], to: [502, 0, -51.6] }] },
  { line: 'i7', look: 'dawn', walk: true, shot: { from: [491.6, 1.65, -48.2, 498, 1.3, -46.6], to: [494.4, 1.65, -47.8, 498, 1.3, -46.4] },
    props: [{ kind: 'wagon', at: X.wagon.at, yaw: X.wagon.yaw }, person('event_o41_oswin', 'human_male', X.oswin, -1.4, 'leather'), person('event_o41_lissa', 'human_female', X.lissa, -1.9, 'cloth')] },
  { line: 'i8', lead: 0.2, pad: -0.2 },
];
// and the words before you stand up: three short ones, quickly
X.lines = [
  'Three days up the high road with Oswin Tarry, his niece Lissa, and a load of lamp oil.',
  'At the top of the pass, Oswin stops to rest the mules. Lissa hums a river song.',
  'Then the hill begins to hum back.',
];
X.pace = 0.8;                 // s between them
X.calm = 2.5;                 // s of quiet before the ground moves (it was 4)
D.opening.lines[0] = X.lines[0];
fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`r45: the intro: ${I.beats.length} beats, ${Object.values(I.lines).join(' ').split(' ').length} words`);
