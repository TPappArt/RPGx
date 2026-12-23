// Round 46 (owner, 2026-12-23: a list after playing): dungeons from level 6 (the two lowest a little higher to match), quests
// that send you into one know it; Execute only for a weakened foe, and not every few seconds; each path's own first skill at
// level 3, not from the start; what the Riftborn leaves you (and the lesson in wearing it); shorter words in the first fight;
// the path cards' words. New words are proposed.
// Run after r45.js. Safe to run again (it sets, never adds twice).   node tools/web_preview/content/r46.js
'use strict';
const fs = require('fs');
const path = require('path');
const DFILE = path.resolve(__dirname, '..', 'combat_data.json');
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));

// ---- what opens when: 2 gathering, 3 your first skill, 4 cooking, 5 building, 6 dungeons
const U = D.unlocks = D.unlocks.filter((u) => u.id !== 'skill'), by = (id) => U.find((u) => u.id === id);
by('build').level = 5;
Object.assign(by('dungeon'), { level: 6, text: 'Dungeon ways in open to you now: the Sandscar Den first (levels 6 to 7), in the cliff north of the ruin hill. Your map shows them all.' });
U.push({ id: 'skill', level: 3, icon: 'mount', title: 'Your first skill', text: 'Your path\'s first skill is on the first free button.', spot: ['#abil-row .sp-btn:not(.empty)', '#t-abil .tbtn:not(.locked)'], paths: {
  melee: { title: 'Shoulder Charge', text: 'Crash into a foe: it wears its guard down (the gold bar) more than any blow. Broken, a foe stands open and takes a third more.' },
  ranged: { title: 'Heel Shot', text: 'A shot at the heels: it wears a foe\'s guard down (the gold bar) more than any arrow. Broken, a foe stands open and takes a third more.' },
  magic: { title: 'Force Push', text: 'A wall of air: it throws a foe back and wears its guard down (the gold bar). Broken, a foe stands open and takes a third more.' } } });
U.sort((a, b) => a.level - b.level);

// ---- the two lowest dungeons, a little higher
const raise = (id, levels, rooms) => {
  const G = D.dungeons[id]; G.levels = levels;
  for (const r of G.rooms) if (rooms[r.id]) r.level = rooms[r.id];
  for (const ln of G.loners || []) ln.level = Math.max(levels[0], G.rooms[ln.room].level || levels[0]);        // (the ones on their own in the tunnels)
  const p = D.world.places.find((x) => x.id === id); if (p) p.levels = levels.slice();
};
raise('sandscar_den', [6, 7], { a1: 6, a2: 6, a3: 6, a4: 7, a5: 7, chief: 7, lair: 7 });
raise('tombcutter_dig', [7, 9], { c1: 7, c2: 8, c3: 8, c4: 9, chief: 9, lair: 9 });

// ---- Execute: only a foe at a fifth of its health or less (an elite: an eighth), and not again for a while
Object.assign(D.weight, { stagger_at: 0.2, stagger_elite: 0.12, stagger_always: 0.08, finish_every: 12,
  stagger_note: 'Round 46: a broken guard no longer staggers (nobody is executed at full health): it stands open. finish_every: s between two executions.' });
Object.assign(D.guard, { open_small: 3, stun_small: 1.1 });

// ---- the first fight: few words
const X = D.opening.disaster;
Object.assign(X.say, { hounds: 'Defend Oswin and Lissa! Click to strike.', hounds_touch: 'Defend Oswin and Lissa! Tap ATTACK.', wave: 'Wave {n} of {of}', breath: 'More are coming.',
  down: '{name} is down! Stand close.', both: 'Both down! The wave comes again.' });
delete X.say.parry; delete X.say.parry_touch;
// what the Riftborn leaves: your path's own weapon, better than the one you hold; you put it on there and then
X.prize = { melee: { id: 'sword', r: 'green', s: { str: 2 } }, ranged: { id: 'bow', r: 'green', s: { agi: 2 } }, magic: { id: 'wand', r: 'green', s: { int: 2 } }, coins: 20 };
D.loot.r46_none = { coins: [0, 0], items: [] };
D.bosses.o40_riftborn.loot = 'r46_none';
Object.assign(D.teach, {
  loot_bag: { title: 'It dropped something', text: 'The Riftborn left you a better weapon: {item}. It is in your bag.', desk: 'Press [I] to open your bag', touch: 'Tap your portrait to open your bag' },
  loot_wear: { title: 'Take it up', text: '{item}: {stats}. Better gear is how you grow stronger.', desk: 'Click it to put it in your hand', touch: 'Tap it, then tap it again to put it in your hand', after: 'In your hand. Look in your bag whenever something drops.' },
});

// ---- the paths' words
const P = D.talents.classes;
Object.assign(P.melee, { line: 'Stand in front. Stay there.', about: 'Heavy blows up close, in iron and steel. The easiest to keep alive.', bars: { Armour: 5, Reach: 1, Speed: 2 } });
Object.assign(P.ranged, { line: 'Never where they are looking.', about: 'Arrows and bolts from far off, in leather and mail. Keep your distance.', bars: { Armour: 3, Reach: 5, Speed: 4 } });
Object.assign(P.magic, { line: 'Bend the storm. Mind the blades.', about: 'Fast sparks and great spells, in cloth and leather. Hits hard, falls easily.', bars: { Armour: 2, Reach: 4, Speed: 5 } });
fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`r46: opens ${U.map((u) => `${u.id} ${u.level}`).join(', ')}`);
