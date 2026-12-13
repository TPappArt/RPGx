// Round 39 (owner, 2026-12-13: "add the parry too", "add fall damagr", "unlock things over time too"): the numbers,
// in combat_data.json.
//   parry    combat.js parry(): the window, the wait after a miss, how long a foe reels, the riposte, the bar
//   fall     app.js: how far you can drop unhurt, how much each metre more takes; being knocked out: the healer's fee,
//            the wear on your armour
//   unlocks  app.js: what opens at which level (or with which quest), and the banner that says so
// Safe to run again.   node tools/web_preview/content/r39.js
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(path.resolve(__dirname, '..'), 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));

D.parry = {
  window: 0.35,          // s you are parrying after the press (times the difficulty's warning: a little shorter on Hard)
  cue: 0.35,             // s before a blow lands that the gold star shows over the foe
  cooldown: 0.75,        // s before you can try again after a parry that caught nothing (a good one: at once)
  stun: 1.2,             // s a parried foe reels
  boss_stun: 0.8,        // ... a boss
  knock: 2.5,            // m/s it is pushed back
  riposte: 2,            // your next hit after a parry does this many times
  riposte_time: 3,       // ... if it lands within this many seconds
  fill: 25,              // your path's bar (Fury, Focus, Arcana)
  reflect: 1.5,          // a shot parried flies back at its shooter this many times as hard
};

D.fall = {
  safe: 6,               // m you can drop unhurt
  per_m: 0.07,           // share of your health each metre past that takes (so ~20 m: all of it)
  // knocked out: the healer who gets you up takes a fee; your meals are gone
  fee: 0.05,             // of the coins you carry
  fee_cap_per_level: 40, // at most this many coins a level of yours (the wear: durability.death, since round 28)
};

// Owner, 2026-12-13: "unlock things over time too". Each opens at a level (or with a quest: a world-state flag
// `unlock:<id>`), with a banner that says what and how; `gives` lands in your bag then (a new game holds these back:
// start.held_back). A save already past a level keeps what it has.
D.unlocks = [
  { id: 'gather', level: 2, icon: 'gather', title: 'Gathering', gives: ['wood_axe', 'pickaxe'],
    text: 'A Wood Axe and a Pickaxe are in your materials bag. Stand by a tree or a rock and press G (the middle button on a phone) to fell or mine it.' },
  { id: 'dungeon', level: 3, icon: 'dungeon', title: 'Dungeons',
    text: 'Dungeon ways in open to you now: the Sandscar Den first (levels 3 to 5). Your map shows where they are.' },
  { id: 'cook', level: 4, icon: 'cook', title: 'Cooking',
    text: 'Cook meat, grain and cabbages at any fire: stand by it and click them in your bag. One meal of each kind works at once.' },
  { id: 'build', level: 6, icon: 'build', title: 'Building', gives: ['builders_hammer'],
    text: 'A Builder\'s Hammer is in your materials bag. Press B (the hammer on a phone) to build walls, doors and roofs; a bed makes a home.' },
  { id: 'trial', level: 10, icon: 'trial', title: 'Rift Trials',
    text: 'The rift gates in Millford, Tidemark and Brightwater wake for you: five waves against the clock, for coins and gear.' },
  { id: 'mount', level: 20, icon: 'mount', title: 'Mounts',
    text: 'A toolseller sells you a mount now. Run a few steps out of a fight and you are up on it.' },
  { id: 'heroic', level: 25, icon: 'heroic', title: 'Heroic dungeons',
    text: 'With gear good enough for a dungeon\'s top level, press Y at its way in: everything inside is tougher, and so is what it drops.' },
];
D.start.held_back = ['builders_hammer', 'wood_axe', 'pickaxe'];

fs.writeFileSync(FILE, JSON.stringify(D));
console.log('r39: the parry, falls, unlocks');
