// Test for round 36 (round 28's plan, which the owner said yes to; owner 2026-12-06: "continue"): Rift Trials (a ticket
// at a rift gate, five waves and the Gatebreaker against the clock, a chest) and the new kinds of quest (defend a place
// from waves, hold a spot, chase a thief, a timed rescue), which 16 of the "put down N" quests became.
// Run: node tools/web_preview/tests/round36.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const WORLD = require(path.join(HERE, 'data/world.json'));
const D = require(path.join(HERE, 'combat_data.json'));
const TR = require(path.join(HERE, 'trials.js'));
const QL = require(path.join(HERE, 'quests.js'));
const WD = require(path.join(HERE, 'world.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const MU = require(path.join(HERE, 'music.js'));
const P = require(path.join(HERE, 'content/placing.js'))(D, WORLD);

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
let seed = 36;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const W = D.world, RT = D.rift_trials, TK = D.quest_tasks;

// ------------------------------------------------------------------ the gates and the trial's data
{
  const G = W.rift_gates || [];
  check(G.length === 3 && ['fr_millford', 'fr_tidemark', 'fr_brightwater'].every((id) => G.some((g) => g.place === id)), `three rift gates: ${G.map((g) => g.name).join(', ')}`);
  check(G.every((g) => { const b = W.boards.find((x) => x.place === g.place); return b && Math.hypot(b.pos[0] - g.pos[0], b.pos[2] - g.pos[2]) < 21 && P.dry(g.pos[0], g.pos[2]) && !P.nearBox(g.pos[0], g.pos[2], 2.4); }), 'each by its town\'s notice board, on dry open ground');
  check(RT.waves.length === 5 && RT.waves[4].boss && RT.waves.slice(0, 4).every((w) => !w.boss), 'five waves, the last the Gatebreaker');
  const ok = RT.waves.every((w) => w.foes.every((f) => (f.beast ? D.wildlife[f.beast] : D.enemies[f.enemy])));
  check(ok, 'every foe of every wave is a creature or a foe the game has (void hounds, rift stalkers, hollow casters, Riftsworn, maw horrors, a rift behemoth)');
  check(D.loot[RT.table] && D.loot[RT.table].items.some((e) => e.set) && D.loot[RT.table].items.some((e) => e.weapon_of), 'its chest: armour of your sets and a weapon of your path');
  // the origin is clear of every dungeon and off the land
  const clear = Object.values(D.dungeons).every((d) => Math.hypot(d.origin[0] - RT.origin[0], d.origin[2] - RT.origin[2]) > 600);
  check(clear && !WD.areaAt(RT.origin[0], RT.origin[2]), 'the trial\'s floor lies off the land, far from every dungeon');
}

// ------------------------------------------------------------------ the ticket, the pay, the run
{
  check(TR.ticket(1) === 36 && TR.ticket(20) === 150 && TR.ticket(60) === 390, `a ticket: ${TR.ticket(1)} coins at 1, ${TR.ticket(20)} at 20, ${TR.ticket(60)} at 60`);
  const slow = TR.payOf(20, 250), fast = TR.payOf(20, 120);
  check(slow.coins === 360 && slow.pieces === 2 && slow.floor === 'green' && !slow.fast, `a win at 20 pays ${slow.coins} coins and two pieces, green at the least`);
  check(fast.fast && fast.coins === 540 && fast.pieces === 3 && fast.floor === 'blue' && fast.xp > slow.xp, `under ${TR.clock(RT.par)}: ${fast.coins} coins, three pieces, blue at the least, more experience`);
  check(slow.coins > TR.ticket(20) * 2, 'a win pays more than twice the ticket (and the chest besides)');
  // a run
  const run = new TR.TrialRun(12);
  const ev = [];
  const step = (dt, alive, dead = false) => { run.tick(dt, alive, dead); ev.push(...run.events.splice(0)); };
  step(RT.countdown - 0.5, 0);
  check(run.state === 'countdown' && run.left === RT.time && !ev.length, 'the countdown: the clock does not run yet');
  step(1, 0);
  check(run.state === 'wave' && ev.length === 1 && ev[0].what === 'wave' && ev[0].wave === 0, 'then the first wave');
  step(10, 4);
  check(run.state === 'wave' && near(run.left, RT.time - 10, 0.01), 'while foes stand, the wave goes on, the clock runs');
  step(0.1, 0);
  check(run.state === 'break' && ev.at(-1).what === 'break' && ev.at(-1).heal === RT.heal, `a wave down: a break of ${RT.break} s, ${RT.heal * 100}% of your health back`);
  for (let w = 1; w < 5; w++) { step(RT.break + 0.1, 0); step(5, 3); step(0.1, 0); }
  const won = ev.filter((e) => e.what === 'won');
  check(run.state === 'won' && won.length === 1 && ev.filter((e) => e.what === 'wave').length === 5 && ev.find((e) => e.what === 'wave' && e.wave === 4).boss, `five waves, the fifth a boss, and won in ${Math.round(won[0].used)} s`);
  step(5, 0);
  check(ev.filter((e) => e.what === 'won').length === 1, 'nothing more once it is over');
  const late = new TR.TrialRun(5);
  late.tick(RT.countdown + 0.1, 0); late.tick(RT.time + 1, 3);
  check(late.state === 'failed' && late.why === 'time', 'the clock runs out: failed');
  const fell = new TR.TrialRun(5);
  fell.tick(RT.countdown + 0.1, 0); fell.tick(1, 3, true);
  check(fell.state === 'failed' && fell.why === 'fell', 'you fall: failed');
  check(TR.waveFoes(2).length === 4 && TR.waveFoes(2).filter((f) => f.elite).length === 1 && TR.waveFoes(4).filter((f) => f.boss).length === 1, 'the Riftsworn wave has its elite, the last wave its Gatebreaker');
}

// ------------------------------------------------------------------ the chest's colours
{
  const pieces = (floor, il) => {
    const out = [];
    for (let k = 0; k < 200; k++) for (const x of INV.rollLoot(RT.table, rnd, { cls: 'melee', il, level: il, floor }).items) { const it = D.items[INV.idOf(x)]; if (it && (it.kind === 'armour' || it.kind === 'weapon')) out.push(INV.modOf(x) ? INV.modOf(x).r : 'grey'); }
    return out;
  };
  const RANK = ['grey', 'green', 'blue', 'purple', 'orange'];
  const blue = pieces('blue', 25), green = pieces('green', 25), low = pieces('blue', 3);
  check(blue.length === 400 && blue.every((r) => RANK.indexOf(r) >= 2), `a quick win's chest: blue at the least (${blue.filter((r) => r === 'purple').length} Epic of ${blue.length})`);
  check(green.every((r) => RANK.indexOf(r) >= 1) && green.some((r) => r === 'green'), 'a slower win\'s: green at the least');
  check(low.every((r) => r === 'green'), 'under level 6 a blue floor steps down to green (no blue before 6)');
}

// ------------------------------------------------------------------ the 16 quests of the new kinds
{
  const Q = D.quests, mine = Object.entries(Q).filter(([, q]) => TR.TASK_KINDS.includes(q.goal.kind));
  const by = {};
  for (const [, q] of mine) by[q.goal.kind] = (by[q.goal.kind] || 0) + 1;
  check(mine.length === 16 && TR.TASK_KINDS.every((k) => by[k] === 4), `16 quests of the new kinds, four of each (${JSON.stringify(by)})`);
  check(new Set(mine.map(([, q]) => q.goal.area)).size >= 9, `across ${new Set(mine.map(([, q]) => q.goal.area)).size} regions`);
  check(mine.every(([, q]) => q.old_goal && q.old_goal.kind === 'defeat'), 'each was a "put down N" quest (its old goal kept)');
  const defeat = Object.values(Q).filter((q) => q.goal.kind === 'defeat').length;
  check(defeat === 70, `"put down N" quests: ${defeat} (86 before)`);
  const towns = W.places.filter((p) => p.kind === 'town' || p.capital);
  const bad = [];
  for (const [id, q] of mine) {
    const sp = W.quest_spots[q.goal.spot], g = q.goal;
    if (!sp) { bad.push(id + ' no spot'); continue; }
    const a = WD.areaAt(sp.pos[0], sp.pos[2]);
    if (!a || a.id !== g.area) bad.push(id + ' region');
    if (!P.dry(sp.pos[0], sp.pos[2])) bad.push(id + ' wet');
    if (towns.some((t) => Math.hypot(t.pos[0] - sp.pos[0], t.pos[1] - sp.pos[2]) < (t.r || 20) + 40)) bad.push(id + ' in a town');
    const foes = g.foes.faction ? ['cutthroat', 'archer', 'brute'].some((r) => D.enemies[g.foes.faction + '_' + r]) : !!D.wildlife[g.foes.species];
    if (!foes) bad.push(id + ' foes');
    if (['defend', 'chase', 'rescue'].includes(g.kind) && !(g.person && g.person.name && g.person.base)) bad.push(id + ' person');
    if (g.kind === 'chase' && !(g.item && q.talk.caught)) bad.push(id + ' item');
    if (g.kind === 'rescue' && !(q.talk.freed && q.talk.late)) bad.push(id + ' words');
    if (!['offer', 'accepted', 'active', 'ready'].every((k) => q.talk[k] && !/put down|Put down/.test(q.talk[k]))) bad.push(id + ' talk');
    const gv = W.npcs.find((n) => n.id === q.giver);
    if (!gv || Math.hypot(gv.pos[0] - sp.pos[0], gv.pos[2] - sp.pos[2]) > 600) bad.push(id + ' far');
    if (g.count !== (g.kind === 'defend' ? TK.defend.waves : g.kind === 'hold' ? TK.hold.need : 1)) bad.push(id + ' count');
  }
  check(!bad.length, `each happens at its own spot: in its region, on dry land, out of town, near whoever asks; its foes, its people and words (${bad.join(', ') || 'all'})`);
  // the map shows where
  const [hid, hq] = mine.find(([, q]) => q.goal.kind === 'hold');
  const t = WD.targetOf(Object.assign({ id: hid }, hq), 'active', { x: 0, z: 0 }, () => null);
  const sp = W.quest_spots[hq.goal.spot];
  check(t && t.x === sp.pos[0] && t.z === sp.pos[2] && t.label === hq.goal.label, `the map's marker for one: its spot (${hq.name})`);
}

// ------------------------------------------------------------------ the quest log
{
  const log = new QL.QuestLog();
  const DEF = 'fq_hollins_1', HOLD = 'mapmakers_errands_1', CH = 'fq_jory_2';
  for (const id of [DEF, HOLD, CH]) { for (const r of D.quests[id].requires || []) log.state[r] = { stage: 'done', count: 1 }; log.accept(id); }
  log.events.length = 0;
  check(log.stage(DEF) === 'active' && log.progressTo(DEF, 1) && log.events.at(-1).what === 'progress' && log.count(DEF) === 1, 'defend: a wave held off counts (1 / 3)');
  log.progressTo(DEF, 3);
  check(log.stage(DEF) === 'ready' && log.events.at(-1).what === 'ready', '... three and it is done: back to whoever asked');
  const inv = INV.Inventory.starting();
  check(log.handIn(DEF, inv, null) === 'ok' && log.stage(DEF) === 'done', '... and handed in');
  log.events.length = 0;
  log.progressTo(HOLD, 23, true);
  check(log.count(HOLD) === 23 && !log.events.length, 'hold: the seconds count quietly (no message every second)');
  check(log.restart(HOLD) && log.count(HOLD) === 0 && log.stage(HOLD) === 'active', '... leave or fall and it starts again, still on it');
  log.progressTo(HOLD, 40, true);
  const back = QL.QuestLog.load(log.save());
  check(back.stage(HOLD) === 'active' && back.count(HOLD) === 0, 'a loaded game starts a quest under way afresh');
  check(!log.progressTo('o25_2', 2), 'other quests are not moved this way');
  log.progressTo(CH, 1);
  check(log.stage(CH) === 'ready', 'chase: caught, done');
  check(QL.QuestLog.isTask(CH) && !QL.QuestLog.isTask('o25_2'), 'isTask knows them');
  const tr = log.tracked().find((x) => x.id === HOLD);
  check(tr && tr.kind === 'hold' && tr.total === 60, 'the tracker shows its kind and how much is needed');
}

// ------------------------------------------------------------------ holding, the thief, the rescue clock
{
  let h = 0;
  for (let k = 0; k < 10; k++) h = TR.holdStep(h, 1, true, 60);
  check(h === 10, 'in the ring: a second a second');
  h = TR.holdStep(h, 4, false, 60);
  check(h === 8, `out of it: it drains (${TK.hold.drain} a second)`);
  check(TR.holdStep(59.5, 1, true, 60) === 60 && TR.holdStep(1, 5, false, 60) === 0, 'never past the need, never under nothing');
  check(TR.holdDue(13.9) === 0 && TR.holdDue(14) === 1 && TR.holdDue(29) === 2, `a group of foes every ${TK.hold.every} s`);
  const v0 = TR.thiefSpeed(0), v1 = TR.thiefSpeed(TK.chase.tire_after), sprint = 9.5, run = 6;
  check(v0 < sprint && v0 > run && v1 < run && near(v1, TK.chase.speed * TK.chase.tired, 1e-9), `the thief: ${v0} m/s, faster than you run, slower than you sprint; tired after ${TK.chase.tire_after} s: ${v1.toFixed(2)}`);
  const open = TR.fleeDir(10, 0, 0, 0, () => true);
  check(near(open[0], 1, 1e-9) && near(open[1], 0, 1e-9), 'the thief runs straight away from you');
  const wall = TR.fleeDir(10, 0, 0, 0, (dx) => dx < 0.9);
  check(wall && wall[0] < 0.9 && wall[0] > 0, 'water or a wall that way: it turns aside');
  check(TR.fleeDir(10, 0, 0, 0, () => false) === null, 'cornered: it stops');
  check(TR.rescueLeft(0) === TK.rescue.time && TR.rescueLeft(TK.rescue.time + 5) === 0, `a rescue: ${TR.clock(TK.rescue.time)} on the clock`);
}

// ------------------------------------------------------------------ the music
{
  check(MU.MUSIC.themes.trial && MU.pickTheme({ mode: 'play', trial: true, fighting: true, region: 'dig_country' }) === 'trial', 'the trial has its own piece');
  check(MU.pickTheme({ mode: 'play', trial: true, boss: true, bossTheme: 'boss' }) === 'boss', '... and the Gatebreaker a boss\'s');
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
