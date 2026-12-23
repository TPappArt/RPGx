// Test for round 41 (owner, 2026-12-14: "I want to make a video intro similar to darkest dungeon ... first attack from
// the boss, freeze time and tel user to use parry because damage. same way when a new thing unlocks freze time and show
// that ... the finisher button looks a bit crap. write execute instead and use a nice icon. add some more sound design
// throughout"): the intro's lines and shots, the narrator's voice in step with his words, the teach moments' words, the
// unlocks' spots, the Execute button. (Time stopping, the grey, the intro playing, the sounds: check_round41.py.)
// Run: node tools/web_preview/tests/round41.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const W = require(path.join(HERE, 'data/world.json'));
const VOICE = require(path.join(HERE, 'data/voice41.json'));
const FR = require(path.join(HERE, 'frontier.js'));
const PAGE = fs.readFileSync(path.join(HERE, 'page.html'), 'utf8');
const APP = fs.readFileSync(path.join(HERE, 'app.js'), 'utf8');

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const land = new FR.Land(W.frontier, D.world.frontier, D.world.nodes);

// ------------------------------------------------------------------ the intro
const I = D.intro;
{
  const ids = Object.keys(I.lines);
  check(ids.length >= 7 && I.beats.length === ids.length && I.beats.every((b) => I.lines[b.line]), `the intro: ${I.beats.length} beats, each with a line of its own`);
  const shots = I.beats.filter((b) => b.shot);
  // (over the frontier: the camera may hang over the lake by Millford; above the ground or the water it is over)
  const inLand = (x, z) => land.inside(x, z);
  const above = (s) => { const g = land.groundY(s[0], s[2]), w = land.waterAt(s[0], s[2]); return s[1] >= 0.4 && g + s[1] > (w === null ? -1e9 : w) + 0.3; };
  check(shots.length >= 7 && shots.every((b) => [b.shot.from, b.shot.to].every((s) => inLand(s[0], s[2]) && inLand(s[3], s[5]) && above(s))),
    'every shot over the frontier (the camera and what it looks at), the camera above the ground or the water');
  // (round 41b, owner: "Use mostly closeups of the scenes")
  // (round 45, owner: "much quicker first person": through your eyes, walking, short lines)
  check(shots.every((b) => [b.shot.from, b.shot.to].every((q) => q[1] >= 1.55 && q[1] <= 1.75)) && shots.filter((b) => b.walk).length >= shots.length - 1, 'every shot at eye height, and you walk in all but the one at the rift');
  check(ids.reduce((n, k) => n + I.lines[k].split(' ').length, 0) <= 60, `few words (${ids.reduce((n, k) => n + I.lines[k].split(' ').length, 0)})`);
  check(shots.filter((b) => b.hand).length >= 3 && shots.some((b) => (b.props || []).some((p) => p.kind === 'beast')), 'your own hand in some, beasts in some');
  check(shots.every((b) => Math.hypot(b.shot.from[0] - b.shot.to[0], b.shot.from[2] - b.shot.to[2]) < 40), 'each shot a slow move (under 40 m)');
  const looks = new Set(I.beats.map((b) => b.look).filter(Boolean));
  check(['dawn', 'day', 'dusk', 'night', 'rift'].every((l) => looks.has(l)), `the light goes from dawn to night and the rift (${[...looks].join(', ')})`);
  check(I.beats.some((b) => (b.props || []).some((p) => p.kind === 'rift')) && I.beats.some((b) => (b.props || []).some((p) => p.kind === 'wagon')) &&
    I.beats.some((b) => (b.props || []).filter((p) => p.kind === 'person' && p.id.startsWith('event_')).length === 2),
    'a rift in one shot; the wagon with Oswin and Lissa in another (people kept in the world: event_ ids)');
  const last = I.beats[I.beats.length - 1];
  check(!last.shot, 'it ends on black');
  // the canon's order (wonder, then unease): nothing said of what is under the world but that it sleeps
  const all = ids.map((k) => I.lines[k]).join(' ').toLowerCase();
  check(!/formless|ancient|worldbound|protector|caretaker|restoration/.test(all), 'the narrator tells nothing a new player has not found (no Formless, no Ancients by name)');
}

{
  // (round 41b: "load the assets faster and fade from black slower so the loading is not visible")
  const fin = APP.match(/const INTRO_FADE_IN = ([\d.]+), INTRO_FADE_OUT = ([\d.]+);/);
  check(fin && +fin[1] <= 0.6 && +fin[2] <= 0.4, `round 45: quick cuts: the shots fade in (${fin && fin[1]} s) and out (${fin && fin[2]} s)`);
  check(/intro\.warm = \{/.test(APP) && /renderer\.compile\(scene, camera\)/.test(APP) && /S\.still > 0\.22/.test(APP), 'every shot visited under black first; each shown once nothing more appears in it');
}

// ------------------------------------------------------------------ the narrator's voice
{
  // (round 41b: the voice's settings travel with it, `_meta`; they are the generator's)
  const py = fs.readFileSync(path.join(HERE, 'art/make_voice41.py'), 'utf8'), M = VOICE._meta || {};
  check(py.includes(`VOICE = '${M.voice}'`) && py.includes(`SPEED = ${M.speed}`) && py.includes(`PAUSES = '${M.pauses}'`), `the voice as art/make_voice41.py makes it (${M.voice}, speed ${M.speed})`);
  check(!/rubberband|pitch=/.test(M.chain || 'x') && M.speed >= 0.93, 'not deepened, at an easy pace (round 41b: "the voice is a bit forced")');
  const lines = Object.assign({}, I.lines, ...Object.values(D.narrator.keys).map((k) => k.lines));
  const ids = Object.keys(lines);
  const key = (text) => crypto.createHash('sha1').update(`${M.voice}|${M.speed}|${M.pauses}|${M.chain}|${text}`).digest('hex').slice(0, 12);
  check(ids.every((id) => VOICE[id] && VOICE[id].length > 2000), `a voice for each of the ${ids.length} lines`);
  const stale = ids.filter((id) => VOICE._[id] !== key(lines[id]));
  check(!stale.length, `each voice says the words as they are now (made again by art/make_voice41.py if not)${stale.length ? ': ' + stale.join(', ') : ''}`);
  check(ids.every((id) => Buffer.from(VOICE[id], 'base64').slice(0, 4).toString() === 'OggS'), 'each an Ogg (Opus) the browser plays');
  const kb = fs.statSync(path.join(HERE, 'data/voice41.json')).size / 1024;
  check(kb < 900, `all of it small (${kb.toFixed(0)} KB)`);
  const N = D.narrator;
  check(N.gap >= 15 && Object.values(N.keys).every((k) => k.once || (k.chance > 0 && k.chance <= 1)), 'the narrator now and then: a gap between lines, some once, the rest by chance');
  for (const k of ['quake', 'first_parry', 'riftborn', 'knocked_out', 'level_up', 'rift_open', 'rift_closed', 'dungeon', 'boss', 'town_saved', 'execute', 'low_health'])
    check(N.keys[k] && APP.includes(`narrate('${k}')`), `the narrator speaks at: ${k}`);
}

// ------------------------------------------------------------------ time stops to teach
{
  const T = D.teach;
  for (const id of ['rocks', 'parry', 'dodge'])
    check(T[id] && T[id].title && T[id].text && T[id].desk && T[id].touch, `a teach moment: ${id} (its words for a keyboard and for a phone)`);
  check(/\{damage\}/.test(T.parry.text) && /\{health\}/.test(T.parry.text) && /\[E\]/.test(T.parry.desk) && /PARRY/.test(T.parry.touch),
    'the parry says how much the blow takes, of how much, and which key (E, or PARRY)');
  check(/cannot be parried/.test(T.dodge.text) && /\[Q\]/.test(T.dodge.desk), 'a ring: it cannot be parried: get out (Q dashes)');
  const spots = D.unlocks.flatMap((u) => u.spot || []);
  check(D.unlocks.filter((u) => u.spot).length >= 5, 'most unlocks show where you will use them');
  check(spots.every((sel) => { const id = sel.match(/#([\w-]+)/), cls = sel.match(/\.([\w-]+)/); return id ? PAGE.includes(`id="${id[1]}"`) : cls ? PAGE.includes(cls[1]) : false; }),
    `every spot is on the page (${[...new Set(spots)].join(', ')})`);
  check(D.unlocks.find((u) => u.id === 'build').spot.includes('#build-btn'), 'Building shows the hammer button');
  const wb = D.world.world_bosses.find((b) => b.id === 'o40_riftborn');
  check(wb && wb.r >= 15, 'the Riftborn comes out for you anywhere on the shoulder');
}

// ------------------------------------------------------------------ the Execute button
{
  const btn = PAGE.match(/<button id="finish-btn"[\s\S]*?<\/button>/);
  check(btn && /<b>Execute<\/b>/.test(btn[0]) && /<svg viewBox="0 0 32 32"/.test(btn[0]) && !/Finish</.test(btn[0]), 'the finisher button says Execute, with the headsman\'s axe');
  check(/'Executed'/.test(APP) && /execute it \(F\)/.test(APP), 'it says Executed when it lands; the target frame says "execute it (F)"');
}

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
