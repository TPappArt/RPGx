// Round 44 (owner, 2026-12-23: "make the begining break the cariage not destroy it and not kill the first quest guy. he will
// still give you the qiest with the girl and the beacon but before you have to defend them from the waves from the portal.
// they help you in the fight each does 20% of your damage. boss has 20% less hp."). All story text is proposed.
//
// What it changes: the disaster (a rock breaks the wagon where it stands; Oswin and Lissa stay and fight beside you; three
// waves out of the rift; then the Riftborn, with a fifth less health); Oswin and Lissa then stand by the broken wagon on the
// beacon's shoulder, and the four opening quests start from there (the wreck at the foot of the hill is gone; the strongbox
// still lies down the slope).
// Run again at any time (it sets, it never adds twice), after r43.  node tools/web_preview/content/r44.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const r2 = (v) => Math.round(v * 100) / 100;
const O = D.opening, X = O.disaster;

// ------------------------------------------------------------------ the wreck at the foot of the hill: gone (the wagon is
// up on the shoulder now). What lay round the strongbox, the rocks and the beacon stay.
{
  const part = W.frontier.parts.find((p) => p.id === 'o25_wreck'), F = O.wreck || (O.wreck = O.frame);
  const px = part.centre[0], pz = part.centre[2];
  const i16 = (s) => { const u = Buffer.from(s, 'base64'); return Array.from(new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length))); };
  const b64 = (a) => Buffer.from(new Int16Array(a).buffer).toString('base64');
  const near = (x, z) => Math.hypot(px + x / 100 - F.x, pz + z / 100 - F.z) < 4.9;
  const keep = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) { const r = list.slice(i, i + n); if (!near(r[0], r[2])) out.push(...r); } return out; };
  let gone = 0;
  for (const [id, v] of Object.entries(part.instances)) {
    const n = v.k === 'f' ? 12 : 5, rows = keep(i16(v.d), n);
    gone += v.n - rows.length / n;
    if (!rows.length) delete part.instances[id]; else { v.n = rows.length / n; v.d = b64(rows); }
  }
  part.colliders.d = b64(keep(i16(part.colliders.d), 8));
  console.log(`r44: ${gone} pieces of the old wreck taken away`);
}

const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const P3 = (x, z) => [r2(x), r2(land.groundY(x, z)), r2(z)];

// ------------------------------------------------------------------ the disaster
const POST_O = [499.5, -48.6], POST_L = [496.3, -46.6];
delete X.wagon.edge; delete X.hounds;
X.wagon.broken = { tilt: 0.35, block: [1.9, 1.5, 3.1] };           // leaning on the corner that lost its wheel; its solid box
X.helpers = [
  { id: 'oswin', name: 'Oswin', weapon: 'axe', health: 260, share: 0.2, every: 1.8, roam: 7, post: POST_O },
  { id: 'lissa', name: 'Lissa', weapon: 'bow', health: 200, share: 0.2, every: 1.3, roam: 5, post: POST_L },
];
// who comes in each wave, and whom it goes for (hit one that is after Oswin or Lissa and it turns on you)
const H = 'thornhound', T = 'thornspitter';
X.waves = [
  [[H, 'you'], [H, 'oswin']],
  [[H, 'lissa'], [H, 'you'], [H, 'oswin']],
  [[H, 'you'], [H, 'oswin'], [H, 'lissa'], [T, 'you']],
];
X.wave = { level: 1, pause: 3.5, help: 1.6, help_reach: 2.4, help_share: 0.5, names: { [H]: 'Rift-touched Thornhound', [T]: 'Rift-touched Thornspitter' } };
Object.assign(X.say, {
  wagon: 'A boulder breaks the wagon! Oswin and Lissa are shaken, but on their feet.',
  tear: 'A sound like cloth tearing, but enormous: the air itself splits open over the shoulder, and violet light pours out. Oswin pulls the axe from under his seat. Lissa strings her bow.',
  hounds: 'Wave 1 of 3: defend Oswin and Lissa! Click to strike: three in a row, and the third hits hardest.',
  hounds_touch: 'Wave 1 of 3: defend Oswin and Lissa! Tap ATTACK: three in a row, and the third hits hardest.',
  wave: 'Wave {n} of {of}! Hit the ones that go for Oswin and Lissa, and they turn on you.',
  breath: 'The rift shudders. More are coming: catch your breath.',
  down: '{name} is down! Stand close to help them up.',
  up: '{name} is back up.',
  both: 'Oswin and Lissa are both down. You drag them clear, and the rift gathers itself: here it comes again.',
  boss: 'Something larger pushes out of the rift. "Together!" Oswin shouts.',
  closed: 'The rift folds in on itself and is gone. For a while, nobody says anything.',
  beacon: 'Oswin leans hard on the broken wagon and waves you over.',
});
X.barks = {
  oswin: ['Get off my wagon!', 'Keep them off the girl!', 'I\'m too old for this!', 'Three days without a scratch. Three days!', 'Mind your back!'],
  lissa: ['That one\'s mine!', 'There, by the light!', 'What are they?', 'Behind you!', 'I\'ve still got arrows!'],
};
// the Riftborn: a fifth less health (round 40 gave it 900)
D.bosses.o40_riftborn.max_health = 720;

// ------------------------------------------------------------------ afterwards: by the broken wagon
const osw = D.world.npcs.find((n) => n.id === 'o25_oswin');
Object.assign(osw, { pos: P3(...POST_O) });
osw.yaw = r2(Math.atan2(X.start[0] - POST_O[0], X.start[2] - POST_O[1]));
D.world.npcs = D.world.npcs.filter((n) => n.id !== 'o44_lissa');
// (she stands by him until you take her down: `before`: only while that quest has not been taken)
D.world.npcs.push({ id: 'o44_lissa', role: 'event', place: 'o25_wreck', area: 'dig_country', name: 'Lissa Tarry', base: 'human_female', skin: 1, wear: { chest: 'cloth', boots: 'leather' },
  pos: P3(...POST_L), yaw: r2(Math.atan2(X.start[0] - POST_L[0], X.start[2] - POST_L[1])), before: 'o25_4' });
const up = P3(X.start[0], X.start[2]);
Object.assign(O, { start: [up[0], r2(up[1] + 0.2), up[2]], respawn: [up[0], r2(up[1] + 0.2), up[2]], yaw: r2(Math.atan2(POST_O[0] - up[0], POST_O[1] - up[2])),
  wagon: { at: X.wagon.at, yaw: X.wagon.yaw },
  lines: [
    X.lines[0],
    'At the top of the pass the ground shook. Rocks came down the slope, and one of them came down on the wagon.',
    'You wake in the grass with your ears ringing. Close by, a man is swearing at a broken wheel.',
  ] });
delete O.frame;

const Q = D.quests, S = D.world.quest_spots;
{ const B = Q.o25_1.goal.fire, a = Math.atan2(up[0] - B[0], up[2] - B[1]); S.o25_1.pos = P3(B[0] + Math.sin(a) * 1.7, B[1] + Math.cos(a) * 1.7); }      // (on the wagon's side of the woodpile)
S.o25_1.near = 'On the shoulder of the hill, a few steps west of the broken wagon.';
S.o25_3.near = 'Down the slope toward the dig camp, among the broken crates.';
S.o25_4 = { pos: P3(...POST_L), yaw: D.world.npcs[D.world.npcs.length - 1].yaw, area: 'dig_country', near: 'By the broken wagon.' };

Q.o25_1.goal.found = 'The logs catch. Smoke climbs into the sky where the whole valley can see it. Go back to Oswin.';
Q.o25_1.where = 'On the shoulder of the hill, west of the wagon';
Object.assign(Q.o25_1.talk, {
  offer: 'You\'re breathing. We\'re all breathing. I\'d not have bet on it. I stood on this leg while I had to, and now it won\'t hold me. Listen: just along the shoulder there\'s a beacon the camp keeps for the carters. Light it, and someone down at the dig will know there\'s trouble on the high road.',
  accepted: 'West along the shoulder, where the hill looks out over the valley. You\'ll see the woodpile.',
  declined: 'Take a breath, then. I\'ll still be here. Where would I go?',
  active: 'The beacon. Along the shoulder, to the west.',
  ready: 'There\'s the smoke. They\'ll see that from the dig, if anyone\'s looking up. They built that beacon after the first carts went missing on this road. Sandscars, mostly. Raiders out of the caves to the north. But whatever came out of that light, nobody ever warned me about.',
});
Q.o25_2.where = 'Down the hill, toward the dig camp';
Object.assign(Q.o25_2.talk, {
  offer: 'Hear that? Thornhounds again. Ordinary ones, this time. Half my salt meat went down the slope, and when they\'ve finished it they\'ll come up here for us. I\'ve no more swings in me, and Lissa\'s short of arrows. Go down and drive them off. Three of them should do it; the rest will think better of it.',
  accepted: 'Down the hill, that way. Pick one and stand your ground. Don\'t let them circle you.',
  active: '{left} more. Don\'t let them get behind you.',
  ready: 'That\'s the lot, or the lot with any nerve. The hounds never used to come this high, nor this bold. Something\'s stirring them down in the valley. The diggers say it\'s the noise they make. After today, I wonder.',
});
Q.o25_3.where = 'Down the slope toward the dig camp';
Object.assign(Q.o25_3.talk, {
  offer: 'When that rock hit us my strongbox went over the edge, with half the crates. It\'s down the slope, there. My ledger\'s in it: every coin the dig owes me. Fetch it for me. There\'s a coat in there that\'ll keep a claw out better than that shirt, and a draught or two. Keep them. You\'ve earned them twice over.',
  accepted: 'Down the slope, among the broken crates. It\'s iron-bound; you can\'t miss it.',
  active: 'The strongbox. Down the slope among the crates.',
});
Q.o25_4.where = 'Lissa is by the wagon; the dig camp is down in the valley to the west';
Q.o25_4.goal.label = 'Talk to Lissa';
Object.assign(Q.o25_4.talk, {
  offer: 'One more thing, and it\'s the big one. Lissa, my sister\'s girl. She can shoot, but she can\'t carry me, and she won\'t leave me on her own account. I want her behind walls before dark. Take her down to the dig camp. Their people will come up for me and the wagon. Ask for Teren Vosk, the scout. Tell him Oswin Tarry sent you.',
  accepted: 'She\'s right there, pretending she can\'t hear us. Then down the valley to the west: you\'ll see the camp\'s walls and its tower.',
  declined: 'Don\'t leave it too long. I don\'t want her up here at night.',
  active: 'Lissa, then the dig camp. Teren Vosk.',
  meet: 'I heard. He thinks I didn\'t. ... He\'ll be all right up here, won\'t he? They\'ll come for him? Then let\'s be quick, so they come quick.',
});
fs.writeFileSync(WFILE, JSON.stringify(W));
fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`r44: Oswin at ${osw.pos}, Lissa at ${S.o25_4.pos}; ${X.waves.length} waves of ${X.waves.map((w) => w.length).join(', ')}; the Riftborn ${D.bosses.o40_riftborn.max_health}`);
