// Test for round 44 (owner, 2026-12-23: "break the cariage not destroy it ... defend them from the waves from the portal.
// they help you in the fight each does 20% of your damage. boss has 20% less hp"): the data; the helpers in combat.js
// (a fifth of your damage each, whatever your weapon and level; knocked down, not killed; foes turn from them to you).
// (The scene itself: check_round44.py.)   Run: node tools/web_preview/tests/round44.js
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const C = require(path.join(HERE, 'combat.js'));
const S = require(path.join(HERE, 'sim.js'));
const WL = require(path.join(HERE, 'wildlife.js'));
const BU = require(path.join(HERE, 'build.js'));
const V = S.V;
let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const O = D.opening, X = O.disaster;

check(D.bosses.o40_riftborn.max_health === 900 * 0.8, `the Riftborn has a fifth less health (900 to ${D.bosses.o40_riftborn.max_health})`);
check(X.helpers.length === 2 && X.helpers.every((h) => h.share === 0.2 && D.weapons[h.weapon] && X.barks[h.id]), 'Oswin and Lissa each do a fifth of your damage');
check(X.waves.every((w) => w.some(([, who]) => who === 'you') && w.some(([, who]) => who !== 'you')) && X.waves.every((w, i) => !i || w.length > X.waves[i - 1].length), `three growing waves (${X.waves.map((w) => w.length)}), each after you and after them`);
check(['wagon', 'tear', 'hounds', 'hounds_touch', 'wave', 'breath', 'down', 'up', 'both', 'boss', 'closed', 'beacon'].every((k) => X.say[k]) && !/over the edge/.test(X.say.wagon), 'a line for each moment; the wagon goes nowhere');
check(D.quests.o25_1.giver === 'o25_oswin' && D.quests.o25_4.goal.person.name === 'Lissa Tarry' && D.world.npcs.some((n) => n.id === 'o44_lissa' && n.before === 'o25_4'), 'afterwards Oswin gives the beacon, then Lissa\'s walk down; she stands by him till then');
const tris = (m) => (m.tris ? m.tris.length : m.p ? m.p.length / 9 : m.pos ? m.pos.length / 9 : 1);
check(tris(BU.wagonShape(true)) > 0 && tris(BU.wagonBits()) > 0, 'the broken wagon and what lies round it have shapes');

function setup(weapon, level = 1) {
  const world = new S.World([{ pos: [0, -0.5, 0], size: [80, 1, 80], color: 'floor' }], null);
  const you = new S.GameCharacter(S.DEFINITIONS.wanderer, [0, 0, 0], null); world.characters.push(you);
  const cw = new C.CombatWorld(world, 44), pc = cw.addPlayer(you);
  pc.setWeapon(weapon); pc.statDamage = () => level;
  const mk = (h, x, z) => { const ch = new S.GameCharacter(S.DEFINITIONS.human_villager || S.DEFINITIONS.wanderer, [x, 0, z], null); world.characters.push(ch); return cw.addHelper(ch, Object.assign({}, h, { post: [x, z] })); };
  return { world, cw, pc, os: mk(X.helpers[0], -2, 0), li: mk(X.helpers[1], 3, -2) };
}
// a fifth each: you strike a big target steadily for 60 s, they fight beside you
for (const [weapon, level] of [['sword', 1], ['bow', 1], ['staff', 1], ['hammer', 3]]) {
  const { world, cw, pc, os, li } = setup(weapon, level);
  const foe = cw.spawn('sandscar_brute', [0, 0, 1.8], { yaw: Math.PI, hostileTo: pc });
  foe.maxHealth = foe.health = 1e7; pc.maxHealth = pc.health = 1e7; foe.guardMax = () => 0;
  const sum = new Map([[pc, 0], [os, 0], [li, 0]]);
  cw.events.length = 0;
  for (let k = 0; k < 60 * 60; k++) {
    if (k % 6 === 0) pc.strike();
    world.step(1 / 60);
    for (const e of cw.events) if (e.type === 'damage' && e.target === foe) sum.set(e.source, (sum.get(e.source) || 0) + e.amount);
    cw.events.length = 0;
  }
  const a = sum.get(os) / sum.get(pc), b = sum.get(li) / sum.get(pc);
  check(a > 0.15 && a < 0.25 && b > 0.15 && b < 0.25, `${weapon}, damage x${level}: Oswin does ${(a * 100).toFixed(0)}% and Lissa ${(b * 100).toFixed(0)}% of yours (${Math.round(sum.get(pc) / 60)} a second)`);
}
// the waves, fought through headless as spawned by the page: nobody errors; hit one that is after Oswin: it turns
{
  const { world, cw, pc, os, li } = setup('sword');
  const wilds = new WL.Wilds(cw, { wildlife: [] }, require(path.join(HERE, 'data/creatures.json')).species);
  let err = null, fell = 0, turned = false, longest = 0, hurtFriends = 0;
  for (const wave of X.waves) {
    for (const h of [os, li]) cw.helperUp(h);
    const foes = wave.map(([sp, who], k) => {
      const t = who === 'you' ? pc : who === 'oswin' ? os : li;
      const c = wilds.summon({ level: 1, members: [], species: sp, pos: [0, 0, 9], r: 10, packState: { alert: true, dart: null, dartUntil: 0 } }, sp, [k * 1.5 - 2, 0, 9], t);
      c.struck = true; return c;
    });
    check(foes.every((c, i) => (wave[i][1] === 'you') === (c.target === pc)), `a wave of ${wave.length}: each goes for the one it was sent at`);
    let k = 0;
    for (; k < 60 * 120 && foes.some((f) => !f.dead) && !err; k++) {
      try {
        if (k === 60) { const f = foes.find((x) => x.target === os && !x.dead); if (f) { cw.dealDamage(pc, f, 1, { roll: false }); turned = turned || f.target === pc; } }
        if (k % 8 === 0) { if (pc.finishable()) pc.finish(); else pc.strike(); }
        cw.findFight(foes, [pc, os, li]);
        world.step(1 / 60);
        if (pc.engaged && pc.target && !pc.target.dead) { const d = V.sub(pc.target.ch.position, pc.ch.position), L = Math.hypot(d.x, d.z); pc.ch.setMoveInput(L > 1.8 ? V.make(d.x / L, 0, d.z / L) : V.make(), true); }
        for (const e of cw.events) { if (e.type === 'helper_down') fell++; if (e.type === 'damage' && e.target.helper) hurtFriends += e.amount; if (e.type === 'problem') err = e.msg; }
        cw.events.length = 0;
      } catch (e) { err = e.stack; }
    }
    longest = Math.max(longest, k / 60);
    check(!err && foes.every((f) => f.dead), `a wave of ${wave.length} beaten in ${(k / 60).toFixed(0)} s${err ? ': ' + err : ''} (you ${pc.health}, Oswin ${os.health}, Lissa ${li.health})`);
  }
  check(turned, 'hit one that is after Oswin, and it comes for you');
  check(pc.health > 0 && fell === 0 && longest < 60, `a newcomer who fights gets through (${Math.round(pc.health)} of ${pc.maxHealth} health; they lost ${hurtFriends})`);
}
// knocked down, not killed; a foe with nobody left turns on whoever is near; up again; then an ordinary person
{
  const { world, cw, pc, os, li } = setup('sword');
  const f = cw.spawn('sandscar_cutthroat', [-2, 0, 1.5], { hostileTo: os });
  cw.events.length = 0;
  cw.dealDamage(f, os, 9999, { roll: false });
  check(os.dead && cw.events.some((e) => e.type === 'helper_down') && !cw.events.some((e) => e.type === 'death'), 'at no health Oswin is knocked down (no death, no loot)');
  f.target = null; cw.findFight([f], [pc, os, li]);
  check(f.target && !f.target.dead, 'the one after him turns on someone still standing');
  cw.helperUp(os, X.wave.help_share);
  check(!os.dead && os.health === os.maxHealth / 2, 'helped up: back at half his health');
  check(!cw.hostile(pc, os) && !cw.enemiesOf(pc).includes(os), 'you cannot hit them');
  cw.dismiss(os); cw.dismiss(li);
  for (let k = 0; k < 30; k++) world.step(1 / 60);
  check(!cw.combatants.includes(os) && !os.ch.combat && world.characters.includes(os.ch), 'afterwards they are ordinary people again');
}
process.exit(failed ? 1 : 0);
