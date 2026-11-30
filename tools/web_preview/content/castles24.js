// Round 24 (owner, 2026-11-30: "add castles here and there. accessible with enenies snd or quests"): seven castles in
// seven regions of the Frontier, each held by the region's band and wanted back by someone waiting outside.
//   - A castle: a square curtain wall (36 m), corner towers, a gate between two towers under an arch, a keep and a hall
//     at the back, tents, braziers, banners, racks and stores in the yard; on a flat pad (the land is levelled under it
//     and no trees grow there). Collision boxes for everything solid.
//   - Its garrison: a camp of the band (world.camps) in the yard, at the castle's level; they wake when you walk in and
//     come back a while after they fall.
//   - Its quest: the castellan in exile, by the road outside the gate: two steps, break the garrison (defeat 8 of the
//     band), then bring down its lord; a blue weapon and coins.
//   - (round 25) The keep is a tower you walk into and climb (content/keep25.js): stores on the ground floor, the
//     garrison's room on the first, and on the top, open to the sky, the castle's lord (a boss, always there) by a chest
//     that stays locked while the lord stands; the chest holds blue armour for your path, coins, a draught.
//   - On the map as a place of kind "castle".
// Names, people and stories are proposed lore. Run again at any time: it takes out what it added (ids c24_*), then adds.
// Run: node tools/web_preview/content/castles24.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const { keep } = require(path.join(__dirname, 'keep25.js'));
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const DEG = Math.PI / 180;
const b64 = (arr) => Buffer.from(new Int16Array(arr.map((v) => Math.max(-32768, Math.min(32767, Math.round(v))))).buffer).toString('base64');
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ take out what an earlier run added
const ours = (id) => typeof id === 'string' && id.startsWith('c24_');
W.frontier.parts = W.frontier.parts.filter((p) => !ours(p.id));
D.world.frontier.pads = D.world.frontier.pads.filter((p) => !(p.length > 5 && p[5] === 'c24'));
D.world.places = D.world.places.filter((p) => !ours(p.id));
D.world.camps = D.world.camps.filter((c) => !ours(c.id));
D.world.npcs = D.world.npcs.filter((n) => !ours(n.id));
D.world.world_bosses = D.world.world_bosses.filter((b) => !ours(b.id));
for (const k of Object.keys(D.quests)) if (ours(k)) delete D.quests[k];
for (const k of Object.keys(D.quest_givers)) if (ours(k)) delete D.quest_givers[k];
for (const k of Object.keys(D.bosses)) if (ours(k)) delete D.bosses[k];
for (const k of Object.keys(D.enemies)) if (ours(k)) delete D.enemies[k];
for (const k of Object.keys(D.progression.kill_xp)) if (ours(k)) delete D.progression.kill_xp[k];
D.world.chests = D.world.chests.filter((c) => !ours(c.id));
for (const k of Object.keys(D.chests)) if (ours(k)) delete D.chests[k];
for (const k of Object.keys(D.loot)) if (ours(k)) delete D.loot[k];
// (round 25) the keep: one shape for all seven
const KEEP = keep();
W.kit.c24_keep = KEEP.template;
const KX = 3.5, KZ = -9.0;                     // where the keep stands in the castle (its middle; the door faces the gate)
D.world.frontier.parts = W.frontier.parts.length;
// gathering trees and rocks taken from under a castle by an earlier run come back first
const ORIG = path.join(__dirname, '.orig', 'castles24.json');
if (fs.existsSync(ORIG)) {
  const back = JSON.parse(fs.readFileSync(ORIG, 'utf8')).nodes || [];
  for (const { i, n } of back) D.world.nodes.splice(i, 0, n);
}
const removedNodes = [];
const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);

let seed = 2499;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ------------------------------------------------------------------ the seven castles
const CASTLES = [
  { id: 'c24_thornwatch', name: 'Thornwatch Keep', area: 'hollow_vale', band: 'tombcutter', level: 11, colour: [92, 74, 58],
    who: ['Ser Aldous Brey', 'Castellan of Thornwatch, in exile', { base: 'human_male', skin: 1, wear: { chest: 'iron', legs: 'iron', boots: 'iron' } }],
    lord: { name: 'Mother Grieve', title: 'Tombcutter matron of Thornwatch', race: 'human', gender: 'female', weapon: 'staff' },
    text: { offer: 'The Tombcutters took Thornwatch while I was burying my brother. They dig under the keep now, for what the old lords buried. Thin their numbers: eight of them.', ready: 'Eight. Their matron will be furious; she won\'t abide losing diggers.', offer2: 'Mother Grieve runs the dig from the top of my keep, sitting on my father\'s strongbox. Bring her down and Thornwatch is mine again.', ready2: 'My keep. My brother\'s keep. Take this, from the armoury they never found.' } },
  { id: 'c24_briarhold', name: 'Briarhold', area: 'thornwood', band: 'poacher', level: 19, colour: [70, 92, 52],
    who: ['Wenlow Gait', 'Former warden of Briarhold', { base: 'veyli_female', skin: 1, wear: { chest: 'leather', boots: 'leather' } }],
    lord: { name: 'Corvin Snare', title: 'Poacher-lord of Briarhold', race: 'veyli', gender: 'male', weapon: 'bow' },
    text: { offer: 'Briarhold kept the Thornwood safe for a hundred years. Now the poachers keep their cages in its yard. Cut down eight of them.', ready: 'Eight. Corvin will be counting the empty cages now.', offer2: 'Corvin Snare sits on the top of the keep counting pelts, by the warden\'s chest. End him.', ready2: 'The cages are open. The wood will remember who opened them. Here, for your trouble.' } },
  { id: 'c24_redsand', name: 'Redsand Fort', area: 'ochre_wastes', band: 'sandscar', level: 23, colour: [168, 92, 48],
    who: ['Captain Ilse Moran', 'Commander of Redsand, without a fort', { base: 'human_female', skin: 2, wear: { chest: 'iron', gloves: 'iron', boots: 'iron' } }],
    lord: { name: 'Vashka Redscar', title: 'Sandscar warlord of Redsand', race: 'keth', gender: 'male', weapon: 'axe' },
    text: { offer: 'The Sandscar walked in through the gate we opened for a caravan. Fourteen of my riders are buried behind the wall. Eight of theirs, for a start.', ready: 'Good. Vashka will hear of it before sundown.', offer2: 'Vashka Redscar holds the top of the keep, and our pay chest with it. He fights like the sand: everywhere at once. Bring him down.', ready2: 'Redsand is ours. I will write your name on the gate. And take this.' } },
  { id: 'c24_highcrag', name: 'Highcrag Castle', area: 'greyspine', band: 'slagborn', level: 29, colour: [86, 82, 96],
    who: ['Lady Maren Holt', 'Of Highcrag, lately of nowhere', { base: 'human_female', skin: 0, wear: { chest: 'steel', legs: 'iron', boots: 'iron' } }],
    lord: { name: 'Ogrin Slagjaw', title: 'Slagborn chief of Highcrag', race: 'brann', gender: 'male', weapon: 'hammer' },
    text: { offer: 'The Slagborn want Highcrag for its forges. They work my smiths in chains. Free the yard of eight of them.', ready: 'Eight. Ogrin will be on the top of the keep, roaring for more.', offer2: 'Ogrin Slagjaw keeps the top of the keep, and the smiths\' best work in a chest beside him. He hits like a falling bell. Bring him down and the smiths go home.', ready2: 'The forges are cold for the first time in a month, and quiet. Take this; the smiths made it for you.' } },
  { id: 'c24_saltmarrow', name: 'Saltmarrow Keep', area: 'drowned_coast', band: 'wrecker', level: 32, colour: [52, 86, 112],
    who: ['Harbourmaster Tobin Vey', 'Keeper of Saltmarrow\'s light, dispossessed', { base: 'nymari_male', skin: 1, wear: { chest: 'leather', boots: 'leather' } }],
    lord: { name: 'Black Esk', title: 'Wrecker captain of Saltmarrow', race: 'nymari', gender: 'female', weapon: 'spear' },
    text: { offer: 'Saltmarrow\'s light brought ships home. The wreckers use it now to bring them onto the rocks. Eight of them, please.', ready: 'Eight fewer on the walls. Black Esk will be watching for you now.', offer2: 'Black Esk keeps the top of the keep, where the light is tended, and the salvage chest. Put her down and I will light it true again.', ready2: 'The light burns true tonight. The sea thanks you, and so do I.' } },
  { id: 'c24_greenhallow', name: 'Greenhallow', area: 'the_greening', band: 'tombcutter', level: 47, colour: [64, 104, 64],
    who: ['Old Lord Fennick', 'The last of the Greenhallow line', { base: 'human_male', skin: 0, wear: { chest: 'cloth', boots: 'leather' } }],
    lord: { name: 'The Rootwarden', title: 'Tombcutter lord of Greenhallow', race: 'keth', gender: 'male', weapon: 'mace' },
    text: { offer: 'The Tombcutters found my family\'s crypt under Greenhallow. They are breaking it open, grave by grave. Stop eight of them.', ready: 'Eight. The one they call the Rootwarden will know you are coming.', offer2: 'The Rootwarden leads them from the top of the keep, with what they took from the crypt in a chest at his feet. Bury him.', ready2: 'My fathers can rest. So can I, now. Take this from their armoury.' } },
  { id: 'c24_cinderfall', name: 'Cinderfall Castle', area: 'ashen_marches', band: 'deserter', level: 52, colour: [112, 52, 44],
    who: ['Marshal Hedra Coale', 'Of the Cindermaw, holding a line that moved', { base: 'brann_female', skin: 1, wear: { chest: 'steel', gloves: 'steel', legs: 'steel', boots: 'steel' } }],
    lord: { name: 'Captain Roak', title: 'Deserter captain of Cinderfall', race: 'human', gender: 'male', weapon: 'sword' },
    text: { offer: 'Cinderfall was our last hold before the Reach. The deserters let the blight in and themselves after it. Eight of them.', ready: 'Eight. Roak will be pacing the top of his keep now.', offer2: 'Captain Roak was one of ours. He ran first, and ran here. He keeps the top of the keep and the war chest. Finish it.', ready2: 'Cinderfall holds again. The line holds. Here, soldier.' } },
];

// ------------------------------------------------------------------ where a castle can stand
const HALF = 17, PAD = 30;
function siteFor(C) {
  const seg = D.world.frontier.segments.findIndex((s) => s.id === C.area);
  const T = W.frontier.terrain;
  const x0 = T.x0, z0 = T.z0, w = T.nx * T.cell, h = T.nz * T.cell;
  const avoid = [];
  for (const p of D.world.places) avoid.push([p.pos[0], p.pos[1], p.kind === 'territory' ? 70 : (p.r || 10) + 45]);
  for (const c of D.world.camps) avoid.push([c.pos[0], c.pos[2], 55]);
  for (const b of D.world.world_bosses) avoid.push([b.pos[0], b.pos[2], 60]);
  for (const s of D.world.waystones) avoid.push([s.pos[0], s.pos[1], 50]);
  for (const n of D.world.npcs) avoid.push([n.pos[0], n.pos[2], 45]);
  for (const s of Object.values(D.world.quest_spots)) avoid.push([s.pos[0], s.pos[2], 35]);
  for (const pk of D.world.pockets || []) if (pk.pos) avoid.push([pk.pos[0], pk.pos[pk.pos.length - 1], 38]);
  const nodes = (D.world.nodes || []).map((n) => [n.pos[0], n.pos[1], PAD + 4]);
  for (const p of D.world.frontier.pads) avoid.push([p[0], p[1], p[2] + PAD + 10]);
  let best = null;
  // (looser each pass where the land is crowded: the last lets gathering trees and rocks go from under the castle)
  for (let k = 0; k < 90000 && !(best && k >= 30000 * (best.pass + 1)); k++) {
    const pass = Math.floor(k / 30000), loose = [1, 0.75, 0.6][pass], flatMax = [7, 9, 11][pass];
    const x = x0 + rnd() * w, z = z0 + rnd() * h;
    if (land.segmentAt(x, z) !== seg || !land.inside(x, z)) continue;
    if (avoid.some(([a, b, r]) => Math.hypot(a - x, b - z) < r * loose)) continue;
    if (pass < 2 && nodes.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) continue;
    let lo = Infinity, hi = -Infinity, wet = false, barred = false;
    for (let r = 0; r <= PAD + 8; r += 6) for (let a = 0; a < 6.28; a += 0.5) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = land.rawHeight(px, pz), wl = land.waterAt(px, pz);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
      if (wl !== null && y < wl + 0.5) wet = true;
      const bar = land.barrierAt(px, pz); if (bar && bar.depth > -4) barred = true;
      if (!land.inside(px, pz)) wet = true;
    }
    if (wet || barred || hi - lo > flatMax) continue;
    const road = land.roadDist(x, z);
    if (road < PAD + 6) continue;
    const score = (hi - lo) + Math.max(0, road - 60) * 0.08;
    if (!best || score < best.score) best = { x, z, score, y: land.rawHeight(x, z), road, pass };
  }
  if (!best) throw new Error('no site for ' + C.name);
  // the gate faces the nearest road
  let face = 0, nearest = Infinity;
  for (let a = 0; a < 6.28; a += 0.1) for (let r = 20; r < 160; r += 10) {
    const d = land.roadDist(best.x + Math.sin(a) * r, best.z + Math.cos(a) * r);
    if (d < 4 && r < nearest) { nearest = r; face = a; }
  }
  best.yaw = face;
  return best;
}

// ------------------------------------------------------------------ build one
const WOOD = [118, 84, 52], STONE = [255, 255, 255];
function build(C, site) {
  const { x: cx, z: cz, y: cy, yaw: psi } = site;
  const inst = {}, cols = [];
  const rot = (lx, lz) => [lx * Math.cos(psi) + lz * Math.sin(psi), -lx * Math.sin(psi) + lz * Math.cos(psi)];
  const add = (id, kind, row) => { (inst[id] = inst[id] || { k: kind, rows: [] }).rows.push(row); };
  // a piece at local (lx, lz), turned `ly` more than the castle, sized (sx, sy, sz), tinted
  const F = (id, lx, lz, y, ly, sx, sy, sz, col = STONE, ax = 0) => { const [x, z] = rot(lx, lz); add(id, 'f', [x * 100, y * 100, z * 100, ax * 1000, (psi + ly) * 1000, 0, sx * 100, sy * 100, sz * 100, ...col]); };
  const S = (id, lx, lz, y, ly, s = 1) => { const [x, z] = rot(lx, lz); add(id, 's', [x * 100, y * 100, z * 100, (psi + ly) * 1000, s * 1000]); };
  const deg = (a) => { const d = (a / DEG) % 360; return d >= 180 ? d - 360 : d < -180 ? d + 360 : d; };   // (fits the packed numbers)
  const box = (lx, lz, y, sx, sy, sz, ly = 0, cam = true) => { const [x, z] = rot(lx, lz); cols.push([x * 100, y * 100, z * 100, sx * 100, sy * 100, sz * 100, deg(psi + ly) * 100, cam ? 1 : 0]); };
  const tilted = [];
  const tbox = (lx, lz, y, sx, sy, sz, pitch, ly, cam) => { const [x, z] = rot(lx, lz); tilted.push([x * 100, y * 100, z * 100, sx * 100, sy * 100, sz * 100, pitch * 100, deg(psi + ly) * 100, cam ? 1 : 0]); };
  const inKeep = (lx, lz, m = 0) => Math.abs(lx - KX) < KEEP.O + m && Math.abs(lz - KZ) < KEEP.O + m;
  const H = HALF, WALL_H = 1.25, TOWER = 1.0;
  // corner towers
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    F('tower_stone', sx * H, sz * H, -0.3, Math.floor(rnd() * 4) * Math.PI / 2, TOWER, 1.08, TOWER);
    box(sx * H, sz * H, 3.6, 4.8, 7.9, 4.8);
  }
  // walls: along each side between the towers; the front (+z) has the gate in the middle
  const wall = (a, b, fixed, alongX) => {
    const len = b - a, n = Math.max(1, Math.round(len / 4)), seg = len / n;
    for (let k = 0; k < n; k++) {
      const m = a + seg * (k + 0.5);
      const [lx, lz] = alongX ? [m, fixed] : [fixed, m];
      F('wall_stone', lx, lz, -0.4, alongX ? 0 : Math.PI / 2, seg / 4 + 0.02, WALL_H, 1.0);
    }
    const mid = (a + b) / 2, [lx, lz] = alongX ? [mid, fixed] : [fixed, mid];
    box(lx, lz, 2.0, alongX ? len : 1.2, 4.8, alongX ? 1.2 : len);
  };
  const inner = H - 2.5;
  wall(-inner, inner, -H, true);                       // back
  wall(-inner, inner, -H, false);                      // left
  wall(-inner, inner, H, false);                       // right
  wall(-inner, -3.4, H, true); wall(3.4, inner, H, true);   // front, either side of the gate
  // the gate: two towers and an arch between them
  for (const s of [-1, 1]) { F('tower_stone', s * 4.6, H, -0.3, s > 0 ? 0 : Math.PI, 0.7, 0.9, 0.7); box(s * 4.6, H, 3.0, 3.4, 6.6, 3.4); }
  F('arch', 0, H, 0, 0, 1.0, 1.0, 1.4);
  for (const s of [-1, 1]) box(s * 2.65, H, 3.0, 0.6, 6.2, 1.6);
  // the keep (round 25: you walk in and climb it, content/keep25.js) and the hall at the back
  S('c24_keep', KX, KZ, 0, 0, 1);
  for (const b of KEEP.boxes) {
    if (b.pitch) tbox(KX + b.c[0], KZ + b.c[2], b.c[1], b.s[0], b.s[1], b.s[2], b.pitch, b.yaw * DEG, b.cam);
    else box(KX + b.c[0], KZ + b.c[2], b.c[1], b.s[0], b.s[1], b.s[2], b.yaw * DEG, b.cam);
  }
  for (const [id, x, z, y, yaw, sc = 1] of KEEP.props) S(id, KX + x, KZ + z, y, yaw, sc);
  for (const [x, z] of KEEP.banners) F('cloth', KX + x, KZ + z, 7.7, 0, 1.25, 1.65, 1, C.colour);
  F('house_stone', -8.5, -H + 6, 0, 0, 1.25, 1.2, 1.1);
  box(-8.5, -H + 6, 3.4, 7.4, 6.8, 7.3);
  // banners inside the gate, in the band's colour (and on the keep's front, above)
  for (const [lx, lz] of [[-3.5, H - 3.5], [3.5, H - 3.5]]) {
    S('banner_pole', lx, lz, 0, Math.PI / 2, 1.0);
    F('cloth', lx, lz, 3.6, Math.PI / 2, 1.05, 1.15, 1, C.colour);
    box(lx, lz, 1.9, 0.25, 3.8, 0.25, 0, false);
  }
  // the yard: tents, braziers, racks, stores, a cart
  for (const [lx, lz, ly] of [[11.5, 2, -Math.PI / 2], [13.2, -6.5, -Math.PI / 2], [11, 7.5, -Math.PI / 2], [-11, 9, Math.PI / 2]]) {
    S('tent', lx, lz, 0, ly, 1.0); box(lx, lz, 1.0, 2.4, 2.0, 2.8, ly);
  }
  for (const [lx, lz] of [[-5, 4], [5, 4], [-5, -4], [12.5, -1.5]]) {
    S('brazier', lx, lz, 0, 0, 1.0); S('flame', lx, lz, 1.0, 0, 0.7); box(lx, lz, 0.5, 0.8, 1.0, 0.8, 0, false);
  }
  for (const [lx, lz, ly] of [[-12.5, 1, Math.PI / 2], [-12.5, -3, Math.PI / 2]]) { S('rack', lx, lz, 0, ly, 1.0); box(lx, lz, 1.0, 2.0, 2.0, 0.66, ly, false); }
  for (const [lx, lz] of [[-12, 13], [-10.6, 13.6], [12.8, 13], [-13, -9], [13, -12.5]]) {
    if (rnd() < 0.5) { S('barrel', lx, lz, 0, rnd() * 6.28, 1.0); box(lx, lz, 0.45, 0.66, 0.9, 0.66); }
    else { S('crate', lx, lz, 0.4, rnd() * 6.28, 0.8); box(lx, lz, 0.4, 0.8, 0.8, 0.8); }
    S('sack', lx + 0.7, lz + 0.3, 0, rnd() * 6.28, 1.0);
  }
  S('cart', -6.5, 11.5, 0, 0.6, 1.0); { const [mx, mz] = [-6.5 + Math.sin(0.6) * 0.75, 11.5 + Math.cos(0.6) * 0.75]; box(mx, mz, 0.8, 1.8, 1.6, 3.9, 0.6); }
  S('hay', -8.6, 13.2, 0, 0.3, 1.1); S('hay', -9.2, 12.2, 0.45, 1.1, 1.0);
  S('anvil', 13.2, -10.5, 0, 0.4, 1.2); S('well', -1.5, 1.8, 0, 0.5, 0.9); box(-1.5, 1.8, 1.4, 2.4, 2.8, 1.9, 0.5);
  for (let k = 0; k < 60; k++) {                                   // the yard is trodden earth and old paving
    const lx = (rnd() - 0.5) * 26, lz = (rnd() - 0.5) * 28;
    const kind = rnd() < 0.5 ? 'flagstone_a' : 'flagstone_b', turn = rnd() * 6.28, size = 0.9 + rnd() * 0.4;
    if (inKeep(lx, lz, 0.6)) continue;                               // (the keep has its own floor)
    S(kind, lx, lz, 0.02, turn, size);
  }
  for (let k = 0; k < 18; k++) {                                   // and weeds along the walls outside
    const a = rnd() * 6.28, r = H + 2 + rnd() * 3, lx = Math.cos(a) * r, lz = Math.sin(a) * r;
    if (lz > H && Math.abs(lx) < 6) continue;
    S(rnd() < 0.5 ? 'grass_clump' : 'tall_grass', lx, lz, 0, rnd() * 6.28, 1 + rnd() * 0.6);
  }
  const instances = {};
  for (const [id, v] of Object.entries(inst)) instances[id] = { k: v.k, n: v.rows.length, d: b64(v.rows.flat()) };
  return { id: C.id, centre: [r2(cx), r2(cy), r2(cz)], instances, colliders: { o: [cx, cy, cz], d: b64(cols.flat()), t: b64(tilted.flat()) }, fires: [] };
}

// ------------------------------------------------------------------ the people, the garrison, the quest
const xpFor = (L) => Math.round(6 * L + 0.9 * L * L), coinsFor = (L) => Math.round(5 * L + 20);
const wpn = ['sword', 'axe', 'mace', 'spear', 'bow', 'staff', 'dagger', 'crossbow', 'wand', 'hammer'];
const made = [];
for (const C of CASTLES) {
  const site = siteFor(C);
  // the land is levelled under it (the land's own height at the middle), and no trees grow there
  D.world.frontier.pads.push([r2(site.x), r2(site.z), PAD, r2(site.y), 14, 'c24']);
  D.world.nodes.forEach((n, i) => { if (Math.hypot(n.pos[0] - site.x, n.pos[1] - site.z) < PAD + 2) removedNodes.push({ i, n }); });
  const gone = new Set(removedNodes.map((r) => r.n));
  D.world.nodes = D.world.nodes.filter((n) => !gone.has(n));
  const part = build(C, site);
  W.frontier.parts.push(part);
  const at = (lx, lz) => { const c = Math.cos(site.yaw), s = Math.sin(site.yaw); return [site.x + lx * c + lz * s, site.z - lx * s + lz * c]; };
  const seg = D.world.frontier.segments.find((s) => s.id === C.area);
  const door = at(KX, KZ + KEEP.O + 2.5);              // (round 25: in front of the keep's door, for the Lab's travel page)
  D.world.places.push({ id: C.id, name: C.name, kind: 'castle', area: C.area, pos: [r2(site.x), r2(site.z)], r: 24, discover: 60,
    door: [r2(door[0]), r2(door[1]), r2(site.yaw + Math.PI)],
    levels: [C.level - 2, C.level + 1], blurb: `${C.name}: a castle held by the ${C.band[0].toUpperCase() + C.band.slice(1)}s.` });
  // the garrison
  const roles = ['cutthroat', 'cutthroat', 'cutthroat', 'archer', 'archer', 'brute', 'brute', 'cutthroat', 'archer'];
  const spots = [[-6, 8], [6, 9], [0, 4], [-9, -2], [11, -0.5], [-6, -3], [7, 1.5], [-8, 5], [8, 6]];
  const members = roles.map((role, k) => {
    const [x, z] = at(spots[k][0] + (rnd() - 0.5), spots[k][1] + (rnd() - 0.5));
    return { id: `${C.band}_${role}`, pos: [r2(x), r2(site.y), r2(z)], yaw: r2(site.yaw + (rnd() - 0.5)), ...(k === 6 ? { elite: true } : {}) };
  });
  D.world.camps.push({ id: C.id + '_garrison', area: C.area, segment: C.area, faction: C.band, name: `${C.name} garrison`, level: C.level,
    pos: [r2(site.x), r2(site.y), r2(site.z)], r: 15, members });
  // the castle's lord: a boss on the top of the keep (round 25: always there; the second step counts it)
  const bossId = C.id + '_lord';
  const e = JSON.parse(JSON.stringify(D.enemies[`${C.band}_chief`] || D.enemies.sandscar_chief));
  Object.assign(e, { name: C.lord.name, race: C.lord.race, weapon: C.lord.weapon, group: C.band, role: 'chief', boss: true, max_health: 2600, level: 10, help_radius: 30 });
  e.look = Object.assign({}, e.look, { gender: C.lord.gender });
  delete e.moves;
  D.enemies[bossId] = e;
  D.progression.kill_xp[bossId] = 1500;
  const sweep = { kind: 'cone', name: 'Sweeping Blow', range: 5.0, angle: 110, windup: 0.8, damage: 32, knockback: 3.0, every: 7.0, fx: 'stone' };
  const quake = { kind: 'ring', name: 'Ground Breaker', radius: 5.5, windup: 1.1, damage: 44, knockback: 4.5, every: 10.0, range: 7.0 };
  const name = C.lord.name;
  D.bosses[bossId] = {
    body: 'person', enemy: bossId, name, title: C.lord.title, faction: C.band, level: 10, wake_in: 2.0, loot: 'r23_boss',
    blurb: `${name} holds ${C.name}.`,
    lines: { call: `${name} calls the garrison!`, rage: `${name} roars and fights harder.`, reset: `${name} lets you go, for now.`, down: `${name} falls. ${C.name} is free.`,
      hint: 'Step out of the sweep and the ring; when the garrison comes, deal with them first.' },
    phases: [
      { at: 1.0, moves: [sweep, Object.assign({}, quake, { every: 12.0 })] },
      { at: 0.6, enter: [{ kind: 'call', roles: ['cutthroat', 'archer'], line: `${name} calls the garrison!` }], mechanic: { kind: 'bristle', taken: 0.6, label: 'Covered', icon: 'guard' }, moves: [sweep, quake] },
      { at: 0.3, roar: 1.5, line: `${name} roars and fights harder.`, moves: [Object.assign({}, sweep, { every: 5.5 }), Object.assign({}, quake, { every: 8.0 })] },
    ],
  };
  const [bx, bz] = at(KX + KEEP.lord[0], KZ + KEEP.lord[1]);
  D.world.world_bosses.push({ id: bossId, base: bossId, level: C.level + 1, area: C.area, pos: [r2(bx), r2(site.y + KEEP.F2 + 0.05), r2(bz)], r: 6.5, yaw: r2(site.yaw), high: true });
  // its chest, by the parapet behind it: locked while the lord stands; blue armour for your path (the castle's level
  // picks the kind: leather, mail, plate), coins, a draught, maybe a tonic
  const [kx, kz] = at(KX + KEEP.chest[0], KZ + KEEP.chest[1]);
  const chestId = C.id + '_chest', table = C.id + '_keep';
  D.world.chests.push({ id: chestId, pos: [r2(kx), r2(site.y + KEEP.F2), r2(kz)], yaw: r2(site.yaw), area: C.area, guard: bossId });
  D.chests[chestId] = { coins: 0, items: ['healing_draught'], table, text: `On the top of the keep of ${C.name}.` };
  D.loot[table] = { coins: [C.level * 6, C.level * 9], zone: 'world', boss: true,
    items: [{ set: C.level < 15 ? 'leather' : C.level < 30 ? 'iron' : 'steel', chance: 1, rarity: 'blue' }, { item: 'ironskin_tonic', chance: 0.5, count: [1, 1] }] };
  // the castellan outside, by the road
  const [gx, gz] = at(3.5, HALF + 13);
  const giverId = C.id + '_castellan', [gname, gtitle, look] = C.who;
  D.quest_givers[giverId] = { name: gname, title: gtitle, look: { base: look.base, skin: look.skin || 0, wear: look.wear || {} } };
  const gy = land.groundY(gx, gz);
  D.world.npcs.push({ id: giverId, role: 'giver', place: C.id, area: C.area, name: gname, title: gtitle, base: look.base, skin: look.skin || 0, wear: look.wear || {},
    pos: [r2(gx), r2(gy) + 0.05, r2(gz)], yaw: r2(site.yaw + Math.PI) });
  const band = C.band[0].toUpperCase() + C.band.slice(1) + 's';
  const common = { line: C.id, line_name: C.name, of: 2, giver: giverId, frontier: true,
    buttons: { accept: 'I\'ll do it', decline: 'Not now', hand_in: 'It\'s done', bye: 'Goodbye' } };
  D.quests[C.id + '_1'] = Object.assign({}, common, { name: `${C.name}: the garrison`, step: 1, requires: [],
    goal: { kind: 'defeat', faction: C.band, count: 8, label: `${band} defeated`, area: C.area }, where: `${C.name}, behind me`, level: C.level,
    reward: { items: [], coins: coinsFor(C.level), xp: xpFor(C.level) },
    talk: { offer: C.text.offer, accepted: 'The gate stands open; they never shut it. Go carefully.', declined: 'I will be here. I have nowhere else.',
      active: '{left} more.', ready: C.text.ready, full: 'Make room in your pack first.', done: 'There is more to do.' } });
  const blue = INV.rollMod(pick(wpn), 'blue', rnd);
  D.quests[C.id + '_2'] = Object.assign({}, common, { name: `${C.name}: its lord`, step: 2, requires: [C.id + '_1'],
    goal: { kind: 'slay', boss: bossId, count: 1, label: `Defeat ${name}` }, where: `The top of the keep of ${C.name}`, level: C.level + 1,
    reward: { items: [blue], coins: coinsFor(C.level) * 3, xp: xpFor(C.level) * 2 },
    talk: { offer: C.text.offer2, accepted: `${name} keeps to the top of the keep, by the strongbox. The stairs go up inside, along the walls. Bring help if you have it.`, declined: 'Not yet, then.',
      active: `${name} waits on the top of the keep.`, ready: C.text.ready2, full: 'Make room in your pack first.', done: `${C.name} is ours again. You are welcome here.` } });
  made.push(`${C.name} (${C.area}, level ${C.level}): ${Math.round(site.x)}, ${Math.round(site.z)}, ${Math.round(site.road)} m from a road (pass ${site.pass})`);
}
D.world.frontier.parts = W.frontier.parts.length;
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify({ nodes: removedNodes }));
fs.writeFileSync(WFILE, JSON.stringify(W));
fs.writeFileSync(DFILE, JSON.stringify(D));
console.log(`castles: ${made.length}`);
for (const m of made) console.log('  ' + m);
