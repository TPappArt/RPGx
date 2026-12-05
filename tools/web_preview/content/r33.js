// Round 33 (owner, 2026-12-05: "continue": the rest of round 28's plan, which the owner said yes to: "Each region gets a
// short chapter list in the map's side list ... Finishing it gives a reward. Each town has a notice board in its square
// listing its quests ... Road events (GTA style): now and then, on a road near you, something happens for a minute or
// two, with gold and loot for joining in"): the data, in combat_data.json.
//
//   chapters       one a region: its story steps, its quests (half of them), its dungeons, a world boss, territory
//                  chiefs (up to 3), its waystone; and the reward for the lot (coins, experience, a piece of gear)
//   world.boards   a notice board in every town: where it stands (open ground near the middle, in sight of the town's
//                  people) and which way it faces
//   road_events    how often, how far ahead on the road, how long, the three kinds (an ambushed caravan, a runner chased
//                  by beasts, a rift tearing open), who comes in each region, and what it pays (loot table road_event)
// Safe to run again.   node tools/web_preview/content/r33.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FILE = path.join(HERE, 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const WORLD = JSON.parse(fs.readFileSync(path.join(HERE, 'data/world.json'), 'utf8'));
const P = require('./placing.js')(D, WORLD);
const say = (...a) => console.log('r33:', ...a);
const W = D.world, X = D.progression.xp_to_next;
const round5 = (v) => Math.max(5, Math.round(v / 5) * 5);
const REGIONS = W.areas.filter((a) => a.levels && a.kind !== 'continent');
const npcArea = new Map(W.npcs.map((n) => [n.id, n.area || null]));
const npcPlace = new Map(W.npcs.map((n) => [n.id, n.place || null]));

// ------------------------------------------------------------------ chapters
D.chapters = REGIONS.map((a) => {
  const mine = Object.entries(D.quests).filter(([, q]) => npcArea.get(q.giver) === a.id);
  const story = mine.filter(([, q]) => q.main).map(([k]) => k);
  const quests = mine.filter(([, q]) => !q.main && !q.repeat && q.goal.kind !== 'bounty' && !q.path).map(([k]) => k);
  const dungeons = Object.entries(D.dungeons).filter(([, d]) => d.area === a.id && d.mouth).map(([k, d]) => ({ id: k, flag: d.beast ? 'den:' + k : 'raid_done', name: d.name }));
  const bosses = W.world_bosses.filter((b) => b.area === a.id).map((b) => b.id);
  const chiefs = (W.territories || []).filter((t) => t.area === a.id && t.chief).map((t) => t.id);
  const stones = W.waystones.filter((s) => s.area === a.id).map((s) => s.id);
  const top = a.levels[1];
  return {
    area: a.id, name: a.name, levels: a.levels,
    story, quests, need_quests: Math.max(1, Math.ceil(quests.length / 2)),
    dungeons, bosses, need_bosses: Math.min(1, bosses.length),
    chiefs, need_chiefs: Math.min(3, chiefs.length), stones,
    reward: { coins: 50 * top, xp: round5(X[Math.min(59, top) - 1] * 0.2), gear: top < 6 ? 'green' : top < 20 ? 'blue' : 'purple', level: top },
  };
});
say(D.chapters.map((c) => `${c.name}: ${c.story.length} story, ${c.need_quests}/${c.quests.length} quests, ${c.dungeons.length} dungeons, ${c.need_bosses}/${c.bosses.length} bosses, ${c.need_chiefs}/${c.chiefs.length} chiefs, ${c.stones.length} stones`).join('\n     '));

// ------------------------------------------------------------------ notice boards
W.boards = [];
const towns = W.places.filter((p) => p.kind === 'town');
for (const t of towns) {
  const pad = P.padOf(t) || [t.pos[0], t.pos[1], (t.r || 20) * 0.8, null];
  const people = W.npcs.filter((n) => n.place === t.id);
  const spots = W.npcs.map((n) => [n.pos[0], n.pos[2]]);
  let best = null;
  for (const f of [0.22, 0.3, 0.38, 0.16, 0.46, 0.55, 0.65]) {
    for (let k = 0; k < 32 && !best; k++) {
      const a = (k * 2 * Math.PI) / 32, x = pad[0] + Math.sin(a) * pad[2] * f, z = pad[1] + Math.cos(a) * pad[2] * f;
      if (!P.dry(x, z) || P.nearBox(x, z, 1.5)) continue;
      if (spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 4)) continue;
      if (W.nodes.some((n) => Math.hypot(n.pos[0] - x, n.pos[1] - z) < 3)) continue;
      if (W.waystones.some((w) => Math.hypot(w.pos[0] - x, w.pos[1] - z) < 5)) continue;
      if (P.roadDist(x, z) < 1.2) continue;
      // in sight of the middle of the town and of someone who lives there (so it is out in the square)
      if (!P.clearLine(pad[0], pad[1], x, z, 0.4) && !people.some((n) => P.clearLine(n.pos[0], n.pos[2], x, z, 0.4))) continue;
      const ys = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => P.land.heightAt(x + u, z + v));
      if (Math.max(...ys) - Math.min(...ys) > 0.35) continue;
      best = { x, z };
    }
    if (best) break;
  }
  if (!best) { say('no room for a board in', t.name); continue; }
  const y = Math.round(P.land.heightAt(best.x, best.z) * 100) / 100;
  W.boards.push({ id: 'board_' + t.id, place: t.id, area: t.area, name: t.name, pos: [Math.round(best.x * 100) / 100, y, Math.round(best.z * 100) / 100],
    yaw: Math.round(Math.atan2(pad[0] - best.x, pad[1] - best.z) * 1000) / 1000 });
}
say(`${W.boards.length} notice boards in ${towns.length} towns`);

// ------------------------------------------------------------------ road events
const PASSIVE = new Set(Object.entries(D.wildlife).filter(([, w]) => w.temper === 'passive').map(([k]) => k));
const FIGHTERS = new Set(Object.keys(D.wildlife));
const bandits = {}, beasts = {};
for (const a of REGIONS) {
  const by = new Map();
  for (const c of W.camps.filter((c) => c.area === a.id)) {
    const ids = by.get(c.faction) || new Set();
    for (const m of c.members) if (!m.chief && D.enemies[m.id]) ids.add(m.id);
    by.set(c.faction, ids);
  }
  const best = [...by.entries()].sort((p, q) => q[1].size - p[1].size)[0];
  bandits[a.id] = best ? { faction: best[0], ids: [...best[1]] } : null;
  const kinds = new Set();
  for (const p of W.pockets.filter((p) => p.area === a.id && !p.chief && !p.hq)) {
    const w = D.wildlife[p.species];
    // beasts that hunt: animals (they have meat), wild, that run you down (a pack or a territorial one; not one that
    // waits in ambush), not a clan warrior, a skeleton or an Ancient
    if (w && FIGHTERS.has(p.species) && !PASSIVE.has(p.species) && !w.boss && w.attack && !/void/.test(p.species) && w.meat && w.faction === 'wild' &&
      (w.behaviour === 'pack' || w.behaviour === 'territorial')) kinds.add(p.species);
  }
  beasts[a.id] = kinds.size ? [...kinds] : ['thornhound'];
}
D.road_events = {
  first: 150, every: [240, 420], last: 180, ahead: [55, 85], near_road: 45, away: 260, town_gap: 30,
  weights: { caravan: 0.4, runner: 0.35, rift: 0.25 },
  kinds: {
    caravan: { name: 'An ambushed caravan', alert: 'Shouts on the road ahead: a caravan is under attack!', done: 'The caravan is safe. The merchant presses coins on you, and a chest from the wagon.',
      failed: 'The bandits made off with the caravan\'s goods.', foes: [3, 4], beam: [1.0, 0.78, 0.3] },
    runner: { name: 'A runner chased by beasts', alert: 'Someone is running down the road ahead, beasts at their heels!', done: 'The beasts are down. The runner, out of breath, thanks you and pays what they can.',
      failed: 'The runner is gone, and the beasts with them.', foes: [3, 3], beam: [1.0, 0.42, 0.3] },
    rift: { name: 'A rift tears open', alert: 'The ground shakes: a rift tears open on the road ahead!', done: 'The rift closes. Something it brought through lies on the road.',
      failed: 'The rift closed without you.', foes: [3, 3], waves: 2, wave2: ['riftsworn_cutthroat', 'riftsworn_cutthroat', 'riftsworn_brute'], beast: 'fam_void_hound', beam: [0.72, 0.42, 1.0] },
  },
  bandits, beasts,
  pay: { coins_per_level: 3, coins_base: 10, xp: 0.06 },
  _: "Round 33 (round 28's plan, the owner's yes): now and then (first after 150 s, then every 4 to 7 minutes) while you are out of a town and near a road, something happens on the road 55 to 85 m ahead of you. Each lasts 3 minutes; join in and it pays coins, a little experience and a chest (loot table road_event, at the region's level).",
};
D.loot.road_event = { coins: [10, 24], zone: 'world', items: [
  { set: 'leather', chance: 0.3 }, { set: 'iron', chance: 0.3 }, { set: 'cloth', chance: 0.2 },
  { weapon_of: ['sword', 'mace', 'axe', 'bow', 'staff', 'dagger', 'wand'], chance: 0.35 },
  { item: 'healing_draught', chance: 0.8, count: [1, 2] }, { item: 'roast_meat', chance: 0.5, count: [1, 2] } ] };
say(`road events: bandits in ${Object.values(bandits).filter(Boolean).length} regions, beasts ${Object.entries(beasts).map(([k, v]) => k + ':' + v.length).join(' ')}`);

// ------------------------------------------------------------------ the chase (owner: "can we make the mob that is being hit
// to still follow you ... any ones you dont attack can reset. In dungeons ... you never lose agro"): one you hit gives up
// only once it has lost you (this far, this long); combat.js stays()
D.rules.chase_lost_distance = 90;
D.rules.chase_lost_after = 5;
// ... and a foe further off than this (one that lost you, a beast boss you walked away from) does not keep you "in combat"
D.rules.combat_far = 120;

fs.writeFileSync(FILE, JSON.stringify(D));
say('done');
