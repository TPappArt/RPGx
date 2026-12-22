// Test for round 26 (content/story26.js, capitals26.js, ancients26.js, bestiary26.js): the main story's thirty steps
// and what holds them up (people, places, dungeons, creatures); the whole line walked through with the real quest log,
// three times, choosing kindly, carelessly and cruelly, and where the hidden meter ends up each time (the endings, the
// choices that need the meter); the urgency (lines, runners, tremors, townsfolk); the capitals; the Ancients and the
// new creatures' bodies and numbers; the territories that went over to the new families.
// Run: node tools/web_preview/tests/story26.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const CR = require(path.join(HERE, 'data/creatures.json'));
const WJ = require(path.join(HERE, 'data/world.json'));
const QL = require(path.join(HERE, 'quests.js'));
const STY = require(path.join(HERE, 'story.js'));
const INV = require(path.join(HERE, 'inventory.js'));
const PR = require(path.join(HERE, 'progression.js'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const W = D.world, place = (id) => W.places.find((p) => p.id === id), npc = (id) => W.npcs.find((n) => n.id === id);
const HOME_GIVERS = ['veyli_villager'];                    // the dig camp's own people (the Lab's first map)
const giverExists = (id) => !!D.quest_givers[id] && (!!npc(id) || HOME_GIVERS.includes(id) || !!W.givers[id]);

// ------------------------------------------------------------------ the line
const MAIN = Object.keys(D.quests).filter((k) => D.quests[k].main).sort((a, b) => D.quests[a].step - D.quests[b].step);
check(MAIN.length === 30 && MAIN.every((k, i) => D.quests[k].step === i + 1 && D.quests[k].of === 30), `thirty steps, numbered 1 to 30, each "of 30" (${MAIN.length})`);
check(MAIN.every((k, i) => !i || (D.quests[k].requires || []).join() === MAIN[i - 1]), 'each step needs the one before');
check(MAIN.every((k) => giverExists(D.quests[k].giver) && (!D.quests[k].turn_in || giverExists(D.quests[k].turn_in))), 'everyone who gives or takes a step exists, and stands somewhere');
const bad = [];
for (const k of MAIN) {
  const g = D.quests[k].goal;
  if (g.kind === 'reach' && !place(g.place)) bad.push(k + ': no place ' + g.place);
  if (g.kind === 'clear' && !D.dungeons[g.dungeon]) bad.push(k + ': no dungeon ' + g.dungeon);
  if (g.kind === 'talk' && (!giverExists(g.giver) || D.quests[k].turn_in !== g.giver)) bad.push(k + ': talk to ' + g.giver);
  if (g.kind === 'defeat' && g.species) {
    const n = W.pockets.filter((p) => p.species === g.species && (!g.area || p.area === g.area)).reduce((a, p) => a + (p.n || 1), 0);
    if (!D.wildlife[g.species] || n < g.count * 2) bad.push(`${k}: ${g.species} ${n} in ${g.area}`);
  }
}
check(!bad.length, `every goal can be met: its place, dungeon, person, or enough creatures where it sends you ${bad.length ? '(' + bad.join('; ') + ')' : ''}`);
const NEW = MAIN.slice(15);
check(MAIN.every((k) => D.quests[k].urgent) && NEW.every((k) => D.quests[k].level && D.quests[k].where && D.quests[k].talk.offer && D.quests[k].talk.ready), 'every step says what is at stake; every new one its level, where, an offer and a hand-in');
check(NEW.every((k, i) => !i || D.quests[k].level >= D.quests[NEW[i - 1]].level) && D.quests[NEW[0]].level >= 24 && D.quests[NEW[14]].level >= 55, 'their levels climb from the mid-20s to the late 50s');
// (round 30: the story in the loop's order: the second half, from step 10, goes round the eight regions beyond the marsh)
const regions = new Set(MAIN.slice(9).map((k) => { const q = D.quests[k], g = q.goal; return g.area || (g.place && place(g.place).area) || (g.dungeon && D.dungeons[g.dungeon].area) || (npc(g.giver) || {}).area; }));
check(['drowned_coast', 'bellkite_crags', 'greyspine', 'ochre_wastes', 'the_greening', 'sunken_sands', 'ashen_marches', 'shattered_reach'].every((a) => regions.has(a)), `from step 10 they take you through eight more regions (${[...regions].join(', ')})`);
check(D.quests.story_17.turn_in === 'st26_regent' && npc('st26_regent').place === 'fr_tidemark' && D.quests.story_24.turn_in === 'st26_telva' && npc('st26_telva').place === 'fr_brightwater',
  'the story goes through both capitals: the Regent in Tidemark, the Archmagister in Brightwater');
check(npc('st26_caretaker').after === 'story_15' && npc('st26_saveth').after === 'story_26', 'the Caretaker is on the hill only once you are sent home to it; Saveth only once the sleepers rise (round 30: after the Conclave)');
// what nobody of this age can know: the Worldbound and the Formless are not named by anyone in the story
const said = MAIN.map((k) => JSON.stringify(D.quests[k].talk) + JSON.stringify(D.quests[k].choices || []) + JSON.stringify(D.quests[k].say_if || [])).join(' ');
check(!/formless|worldbound|threefold/i.test(said), 'nobody in the story names the Formless or the Worldbound (only the last cards do)');
const order = ['story_16', 'story_21', 'story_12', 'story_23', 'story_29'].map((k) => MAIN.indexOf(k));       // (round 30's order)
check(order.every((v, i) => !i || v > order[i - 1]) && /asleep|sleeping/i.test(D.quests.story_12.talk.ready) && D.quests.story_21.card && /three/i.test(D.quests.story_21.card.lines.join(' ')),
  'the order of finding out: the Caretaker, the memory of the three, the sleepers, the voice, what it is');

// ------------------------------------------------------------------ choices and the meter
const withChoices = MAIN.filter((k) => D.quests[k].choices);
check(withChoices.length >= 13 && withChoices.every((k) => D.quests[k].choices.every((c) => c.id && c.label && typeof c.meter === 'number' && c.say)), `${withChoices.length} steps end in a choice; each choice moves the meter and is answered`);
check(withChoices.every((k) => new Set(D.quests[k].choices.map((c) => c.id)).size === D.quests[k].choices.length), 'no two choices of a step share an id');
const M = D.story.meter;
// (round 32, owner: "if your morale stays beneath -30 ... the world destroyed ... between -30 and +50 ... banished ... +51 to +100 ...
// coexist": the meter is your morale, shown; refusing needs -30, the good ending +51)
check(M && M.start === 0 && M.refuse === -30 && M.mend === 51, `the meter starts at ${M.start}, refusing needs ${M.refuse}, the good ending ${M.mend}`);
check(['fall', 'refuse', 'mend'].every((e) => D.story.endings[e] && D.story.endings[e].lines.length >= 4), 'three ending cards');
const last = D.quests.story_30.choices;
check(last.length === 2 && last.every((c) => c.ending) && last.find((c) => c.id === 'refuse').need.meter_min === M.refuse && !last.find((c) => c.id === 'take').need,
  'the last step is the ending: taking the offer is always there; refusing needs the meter at the mark');

// walk the whole line with the real quest log, choosing by `pick` (best, middle, worst); bodies of creatures and
// dungeons are faked as the page would report them
function walk(pick, extra = 0) {
  const log = new QL.QuestLog(), story = new STY.Story({ events: [] }), inv = new INV.Inventory();
  inv.cls = 'warrior'; log.path = 'melee';
  story.meter = M.start + extra;
  const notes = [];
  for (const k of MAIN) {
    const q = D.quests[k];
    log.level = Math.max(log.level, q.level || 1);
    if (!log.open(k)) { notes.push('not open: ' + k); break; }
    log.accept(k, inv);
    const g = q.goal;
    for (let n = 0; n < (g.count || 1) && log.stage(k) === 'active'; n++) {
      if (g.kind === 'defeat') log.onDefeat(Object.assign({ questLeader: k }, g.faction ? { profile: { group: g.faction } } : { wild: { species: g.species } }));   // (round 42: the last is their leader)
      if (g.clues) g.clues.forEach((c, n) => log.onClue(k, n)); else if (g.kind === 'reach') log.onReach(g.place);
      if (g.kind === 'clear') log.onClear(g.dungeon);
    }
    if (log.stage(k) !== 'ready') { notes.push('not ready: ' + k); break; }
    inv.bag.length = 0;
    if (log.handIn(k, inv, null) !== 'ok') { notes.push('hand-in failed: ' + k); break; }
    if (q.choices) {
      const open = q.choices.filter((c) => !(c.need && c.need.meter_min != null && story.meter < c.need.meter_min));
      story.choose(k, pick(open));
    }
  }
  return { story, log, notes, done: MAIN.filter((k) => log.stage(k) === 'done').length };
}
const best = (cs) => cs.reduce((a, c) => (c.meter > a.meter ? c : a));
const worst = (cs) => cs.reduce((a, c) => (c.meter < a.meter ? c : a));
const middle = (cs) => cs.filter((c) => !c.ending).sort((a, b) => a.meter - b.meter)[Math.floor(cs.filter((c) => !c.ending).length / 2)] || cs.find((c) => c.id === 'refuse') || cs[0];
const kind = walk(best), cruel = walk(worst), mid = walk(middle);
check(kind.done === 30 && cruel.done === 30 && mid.done === 30 && !kind.notes.length, `the whole line can be walked to the end, every way (${kind.notes.concat(cruel.notes, mid.notes).join('; ') || 'no problems'})`);
const ANC = ['anc26_exile_1', 'anc26_archivist_1', 'anc26_seer_1', 'anc26_matriarch_1'].map((k) => best(D.quests[k].choices).meter).reduce((a, b) => a + b, 0);
check(kind.story.leaning() === 'mend' || walk(best, ANC).story.leaning() === 'mend', `choosing kindly every time (with the Ancients' own quests: +${ANC}) reaches the good ending (main line alone: ${kind.story.meter})`);
check(cruel.story.leaning() === 'fall' && cruel.story.chose.story_30 === 'take', `choosing cruelly ends in the fall, and refusing is not open at the end (meter ${cruel.story.meter})`);
// someone who takes the gentle middle way, but never the cruel one
const gentle = walk((cs) => cs.filter((c) => c.meter >= 0 && c.id !== 'take').sort((a, b) => a.meter - b.meter)[0] || cs[0]);
check(gentle.story.leaning() !== 'mend', `taking only the smallest kind choice never reaches the good ending (meter ${gentle.story.meter}: ${gentle.story.leaning()})`);
check(mid.story.leaning() !== 'mend', `the middle of every choice does not reach the good ending either (meter ${mid.story.meter}: ${mid.story.leaning()})`);
// a save keeps the meter and the choices
{
  const s2 = new STY.Story({ events: [] });
  s2.load(JSON.parse(JSON.stringify(kind.story.save())));
  check(s2.meter === kind.story.meter && s2.chose.story_26 === kind.story.chose.story_26 && s2.flags.has('conclave_refused'), 'a save keeps the meter, each choice and its flags');
  const s3 = new STY.Story({ events: [] });
  check(s3.choose('story_16', D.quests.story_16.choices[0]) === 8 && s3.choose('story_16', D.quests.story_16.choices[2]) === 0 && s3.meter === 8, 'a step\'s choice counts once');
}
// lines that follow what you chose before
check(D.quests.story_16.say_if.every((a) => withChoices.some((k) => D.quests[k].choices.some((c) => c.flag === a.flag))) &&
  D.quests.story_29.say_if.every((a) => withChoices.some((k) => D.quests[k].choices.some((c) => c.flag === a.flag))), 'what the Caretaker says can follow what you chose earlier (each flag is set by a choice)');

// ------------------------------------------------------------------ urgency
const T = D.story.tremors;
check(T && T.after === 'story_15' && T.every[0] > T.every[1] && T.shake[1] > T.shake[0] && ['waking', 'dark', 'end'].every((s) => T.lines[s].length), 'the ground shakes from step 15 on: more often and harder as it goes, with lines for each stage');
const runners = D.story.events.filter((e) => e.id.startsWith('st26_'));
check(runners.length >= 5 && runners.every((e) => e.kind === 'messenger' && D.quests[e.when.after] && D.quests[e.when.before] && D.quests[e.when.after].step < D.quests[e.when.before].step),
  `${runners.length} runners bring news between steps`);
{
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const b = new STY.Barks(rnd), stage = STY.stageOf(new Set(MAIN.slice(0, 24)));
  const lines = new Set(); for (let t = 0; t < 4000; t += 50) { const l = b.folk('x' + t, 'fr_tidemark', stage, t); if (l) lines.add(l); }
  check(stage === 'dark' && [...lines].some((l) => D.story.barks.folk.fr_tidemark.dark.includes(l)), 'townsfolk in Tidemark talk of the news when the story is far along');
  const early = new Set(); for (let t = 0; t < 4000; t += 50) { const l = b.folk('y' + t, 'fr_tidemark', 'early', t); if (l) early.add(l); }
  check(![...early].some((l) => D.story.barks.folk.fr_tidemark.dark.includes(l)), '... and not before');
}

// ------------------------------------------------------------------ the capitals
for (const [id, kids] of [['fr_tidemark', ['throne', 'palace_door', 'temple_door', 'market', 'harbour', 'sea_gate']], ['fr_brightwater', ['spire_door', 'conclave_door', 'conclave_top', 'garden', 'market']]]) {
  const pl = place(id);
  check(pl && pl.capital && kids.every((k) => pl.spots[k]) && WJ.frontier.parts.some((p) => p.id === 'cap26_' + id.slice(3)), `${pl ? pl.name : id} is a capital, with its parts and its spots (${kids.join(', ')})`);
}
const lvl = (id) => (D.world.areas.find((a) => a.id === place(id).area) || {}).levels;
// (round 30: the regions in a loop, as the owner chose: Tidemark 13-20, Brightwater 38-45)
check(lvl('fr_tidemark')[0] === 13 && lvl('fr_brightwater')[0] === 38, `Tidemark is in a level ${lvl('fr_tidemark').join('-')} region, Brightwater in a level ${lvl('fr_brightwater').join('-')} one`);

// ------------------------------------------------------------------ bodies: the Ancients and the new families
const PLAN_JOINTS = { biped: ['root', 'body', 'head', 'arm_l', 'arm_r', 'leg_l', 'leg_r'], quad: ['root', 'body', 'head', 'tail', 'leg_fl', 'low_fl', 'leg_fr', 'low_fr', 'leg_bl', 'low_bl', 'leg_br', 'low_br'],
  hexapod: ['root', 'body', 'head', 'leg_l0', 'leg_r0', 'leg_l1', 'leg_r1', 'leg_l2', 'leg_r2'], flyer: ['root', 'body', 'head', 'tail', 'wing_l', 'tip_l', 'wing_r', 'tip_r'], totem: ['root', 'body'] };
const NEWBODY = Object.keys(CR.species).filter((k) => /^(anc|fam)_/.test(k));
const badBody = NEWBODY.filter((k) => {
  const sp = CR.species[k], need = PLAN_JOINTS[sp.kind];
  if (!need || !need.every((j) => sp.joints.some((x) => x.n === j))) return true;
  const tris = Buffer.from(sp.p, 'base64').length / 2 / 9, js = Buffer.from(sp.j, 'base64');
  return tris !== sp.tris || js.length !== sp.tris || [...js].some((j) => j >= sp.joints.length) || !(sp.height > 0.5 && sp.height < 4);
});
check(NEWBODY.length >= 50 && !badBody.length, `${NEWBODY.length} new bodies, each with the joints its motion needs and sound triangles ${badBody.length ? '(' + badBody.join(', ') + ')' : ''}`);
const fighters = Object.keys(D.wildlife).filter((k) => /^(anc|fam)_/.test(k));
check(fighters.every((k) => CR.species[k] && D.levels.wild[k] && D.loot[D.wildlife[k].loot || k] && D.progression.kill_xp[k] && D.wildlife[k].behaviour), `${fighters.length} of them fight, each with a level, loot and experience`);
check(W.pockets.every((p) => D.wildlife[p.species] || CR.species[p.species] || D.enemies && D.enemies[p.species]), 'every pack in the world is of a creature that exists');
const famPacks = W.pockets.filter((p) => p.species.startsWith('fam_'));
const famAreas = new Set(famPacks.map((p) => p.area));
check(famPacks.length >= 200 && famAreas.size >= 10 && !famAreas.has('dig_country'), `${famPacks.length} packs are of the new families, in ${famAreas.size} regions (none in the Dig Country)`);
const took = W.territories.filter((t) => t.family);
check(took.length >= 20 && took.every((t) => { const pl = place(t.id), ps = W.pockets.filter((p) => p.territory === t.id); const chief = ps.find((p) => p.chief);
  return pl.holds === t.what && pl.blurb.includes(t.chief.name) && chief && chief.chief.name === t.chief.name && ps.every((p) => p.species.startsWith('fam_')); }),
  `${took.length} territories went over to a family: what holds them, their chief, and their line all agree`);
check(new Set(took.map((t) => t.chief.name)).size === took.length, 'no two of their chiefs share a name');
const anc = W.npcs.filter((n) => n.model);
check(anc.length >= 20 && anc.every((n) => CR.species[n.model] && (n.still || (n.lines && n.lines.length) || n.role === 'giver')), `${anc.length} Ancients stand about: asleep, talking or with work for you`);

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log('\nall passed');
