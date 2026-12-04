// Round 31 (owner, 2026-12-01: "pets put icons on the merchants describing their role ... make aggressive enemies, that
// attack you and passive they only attack if provoked. add some new building things. categorise them on the side like
// wood stone misc ... castle type stuff stairs wooden palisade, second floor, ground tile, crenelations, windows, doors,
// decorative and utilitary like fire to cook (cooking gives buffs. coocking meat drops from mobs animals dragons chittin.
// meat is cooked on the campfire instantly when used next to a fire. a bed for a save spot where you can select to respawn
// after death [current place/home1/home2/home 3(max)]"): the data for all of it, in combat_data.json.
//
//   wildlife[x].temper   'passive' for the beasts that only fight back (grazers, horned beasts, boars, fungal and
//                        crystal brutes); everything else is aggressive, as before (combat.js, wildlife.js)
//   wildlife[x].meat, bosses[x].meat
//                        'beast' | 'drake' | 'chitin': what meat it drops (loot tables get the meat)
//   items                raw meat, drake meat and chitin meat (cook them at a fire), and what they cook into (food:
//                        heals, and a 10-minute buff, one at a time)
//   building.pieces      the new pieces; building.tabs (Wood, Stone, Misc), building.cook (how near a fire),
//                        building.homes (beds: how many)
// Safe to run again.   node tools/web_preview/content/r31.js
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(path.resolve(__dirname, '..'), 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));

// ---- aggressive and passive
const PASSIVE = ['mossback', 'bogback', 'craghorn', 'duskhorn', 'sporeback', 'stonetosser', 'fam_plague_boar', 'fam_fungal_brute', 'fam_crystal_elemental'];
for (const [id, w] of Object.entries(D.wildlife)) {
  if (PASSIVE.includes(id)) w.temper = 'passive';
  else delete w.temper;                                        // (aggressive: the default)
}

// ---- meat: who drops which
const MEAT = {
  beast: ['mossback', 'bogback', 'craghorn', 'duskhorn', 'thornhound', 'ashhound', 'thornspitter', 'sporeback', 'stonetosser', 'greyhorn',
    'fam_blight_wolf', 'fam_plague_boar', 'fam_rot_bear', 'fam_alpha_ravager', 'fam_void_hound',
    'bramblemaw', 'old_barrow', 'redhorn', 'gatewarden', 'r23_grizzlemane', 'r23_ironhorn'],
  drake: ['fam_winged_hunter', 'stormthroat', 'mirefang', 'drowned_maw', 'mother_silt', 'r23_ash_mother'],
  chitin: ['shardmantis', 'shardling', 'fam_brood_guard', 'fam_chitin_reaver', 'fam_venom_spitter', 'fam_burrower',
    'amber_warden', 'dunebore', 'shard_queen', 'slagback', 'riftborer', 'shardmother'],
};
const RAW = { beast: 'raw_meat', drake: 'drake_meat', chitin: 'chitin_meat' };
for (const [kind, ids] of Object.entries(MEAT)) {
  for (const id of ids) {
    if (D.wildlife[id]) D.wildlife[id].meat = kind;
    if (D.bosses[id]) D.bosses[id].meat = kind;
    const table = (D.wildlife[id] && D.wildlife[id].loot) || (D.bosses[id] && D.bosses[id].loot) || id;   // (kin share a table)
    const L = D.loot[table];
    if (!L) { console.log('r31: no loot table for', id); continue; }
    L.items = L.items.filter((x) => !Object.values(RAW).includes(x.item));
    const big = !!(L.boss || D.bosses[id]);                    // a boss or a beast in its lair: a good haul, always
    L.items.push(big ? { item: RAW[kind], chance: 1, count: [3, 5] } : { item: RAW[kind], chance: 0.6, count: [1, 2] });
  }
}

// ---- the meat and the food
const TEN = 600;
Object.assign(D.items, {
  raw_meat: { name: 'Raw Meat', price: 4, stack: 20, kind: 'consumable', cooks: 'roast_meat', color: [0.78, 0.32, 0.3],
    text: 'Cut from a beast. Use it next to a fire (your campfire, or one in a town or camp) and it is cooked at once.' },
  drake_meat: { name: 'Drake Meat', price: 12, stack: 20, kind: 'consumable', cooks: 'drake_steak', color: [0.6, 0.18, 0.22],
    text: 'Dark, scaled meat from a winged or scaled beast. Use it next to a fire to cook it.' },
  chitin_meat: { name: 'Chitin Meat', price: 8, stack: 20, kind: 'consumable', cooks: 'chitin_roast', color: [0.72, 0.74, 0.6],
    text: 'Pale meat from inside a shell. Use it next to a fire to cook it.' },
  roast_meat: { name: 'Roast Meat', price: 10, stack: 20, kind: 'consumable', heal: 0.3, color: [0.62, 0.36, 0.18],
    food: { effect: 'hearty', value: 0.9, seconds: TEN, name: 'Hearty' },
    text: 'Restores 30% of your health. Then for 10 minutes you take 10% less damage.' },
  drake_steak: { name: 'Drake Steak', price: 30, stack: 20, kind: 'consumable', heal: 0.3, color: [0.5, 0.16, 0.1],
    food: { effect: 'fire', value: 1.1, seconds: TEN, name: 'Fire in the blood' },
    text: 'Restores 30% of your health. Then for 10 minutes you hit 10% harder.' },
  chitin_roast: { name: 'Shell Roast', price: 20, stack: 20, kind: 'consumable', heal: 0.3, color: [0.78, 0.66, 0.38],
    food: { effect: 'light', value: 1.1, seconds: TEN, name: 'Light-footed' },
    text: 'Restores 30% of your health. Then for 10 minutes you run 10% faster.' },
});

// ---- building: the new pieces, in three tabs
const B = D.building;
Object.assign(B.pieces, {
  // wood
  palisade: { name: 'Palisade', slot: 'edge', cost: { wood: 3 }, look: 'wood', palisade: true, top: true, tab: 'wood' },
  wood_floor: { name: 'Wood floor', slot: 'cell', cost: { wood: 2 }, look: 'wood', floor: true, tab: 'wood' },
  wood_tile: { name: 'Plank tiles', slot: 'cell', cost: { wood: 1 }, look: 'wood', tile: true, tab: 'wood' },
  wood_stairs: { name: 'Wood stairs', slot: 'cell', cost: { wood: 4 }, look: 'wood', stairs: true, tab: 'wood' },
  // stone
  stone_floor: { name: 'Stone floor', slot: 'cell', cost: { stone: 3 }, look: 'stone', floor: true, tab: 'stone' },
  stone_tile: { name: 'Flagstones', slot: 'cell', cost: { stone: 1 }, look: 'stone', tile: true, tab: 'stone' },
  stone_stairs: { name: 'Stone stairs', slot: 'cell', cost: { stone: 5 }, look: 'stone', stairs: true, tab: 'stone' },
  crenellations: { name: 'Crenellations', slot: 'edge', cost: { stone: 2 }, look: 'stone', h: 1.0, battlement: true, top: true, tab: 'stone' },
  arrow_slit: { name: 'Arrow slit', slot: 'edge', cost: { stone: 3 }, look: 'stone', window: true, slit: true, tab: 'stone' },
  stone_door: { name: 'Stone door', slot: 'edge', cost: { stone: 3, wood: 2 }, look: 'stone', door: true, tab: 'stone' },
  // misc
  campfire: { name: 'Campfire', slot: 'free', cost: { wood: 3, stone: 2 }, look: 'wood', fire: true, size: [1.2, 0.5, 1.2], tab: 'misc' },
  bed: { name: 'Bed', slot: 'free', cost: { wood: 6 }, look: 'wood', bed: true, size: [1.1, 0.6, 2.1], tab: 'misc' },
  torch: { name: 'Torch', slot: 'free', cost: { wood: 1, stone: 1 }, look: 'wood', light: true, size: [0.3, 2.0, 0.3], tab: 'misc' },
  banner: { name: 'Banner', slot: 'free', cost: { wood: 2 }, look: 'wood', size: [0.9, 3.0, 0.2], tab: 'misc' },
  table: { name: 'Table', slot: 'free', cost: { wood: 3 }, look: 'wood', size: [1.6, 0.85, 0.9], tab: 'misc' },
  bench: { name: 'Bench', slot: 'free', cost: { wood: 2 }, look: 'wood', size: [1.5, 0.5, 0.45], tab: 'misc' },
  barrel: { name: 'Barrel', slot: 'free', cost: { wood: 2 }, look: 'wood', size: [0.7, 0.95, 0.7], tab: 'misc' },
});
for (const [id, tab] of [['wood_wall', 'wood'], ['wood_window', 'wood'], ['door', 'wood'], ['wood_roof', 'wood'], ['stone_wall', 'stone'],
  ['stone_window', 'stone'], ['stone_roof', 'stone'], ['crate', 'misc']]) B.pieces[id].tab = tab;
B.pieces.crate.size = B.crate.size.slice();
B.tabs = [
  { id: 'wood', name: 'Wood', pieces: ['wood_wall', 'wood_window', 'door', 'palisade', 'wood_floor', 'wood_tile', 'wood_stairs', 'wood_roof'] },
  { id: 'stone', name: 'Stone', pieces: ['stone_wall', 'stone_window', 'arrow_slit', 'stone_door', 'crenellations', 'stone_floor', 'stone_tile', 'stone_stairs', 'stone_roof'] },
  { id: 'misc', name: 'Misc', pieces: ['campfire', 'bed', 'crate', 'torch', 'banner', 'table', 'bench', 'barrel'] },
];
B.order = B.tabs.flatMap((t) => t.pieces);
B.cook = { reach: 3.5 };                     // how near a fire you cook (m)
B.homes = { max: 3 };                        // beds: up to three homes
B.tile_steep = 0.6;                          // ground tiles lie on the ground: no steeper than this across one
fs.writeFileSync(FILE, JSON.stringify(D));
console.log(`r31: ${PASSIVE.length} passive kinds; meat from ${Object.values(MEAT).flat().length} kinds; ${Object.keys(B.pieces).length} pieces in ${B.tabs.length} tabs`);
