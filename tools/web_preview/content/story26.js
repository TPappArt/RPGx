// Round 26 (owner, 2026-11-30): "quests need some urgency to them. the main story line. build more of ghe story into the
// main questline ... the main questline should take you through the story, the way you resolve some of the quests should
// influence the hidden meter we spoke about".
//   1. The main story goes on from step 15 (back at the dig camp) to step 30, through the Crown's city of Tidemark, the
//      Bellkite Crags, the Sunken Sands, the Spire City of Brightwater, the Ashen Marches and the Sealed Rift, in the
//      order the world overview asks for: the Ancients are people, and they are waking (recognition); a memory older
//      than them, three great ones and something without a shape between them; the thing speaking to anyone who hates,
//      and the Conclave's plan to burn the sleepers (escalation); the door under the Rift and the ending (consequence).
//   2. Steps 6, 9, 12 and 14 now end in a choice too; most new steps do. Each choice moves the hidden meter (story.js):
//      it starts at 0, which leans to the fall (the overview: the near-default path); refusing at the end needs +25;
//      the good ending needs +60, which takes most of the kind choices and some of the Ancients' own quests.
//   3. Urgency: each step says in the tracker what is at stake; runners come with news when a step is done; the ground
//      shakes, more often the further the story goes (`D.story.tremors`); townsfolk talk of it (new story stages).
// Every name, line and event here is PROPOSED lore (not canon): the owner and the design bible decide.
// Run again at any time: it takes out what it added and puts back what it changed (content/.orig/story26.json).
// Run: node tools/web_preview/content/story26.js (after the other content scripts; see the session note).
'use strict';
const fs = require('fs');
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const WFILE = path.join(HERE, 'data/world.json'), DFILE = path.join(HERE, 'combat_data.json');
const W = JSON.parse(fs.readFileSync(WFILE, 'utf8'));
const D = JSON.parse(fs.readFileSync(DFILE, 'utf8'));
const ORIG = path.join(__dirname, '.orig', 'story26.json');
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ put back what an earlier run changed
const ours = (id) => typeof id === 'string' && id.startsWith('st26_');
const NEW_STEPS = Array.from({ length: 15 }, (_, i) => 'story_' + (16 + i));
const TOUCHED = ['story_06', 'story_09', 'story_12', 'story_14', 'story_15'];
let orig = fs.existsSync(ORIG) ? JSON.parse(fs.readFileSync(ORIG, 'utf8')) : null;
if (orig) {
  for (const [id, q] of Object.entries(orig.quests)) D.quests[id] = q;
  for (const [id, of] of Object.entries(orig.of || {})) if (D.quests[id]) D.quests[id].of = of;
  D.story.stages = orig.stages;
  D.story.barks.folk = orig.folk;
}
for (const id of NEW_STEPS) delete D.quests[id];
for (const q of Object.values(D.quests)) if (q.main) delete q.urgent;
for (const k of Object.keys(D.quest_givers)) if (ours(k)) delete D.quest_givers[k];
for (const k of Object.keys(D.story.voices || {})) if (ours(k)) delete D.story.voices[k];
D.world.npcs = D.world.npcs.filter((n) => !ours(n.id));
D.story.events = D.story.events.filter((e) => !ours(e.id));
delete D.story.meter; delete D.story.tremors; delete D.story.endings;
if (!orig) {
  orig = { quests: {}, of: {}, stages: D.story.stages, folk: D.story.barks.folk };
  for (const id of TOUCHED) orig.quests[id] = JSON.parse(JSON.stringify(D.quests[id]));
  for (const [id, q] of Object.entries(D.quests)) if (q.main) orig.of[id] = q.of;
  orig = JSON.parse(JSON.stringify(orig));
}

const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);
const place = (id) => D.world.places.find((p) => p.id === id);
const npc = (id) => D.world.npcs.find((n) => n.id === id);
// a spot `d` m from (x, z) at angle `a`, on the ground
const near = (x, z, a, d) => { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; return [r2(px), r2(land.groundY(px, pz)), r2(pz)]; };
const face = (from, to) => r2(Math.atan2(to[0] - from[0], to[2] - from[2]));

// ------------------------------------------------------------------ the main story's people (new)
const givers = [];
function person(id, o) {
  const n = Object.assign({ id, role: 'giver', place: null, skin: 0 }, o);
  D.world.npcs.push(n);
  D.quest_givers[id] = { name: n.name, title: n.title, look: { base: n.base, skin: n.skin, wear: n.wear || {}, ...(n.model ? { model: n.model } : {}), ...(n.scale ? { scale: n.scale } : {}) } };
  givers.push(id);
  return id;
}
// The Caretaker: on the ruin hill, where the slab was, once step 15 is done (an Ancient: the High Templar's body, taller)
const hill = place('ruin_hill');
{
  const pos = near(hill.pos[0], hill.pos[1], 2.6, 7);
  person('st26_caretaker', { name: 'The Caretaker', title: 'It keeps the hill, and what is under it', area: 'dig_country', base: 'human_male',
    model: 'anc_high_templar', scale: 1.22, pos, yaw: face(pos, [hill.pos[0], 0, hill.pos[1] + 30]), after: 'story_15' });
}
const tide = place('fr_tidemark').spots, bright = place('fr_brightwater').spots;
person('st26_regent', { name: 'Regent Corvane Estry', title: 'Regent of the Crown, in Tidemark', place: 'fr_tidemark', area: 'drowned_coast', base: 'human_male', skin: 1,
  wear: { chest: 'steel', gloves: 'steel', boots: 'steel', legs: 'steel' }, pos: tide.throne.slice(0, 3), yaw: r2(tide.throne[3]) });
{
  const t = npc('crags_hermit');
  const pos = near(t.pos[0], t.pos[2], t.yaw + 1.7, 4.5);
  person('st26_odra', { name: 'Captain Odra Dusk', title: 'Of the Crown\'s watch in the Crags', area: 'bellkite_crags', base: 'brann_female', skin: 1,
    wear: { chest: 'iron', gloves: 'iron', boots: 'iron', legs: 'iron', helmet: 'iron' }, pos, yaw: face(pos, t.pos) });
}
{
  const s = place('fr_sunken_sands_ancient_site_1'), oru = npc('anc26_archivist');
  let a = 0.4, pos = near(s.pos[0], s.pos[1], a, 9);
  for (let k = 0; k < 12 && oru && Math.hypot(pos[0] - oru.pos[0], pos[2] - oru.pos[2]) < 8; k++) pos = near(s.pos[0], s.pos[1], a += 0.55, 9);
  person('st26_saveth', { name: 'Saveth, Who Woke First', title: 'An Ancient of the Sunken Sands', area: 'sunken_sands', base: 'human_female', model: 'anc_matriarch',
    pos, yaw: face(pos, [s.pos[0], 0, s.pos[1]]), after: 'story_21' });
}
person('st26_telva', { name: 'Archmagister Telva Ossory', title: 'First of the Conclave, in Brightwater', place: 'fr_brightwater', area: 'the_greening', base: 'nymari_female',
  wear: { chest: 'cloth', legs: 'cloth', boots: 'cloth' }, pos: bright.spire_door.slice(0, 3), yaw: r2(bright.spire_door[3] + Math.PI) });
person('st26_quillan', { name: 'Magister Quillan Sorrel', title: 'Of the Conclave', place: 'fr_brightwater', area: 'the_greening', base: 'human_male', skin: 2,
  wear: { chest: 'cloth', legs: 'cloth', gloves: 'cloth' }, pos: bright.conclave_top.slice(0, 3), yaw: r2(bright.conclave_top[3]) });
{
  const w = npc('emberwatch_varn');
  const pos = near(w.pos[0], w.pos[2], w.yaw - 1.6, 6);
  person('st26_iona', { name: 'Warden Iona Ashward', title: 'Who watches the black stone, from Emberwatch', place: 'fr_emberwatch', area: 'ashen_marches', base: 'keth_female', skin: 1,
    wear: { chest: 'leather', boots: 'leather', gloves: 'leather' }, pos, yaw: face(pos, w.pos) });
}
Object.assign(D.story.voices, {
  st26_caretaker: { gender: 'male', pitch: 0.62, rate: 0.84 }, st26_regent: { gender: 'male', pitch: 0.86, rate: 0.96 },
  st26_odra: { gender: 'female', pitch: 0.92, rate: 1.06 }, st26_saveth: { gender: 'female', pitch: 1.2, rate: 0.84 },
  st26_telva: { gender: 'female', pitch: 1.0, rate: 0.98 }, st26_quillan: { gender: 'male', pitch: 1.12, rate: 1.1 },
  st26_iona: { gender: 'female', pitch: 0.8, rate: 0.92 },
});

// ------------------------------------------------------------------ choices for four of the first fifteen steps
const chooseFor = {
  story_06: [
    { id: 'give', label: 'Give Tolu everything from Dask\'s hoard.', meter: 4, flag: 'hoard_given', say: 'All of it? Most diggers keep a coin or two for their trouble. Thank you. I\'ll see it goes back where it came from.' },
    { id: 'keep', label: 'Keep a few of the old pieces to sell.', meter: -4, flag: 'hoard_kept', extra: { coins: 60 }, say: 'Well. They were Dask\'s before they were yours. I suppose they were someone else\'s before they were his.' }],
  story_09: [
    { id: 'spare', label: 'Ask Haska to let Corran\'s people go home, if they leave the shrine alone.', meter: 4, flag: 'smugglers_spared', say: 'Most of them are fishers with nothing to fish. I\'ll let them go. If I see them near the shrine again, that\'s another matter.' },
    { id: 'hang', label: 'Tell her to hang the rest of them in the reeds, as a warning.', meter: -6, flag: 'smugglers_hanged', say: 'That isn\'t how we do things in Stillwater. But I\'ll remember that it\'s how you would.' }],
  story_12: [
    { id: 'guard', label: 'Tell Ayel to leave them be, and guard the halls.', meter: 6, flag: 'sleepers_guarded', say: 'Guard them. Yes. Whoever they are, they were here before us. I can give them that much.' },
    { id: 'wall', label: 'Tell her to wall the halls up and forget them.', meter: 0, flag: 'sleepers_walled', say: 'Walls, then. My people won\'t sleep easy over them, but we\'ll sleep.' },
    { id: 'kill', label: 'Tell her to kill them in their beds before they wake.', meter: -10, flag: 'sleepers_kill', say: 'Kill sleepers? No. No, I won\'t have that on my caravan. Get out of my sight a while, walker.' }],
  story_14: [
    { id: 'people', label: 'You told it: people live up here now, and they have names.', meter: 5, flag: 'voice_told_people', say: 'Good. If it\'s learning our tongue, it should learn that first.' },
    { id: 'nothing', label: 'You told it nothing.', meter: 0, flag: 'voice_told_nothing', say: 'Wise, maybe. Things that ask questions like that are usually counting.' },
    { id: 'nobody', label: 'You told it: nobody up here worth keeping.', meter: -6, flag: 'voice_told_nobody', say: 'Nobody worth keeping. I hope it can\'t tell when you\'re joking. I hope you were joking.' }],
};
for (const [id, list] of Object.entries(chooseFor)) D.quests[id].choices = list;
// what the choice is, in the words of the moment (the default is "How do you settle it?")
Object.assign(D.quests.story_06, { choose_text: 'What do you do with the hoard?' });
Object.assign(D.quests.story_09, { choose_text: 'What becomes of Corran\'s people?' });
Object.assign(D.quests.story_12, { choose_text: 'What do you tell Ayel?' });
Object.assign(D.quests.story_14, { choose_text: 'What did you tell it?' });
D.quests.story_15.talk.done = 'The steps under the hill are open, and something waits at the bottom. It asked for you.';
// what is at stake, for the first fifteen steps too (from what their people already say)
const URGENT = {
  thinning_the_pack: 'The hounds come closer to the tents every dusk.', story_02: 'The arch on the hill hums louder every night.',
  story_03: 'The Sandscars are tunnelling toward the chamber.', story_04: 'The maps show roads nobody has walked in an age.',
  story_05: 'The Hollow City sinks a little more every day.', story_06: 'Dask breaks more of the old city every day.',
  story_07: 'The water in Reedmere is still rising.', story_08: 'The shrine stands higher out of the water each morning.',
  story_09: 'Corran strips the shrine for anyone with coin.', story_10: 'The wells in the Wastes are full, and nobody knows why.',
  story_11: 'The caravan hears breathing under the sand.', story_12: 'Sefa\'s people have been under the columns for days.',
  story_13: 'If there are sleepers under the sand, there are sleepers under the mountain.', story_14: 'The mine dug itself a new shaft overnight.',
  story_15: 'Something under the hill asked for you by name.',
};
for (const [id, line] of Object.entries(URGENT)) D.quests[id].urgent = line;

// ------------------------------------------------------------------ steps 16 to 30
const B = { accept: 'I\'ll do it', decline: 'Not now', hand_in: 'Hand it in', bye: 'Goodbye' };
const LINES = {
  caretaker: ['the_caretakers_word', 'The Caretaker\'s Word'], shape: ['without_a_shape', 'Something Without a Shape'], door: ['the_door', 'The Door'],
};
const xpAt = (L, talk) => Math.round((40 * L + 1.6 * L * L) * (talk ? 0.3 : 1) / 10) * 10;
const coinsAt = (L, talk) => Math.round(7.2 * L * (talk ? 0.5 : 1));
let prev = 'story_15';
function step(n, o) {
  const id = 'story_' + n, [line, line_name] = LINES[o.act];
  const talk = o.goal.kind === 'talk';
  const buttons = Object.assign({}, B, o.buttons || {});
  delete o.act; delete o.buttons;
  const q = Object.assign({ name: o.name, line, line_name, main: true, step: n, of: 30, requires: [prev], frontier: true }, o, { buttons });
  q.reward = { items: o.items || [], coins: coinsAt(o.level, talk), xp: xpAt(o.level, talk) };
  delete q.items;
  q.talk = Object.assign({ declined: 'Then go carefully. It won\'t wait long.', full: 'Your pack\'s full. Make some room and come back.' }, o.talk);
  D.quests[id] = q;
  prev = id;
  return id;
}
const wpn = (r, s, u) => ({ id: 'sword', r, s, ...(u ? { u } : {}) });

step(16, { act: 'caretaker', choose_text: 'What do you tell it?', name: 'Down the Steps', giver: 'veyli_villager', turn_in: 'st26_caretaker', level: 26,
  goal: { kind: 'talk', giver: 'st26_caretaker', count: 1, label: 'Go down to what waits under the hill' }, where: 'The ruin hill, above the dig camp',
  urgent: 'The ground under the dig camp shakes more every night.',
  talk: {
    offer: 'The light comes up the steps every night now, and the hum with it. Last night the well by the tents boiled with no fire under it, and the floor of the trench moved like something breathing. Half the diggers left at dawn. Whatever is waiting down there asked for you. Go down, before it stops asking and comes up.',
    accepted: 'The steps are on the ruin hill, where the slab was. Take a light. Take two.', active: 'It\'s at the bottom of the steps. It\'s waiting for you.',
    ready: 'You walk between the marks. I felt each of them wake under your feet. I keep this place. I was left to wake first, and to wake the others, and the others are waking now. Tell me, walker: who rules the land above, in this age?',
    done: 'I am listening to the others wake. It is a sound like rain.' },
  say_if: [
    { key: 'ready', flag: 'voice_told_people', text: 'You walk between the marks. One of mine asked you, under the mountain, who rules above, and you said that people live here now, and that they have names. Good. I keep this place; I was left to wake first, and to wake the others, and the others are waking. Tell me, then: who rules those people?' },
    { key: 'ready', flag: 'voice_told_nobody', text: 'You walk between the marks. One of mine asked you, under the mountain, who rules above, and you said: nobody worth keeping. She believed you. I am not sure I do. I keep this place; I was left to wake first, and to wake the others. Tell me again: who rules the land above?' }],
  choices: [
    { id: 'crown', label: 'The Crown rules, from Tidemark. But the land belongs to everyone who lives on it.', meter: 8, flag: 'ct_told_crown', say: 'Everyone who lives on it. We said that too, once, before we learned to say "ours". Then I will speak to this Crown, and you will carry my words.' },
    { id: 'silent', label: 'Say nothing. It is not its to know yet.', meter: 0, flag: 'ct_silent', say: 'Careful. I was careful too, once. Then I will ask your rulers myself, through you.' },
    { id: 'nobody', label: 'Nobody worth the name. Take it back, if you want it.', meter: -8, flag: 'ct_invited', say: 'You give it away very easily, for something that was never yours to give. But I will remember that you said it.' }] });

step(17, { act: 'caretaker', choose_text: 'What do you tell the Regent?', name: 'Word to the Crown', giver: 'st26_caretaker', turn_in: 'st26_regent', level: 27,
  goal: { kind: 'talk', giver: 'st26_regent', count: 1, label: 'Take the Caretaker\'s word to the Regent' }, where: 'Tidemark, the Crown\'s city on the Drowned Coast: the Regent\'s Hall, on the hill',
  urgent: 'One season, the Caretaker said. Perhaps less.',
  talk: {
    offer: 'When the last of the marks wakes, our cities will rise where they lay down, and our people with them. Your towns stand on our roofs. I do not wish you harm. I wish you warned. Go to whoever rules you and tell them: the old land is coming back, and it will not wait for them to be ready. One season. Perhaps less.',
    accepted: 'Go to the sea, on the far side of the marsh. I can feel a gate there stirring. Your ruler sits near it.', active: 'The Regent of the Crown, in Tidemark, on the Drowned Coast.',
    ready: 'A stranger walks into my hall past my guards and tells me the Ancients are waking. I would have you thrown out. But the sea has not gone out for three days, and my fishers say the old arch in the bay has begun to glow. So. Speak. What does this Caretaker want from the Crown?',
    done: 'I have a city to keep dry. Come back when you know more.' },
  choices: [
    { id: 'straight', label: 'Tell it straight: they are waking, they want their land back, and they warned you first.', meter: 5, flag: 'crown_warned', say: 'They warned us. That is more than an enemy does. Or more than a clever one would. Very well.' },
    { id: 'talk', label: 'Tell the Regent the Ancients are people, and people can be talked to. Send someone.', meter: 8, flag: 'crown_talk', say: 'Talk. With a city under my city. My council will laugh. Let them. I will send word, and it seems you will be my word.' },
    { id: 'war', label: 'Tell the Regent to strike first: dig them out and kill them while they still sleep.', meter: -10, flag: 'crown_war', say: 'Kill sleepers in their beds. It would be quicker. It is also the kind of thing they would remember, if any of them lived. I will think on it. Do not take that for a no.' }] });

step(18, { act: 'caretaker', name: 'The Tide That Stayed', giver: 'st26_regent', level: 28,
  goal: { kind: 'reach', place: 'cap26_sea_gate', count: 1, label: 'Reach the Sea Gate' }, where: 'The Sea Gate, out in the bay west of Tidemark\'s harbour',
  urgent: 'The tide has not gone out in three days.',
  talk: {
    offer: 'Before I decide anything, I want to know what is in my bay. There is an arch out in the water, older than the harbour, older than the Crown. It has stood there dark all my life. Now it glows at night, and the tide will not go out, and boats that sail near it come back with nobody aboard. Go out to it. Stand under it. Come back and tell me.',
    accepted: 'Down through the harbour, then west into the bay. The water by the gate is shallow, for now.', active: 'The Sea Gate, in the bay west of the harbour.',
    ready: 'You stood under it, and it hummed like the arch on your hill. Then it is one of theirs: one more door, opening. My harbour-master says the wreckers have been out to it at low water for months, prying at it, and we did not care. Now I care.',
    done: 'The water is in the lower streets again.' } });

step(19, { act: 'caretaker', choose_text: 'What is to be done with the key?', name: 'The Wreckers\' Key', giver: 'st26_regent', level: 29, items: [wpn('blue', { str: 4, agi: 4 })],
  goal: { kind: 'clear', dungeon: 'broken_grotto', count: 1, label: 'The Broken Grotto cleared' }, where: 'The Broken Grotto, down the coast from Tidemark',
  urgent: 'Tidemark\'s lower streets are under water at every high tide.',
  talk: {
    offer: 'The wreckers keep their loot in the Broken Grotto, down the coast. If they pried something out of that gate, it is there. Bring it to me. And whoever leads them now: stop them. The sea is rising into my streets, and I will not have thieves making it worse.',
    accepted: 'The grotto\'s mouth is along the shore south-east of here. The wreckers will not be glad to see you.', active: 'The Broken Grotto. Go all the way to the bottom.',
    ready: 'A stone like a key, cut with rings, and warm as a hand. They pried it out of the gate, and since they did, the gate has been trying to open. Or close: my scholars cannot agree which. I could break it. I could keep it. Or you could put it back where it came from. You found it. What is to be done with it?',
    done: 'Go well. The Crown will not forget this. Whatever else it forgets.' },
  choices: [
    { id: 'return', label: 'Take it back out to the gate and set it where it was.', meter: 6, flag: 'key_returned', say: 'My boatmen rowed you out at dusk. At dawn the tide went out for the first time in a week, and my streets are dry. Whatever that gate is, it is quiet. I owe you a harbour.' },
    { id: 'crown', label: 'Give it to the Regent, to keep as a hold over the Ancients.', meter: -3, flag: 'key_crown', extra: { coins: 120 }, say: 'A key to their door, in my vault. My streets will stay wet a while yet. It may be worth it.' },
    { id: 'break', label: 'Break it. A door that cannot close cannot open either.', meter: -6, flag: 'key_broken', say: 'Did you hear it? The gate screamed when the key broke; the whole harbour heard. The tide went out, and then came back higher than before. Well. It is done.' }] });

step(20, { act: 'caretaker', name: 'Bells Without Wind', giver: 'st26_regent', turn_in: 'st26_odra', level: 31,
  goal: { kind: 'reach', place: 'fr_bellkite_crags_ancient_site_1', count: 1, label: 'Reach the old stones of the Crags' }, where: 'The old stones of the Bellkite Crags; then Captain Odra Dusk at her camp',
  urgent: 'The crag-bells ring day and night, with no wind.',
  talk: {
    offer: 'Word came this morning from my watch in the Bellkite Crags, north of Greyspine. The bells of the old crag-towers are ringing with no wind and no hands on them, and my captain there says the rocks have started to walk. Captain Odra Dusk is not a woman who sees things. Go to the old stones above her camp, then find her.',
    accepted: 'North, past Greyspine, up into the Crags. Odra keeps a camp below the old stones.', active: 'The old stones of the Crags, then Captain Odra Dusk.',
    ready: 'You\'ve been up to the old stones, then. You heard them. Every bell in the Crags rings the same note now, and the rocks up there stand up and walk. My scouts went into the Long Grotto after the sound. Two came back. They say the Slagborn are digging in there, and something at the bottom is singing back.',
    done: 'Keep your head down up here. The wind is the least of it.' } });

step(21, { act: 'caretaker', name: 'What the Crystal Remembers', giver: 'st26_odra', level: 33, items: [{ id: 'steel_chest', r: 'blue', s: { str: 5, agi: 4 } }],
  goal: { kind: 'clear', dungeon: 'long_grotto', count: 1, label: 'The Long Grotto cleared' }, where: 'The Long Grotto, west of Odra\'s camp',
  urgent: 'The singing under the Crags grows louder.',
  talk: {
    offer: 'The Slagborn have dug into the Long Grotto, where the bellkites nest, chasing the sound. My scouts said the walls at the bottom are crystal, and the crystal is what sings. Get in there and drive the Slagborn out. Bring me whatever is singing, if it can be carried.',
    accepted: 'West of here. Watch the ledges.', active: 'The Long Grotto. Go all the way to the bottom.',
    ready: 'That\'s it? It\'s warm. And you\'ve gone white. What happened down there? Here, sit down. Tell me what you saw.',
    done: 'Things older than the Ancients, and something with no shape between them. Nobody I know has ever heard of such a thing. But I believe you saw it. I wish I didn\'t.' },
  card: { title: 'What the Crystal Remembers', button: 'Go on', lines: [
    'The crystal is warm in your hand. Then it is not a crystal. It is a sky, and you are very small under it.',
    'Three great ones stand at the edge of the world: one of stone, deep as roots; one of wind, wide as weather; one of water, slow as tides. They are older than anything you have a word for.',
    'Between them, something without a shape pulls at the light. Wherever it touches, things turn on each other.',
    'The three close on it together. The sky breaks. When it mends, they are gone, and the thing is gone with them, somewhere else.',
    'You are standing in the grotto again, and your face is wet. Nobody alive has seen what you just saw.'] } });

step(22, { act: 'shape', name: 'The Sleepers Rise', giver: 'st26_odra', turn_in: 'st26_saveth', level: 35,
  goal: { kind: 'reach', place: 'fr_sunken_sands_ancient_site_1', count: 1, label: 'Reach the waking halls of the Sands' }, where: 'The ancient halls of the Sunken Sands, east of the Ochre Wastes',
  urgent: 'The sleepers of the Sunken Sands are out of their beds.',
  talk: {
    offer: 'A rider came up from the Sunken Sands at first light, half dead from the ride. The sleepers under the dunes, the ones in the stone beds: they\'re not in their beds any more. They\'re walking. Not fighting. Walking, and looking at the sky, and asking questions in a tongue nobody knows. If anyone can talk to them, it\'s you. Go. Quickly.',
    accepted: 'East, past the Wastes, into the Sands. Follow the rider\'s tracks back.', active: 'The ancient halls in the Sunken Sands.',
    ready: 'You. The one who walks between the marks. The Caretaker said you would come. I am Saveth. I woke first of the ones under the sand, nine days ago, and I do not like what I hear in the ground. Something else woke with us. It is not us. It is under us, and it is angry.',
    done: 'My people ask me what the sky is called now. I do not know what to tell them.' } });

step(23, { act: 'shape', choose_text: 'What did you do?', name: 'Mad Things in the Sand', giver: 'st26_saveth', level: 37, items: [wpn('purple', { str: 5, agi: 4, int: 2 })],
  goal: { kind: 'defeat', species: 'fam_brood_guard', count: 5, area: 'sunken_sands', label: 'Maddened brood guards put down' }, where: 'The chitin nests of the Sunken Sands',
  urgent: 'The chitin swarms kill whatever stands between them and the black places.',
  talk: {
    offer: 'The beasts of the sand have gone mad. The shelled ones that guard their broods leave their nests at night and walk toward the black places in the dunes, and they kill whatever is in their way: my people, and yours. They are not hungry. They are angry, and it is not their anger. Put five of the brood guards down. Then come back, and tell me what you heard while you did it.',
    accepted: 'Their nests are in the dunes around these halls. Listen while you fight.', active: '{left} more brood guards. Listen while you fight.',
    ready: 'You heard it. I can see it on you: a voice under the killing, very kind, telling you how right you were to be angry. That is the thing under us. It speaks to anyone who hates. It spoke to my people once, before the long sleep. What did you do, when it spoke to you?',
    done: 'It will be back. It is always back.' },
  choices: [
    { id: 'shut', label: 'You told it no, and kept your head.', meter: 10, flag: 'whisper_refused', say: 'Good. Keep doing that. It is the only thing that has ever worked.' },
    { id: 'asked', label: 'You asked it what it wants.', meter: -4, flag: 'whisper_asked', say: 'And it told you: everything. It always says everything. It means that nothing will be left. Do not ask it again.' },
    { id: 'listened', label: 'You listened. It was right: you were angry. It felt good.', meter: -12, flag: 'whisper_heard', say: 'Yes. It always feels good; that is how it works. Be careful, walker. It will be back, and now it knows your name.' }] });

step(24, { act: 'shape', choose_text: 'What do you tell her?', name: 'The Spire City', giver: 'st26_saveth', turn_in: 'st26_telva', level: 40,
  goal: { kind: 'talk', giver: 'st26_telva', count: 1, label: 'Talk to the Archmagister in Brightwater' }, where: 'Brightwater, the Spire City in the Greening: the door of the Spire',
  urgent: 'Saveth fears the Conclave will do something clever.',
  talk: {
    offer: 'Your people have a city where they study what we left behind: a tower of glass and light, in the green land south of here. Your magicians. They will have questions. Go to them, and tell them what you saw in the crystal under the Crags, and what speaks under the sand. They need to know, before they do something clever.',
    accepted: 'South and west, into the green. You will see the tower long before the city.', active: 'Archmagister Telva Ossory, at the Spire in Brightwater.',
    ready: 'So you are the one the Regent writes to me about. Sit. Tell me everything. Leave nothing out, even what sounds mad. Especially that.',
    done: 'I have a great deal to read, and none of it is in any book.' },
  choices: [
    { id: 'all', label: 'Tell her everything: the Caretaker, the crystal, the three great ones, the thing without a shape.', meter: 5, flag: 'told_conclave_all', say: 'Three great ones before the Ancients, and something without a shape between them. That is in no book in this city, and I have read them all. I believe you. That frightens me more than if I did not.' },
    { id: 'some', label: 'Tell her the Ancients are waking, and keep the crystal to yourself.', meter: 0, flag: 'told_conclave_some', say: 'The Ancients are waking. Yes; we had guessed. You are holding something back, I can see it. Very well. Keep it, for now.' },
    { id: 'sell', label: 'Tell her what you know has a price.', meter: -5, flag: 'sold_conclave', extra: { coins: 200 }, say: 'A price. Of course. Here. Now tell me. And know that I will remember you were for sale.' }] });

step(25, { act: 'shape', name: 'The Twin Grotto', giver: 'st26_telva', level: 43, items: [{ id: 'steel_legs', r: 'purple', s: { str: 6, agi: 5 } }],
  goal: { kind: 'clear', dungeon: 'twin_grotto', count: 1, label: 'The Twin Grotto cleared' }, where: 'The Twin Grotto, north of Brightwater',
  urgent: 'The rot spreads further into the Greening every day.',
  talk: {
    offer: 'Something is reaching up into the Greening. The land is turning too green: white stone coming up through the grass, rot in the woods. And the Tombcutters have broken into old halls in the Twin Grotto, north of the city. Their leader has started to talk in her sleep, my people say, in a tongue that is not ours. Go in. Stop her digging, and bring me whatever she is digging toward.',
    accepted: 'North of the city, past the gardens. Take care; the rot gets into wounds.', active: 'The Twin Grotto. Go all the way to the bottom.',
    ready: 'A black stone, cut in rings like the others, but cold. It is the wrong way round: their marks wake the sleepers, and this wakes the anger. She was digging toward a dozen of them. The Conclave is meeting about it now, at the top of the tower. Some of my colleagues have ideas. Go up and hear them. I would rather you were there.',
    done: 'Go up. Quickly. They are voting.' } });

step(26, { act: 'shape', choose_text: 'What do you say?', name: 'The Conclave Divided', giver: 'st26_telva', turn_in: 'st26_quillan', level: 45,
  goal: { kind: 'talk', giver: 'st26_quillan', count: 1, label: 'Hear the Conclave out, at the top of the tower' }, where: 'The top of the Conclave tower in Brightwater',
  urgent: 'The Conclave votes tonight.',
  talk: {
    offer: 'Magister Quillan Sorrel has the floor at the top of the Conclave tower. He has a plan, and nearly enough votes for it. Go up and hear it. If you have anything to say, say it to him. They listen to the one who has been there.',
    accepted: 'The tower beside the Spire. Up the stairs, all the way.', active: 'Magister Quillan Sorrel, at the top of the Conclave tower.',
    ready: 'Ah. The walker. Good: you can settle it for us. Listen. The sleeping cities are the danger. Every one that wakes pulls at whatever holds the angry thing down; we have measured it. So we burn them. Every bed, every sleeper, before they wake, with fire from the black stones themselves. The Crown will pay. The world will be safe. Say you agree, and it is done tonight.',
    done: 'You have made your choice. Live with it; we all will.' },
  choices: [
    { id: 'refuse', label: 'Refuse. Then go and warn the Caretaker.', meter: 12, flag: 'conclave_refused', say: 'You would save them, over us? Ten thousand years asleep, and you would save them. Fine. The vote fails without you. Go and tell your Caretaker. And hope you are right.' },
    { id: 'delay', label: 'Tell them to wait: nobody burns anything until we know more.', meter: 3, flag: 'conclave_delay', say: 'Wait. Everyone always says wait. Very well: one more month. Then we vote again, with you or without you.' },
    { id: 'agree', label: 'Agree. Burn the sleepers. The world above comes first.', meter: -15, flag: 'conclave_burn', say: 'Done. The fires will be lit tonight, in every place we know of. Some of them will have woken by then. That cannot be helped. You have saved a great many people, walker. Remember that, when you hear what the fire sounds like.' }] });

step(27, { act: 'door', name: 'The Ash That Speaks', giver: 'st26_quillan', turn_in: 'st26_iona', level: 47,
  goal: { kind: 'reach', place: 'fr_ashen_marches_ancient_site_1', count: 1, label: 'Reach the black stone in the Marches' }, where: 'The black stone in the Ashen Marches; then Warden Iona Ashward, at Emberwatch',
  urgent: 'The ash over the Marches has started to fall upward.',
  talk: {
    offer: 'Whatever you think of me, go and look at where the black stones come from. The Ashen Marches, north of here: the old battlefields, where the ash never settles. There is a great stone there, taller than this tower, and it talks. Iona Ashward keeps watch on it from Emberwatch. She has kept watch for thirty years, and she does not say what it says.',
    accepted: 'North-east, over the hills, into the grey. You will know the stone when you see it.', active: 'The black stone in the Ashen Marches, then Warden Iona Ashward.',
    ready: 'You have been to the stone. You have the look; I had it once. Thirty years I have watched it, and every year more of my people go out to it at night and come back meaner. Now the Slagborn are digging under it, in the Red Delve, cutting it free at the root. If they cut it loose, I do not know what comes up with it.',
    done: 'Do not go back to the stone. Whatever it promised you.' },
  card_ready: { title: 'The Black Stone', button: 'Go on', lines: [
    'Up close, it is not a stone. It is a hole cut in the world, in the shape of a stone.',
    'A voice comes out of it, and it is your own voice, saying the things you have thought at your worst.',
    'It knows the Caretaker. It knows the Regent and the Conclave. It knows who has wronged you, and it is so sorry for you.',
    'It says: they will all take what is yours, the old ones and the new. Let me help you keep it. You only have to stop holding the door.',
    'Far behind the voice, something with no shape leans on the other side of everything.'] } });

step(28, { act: 'door', choose_text: 'What do you do with it?', name: 'The Root of the Stone', giver: 'st26_iona', level: 50, items: [wpn('purple', { str: 6, agi: 5, int: 2 }, 1)],
  goal: { kind: 'clear', dungeon: 'red_delve', count: 1, label: 'The Red Delve cleared' }, where: 'The Red Delve, in the west of the Marches',
  urgent: 'The Slagborn are cutting the black stone free at its root.',
  talk: {
    offer: 'The Slagborn\'s deepest mine is the Red Delve, west of here, and it glows red at night now. They are cutting toward the stone\'s root, and they think it will make them rich: the voice told them so. Go down and stop them. Whatever is at the bottom, do not listen to it.',
    accepted: 'West, along the old road. Follow the red.', active: 'The Red Delve. Go all the way to the bottom.',
    ready: 'You came back up. Not everyone does. And you have something in your hand: it is warm, and it is from the root. The voice gave it to you, did it not? What will you do with it?',
    done: 'Go carefully, walker. You have farther to go than any of us.' },
  choices: [
    { id: 'break', label: 'Break the root-stone on the anvil, here and now.', meter: 12, flag: 'root_broken', say: 'There. Hear that? The ash is falling down again. You have bought us time. I do not know how much.' },
    { id: 'bury', label: 'Give it to Iona to bury where nobody will find it.', meter: 4, flag: 'root_buried', say: 'I will bury it deep and tell nobody where. Thirty years I have kept a secret. I can keep one more.' },
    { id: 'keep', label: 'Keep it. The voice said it would make you strong enough to stop all of them.', meter: -20, flag: 'root_kept', say: 'Keep it, then. I will not fight you for it: I am too old, and you are too strong now; I can see it on you. Go and be strong. Only remember who told you to.' }] });

step(29, { act: 'door', choose_text: 'What do you ask of it?', name: 'The Caretaker\'s Answer', giver: 'st26_iona', turn_in: 'st26_caretaker', level: 53,
  goal: { kind: 'talk', giver: 'st26_caretaker', count: 1, label: 'Go back to the Caretaker' }, where: 'The ruin hill above the dig camp, where it began',
  urgent: 'Every city that wakes pulls at the door.',
  talk: {
    offer: 'There is one who knows more than any of us, by your telling: your Caretaker, on the hill where all this began. Go and ask it what the angry thing is, and how the old ones held it down before. And ask it to slow its waking, if waking is what is tearing at the door. It is a long road back. Do not stop.',
    accepted: 'Take the waystones as far as they go. Then run.', active: 'The Caretaker, on the ruin hill above the dig camp.',
    ready: 'You have seen the three great ones, and you have heard it speak. Then I will tell you what I know, which is little. Before us, three peoples kept the world: one under the ground, one in the sky, one in the sea. They held the shapeless thing behind a door, and died holding it. We found the door. We opened it a crack, thinking it was knowledge, and it was a trap. We slept to hold our cities shut against it. Now we wake, and every one of us who wakes pulls at the door. We never named it. Naming it was how it found us. What would you have me do?',
    done: 'The door is under the Sealed Rift. Go when you are ready. Do not take long to be ready.' },
  say_if: [
    { key: 'ready', flag: 'conclave_burn', text: 'Some of mine burned in their beds three nights ago, with fire from the black stones. I know whose word let it happen. Still you came. Then I will tell you what I know, though I do not know why I should. Before us, three peoples kept the world: one under the ground, one in the sky, one in the sea. They held the shapeless thing behind a door, and died holding it. We found the door, and opened it a crack, and it was a trap. We slept to hold our cities shut. Now every one of us who wakes pulls at the door. What would you have me do?' },
    { key: 'ready', flag: 'root_kept', text: 'You carry a piece of it. I can feel it on you, like cold. Still, you came back. Then hear what I know, which is little. Before us, three peoples kept the world: one under the ground, one in the sky, one in the sea. They held the shapeless thing behind a door, and died holding it. We found the door, and opened it a crack, and it was a trap. We slept to hold our cities shut. Now every one of us who wakes pulls at the door. What would you have me do?' }],
  choices: [
    { id: 'together', label: 'Ask it to stand at the door with you: its people and yours together, the way the three once stood.', meter: 12, flag: 'ct_together', need: { meter_min: 40 },
      locked: 'Ask it to stand with you (it would not believe you now: not after what you have done).',
      say: 'Together. My people and yours at the door, the way the three stood. It has never been tried. Very well. Then the door is under the Sealed Rift, in the Shattered Reach, and you will need everyone.' },
    { id: 'slow', label: 'Ask it to slow the waking: one city at a time, and talk with your people first.', meter: 8, flag: 'ct_slow', say: 'One city at a time, and talking first. It will take a hundred years. Perhaps that is the right length of time. I will try.' },
    { id: 'stop', label: 'Tell it to stop the waking, or you will burn every city yourself.', meter: -10, flag: 'ct_threat', say: 'You sound like it. Do you hear yourself? No. I will not stop. We have the same right to wake as you had to be born.' }] });

step(30, { act: 'door', choose_text: 'What is your answer?', name: 'The Door Under the Rift', giver: 'st26_caretaker', level: 58, items: [wpn('purple', { str: 8, agi: 6, int: 3 }, 2)],
  goal: { kind: 'clear', dungeon: 'the_rift', count: 1, label: 'The Sealed Rift cleared' }, where: 'The Sealed Rift, in the Shattered Reach',
  urgent: 'The door under the Rift is opening.',
  buttons: { hand_in: 'Answer it' },
  talk: {
    offer: 'The door is under the Sealed Rift, in the Shattered Reach, where the light bends. Your people walled the crack long ago without knowing what was behind it, and now the wall is broken from the inside. Six guardians hold the way down, and the ones who follow them. At the bottom, it will speak to you, and offer you everything. Go down, and come back. Then we will see what you are.',
    accepted: 'Go. I will be here. I have always been here.', active: 'The Sealed Rift. All the way down, to the door.',
    ready: 'You came back. The thing at the bottom spoke to you, and you are standing here, which means you have not answered it yet. It is waiting. So am I. So is everything.',
    done: 'Whatever you are now, you are still here. That is something.' },
  choices: [
    { id: 'refuse', label: 'Refuse it. Shut the door, whatever comes after.', meter: 5, flag: 'end_refused', need: { meter_min: 25 }, ending: true,
      locked: 'Refuse it (you reach for the word, and it is not there: the voice is too loud in you now).',
      say: 'Then the door is shut, for now. What comes after, we will both see.' },
    { id: 'take', label: 'Take what it offers. Become what it asks: the one who ends everything.', meter: -100, flag: 'end_taken', ending: true,
      say: 'So. It chose you, and you chose it back. I am sorry. I think I was always going to be sorry.' }] });

// ------------------------------------------------------------------ the hidden meter, the endings
D.story.meter = { min: -100, max: 100, start: 0, refuse: 25, mend: 60 };
D.story.endings = {
  fall: { title: 'The World Destroyer', button: 'Go on', lines: [
    'You say yes. It is the easiest word you have ever said.',
    'The door under the Rift opens the rest of the way, and the thing without a shape comes through you, because you are the door now.',
    'The Ancients\' cities rise and fall in the same night. The Crown, the Conclave, the dig camp, the marsh on its stilts: all of it goes into the shapeless dark.',
    'This is the end the Formless always meant. You were only the last hand on the latch.',
    'The bad ending: one of three. (Proposed text. The world goes on in the Lab.)'] },
  refuse: { title: 'The Old World Returns', button: 'Go on', lines: [
    'You say no, and the door closes on the voice.',
    'It does not die. It waits behind the door, as it has always waited, and one day someone will have to say no again.',
    'Through the long year after, the Ancients\' cities rise, and their land comes back over yours. The towns you knew sink under white stone, and the people in them must find somewhere else to be.',
    'The world goes on. It is just not yours any more.',
    'The middle ending: one of three. With more care, old and new might both have been kept. (Proposed text. The world goes on in the Lab.)'] },
  mend: { title: 'Two Worlds, One Door', button: 'Go on', lines: [
    'You say no. Behind you, a voice you know says no with you: the Caretaker. Then Saveth, and the Regent, and a great many others, old and new.',
    'Together at the door, the way the three once stood, you push. The door does not close. It ends, and the thing behind it ends with it.',
    'The Ancients wake slowly after that, one city at a time, into a world that has made room for them, as they make room for it.',
    'It is not easy, and it is not finished. But there is one world now, and nothing on the other side of the door.',
    'The good ending, the hardest of three. (Proposed text. The world goes on in the Lab.)'] },
};

// ------------------------------------------------------------------ urgency: the ground shakes, runners come, townsfolk talk
D.story.stages = orig.stages.concat([['waking', 'story_15'], ['dark', 'story_23'], ['end', 'story_28']]);
D.story.tremors = {
  after: 'story_15', until: 'story_30', every: [540, 150], shake: [0.16, 0.42],
  lines: {
    waking: ['The ground shudders under your feet, and somewhere far off a bell rings once.', 'A tremor runs through the land. Birds go up from every tree at once.',
      'The earth shifts. For a moment you hear a hum, very deep, like a voice humming with its mouth shut.'],
    dark: ['The ground heaves. Somewhere a wall falls, and somebody screams, and stops.', 'A long tremor. The light goes strange, as if something passed between you and the sun.',
      'The earth shakes, and under the shaking you hear it, very kind: "They will take what is yours."'],
    end: ['The land groans like a ship in a storm. Every tremor now is longer than the last.', 'The ground lurches. Far off, toward the Rift, the sky flickers like a door opening and closing.'],
  },
};
const runner = (id, name, title, base, after, before, lines) => D.story.events.push({ id, kind: 'messenger', name, when: { after, before },
  cast: [{ id: 'runner', name, title, base, skin: 0 }], lines: lines.map((say) => ({ who: 'runner', say, voice: true })) });
runner('st26_runner_crown', 'Tobin', 'A rider of the Crown', 'human_male', 'story_17', 'story_19', [
  'A rider of the Crown, with word from the Regent.', 'The tide has stood in the harbour four days now. Two boats went out to the old arch last night and came back empty. The Regent asks you to hurry.']);
runner('st26_runner_crags', 'Hesk', 'Odra Dusk\'s runner', 'brann_male', 'story_19', 'story_21', [
  'From Captain Dusk, in the Crags.', 'The watch tower at the top went quiet in the night. All six of the watch, gone, and the bells still ringing. She wants you up there.']);
runner('st26_runner_sands', 'Miri', 'A Sunthread rider', 'keth_female', 'story_21', 'story_23', [
  'Out of the Sunken Sands. The caravan sent me.', 'The sleepers are walking, and the beasts of the dunes have gone mad, both at once. Nobody knows which to be more afraid of.']);
runner('st26_runner_conclave', 'Pim', 'A Conclave page', 'nymari_male', 'story_23', 'story_25', [
  'The Archmagister in Brightwater sends for you.', 'There is a vote coming, at the Conclave. About the sleepers. She says if you have seen them, you should be there.']);
runner('st26_runner_ash', 'Dov', 'A runner from Emberwatch', 'keth_male', 'story_26', 'story_28', [
  'From Warden Ashward, at Emberwatch.', 'The ash is falling upward over the Marches, and three of the town went out to the black stone last night. One came back. He will not stop smiling.']);
runner('st26_runner_hill', 'Wenna', 'A digger from the camp', 'human_female', 'story_28', 'story_30', [
  'Teren sent me. It\'s the hill. The thing on the hill.', 'It stood up last night and looked toward the Rift, and it said your name, three times. Then it sat back down. Teren says come home.']);

const F = D.story.barks.folk = JSON.parse(JSON.stringify(orig.folk));
F.dig_camp = F.dig_camp || {};
F.dig_camp.waking = ['There\'s someone on the hill. Standing there, where the slab was. Tall.', 'Teren says don\'t look at it too long. I can\'t stop looking at it.',
  'Half the camp\'s gone. I\'d go too, if I had anywhere.'];
F.dig_camp.dark = ['The well\'s gone black. Not dirty. Black.', 'You hear that, under the hum? Like someone talking very quietly. Agreeing with you.'];
F.fr_tidemark = {
  any: ['Mind the gulls. They steal.', 'The Regent\'s in the hall. The Regent\'s always in the hall.', 'Fish is dear this week.', 'You\'re not from the coast. You walk like the ground holds still.'],
  waking: ['The tide hasn\'t gone out. My grandmother never saw the like.', 'They say the old arch in the bay glows at night now.', 'Water in the lower streets again. Mind your boots.'],
  dark: ['They say the Ancients are walking in the Sands. Walking!', 'My cousin in the Conclave says they mean to burn them. Burn sleeping people.', 'Every time the ground shakes, the bells in the Lantern Hall ring by themselves.'],
  end: ['If the sky goes dark over the Rift one more time, I\'m taking a boat. Anywhere.'],
};
F.fr_brightwater = {
  any: ['The Spire sings when the sun hits it. You get used to it.', 'Mind the glyphs on the paving: some of them still work.', 'Every magister in the Conclave thinks they\'re the clever one.'],
  waking: ['The Spire\'s rings turned the wrong way last night. Everyone saw.', 'The gardens are growing too fast. You cut a hedge and it\'s back by morning.'],
  dark: ['They\'re voting on the sleepers. My master says it\'ll be fire.', 'The black stone they brought up from the grotto: nobody will stand near it.', 'I dreamed I was angry at everyone I love. Half the city dreamed it too.'],
  end: ['The Spire\'s gone dark. It\'s never been dark. Not in my lifetime.'],
};

// ------------------------------------------------------------------ write
for (const [id, q] of Object.entries(D.quests)) if (q.main) q.of = 30;
fs.mkdirSync(path.dirname(ORIG), { recursive: true });
fs.writeFileSync(ORIG, JSON.stringify(orig));
fs.writeFileSync(DFILE, JSON.stringify(D));
// (names: none of these may already be someone else's)
const names = givers.map((g) => D.quest_givers[g].name.split(/[ ,]+/)).flat().filter((w) => w.length > 3 && /^[A-Z]/.test(w) && !['Archmagister', 'Magister', 'Captain', 'Regent', 'Warden', 'Woke', 'First', 'Caretaker'].includes(w));
const others = JSON.stringify(Object.fromEntries(Object.entries(D.quest_givers).filter(([k]) => !ours(k)))) + JSON.stringify(D.world.npcs.filter((n) => !ours(n.id)));
const clash = names.filter((w) => others.includes(w));
console.log(`story26: steps 16-30 (${NEW_STEPS.length}), ${givers.length} new people, ${Object.keys(chooseFor).length} old steps now end in a choice, ` +
  `${D.story.events.filter((e) => ours(e.id)).length} runners${clash.length ? '; NAMES ALREADY USED: ' + clash.join(', ') : ''}`);
