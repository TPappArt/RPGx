// Round 26 (owner, 2026-11-30: "here are the 3d models for the ancients. scatter them out in small hidden groups or alone.
// some give quests, some dont do anything some attack."). The models: assets/models/ancients/*.glb (the owner's,
// unrigged, vertex colours, Z up, metres).
//   1. Each model becomes a creature body in data/creatures.json (`anc_<name>`, body plan `biped`, creature_anim.js):
//      its triangles are shared out to a body, a head, two arms (with whatever they hold) and two legs by where they
//      sit, so it can breathe, walk, raise its arms and strike. A long robe or dress (Seer, Archivist, Matriarch) keeps
//      its legs still and sways.
//   2. Who does what (proposed lore):
//      fight   Warden, Sentinel, Lancer, Juggernaut, Assassin (close: they stand like statues and wake when you are
//              near: `ambusher`); Artificer, Seer, High Templar (from afar, bolts of light: `spitter`)
//      stand   Civilian, Archivist, Exile, Matriarch, Seer, still where they woke; some say a line when you come close
//              (`role: 'ancient'` people); in the early regions, before anyone knows what they are, they say nothing
//      give    four of them give a quest each, ending in a choice that moves the hidden meter
//   3. Where: small groups (one to three) out of the way, in each region from the Dig Country on (a single silent one
//      there), away from roads, towns and camps, often in woods or by the old ruins; their level is the region's.
// Run again at any time: it takes out what it added (ids anc26_*, species anc_*), then adds.
// Run: node tools/web_preview/content/ancients26.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const { readGlb } = require(path.join(__dirname, 'glb26.js'));
const MODELS_DIR = path.resolve(HERE, '../../assets/models/ancients');
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json'), CFILE = path.join(HERE, 'data/creatures.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const CR = JSON.parse(fs.readFileSync(CFILE, 'utf8'));
const PORTRAITS = path.join(__dirname, 'ancients26_portraits.json');
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ take out what an earlier run added
const ours = (id) => typeof id === 'string' && (id.startsWith('anc26_') || id.startsWith('anc_'));
for (const k of Object.keys(CR.species)) if (ours(k)) delete CR.species[k];
for (const k of Object.keys(D.wildlife)) if (ours(k)) delete D.wildlife[k];
for (const k of Object.keys(D.levels.wild)) if (ours(k)) delete D.levels.wild[k];
for (const k of Object.keys(D.loot)) if (ours(k)) delete D.loot[k];
for (const k of Object.keys(D.progression.kill_xp || {})) if (ours(k)) delete D.progression.kill_xp[k];
for (const k of Object.keys(D.quests)) if (ours(k)) delete D.quests[k];
for (const k of Object.keys(D.quest_givers)) if (ours(k)) delete D.quest_givers[k];
for (const k of Object.keys(D.world.quest_spots)) if (ours(k)) delete D.world.quest_spots[k];
D.world.npcs = D.world.npcs.filter((n) => !ours(n.id));
D.world.pockets = D.world.pockets.filter((p) => !p.anc26);
delete D.ancients;

// ------------------------------------------------------------------ 1. the bodies
const KINDS = {
  warden: { file: 'Warden', name: 'Ancient Warden' }, sentinel: { file: 'Sentinel', name: 'Ancient Sentinel' },
  lancer: { file: 'Lancer', name: 'Ancient Lancer' }, juggernaut: { file: 'Juggernaut', name: 'Ancient Juggernaut' },
  assassin: { file: 'Assassin', name: 'Ancient Assassin' }, artificer: { file: 'Artificer', name: 'Ancient Artificer', caster: true },
  seer: { file: 'Seer', name: 'Ancient Seer', caster: true, robe: true }, high_templar: { file: 'High_Templar', name: 'Ancient High Templar', caster: true },
  civilian: { file: 'Civilian', name: 'Ancient' }, archivist: { file: 'Archivist', name: 'Ancient Archivist', robe: true },
  exile: { file: 'Exile', name: 'Ancient Exile' }, matriarch: { file: 'Matriarch', name: 'Ancient Matriarch', robe: true },
};
const JOINTS = ['root', 'body', 'head', 'arm_l', 'arm_r', 'leg_l', 'leg_r'];
for (const [k, K] of Object.entries(KINDS)) {
  const tris = readGlb(path.join(MODELS_DIR, K.file + '.glb'));
  let H = 0, xmax = 0;
  for (const t of tris) for (const v of t.v) { H = Math.max(H, v[1]); xmax = Math.max(xmax, Math.abs(v[0])); }
  // the arms: the outermost pieces at shoulder height and below; the head: the top, inside them
  let band = 0;
  for (const t of tris) { const c = t.v.reduce((a, v) => [a[0] + v[0] / 3, a[1] + v[1] / 3, a[2] + v[2] / 3], [0, 0, 0]); if (c[1] > 0.55 * H && c[1] < 0.82 * H) band = Math.max(band, Math.abs(c[0])); }
  const armX = Math.max(0.2, band * 0.58), hipX = 0.08 * H;
  const P = [], C = [], J = [];
  for (const t of tris) {
    const c = t.v.reduce((a, v) => [a[0] + v[0] / 3, a[1] + v[1] / 3, a[2] + v[2] / 3], [0, 0, 0]);
    let j = 'body';
    if (c[2] < -0.14 && c[1] > 0.2 * H) j = 'body';                                  // a cloak behind: the body's
    else if (Math.abs(c[0]) > armX) j = c[0] > 0 ? 'arm_l' : 'arm_r';
    else if (c[1] > 0.83 * H) j = 'head';
    else if (c[1] < 0.46 * H && !K.robe && Math.abs(c[0]) > 0.015) j = c[0] > 0 ? 'leg_l' : 'leg_r';
    for (const v of t.v) P.push(...v.map((x) => Math.round(x * 1000)));
    C.push(...t.c); J.push(JOINTS.indexOf(j));
  }
  const i16 = (a) => Buffer.from(new Int16Array(a).buffer).toString('base64'), u8 = (a) => Buffer.from(Uint8Array.from(a)).toString('base64');
  CR.species['anc_' + k] = {
    kind: 'biped', height: r2(H), radius: r2(Math.max(0.4, Math.min(0.9, xmax * 0.6))), robe: !!K.robe, caster: !!K.caster,
    joints: [
      { n: 'root', parent: null, p: [0, 0, 0] }, { n: 'body', parent: 'root', p: [0, r2(0.46 * H), 0] }, { n: 'head', parent: 'body', p: [0, r2(0.83 * H), 0] },
      { n: 'arm_l', parent: 'body', p: [r2(armX * 0.85), r2(0.79 * H), 0] }, { n: 'arm_r', parent: 'body', p: [r2(-armX * 0.85), r2(0.79 * H), 0] },
      { n: 'leg_l', parent: 'root', p: [r2(hipX), r2(0.46 * H), 0] }, { n: 'leg_r', parent: 'root', p: [r2(-hipX), r2(0.46 * H), 0] },
    ],
    p: i16(P), c: u8(C), j: u8(J), tris: tris.length,
  };
}

// ------------------------------------------------------------------ 2a. those that fight (base level 5, as the Shardmantis; a group's level raises them)
const FIGHT = {
  warden: { behaviour: 'ambusher', hp: 560, dmg: 31, every: 1.9, reach: 1.7, move: 1.8, run: 4.6, note: 'Stands among the ruins like a statue in old armour until you are close, then wakes and strikes.' },
  sentinel: { behaviour: 'ambusher', hp: 820, dmg: 27, every: 2.2, reach: 1.8, move: 1.5, run: 4.0, note: 'A shield-bearer of the Ancients: slow, and very hard to bring down.' },
  lancer: { behaviour: 'ambusher', hp: 500, dmg: 36, every: 2.4, reach: 2.7, move: 1.8, run: 4.8, note: 'Strikes from further off than you would think, with a spear twice your height.' },
  juggernaut: { behaviour: 'ambusher', hp: 1080, dmg: 46, every: 2.8, reach: 2.0, move: 1.3, run: 3.8, note: 'Wakes slowly. Hits like a falling wall.' },
  assassin: { behaviour: 'ambusher', hp: 390, dmg: 25, every: 1.15, reach: 1.4, move: 2.4, run: 6.2, notice: 7.5, note: 'Quick, and it notices you first.' },
  artificer: { behaviour: 'spitter', hp: 380, dmg: 21, every: 2.6, reach: 14, move: 1.6, run: 4.5, note: 'Throws bolts of light from the device on its back, and keeps its distance.' },
  seer: { behaviour: 'spitter', hp: 340, dmg: 25, every: 2.8, reach: 16, move: 1.4, run: 4.0, note: 'Speaks one word, and light falls on you.' },
  high_templar: { behaviour: 'spitter', hp: 880, dmg: 35, every: 2.6, reach: 16, move: 1.5, run: 4.2, note: 'A priest-captain of the Ancients, tall as a doorway. Its bolts burn.' },
};
for (const [k, F] of Object.entries(FIGHT)) {
  const prof = { name: KINDS[k].name, behaviour: F.behaviour, faction: 'ancient', max_health: F.hp,
    attack: { damage: F.dmg, interval: F.every, reach: F.reach, windup: 0.55 }, move_speed: F.move, run_speed: F.run,
    notice: F.notice || (F.behaviour === 'ambusher' ? 6 : 15), leash: 24, help_radius: 14, respawn: 540, loot: 'anc_ancient', note: F.note };
  if (F.behaviour === 'spitter') Object.assign(prof.attack, { ranged: true, projectile: 'ancient', projectile_speed: 15, windup: 0.75 }), prof.keep = [7, 12];
  D.wildlife['anc_' + k] = prof;
  D.levels.wild['anc_' + k] = 5;
  if (D.progression.kill_xp) D.progression.kill_xp['anc_' + k] = Math.round(F.hp / 4.5);
}
D.loot.anc_ancient = { coins: [6, 18], items: [{ item: 'healing_draught', chance: 0.12, count: [1, 1] }, { set: 'iron', chance: 0.22 }, { weapon_of: ['sword', 'spear', 'mace', 'staff', 'wand', 'bow'], chance: 0.1 }] };

// ------------------------------------------------------------------ 2b. their words (proposed lore: they wake confused, slowly learning our speech)
const LINES = {
  any: ['You are... small. Were we small?', 'The sky is the wrong colour.', 'Do not wake the others. Not yet.', 'You walk on our roofs. Did you know?',
    'How long? No. Do not tell me.', 'Your words are new. I learn them from you as you speak.', 'I was dreaming of a river. Is there a river here?'],
  civilian: ['Is it morning? It feels like morning.', 'My children were in the city. Have you seen the city?', 'Someone has planted trees in my street.'],
  archivist: ['I kept the names. All of them. Someone must say them again.', 'Your maps are wrong. Kindly wrong, but wrong.'],
  exile: ['They put me out before the Sleep. I am the only one who remembers the sky.', 'Go away. They will come looking for me.'],
  matriarch: ['My house is under your field. I will not take it back. Not today.', 'We slept so that the world would not end. Did it?'],
  seer: ['Something else is waking with us. Something that is not us.', 'I see a door. Behind it, nothing that has a shape.'],
};
// the faces of those who give quests (cut from the owner's renders)
const FACES = fs.existsSync(PORTRAITS) ? JSON.parse(fs.readFileSync(PORTRAITS, 'utf8')) : {};
D.ancients = { kinds: Object.fromEntries(Object.entries(KINDS).map(([k, K]) => ['anc_' + k, { name: K.name }])), lines: LINES, portraits: FACES };

// ------------------------------------------------------------------ 3. where: hidden spots in every region
const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const SEG = D.world.frontier.segments;
const HUNT = new Set(['thornhound', 'thornspitter', 'sporeback', 'stonetosser', 'craghorn', 'greyhorn', 'shardmantis', 'ashhound', 'bogback', 'duskhorn']);
const avoid = [];
for (const p of D.world.places) avoid.push([p.pos[0], p.pos[1], p.capital ? 150 : p.kind === 'town' || p.kind === 'camp' ? 95 : p.kind === 'castle' ? 80 : p.kind === 'territory' ? 50 : p.kind === 'dungeon' ? 40 : 24]);
for (const c of D.world.camps) avoid.push([c.pos[0], c.pos[2], 70]);
for (const k of D.world.pockets) if (HUNT.has(k.species)) avoid.push([k.pos[0], k.pos[k.pos.length - 1], 30]);
for (const b of D.world.world_bosses) avoid.push([b.pos[0], b.pos[2], (b.r || 12) + 50]);
for (const s of D.world.waystones) avoid.push([s.pos[0], s.pos[1], 50]);
for (const n of D.world.npcs) avoid.push([n.pos[0], n.pos[2], 30]);
for (const s of Object.values(D.world.quest_spots)) avoid.push([s.pos[0], s.pos[2], 30]);
if (D.opening) avoid.push([D.opening.start[0], D.opening.start[2], 140]);
const bad = (x, z) => avoid.some(([a, b, r]) => Math.hypot(a - x, b - z) < r);
let seed = 2611;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const placed = [];
function spotIn(segId, near = null) {
  const si = SEG.findIndex((s) => s.id === segId);
  let best = null;
  for (let tries = 0; tries < 6000; tries++) {
    let x, z;
    if (near && tries < 1200) { const a = rnd() * 6.283, d = 30 + rnd() * 50; x = near[0] + Math.sin(a) * d; z = near[1] + Math.cos(a) * d; }
    else { x = -1700 + rnd() * 3400; z = -1150 + rnd() * 2300; }
    if (!land.inside(x, z) || land.segmentAt(x, z) !== si || bad(x, z)) continue;
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 85)) continue;
    const w = land.waterAt(x, z), y = land.groundY(x, z);
    if (w !== null && y < w + 0.3) continue;
    const bar = land.barrierAt(x, z); if (bar && bar.depth > -3) continue;
    if (land.roadDist(x, z) < 26) continue;
    let lo = 1e9, hi = -1e9;
    for (let a = 0; a < 6.28; a += 1.05) { const h = land.groundY(x + Math.cos(a) * 4, z + Math.sin(a) * 4); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 3.2) continue;
    const score = (land.woodAt(x, z) > 0 ? 2 : 0) + rnd();                       // (hidden: in a wood, by preference)
    if (!best || score > best.score) best = { x, z, y, score };
    if (best.score > 2.6) break;
  }
  if (best) placed.push([best.x, best.z]);
  return best;
}
// per region: how many groups, and what kinds (from the Ochre Wastes on, they talk; givers in four regions)
const PLAN = {
  dig_country: ['sleep'], hollow_vale: ['sleep', 'fight'], reedmere: ['sleep', 'fight'], thornwood: ['sleep', 'fight', 'fight'],
  ochre_wastes: ['sleep', 'fight', 'talk'], greyspine: ['talk', 'fight', 'fight', 'sleep'], drowned_coast: ['talk', 'fight', 'fight', 'talk'],
  bellkite_crags: ['give:exile', 'fight', 'fight', 'talk'], sunken_sands: ['give:archivist', 'fight', 'fight', 'talk'],
  the_greening: ['give:seer', 'fight', 'talk', 'fight'], ashen_marches: ['give:matriarch', 'fight', 'fight', 'talk'], shattered_reach: ['fight', 'fight', 'talk', 'fight'],
};
const FIGHTERS = [['warden'], ['warden', 'warden'], ['sentinel', 'lancer'], ['assassin'], ['warden', 'artificer'], ['juggernaut'], ['lancer', 'seer'], ['sentinel', 'warden', 'high_templar'], ['assassin', 'assassin']];
const TALKERS = ['civilian', 'archivist', 'exile', 'matriarch', 'seer', 'civilian'];
const ruinsOf = (seg) => D.world.places.filter((p) => p.area === seg && (p.kind === 'ruin'));
let nNpc = 0, nGroups = 0;
const givers = {};
for (const [seg, list] of Object.entries(PLAN)) {
  const S = SEG.find((s) => s.id === seg), [lo, hi] = S.levels || [1, 6];
  const ruins = ruinsOf(seg);
  list.forEach((what, i) => {
    const ruin = ruins.length ? ruins[i % ruins.length] : null;
    const spot = spotIn(seg, ruin && rnd() < 0.7 ? ruin.pos : null);
    if (!spot) { console.log(`  (no hidden spot left in ${seg} for ${what})`); return; }
    nGroups++;
    const level = Math.round(lo + (hi - lo) * (0.35 + rnd() * 0.6));
    const face = rnd() * 6.283;
    if (what === 'fight') {
      const kinds = FIGHTERS[Math.floor(rnd() * FIGHTERS.length)];
      kinds.forEach((k, j) => {
        const a = face + j * 2.1, x = spot.x + Math.sin(a) * (j ? 3.2 : 0), z = spot.z + Math.cos(a) * (j ? 3.2 : 0);
        D.world.pockets.push({ species: 'anc_' + k, pos: [r2(x), r2(land.groundY(x, z)), r2(z)], r: 3, n: 1, level, area: seg, segment: seg, anc26: true });
      });
      return;
    }
    const kinds = what.startsWith('give:') ? [what.slice(5)] : what === 'sleep' ? ['civilian'] : [TALKERS[Math.floor(rnd() * TALKERS.length)], ...(rnd() < 0.5 ? ['civilian'] : [])];
    kinds.forEach((k, j) => {
      const a = face + j * 2.4, x = spot.x + Math.sin(a) * (j ? 2.8 : 0), z = spot.z + Math.cos(a) * (j ? 2.8 : 0);
      const n = { id: `anc26_${seg}_${++nNpc}`, role: what.startsWith('give:') && j === 0 ? 'giver' : 'ancient', place: null, area: seg, model: 'anc_' + k,
        name: KINDS[k].name, base: 'human_male', skin: 0, pos: [r2(x), r2(land.groundY(x, z)), r2(z)], yaw: r2(face + Math.PI + j) };
      if (what === 'sleep') n.still = true;                     // (silent, and still: the early regions)
      else n.lines = [...LINES.any, ...(LINES[k] || [])];
      D.world.npcs.push(n);
      if (n.role === 'giver') givers[k] = n;
    });
  });
}

// ------------------------------------------------------------------ the four who give quests, each ending in a choice
const giverOf = (k, name, title) => {
  const n = givers[k];
  if (!n) return null;
  n.id = `anc26_${k}`; n.name = name; n.title = title;
  D.quest_givers[n.id] = { name, title, look: { base: 'human_male', skin: 0, model: n.model } };
  return n.id;
};
const B = { accept: 'I\'ll do it', decline: 'Not now', hand_in: 'It\'s done', bye: 'Goodbye' };
const Q = (id, o) => { D.quests[id] = Object.assign({ line: id, line_name: o.name, step: 1, of: 1, requires: [], frontier: true, buttons: B, ancient: true }, o); };
const exile = giverOf('exile', 'Ithe of the Long Sleep', 'An Ancient, put out before the Sleep');
if (exile) Q('anc26_exile_1', { name: 'The One They Left Outside', giver: exile, level: 33, area: 'bellkite_crags',
  goal: { kind: 'defeat', species: 'anc_warden', count: 4, label: 'Ancient Wardens put back down' }, where: 'Among the Bellkite Crags, where Ancient Wardens stand',
  reward: { items: [], coins: 60, xp: 1400 },
  talk: { offer: 'You hear me. Good. They put me out before the Sleep, for asking why we must sleep at all. Now the Wardens are waking, and the first thing they will do is look for me. Four of them stand among these crags. Put them down before they open their eyes. They will only sleep again. They do not die as you do.',
    accepted: 'Quietly. They wake slowly. You will not.', declined: 'Then I will hide a little longer.', active: '{left} more. Their stillness is not sleep. Remember that.',
    ready: 'They are down. For a while. You did not ask what I did. They asked me nothing either, before they closed the door on me.', full: 'Your pack is full.', done: 'Go. They will smell you on me.' },
  choices: [
    { id: 'hide', label: 'Help her find a deeper place to hide.', meter: 5, flag: 'ithe_hidden', say: 'Kind. Foolish, perhaps. I will remember your face, when the faces start to matter.' },
    { id: 'ask', label: 'Ask her what is under the Sleep, that it had to be kept shut.', meter: 2, flag: 'ithe_told', say: 'Something that hates. That is all I know. We did not sleep to rest. We slept to hold a door.' },
    { id: 'sell', label: 'Tell the Wardens\' captain, if one wakes, where she hides. They will pay.', meter: -7, flag: 'ithe_sold', extra: { coins: 150 }, say: 'You will do what you will. They paid me nothing either.' }] });
const archivist = giverOf('archivist', 'Oru, Keeper of Names', 'An Ancient archivist');
if (archivist) Q('anc26_archivist_1', { name: 'The Book of Names', giver: archivist, level: 39, area: 'sunken_sands',
  goal: { kind: 'clear', dungeon: 'split_stair', count: 1, label: 'The Split Stair cleared' }, where: 'The Split Stair, in the Sunken Sands',
  reward: { items: [], coins: 80, xp: 2600 },
  talk: { offer: 'I kept the names of everyone who lay down to sleep under this sand. Every one. The book is in the Split Stair, and robbers have it now, people of your time. They will sell the pages for the gold leaf. Bring it back to me.',
    accepted: 'It is bound in white. They will not know what it is. That is the danger.', declined: 'Names do not wait well.', active: 'The Split Stair. The book bound in white.',
    ready: 'You have it. The pages are all here. Twelve thousand names, and some of them will wake not knowing their own. Now: what will you do with it? I cannot take it from you. You carried it.', full: 'Your pack is full.', done: 'I am still reading.' },
  choices: [
    { id: 'return', label: 'Give the book back to Oru.', meter: 6, flag: 'names_returned', say: 'Thank you. When they wake, someone will be able to call them by name. That is the first thing a person needs.' },
    { id: 'conclave', label: 'Take it to the Conclave in Brightwater, to be studied.', meter: -1, flag: 'names_conclave', extra: { coins: 120 }, say: 'Studied. Yes. I was studied once. It is not the same as being known.' },
    { id: 'burn', label: 'Burn it. If they cannot be named, perhaps they will not wake.', meter: -9, flag: 'names_burned', say: 'Then they will wake as no one. That is a cruelty your people have not invented a word for. I will have to find one.' }] });
const seer = giverOf('seer', 'The Seer at the White Stair', 'An Ancient who sees too far');
if (seer) Q('anc26_seer_1', { name: 'What the Seer Saw', giver: seer, level: 44, area: 'the_greening',
  goal: { kind: 'reach', place: 'fr_the_greening_ancient_site_1', count: 1, label: 'Reach the White Stair' }, where: 'The White Stair, in the Greening',
  reward: { items: [], coins: 90, xp: 3800 },
  talk: { offer: 'Go to the White Stair and stand at the top, where we used to watch the stars. Tell me if the stars are still there. In my sleep, they went out one by one, and something without a shape looked in through the gaps.',
    accepted: 'At the top. Look up, and do not look down for too long.', declined: 'I will keep looking, then. Alone.', active: 'The White Stair. The top of it.',
    ready: 'The stars are there? All of them? Then it was a dream. Or it has not happened yet. Will you tell my people what I saw, or let them wake in peace?', full: 'Your pack is full.', done: 'I am counting stars.' },
  choices: [
    { id: 'warn', label: 'Promise to carry her warning to whoever will listen, Ancient or not.', meter: 6, flag: 'seer_warning', say: 'Then I am not the only one who knows. That is a lighter thing to carry.' },
    { id: 'peace', label: 'Tell her to rest. It was only a dream.', meter: 0, flag: 'seer_dream', say: 'Perhaps. I will try to believe you. It is easier than believing me.' },
    { id: 'use', label: 'Ask her where the shapeless thing can be reached. Power like that should be in someone\'s hands.', meter: -10, flag: 'seer_asked_door', say: 'You... want it? No. I will not tell you. But it heard you ask. I felt it listen.' }] });
const matriarch = giverOf('matriarch', 'Vessa, First of Her House', 'An Ancient Matriarch');
if (matriarch) Q('anc26_matriarch_1', { name: 'Her House Under the Field', giver: matriarch, level: 50, area: 'ashen_marches',
  goal: { kind: 'defeat', faction: 'deserter', count: 6, label: 'Deserters driven off' }, where: 'The Ashen Marches',
  reward: { items: [], coins: 110, xp: 5200 },
  talk: { offer: 'My house is under your field, and my family under my house, still sleeping. Men in the Crown\'s colours who have stopped wearing them are digging down to it for what we buried with us. Six of them. Drive them away. Then we will talk about the field.',
    accepted: 'They dig at night. They are afraid of the day.', declined: 'Then I will stand on my roof and wait.', active: '{left} more.',
    ready: 'They are gone. Now. The field. Your people farm it. Mine are under it. When they wake, they will want their house. What do I tell them?', full: 'Your pack is full.', done: 'We will see what the waking brings.' },
  choices: [
    { id: 'share', label: 'Tell her to speak with the farmers: there may be room for two houses on one field.', meter: 7, flag: 'vessa_share', say: 'Two houses on one field. My mother would have laughed. I am not my mother.' },
    { id: 'wait', label: 'Tell her to keep them asleep until the Crown decides.', meter: 0, flag: 'vessa_wait', say: 'Your Crown. Yes. We had one too, once. It decided to sleep.' },
    { id: 'drive', label: 'Tell her the field is ours now. Her people can stay buried.', meter: -8, flag: 'vessa_refused', say: 'Then you have answered for your people. I hope they agree with you. I hope you are still here when mine do not.' }] });

fs.writeFileSync(WFILE, JSON.stringify(W));
fs.writeFileSync(DFILE, JSON.stringify(D));
fs.writeFileSync(CFILE, JSON.stringify(CR));
console.log(`Ancients: ${Object.keys(KINDS).length} bodies, ${nGroups} groups, ${D.world.pockets.filter((p) => p.anc26).length} fighting, ${D.world.npcs.filter((n) => n.model).length} standing (${Object.keys(givers).length} give quests)`);
