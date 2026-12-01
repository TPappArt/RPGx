// Round 30, second part (owner, 2026-12-01: "add proposal 1,2,3,4 and 5", the fifth being "re-order the regions into a
// loop"; then "do round 30"): the twelve regions' levels go round the continent in one loop, and the main story is put in
// the same order, so the road through the world no longer zigzags (12.2 km region to region in level order before, about
// 7.9 km now). The land does not change, only which levels live where:
//
//   centre        The Dig Country     1-6   (as before)        north         Greyspine          28-35  (was 22-30)
//   south         Hollow Vale         5-11  (was 5-12)         east          The Ochre Wastes   33-40  (was 16-24)
//   south-west    Reedmere            9-15  (was 8-15)         south-east    The Greening       38-45  (was 40-48)
//   west          The Drowned Coast   13-20 (was 26-33)        far east      The Sunken Sands   43-50  (was 34-42)
//   north-west    The Thornwood       18-25 (was 12-20)        north-east    The Ashen Marches  48-55  (was 46-53)
//   north-north-w The Bellkite Crags  23-30 (was 30-37)        far north-e   The Shattered Reach 53-60 (was 52-60)
//
// 1. Every level that belongs to a region moves with it, in proportion (a level two-thirds up the old range lands
//    two-thirds up the new one): the regions and their places, camps, creature pockets, territories, world bosses,
//    dungeons (and every foe in them), traders, the region-bound named weapons, story scenes, and every quest's level
//    (by where it sends you: its goal's region, else its giver's).
// 2. The story's thirty steps are put in the loop's order. Whole stretches move; the six steps that hand you on to the
//    next region get a new giver and new words (who sends you, and which way):
//      1-9 as before (the dig, the vale, the marsh) ->
//      10 Back to the Dig (now from Haska) -> 11 Down the Steps -> 12 Word to the Crown -> 13-14 Tidemark ->
//      15-16 the Crags -> 17 Word to Cinderhold (now from Odra) -> 18 the mine -> 19 The Caravan's Road (now from Durga)
//      -> 20-21 the columns -> 22 The Spire City (now from Ayel) -> 23-24 Brightwater -> 25 The Sleepers Rise (now from
//      Telva) -> 26 the Sands -> 27 The Ash That Speaks (now from Saveth) -> 28-30 as before.
//    The story's stages (what townsfolk talk about), its runners and Saveth's arrival follow the new order.
// Safe to run again: the levels are moved once (world.frontier.loop records it); the story is set, not shifted.
//   node tools/web_preview/content/loop30.js     (after the other content scripts; see STATUS.md)
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FILE = process.env.LOOP30_FILE || path.join(HERE, 'combat_data.json');      // (a copy to try it on)
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const W = D.world;

const LOOP = {
  dig_country: [1, 6], hollow_vale: [5, 11], reedmere: [9, 15], drowned_coast: [13, 20], thornwood: [18, 25],
  bellkite_crags: [23, 30], greyspine: [28, 35], ochre_wastes: [33, 40], the_greening: [38, 45], sunken_sands: [43, 50],
  ashen_marches: [48, 55], shattered_reach: [53, 60],
};
const OLD = {};
for (const a of W.areas) OLD[a.id] = a.levels.slice();
const done = W.frontier.loop === 'round30';
if (done) for (const a of W.areas) OLD[a.id] = W.frontier.loop_old[a.id];
// a level in a region, moved to the same share of its new range (beyond the old range: as far beyond the new one)
function move(L, area) {
  const o = OLD[area], n = LOOP[area];
  if (!o || !n || typeof L !== 'number') return L;
  const t = (L - o[0]) / Math.max(1, o[1] - o[0]);
  return Math.max(1, Math.min(60, Math.round(n[0] + t * (n[1] - n[0]))));
}
const moveRange = (r, area) => (Array.isArray(r) && r.length === 2 ? [move(r[0], area), Math.max(move(r[0], area), move(r[1], area))] : r);

// ---- where things are
const PLACE = new Map(W.home.concat(W.places).map((p) => [p.id, p]));
const NPC = new Map(W.npcs.map((n) => [n.id, n]));
const placeArea = (id) => (PLACE.get(id) || {}).area || null;
const npcArea = (id) => { const n = NPC.get(id); return n ? n.area || placeArea(n.place) : null; };
const dungeonArea = (id) => (D.dungeons[id] || {}).area || null;
function questArea(q) {
  const g = q.goal || {};
  return g.area || (g.place && placeArea(g.place)) || (g.dungeon && dungeonArea(g.dungeon)) || (g.spot && (W.quest_spots[g.spot] || {}).area) ||
    (g.giver && npcArea(g.giver)) || q.area || npcArea(q.giver) || null;
}
// traders: 'reedmere' (a region), 'fr_tidemark_armour', 'stillwater_tools', 'dig_weapons'
function traderArea(id) {
  if (LOOP[id]) return id;
  if (id.startsWith('dig_')) return 'dig_country';
  for (const p of PLACE.values()) if (id.startsWith(p.id + '_')) return p.area;
  return null;
}
// the named weapons bound to a region (by who made them and where they drop)
const LEG_AREA = { boars_tusk_spear: 'dig_country', thornhound_fang: 'dig_country', reedcutter: 'reedmere', mossback_mace: 'hollow_vale',
  mire_lantern: 'reedmere', hollowbark_bow: 'hollow_vale', craghorn_splitter: 'greyspine', sunthread_longeye: 'ochre_wastes',
  cinderhold_sledge: 'greyspine', stormglass_rod: 'bellkite_crags', tidemark_harpoon: 'drowned_coast', sandmouth_scimitar: 'sunken_sands',
  whitewood_longbow: 'the_greening', emberwatch_handcannon: 'ashen_marches', last_hearth: 'ashen_marches', reach_shard: 'shattered_reach' };

// the paths' own seven-step lines (round 23) stay a level 12-30 line ending in their epic weapon (below)
const PATH_LINE = /^r23_(warrior|ranger|mage)_\d$/;

// ---- 1. the levels (once)
const count = {};
const n = (k) => { count[k] = (count[k] || 0) + 1; };
const lost = [];
if (!done) {
  for (const a of W.areas) { a.levels = LOOP[a.id].slice(); n('regions'); }
  for (const s of W.frontier.segments || []) if (LOOP[s.id]) s.levels = LOOP[s.id].slice();
  for (const p of W.places) if (p.levels && p.area) { p.levels = moveRange(p.levels, p.area); n('places'); }
  for (const c of W.camps) if (typeof c.level === 'number') { c.level = move(c.level, c.area); n('camps'); }
  for (const p of W.pockets) if (typeof p.level === 'number') { p.level = move(p.level, p.area); n('creature pockets'); }
  for (const t of W.territories) if (t.levels) { t.levels = moveRange(t.levels, t.area); n('territories'); }
  for (const b of W.world_bosses) if (typeof b.level === 'number') { b.level = move(b.level, b.area); n('world bosses'); }
  for (const [id, T] of Object.entries(W.traders || {})) if (T.levels) { const a = traderArea(id); if (a) { T.levels = moveRange(T.levels, a); n('traders'); } else lost.push('world trader ' + id); }
  for (const [id, T] of Object.entries(D.traders || {})) if (T.levels) { const a = traderArea(id); if (a) { T.levels = moveRange(T.levels, a); n('traders'); } else lost.push('trader ' + id); }
  for (const [id, G] of Object.entries(D.dungeons)) {
    const a = G.area;
    if (!a || !LOOP[a]) { lost.push('dungeon ' + id); continue; }
    G.levels = moveRange(G.levels, a); n('dungeons');
    // every foe in it (rooms, loners: anything with a level)
    const walk = (o) => {
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (!o || typeof o !== 'object') return;
      if (typeof o.level === 'number') { o.level = move(o.level, a); n('dungeon foes'); }
      for (const [k, v] of Object.entries(o)) if (k !== 'levels' && typeof v === 'object') walk(v);
    };
    for (const k of Object.keys(G)) if (k !== 'levels') walk(G[k]);
  }
  for (const [id, a] of Object.entries(LEG_AREA)) if (D.legendary[id] && typeof D.legendary[id].level === 'number') { D.legendary[id].level = move(D.legendary[id].level, a); n('named weapons'); }
  for (const e of D.story.events || []) {
    const a = (e.at && e.at.place && placeArea(e.at.place)) || null;
    if (!a) continue;
    if (typeof e.level === 'number') e.level = move(e.level, a);
    if (e.when && Array.isArray(e.when.level)) e.when.level = moveRange(e.when.level, a);
    n('story scenes');
  }
  for (const [id, q] of Object.entries(D.quests)) {
    if (q.main || PATH_LINE.test(id) || typeof q.level !== 'number') continue;          // (the paths' own lines: below)
    const a = questArea(q);
    if (a && LOOP[a]) { q.level = move(q.level, a); n('quests'); } else lost.push('quest ' + id);
  }
  W.frontier.loop = 'round30';
  W.frontier.loop_old = OLD;
}

// ---- the paths' lines: levels 12 to 30 as before; the steps that sent you into land now too strong go where it fits
const PATH_FIX = {
  r23_warrior_4: { level: 22, where: 'The rocky ground of the Bellkite Crags and Greyspine',
    talk: { offer: 'Torrun won\'t forge for someone who flinches. The Stonetossers up on the rocky ground of the Bellkite Crags throw stones like a siege. Walk through them: ten.' } },
  r23_warrior_5: { level: 25, name: 'Into the Long Grotto', goal: { dungeon: 'long_grotto', label: 'The Long Grotto cleared' },
    talk: { offer: 'The man who broke our line hid what he took in the Long Grotto, up in the Bellkite Crags. Clear it. Take back what the watch lost.' } },
  r23_warrior_6: { level: 27 },
  r23_ranger_6: { level: 26 },
  r23_mage_5: { level: 22, name: 'The Wanderers', where: 'The Poacher camps in the Thornwood and the Crags', goal: { faction: 'poacher', label: 'Poachers defeated' },
    talk: { offer: 'Poachers rob the pilgrims who walk the forest road to Amber Rest. A light that will not defend the road is only a lamp. Twelve.', active: '{left} more poachers.' } },
};
for (const [id, f] of Object.entries(PATH_FIX)) {
  const q = D.quests[id];
  if (!q) continue;
  if (f.level) q.level = f.level;
  if (f.name) q.name = f.name;
  if (f.where) q.where = f.where;
  if (f.goal) Object.assign(q.goal, f.goal);
  if (f.talk) Object.assign(q.talk, f.talk);
}
// ... and their last foes (Garrow, Hask Ravel, Morrow Vane) wait at level 30, whichever region they are in now
for (const c of W.camps) if (c.members.some((m) => /^r23_(garrow|hask|morrow)$/.test(m.id))) c.level = 30;

// ---- 2. the story in the loop's order
const ORDER = ['thinning_the_pack', 'story_02', 'story_03', 'story_04', 'story_05', 'story_06', 'story_07', 'story_08', 'story_09',
  'story_15', 'story_16', 'story_17', 'story_18', 'story_19', 'story_20', 'story_21', 'story_13', 'story_14', 'story_10',
  'story_11', 'story_12', 'story_24', 'story_25', 'story_26', 'story_22', 'story_23', 'story_27', 'story_28', 'story_29', 'story_30'];
const LEVEL = { story_15: 12, story_16: 13, story_17: 14, story_18: 15, story_19: 17, story_20: 23, story_21: 25, story_13: 28, story_14: 30,
  story_10: 33, story_11: 34, story_12: 36, story_24: 38, story_25: 40, story_26: 42, story_22: 43, story_23: 45, story_27: 48,
  story_28: 50, story_29: 53, story_30: 58 };
// the hand-on steps: a new giver, and their words
const HAND_ON = {
  story_15: { giver: 'reedbound_elder', where: 'The dig camp',
    talk: {
      offer: 'Corran\'s hoard, the drowned shrine, the city under the grass: every mark on your copied maps is waking, one after another. And the first of them woke where your people broke the slab. Whatever was in that chamber has been awake longer than any of the others. Go home, walker. And take this: you\'ve walked further than any of us.',
      accepted: 'East, out of the marsh and back to the dig camp. Teren will be waiting.',
      active: 'East, out of the marsh and back to the dig camp. Teren will be waiting.' } },
  story_20: { where: 'The old stones of the Bellkite Crags; then Captain Odra Dusk at her camp',
    talk: {
      offer: 'Word came this morning from my watch in the Bellkite Crags, north of the Thornwood. The bells of the old crag-towers are ringing with no wind and no hands on them, and my captain there says the rocks have started to walk. Captain Odra Dusk is not a woman who sees things. Go to the old stones above her camp, then find her.',
      accepted: 'North, through the Thornwood, then up into the Crags. Odra keeps a camp below the old stones.' } },
  story_13: { giver: 'st26_odra', where: 'Cinderhold, in Greyspine east of the Crags', urgent: '"If the crags are singing, the mountain is next."',
    talk: {
      offer: 'Three great ones, and something with no shape between them. I don\'t know what to do with that. But I know who digs deepest: the Cindermaw smiths at Cinderhold, east of here in Greyspine. If the crags are singing, the mountain is next. Go and warn Durga Cindermaw. She\'ll listen to someone who has seen it.',
      accepted: 'East, along the mountains into Greyspine. Cinderhold is the walled town on the road.',
      active: 'East, along the mountains into Greyspine. Cinderhold is the walled town on the road.',
      declined: 'Another time, then. I\'ll be here.',
      ready: 'Singing crystal, and stones that get up and walk? Then that\'s what\'s been happening in my mines. The galleries have been straightening themselves. Tunnels we cut crooked are smooth and straight in the morning, and lit by stones that glow. My miners walked out. The Slagborn walked in: they think there\'s treasure in a mine that digs itself.' } },
  story_10: { giver: 'cindermaw_forgewife', where: 'The Sunthread Caravan, in the Ochre Wastes south-east of Greyspine',
    talk: {
      offer: 'My traders came up from the Ochre Wastes yesterday with a tale I\'d have laughed at a month ago: the Sunthread caravan\'s wells filled in one night, wells that have been dust for a lifetime. Remember the marks on the marsh-folk\'s stones? One was in the red desert. If the mountain is waking, so is the sand. Ayel Sunthread leads that caravan; she knows every well out there. Go to her.',
      accepted: 'South-east, down out of the mountains and into the Ochre Wastes. The marker shows the caravan.',
      active: 'South-east, down out of the mountains and into the Ochre Wastes. The marker shows the caravan.',
      declined: 'Another time, then. I\'ll be here.',
      ready: 'Durga sent you down off her mountain? Then it\'s not just us. Three of my wells filled in one night. Wells that have been dust since my mother\'s time. We drank and we thanked the sky. Then the sand started slipping away in long straight lines, and stone came up out of it. Columns. Standing as if somebody had just finished building them.' } },
  story_24: { giver: 'sunthread_matron', where: 'Brightwater, the Spire City in the Greening: the door of the Spire', urgent: '"Ayel fears someone will do something clever."',
    talk: {
      offer: 'Sleepers, under my sand. This is beyond a caravan. Your people have a city where they study what the old ones left behind: Brightwater, the Spire City, in the green land south of here. Go to the Archmagister there and tell her what you have seen: the Caretaker, the crystal, the sleepers. Before somebody does something clever.',
      accepted: 'South, into the green. You will see the tower long before the city.',
      declined: 'Another time, then. I\'ll be here.' } },
  story_22: { giver: 'st26_telva', where: 'The ancient halls of the Sunken Sands, north-east of Brightwater',
    talk: {
      offer: 'Whatever was decided up there, the sleepers did not wait for us. A rider came in from the Sunken Sands at first light, half dead from the ride. The sleepers under the dunes are not in their beds any more. They\'re walking. Not fighting. Walking, and looking at the sky, and asking questions in a tongue nobody knows. If anyone can talk to them, it is you. Go. Quickly.',
      accepted: 'North-east, out of the green and into the Sands. Follow the rider\'s tracks back.' } },
  story_27: { giver: 'st26_saveth', where: 'The black stone in the Ashen Marches; then Warden Iona Ashward, at Emberwatch',
    talk: {
      offer: 'The thing under us speaks through the black stones. The greatest of them stands in the Ashen Marches, north of here: your old battlefields, where the ash never settles. It is taller than your towers, and it talks. One of your people has watched it for thirty years, from Emberwatch: Iona Ashward. Go and look at the stone. Do not listen to it. Then find her.',
      accepted: 'North, out of the sand and over the hills, into the grey. You will know the stone when you see it.' } },
};
const mains = ORDER.map((id) => D.quests[id]);
if (mains.some((q) => !q || !q.main)) throw new Error('loop30: a main story step is missing');
ORDER.forEach((id, i) => {
  const q = D.quests[id];
  q.step = i + 1; q.of = 30;
  q.requires = i ? [ORDER[i - 1]] : [];
  if (LEVEL[id]) q.level = LEVEL[id];
  const h = HAND_ON[id];
  if (h) {
    if (h.giver) q.giver = h.giver;
    if (h.where) q.where = h.where;
    if (h.urgent) q.urgent = h.urgent;
    Object.assign(q.talk, h.talk);
  }
});
// the main steps in the quest list in their new order (where the first one was)
{
  const keys = Object.keys(D.quests), first = keys.indexOf(ORDER[0]), out = {};
  for (const k of keys.slice(0, first)) out[k] = D.quests[k];
  for (const k of ORDER) out[k] = D.quests[k];
  for (const k of keys.slice(first)) if (!(k in out)) out[k] = D.quests[k];
  D.quests = out;
}
// what townsfolk talk about follows the new order; Saveth wakes when the sleepers rise (after the Conclave now)
D.story.stages = [['early', null], ['mid', 'story_07'], ['late', 'story_09'], ['waking', 'story_15'], ['dark', 'story_25'], ['end', 'story_28']];
const saveth = W.npcs.find((x) => x.id === 'st26_saveth');
if (saveth) saveth.after = 'story_26';
// the runners and the deserter come between the steps they belong to
const WHEN = {
  runner_ayel: { after: 'story_14', before: 'story_11' }, sandscar_deserter: { after: 'story_11', before: 'story_24' },
  runner_durga: { after: 'story_21', before: 'story_14' }, st26_runner_sands: { after: 'story_26', before: 'story_23' },
  st26_runner_conclave: { after: 'story_12', before: 'story_25' }, st26_runner_ash: { after: 'story_23', before: 'story_28' },
};
for (const e of D.story.events) if (WHEN[e.id]) e.when = Object.assign({}, e.when, WHEN[e.id]);

fs.writeFileSync(FILE, JSON.stringify(D, null, 0));
console.log(`loop30: ${done ? 'levels already in the loop' : 'levels moved: ' + Object.entries(count).map(([k, v]) => `${v} ${k}`).join(', ')}` +
  `${lost.length ? `; not moved (no region): ${lost.join(', ')}` : ''}; the story is in the loop's order`);
