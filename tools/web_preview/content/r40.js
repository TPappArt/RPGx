// Round 40 (owner, 2026-12-13: "Lets makr it start in the middle of a disaster like you mentioned" and "Add a world that
// chamges visibly"): the data, in combat_data.json.
//
//   opening.disaster  a new game opens up on the beacon's shoulder, by the wagon, as the ground breaks: falling rocks to
//                     get clear of, the wagon going over the edge, a rift tearing open, rift-touched thornhounds, and the
//                     first boss (the Riftborn, a world boss of its own, `opening`) by the rift. When it falls the rift
//                     folds shut (a scar stays) and the beacon is the first quest. A flat shoulder (a pad, `o40`) for it.
//   world.scars       rifts that tear open across the land as the main story goes on (and sooner when morale falls):
//                     one in each region, guarded by the riftsworn; beat the guards and it folds shut, the ground heals
//   mood              how the sky and the light turn as the story darkens and morale falls (and brighten as it rises)
// Proposed lore: nobody on the frontier knows what the rifts are; something without a shape looks through them.
// Run after opening25.js, round23.js, castles24.js, r36.js. Safe to run again (it takes out what it added: o40_*).
//   node tools/web_preview/content/r40.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const r2 = (v) => Math.round(v * 100) / 100;
const ours = (id) => typeof id === 'string' && id.startsWith('o40_');

// ------------------------------------------------------------------ take out what an earlier run added
D.world.frontier.pads = D.world.frontier.pads.filter((p) => !(p.length > 5 && p[5] === 'o40'));
D.world.world_bosses = D.world.world_bosses.filter((b) => !ours(b.id));
for (const k of Object.keys(D.bosses)) if (ours(k)) delete D.bosses[k];
for (const k of Object.keys(D.enemies)) if (ours(k)) delete D.enemies[k];
delete D.world.scars;
if (D.opening) delete D.opening.disaster;

// ------------------------------------------------------------------ the disaster: on the beacon's shoulder
let land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const B = [478, -44];                                     // the beacon (opening25.js)
const C = [500, -50];                                     // the shoulder east of it: near flat (about a metre over 10 m)
const yC = land.groundY(C[0], C[1]);
D.world.frontier.pads.push([C[0], C[1], 11, r2(yC), 6, 'o40']);
land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const gy = (x, z) => land.groundY(x, z);
const toB = Math.atan2(B[0] - C[0], B[1] - C[1]);         // west, toward the beacon and the drop to the wreck
const along = (p, a, d) => [p[0] + Math.sin(a) * d, p[1] + Math.cos(a) * d];
const P3 = (p) => [r2(p[0]), r2(gy(p[0], p[1])), r2(p[1])];
const START = along(C, toB, 5.5), RIFT = along(C, toB + Math.PI, 6.5);
const WAGON = along(along(C, toB, 2.0), toB + Math.PI / 2, 4.0);
const EDGE = along(B, toB + 0.25, 14);                     // where the wagon goes over (down toward the wreck)
const OSWIN = along(WAGON, toB - Math.PI / 2, 2.2), LISSA = along(WAGON, toB + 0.5, 2.6);

D.opening.disaster = {
  title: 'The High Road',
  lines: [
    'Three days out from the river towns, up the high road to the frontier: a carter, his niece, a load of salt and lamp oil, and you, a stranger who paid in coin and asked about work at the dig.',
    'At the top of the pass, by the carters\' beacon, Oswin Tarry stops to rest the mules. Lissa hums a river song. The valley below is green and quiet.',
    'Then the hill begins to hum back.',
  ],
  button: 'Stand up',
  start: P3(START), yaw: r2(Math.atan2(RIFT[0] - START[0], RIFT[1] - START[1])),
  centre: P3(C), rift: P3(RIFT), wagon: { at: P3(WAGON), yaw: r2(toB + Math.PI / 2), edge: P3(EDGE) },
  oswin: P3(OSWIN), lissa: P3(LISSA),
  calm: 4,                                                  // s before the ground moves
  quake: { time: 10, rocks: 8, every: 1.15, radius: 2.1, windup: 1.3, hurt: 0.08 },   // a rock: this share of your health
  hounds: { species: 'thornhound', count: 3, level: 1, name: 'Rift-touched Thornhound' },
  boss: 'o40_riftborn',
  say: {
    quake: 'The ground heaves under you! Rocks come down the slope: get clear of them!',
    wagon: 'The mules scream and bolt. The wagon goes over the edge with Oswin still on it, and Lissa runs after it.',
    tear: 'A sound like cloth tearing, but enormous: the air itself splits open over the shoulder, and violet light pours out.',
    hounds: 'Thornhounds come through it, wrong somehow, lit from inside. They have seen you.',
    parry: 'A gold star over a foe: it is about to strike. Press E (or right-click) as it shows, and parry the blow.',
    parry_touch: 'A gold star over a foe: it is about to strike. Tap PARRY as it shows, and parry the blow.',
    boss: 'Something larger pushes out of the rift.',
    closed: 'The rift folds in on itself and is gone. The silence after is worse. Below, someone is shouting your name.',
    beacon: 'Oswin\'s voice, from down the slope: "Light the beacon! The camp keeps it for the carters. Light it, then come down to me!"',
  },
};
// the first boss: a riftsworn hulk made over by whatever is on the other side; it fights by the rift (a world boss of
// its own, `opening`: out only while the disaster is under way). Its blows take about a tenth of a new character's
// health (500): parry the cleaves, dodge the rest.
D.enemies.o40_riftborn = Object.assign(JSON.parse(JSON.stringify(D.enemies.riftsworn_brute)), {
  name: 'The Riftborn', level: 2, help_radius: 0, group: 'riftborn',
  look: Object.assign({}, D.enemies.riftsworn_brute.look, { cloth: [0.3, 0.12, 0.42], skin: 3 }),
});
D.bosses.o40_riftborn = {
  body: 'person', enemy: 'o40_riftborn', name: 'The Riftborn', title: 'First through the rift', faction: 'riftsworn', level: 2, wake_in: 2,
  max_health: 900, blurb: 'Stone and old iron and violet light, wearing the shape of a man.', loot: 'r23_boss',
  lines: {
    start: 'The Riftborn shoulders out of the light: stone and old iron, wearing the shape of a man. It looks at you.',
    rage: 'The Riftborn flickers, half here and half somewhere else.',
    reset: 'The Riftborn waits by the rift.',
    down: 'The Riftborn comes apart like a shadow in sunlight.',
    hint: 'Parry its cleave: press E (PARRY on a phone) as the gold star shows. Get out of the ring when it pulses.',
  },
  phases: [
    { at: 1, moves: [
      { kind: 'cone', name: 'Rift Cleave', range: 4.5, angle: 100, windup: 0.95, damage: 40, knockback: 2.5, every: 5.5, fx: 'shadow' },
      { kind: 'line', name: 'Lurching Charge', length: 10, width: 2.4, windup: 1.0, damage: 45, knockback: 3.5, every: 9, speed: 12, min_range: 4.5, past: 2 },
      { kind: 'ring', name: 'Rift Pulse', radius: 4.2, windup: 1.25, damage: 50, knockback: 3.5, every: 11, range: 5, fx: 'shadow' },
    ] },
    { at: 0.5, roar: 1.5, line: 'The Riftborn flickers, half here and half somewhere else.',
      hint: 'It steps through the rift and out behind you: move when the ring shows. It cleaves twice now: parry both.',
      moves: [
        { kind: 'blink', name: 'Rift Step', radius: 2.3, behind: 1.6, windup: 1.05, damage: 45, knockback: 2, every: 9, fx: 'shadow' },
        { kind: 'cone', name: 'Rift Cleaves', count: 2, gap: 0.65, range: 4.5, angle: 100, windup: 0.9, damage: 34, knockback: 2, every: 6, fx: 'shadow' },
        { kind: 'ring', name: 'Rift Pulse', radius: 4.2, windup: 1.2, damage: 50, knockback: 3.5, every: 10, range: 5, fx: 'shadow' },
      ] },
  ],
};
D.world.world_bosses.push({ id: 'o40_riftborn', base: 'o40_riftborn', level: 2, area: 'dig_country', pos: P3(RIFT), r: 11, yaw: r2(Math.atan2(C[0] - RIFT[0], C[1] - RIFT[1])), opening: true });

// ------------------------------------------------------------------ rift scars across the land
// One a region, on open ground: in the region, dry, not steep, clear of towns, camps, castles, dungeons, the opening and
// other places' grounds (60 m), of territories and beast pockets (30 m), of the waystones (40 m). It tears open once the
// main story has gone `opens_at` steps (about where its region's levels begin; three sooner when morale is low).
const mains = Object.values(D.quests).filter((q) => q.main).sort((a, b) => a.step - b.step);
const stepLevel = (q) => q.level || Math.round(1 + q.step * 1.1);
const placesBig = D.world.places.filter((p) => ['town', 'camp', 'castle', 'dungeon', 'ruin', 'landmark', 'lair'].includes(p.kind));
const avoid = [
  ...placesBig.map((p) => [p.pos[0], p.pos[1], (p.r || 20) + 45]),
  ...D.world.places.filter((p) => p.kind === 'territory').map((p) => [p.pos[0], p.pos[1], (p.r || 16) + 20]),
  ...D.world.pockets.map((p) => [p.pos[0], p.pos[2], (p.r || 10) + 18]),
  ...(D.world.waystones || []).map((w) => [w.pos[0], w.pos[2] !== undefined ? w.pos[2] : w.pos[1], 40]),
  ...D.world.world_bosses.map((b) => [b.pos[0], b.pos[2], (b.r || 16) + 30]),
  [C[0], C[1], 120], [0, 0, 120],
];
const clear = (x, z) => avoid.every(([ax, az, r]) => Math.hypot(ax - x, az - z) > r);
const rough = (x, z, r) => { let lo = 1e9, hi = -1e9; for (let a = 0; a < 12; a++) for (const k of [0.5, 1]) { const y = gy(x + Math.cos(a * Math.PI / 6) * r * k, z + Math.sin(a * Math.PI / 6) * r * k); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
const dry = (x, z) => { for (let a = 0; a < 8; a++) { const px = x + Math.cos(a * Math.PI / 4) * 9, pz = z + Math.sin(a * Math.PI / 4) * 9; if (!land.inside(px, pz) || land.waterAt(px, pz) !== null || land.deepSea(px, pz) || land.barrierAt(px, pz)) return false; } return land.waterAt(x, z) === null; };
let seed = 4040;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const scars = [];
for (const a of D.world.areas) {
  if (!a.levels) continue;
  const [x0, x1, z0, z1] = a.rect;
  let best = null;
  for (let t = 0; t < 900; t++) {
    const x = x0 + 30 + rnd() * (x1 - x0 - 60), z = z0 + 30 + rnd() * (z1 - z0 - 60);
    const here = D.world.areas.find((b) => b.rect && x >= b.rect[0] && x < b.rect[1] && z >= b.rect[2] && z < b.rect[3]);
    if (!here || here.id !== a.id || !dry(x, z) || !clear(x, z)) continue;
    const r = rough(x, z, 9);
    const score = r + Math.hypot(x - a.centre[0], z - a.centre[1]) / 400;          // flat, and toward the middle
    if (!best || score < best.score) best = { x, z, r, score };
    if (best.r < 0.8 && t > 200) break;
  }
  if (!best || best.r > 3.5) { console.warn('r40: no scar spot in ' + a.id); continue; }
  const opens = Math.max(1, mains.filter((q) => stepLevel(q) < a.levels[0]).length);
  const level = Math.round((a.levels[0] + a.levels[1]) / 2);
  scars.push({ id: 'o40_scar_' + a.id, area: a.id, name: `the rift in ${a.name.replace(/^The /, 'the ')}`, pos: P3([best.x, best.z]), opens_at: opens, level });
  avoid.push([best.x, best.z, 200]);
}
D.world.scars = scars;
D.scar = {
  guards: [['riftsworn_brute', 'riftsworn_cutthroat', 'riftsworn_archer'], ['riftsworn_cutthroat', 'riftsworn_archer', 'riftsworn_cutthroat', 'riftsworn_brute']],
  near: 55,                    // m: its guards come out as you come this close
  sooner: 3,                   // steps sooner with morale below `low`
  low: -30,
  reward: { coins: [20, 6], xp: 5 },        // coins: 20 + 6 a level; xp: this many of its level's kills
  say: {
    open: 'Far off, the sky tears: a rift has opened in {area}.',
    near: 'A rift hangs over the ground here, and the grass round it is dead. Riftsworn stand guard.',
    closed: 'The last of its guards falls and the rift folds shut. Already the ground round it looks less dead.',
  },
};

// ------------------------------------------------------------------ the sky and the light
// dread (0..1) = how far the main story has gone x `story` + how low morale is x `fall`, less how high it is x `rise`;
// the land's colours go toward `dark` by it (and toward `bright` by hope: morale above `hope_from`); ash falls past `ash`.
D.mood = {
  story: 0.6, fall: 0.5, rise: 0.4, hope_from: 30, ash: 0.5,
  dark: { fog: [0.43, 0.36, 0.47], sky: [0.66, 0.55, 0.74], hemi: [0.52, 0.46, 0.66], sun: [1.0, 0.62, 0.5], sun_k: 0.62, fog_far: 150 },
  bright: { fog: [0.86, 0.84, 0.74], sky: [1.06, 1.03, 0.96], hemi: [0.68, 0.74, 0.86], sun: [1.0, 0.88, 0.66], sun_k: 1.08, fog_far: 215 },
  rift: 0.85,                  // dread while a rift tears open near you (the opening)
};

fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`r40: the disaster on the shoulder (start ${D.opening.disaster.start}, rift ${D.opening.disaster.rift}); ${scars.length} rift scars (${scars.map((s) => s.area + ':' + s.opens_at).join(', ')}); the mood`);
