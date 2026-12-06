// Round 36 (owner, 2026-12-06: "continue": the last of round 28's plan, which the owner said yes to: "Fewer 'defeat 10'
// quests ... New kinds of quest: defend a camp from waves; hold a point; chase a thief; a timed rescue. Rift Trials (MU's
// Blood Castle and Devil Square): in each capital, a ticket bought with gold opens a timed event at your level: waves,
// then a boss, with item-level loot ... It becomes the repeatable fight in place of the arena's 20-minute wait"): the
// data, in combat_data.json.
//
//   rift_trials        the trial: where its stone floor lies (far off the land, like the dungeons), the ticket, the clock,
//                      the five waves and the Gatebreaker, what it pays (loot table rift_trial)
//   world.rift_gates   a rift gate in Millford and the two capitals (Tidemark, Brightwater), by the notice board
//   quest_tasks        the new kinds' numbers (how near it starts, waves, holding, the thief, the rescue clock)
//   quests             16 of the "put down N" quests become the new kinds, four of each, across nine regions, with
//                      their own words; world.quest_spots: where each happens (open, dry, flat ground near the giver,
//                      away from towns, camps and hostile ground)
// Safe to run again (it starts from the quests' old goals, kept in quests[id].old_goal).
//   node tools/web_preview/content/r36.js
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FILE = path.join(HERE, 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const WORLD = JSON.parse(fs.readFileSync(path.join(HERE, 'data/world.json'), 'utf8'));
const P = require('./placing.js')(D, WORLD);
global.RPGX_COMBAT = D;
const WD = require(path.join(HERE, 'world.js'));
const say = (...a) => console.log('r36:', ...a);
const W = D.world;
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ Rift Trials
const WEAPONS = ['sword', 'mace', 'axe', 'bow', 'staff', 'dagger', 'wand'];
D.rift_trials = {
  _: 'Round 36: a ticket at a rift gate (world.rift_gates) opens a timed fight at your level on a stone floor out in the rift (`origin`, far off the land like the dungeons; `r` its edge): `countdown` s, then the waves one after another with `break` s between (`heal` of your health back); the clock (`time` s) runs from the first wave. All down in time: coins, experience and a chest (loot table rift_trial); under `par` s more of each and a piece more, blue at the least. Fall, run out of time or step out and the ticket is spent. No wait between trials: the ticket is the price.',
  origin: [9000, 0, 6000], r: 22,
  arrive: [0, 15], arrive_yaw: Math.PI, rift: [0, -17], exit: [0, 20.5],
  ticket: { base: 30, per_level: 6 },
  time: 300, par: 180, countdown: 8, break: 6, heal: 0.25,
  waves: [
    { name: 'Void hounds', foes: [{ beast: 'fam_void_hound', n: 4 }] },
    { name: 'Stalkers and casters', foes: [{ beast: 'fam_rift_stalker', n: 2 }, { beast: 'fam_hollow_caster', n: 2 }] },
    { name: 'The Riftsworn', foes: [{ enemy: 'riftsworn_brute', n: 1, elite: true }, { enemy: 'riftsworn_cutthroat', n: 2 }, { enemy: 'riftsworn_archer', n: 1 }] },
    { name: 'Maw horrors', foes: [{ beast: 'fam_maw_horror', n: 2 }, { beast: 'fam_void_hound', n: 3 }] },
    { name: 'The Gatebreaker', boss: true, foes: [{ beast: 'fam_rift_behemoth', n: 1, boss: true }, { beast: 'fam_void_hound', n: 2 }] },
  ],
  boss: { name: 'The Gatebreaker', title: 'Warden of the Trial' },
  pay: { coins_base: 60, coins_per_level: 15, xp: 0.12, pieces: 2, floor: 'green', fast_coins: 1.5, fast_xp: 1.5, fast_floor: 'blue' },
  table: 'rift_trial',
  lines: [
    'The rift takes your ticket and folds shut behind you. Stone underfoot, nothing past the edge.',
    'Far below, the land turns slowly. Up here there is only the floor, the rift, and what comes out of it.',
    'Five waves and the Gatebreaker. The rift keeps the time.',
  ],
};
// the chest: a piece of armour of your sets and a weapon of your path (twice over, three times under par); potions
D.loot.rift_trial = {
  coins: [0, 0], zone: 'world', tier: 'elite',
  items: [{ set: 'steel', chance: 1 }, { weapon_of: WEAPONS, chance: 1 }, { item: 'healing_draught', chance: 1, count: [1, 2] }],
};

// a rift gate by the notice board in Millford, Tidemark and Brightwater
W.rift_gates = [];
for (const id of ['fr_millford', 'fr_tidemark', 'fr_brightwater']) {
  const t = W.places.find((p) => p.id === id), b = W.boards.find((x) => x.place === id);
  const spots = W.npcs.map((n) => [n.pos[0], n.pos[2]]);
  let best = null;
  for (const d of [7, 9, 11, 13, 16, 19]) {
    for (let k = 0; k < 36 && !best; k++) {
      const a = b.yaw + Math.PI / 2 + (k * 2 * Math.PI) / 36, x = b.pos[0] + Math.sin(a) * d, z = b.pos[2] + Math.cos(a) * d;
      if (!P.dry(x, z) || P.nearBox(x, z, 2.6)) continue;
      if (spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 4.5)) continue;
      if (W.nodes.some((n) => Math.hypot(n.pos[0] - x, n.pos[1] - z) < 4)) continue;
      if (W.waystones.some((w) => Math.hypot(w.pos[0] - x, w.pos[1] - z) < 6)) continue;
      if (P.roadDist(x, z) < 2.2) continue;
      const ys = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([u, v]) => P.land.heightAt(x + u, z + v));
      if (Math.max(...ys) - Math.min(...ys) > 0.5) continue;
      best = { x, z };
    }
    if (best) break;
  }
  if (!best) { say('no room for a rift gate in', t.name); continue; }
  const yaw = Math.atan2(b.pos[0] - best.x, b.pos[2] - best.z);       // (facing the board, the square's middle)
  W.rift_gates.push({ id: 'gate_' + id, place: id, area: t.area, name: t.name, pos: [r2(best.x), r2(P.land.heightAt(best.x, best.z)), r2(best.z)], yaw: Math.round(yaw * 1000) / 1000 });
}
say(`rift gates: ${W.rift_gates.map((g) => g.name).join(', ')}`);

// ------------------------------------------------------------------ the new kinds of quest
D.quest_tasks = {
  _: 'Round 36: the new quest kinds. Each happens at its quest spot while you are on it: it starts when you come within `start` m (a rescue: rescue.start) and stops if you go `away` m off or fall (start again by coming back). defend: `waves` waves of foes[i] from `from` m, `break` s apart. hold: stand in the ring (`r` m) for `need` s; outside it drains (`drain` a second); `group` foes come every `every` s. chase: the thief bolts when you come within `bolt` m at `speed` m/s, tiring to `tired` of it after `tire_after` s; within `catch` m you have them; `escape` m ahead and they are gone (back at their spot after `back_after` s). rescue: the clock (`time` s) starts at `start` m; put down the guards and free the captive (G) before it runs out.',
  start: 32, away: 80,
  defend: { waves: 3, foes: [3, 4, 5], from: 24, break: 5 },
  hold: { need: 60, r: 6, drain: 0.5, every: 14, group: [2, 3], from: 24 },
  chase: { speed: 8.8, tired: 0.62, tire_after: 14, bolt: 16, escape: 60, catch: 2.4, back_after: 10, turns: [0, 30, 60, 90, 120, 150] },
  rescue: { start: 110, time: 150, guards: [3, 4], free: 2.6, back_after: 12 },
};
const T = D.quest_tasks;

const person = (name, base, skin, wear) => ({ name, base, skin, wear });
const LEATHER = { chest: 'leather', boots: 'leather' }, CLOTH = { chest: 'cloth', boots: 'leather' };
const NEW = {
  // ---- defend: three waves at a place you stand by someone
  fq_hollins_1: { kind: 'defend', name: 'Hounds at the Pens', label: 'Defend the sheep pens', person: person('Tam Brask', 'human_male', 0, LEATHER),
    props: [['hay', 2.6, 1.2, 20], ['fence', -2.4, 1.8, 90], ['fence', -2.4, -1.4, 90]],
    offer: 'We\'ve lost three lambs this week to Thornhounds. They come in through the hedges at dusk, and they come in threes and fours. Stand at the pens with my lad Tam and see them off.',
    accepted: 'The pens are out past the hedges. Tam\'s there already, with a stick and not much else.',
    active: 'Are the pens still standing? Tam\'s out there on his own.',
    ready: 'Tam says you stood there like a wall. Three rushes, and not a lamb lost. Here: you\'ve earned it.' },
  water_and_thread_1: { kind: 'defend', name: 'Raiders at the Wells', label: 'Defend the wells', person: person('Isha Sunthread', 'keth_female', 1, CLOTH),
    props: [['barrel', 2.2, 1.0, 0], ['barrel', 2.9, -0.4, 40], ['crate', -2.4, 1.6, 15]],
    offer: 'The caravan moves when the water moves, and the Sandscars know it. They hit the wells while we fill the skins. Stand with Isha at the wells and hold them off: three rushes, maybe more.',
    accepted: 'Isha is at the wells now, filling what she can. Go.',
    active: 'Every skin she fills is a day of road. Keep them off her.',
    ready: 'Full skins, and nobody hurt. The caravan moves at first light. Here, you\'ve earned this.' },
  fq_old_thatch_1: { kind: 'defend', name: 'Diggers in the Fields', label: 'Defend the east field', person: person('Ansel Thatch', 'human_male', 2, LEATHER),
    props: [['hay', 2.4, 1.4, 0], ['hay', -2.2, 2.0, 50], ['fence', 0, -2.8, 0]],
    offer: 'White stone\'s coming up through my east field like turnips, and the Tombcutters come every night to dig it out, more each time. Stand at the field with my brother Ansel and drive them off, three times if it takes it.',
    accepted: 'Ansel\'s at the east field with a pitchfork. Don\'t let him do anything brave.',
    active: 'Is the field still a field?',
    ready: 'They\'ve left off digging. My turnips thank you.' },
  cinders_and_slag_1: { kind: 'defend', name: 'Horns on the Road', label: 'Defend the ore wagon', person: person('Brakka Cindermaw', 'brann_male', 1, { chest: 'iron', boots: 'iron' }),
    props: [['wagon', 0, 0, 0], ['crate', 2.6, -1.8, 30]],
    offer: 'A forge needs ore, and our ore wagon\'s stuck on the high road with a broken wheel. The crag horns keep charging it. Get up there and keep them off Brakka while he mends it.',
    accepted: 'The wagon\'s up the high road. Brakka will have the wheel on by the third charge, if you\'re there.',
    active: 'Is the wagon moving yet?',
    ready: 'The ore\'s in the yard and the wheel held. That\'s done, then. Good work.' },
  // ---- hold: stand in the ring a minute while foes come
  fq_tidemark_1: { kind: 'hold', name: 'The True Light', label: 'Keep the beacon lit', props: [['brazier', 0, 0, 0], ['banner_pole', 1.6, 0.6, 0]], fire: true,
    offer: 'Wreckers. They put out the harbour beacon on the point and light false lamps on the rocks, then pick the ships clean when they run aground. Go up to the beacon and keep the true light burning: stand by it a minute while they try to douse it.',
    accepted: 'The beacon\'s on the point. Keep it burning a full minute, whatever comes up the path.',
    active: 'Is the light still burning?',
    ready: 'The true light burned all night, and two ships came in safe. Take this harpoon: it came off a wrecker who won\'t need it.' },
  mapmakers_errands_1: { kind: 'hold', name: 'A Line on the Map', label: 'Hold the survey stone', props: [['standing_stone', 0, 0, 0], ['post', 1.4, 0.8, 0]],
    offer: 'I need one sighting from the old survey stone near the city, and the Tombcutters dig all round it. Hold the stone for a minute while my instruments settle. They will come at you; let them.',
    accepted: 'The stone is marked on your map. A minute by it, and the line is mine.',
    active: 'The instruments need a full minute. Hold the stone.',
    ready: 'A clean line, straight to the Buried Stair. That\'s done, then. Good work.' },
  fq_greyfold_1: { kind: 'hold', name: 'The Cairn on the Moor', label: 'Hold the cairn', props: [['standing_stone', 0, 0, 30], ['banner_pole', -1.5, 0.8, 0]],
    offer: 'The flock comes over the moor today, and the craghorns are in a temper. Stand at the old cairn and keep their eyes on you for a minute while the shepherds get the flock past.',
    accepted: 'The cairn\'s up on the moor. A minute, that\'s all the flock needs.',
    active: 'Hold the cairn. The flock\'s nearly over.',
    ready: 'The flock\'s safe down in the fold. My sheep thank you, in their way.' },
  fq_emberwatch_1: { kind: 'hold', name: 'Hold the Line', label: 'Hold the line marker', props: [['banner_pole', 0, 0, 0], ['brazier', 1.5, 0.6, 0]], fire: true,
    offer: 'The grey is spreading, and the Riftsworn come with it. They\'re probing the old line marker east of here. If they take it, the Watch is flanked. Hold the marker a minute. They will come in numbers.',
    accepted: 'The marker\'s east of here. One minute. The Watch counts on it.',
    active: 'Hold the marker.',
    ready: 'The line held. You fight like the Watch. Take this: a Watch hand-cannon. Keep the grey back with it.' },
  // ---- chase: a thief bolts; catch them
  fq_jory_2: { kind: 'chase', name: 'The Sandscar Runner', label: 'Catch the Sandscar runner', item: 'the runner\'s word', person: person('Sandscar runner', 'human_male', 2, { chest: 'leather' }),
    props: [['crate', 1.4, 0.8, 20], ['sack', -1.2, 1.0, 0]],
    offer: 'If the Sandscars are still between Jory and home, he\'ll never come out. One of the ones who took the cart sells our flour out past the fields, bold as you like. Catch him: he runs like a hare, but hares tire. He\'ll know where they\'re watching for Jory.',
    accepted: 'He\'s out past the fields with our flour. Run him down.',
    active: 'Catch the runner. He\'ll know where they watch.',
    caught: 'All right! All right! They watch the north road, not the old camp. Let me go!',
    ready: 'They\'re watching the north road? Then the way to the old camp is open, for now. Now the hard part.' },
  smugglers_channel_2: { kind: 'chase', name: 'The Ledger', label: 'Catch the smugglers\' runner', item: 'the smugglers\' ledger', person: person('Mirewater runner', 'nymari_male', 1, { chest: 'leather' }),
    props: [['barrel', 1.3, 0.9, 0], ['crate', -1.3, 0.8, 30]],
    offer: 'The Mirewater smugglers keep a ledger: who they pay, where they land. Their runner carries it, and he waits for a boat out by the reeds. Catch him before the boat does.',
    accepted: 'He waits by the reeds. Don\'t let him reach the water.',
    active: 'The ledger. Bring me the ledger.',
    caught: 'Take it, take it! It\'s only names!',
    ready: 'Names, landings, payments. With this, the channel is ours again. Good work.' },
  r23_ishka_1: { kind: 'chase', name: 'Thieves of Water', label: 'Catch the rod thief', item: 'Ishka\'s divining rod', person: person('Sandscar thief', 'keth_male', 0, { chest: 'leather' }),
    props: [['crate', 1.2, 0.8, 0]],
    offer: 'My rod finds water. The Sandscars find me, and take it. One of them has it now, and he sits out in the dunes as if he owned them. Catch him. He is quick, but the sand is quicker to tire a man.',
    accepted: 'He sits in the dunes with my rod across his knees. Go.',
    active: 'My rod. Without it the wells sleep.',
    caught: 'It\'s just a stick! Take your stick!',
    ready: 'My rod. The wells will breathe again. But their leader drinks from the deep spring still.' },
  fq_sandmouth_2: { kind: 'chase', name: 'The Water-Charts', label: 'Catch the chart thief', item: 'the water-charts', person: person('Sandscar thief', 'human_male', 1, { chest: 'leather' }),
    props: [['crate', 1.3, 0.8, 0], ['barrel', -1.2, 1.1, 0]],
    offer: 'It was the Sandscars. They took my water-charts: every well between here and the Long Rest. Without them my caravans die of thirst. The thief camps alone out in the sand. Run him down.',
    accepted: 'He\'s out in the sand. Run him down before he sells the charts.',
    active: 'The charts. Every well on the road is on them.',
    caught: 'Here! Here, they\'re yours! I can\'t read them anyway!',
    ready: 'Every well, every mark. My caravans roll at dawn.' },
  // ---- rescue: a captive, guards, a clock
  fq_reedhaven_2: { kind: 'rescue', name: 'Taken in the Reeds', label: 'Free Pell the ferryman', person: person('Pell the ferryman', 'human_male', 1, LEATHER),
    props: [['post', 0, -0.7, 0], ['tent', -4, 2.5, 30], ['barrel', 3.2, 1.6, 0]],
    offer: 'Those Mirewater thieves took our nets, and now they\'ve taken Pell, our ferryman, for not paying them. They hold him at their landing in the reeds, and they\'ll take him downriver soon. Get there quick and cut him loose.',
    accepted: 'Go, quickly. Once they put him in a boat, he\'s gone.',
    active: 'Pell. Did you find Pell?',
    freed: 'You came! Quick, before the boat comes back. I know the way home.',
    late: 'Too late: the boat has taken Pell downriver. They\'ll bring him back up to the landing to bargain. Try again.',
    ready: 'Pell\'s home, and angry, and alive. They\'ll find somewhere else to fish.' },
  cinders_and_slag_2: { kind: 'rescue', name: 'Turned Out, Not Gone', label: 'Free Hob the forge-hand', person: person('Hob the forge-hand', 'brann_male', 0, { chest: 'leather', boots: 'iron' }),
    props: [['post', 0, -0.7, 0], ['tent', 3.8, 2.2, -20], ['crate', -3, 1.8, 0]],
    offer: 'The Slagborn we turned out took one of my forge-hands on their way: Hob. They\'ll march him off to their pits before long, and nobody comes back from the pits. Get him back.',
    accepted: 'They hold him in the open, on the way to the pits. You haven\'t long.',
    active: 'Hob. Bring me Hob.',
    freed: 'Took your time! No, no. Thank you. I\'ll find my own way back to the forge.',
    late: 'Too late: they marched Hob off. They\'ll stop at the same place tonight. Go back and try again.',
    ready: 'Hob\'s back at the anvil, swearing at everyone. Good. Here, you\'ve earned this.' },
  r23_maris_1: { kind: 'rescue', name: 'Lights on the Rocks', label: 'Free the ship\'s boy', person: person('Tobin, a ship\'s boy', 'human_male', 2, CLOTH),
    props: [['post', 0, -0.7, 0], ['barrel', 3, 1.4, 0], ['crate', -3.2, 1.6, 0]],
    offer: 'Three boats on the rocks this month. False lanterns. The wreckers light them. Off the last one they took a ship\'s boy, Tobin, and they mean to sell him at the next landing. Find him before they move.',
    accepted: 'They hold him by the rocks. You haven\'t long.',
    active: 'Tobin. Is he alive?',
    freed: 'I knew someone would come. I knew it. Which way is the sea?',
    late: 'Too late: they moved Tobin up the coast. They\'ll bring him back to the same rocks to wait for the buyer. Try again.',
    ready: 'Tobin is home. But Kell Brine still lights the big lantern.' },
  r23_edda_1: { kind: 'rescue', name: 'Grey Hunters', label: 'Save the blight-watcher', person: person('Corin, a blight-watcher', 'human_male', 0, CLOTH),
    props: [['standing_stone', 0, -1.1, 0]],
    offer: 'I watch the blight. It spreads, and the beasts in it change. The Ashhounds hunt in silence now, and they have cornered my partner Corin at the old stone. He cannot hold them long. Go.',
    accepted: 'The old stone, east in the ash. Run.',
    active: 'Corin. Is he still standing?',
    freed: 'I counted every one of them while I waited. Fewer than last year. Thank you.',
    late: 'Too late: Corin had to run for it, and the hounds are back at the stone. He will make for it again. Go back.',
    ready: 'Corin is home. Fewer hounds than last year. But their mother still breeds them.' },
};

// where each happens: open, dry, flat ground, 110-380 m from the giver, in the quest's region, away from towns, camps,
// hostile ground, world bosses, creatures and the rest
const HOSTILE = new Set(['bandit_hold', 'hound_run', 'mire', 'ruins']);
const CITIES = W.places.filter((p) => p.kind === 'town' || p.kind === 'castle' || p.capital || p.kind === 'camp');
const npcOf = new Map(W.npcs.map((n) => [n.id, n]));
const used = [];
for (const k of Object.keys(W.quest_spots)) if (k.startsWith('q36_')) delete W.quest_spots[k];     // (a run again places them afresh)
function flatAt(x, z, r) {
  const ys = [];
  for (let u = -r; u <= r; u += r / 2) for (let v = -r; v <= r; v += r / 2) ys.push(P.land.heightAt(x + u, z + v));
  return Math.max(...ys) - Math.min(...ys);
}
// (`loose`: a second try for steep or crowded regions, Greyspine and the Ashen Marches: a little steeper, nearer things)
function goodSpot(x, z, area, kind, loose = 1) {
  const a = WD.areaAt(x, z);
  if (!a || a.id !== area || !P.dry(x, z)) return false;
  const r = kind === 'hold' ? 8 : 6;
  for (const [u, v] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (!P.dry(x + u, z + v)) return false;
  if (flatAt(x, z, r) > (kind === 'hold' ? 1.3 : 1.6) * loose) return false;
  if (P.nearBox(x, z, 8) || P.roadDist(x, z) < 3) return false;
  if (CITIES.some((p) => Math.hypot(p.pos[0] - x, p.pos[1] - z) < (p.r || 20) + 45)) return false;
  if (W.camps.some((c) => Math.hypot(c.pos[0] - x, c.pos[2] - z) < (c.r || 12) + 45)) return false;
  if (W.pockets.some((c) => Math.hypot(c.pos[0] - x, c.pos[2] - z) < (c.r || 10) + 30 / loose)) return false;
  if (W.world_bosses.some((b) => Math.hypot(b.pos[0] - x, b.pos[2] - z) < 90 / loose)) return false;
  if ((W.territories || []).some((t) => HOSTILE.has(t.kind) && Math.hypot(t.pos[0] - x, t.pos[1] - z) < t.r * 0.7 / loose)) return false;
  if (W.waystones.some((w) => Math.hypot(w.pos[0] - x, w.pos[1] - z) < 25)) return false;
  if (W.nodes.some((n) => Math.hypot(n.pos[0] - x, n.pos[1] - z) < 7)) return false;
  if (Object.values(W.quest_spots).concat(used).some((s) => Math.hypot(s.pos[0] - x, s.pos[2] - z) < 40)) return false;
  if (kind === 'chase') {               // room to run: most of the ground 40 m round is dry
    let dry = 0;
    for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; if (P.dry(x + Math.sin(a) * 40, z + Math.cos(a) * 40)) dry++; }
    if (dry < 9) return false;
  }
  return true;
}
for (const [qid, N] of Object.entries(NEW)) {
  const q = D.quests[qid];
  if (!q) { say('no quest', qid); continue; }
  if (!q.old_goal) q.old_goal = q.goal;                       // (kept: running this again starts from the old goal)
  const old = q.old_goal, g = npcOf.get(q.giver);
  const area = old.area || (g && g.area);
  const from = g ? [g.pos[0], g.pos[2]] : null;
  let best = null;
  for (const loose of [1, 1.5, 2, 3]) {
    for (const d of [170, 140, 210, 120, 250, 290, 330, 380, 440, 500, 560]) {
      for (let k = 0; k < 64 && !best; k++) {
        const a = (k * 2 * Math.PI) / 64 + d, x = from[0] + Math.sin(a) * d, z = from[1] + Math.cos(a) * d;
        if (goodSpot(x, z, area, N.kind, loose)) best = { x, z };
      }
      if (best) break;
    }
    if (best) break;
  }
  if (!best) { say('NO SPOT for', qid, area); continue; }
  const sid = 'q36_' + qid, y = r2(P.land.heightAt(best.x, best.z));
  const yaw = Math.round(Math.atan2(from[0] - best.x, from[1] - best.z) * 1000) / 1000;
  const spot = { pos: [r2(best.x), y, r2(best.z)], yaw, area, near: `${Math.round(Math.hypot(best.x - from[0], best.z - from[1]))} m from ${(D.quest_givers[q.giver] || {}).name || 'the giver'}` };
  W.quest_spots[sid] = spot;
  used.push(spot);
  const foes = old.faction ? { faction: old.faction } : { species: old.species };
  const count = N.kind === 'defend' ? T.defend.waves : N.kind === 'hold' ? T.hold.need : 1;
  q.goal = { kind: N.kind, spot: sid, count, label: N.label, area, foes };
  if (N.person) q.goal.person = N.person;
  if (N.item) q.goal.item = N.item;
  if (N.props) q.goal.props = N.props;
  if (N.fire) q.goal.fire = true;
  q.name = N.name;
  q.where = spot.near;
  Object.assign(q.talk, { offer: N.offer, accepted: N.accepted, active: N.active, ready: N.ready });
  for (const k of ['caught', 'freed', 'late']) if (N[k]) q.talk[k] = N[k];
}
const kinds = {};
for (const q of Object.values(D.quests)) kinds[q.goal.kind] = (kinds[q.goal.kind] || 0) + 1;
say('quest goals now:', JSON.stringify(kinds));

fs.writeFileSync(FILE, JSON.stringify(D));
say('done');
