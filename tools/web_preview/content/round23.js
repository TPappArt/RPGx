// Round 23 content (owner, 2026-11-30): "add an npc that gives a special quest for each class, different npc for each,
// ranger a ranger, mage the priest etc the quest reward is an epic weapon. quest needs to be long followup. make it
// somewhat hard. create unique characters throughout the map that have special quests or need to be defeated like a boss
// after a quest. Add more enemy varriety."
//
// Writes into combat_data.json (run again at any time: it takes out what it added before, then adds it again):
//   - three new bands (Wreckers, Poachers, Deserters) and three creature kinds (Ashhound, Bogback, Duskhorn), put into
//     some of the camps and packs of their regions;
//   - three path quest lines of seven steps (Warrior, Ranger, Mage), each from its own master, ending in a boss and an
//     epic named weapon;
//   - six unique characters out in the land, each with a short line ending in a boss of their own;
//   - those bosses as world-boss spots that are only out while their quest is under way (world.js `allow`).
// Names, people and stories here are PROPOSED LORE (docs/WORLD_OVERVIEW.md); nobody in them knows of the Formless.
//
// Run: node tools/web_preview/content/round23.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const C = require(path.join(HERE, 'combat.js'));
const FR = require(path.join(HERE, 'frontier.js'));
const W = require(path.join(HERE, 'data/world.json'));
const FILE = path.join(HERE, 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const TAG = 'r23';

// ------------------------------------------------------------------ take out what an earlier run added
const isOurs = (id) => typeof id === 'string' && id.startsWith(TAG + '_');
for (const k of Object.keys(D.quests)) if (isOurs(k)) delete D.quests[k];
for (const k of Object.keys(D.quest_givers)) if (isOurs(k)) delete D.quest_givers[k];
for (const k of Object.keys(D.bosses)) if (isOurs(k)) delete D.bosses[k];
for (const k of Object.keys(D.legendary)) if (isOurs(k)) delete D.legendary[k];
D.world.npcs = D.world.npcs.filter((n) => !isOurs(n.id));
D.world.world_bosses = D.world.world_bosses.filter((b) => !isOurs(b.id));
for (const k of Object.keys(D.world.quest_spots)) if (isOurs(k)) delete D.world.quest_spots[k];
const before = D.r23 || { camps: {}, pockets: {} };
for (const [i, ids] of Object.entries(before.camps || {})) { const cp = D.world.camps[+i]; if (cp) { cp.faction = ids.faction; cp.name = ids.name; cp.members.forEach((m, k) => { m.id = ids.members[k]; }); } }
for (const [i, sp] of Object.entries(before.pockets || {})) { const pk = D.world.pockets[+i]; if (pk) pk.species = sp; }
for (const k of Object.keys(D.enemies)) if (isOurs(k) || /^(wrecker|poacher|deserter)_/.test(k)) delete D.enemies[k];
for (const k of ['ashhound', 'bogback', 'duskhorn']) { delete D.wildlife[k]; delete D.progression.kill_xp[k]; delete D.levels.wild[k]; }
for (const k of Object.keys(D.progression.kill_xp)) if (isOurs(k) || /^(wrecker|poacher|deserter)_/.test(k)) delete D.progression.kill_xp[k];
for (const k of Object.keys(D.loot_for_enemy)) if (isOurs(k) || /^(wrecker|poacher|deserter)_/.test(k)) delete D.loot_for_enemy[k];
for (const k of Object.keys(D.loot)) if (isOurs(k)) delete D.loot[k];
const record = { camps: {}, pockets: {} };

// a little seeded randomness, so a run gives the same world every time
let seed = 2311;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const place = (id) => D.world.places.find((p) => p.id === id);
const round2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ where things can stand
function dryFlat(x, z, wide = 2.5) {
  if (!land.inside(x, z)) return false;
  const y = land.groundY(x, z), wl = land.waterAt(x, z);
  if (wl !== null && y < wl + 0.3) return false;
  const b = land.barrierAt(x, z);
  if (b && b.depth > -6) return false;
  for (const [dx, dz] of [[wide, 0], [-wide, 0], [0, wide], [0, -wide]]) if (Math.abs(land.groundY(x + dx, z + dz) - y) > 1.2) return false;
  return true;
}
const towns = D.world.places.filter((p) => p.kind === 'town' || p.kind === 'camp');
function farFromTowns(x, z, gap) { return towns.every((t) => Math.hypot(t.pos[0] - x, t.pos[1] - z) > (t.r || 18) + gap); }
const taken = [];
function free(x, z, gap) { return taken.every(([a, b]) => Math.hypot(a - x, b - z) > gap); }
// a spot `rMin`-`rMax` m from (cx, cz): dry, flat, off the road, away from towns (`townGap` m) and from other spots
function spotNear(cx, cz, rMin, rMax, { townGap = 40, road = 8, wide = 2.5, gap = 30 } = {}) {
  // (looser each time round if the ground there is rough: flatness over a smaller span, further out, nearer roads)
  for (let pass = 0; pass < 4; pass++) {
    const w = wide / (1 + pass), far = rMax * (1 + pass * 0.6), rd = Math.max(4, road - pass * 2), tg = townGap * (1 - pass * 0.2);
    for (let k = 0; k < 400; k++) {
      const a = rnd() * Math.PI * 2, r = rMin + rnd() * (far - rMin), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!dryFlat(x, z, w) || land.roadDist(x, z) < rd || !farFromTowns(x, z, tg) || !free(x, z, gap)) continue;
      taken.push([x, z]);
      return [round2(x), round2(land.groundY(x, z)), round2(z)];
    }
  }
  throw new Error(`no spot near ${cx}, ${cz}`);
}
// a townsperson's spot: a few metres from someone who already stands in that town (open ground there)
function standBeside(placeId) {
  const near = D.world.npcs.filter((n) => n.place === placeId);
  for (let k = 0; k < 300; k++) {
    const host = near[Math.floor(rnd() * near.length)], a = rnd() * Math.PI * 2, r = 2.6 + rnd() * 1.6;
    const x = host.pos[0] + Math.cos(a) * r, z = host.pos[2] + Math.sin(a) * r;
    if (!dryFlat(x, z, 1.2)) continue;
    if (D.world.npcs.some((n) => Math.hypot(n.pos[0] - x, n.pos[2] - z) < 2.4)) continue;
    return [round2(x), round2(land.groundY(x, z)), round2(z)];
  }
  throw new Error('no room in ' + placeId);
}

// ------------------------------------------------------------------ more enemy variety
// three bands, cloned from today's roles (their numbers), with their own names, peoples, weapons and looks
const BANDS = {
  wrecker: { name: 'Wreckers', from: 'mirewater', regions: ['drowned_coast', 'reedmere'], cloth: [0.18, 0.3, 0.36],
    roles: { cutthroat: ['Wrecker Hook', 'nymari', 'spear', { chest: 'leather' }], archer: ['Wrecker Lampman', 'human', 'crossbow', { chest: 'leather', boots: 'leather' }],
      brute: ['Wrecker Bosun', 'brann', 'axe', { chest: 'iron', boots: 'leather' }], chief: ['Wrecker Captain', 'nymari', 'sword', { chest: 'iron', gloves: 'leather', legs: 'leather', boots: 'leather' }] },
    text: 'Coast folk who light false lanterns on stormy nights and strip what the rocks bring in.' },
  poacher: { name: 'Poachers', from: 'slagborn', regions: ['bellkite_crags', 'greyspine', 'thornwood'], cloth: [0.3, 0.34, 0.18],
    roles: { cutthroat: ['Poacher Snare', 'veyli', 'dagger', { chest: 'leather', boots: 'leather' }], archer: ['Poacher Longshot', 'keth', 'bow', { chest: 'leather', gloves: 'leather' }],
      brute: ['Poacher Skinner', 'human', 'axe', { chest: 'leather', legs: 'leather', boots: 'leather' }], chief: ['Poacher Master', 'veyli', 'spear', { chest: 'leather', gloves: 'leather', legs: 'leather', boots: 'leather' }] },
    text: 'They take Bellkite eggs and Crag Horn hides for coin, and anyone who sees them for nothing.' },
  deserter: { name: 'Deserters', from: 'sandscar', regions: ['ashen_marches', 'ochre_wastes', 'sunken_sands'], cloth: [0.42, 0.16, 0.14],
    roles: { cutthroat: ['Deserter Pike', 'human', 'spear', { chest: 'iron', boots: 'iron' }], archer: ['Deserter Arbalist', 'human', 'crossbow', { chest: 'iron', gloves: 'leather' }],
      brute: ['Deserter Sergeant', 'brann', 'mace', { chest: 'iron', gloves: 'iron', legs: 'iron', boots: 'iron' }], chief: ['Deserter Captain', 'human', 'sword', { chest: 'steel', gloves: 'iron', legs: 'iron', boots: 'iron' }] },
    text: 'Soldiers who walked away from a war nobody here remembers starting, and kept their spears.' },
};
for (const [band, B] of Object.entries(BANDS)) {
  for (const [role, [name, race, weapon, armour]] of Object.entries(B.roles)) {
    const src = D.enemies[`${B.from}_${role}`];
    if (!src) continue;
    const e = JSON.parse(JSON.stringify(src));
    Object.assign(e, { name, race, weapon, group: band, role });
    e.look = { gender: rnd() < 0.3 ? 'female' : 'male', skin: Math.floor(rnd() * 3), armour, cloth: B.cloth };
    delete e.boss; delete e.moves;
    D.enemies[`${band}_${role}`] = e;
    D.progression.kill_xp[`${band}_${role}`] = D.progression.kill_xp[`${B.from}_${role}`] || 40;
    // (round 24 fix: what they drop, as the band they are made from; without it they dropped nothing)
    if (D.loot_for_enemy[`${B.from}_${role}`]) D.loot_for_enemy[`${band}_${role}`] = D.loot_for_enemy[`${B.from}_${role}`];
  }
  // about half of the camps in the band's regions are theirs now
  D.world.camps.forEach((cp, i) => {
    if (!B.regions.includes(cp.area) || cp.lone || rnd() < 0.5) return;
    const roles = cp.members.map((m) => m.id.replace(/^[a-z]+_/, ''));
    if (!roles.every((r) => D.enemies[`${band}_${r}`])) return;
    record.camps[i] = { faction: cp.faction, name: cp.name, members: cp.members.map((m) => m.id) };
    cp.faction = band; cp.name = B.name;
    cp.members.forEach((m, k) => { m.id = `${band}_${roles[k]}`; });
  });
}
// three creature kinds: today's models in other colours, sizes and habits
const BEASTS = {
  ashhound: { from: 'thornhound', name: 'Ashhound', regions: ['ashen_marches', 'shattered_reach'], tint: [0.55, 0.5, 0.5], size: 1.12, hp: 1.2, dmg: 1.15, xp: 28,
    note: 'A Thornhound grown grey and lean in the ash; it hunts by smell and gives no warning bark.' },
  bogback: { from: 'mossback', name: 'Bogback', regions: ['reedmere', 'drowned_coast', 'the_greening'], tint: [0.62, 0.78, 0.55], size: 1.15, hp: 1.35, dmg: 1.1, xp: 20,
    note: 'A Mossback that wallows in the fens; its shell is thick with bog weed and it butts harder.' },
  duskhorn: { from: 'craghorn', name: 'Duskhorn', regions: ['bellkite_crags', 'greyspine', 'sunken_sands'], tint: [0.66, 0.6, 0.78], size: 1.08, hp: 1.2, dmg: 1.2, xp: 45,
    note: 'A Crag Horn of the high passes, darker in the coat, that charges at dusk without stamping first.' },
};
for (const [id, B] of Object.entries(BEASTS)) {
  const w = JSON.parse(JSON.stringify(D.wildlife[B.from]));
  w.name = B.name; w.model = D.wildlife[B.from].model || B.from; w.tint = B.tint; w.size = B.size; w.note = B.note;
  w.max_health = Math.round(w.max_health * B.hp);
  if (w.attack) w.attack.damage = Math.round(w.attack.damage * B.dmg * 10) / 10;
  if (w.charge) w.charge.damage = Math.round(w.charge.damage * B.dmg);
  w.loot = D.wildlife[B.from].loot || B.from;
  D.wildlife[id] = w;
  D.progression.kill_xp[id] = B.xp;
  D.levels.wild[id] = D.levels.wild[B.from] || 2;
  D.world.pockets.forEach((pk, i) => {
    if (pk.species !== B.from || !B.regions.includes(pk.area) || pk.chief || rnd() < 0.5) return;
    record.pockets[i] = pk.species;
    pk.species = id;
  });
}

// ------------------------------------------------------------------ epic named weapons (the path lines' rewards)
const EPICS = {
  r23_oathkeeper: { name: 'Oathkeeper', base: 'sword', stats: { str: 7, agi: 3, int: 1 }, level: 30,
    proc: { kind: 'cleave', every: 3, angle: 140, range: 3.0, damage: 1.1, bonus: 24, fx: 'whirl' },
    text: 'Varro Hale\'s old blade, reforged at Cinderhold. Every third swing cleaves: everything in front of you within 3 m takes 110% of a hit +24.' },
  r23_longwatch: { name: 'Longwatch', base: 'bow', stats: { agi: 7, str: 2, int: 2 }, level: 30,
    proc: { kind: 'split', every: 3, count: 3, damage: 0.8, fx: 'arrow' },
    text: 'A ranger\'s bow of black yew and Bellkite sinew. Every third arrow splits into three more for the foes nearest your target (80% each).' },
  r23_dawnspire: { name: 'Dawnspire', base: 'staff', stats: { int: 7, agi: 2, str: 2 }, level: 30,
    proc: { kind: 'nova', every: 4, radius: 3.2, damage: 1.5, burn: 0.5, burn_time: 4.0, fx: 'fire' },
    text: 'A staff of pale ash crowned with a lamp-glass that never cools. Every fourth bolt bursts: fire on everything within 3 m (150%), and they burn.' },
};
for (const [k, v] of Object.entries(EPICS)) {
  // (the effects' own numbers follow the named weapons already in the game: copy their proc's shape where it has more keys)
  const like = Object.values(D.legendary).find((l) => l.proc.kind === v.proc.kind);
  if (like) v.proc = Object.assign({}, like.proc, v.proc);
  D.legendary[k] = Object.assign({ rarity: 'purple', u: 2, color: '#b77bff' }, v);
}
const epicItem = (k) => ({ id: EPICS[k].base, r: 'purple', s: Object.assign({}, EPICS[k].stats), u: 2, leg: k });
const epicPiece = (id, stats) => ({ id, r: 'purple', s: stats, u: 1 });

// ------------------------------------------------------------------ people
function giver(id, name, title, look, placeId, pos, yaw, area) {
  D.quest_givers[id] = { name, title, look: { base: look.base, skin: look.skin || 0, wear: look.wear || {} } };
  D.world.npcs.push({ id, role: 'giver', place: placeId, area, name, title, base: look.base, skin: look.skin || 0, wear: look.wear || {}, pos, yaw: round2(yaw) });
}
function townGiver(id, name, title, look, placeId) {
  const P = place(placeId), pos = standBeside(placeId);
  giver(id, name, title, look, placeId, pos, Math.atan2(P.pos[0] - pos[0], P.pos[1] - pos[2]), P.area);
}
function wildGiver(id, name, title, look, nearId) {
  const P = place(nearId), pos = spotNear(P.pos[0], P.pos[1], 14, 30, { townGap: 25, gap: 20 });
  giver(id, name, title, look, null, pos, rnd() * 6.28, P.area);
  return pos;
}

// ------------------------------------------------------------------ bosses that wait for their quest
// person bosses: a band leader's numbers, their own look, moves from today's kinds; creature bosses: a copy of one of
// today's under another name
// what a quest boss in person drops (round 24 fix: they dropped nothing): coins, a weapon, a draught, maybe a brew
D.loot.r23_boss = { coins: [90, 150], tier: 'world_boss', boss: true, items: [
  { weapon_of: ['dagger', 'sword', 'axe', 'mace', 'spear', 'hammer', 'wand', 'bow', 'staff', 'crossbow'], chance: 1 },
  { item: 'healing_draught', chance: 1, count: [1, 1] }, { item: 'swiftwind_brew', chance: 0.5, count: [1, 1] }] };
function personBoss(id, { name, title, race, gender, skin, weapon, armour, cloth, faction, lines, moves2, hint, blurb }) {
  const e = JSON.parse(JSON.stringify(D.enemies[`${faction}_chief`] || D.enemies.sandscar_chief));
  Object.assign(e, { name, race, weapon, group: faction, role: 'chief', boss: true, max_health: 2600, level: 10, help_radius: 30 });
  e.look = { gender, skin, armour, cloth };
  delete e.moves;
  D.enemies[id] = e;
  D.progression.kill_xp[id] = 1500;
  const sweep = { kind: 'cone', name: 'Sweeping Blow', range: 5.0, angle: 110, windup: 0.8, damage: 32, knockback: 3.0, every: 7.0, fx: 'stone' };
  const quake = { kind: 'ring', name: 'Ground Breaker', radius: 5.5, windup: 1.1, damage: 44, knockback: 4.5, every: 10.0, range: 7.0 };
  D.bosses[id] = {
    body: 'person', enemy: id, name, title, faction, level: 10, wake_in: 2.0, blurb, loot: 'r23_boss',
    lines: Object.assign({ call: `${name} shouts for help!`, rage: `${name} stops talking and fights harder.`, reset: `${name} lets you go, for now.`, down: `${name} falls.`, hint }, lines),
    phases: [
      { at: 1.0, moves: [sweep, Object.assign({}, quake, { every: 12.0 })] },
      { at: 0.6, enter: [{ kind: 'call', roles: ['cutthroat', 'archer'], line: lines.call || `${name} shouts for help!` }],
        mechanic: { kind: 'bristle', taken: 0.6, label: 'Covered', icon: 'guard' }, moves: [sweep, quake].concat(moves2 || []) },
      { at: 0.3, roar: 1.5, line: lines.rage, moves: [Object.assign({}, sweep, { every: 5.5 }), Object.assign({}, quake, { every: 8.0 })].concat(moves2 || []) },
    ],
  };
}
function creatureBoss(id, from, { name, title, lines, blurb }) {
  const b = JSON.parse(JSON.stringify(D.bosses[from]));
  Object.assign(b, { name, title, blurb });
  b.lines = Object.assign({}, b.lines, lines);
  D.bosses[id] = b;
  D.progression.kill_xp[id] = 1800;
}
function bossSpot(id, nearId, level, quest, r = 16) {
  const P = place(nearId), pos = spotNear(P.pos[0], P.pos[1], 40, 90, { townGap: 70, road: 12, wide: r * 0.45, gap: 40 });
  D.world.world_bosses.push({ id, base: id, level, area: P.area, pos, r, yaw: round2(rnd() * 6.28), quest });
  return pos;
}
function findSpot(qid, nearId, near) {
  const P = place(nearId), pos = spotNear(P.pos[0], P.pos[1], 25, 70, { townGap: 35, road: 5, gap: 25 });
  D.world.quest_spots[qid] = { pos, yaw: round2(rnd() * 6.28), area: P.area, near };
}

// ------------------------------------------------------------------ quests
const xpFor = (L) => Math.round(6 * L + 0.9 * L * L), coinsFor = (L) => Math.round(5 * L + 20);
const BUTTONS = { accept: 'I\'ll do it', decline: 'Not now', hand_in: 'Hand it in', bye: 'Goodbye' };
function quest(id, line, lineName, step, of, giverId, level, goal, talk, extra = {}) {
  D.quests[id] = Object.assign({
    name: talk.name, line, line_name: lineName, step, of, giver: giverId, requires: step > 1 ? [`${line}_${step - 1}`] : [], goal,
    where: talk.where || '', level, reward: { items: [], coins: coinsFor(level), xp: xpFor(level) },
    talk: { offer: talk.offer, accepted: talk.accepted || 'Good. The marker on your map shows the way.', declined: talk.declined || 'Another time, then.',
      active: talk.active || '{left} more to go.', ready: talk.ready, full: 'Your pack\'s full. Make some room and come back.', done: talk.done || 'Well done.' },
    buttons: BUTTONS, frontier: true,
  }, extra);
  return D.quests[id];
}

// ===== the path lines: seven steps each, from level 10 to a boss at 30 and an epic weapon
const LINES = [
  { path: 'melee', line: 'r23_warrior', name: 'The Unbroken Line', town: 'stillwater',
    master: ['r23_varro', 'Varro Hale', 'Old sergeant of the Reedmere watch', { base: 'human_male', skin: 1, wear: { chest: 'iron', gloves: 'iron', legs: 'iron', boots: 'iron' } }],
    second: ['r23_torrun', 'Torrun Cindermaw', 'Oath-smith of Cinderhold', { base: 'brann_male', skin: 0, wear: { chest: 'leather', gloves: 'iron', boots: 'iron' } }, 'cinderhold'],
    hunt: { faction: 'mirewater', count: 12, label: 'Mirewater smugglers defeated', where: 'The Mirewater camps in the Reedmere fens', level: 12 },
    find: { item: 'Varro\'s old standard', near: 'drowned_shrine', note: 'Where the old watch made its last stand, by the drowned shrine.' },
    bring: { item: 'copper_ore', count: 12, label: 'Copper ore', from: { node: 'ore' } },
    beasts: { species: 'stonetosser', count: 10, label: 'Stonetossers defeated', where: 'The rocky ground of the Ochre Wastes and Greyspine', level: 20 },
    dungeon: 'colonnade_undercroft',
    boss: ['r23_garrow', 'fr_greyspine_ancient_site_1', 30, { name: 'Garrow the Oathbreaker', title: 'Deserter warlord', race: 'human', gender: 'male', skin: 2, weapon: 'hammer',
      armour: { chest: 'steel', gloves: 'steel', legs: 'iron', boots: 'iron' }, cloth: [0.42, 0.16, 0.14], faction: 'deserter',
      lines: { start: 'Garrow lifts his hammer: "Hale sent a pup? I taught Hale everything he forgot."', call: 'Garrow bellows: "Deserters! To me!"', rage: 'Garrow throws his helm aside and comes on faster.', down: 'Garrow the Oathbreaker falls. His deserters scatter into the passes.' },
      hint: 'While his men stand, Garrow is covered and takes less. Put them down, then him. Step out of the ring when he lifts his hammer.',
      blurb: 'He held the Reedmere line with Varro Hale, then sold it.' }],
    reward: 'r23_oathkeeper',
    text: {
      1: { name: 'Hold the Line', offer: 'You carry a blade like you mean it. I held this town\'s line for twenty years. Before I trust you with what\'s left of the watch\'s honour, show me you can stand. The Mirewater smugglers bleed this fen. Thin them: a dozen.', active: '{left} more Mirewater to put down.', ready: 'Twelve. And you\'re still standing. Good. That\'s the first lesson: stand.', done: 'Rest, then come back. There\'s more.' },
      2: { name: 'The Fallen Standard', offer: 'When the watch broke, our standard fell by the drowned shrine. Nobody went back for it. I couldn\'t. Bring it home.', active: 'By the drowned shrine. A grey cloth on a broken pole.', ready: 'Twenty years in the mud... still the old colours under it. Thank you.' },
      3: { name: 'Ore for the Smith', offer: 'The standard\'s pole was once a blade\'s haft. My old blade. It\'s at Cinderhold, in Torrun\'s keeping, broken. He\'ll want ore before he lifts a hammer. Twelve copper ore: a pickaxe and the hills will give it.', active: 'Twelve copper ore. Any vein in the hills.', ready: 'That will do. Torrun\'s fussy, but that will do.' },
      4: { name: 'The Stone-Throwers', offer: 'Torrun won\'t forge for someone who flinches. The Stonetossers on the rocky ground east of here throw stones like a siege. Walk through them: ten.', active: '{left} more Stonetossers.', ready: 'You walked through stone and came back. Torrun will hear of it.' },
      5: { name: 'Under the Colonnade', offer: 'The man who broke our line hid what he took under the Sunken Colonnade, in the undercroft. Clear it. Take back what the watch lost.', ready: 'You cleared it. Then you know whose mark was on the chests. Garrow\'s.' },
      6: { name: 'The Oath-Smith', offer: 'Go to Torrun Cindermaw in Cinderhold. Show him the standard. Tell him Varro sent you, and that it is time.', ready: '(Torrun) Varro\'s pup. Hm. Hands like a smith\'s, at least. Leave the blade with me. Go and finish what Garrow started.' },
      7: { name: 'The Oathbreaker', offer: 'Garrow camps in the old ruins of Greyspine with what\'s left of his deserters. He held this line beside me, then sold it. End it. Torrun will have the blade ready when you come back.', active: 'Garrow waits in the Greyspine ruins. He hits hard, and his men cover him.', ready: 'It\'s done, then. Here. Torrun reforged it with the ore you brought. Oathkeeper. It was mine; it\'s yours now. Hold the line.', done: 'The watch remembers you.' },
    } },
  { path: 'ranged', line: 'r23_ranger', name: 'The Long Watch', town: 'fr_reedhaven',
    master: ['r23_ysa', 'Ysa Thornfeather', 'Ranger of the fen paths', { base: 'veyli_female', skin: 0, wear: { chest: 'leather', gloves: 'leather', legs: 'leather', boots: 'leather' } }],
    second: ['r23_brin', 'Brin Ashfoot', 'Hermit of the Thornwood', { base: 'keth_male', skin: 2, wear: { chest: 'leather', boots: 'leather' } }, 'fr_ashbrook'],
    hunt: { species: 'thornhound', count: 15, label: 'Thornhounds defeated', where: 'The woods and runs round Reedmere and Hollow Vale', level: 12 },
    find: { item: 'a broken ranger\'s horn', near: 'fr_reedmere_landmark_1', note: 'By the old marker stone in the reeds, where Ysa\'s partner fell.' },
    bring: { item: 'thorn_pelt', count: 8, label: 'Thorn pelts', from: { species: 'thornhound' } },
    beasts: { faction: 'poacher', count: 12, label: 'Poachers defeated', where: 'The Poacher camps in Greyspine, the Crags and the Thornwood', level: 22 },
    dungeon: 'leaning_grotto',
    order: [1, 2, 3, 5, 4, 6, 7],          // the grotto (level 20) before the poachers (22)
    boss: ['r23_hask', 'fr_bellkite_crags_ancient_site_1', 30, { name: 'Hask Ravel', title: 'Master of the Poachers', race: 'veyli', gender: 'male', skin: 1, weapon: 'spear',
      armour: { chest: 'leather', gloves: 'leather', legs: 'leather', boots: 'leather' }, cloth: [0.3, 0.34, 0.18], faction: 'poacher',
      lines: { start: 'Hask Ravel grins: "Thornfeather\'s pet. I\'ll hang your hide next to her partner\'s."', call: 'Hask whistles: snares and bows answer from the rocks!', rage: 'Hask Ravel drops his snares and comes for you himself.', down: 'Hask Ravel falls. The snares round his camp go slack.' },
      hint: 'His poachers cover him: shoot them first. Keep moving out of his sweeps.',
      blurb: 'He sells Bellkite eggs to the coast and anyone who follows him to the crows.' }],
    reward: 'r23_longwatch',
    text: {
      1: { name: 'Quiet Feet', offer: 'You walk like a hunter, not a guard. Good. A ranger\'s first work is the packs that come too near the paths. Fifteen Thornhounds. Watch how they circle.', active: '{left} more Thornhounds.', ready: 'Fifteen, and not a scratch you didn\'t earn. You\'ll do.' },
      2: { name: 'The Broken Horn', offer: 'My partner Oren fell in the reeds by the old marker stone. Poachers. They took his bow, but his horn... look for it. I couldn\'t go back.', active: 'By the marker stone in the reeds.', ready: 'Oren\'s horn. Split, but his. ...Thank you.' },
      3: { name: 'Skins for a String', offer: 'A ranger\'s bow wants a good string and a good grip. Eight thorn pelts: the hounds will give them.', active: 'Eight thorn pelts, from the Thornhounds.', ready: 'Good pelts. Brin will make something of them.' },
      4: { name: 'The Snare Line', offer: 'Their snare lines run from Greyspine to the Crags. Cut them down: twelve of them.', active: '{left} more poachers.', ready: 'Twelve. One of them talked before the end. A name: Hask Ravel.' },
      5: { name: 'The Leaning Grotto', offer: 'The poachers who took Oren keep their furs and stolen eggs in the Leaning Grotto, in the Thornwood. Clear it. Free what\'s caged.', ready: 'Cleared. And in their ledger, their snare lines: Greyspine to the Crags.' },
      6: { name: 'The Bowyer of Ashbrook', offer: 'Take Oren\'s horn and the pelts to Brin Ashfoot at Ashbrook. He made Oren\'s bow. He\'ll make yours.', ready: '(Brin) Oren\'s horn... I carved this. Leave it with me. I\'ll have a bow for you when Hask is gone.' },
      7: { name: 'The Master Poacher', offer: 'Hask Ravel camps in the old ruins of the Bellkite Crags. He killed Oren. Go carefully: his people cover him from the rocks.', active: 'Hask waits in the Bellkite Crag ruins.', ready: 'Oren can rest. Brin sent this: Longwatch, black yew and Bellkite sinew. Watch the paths for us.', done: 'The fen paths are quieter for you.' },
    } },
  { path: 'magic', line: 'r23_mage', name: 'The Lamp Unshuttered', town: 'fr_silt_landing',
    master: ['r23_aldric', 'Brother Aldric Venn', 'Priest of the lamp-house', { base: 'human_male', skin: 0, wear: { chest: 'cloth', gloves: 'cloth', legs: 'cloth', boots: 'cloth' } }],
    second: ['r23_mother_ise', 'Mother Ise', 'Keeper of the Amber Rest lamp-house', { base: 'nymari_female', skin: 1, wear: { chest: 'cloth', boots: 'cloth' } }, 'fr_amber_rest'],
    hunt: { species: 'sporeback', count: 10, label: 'Sporebacks calmed', where: 'The Mossback grazings round Reedmere', level: 12 },
    find: { item: 'a cracked lamp-glass', near: 'fr_reedmere_dungeon_1', note: 'Where the old lamp-house stood, near the grotto in the fens.' },
    bring: { item: 'shard_crystal', count: 6, label: 'Shard crystals', from: { species: 'shardling' } },
    beasts: { faction: 'deserter', count: 12, label: 'Deserters defeated', where: 'The Deserter camps in the Ochre Wastes and beyond', level: 22 },
    dungeon: 'mirewater_grotto',
    order: [1, 2, 5, 3, 4, 6, 7],          // the grotto (level 15) before the crystals (16)
    boss: ['r23_morrow', 'fr_drowned_coast_ancient_site_1', 30, { name: 'Morrow Vane', title: 'The lamp-thief', race: 'human', gender: 'female', skin: 1, weapon: 'staff',
      armour: { chest: 'cloth', gloves: 'cloth', legs: 'cloth', boots: 'cloth' }, cloth: [0.22, 0.18, 0.32], faction: 'wrecker',
      lines: { start: 'Morrow Vane raises the stolen lamp: "Aldric sends a student. How kind. I\'ll teach you the last lesson."', call: 'Morrow lifts the lamp high: wreckers come to its light!', rage: 'The stolen lamp flares white in Morrow\'s hands.', down: 'Morrow Vane falls, and the stolen lamp goes dark in the grass.' },
      hint: 'Her wreckers come to the lamp\'s light and cover her: put them out first. Keep out of the rings she calls down.',
      moves2: [{ kind: 'hazards', name: 'Falling Sparks', count: 4, radius: 2.2, spread: 6.0, windup: 1.3, damage: 34, every: 9.0, fx: 'fire' }],
      blurb: 'Aldric\'s best student, until she took the lamp-house\'s light for the wreckers.' }],
    reward: 'r23_dawnspire',
    text: {
      1: { name: 'A Gentle Hand', offer: 'You feel it too, don\'t you: the warmth in the hands that wants to be a fire. The lamp-house teaches it to be a light first. The Sporebacks by the grazings have gone sick and angry. Calm them, ten, as kindly as you can.', active: '{left} more Sporebacks.', ready: 'Ten. And you came back with your temper. That is the first lesson.' },
      2: { name: 'The Cracked Glass', offer: 'Our old lamp-house stood near the grotto in the fens. When it fell, its glass was lost. Find what is left.', active: 'Near the grotto in the fens.', ready: 'Cracked, but it still holds light when I breathe on it. Feel.' },
      3: { name: 'Stones That Hold Light', offer: 'A lamp-glass is mended with crystal. The Shardlings of the old ruins carry it in their backs. Six.', active: 'Six crystals, from the Shardlings in the ruins.', ready: 'Six. Careful, they are warm.' },
      4: { name: 'The Wanderers', offer: 'Deserters rob the pilgrims who walk to Amber Rest. A light that will not defend the road is only a lamp. Twelve.', active: '{left} more deserters.', ready: 'The road is safer. Mother Ise will hear of it.' },
      5: { name: 'The Drowned Grotto', offer: 'The wreckers who took our lamp keep their spoils in the Mirewater Grotto, in these same fens. Clear it.', ready: 'Cleared. Our lamp-oil was among the spoils, and a trail that leads to the coast. To Morrow.' },
      6: { name: 'The Keeper of Amber Rest', offer: 'Take the glass and the crystals to Mother Ise at Amber Rest. She will mend them into something worthy of you.', ready: '(Mother Ise) Aldric\'s glass, and good crystal. Leave them. I will set them on a staff of pale ash. Bring Morrow\'s lamp home.' },
      7: { name: 'The Lamp-Thief', offer: 'Morrow Vane was my best student. She took the lamp-house\'s light to the wreckers on the Drowned Coast, to draw ships onto the rocks. She waits in the old ruins there. Bring the light home.', active: 'Morrow waits in the Drowned Coast ruins.', ready: 'The lamp is home. Mother Ise sent this: Dawnspire. Carry a light, not a fire.', done: 'The lamp-house is yours to visit.' },
    } },
];
for (const L of LINES) {
  townGiver(...L.master, L.town);
  const [sid, sname, stitle, slook, stown] = L.second;
  townGiver(sid, sname, stitle, slook, stown);
  const g = L.master[0], T = L.text, ln = L.line, of = 7, x = { path: L.path };
  // the seven kinds of step (T is keyed by them: 1 hunt, 2 find, 3 bring, 4 beasts, 5 dungeon, 6 talk, 7 boss), in this
  // line's order: each line runs from level 12 up to its boss at 30
  const order = L.order || [1, 2, 3, 4, 5, 6, 7], stepOf = (slot) => order.indexOf(slot) + 1, id = (slot) => `${ln}_${stepOf(slot)}`;
  const make = (slot, level, goal, talk, extra) => quest(id(slot), ln, L.name, stepOf(slot), of, g, level, goal, talk, Object.assign({}, x, extra));
  const t1 = L.hunt.faction ? { kind: 'defeat', faction: L.hunt.faction, count: L.hunt.count, label: L.hunt.label } : { kind: 'defeat', species: L.hunt.species, count: L.hunt.count, label: L.hunt.label };
  make(1, L.hunt.level, t1, Object.assign({ where: L.hunt.where }, T[1]), stepOf(1) === 1 ? { min_level: 10 } : {});
  findSpot(id(2), L.find.near, L.find.note);
  make(2, 14, { kind: 'find', spot: id(2), item: L.find.item, count: 1, label: 'Find ' + L.find.item, area: place(L.find.near).area }, T[2]);
  make(3, 16, { kind: 'bring', count: L.bring.count, item: L.bring.item, label: L.bring.label, from: L.bring.from }, T[3]);
  const t4 = L.beasts.faction ? { kind: 'defeat', faction: L.beasts.faction, count: L.beasts.count, label: L.beasts.label } : { kind: 'defeat', species: L.beasts.species, count: L.beasts.count, label: L.beasts.label };
  make(4, L.beasts.level, t4, Object.assign({ where: L.beasts.where }, T[4]));
  const dg = place(L.dungeon);
  make(5, (dg.levels || [24])[1], { kind: 'clear', dungeon: L.dungeon, count: 1, label: dg.name + ' cleared' }, T[5]);
  make(6, 26, { kind: 'talk', giver: sid, count: 1, label: 'Talk to ' + sname }, T[6], { turn_in: sid });
  const [bid, near, blv, bspec] = L.boss;
  personBoss(bid, bspec);
  bossSpot(bid, near, blv, id(7));
  const q7 = make(7, blv, { kind: 'slay', boss: bid, count: 1, label: 'Defeat ' + bspec.name }, T[7]);
  q7.reward = { items: [epicItem(L.reward)], coins: coinsFor(blv) * 3, xp: xpFor(blv) * 2 };
}

// ===== unique characters out in the land: a short line each, ending in a boss of their own
const UNIQUES = [
  { id: 'r23_wenna', near: 'ruin_hill', who: ['Wenna Crook', 'Goatherd of the old hill', { base: 'keth_female', skin: 2, wear: { chest: 'leather', boots: 'leather' } }],
    line: 'r23_wenna', name: 'The Goat-Taker', level: 6,
    steps: [{ goal: { kind: 'defeat', species: 'thornhound', count: 6, label: 'Thornhounds defeated' }, name: 'Bells in the Night', where: 'Round the old hill',
      offer: 'Something takes my goats. I hear their bells go into the woods at night and never come back. The hounds run with it. Thin them, will you? Six.', active: '{left} more hounds.', ready: 'Six. But the big one wasn\'t among them, was it? I saw its eyes. Like lamps.' }],
    boss: { kind: 'creature', from: 'bramblemaw', id: 'r23_grizzlemane', level: 7, name: 'Grizzlemane', title: 'The goat-taker', blurb: 'A beast of the thickets with a mane like a bramble hedge.',
      lines: { start: 'Grizzlemane rises out of the thicket, goat bells tangled in its mane.', down: 'Grizzlemane falls. Somewhere in its mane, a goat bell rings once.' } },
    final: { name: 'Eyes Like Lamps', offer: 'It lairs in the thicket past the old hill. It will be waiting. Take it down and my goats can graze again.', active: 'Grizzlemane lairs near the old hill.', ready: 'You did it! Here, my father\'s boots. He walked every hill in this country in them.' },
    reward: [epicPiece('leather_boots', { agi: 3, str: 2 })] },
  { id: 'r23_pell', near: 'drowned_shrine', who: ['Old Pell', 'Ferryman of the fens', { base: 'nymari_male', skin: 0, wear: { chest: 'leather' } }],
    line: 'r23_pell', name: 'The Drowned Bell', level: 13,
    steps: [{ goal: { kind: 'find', spot: 'r23_pell_1', item: 'the ferry bell', count: 1, label: 'Find the ferry bell' }, find: true, name: 'The Ferry Bell', note: 'Where the smugglers dumped the ferry\'s fittings.',
      offer: 'Smugglers sank my ferry for using my landing. Took the bell off it first, the sinners, and threw it in the reeds. A ferry without a bell is a raft. Find it.', active: 'Somewhere in the reeds round here.', ready: 'My bell! Dented. Still sings.' }],
    boss: { kind: 'person', id: 'r23_corran', level: 15, spec: { name: 'Corran Vell', title: 'The Smuggler Queen\'s knife', race: 'human', gender: 'male', skin: 1, weapon: 'dagger',
      armour: { chest: 'leather', gloves: 'leather', legs: 'leather', boots: 'leather' }, cloth: [0.2, 0.26, 0.3], faction: 'mirewater',
      lines: { start: 'Corran Vell spins a knife: "The old man should have paid like everyone else."', call: 'Corran whistles: smugglers come out of the reeds!', rage: 'Corran Vell draws a second knife.', down: 'Corran Vell falls into the reeds.' },
      hint: 'His smugglers cover him: put them down first.', blurb: 'The knife that sank Old Pell\'s ferry.' } },
    final: { name: 'The Knife in the Reeds', offer: 'The man who sank my ferry is Corran Vell. He waits by the shrine at night, collecting from every boat. Make him stop collecting.', active: 'Corran Vell waits near the drowned shrine.', ready: 'Hah! My ferry runs again, and free for you. Take this; it was a fisher\'s, but it\'s good iron.' },
    reward: [epicPiece('iron_helmet', { str: 3, int: 2 })] },
  { id: 'r23_ishka', near: 'sunken_colonnade', who: ['Ishka Duneborn', 'Water-diviner', { base: 'keth_female', skin: 1, wear: { chest: 'cloth', boots: 'leather' } }],
    line: 'r23_ishka', name: 'The Dry Well', level: 20,
    steps: [{ goal: { kind: 'defeat', faction: 'sandscar', count: 8, label: 'Sandscars defeated' }, name: 'Thieves of Water', where: 'The Sandscar camps of the Ochre Wastes',
      offer: 'My rod finds water. The Sandscars find me, and take it. Eight of them, and the wells will breathe again.', active: '{left} more Sandscars.', ready: 'The wells breathe. But their leader drinks from the deep spring still.' }],
    boss: { kind: 'person', id: 'r23_merek', level: 23, spec: { name: 'Merek Saltjaw', title: 'Deserter captain of the dunes', race: 'brann', gender: 'male', skin: 0, weapon: 'mace',
      armour: { chest: 'iron', gloves: 'iron', legs: 'iron', boots: 'iron' }, cloth: [0.42, 0.16, 0.14], faction: 'deserter',
      lines: { start: 'Merek Saltjaw spits sand: "Water costs. Today it costs you."', call: 'Merek roars for his deserters!', rage: 'Merek Saltjaw swings wild.', down: 'Merek Saltjaw falls, and the spring is free.' },
      hint: 'His deserters cover him: put them down first, and keep out of his rings.', blurb: 'He sells water by the cup to people dying of thirst.' } },
    final: { name: 'The Deep Spring', offer: 'Merek Saltjaw holds the deep spring near the colonnade and sells its water by the cup. Take it back.', active: 'Merek Saltjaw holds the spring near the colonnade.', ready: 'Free water! Here, this was my brother\'s. He would want it on someone brave.' },
    reward: [epicPiece('iron_chest', { str: 3, agi: 3 })] },
  { id: 'r23_hulda', near: 'fr_greyspine_landmark_1', who: ['Hulda Stonegrip', 'Mountaineer', { base: 'brann_female', skin: 1, wear: { chest: 'leather', gloves: 'leather', boots: 'iron' } }],
    line: 'r23_hulda', name: 'Old Ironhorn', level: 27,
    steps: [{ goal: { kind: 'defeat', species: 'duskhorn', count: 8, label: 'Duskhorns defeated' }, name: 'Dusk on the Pass', where: 'The high passes of Greyspine and the Crags',
      offer: 'The Duskhorns charge anything on the pass now, and the old bull leads them. Thin the herd: eight.', active: '{left} more Duskhorns.', ready: 'Eight. The herd will come back. The bull is the trouble.' }],
    boss: { kind: 'creature', from: 'redhorn', id: 'r23_ironhorn', level: 30, name: 'Old Ironhorn', title: 'King of the pass', blurb: 'A Duskhorn bull with horns like iron bars.',
      lines: { start: 'Old Ironhorn lowers horns like iron bars.', down: 'Old Ironhorn falls. The pass is quiet.' } },
    final: { name: 'King of the Pass', offer: 'Old Ironhorn stands guard over the pass near the old marker. Bring him down and the passes open.', active: 'Old Ironhorn guards the pass near the marker stone.', ready: 'The pass is open! Take my spare helm. Steel, Cinderhold-made.' },
    reward: [epicPiece('steel_helmet', { str: 4, agi: 2 })] },
  { id: 'r23_maris', near: 'fr_drowned_coast_landmark_1', who: ['Maris Tidewife', 'Net-mender of the coast', { base: 'nymari_female', skin: 0, wear: { chest: 'leather', boots: 'leather' } }],
    line: 'r23_maris', name: 'The False Lantern', level: 31,
    steps: [{ goal: { kind: 'defeat', faction: 'wrecker', count: 10, label: 'Wreckers defeated' }, name: 'Lights on the Rocks', where: 'The Wrecker camps of the Drowned Coast and Reedmere',
      offer: 'Three boats on the rocks this month. False lanterns. The wreckers light them. Ten of them, and the boats come home.', active: '{left} more wreckers.', ready: 'Ten. But Kell Brine still lights the big lantern.' }],
    boss: { kind: 'person', id: 'r23_kell', level: 33, spec: { name: 'Kell Brine', title: 'The lantern-wrecker', race: 'nymari', gender: 'male', skin: 1, weapon: 'axe',
      armour: { chest: 'iron', gloves: 'leather', legs: 'leather', boots: 'leather' }, cloth: [0.18, 0.3, 0.36], faction: 'wrecker',
      lines: { start: 'Kell Brine swings his lantern: "Another wreck washed in."', call: 'Kell swings the lantern: wreckers answer!', rage: 'Kell Brine smashes the lantern and fights in the dark.', down: 'Kell Brine falls. The false light goes out.' },
      hint: 'His wreckers cover him: put them out first.', blurb: 'He lights the lantern that drowns the boats.' } },
    final: { name: 'The Lantern-Wrecker', offer: 'Kell Brine keeps the big lantern on the headland near the marker. Put out his light.', active: 'Kell Brine keeps his lantern near the marker.', ready: 'The boats come home! Take this, it was my husband\'s. He\'d want it fighting wreckers.' },
    reward: [epicPiece('steel_gloves', { agi: 4, str: 2 })] },
  { id: 'r23_edda', near: 'fr_ashen_marches_ancient_site_1', who: ['Edda Ashcloak', 'Blight-watcher', { base: 'human_female', skin: 2, wear: { chest: 'cloth', gloves: 'leather', boots: 'leather' } }],
    line: 'r23_edda', name: 'The Ash-Mother', level: 50,
    steps: [{ goal: { kind: 'defeat', species: 'ashhound', count: 12, label: 'Ashhounds defeated' }, name: 'Grey Hunters', where: 'The ash fields of the Marches',
      offer: 'I watch the blight. It spreads, and the beasts in it change. The Ashhounds hunt in silence now. Twelve, so I can count what is left.', active: '{left} more Ashhounds.', ready: 'Twelve. Fewer than last year. But their mother still breeds them.' }],
    boss: { kind: 'creature', from: 'mother_silt', id: 'r23_ash_mother', level: 52, name: 'The Ash-Mother', title: 'Heart of the grey brood', blurb: 'Something old in the ash that the Ashhounds go back to.',
      lines: { start: 'The ash heaves. The Ash-Mother rises out of it.', down: 'The Ash-Mother sinks into the ash and does not rise.' } },
    final: { name: 'Heart of the Brood', offer: 'The Ash-Mother lies under the ash near the old marker. End her, and the Marches may heal a little.', active: 'The Ash-Mother lies near the old marker in the Marches.', ready: 'It is quieter. I can hear birds. Take my cloak-pin\'s twin; steel, from before the grey.' },
    reward: [epicPiece('steel_chest', { str: 4, int: 3 })] },
];
for (const U of UNIQUES) {
  const [name, title, look] = U.who;
  wildGiver(U.id, name, title, look, U.near);
  const steps = U.steps.length + 1;
  U.steps.forEach((s, k) => {
    if (s.find) findSpot(s.goal.spot, U.near, s.note);
    if (s.goal.kind === 'find') s.goal.area = place(U.near).area;
    quest(`${U.line}_${k + 1}`, U.line, U.name, k + 1, steps, U.id, U.level, s.goal, s);
  });
  const B = U.boss;
  if (B.kind === 'creature') creatureBoss(B.id, B.from, B); else personBoss(B.id, B.spec);
  bossSpot(B.id, U.near, B.level, `${U.line}_${steps}`);
  const bname = B.kind === 'creature' ? B.name : B.spec.name;
  const qf = quest(`${U.line}_${steps}`, U.line, U.name, steps, steps, U.id, B.level, { kind: 'slay', boss: B.id, count: 1, label: 'Defeat ' + bname }, U.final);
  qf.reward = { items: U.reward, coins: coinsFor(B.level) * 2, xp: Math.round(xpFor(B.level) * 1.5) };
}

D.r23 = record;
fs.writeFileSync(FILE, JSON.stringify(D));
console.log(`round 23 content: ${Object.keys(D.quests).filter(isOurs).length} quests, ${D.world.npcs.filter((n) => isOurs(n.id)).length} people, ` +
  `${D.world.world_bosses.filter((b) => isOurs(b.id)).length} quest bosses, ${Object.keys(record.camps).length} camps and ${Object.keys(record.pockets).length} packs changed`);
