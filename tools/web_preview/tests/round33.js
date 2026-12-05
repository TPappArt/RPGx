// Test for round 33 (owner, 2026-12-05: "continue": the rest of round 28's plan, which the owner said yes to): each
// region's chapter (its story, half its quests, its dungeons, a world boss, three territory chiefs, its waystone; and
// the reward); a notice board in every town; road events (an ambushed caravan, a runner chased by beasts, a rift), when
// and where they happen and what comes.
// Run: node tools/web_preview/tests/round33.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const WORLD = require(path.join(HERE, 'data/world.json'));
const D = require(path.join(HERE, 'combat_data.json'));
const EVT = require(path.join(HERE, 'events.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const BU = require(path.join(HERE, 'build.js'));
const P = require(path.join(HERE, 'content/placing.js'))(D, WORLD);

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
let seed = 33;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const W = D.world;
const REGIONS = W.areas.filter((a) => a.levels && a.kind !== 'continent');

// ------------------------------------------------------------------ chapters
{
  const CH = EVT.CHAPTERS;
  check(CH.length === REGIONS.length && REGIONS.every((a) => EVT.chapterOf(a.id)), `every region has a chapter (${CH.length} of ${REGIONS.length})`);
  const bad = [];
  for (const c of CH) {
    for (const q of c.story.concat(c.quests)) if (!D.quests[q]) bad.push(`${c.area}: quest ${q}`);
    for (const q of c.quests) if (D.quests[q].main || D.quests[q].repeat || D.quests[q].path) bad.push(`${c.area}: ${q} is not a plain quest`);
    for (const d of c.dungeons) if (!D.dungeons[d.id] || D.dungeons[d.id].area !== c.area) bad.push(`${c.area}: dungeon ${d.id}`);
    for (const b of c.bosses) if (!W.world_bosses.some((x) => x.id === b && x.area === c.area)) bad.push(`${c.area}: boss ${b}`);
    for (const t of c.chiefs) if (!(W.territories || []).some((x) => x.id === t && x.area === c.area && x.chief)) bad.push(`${c.area}: chief ${t}`);
    for (const s of c.stones) if (!W.waystones.some((x) => x.id === s && x.area === c.area)) bad.push(`${c.area}: stone ${s}`);
    if (c.need_quests !== Math.max(1, Math.ceil(c.quests.length / 2))) bad.push(`${c.area}: needs ${c.need_quests} of ${c.quests.length} quests`);
    if (c.need_chiefs > 3 || c.need_chiefs > c.chiefs.length) bad.push(`${c.area}: needs ${c.need_chiefs} chiefs`);
  }
  check(!bad.length, `each chapter's list points at real quests, dungeons, bosses, chiefs and waystones of its own region (${bad.slice(0, 4).join('; ') || 'all'})`);
  check(CH.every((c) => c.quests.length && c.stones.length), 'each one asks for quests and a waystone at least');
  // the reward: coins, experience at a fifth of a level, gear of the region's top level and its colour by level
  const X = D.progression.xp_to_next;
  const rw = CH.every((c) => {
    const top = c.levels[1], R = c.reward;
    return R.coins === 50 * top && R.level === top && R.gear === (top < 6 ? 'green' : top < 20 ? 'blue' : 'purple') && Math.abs(R.xp - X[Math.min(59, top) - 1] * 0.2) <= 5;
  });
  check(rw, `rewards: 50 coins a level, a fifth of a level's experience, a piece of gear at the top level in its colour (${CH.map((c) => `${c.area} ${c.reward.coins}/${c.reward.xp}/${c.reward.gear}`).slice(0, 3).join(', ')} ...)`);
  check(CH.every((c) => INV.allowedAt(c.reward.gear, c.reward.level)), 'the reward\'s colour is allowed at its level (blue from 6, Epic from 20)');

  // status: from nothing to done, row by row
  const c = EVT.chapterOf('dig_country');
  const flags = new Set(), stages = {}, stones = new Set();
  const ctx = { stage: (q) => stages[q] || 'offered', flag: (f) => flags.has(f), stone: (s) => stones.has(s) };
  let st = EVT.status(c, ctx);
  check(!st.done && st.have === 0 && st.rows.length >= 5, `a new game: nothing done (${st.rows.map((r) => r.label + ' ' + r.have + '/' + r.need).join(', ')})`);
  for (const q of c.story) stages[q] = 'done';
  for (const q of c.quests.slice(0, c.need_quests - 1)) stages[q] = 'done';
  st = EVT.status(c, ctx);
  const qrow = st.rows.find((r) => r.key === 'quests');
  check(st.rows.find((r) => r.key === 'story').done && !qrow.done && qrow.have === c.need_quests - 1, `one quest short of half: not done yet (${qrow.have} / ${qrow.need})`);
  stages[c.quests[c.quests.length - 1]] = 'done';
  for (const d of c.dungeons) flags.add(d.flag);
  flags.add('wboss:' + c.bosses[0]);
  for (const t of c.chiefs.slice(0, c.need_chiefs - 1)) flags.add('chief:' + t);
  for (const s of c.stones) stones.add(s);
  st = EVT.status(c, ctx);
  check(!st.done && st.have === st.of - 1, `all but the last chief: not done (${st.have} of ${st.of})`);
  flags.add('chief:' + c.chiefs[c.chiefs.length - 1]);
  st = EVT.status(c, ctx);
  check(st.done && st.rows.every((r) => r.done), 'the last chief felled: the chapter is done');
  check(c.dungeons.every((d) => d.flag === 'den:' + d.id || d.flag === 'raid_done'), `dungeons count by their records (${c.dungeons.map((d) => d.flag).join(', ')})`);
}

// ------------------------------------------------------------------ notice boards
{
  const towns = W.places.filter((p) => p.kind === 'town');
  const B = W.boards || [];
  check(B.length === towns.length && towns.every((t) => B.some((b) => b.place === t.id)), `a notice board in every town (${B.length} of ${towns.length})`);
  const bad = [];
  for (const b of B) {
    const [x, , z] = b.pos;
    if (!P.dry(x, z)) bad.push(b.id + ' wet');
    if (P.nearBox(x, z, 1.2)) bad.push(b.id + ' in a wall');
    if (P.roadDist(x, z) < 1.0) bad.push(b.id + ' on the road');
    if (W.npcs.some((n) => Math.hypot(n.pos[0] - x, n.pos[2] - z) < 3.5)) bad.push(b.id + ' on someone');
    const t = W.places.find((p) => p.id === b.place);
    if (Math.hypot(t.pos[0] - x, t.pos[1] - z) > (t.r || 20) * 1.2 + 10) bad.push(b.id + ' out of town');
    if (Math.abs(P.land.heightAt(x, z) - b.pos[1]) > 0.1) bad.push(b.id + ' floating');
  }
  check(!bad.length, `each stands in its town on dry, open, level ground, off the road, clear of walls and people (${bad.slice(0, 4).join('; ') || 'all'})`);
  // what it lists: the town's people's quests
  const mf = B.find((b) => b.place === 'fr_millford');
  const givers = new Set(W.npcs.filter((n) => n.place === 'fr_millford').map((n) => n.id));
  const posted = Object.entries(D.quests).filter(([, q]) => givers.has(q.giver) && !q.repeat);
  check(mf && posted.length >= 3, `Millford's board has its people's quests to list (${posted.length})`);
  const shape = BU.boardShape(7), wagon = BU.wagonShape();
  const tris = (m) => m.p.length / 9;
  check(tris(shape) > 50 && tris(shape) < 400 && tris(wagon) > 50 && tris(wagon) < 400, `the board and the wagon are small low-poly shapes (${tris(shape)} and ${tris(wagon)} triangles)`);
}

// ------------------------------------------------------------------ road events
{
  const RE = EVT.RE;
  check(RE && RE.first >= 60 && RE.every[0] >= 120 && RE.every[1] > RE.every[0] && RE.last >= 60, `now and then: first after ${RE.first} s, then every ${RE.every[0] / 60} to ${RE.every[1] / 60} minutes, each lasting ${RE.last / 60} minutes`);
  check(REGIONS.every((a) => (RE.beasts[a.id] || []).length && RE.beasts[a.id].every((s) => D.wildlife[s] && D.wildlife[s].meat && D.wildlife[s].faction === 'wild')),
    'every region has beasts to chase a runner (animals that hunt, not clansfolk or Ancients)');
  check(REGIONS.every((a) => !RE.bandits[a.id] || RE.bandits[a.id].ids.every((id) => D.enemies[id])), `bandits for caravans from the region's own camps (${Object.values(RE.bandits).filter(Boolean).length} regions)`);
  check(RE.kinds.rift.wave2.every((id) => D.enemies[id]) && D.wildlife[RE.kinds.rift.beast], 'a rift sends void hounds, then riftsworn');
  check(!!D.loot.road_event && D.loot.road_event.items.some((e) => e.item === 'healing_draught'), 'a chest of its own (loot table road_event)');
  // the chest: gear of the event's level, its colour allowed there
  let okC = true;
  for (const L of [3, 12, 30]) for (let k = 0; k < 40; k++) {
    const got = INV.rollLoot('road_event', rnd, { cls: 'melee', il: L, level: L });
    for (const x of got.items) { const m = INV.modOf(x); if (m && !INV.allowedAt(m.r, L)) okC = false; }
  }
  check(okC, 'a road event\'s chest holds gear only in colours allowed at its level');

  // when: not in a fight, a town, a dungeon; first after `first` seconds; then a wait in the range
  const mf = W.places.find((p) => p.id === 'fr_millford');
  let spot = null;
  for (let a = 0; a < 128 && !spot; a++) for (const r of [110, 140, 170, 200]) {
    const x = mf.pos[0] + Math.sin(a * 0.05) * r, z = mf.pos[1] + Math.cos(a * 0.05) * r, n = EVT.nearestRoad(x, z);
    if (n && n.d < 3) { const ar = W.areas.find((A) => A.id === 'dig_country'); spot = n; break; }
  }
  const areaAt = (x, z) => {
    // the region whose spot is nearest (enough for this test: a region's own road, away from borders)
    let best = null, bd = Infinity;
    for (const t of W.territories || []) { const d = Math.hypot(t.pos[0] - x, t.pos[t.pos.length - 1] - z); if (d < bd) { bd = d; best = t.area; } }
    return best;
  };
  const ctx = { x: spot.x, z: spot.z, fx: 1, fz: 0, busy: false, area: areaAt, townNear: (x, z) => W.places.some((p) => (p.kind === 'town' || p.kind === 'castle' || p.capital) && Math.hypot(p.pos[0] - x, p.pos[1] - z) < (p.r || 20) + RE.town_gap), ok: (x, z) => P.dry(x, z) };
  const ev0 = new EVT.RoadEvents(rnd);
  let t = 0, first = null;
  for (; t < 400 && !first; t += 0.5) first = ev0.tick(0.5, Object.assign({}, ctx, { busy: t < 100 }));
  check(first && t >= RE.first + 100 - 1, `a fight (or a town, a dungeon) holds the clock; the first one comes ${RE.first} s after (at ${t} s)`);
  check(first && ev0.wait >= RE.every[0] && ev0.wait <= RE.every[1], `then the next in ${Math.round(ev0.wait)} s`);
  if (first) {
    const d = Math.hypot(first.x - ctx.x, first.z - ctx.z), on = EVT.nearestRoad(first.x, first.z);
    check(d >= RE.ahead[0] * 0.6 && d <= RE.ahead[1] + 1 && on.d < 0.5, `on the road, ${Math.round(d)} m along it (${RE.ahead.join(' to ')} m)`);
    check(!ctx.townNear(first.x, first.z) && P.dry(first.x, first.z), 'out of town, on dry land');
    check(first.area === areaAt(ctx.x, ctx.z), `in the region you are in (${first.area})`);
  }
  // in town: none
  const inTown = new EVT.RoadEvents(rnd); inTown.wait = 0;
  check(!inTown.place(Object.assign({}, ctx, { x: mf.pos[0], z: mf.pos[1], townNear: () => true })), 'none in a town');
  // far from any road: none, and it looks again in a while
  const off = new EVT.RoadEvents(rnd); off.wait = 0;
  const far = { x: 99999, z: 99999 };
  check(!off.tick(1, Object.assign({}, ctx, far)) && off.wait === 20, 'far from a road: none (it looks again in 20 s)');
  // the kinds by weight, where they fit
  const n = { caravan: 0, runner: 0, rift: 0 };
  for (let k = 0; k < 3000; k++) n[EVT.kindFor('dig_country', rnd)]++;
  check(Math.abs(n.caravan / 3000 - 0.4) < 0.04 && Math.abs(n.runner / 3000 - 0.35) < 0.04 && Math.abs(n.rift / 3000 - 0.25) < 0.04, `kinds by weight: ${JSON.stringify(n)}`);
  const saved = RE.bandits.dig_country; RE.bandits.dig_country = null;
  const m = { caravan: 0, runner: 0, rift: 0 };
  for (let k = 0; k < 500; k++) m[EVT.kindFor('dig_country', rnd)]++;
  RE.bandits.dig_country = saved;
  check(m.caravan === 0, 'no caravan where no bandits roam');
  // what it pays: coins by level, a little experience
  const X = D.progression.xp_to_next, pay = RE.pay;
  const at = (L) => ({ coins: pay.coins_base + pay.coins_per_level * L, xp: Math.max(5, Math.round(X[L - 1] * pay.xp / 5) * 5), share: X[L - 1] * pay.xp / X[L - 1] });
  check(at(5).coins === 25 && at(30).coins === 100 && at(5).share < 0.1, `pays ${at(5).coins} coins at level 5, ${at(30).coins} at 30, and about ${Math.round(pay.xp * 100)}% of a level`);
}

// ------------------------------------------------------------------ the chase (owner, 2026-12-05: "can we make the mob that is
// being hit to still follow you. You can pull this guy anywhere. any ones you dont attack can reset. In dungeons, once
// you get agro either the mob dies or you. you never lose agro")
{
  const S = require(path.join(HERE, 'sim.js'));
  const C = require(path.join(HERE, 'combat.js'));
  const run = (dungeon) => {
    const world = new S.World([], null);
    const player = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null);
    world.characters.push(player);
    const cw = new C.CombatWorld(world, 7), pc = cw.addPlayer(player);
    pc.maxHealth = pc.health = 1e9;
    cw.holdAggro = dungeon;
    const id = 'sandscar_cutthroat';
    const hit = cw.spawn(id, [0, 0, 5], { leash: 20 }), other = cw.spawn(id, [2.5, 0, 5], { leash: 20 });
    for (const c of [hit, other]) c.maxHealth = c.health = 1e9;       // (your blows back don't end it early)
    cw.becomeHostile(hit, pc); cw.becomeHostile(other, pc);
    cw.dealDamage(pc, hit, 1, { roll: false });
    // you back away along the road, a little ahead of the one you hit, 60 m from where they stood
    for (let k = 0; k < 60 * 30; k++) {
      const ahead = hit.ch.position.z + 7;
      if (ahead > player.position.z && player.position.z < 65) player.position = V.make(0, 0, Math.min(65, ahead));
      world.step(1 / 60);
    }
    return { cw, pc, player, world, hit, other, far: hit.ch.position.z - 5 };
  };
  const V = S.V;
  const L = run(false);
  check(!L.hit.dead && L.hit.state === 'hostile' && L.hit.target === L.pc && L.far > 40, `out in the land, one you hit follows you past its leash (${Math.round(L.far)} m from home, still ${L.hit.state})`);
  check(L.other.state !== 'hostile', `... one you never touched turns back (${L.other.state})`);
  // travel away (a waystone): the one you hit loses you and goes home
  L.player.position = V.make(0, 0, 400);
  for (let k = 0; k < 7 * 60; k++) L.world.step(1 / 60);
  check(L.hit.state !== 'hostile', `... until it has lost you (you ${Math.round(L.cw.player.ch.position.z - L.hit.ch.position.z)} m off for 7 s: ${L.hit.state})`);
  const Dn = run(true);
  check(!Dn.hit.dead && !Dn.other.dead && Dn.hit.state === 'hostile' && Dn.other.state === 'hostile', `in a dungeon, every foe after you stays after you (${Dn.hit.state}, ${Dn.other.state})`);
  check(D.rules.chase_lost_distance >= 60 && D.rules.chase_lost_after >= 3, `lost: ${D.rules.chase_lost_distance} m away for ${D.rules.chase_lost_after} s`);
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
