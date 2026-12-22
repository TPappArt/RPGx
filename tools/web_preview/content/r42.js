// Round 42 (owner, 2026-12-22: "Build a better looking world and characters. we still need to look low poly for models but
// improve the look of the world, the characters. i want you to make the questlines more interactive and with a better
// player experience. fix the combat loop too"): the data, in combat_data.json. (The look is all in app.js.)
//
//   combo, guard, breakers   the fight: your own swings in threes, a foe's guard, a guard breaker from level 1
//   quests: goal.clues       places you are sent to see have three things to look at
//           goal.leader      the last of a "defeat" quest is whoever leads them
//   deals                    ask for more, or do it for nothing
// The clues follow the world overview's order (wonder, then unease): what is there to see, never what it is.
// Run after r41.js. Safe to run again.
//   node tools/web_preview/content/r42.js
'use strict';
const fs = require('fs');
const path = require('path');
const DFILE = path.resolve(__dirname, '..', 'combat_data.json');
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));

// damage and speed of your own swings (rate: of the weapon's interval; buffer: a press this early still counts; window:
// s after a swing the next still follows on; step_in: m it closes); sweep: the third blow on the others in front of you;
// at_once: how many of a crowd may be mid-swing at you
D.combo = { damage: [1, 1.1, 1.6], rate: 0.72, window: 0.75, buffer: 0.45, step_in: 2.6, sweep: 0.6, at_once: 2 };
// how much guard each has; what each blow takes; `rest` s left alone it comes back, `back` % a second; open: how much more
// everything does while it is broken
D.guard = { foe: 80, elite: 190, boss: 420, wear: { auto: 9, strike: 14, heavy: 30, ability: 26, riposte: 30, parry: 40 },
  rest: 4, back: 8, open: 1.35, open_time: 4, stun: 2, again: 8 };
D.breakers = { melee: 'r42_shoulder', ranged: 'r42_heelshot', magic: 'r42_force' };
Object.assign(D.specials, {
  r42_shoulder: { name: 'Shoulder Charge', impl: 'strike', cooldown: 7, needs_target: true, duration: 0.45, params: { multiplier: 0.9, hit_at: 0.22, knockback: 1.6, reach_bonus: 0.6, breaker: 48, fx: 'steel' }, upgraded: {},
    text: 'Throw your weight at a foe: 90%, and it wears its guard down more than any other blow.' },
  r42_heelshot: { name: 'Heel Shot', impl: 'strike', cooldown: 7, needs_target: true, duration: 0.45, params: { multiplier: 1.1, hit_at: 0.25, knockback: 1.2, breaker: 42, fx: 'steel' }, upgraded: {},
    text: 'A shot at the footing: 110%, and it wears a foe\'s guard down more than any other shot.' },
  r42_force: { name: 'Force Push', impl: 'strike', cooldown: 7, needs_target: true, duration: 0.45, params: { multiplier: 1.0, hit_at: 0.25, knockback: 2.6, breaker: 42, fx: 'frost' }, upgraded: {},
    text: 'A wall of air: 100%, shoves a foe back and wears its guard down more than any other spell.' },
});
D.weight.stagger_note = 'Round 42: a broken guard staggers an ordinary foe too (guard).';

D.deals = {
  from: 12,                                             // coins a job must pay to be worth talking about
  more: { coins: 0.25, morale: -3, say: ['Hm. You drive a bargain. Fine.', 'So it is coin with you. All right, then.', 'That is most of what I have. Take it.'] },
  free: { coins: -1, morale: 4, say: ['For nothing? People will hear of this.', 'You mean that? Then thank you, truly.', 'There are not many left who say that out here.'] },
};

const CLUES = {
  ruin_hill: ['Look round the ruin hill', [
    ['The arch', 'You lay a hand on the arch. The stone is warm, in this wind, and it hums: one low note, more in your bones than your ears.'],
    ['The trench', 'The diggers\' trench ends in stairs that no digger cut. The edges are as sharp as the day they were made.'],
    ['The flowers', 'Flowers push out of the trench wall in a neat row, blue, with six petals. You have never seen their like.']]],
  hollow_city: ['Look round the Hollow City', [
    ['A doorstep', 'A doorstep, worn by nobody. Clean stone under the turf, not a crack in it.'],
    ['The gutter', 'A gutter runs down the street. There has been no rain, but there is water in it, and it is running uphill.'],
    ['A wall', 'You put your ear to a wall. The same note as the arch on the hill, very far down.']]],
  drowned_shrine: ['Look round the Drowned Shrine', [
    ['The carvings', 'Roads and rings, cut in the stone. You know them: the disc has the same.'],
    ['The waterline', 'The water has left lines on the wall like the rings of a tree. The newest is the highest. It is a day old.'],
    ['Pry marks', 'Fresh scars, and a dropped crowbar. Somebody has been taking the walls away, one stone at a time.']]],
  cap26_sea_gate: ['Look round the Sea Gate', [
    ['The pillar', 'Salt has eaten everything out here but this. It hums when the tide touches it.'],
    ['The tide', 'The tide should be going out. Around the gate it stands still, flat as glass.'],
    ['A wreckers\' rope', 'Rope and hooks, still wet. They have been trying to pull the gate open.']]],
  fr_bellkite_crags_ancient_site_1: ['Look round the old stones of the Crags', [
    ['A hanging stone', 'A stone the size of a cart rings like a bell when you tap it. All the others answer.'],
    ['The tracks', 'Deep prints, square at the heel. Nothing with feet made these; something with edges did.'],
    ['The cairn', 'A climbers\' cairn, taken apart and laid out again in a perfect circle.']]],
  sunken_colonnade: ['Look round the Sunken Colonnade', [
    ['The columns', 'Every column is the same, to a hair. You measure two with your belt to be sure.'],
    ['The steps', 'Steps go down under the sand to a door. The sand will not settle on them.'],
    ['A camp', 'Cold ashes, picks, a good tent. Whoever was here means to come back.']]],
  fr_sunken_sands_ancient_site_1: ['Look round the waking halls', [
    ['An open door', 'The door stands open. It was opened from the inside.'],
    ['Footprints', 'Bare feet, long and narrow, walking out of the hall and stopping, as if to look at the sky.'],
    ['A lamp', 'A lamp with no oil and no flame. It lights as your shadow falls on it.']]],
  fr_ashen_marches_ancient_site_1: ['Look round the black stone', [
    ['The stone', 'It is cold, and it takes the warmth out of your hand. For a moment you are very angry, about nothing.'],
    ['The offerings', 'Bread, a child\'s shoe, a wedding ring. People have been bringing it things.'],
    ['The ground', 'Nothing grows for thirty paces. The line where the grass stops is as straight as a rule.']]],
  fr_the_greening_ancient_site_1: ['Look round the White Stair', [
    ['The stair', 'White steps going up to nothing. They are warm, like a bench somebody has just left.'],
    ['The stars', 'Points of silver let into the stone. It is the sky, but not the one you know: every star a little out of place.'],
    ['A seat', 'A single seat, facing the stars. Someone sat here a very long time.']]],
};
let clued = 0;
for (const q of Object.values(D.quests)) {
  if (q.goal.kind !== 'reach') continue;
  const C = CLUES[q.goal.place];
  if (!C) continue;
  q.goal.clues = C[1].map(([name, text]) => ({ name, text }));
  q.goal.count = C[1].length;
  q.goal.label = C[0];
  clued++;
}

const FIRST = { mossback: ['Old Rootback', 'Grandmother Moss', 'Stonewide'], thornhound: ['Longtooth', 'Grey Bristle', 'The Limping One'], craghorn: ['Splithorn', 'Broken Crown', 'Old Thunderhead'], sporeback: ['The Great Cap', 'Pale Mother', 'Drifting Hob'] };
const LEADERS = { sandscar: ['Vask the Knife', 'Red Tamsin', 'Oru Halfhand'], mirewater: ['Nettle Corran', 'Eel-Eye Dov', 'Marta Undertow'], slagborn: ['Gorrim Ashfist', 'Hild the Hammer', 'Black Bram'], tombcutter: ['Jossa Pick', 'The Lampman', 'Creed Hollis'], riftsworn: ['Ser Vael the Turned', 'The Hollow Captain', 'Isk Nightsworn'] };
const TITLES = ['the Scarred', 'the Eldest', 'the Unbowed', 'the Pale', 'the Loud', 'the Last'];
let led = 0, n = 0;
for (const [id, q] of Object.entries(D.quests)) {
  delete q.goal.leader;
  if (q.goal.kind !== 'defeat' || q.goal.count < 3 || /calmed/.test(q.goal.label || '')) continue;
  const list = q.goal.faction ? LEADERS[q.goal.faction] : FIRST[q.goal.species];
  const who = (D.wildlife && D.wildlife[q.goal.species]) || D.enemies[q.goal.species] || {};
  q.goal.leader = id === 'thinning_the_pack' ? 'Longtooth' : list ? list[n % list.length] : `${who.name || 'The Leader'} ${TITLES[n % TITLES.length]}`;
  n++; led++;
}
if (D.opening && D.opening.disaster) {
  const S = D.opening.disaster.say;
  S.hounds = 'Thornhounds come through it, wrong somehow, lit from inside. Click to strike: three in a row, and the third hits hardest.';
  S.hounds_touch = 'Thornhounds come through it, wrong somehow, lit from inside. Tap ATTACK: three in a row, and the third hits hardest.';
}
fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`r42: the combo and the guard; ${clued} places with clues; ${led} leaders`);
