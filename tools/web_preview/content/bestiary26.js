// Round 26 (owner, 2026-11-30, with nine packs of models: "mix and match. replace some of the current repetitive ones.
// use the best looking ones"). The models: assets/models/creatures/<pack>/*.glb (the owner's, unrigged, vertex colours,
// Z up, metres).
//   1. Each chosen model becomes a creature body in data/creatures.json (`fam_<name>`), cut into rigid pieces by where
//      they sit so the existing motion plans move it (creature_anim.js): four-legged beasts and riders (`quad`: body,
//      head, tail, four legs with knees), many-legged crawlers (`hexapod`), the wasp (`flyer`), people and things that
//      stand (`biped`: body, head, arms, legs; robed or floating ones keep their legs still), the worm (`totem`).
//      Sizes are brought down to fit the world (a wolf 1.3 m at the shoulder, not 2 m).
//   2. Each becomes a creature that fights (`fam_*` in `wildlife`): a pack hunter, a heavy that warns and charges, a
//      shooter or caster that keeps its distance, or an ambusher; its numbers are those of the beast it stands in for.
//   3. Each region from the Hollow Vale on gets its own families, and up to half of the beasts that were the same
//      everywhere (Thornhounds, Crag Horns, Thornspitters, Stonetossers, Sporebacks, Duskhorns, Ashhounds) become them;
//      territory chiefs stay, and so do enough of any kind a quest there asks for. All names are proposed lore.
// Run again at any time: it puts back the packs it changed (content/.orig/bestiary26.json) and the bodies it made, then
// makes them again. Run: node tools/web_preview/content/bestiary26.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const { readGlb } = require(path.join(__dirname, 'glb26.js'));
const MODELS = path.resolve(HERE, '../../assets/models/creatures');
const DFILE = path.join(HERE, 'combat_data.json'), CFILE = path.join(HERE, 'data/creatures.json');
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const CR = JSON.parse(fs.readFileSync(CFILE, 'utf8'));
const ORIG = path.join(__dirname, '.orig', 'bestiary26.json');
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ put back what an earlier run changed
const ours = (id) => typeof id === 'string' && id.startsWith('fam_');
for (const k of Object.keys(CR.species)) if (ours(k)) delete CR.species[k];
for (const k of Object.keys(D.wildlife)) if (ours(k)) delete D.wildlife[k];
for (const k of Object.keys(D.levels.wild)) if (ours(k)) delete D.levels.wild[k];
for (const k of Object.keys(D.loot)) if (ours(k)) delete D.loot[k];
for (const k of Object.keys(D.progression.kill_xp)) if (ours(k)) delete D.progression.kill_xp[k];
if (fs.existsSync(ORIG)) {
  const O = JSON.parse(fs.readFileSync(ORIG, 'utf8'));
  for (const { i, species, chief } of O.pockets || []) if (D.world.pockets[i]) { D.world.pockets[i].species = species; if (chief) D.world.pockets[i].chief = chief; }
  for (const o of O.territories || []) { const t = D.world.territories.find((x) => x.id === o.id); if (t) { Object.assign(t, o); delete t.family; } }
  for (const o of O.places || []) { const pl = D.world.places.find((x) => x.id === o.id); if (pl) Object.assign(pl, o); }
}
delete D.bestiary;

// ------------------------------------------------------------------ the chosen ones
// [id, pack/file, name, plan, height (m, after scaling), role, stands in for, extras]
// role: pack (circles and darts), heavy (warns, charges), shoot (keeps its distance; projectile), ambush (still until near)
const LIST = [
  ['blight_wolf', 'Blighted_Beasts/Blight_Wolf', 'Blight Wolf', 'quad', 1.35, 'pack', 'thornhound', { yaw: 90 }],
  ['plague_boar', 'Blighted_Beasts/Plague_Boar', 'Plague Boar', 'quad', 1.25, 'heavy', 'craghorn', { yaw: 90 }],
  ['rot_bear', 'Blighted_Beasts/Rot_Bear', 'Rot Bear', 'quad', 2.0, 'heavy', 'duskhorn', { yaw: 90, size: 1.0 }],
  ['alpha_ravager', 'Blighted_Beasts/Alpha_Ravager', 'Alpha Ravager', 'quad', 2.7, 'heavy', 'duskhorn', { yaw: 90, hp: 1.4 }],
  ['bone_stalker', 'Blighted_Beasts/Bone_Stalker', 'Bone Stalker', 'quad', 1.6, 'pack', 'ashhound', { yaw: 90 }],
  ['brood_guard', 'Chitin_Swarm/Brood Guard', 'Chitin Brood Guard', 'hexapod', 1.5, 'heavy', 'craghorn', {}],
  ['chitin_reaver', 'Chitin_Swarm/Chitin Reaver', 'Chitin Reaver', 'biped', 2.3, 'pack', 'thornhound', { hp: 1.3 }],
  ['venom_spitter', 'Chitin_Swarm/Venom Spitter', 'Venom Spitter', 'hexapod', 1.0, 'shoot', 'thornspitter', { projectile: 'spore' }],
  ['burrower', 'Chitin_Swarm/Burrower', 'Burrower', 'totem', 2.0, 'ambush', 'craghorn', {}],
  ['winged_hunter', 'Chitin_Swarm/Winged Hunter', 'Winged Hunter', 'flyer', 1.1, 'pack', 'thornhound', { hover: 1.1 }],
  ['crystal_elemental', 'Elementals/Crystal_Elemental', 'Crystal Elemental', 'biped', 2.6, 'heavy', 'duskhorn', {}],
  ['frost_wraith', 'Elementals/Frost_Wraith', 'Frost Wraith', 'biped', 2.4, 'shoot', 'stonetosser', { robe: true, projectile: 'shard' }],
  ['magma_brute', 'Elementals/Magma_Brute', 'Magma Brute', 'biped', 2.5, 'heavy', 'duskhorn', { hp: 1.2 }],
  ['stone_guardian', 'Elementals/Stone_Guardian', 'Stone Guardian', 'biped', 2.3, 'ambush', 'craghorn', { hp: 1.3 }],
  ['storm_spirit', 'Elementals/Storm_Spirit', 'Storm Spirit', 'biped', 2.4, 'shoot', 'stonetosser', { robe: true, projectile: 'spark' }],
  ['bloom_matron', 'Fungal_Brood/Bloom_Matron', 'Bloom Matron', 'totem', 2.2, 'shoot', 'sporeback', { projectile: 'spore', hp: 1.6 }],
  ['fungal_brute', 'Fungal_Brood/Fungal_Brute', 'Fungal Brute', 'biped', 2.2, 'heavy', 'craghorn', {}],
  ['root_crawler', 'Fungal_Brood/Root_Crawler', 'Root Crawler', 'hexapod', 0.9, 'pack', 'thornhound', {}],
  ['spore_caster', 'Fungal_Brood/Spore_Caster', 'Spore Caster', 'biped', 2.3, 'shoot', 'sporeback', { robe: true, projectile: 'spore' }],
  ['sporeling', 'Fungal_Brood/Sporeling', 'Sporeling', 'biped', 1.05, 'pack', 'thornhound', { hp: 0.8 }],
  ['keth_spearman', 'Keth_Raiders/Spearman', 'Keth Raider', 'biped', 2.4, 'pack', 'thornhound', { hp: 1.4 }],
  ['keth_archer', 'Keth_Raiders/Archer', 'Keth Archer', 'biped', 2.0, 'shoot', 'thornspitter', { projectile: 'arrow' }],
  ['keth_assassin', 'Keth_Raiders/Assassin', 'Keth Knife', 'biped', 2.1, 'ambush', 'thornhound', { hp: 1.5 }],
  ['keth_mystic', 'Keth_Raiders/Sand_Mystic', 'Sand Mystic', 'biped', 2.4, 'shoot', 'stonetosser', { robe: true, projectile: 'orb' }],
  ['keth_captain', 'Keth_Raiders/Raider_Captain', 'Keth Raid Captain', 'biped', 2.4, 'heavy', 'duskhorn', {}],
  ['grave_knight', 'Undead/Grave_Knight', 'Grave Knight', 'biped', 2.5, 'heavy', 'duskhorn', { hp: 1.2 }],
  ['lich', 'Undead/Lich', 'Lich', 'biped', 2.6, 'shoot', 'stonetosser', { robe: true, projectile: 'shade', hp: 1.3 }],
  ['skeleton_archer', 'Undead/Skeleton_Archer', 'Skeleton Archer', 'biped', 2.0, 'shoot', 'thornspitter', { projectile: 'arrow' }],
  ['skeleton_rider', 'Undead/Skeleton_Rider', 'Skeleton Rider', 'quad', 2.6, 'heavy', 'craghorn', {}],
  ['skeleton_warrior', 'Undead/Skeleton_Warrior', 'Skeleton Warrior', 'biped', 1.95, 'pack', 'thornhound', { hp: 1.3 }],
  ['wraith', 'Undead/Wraith', 'Wraith', 'biped', 2.2, 'ambush', 'ashhound', { robe: true }],
  ['veyli_skirmisher', 'Veyli_Hunters/Skirmisher', 'Mire-clan Skirmisher', 'biped', 1.9, 'pack', 'thornhound', { hp: 1.3 }],
  ['veyli_harpooner', 'Veyli_Hunters/Harpooner', 'Mire-clan Harpooner', 'biped', 2.4, 'shoot', 'thornspitter', { projectile: 'bolt' }],
  ['veyli_scaleguard', 'Veyli_Hunters/Scale_Guard', 'Mire-clan Scale Guard', 'biped', 2.0, 'heavy', 'craghorn', {}],
  ['veyli_shaman', 'Veyli_Hunters/Swamp_Shaman', 'Mire-clan Shaman', 'biped', 2.2, 'shoot', 'sporeback', { projectile: 'spore' }],
  ['veyli_rider', 'Veyli_Rider/Beast_Rider', 'Mire-clan Rider', 'quad', 2.4, 'heavy', 'duskhorn', {}],
  ['void_hound', 'Voidborn/Void_Hound', 'Void Hound', 'quad', 1.25, 'pack', 'ashhound', {}],
  ['rift_stalker', 'Voidborn/Rift_Stalker', 'Rift Stalker', 'biped', 2.4, 'ambush', 'ashhound', { hp: 1.3 }],
  ['maw_horror', 'Voidborn/Maw_Horror', 'Maw Horror', 'totem', 1.9, 'shoot', 'stonetosser', { projectile: 'shade', hover: 0.4 }],
  ['hollow_caster', 'Voidborn/Hollow_Caster', 'Hollow Caster', 'biped', 2.5, 'shoot', 'stonetosser', { robe: true, projectile: 'shade' }],
  ['rift_behemoth', 'Voidborn/Rift_Behemoth', 'Rift Behemoth', 'biped', 3.2, 'heavy', 'duskhorn', { hp: 1.6 }],
];
// which families live where, and what they stand in for there (each: [the old kind, the new ones])
const REGIONS = {
  hollow_vale: { thornhound: ['skeleton_warrior', 'blight_wolf'], thornspitter: ['skeleton_archer'], sporeback: ['skeleton_archer'], craghorn: ['skeleton_rider'] },
  reedmere: { thornhound: ['veyli_skirmisher', 'root_crawler'], thornspitter: ['veyli_harpooner'], sporeback: ['veyli_shaman'], bogback: ['veyli_scaleguard'] },
  thornwood: { thornhound: ['sporeling', 'root_crawler', 'blight_wolf'], thornspitter: ['spore_caster'], sporeback: ['bloom_matron', 'spore_caster'], craghorn: ['rot_bear'], stonetosser: ['spore_caster'] },
  ochre_wastes: { craghorn: ['keth_captain', 'plague_boar', 'brood_guard'], stonetosser: ['keth_mystic', 'venom_spitter'], thornhound: ['keth_spearman'] },
  greyspine: { craghorn: ['stone_guardian', 'alpha_ravager'], duskhorn: ['magma_brute'], stonetosser: ['crystal_elemental', 'keth_archer'], thornhound: ['blight_wolf'], thornspitter: ['storm_spirit'] },
  drowned_coast: { thornhound: ['veyli_skirmisher', 'chitin_reaver'], thornspitter: ['veyli_harpooner', 'venom_spitter'], bogback: ['veyli_rider', 'veyli_scaleguard'], sporeback: ['veyli_shaman'] },
  bellkite_crags: { craghorn: ['crystal_elemental', 'stone_guardian'], duskhorn: ['alpha_ravager'], stonetosser: ['storm_spirit'], thornhound: ['winged_hunter'], thornspitter: ['storm_spirit'] },
  sunken_sands: { craghorn: ['brood_guard', 'burrower', 'keth_captain'], duskhorn: ['chitin_reaver', 'plague_boar'], stonetosser: ['venom_spitter', 'keth_mystic'], thornhound: ['keth_spearman', 'winged_hunter'] },
  the_greening: { thornhound: ['sporeling', 'bone_stalker', 'root_crawler'], thornspitter: ['spore_caster'], sporeback: ['bloom_matron'], bogback: ['rot_bear'], craghorn: ['fungal_brute'] },
  ashen_marches: { craghorn: ['grave_knight', 'magma_brute', 'skeleton_rider'], stonetosser: ['lich', 'skeleton_archer'], thornhound: ['skeleton_warrior'], ashhound: ['bone_stalker'] },
  shattered_reach: { ashhound: ['void_hound', 'rift_stalker'], craghorn: ['rift_behemoth', 'frost_wraith'], stonetosser: ['maw_horror', 'hollow_caster'], thornhound: ['void_hound'], shardmantis: ['rift_stalker'] },
};
const NOTES = {
  blight_wolf: 'A wolf the rot got into. It still hunts in packs.', plague_boar: 'Charges, and leaves a smell that lingers.', rot_bear: 'Mushrooms grow out of its back. It does not seem to mind.',
  alpha_ravager: 'Taller than a horse, all spines and hunger.', bone_stalker: 'A thing of bones that has forgotten it died.',
  brood_guard: 'A red shell the size of a cart, guarding something.', chitin_reaver: 'Blades for arms, and it knows how to use them.', venom_spitter: 'Spits from a distance; keep moving.',
  burrower: 'Waits under the sand until you stand on it.', winged_hunter: 'A wasp as long as your arm.', crystal_elemental: 'Living crystal that rings when it moves.',
  frost_wraith: 'Cold that has learned to walk.', magma_brute: 'Molten in the middle, crusted outside.', stone_guardian: 'You will think it is a heap of rocks. It is not.',
  storm_spirit: 'Wind and lightning in the shape of someone.', bloom_matron: 'A mother of spores, rooted and patient.', fungal_brute: 'A heap of fungus that punches.',
  root_crawler: 'Many legs, and a mushroom back.', spore_caster: 'Throws clouds of spores from a long way off.', sporeling: 'Small. Rarely alone.',
  keth_spearman: 'A Keth raider of the sand bands.', keth_archer: 'Keth raiders shoot well, and from cover.', keth_assassin: 'Waits in the dunes, still as a stone.',
  keth_mystic: 'Calls up light from the sand.', keth_captain: 'Leads a raid band; hits hard.', grave_knight: 'Armour with nothing inside but anger.',
  lich: 'It kept its crown, and its learning.', skeleton_archer: 'Never runs out of arrows. Nobody knows where it gets them.', skeleton_rider: 'Rider and horse, both bones.',
  skeleton_warrior: 'Shield and sword, as it was buried.', wraith: 'Hangs in the air where it died, until you come close.',
  veyli_skirmisher: 'A hunter of a Veyli clan that keeps to the deep marsh and wants no strangers in it.', veyli_harpooner: 'Throws harpoons as far as a bow shoots.',
  veyli_scaleguard: 'A clan warrior behind a shield of shell.', veyli_shaman: 'Throws marsh-rot and calls the others.', veyli_rider: 'Rides a marsh beast with a jaw like a gate.',
  void_hound: 'Out of the Rift: a hound with no eyes that never loses your scent.', rift_stalker: 'Stands where the light bends, and steps out.',
  maw_horror: 'A mouth that floats.', hollow_caster: 'Hollow inside. The voice comes from somewhere else.', rift_behemoth: 'A piece of the Rift that walks.',
};

// ------------------------------------------------------------------ 1. the bodies: rigid pieces by where they sit
const JOINTS = {
  biped: ['root', 'body', 'head', 'arm_l', 'arm_r', 'leg_l', 'leg_r'],
  quad: ['root', 'body', 'head', 'tail', 'leg_fl', 'low_fl', 'leg_fr', 'low_fr', 'leg_bl', 'low_bl', 'leg_br', 'low_br'],
  hexapod: ['root', 'body', 'head', 'leg_l0', 'leg_r0', 'leg_l1', 'leg_r1', 'leg_l2', 'leg_r2'],
  flyer: ['root', 'body', 'head', 'tail', 'wing_l', 'tip_l', 'wing_r', 'tip_r'],
  totem: ['root', 'body'],
};
function rig(id, file, plan, height, ex) {
  let tris = readGlb(path.join(MODELS, file + '.glb'));
  const yaw = (ex.yaw || 0) * Math.PI / 180;
  if (yaw) tris = tris.map((t) => ({ c: t.c, v: t.v.map(([x, y, z]) => [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)]) }));
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const t of tris) for (const v of t.v) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], v[j]); hi[j] = Math.max(hi[j], v[j]); }
  // scale to the height asked for, feet on the ground, centred
  const k = height / (hi[1] - Math.max(0, lo[1])), cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, y0 = Math.min(0, lo[1]);
  tris = tris.map((t) => ({ c: t.c, v: t.v.map(([x, y, z]) => [(x - cx) * k, (y - y0) * k + (ex.hover || 0), (z - cz) * k]) }));
  const H = height + (ex.hover || 0), Wd = (hi[0] - lo[0]) * k / 2, L = (hi[2] - lo[2]) * k / 2;
  const J = JOINTS[plan], cen = (t) => t.v.reduce((a, v) => [a[0] + v[0] / 3, a[1] + v[1] / 3, a[2] + v[2] / 3], [0, 0, 0]);
  let joints, pick;
  if (plan === 'biped') {
    let band = 0;
    for (const t of tris) { const c = cen(t); if (c[1] > 0.55 * H && c[1] < 0.82 * H) band = Math.max(band, Math.abs(c[0])); }
    const armX = Math.max(0.18, band * 0.58), legOK = !ex.robe;
    pick = (c) => (c[2] < -0.3 * L && c[1] > 0.15 * H ? 'body' : Math.abs(c[0]) > armX ? (c[0] > 0 ? 'arm_l' : 'arm_r') : c[1] > 0.83 * H ? 'head'
      : c[1] < 0.46 * H && legOK && Math.abs(c[0]) > 0.015 ? (c[0] > 0 ? 'leg_l' : 'leg_r') : 'body');
    joints = { body: [0, 0.46 * H, 0], head: [0, 0.83 * H, 0], arm_l: [armX * 0.85, 0.79 * H, 0], arm_r: [-armX * 0.85, 0.79 * H, 0], leg_l: [0.08 * H, 0.46 * H, 0], leg_r: [-0.08 * H, 0.46 * H, 0] };
  } else if (plan === 'quad') {
    const legTop = 0.48 * H, knee = 0.24 * H;
    pick = (c) => {
      if (c[1] < legTop && Math.abs(c[2]) > 0.18 * L) {
        const side = c[0] > 0 ? 'l' : 'r', end = c[2] > 0 ? 'f' : 'b';
        return (c[1] < knee ? 'low_' : 'leg_') + end + side;
      }
      if (c[2] > 0.62 * L && c[1] > 0.35 * H) return 'head';
      if (c[2] < -0.72 * L && c[1] > 0.3 * H) return 'tail';
      return 'body';
    };
    joints = { body: [0, 0.62 * H, 0], head: [0, 0.72 * H, 0.62 * L], tail: [0, 0.66 * H, -0.72 * L] };
    for (const e of ['f', 'b']) for (const s of ['l', 'r']) {
      const x = (s === 'l' ? 1 : -1) * Math.max(0.1, Wd * 0.45), z = (e === 'f' ? 1 : -1) * 0.5 * L;
      joints['leg_' + e + s] = [x, legTop, z]; joints['low_' + e + s] = [x, knee, z];
    }
  } else if (plan === 'hexapod') {
    pick = (c) => {
      if (c[1] < 0.45 * H && Math.abs(c[0]) > 0.3 * Wd) { const row = c[2] > 0.25 * L ? 0 : c[2] < -0.25 * L ? 2 : 1; return 'leg_' + (c[0] > 0 ? 'l' : 'r') + row; }
      return c[2] > 0.6 * L ? 'head' : 'body';
    };
    joints = { body: [0, 0.5 * H, 0], head: [0, 0.45 * H, 0.65 * L] };
    for (let r = 0; r < 3; r++) for (const s of ['l', 'r']) joints['leg_' + s + r] = [(s === 'l' ? 1 : -1) * 0.35 * Wd, 0.4 * H, (1 - r) * 0.5 * L];
  } else if (plan === 'flyer') {
    pick = (c) => (Math.abs(c[0]) > 0.62 * Wd ? (c[0] > 0 ? 'tip_l' : 'tip_r') : Math.abs(c[0]) > 0.22 * Wd ? (c[0] > 0 ? 'wing_l' : 'wing_r') : c[2] > 0.5 * L ? 'head' : c[2] < -0.5 * L ? 'tail' : 'body');
    joints = { body: [0, 0.6 * H, 0], head: [0, 0.62 * H, 0.5 * L], tail: [0, 0.6 * H, -0.5 * L], wing_l: [0.2 * Wd, 0.7 * H, 0], tip_l: [0.62 * Wd, 0.7 * H, 0], wing_r: [-0.2 * Wd, 0.7 * H, 0], tip_r: [-0.62 * Wd, 0.7 * H, 0] };
  } else {
    pick = () => 'body';
    joints = { body: [0, 0, 0] };
  }
  const parentOf = (n) => (n === 'root' ? null : n === 'body' || (plan === 'biped' && n.startsWith('leg_')) ? 'root' : n.startsWith('low_') ? 'leg_' + n.slice(4) : n.startsWith('tip_') ? 'wing_' + n.slice(4) : 'body');
  const P = [], C = [], Jn = [];
  for (const t of tris) {
    const j = pick(cen(t));
    for (const v of t.v) P.push(...v.map((x) => Math.max(-32768, Math.min(32767, Math.round(x * 1000)))));
    C.push(...t.c); Jn.push(J.indexOf(j));
  }
  const i16 = (a) => Buffer.from(new Int16Array(a).buffer).toString('base64'), u8 = (a) => Buffer.from(Uint8Array.from(a)).toString('base64');
  CR.species['fam_' + id] = {
    kind: plan, height: r2(H), radius: r2(Math.max(0.35, Math.min(1.4, Math.max(Wd, L) * 0.7))), robe: !!ex.robe, caster: false,
    joints: J.map((n) => ({ n, parent: parentOf(n), p: n === 'root' ? [0, 0, 0] : joints[n].map(r2) })),
    p: i16(P), c: u8(C), j: u8(Jn), tris: tris.length,
  };
}

// ------------------------------------------------------------------ 2. the fighters
for (const [id, file, name, plan, height, role, base, ex] of LIST) {
  rig(id, file, plan, height, ex);
  const B = D.wildlife[base], hp = ex.hp || 1;
  const prof = { name, faction: 'wild', max_health: Math.round(B.max_health * hp * (role === 'heavy' ? 1.1 : 1)),
    attack: Object.assign({}, B.attack), move_speed: B.move_speed, run_speed: B.run_speed, notice: B.notice, leash: B.leash || 26,
    help_radius: B.help_radius ?? 14, respawn: B.respawn || 240, loot: 'fam_' + id, note: NOTES[id] || '' };
  if (role === 'pack') Object.assign(prof, { behaviour: 'pack', circle: B.circle || 6.5, flee_health: 0, pack_flee: false });
  if (role === 'heavy') Object.assign(prof, { behaviour: 'territorial', charge: Object.assign({}, B.charge || D.wildlife.craghorn.charge), warn_time: B.warn_time || 2.6, close: B.close || 6.5 });
  if (role === 'shoot') {
    const R = B.attack.ranged ? B : D.wildlife.thornspitter;
    Object.assign(prof, { behaviour: 'spitter', keep: R.keep || [7, 12] });
    prof.attack = Object.assign({}, R.attack, { projectile: ex.projectile || R.attack.projectile });
    if (B !== R) prof.max_health = Math.round(R.max_health * hp * 1.3);
  }
  if (role === 'ambush') Object.assign(prof, { behaviour: 'ambusher', notice: 6 });
  if (plan === 'flyer') prof.fly = ex.hover || 1;
  D.wildlife['fam_' + id] = prof;
  D.levels.wild['fam_' + id] = D.levels.wild[base] || 2;
  D.progression.kill_xp['fam_' + id] = Math.round((D.progression.kill_xp[base] || 20) * hp);
  D.loot['fam_' + id] = { coins: [2, 9], items: [{ item: 'healing_draught', chance: 0.06, count: [1, 1] }, { set: 'leather', chance: 0.08 }] };
}

// ------------------------------------------------------------------ 3. the regions: up to half of the same-everywhere beasts become the families
// (a kind a quest of the region asks for keeps at least six packs)
const wanted = {};
for (const q of Object.values(D.quests)) if (q.goal && q.goal.kind === 'defeat' && q.goal.species) {
  // the quest's region: its own, or its giver's (a quest that says neither counts in the Dig Country, where those are)
  const giver = (D.world.npcs || []).find((n) => n.id === q.giver);
  const a = q.goal.area || q.area || (giver && giver.area) || 'dig_country';
  wanted[a + ':' + q.goal.species] = true;
  if (/Hollow Vale/.test(q.where || '')) wanted['hollow_vale:' + q.goal.species] = true;
  if (/Crags/.test(q.where || '')) wanted['bellkite_crags:' + q.goal.species] = true;
}
const changed = [];
let seed = 2602;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (const [area, swaps] of Object.entries(REGIONS)) {
  for (const [old, news] of Object.entries(swaps)) {
    const idx = [];
    D.world.pockets.forEach((p, i) => { if (p.area === area && p.species === old && !p.chief && !p.hq && !p.territory && !p.o25 && !p.anc26) idx.push(i); });
    const keep = wanted[area + ':' + old] ? 6 : 0;
    const n = Math.max(0, Math.min(Math.ceil(idx.length * 0.5), idx.length - keep));
    // shuffle, then take n
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    idx.slice(0, n).forEach((i, k) => { changed.push({ i, species: old }); D.world.pockets[i].species = 'fam_' + news[k % news.length]; });
  }
}
// ------------------------------------------------------------------ 4. half the beast territories past the Dig Country go over to a family
// (round 26: their plan already said "the region's own pack hunters"; the name of the place, its size and levels stay;
// what holds it, its chief, the line you read walking in, and the map's label change)
const TAKE = {
  hollow_vale: [{ id: 'dead', what: 'the Restless Dead', pack: ['skeleton_warrior'], shoot: ['skeleton_archer'], heavy: ['skeleton_rider'], chief: 'grave_knight', title: 'grave knight',
    line: 'The dead walk here in what is left of their armour, and do not like the living.' },
    { id: 'blight', what: 'Blighted beasts', pack: ['blight_wolf'], shoot: ['skeleton_archer'], heavy: ['plague_boar'], chief: 'rot_bear', title: 'great rot-bear',
    line: 'The rot got into the beasts here. They still hunt in packs, and they smell of it.' }],
  reedmere: [{ id: 'veyli', what: 'Mire-clan hunters', pack: ['veyli_skirmisher'], shoot: ['veyli_harpooner', 'veyli_shaman'], heavy: ['veyli_scaleguard'], chief: 'veyli_rider', title: 'war-leader',
    line: 'A Veyli clan hunts this marsh and wants no strangers in it.' }],
  thornwood: [{ id: 'brood', what: 'the Fungal Brood', pack: ['sporeling', 'root_crawler'], shoot: ['spore_caster'], heavy: ['fungal_brute'], chief: 'bloom_matron', title: 'bloom-mother',
    line: 'The rot has bloomed here: sporelings and crawlers under caps as tall as a man.' }],
  ochre_wastes: [{ id: 'keth', what: 'Keth raiders', pack: ['keth_spearman'], shoot: ['keth_archer', 'keth_mystic'], heavy: ['keth_spearman'], ambush: ['keth_assassin'], chief: 'keth_captain', title: 'raid captain',
    line: 'A Keth raid band holds this ground. Watch the ridges for their archers.' }],
  greyspine: [{ id: 'stone', what: 'walking stone', pack: ['stone_guardian'], shoot: ['crystal_elemental'], heavy: ['stone_guardian'], chief: 'magma_brute', title: 'molten heart',
    line: 'The rocks here are awake: stone and crystal that walk, and something molten among them.' }],
  drowned_coast: [{ id: 'veyli_sea', what: 'a Veyli sea-clan', pack: ['veyli_skirmisher'], shoot: ['veyli_harpooner'], heavy: ['veyli_scaleguard'], chief: 'veyli_rider', title: 'beast rider',
    line: 'A Veyli sea-clan hunts the tide flats and wants no strangers on them.' },
    { id: 'chitin', what: 'a chitin swarm', pack: ['chitin_reaver', 'winged_hunter'], shoot: ['venom_spitter'], heavy: ['brood_guard'], chief: 'brood_guard', title: 'brood guard',
    line: 'Something has nested here: red shells in the dunes, and wasps the length of your arm.' }],
  bellkite_crags: [{ id: 'storm', what: 'storm-touched things', pack: ['winged_hunter'], shoot: ['storm_spirit'], heavy: ['crystal_elemental'], chief: 'alpha_ravager', title: 'ravager',
    line: 'The wind here has learned to walk, and the crystal rings when something moves.' }],
  sunken_sands: [{ id: 'chitin', what: 'a chitin swarm', pack: ['chitin_reaver', 'winged_hunter'], shoot: ['venom_spitter'], heavy: ['brood_guard', 'burrower'], chief: 'brood_guard', title: 'brood guard',
    line: 'A chitin nest under the sand: stand still too long and the ground opens.' },
    { id: 'keth', what: 'Keth raiders', pack: ['keth_spearman'], shoot: ['keth_archer', 'keth_mystic'], heavy: ['plague_boar'], ambush: ['keth_assassin'], chief: 'keth_captain', title: 'raid captain',
    line: 'A Keth raid band waits in these dunes, still as stones, until you are close.' }],
  the_greening: [{ id: 'bloom', what: 'the Fungal Brood', pack: ['sporeling', 'root_crawler'], shoot: ['spore_caster', 'bloom_matron'], heavy: ['fungal_brute'], chief: 'rot_bear', title: 'great rot-bear',
    line: 'Too green: the rot blooms here, and something big feeds on it.' }],
  ashen_marches: [{ id: 'dead', what: 'the Restless Dead', pack: ['skeleton_warrior', 'bone_stalker'], shoot: ['skeleton_archer', 'lich'], heavy: ['skeleton_rider'], ambush: ['wraith'], chief: 'grave_knight', title: 'grave knight',
    line: 'An old battlefield that has not finished. The dead here still keep their ranks.' }],
  shattered_reach: [{ id: 'void', what: 'things out of the Rift', pack: ['void_hound'], shoot: ['maw_horror', 'hollow_caster'], heavy: ['rift_behemoth'], ambush: ['rift_stalker'], chief: 'rift_behemoth', title: 'behemoth',
    line: 'The light bends here. Things come out of it that have no names in any tongue.' }],
};
// chiefs' names, one pool per kind of chief, used once each across the world
const NAMES = {
  grave_knight: ['Ser Coldmere', 'The Rusted Lord', 'Ser Hallow', 'Ser Ashcloak', 'The Grey Knight', 'Ser Vane'],
  rot_bear: ['Old Fester', 'Mouldback', 'Mossmaw', 'The Soft King', 'Blackcap'],
  veyli_rider: ['Ssaruk', 'Old Ithra', 'Kessath', 'Thessik', 'Old Saltjaw', 'Varresh', 'Ishka'],
  bloom_matron: ['The Pale Mother', 'Grey Cap', 'Old Bloom', 'Mother Murk', 'The Quiet Bloom'],
  keth_captain: ['Varrak Sandeye', 'Teshka', 'Ruun the Red', 'Sha Dun', 'Kerra Dustveil', 'Old Imak'],
  magma_brute: ['Cinderback', 'The Kiln', 'Slagheart'],
  brood_guard: ['The Red Shell', 'Broodwarden', 'Old Carapace', 'Cracklejaw', 'The Hive Wall', 'Redclaw'],
  alpha_ravager: ['Highfang', 'Stormhide', 'Thunderspine'],
  rift_behemoth: ['The Unmade', 'Hollowmaw', 'The Long Dark', 'Riftborn', 'The Quiet One'],
};
const nameUse = {};
const ROLE = (sp) => ({ pack: 'pack', spitter: 'shoot', grazer: 'heavy', territorial: 'heavy', ambusher: 'ambush' }[(D.wildlife[sp] || {}).behaviour] || 'pack');
const questNames = JSON.stringify(D.quests);
const tOrig = [], plOrig = [];
for (const [area, sets] of Object.entries(TAKE)) {
  const T = D.world.territories.filter((t) => t.area === area && t.kind !== 'bandit_hold' && t.chief && !questNames.includes(t.chief.name));
  for (let i = T.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [T[i], T[j]] = [T[j], T[i]]; }
  const n = Math.round(T.length * 0.5);
  T.slice(0, n).forEach((t, k) => {
    const F = sets[k % sets.length];
    const pl = D.world.places.find((x) => x.id === t.id);
    // a kind a quest of the region asks for keeps at least six packs
    const packs = D.world.pockets.map((p, i) => [p, i]).filter(([p]) => p.territory === t.id);
    if (packs.some(([p]) => { if (!wanted[area + ':' + p.species]) return false;
      return D.world.pockets.filter((q) => q.area === area && q.species === p.species && q.territory !== t.id).length < 6; })) return;
    tOrig.push({ id: t.id, what: t.what, species: t.species, chief: t.chief });
    if (pl) plOrig.push({ id: pl.id, holds: pl.holds, blurb: pl.blurb });
    const pool = NAMES[F.chief]; nameUse[F.chief] = nameUse[F.chief] || 0;
    const name = pool[nameUse[F.chief]++ % pool.length];
    const chief = { name, title: `${F.title} of ${t.name}` };
    const kinds = new Set();
    for (const [p, i] of packs) {
      changed.push({ i, species: p.species, chief: p.chief || undefined });
      if (p.chief) { p.species = 'fam_' + F.chief; p.chief = chief; }
      else { const list = F[ROLE(p.species)] || F.pack; p.species = 'fam_' + list[i % list.length]; }
      kinds.add(p.species);
    }
    t.what = F.what[0].toUpperCase() + F.what.slice(1); t.species = [...kinds]; t.chief = chief; t.family = F.id;
    if (pl) { pl.holds = t.what; pl.blurb = `${F.line} ${name}, its ${F.title}, keeps the middle.`; }
  });
}

D.bestiary = { families: Object.fromEntries(LIST.map(([id, file, name]) => ['fam_' + id, { name, pack: file.split('/')[0] }])), regions: REGIONS };
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify({ pockets: changed, territories: tOrig, places: plOrig }));
fs.writeFileSync(DFILE, JSON.stringify(D));
fs.writeFileSync(CFILE, JSON.stringify(CR));
const by = {};
for (const c of changed) { const p = D.world.pockets[c.i]; by[p.area] = (by[p.area] || 0) + 1; }
console.log(`bestiary: ${LIST.length} new creatures; ${tOrig.length} territories taken over; ${changed.length} packs changed: ${Object.entries(by).map(([a, n]) => a + ' ' + n).join(', ')}`);
