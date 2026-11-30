// Round 25 (owner, 2026-11-30: "add story elements that start the story. your first quest is up a mountain after an
// accident. you slowly learn from quests the state of the world. the first quests teach you basics").
//
// A new game starts at the foot of the hill east of the dig camp, by a carter's wagon on its side: the ground shook on the
// high road over the hill, the mules bolted, the wagon went over the edge and rolled down. Oswin Tarry, the carter, has a bad leg. Four short quests, each teaching one
// thing and each telling a little of the frontier (all proposed lore; nobody here knows anything of what lies under it):
//   1. The Beacon       climb to the beacon on the shoulder of the hill and light it   moving, the camera, the marker
//   2. Hounds on the Hill  drive off three thornhounds come for the spilled meat      fighting, skills, a draught
//   3. What Fell        his strongbox fell out on the way down: his ledger for him, the rest for you   chests, the bag, wearing
//   4. Down to the Dig  find Lissa (his niece, hiding in the rocks) and take her down to the dig camp, to Teren Vosk
//                       the map, waystones; Teren then offers the main story's first step
// What it adds: a frontier part (the wreck, the spilled crates, the beacon), level ground under the wreck and the
// beacon, Oswin (a quest giver), the four quests and their spots, a level-1 pack of three thornhounds below the track, the
// strongbox (a land chest rolled for your path), and `opening` (where a new game starts, the words it opens with). Two
// craghorn packs that grazed near the beacon move a little further off.
// Run again at any time: it takes out what it added (ids o25_*), puts back what it moved, then adds.
// Run: node tools/web_preview/content/opening25.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
const r2 = (v) => Math.round(v * 100) / 100;
const DEG = Math.PI / 180;

// ------------------------------------------------------------------ take out what an earlier run added
const ours = (id) => typeof id === 'string' && id.startsWith('o25_');
const ORIG = path.join(__dirname, '.orig', 'opening25.json');
W.frontier.parts = W.frontier.parts.filter((p) => !ours(p.id));
D.world.frontier.pads = D.world.frontier.pads.filter((p) => !(p.length > 5 && p[5] === 'o25'));
D.world.npcs = D.world.npcs.filter((n) => !ours(n.id));
D.world.chests = D.world.chests.filter((c) => !ours(c.id));
D.world.pockets = D.world.pockets.filter((p) => !p.o25);
for (const k of Object.keys(D.world.quest_spots)) if (ours(k)) delete D.world.quest_spots[k];
for (const k of Object.keys(D.quests)) if (ours(k)) delete D.quests[k];
for (const k of Object.keys(D.quest_givers)) if (ours(k)) delete D.quest_givers[k];
for (const k of Object.keys(D.chests)) if (ours(k)) delete D.chests[k];
for (const k of Object.keys(D.loot)) if (ours(k)) delete D.loot[k];
delete D.opening;
if (fs.existsSync(ORIG)) {
  for (const { i, pos, spots } of JSON.parse(fs.readFileSync(ORIG, 'utf8')).moved || []) {
    if (!D.world.pockets[i]) continue;
    D.world.pockets[i].pos = pos;
    if (spots) D.world.pockets[i].spots = spots;
  }
}
D.world.frontier.parts = W.frontier.parts.length;

// ------------------------------------------------------------------ where: the west face of the hill east of the camp
let land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const B = [478, -44];                                   // the beacon, on the shoulder of the hill (about 46 m up)
const toCamp = Math.atan2(-B[0], -B[1]);                 // the way down to the dig camp (the camp is at 0, 0)
const along = (p, a, d) => [p[0] + Math.sin(a) * d, p[1] + Math.cos(a) * d];
// the wreck: at the foot of the climb, 75 m from it toward the camp, where the slope levels out (a pad on the slope
// itself would make the climb above it too steep to walk: the land there is already 30-34 degrees)
const Wk = along(B, toCamp, 75);
const face = toCamp + Math.PI;                           // the wreck's own "front": up toward the beacon
// in the wreck's frame: x across the slope, z up it
const at = (lx, lz) => [Wk[0] + lx * Math.cos(face) + lz * Math.sin(face), Wk[1] - lx * Math.sin(face) + lz * Math.cos(face)];
const yW = land.rawHeight(Wk[0], Wk[1]), yB = land.rawHeight(B[0], B[1]);
D.world.frontier.pads.push([r2(Wk[0]), r2(Wk[1]), 6, r2(yW), 7, 'o25'], [r2(B[0]), r2(B[1]), 3.5, r2(yB), 4, 'o25']);
land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const gy = (x, z) => land.groundY(x, z);

// ------------------------------------------------------------------ the frontier part: the wreck, the crates, the beacon
const inst = {}, cols = [];
const add = (id, kind, row) => { (inst[id] = inst[id] || { k: kind, rows: [] }).rows.push(row); };
const CX = Wk[0], CZ = Wk[1], CY = yW;
// a piece at world (x, z), on the ground (+ dy), turned `yaw`, tilted (ax, az), sized
const F = (id, x, z, dy, yaw, s = [1, 1, 1], ax = 0, az = 0, tint = [255, 255, 255]) =>
  add(id, 'f', [(x - CX) * 100, (gy(x, z) + dy - CY) * 100, (z - CZ) * 100, ax * 1000, yaw * 1000, az * 1000, s[0] * 100, s[1] * 100, s[2] * 100, ...tint]);
const S = (id, x, z, dy, yaw, s = 1) => add(id, 's', [(x - CX) * 100, (gy(x, z) + dy - CY) * 100, (z - CZ) * 100, yaw * 1000, s * 1000]);
const deg = (a) => { const d = (a / DEG) % 360; return d >= 180 ? d - 360 : d < -180 ? d + 360 : d; };
const box = (x, z, y, sx, sy, sz, yaw = 0, cam = true) => cols.push([(x - CX) * 100, (y - CY) * 100, (z - CZ) * 100, sx * 100, sy * 100, sz * 100, deg(yaw) * 100, cam ? 1 : 0]);
let seed = 2525;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// the wagon, on its side across the track (rolled over toward the valley), a wheel off, the broken shafts
{
  const [x, z] = at(0, 0), yaw = face + Math.PI / 2;
  F('wagon', x, z, 0.86, yaw, [1, 1, 1], 0, 1.45);
  // its box, lying: about 2.9 m across (the wagon's height), 1.8 m high (its width), 3.9 m long
  const [bx, bz] = [x + Math.sin(yaw) * 0.75 - Math.cos(yaw) * 0.55, z + Math.cos(yaw) * 0.75 + Math.sin(yaw) * 0.55];
  box(bx, bz, gy(x, z) + 0.9, 2.6, 1.8, 3.8, yaw);
  const [wx, wz] = at(-3.2, -1.6); F('wheel', wx, wz, 0.02, face + 0.4, [1.15, 1.15, 1.15], 0.06, 0);
  const [px, pz] = at(2.6, 1.8); S('log', px, pz, 0, face + 0.3, 0.8);
}
// spilled crates, sacks and a barrel round the wagon, and more down the slope where the strongbox went
const crate = (lx, lz, s = 0.75) => { const [x, z] = at(lx, lz); const y = gy(x, z); S('crate', x, z, s / 2, rnd() * 6.28, s); box(x, z, y + s / 2, s, s, s, 0, false); };
crate(-2.4, 1.6); crate(-2.0, 2.5, 0.6); crate(3.0, -1.2, 0.7);
for (const [lx, lz] of [[-1.2, 2.8], [2.4, 2.2], [-3.6, 0.4]]) { const [x, z] = at(lx, lz); S('sack', x, z, 0, rnd() * 6.28, 1.0); }
{ const [x, z] = at(1.6, -2.6); F('barrel', x, z, 0.34, face + 1.1, [1, 1, 1], 1.5708, 0); }
// the strongbox's spot: up the slope, where it fell out as the wagon rolled, among broken crates
const SB = at(-3.5, 13);
for (const [dx, dz, s] of [[-1.5, 0.8, 0.7], [1.3, 1.4, 0.6], [0.6, -1.6, 0.65]]) { const x = SB[0] + dx, z = SB[1] + dz; S('crate', x, z, s / 2 - 0.05, rnd() * 6.28, s); box(x, z, gy(x, z) + s / 2, s, s, s, 0, false); }
for (const [dx, dz] of [[-0.6, 1.9], [2.0, -0.4]]) S('sack', SB[0] + dx, SB[1] + dz, 0, rnd() * 6.28, 0.9);
// rocks beside the wreck, Lissa's hiding place among them, and a few on the slope
const PELL = at(8.0, -4.6);
for (const [lx, lz, id, s] of [[7.0, -3.0, 'rock_a', 1.5], [9.6, -5.4, 'rock_b', 1.6], [8.2, -6.6, 'rock_c', 1.2], [-6.0, 6.5, 'rock_b', 1.2], [4.5, 9.0, 'rock_a', 1.1]]) {
  const [x, z] = at(lx, lz); S(id, x, z, 0, rnd() * 6.28, s);
  box(x, z, gy(x, z) + 0.4 * s, 1.4 * s, 0.8 * s, 1.3 * s, 0, true);
}
// the beacon: a ring of stones round a stack of logs, a pole with a rag, a cairn beside it
{
  const [x, z] = B, y = gy(x, z);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; S(k % 2 ? 'stone_a' : 'stone_b', x + Math.cos(a) * 1.35, z + Math.sin(a) * 1.35, 0.15, a, 0.55); }
  for (let k = 0; k < 4; k++) S('log', x, z, 0.08 + k * 0.3, face + (k % 2 ? Math.PI / 2 : 0) + (rnd() - 0.5) * 0.3, 0.75);
  F('post', x + 1.9, z - 0.6, 0, 0, [0.2, 3.2, 0.2], 0, 0, [120, 90, 60]);
  F('cloth', x + 1.9, z - 0.6, 3.1, face, [0.6, 0.55, 1], 0, 0, [150, 54, 40]);
  S('cairn', x - 2.2, z + 1.4, 0, face, 1.1);
  box(x, z, y + 0.6, 2.4, 1.2, 2.4, 0, false);
}
const part = { id: 'o25_wreck', centre: [r2(CX), r2(CY), r2(CZ)], instances: {}, colliders: { o: [CX, CY, CZ], d: b64(cols.flat()) }, fires: [] };
for (const [id, v] of Object.entries(inst)) part.instances[id] = { k: v.k, n: v.rows.length, d: b64(v.rows.flat()) };
W.frontier.parts.push(part);
D.world.frontier.parts = W.frontier.parts.length;

// ------------------------------------------------------------------ Oswin, the start, the hounds, the strongbox
const OSW = at(2.6, -2.2), START = at(-1.2, -4.6);
D.quest_givers.o25_oswin = { name: 'Oswin Tarry', title: 'Carter on the high road', look: { base: 'human_male', skin: 1, wear: { chest: 'leather', boots: 'leather' } } };
D.world.npcs.push({ id: 'o25_oswin', role: 'giver', place: 'o25_wreck', area: 'dig_country', name: 'Oswin Tarry', title: 'Carter on the high road',
  base: 'human_male', skin: 1, wear: { chest: 'leather', boots: 'leather' }, pos: [r2(OSW[0]), r2(gy(OSW[0], OSW[1]) + 0.05), r2(OSW[1])],
  yaw: r2(Math.atan2(START[0] - OSW[0], START[1] - OSW[1])) });
// three level-1 hounds down the hill from the wreck, off to the side (they notice you at about 16 m)
const HOUNDS = at(-21, -17);
D.world.pockets.push({ species: 'thornhound', pos: [r2(HOUNDS[0]), r2(gy(HOUNDS[0], HOUNDS[1])), r2(HOUNDS[1])], r: 6, n: 3, level: 1, area: 'dig_country', segment: 'dig_country', o25: true });
// craghorns that grazed within 50 m of the beacon move off to 58 m
const moved = [];
D.world.pockets.forEach((p, i) => {
  if (p.o25) return;
  const pz = p.pos[p.pos.length - 1], d = Math.hypot(p.pos[0] - B[0], pz - B[1]);
  if (d >= 50 || d < 1) return;
  moved.push({ i, pos: p.pos.slice(), ...(p.spots ? { spots: p.spots.map((s) => s.slice()) } : {}) });
  const k = 58 / d, nx = B[0] + (p.pos[0] - B[0]) * k, nz = B[1] + (pz - B[1]) * k, ox = p.pos[0];
  p.pos = p.pos.length === 3 ? [r2(nx), r2(gy(nx, nz)), r2(nz)] : [r2(nx), r2(nz)];
  if (p.spots) p.spots = p.spots.map(([sx, sz]) => [r2(sx + nx - ox), r2(sz + nz - pz)]);
});
// the strongbox: rolls a green coat for your path the first time it is opened (and two draughts)
D.world.chests.push({ id: 'o25_strongbox', pos: [r2(SB[0]), r2(gy(SB[0], SB[1])), r2(SB[1])], yaw: r2(face + Math.PI), area: 'dig_country' });
D.chests.o25_strongbox = { coins: 12, items: ['healing_draught', 'healing_draught'], table: 'o25_strongbox', text: 'Oswin Tarry\'s strongbox, fallen down the slope.' };
D.loot.o25_strongbox = { coins: [0, 0], zone: 'world', items: [{ set: 'iron', slot: 'chest', chance: 1, rarity: 'green', u: 0 }] };

// ------------------------------------------------------------------ the quests
const spot = (id, p, near, yaw = 0) => { D.world.quest_spots[id] = { pos: [r2(p[0]), r2(gy(p[0], p[1])), r2(p[1])], yaw: r2(yaw), area: 'dig_country', near }; };
const BEACON_SPOT = along(B, toCamp, 1.7);
spot('o25_1', BEACON_SPOT, 'On the shoulder of the hill, up above the wreck.');
spot('o25_3', [SB[0] + 0.9, SB[1] + 0.3], 'Up the slope above the wreck, among the broken crates.');
spot('o25_4', PELL, 'Among the rocks beside the wreck.', face + Math.PI);
const common = { line: 'o25_opening', line_name: 'The High Road', of: 4, giver: 'o25_oswin', frontier: true, level: 1, opening: true,
  buttons: { accept: 'I\'ll do it', decline: 'Not now', hand_in: 'It\'s done', bye: 'Goodbye' } };
const Q = (id, o) => { D.quests[id] = Object.assign({}, common, o); };
Q('o25_1', { name: 'The Beacon', step: 1, requires: [],
  goal: { kind: 'find', spot: 'o25_1', item: 'the beacon', verb: 'Light', shape: 'none', lit: true, fire: [r2(B[0]), r2(B[1])], count: 1, label: 'Light the beacon', area: 'dig_country',
    found: 'The logs catch. Smoke climbs into the sky where the whole valley can see it. Go back down to Oswin.' },
  where: 'On the shoulder of the hill, above the wreck',
  reward: { items: [], coins: 5, xp: 40 },
  talk: {
    offer: 'You\'re breathing. Good. One of us should be. I\'m not going anywhere on this leg. Listen: up on the shoulder of the hill there\'s a beacon the camp keeps for the carters. Climb up and light it, and someone down at the dig will know there\'s trouble on the high road. It\'s a stiff climb. Go steady.',
    accepted: 'Up past the rocks, to where the hill goes flat. You\'ll see the woodpile.',
    declined: 'Take a breath, then. I\'ll still be here. Where would I go?',
    active: 'The beacon. Up on the shoulder of the hill.',
    ready: 'There\'s the smoke. They\'ll see that from the dig, if anyone\'s looking up. They built that beacon after the first carts went missing on this road. Sandscars, mostly. Raiders out of the caves to the north. And whatever else lives up here.',
    full: 'Make room in your pack first.', done: 'Smoke\'s still going. Good.' },
  tip: { keys: 'Move with W A S D and drag the mouse to look round. Space jumps; hold Shift to run. The gold marker on the compass and on the map (M) shows the way.',
    touch: 'Move with the stick on the left and drag the right side of the screen to look round. The jump button is on the right. The gold marker on the compass and on the map (the button by the minimap) shows the way.' } });
Q('o25_2', { name: 'Hounds on the Hill', step: 2, requires: ['o25_1'],
  goal: { kind: 'defeat', species: 'thornhound', count: 3, label: 'Thornhounds driven off' },
  where: 'Down the hill from the wagon',
  reward: { items: ['healing_draught'], coins: 10, xp: 60 },
  talk: {
    offer: 'Hear that? Thornhounds. They\'ve smelled the salt meat in the spilled crates, and they\'ll smell us next. I can\'t swing an axe sitting down. Drive them off. Three of them should do it; the rest will think better of it.',
    accepted: 'Down the hill, that way. Pick one and stand your ground. Don\'t let them circle you.',
    declined: 'Then let\'s hope they\'re not hungry.',
    active: '{left} more. Keep your back to the rocks.',
    ready: 'That\'s the lot, or the lot with any nerve. The hounds never used to come this high, nor this bold. Something\'s stirring them down in the valley. The diggers say it\'s the noise they make. Maybe.',
    full: 'Make room in your pack first.', done: 'Quiet now. Good.' },
  tip: { keys: 'Click a hound (or press Tab) to pick it as your target: you strike it on your own while it is in reach. Your path\'s skills are on 1 to 4. Low on health? Step back and drink a Healing Draught (5).',
    touch: 'Tap a hound to pick it as your target: you strike it on your own while it is in reach. Your path\'s skills are the round buttons on the right. Low on health? Step back and tap the draught on your belt.' } });
Q('o25_3', { name: 'What Fell', step: 3, requires: ['o25_2'],
  goal: { kind: 'find', spot: 'o25_3', item: 'Oswin\'s ledger', verb: 'Take', shape: 'none', count: 1, label: 'Find Oswin\'s ledger', area: 'dig_country',
    found: 'You take the ledger out of the strongbox. The rest is yours: open the strongbox (G) and take it.' },
  where: 'Up the slope above the wreck',
  reward: { items: [], coins: 15, xp: 60 },
  talk: {
    offer: 'My strongbox came off on the way down, with half the crates. Up the slope, there. My ledger\'s in it: every coin the dig owes me. Fetch it for me. There\'s a coat in there that\'ll keep a claw out better than that shirt, and a draught or two. Keep them. You\'ve earned them.',
    accepted: 'Up the slope, among the broken crates. It\'s iron-bound; you can\'t miss it.',
    declined: 'It\'ll keep. Nobody else is coming up here.',
    active: 'The strongbox. Up the slope among the crates.',
    ready: 'My ledger. Bless you. Half of what the dig owes me is in here. The lords downriver pay well for what comes out of that hole: old stone, old metal, things the Ancients left. Nobody knows what half of it was for. They buy it anyway. Now put that coat on, before a hound\'s tooth finds you.',
    full: 'Make room in your pack first.', done: 'Coat suits you.' },
  tip: { keys: 'Press G by the strongbox to open it. Then open your bag (I) and click the coat to wear it.',
    touch: 'Tap the button in the middle by the strongbox to open it. Then tap your portrait to open your bag, and tap the coat to wear it.' } });
Q('o25_4', { name: 'Down to the Dig', step: 4, requires: ['o25_3'], turn_in: 'veyli_villager', then: 'thinning_the_pack',
  goal: { kind: 'escort', spot: 'o25_4', to: 'dig_camp', person: { name: 'Lissa Tarry', base: 'human_female', skin: 1, wear: { chest: 'cloth', boots: 'leather' } },
    count: 1, label: 'Find Lissa', label_follow: 'Bring Lissa to the dig camp', area: 'dig_country' },
  where: 'Lissa is in the rocks beside the wreck; the dig camp is down in the valley to the west',
  reward: { items: [], coins: 25, xp: 120 },
  talk: {
    offer: 'One more thing, and it\'s the big one. My sister\'s girl, Lissa, rides with me. She was thrown clear when we went over, and she ran. She\'ll be hiding in the rocks close by, scared out of her wits. Find her and take her down to the dig camp. Their people will come up for me and the cart. Ask for Teren Vosk, the scout. Tell him Oswin Tarry sent you.',
    accepted: 'In the rocks over there. Then down the valley to the west: you\'ll see the camp\'s walls and its tower.',
    declined: 'Don\'t leave her long.',
    active: 'Lissa, then the dig camp. Teren Vosk.',
    meet: 'Is he alive? Uncle Oswin? Oh, thank the stones. All right. I\'ll come. Just don\'t go too fast.',
    home: 'Walls. Real walls. I never want to see that pass again.',
    ready: 'Oswin Tarry\'s girl? We saw the smoke from the tower and wondered. Hedda\'s taking the cart up for him now. So you came out to the frontier looking for work. You picked a strange season for it: the hounds are bolder than I\'ve ever known them, the Sandscars are robbing the carts, and since the diggers went deep the ground\'s taken to shaking. Still. Out here a pair of hands that can hold a weapon is worth more than salt.',
    full: 'Make room in your pack first.', done: 'Lissa\'s with Hedda. She\'ll be fine.' },
  tip_done: { keys: 'The dig camp is your home: its waystone by the gate takes you to any waystone you have touched (G by it). Each level gives you a stat point (C) and, now and then, a talent point (K).',
    touch: 'The dig camp is your home: its waystone by the gate takes you to any waystone you have touched. Each level gives you a stat point and, now and then, a talent point: open them from the menu.' } });

// ------------------------------------------------------------------ how a new game opens
D.opening = {
  start: [r2(START[0]), r2(gy(START[0], START[1]) + 0.2), r2(START[1])], yaw: r2(Math.atan2(OSW[0] - START[0], OSW[1] - START[1])),
  respawn: [r2(START[0]), r2(gy(START[0], START[1]) + 0.2), r2(START[1])], near: 160,
  giver: 'o25_oswin', first: 'o25_1', until: 'o25_4',
  frame: { x: r2(Wk[0]), z: r2(Wk[1]), face: Math.round(face * 1000) / 1000 },       // (the wreck's own frame, for the walk test)
  title: 'The High Road',
  lines: [
    'Three days out from the river towns, up the high road to the frontier: a carter, his niece, a load of salt and lamp oil, and you, a stranger who paid in coin and asked about work at the dig.',
    'Near the top of the pass the ground shook. The mules screamed and bolted, and the wagon went over the edge and rolled.',
    'You wake in the grass with your ears ringing. Close by, a man is swearing.',
  ],
  button: 'Get up',
};
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify({ moved }));
fs.writeFileSync(WFILE, JSON.stringify(W));
fs.writeFileSync(DFILE, JSON.stringify(D));
const slope = Math.atan2(yB - yW, Math.hypot(B[0] - Wk[0], B[1] - Wk[1])) / DEG;
console.log(`opening: wreck ${Wk.map(Math.round)} (${yW.toFixed(1)} m), beacon ${B} (${yB.toFixed(1)} m), ${slope.toFixed(0)} deg on average; ` +
  `hounds at ${HOUNDS.map(Math.round)}, strongbox at ${SB.map(Math.round)}, Lissa at ${PELL.map(Math.round)}; ${moved.length} pack(s) moved; ` +
  `${cols.length} boxes; ${Math.round(Math.hypot(Wk[0], Wk[1]))} m from the camp`);
