// Round 37 (owner, 2026-12-07: "more buildimg stuff. use copper and iron too for additional stuff"): the data, in
// combat_data.json.
//
//   building.pieces   17 new pieces:
//                     Metal (copper and iron): an iron-bound door, an iron gate, a barred window, an iron railing, a
//                       copper roof, a copper lantern (a light), an iron stove (cook at it, indoors), an anvil (the
//                       smith's work at home: upgrade, reroll, mend), an iron-bound chest (32 places, a crate's twice)
//                     Home: a chair, shelves, a weapon rack, an armour stand, a copper bell (G rings it), a copper bath,
//                       a stone pillar
//                     Wood: a wood fence (low, on the ground or round a floor)
//                     Flags the page and build.js read: fence (a low edge piece that may stand on the ground; nothing on
//                     top), solid (a free piece's whole size is solid, even with fire or light), use ('anvil' | 'bell':
//                     G there), flames [[x, y, z, size]] and glow [x, y, z, size] (where a fire's or a light's flames and
//                     glow are), store (places)
//   building.tabs     Wood, Stone, Metal, Home, Misc
//   items             copper and iron ore: what they are for now
// Safe to run again.   node tools/web_preview/content/r37.js
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(path.resolve(__dirname, '..'), 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const B = D.building;

const NEW = {
  // ---- Metal
  iron_door: { name: 'Iron-bound door', slot: 'edge', cost: { wood: 2, iron_ore: 2 }, look: 'wood', door: true, bands: true, tab: 'metal' },
  iron_gate: { name: 'Iron gate', slot: 'edge', cost: { iron_ore: 4 }, look: 'iron', door: true, gate: true, tab: 'metal' },
  barred_window: { name: 'Barred window', slot: 'edge', cost: { stone: 3, iron_ore: 1 }, look: 'stone', window: true, bars: true, tab: 'metal' },
  iron_railing: { name: 'Iron railing', slot: 'edge', cost: { iron_ore: 2 }, look: 'iron', h: 1.1, battlement: true, fence: true, top: true, tab: 'metal' },
  copper_roof: { name: 'Copper roof', slot: 'cell', cost: { copper_ore: 2 }, look: 'copper', tab: 'metal' },
  copper_lantern: { name: 'Copper lantern', slot: 'free', cost: { copper_ore: 2, wood: 1 }, look: 'copper', light: true, size: [0.8, 2.3, 0.3], flames: [[0.42, 1.74, 0, 0.26]], glow: [0.42, 1.8, 0, 1.9], tab: 'metal' },
  iron_stove: { name: 'Iron stove', slot: 'free', cost: { iron_ore: 4, stone: 2 }, look: 'iron', fire: true, solid: true, size: [0.9, 1.1, 0.75], flames: [[0, 0.3, 0.3, 0.32], [0.12, 0.28, 0.28, 0.24]], glow: [0, 0.5, 0.5, 1.6], tab: 'metal' },
  anvil: { name: 'Anvil', slot: 'free', cost: { iron_ore: 5, stone: 2 }, look: 'iron', use: 'anvil', size: [1.0, 0.85, 0.5], tab: 'metal' },
  iron_chest: { name: 'Iron-bound chest', slot: 'free', cost: { wood: 3, iron_ore: 3 }, look: 'wood', store: 32, size: [1.2, 0.8, 0.75], tab: 'metal' },
  // ---- Home
  chair: { name: 'Chair', slot: 'free', cost: { wood: 2 }, look: 'wood', size: [0.5, 1.0, 0.5], tab: 'home' },
  shelves: { name: 'Shelves', slot: 'free', cost: { wood: 3 }, look: 'wood', size: [1.2, 1.8, 0.4], tab: 'home' },
  weapon_rack: { name: 'Weapon rack', slot: 'free', cost: { wood: 2, iron_ore: 1 }, look: 'wood', size: [1.3, 1.6, 0.4], tab: 'home' },
  armour_stand: { name: 'Armour stand', slot: 'free', cost: { wood: 2, iron_ore: 2 }, look: 'iron', size: [0.7, 1.85, 0.5], tab: 'home' },
  copper_bell: { name: 'Copper bell', slot: 'free', cost: { copper_ore: 4, wood: 2 }, look: 'copper', use: 'bell', size: [1.4, 2.3, 0.5], tab: 'home' },
  copper_bath: { name: 'Copper bath', slot: 'free', cost: { copper_ore: 6 }, look: 'copper', size: [1.7, 0.7, 0.9], tab: 'home' },
  stone_pillar: { name: 'Stone pillar', slot: 'free', cost: { stone: 4 }, look: 'stone', size: [0.7, 2.6, 0.7], tab: 'home' },
  // ---- Wood
  wood_fence: { name: 'Wood fence', slot: 'edge', cost: { wood: 1 }, look: 'wood', h: 1.1, battlement: true, fence: true, top: true, tab: 'wood' },
};
Object.assign(B.pieces, NEW);

B.tabs = [
  { id: 'wood', name: 'Wood', pieces: ['wood_wall', 'wood_window', 'door', 'palisade', 'wood_fence', 'wood_floor', 'wood_tile', 'wood_stairs', 'wood_roof'] },
  { id: 'stone', name: 'Stone', pieces: ['stone_wall', 'stone_window', 'arrow_slit', 'stone_door', 'crenellations', 'stone_floor', 'stone_tile', 'stone_stairs', 'stone_roof'] },
  { id: 'metal', name: 'Metal', pieces: ['iron_door', 'iron_gate', 'barred_window', 'iron_railing', 'copper_roof', 'copper_lantern', 'iron_stove', 'anvil', 'iron_chest'] },
  { id: 'home', name: 'Home', pieces: ['bed', 'chair', 'table', 'bench', 'shelves', 'weapon_rack', 'armour_stand', 'copper_bath', 'stone_pillar'] },
  { id: 'misc', name: 'Misc', pieces: ['campfire', 'torch', 'crate', 'barrel', 'banner', 'copper_bell'] },
];
B.order = B.tabs.flatMap((t) => t.pieces);
const missing = Object.keys(B.pieces).filter((k) => !B.order.includes(k));
if (missing.length) throw new Error('pieces in no tab: ' + missing.join(', '));

// copper and iron: what they are for now
D.items.copper_ore.text = 'Green-streaked rock with a warm glint. Build with it (B, the Metal and Home tabs: a copper roof, a lantern, a bell, a bath); smiths take it for upgrades; traders buy it.';
D.items.iron_ore.text = 'Heavy, rust-red rock. Build with it (B, the Metal tab: iron-bound doors, gates, bars, railings, a stove, an anvil, an iron-bound chest); smiths take it for upgrades; traders buy it.';

fs.writeFileSync(FILE, JSON.stringify(D));
console.log(`r37: ${Object.keys(NEW).length} new pieces; ${Object.keys(B.pieces).length} in ${B.tabs.length} tabs (${B.tabs.map((t) => `${t.name} ${t.pieces.length}`).join(', ')})`);
