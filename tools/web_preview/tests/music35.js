// Test for round 35 (owner, 2026-12-06: "can we update the audio. use different music for danger or normal areas
// dungeons. give big areas individual audios. Think lotr meets pirates of the caraibean ... make epic audios"; "in combat
// music too"): every region's four pieces, the dungeons', the bosses'; the written tunes on their chords; the patterns
// and drums inside their bars; which piece plays where (the director), and how long a fight's or danger's lingers.
// Run: node tools/web_preview/tests/music35.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const D = require(path.join(HERE, 'combat_data.json'));
const MU = require(path.join(HERE, 'music.js'));
const M = MU.MUSIC;

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const REGIONS = D.world.areas.filter((a) => a.levels && a.kind !== 'continent').map((a) => a.id);

// ------------------------------------------------------------------ what there is
{
  check(M.version === 2, 'the music data is round 35\'s');
  const four = REGIONS.every((r) => M.regions[r] && ['explore', 'town', 'danger', 'combat'].every((k) => M.themes[M.regions[r][k]]));
  check(four, `each of the ${REGIONS.length} regions has its own piece out in the land, in town, in danger and in a fight`);
  check(['menu', 'boss', 'boss_world', 'raid', 'shade', 'home', 'town', 'danger', 'combat', 'dungeon'].every((k) => M.themes[k]), 'the menu, bosses, the raid, the Shade, and the old names');
  const dens = Object.entries(D.dungeons).filter(([, d]) => !d.raid);
  check(dens.every(([id]) => M.themes[M.dungeons[id]]) && new Set(Object.values(M.dungeons)).size === 4, `each dungeon has its kind's piece (${[...new Set(Object.values(M.dungeons))].join(', ')})`);
  // the regions sound different: key, mode, time and tune
  const ex = REGIONS.map((r) => M.themes[r]);
  const sig = new Set(ex.map((t) => `${t.root}|${t.mode}|${t.meter}|${t.bpm}`));
  const tunes = new Set(ex.map((t) => t.layers.lead.melody.join('/')));
  check(sig.size === REGIONS.length && tunes.size === REGIONS.length, `no two regions alike (${sig.size} keys and times, ${tunes.size} tunes)`);
  check(ex.some((t) => t.meter === 6) && ex.some((t) => t.meter !== 6), `rolling 6/8 (${ex.filter((t) => t.meter === 6).length}) and 4/4`);
  const voices = new Set(ex.map((t) => t.layers.lead.voice));
  check(['whistle', 'fiddle', 'horn', 'choir'].every((v) => voices.has(v)), `the lead instruments: ${[...voices].join(', ')}`);
}

// ------------------------------------------------------------------ the written tunes and the patterns
{
  const off = [], over = [], range = [];
  for (const [id, th] of Object.entries(M.themes)) {
    const S = MU.stepsOf(th), n = th.chords.length;
    for (const key of ['lead', 'lead2']) {
      const L = th.layers[key];
      if (!L || !L.melody) continue;
      for (const nt of MU.melodyNotes(th, L)) {
        if (nt.at + nt.len > S + 1e-9) over.push(`${id} ${key} bar ${nt.bar + 1}`);
        if (nt.at !== 0 && nt.at !== S / 2) continue;
        const tones = MU.chordSteps(th.chords[nt.bar % n]).slice(0, 3).map((x) => ((x % 7) + 7) % 7);
        if (!tones.includes(((nt.step % 7) + 7) % 7)) off.push(`${id} bar ${nt.bar + 1}`);
      }
    }
    for (const [k, L] of Object.entries(th.layers)) {
      const pats = [].concat(L.pattern || [], L.patterns || []);
      for (const p of pats) if (p.length !== S) over.push(`${id} ${k} pattern ${p.length}/${S}`);
      if (L.bars && L.bars.length !== n) over.push(`${id} ${k} bars ${L.bars.length}/${n}`);
      if (k === 'drums') for (const d of ['kick', 'snare', 'hat', 'tom', 'taiko', 'timp', 'frame', 'shaker']) if (L[d] && L[d].length !== S) over.push(`${id} drums ${d} ${L[d].length}/${S}`);
    }
    for (let b = 0; b < n; b++) for (const x of MU.barNotes(th, b, 0)) if (x.midi !== undefined && (x.layer !== 'drums' && (x.midi < 36 || x.midi > 100))) range.push(`${id} ${x.layer} ${x.midi}`);
  }
  check(!off.length, `every written tune lands on its chord on the strong beats (${off.slice(0, 4).join('; ') || 'all'})`);
  check(!over.length, `every pattern, drum line and bar mask fits its bars (${over.slice(0, 4).join('; ') || 'all'})`);
  check(!range.length, `every note in a playable range (${range.slice(0, 4).join('; ') || 'all'})`);
  // a made-up tune in 6/8 sits on the chords too
  const th = M.themes.drowned_coast_combat, S = MU.stepsOf(th);
  const t = MU.tune(th, 3, th.layers.lead);
  const bad = t.filter((nt) => (nt.at === 0 || nt.at === S / 2) && !MU.chordSteps(th.chords[nt.bar]).slice(0, 3).map((x) => ((x % 7) + 7) % 7).concat([0]).includes(((nt.step % 7) + 7) % 7));
  check(S === 12 && t.length > 10 && !bad.length, `a made-up tune in 6/8 (the Drowned Coast's fight): ${t.length} notes, all on the chords where it counts`);
  // a bar of a fight: driving low strings, brass, the great drum and snare
  const bar = MU.barNotes(M.themes.dig_country_combat, 3, 0);
  const has = (k) => bar.some((x) => x.layer === k || x.drum === k);
  check(['ostinato', 'strings', 'taiko', 'snare', 'swell'].every(has) && M.themes.dig_country_combat.stinger, 'a fight: low strings driving, strings, taiko and snare, a cymbal swelling, a hit as it starts');
  const tb = MU.barNotes(M.themes.drowned_coast_town, 0, 0);
  check(tb.some((x) => x.voice === 'fiddle') && tb.some((x) => x.drum === 'frame'), 'the Drowned Coast\'s towns: its tune on the fiddle over a hand drum');
}

// ------------------------------------------------------------------ which piece where
{
  const pick = (s) => MU.pickTheme(Object.assign({ mode: 'play' }, s));
  check(pick({ area: 'reedmere', region: 'reedmere' }) === 'reedmere', 'Reedmere, out in the land: its own piece');
  check(pick({ region: 'reedmere', town: true }) === 'reedmere_town', '... in its towns: its town piece');
  check(pick({ region: 'reedmere', danger: true }) === 'reedmere_danger', '... in danger: its danger piece');
  check(pick({ region: 'reedmere', danger: true, fighting: true }) === 'reedmere_combat', '... in a fight: its fight');
  check(pick({ region: 'reedmere', town: true, danger: true }) === 'reedmere_town', 'a town is never danger');
  check(pick({ inDungeon: true, dungeon: 'slagborn_delve', region: 'greyspine' }) === 'dungeon_forge' && pick({ inDungeon: true, dungeon: 'buried_stair' }) === 'dungeon_crypt', 'a dungeon: its kind (a forge-mine, a crypt)');
  check(pick({ inDungeon: true, dungeon: 'slagborn_delve', region: 'greyspine', fighting: true }) === 'greyspine_combat', 'a fight in a dungeon: its region\'s fight');
  check(pick({ boss: true, bossTheme: 'boss_world' }) === 'boss_world' && pick({ boss: true, bossTheme: 'boss' }) === 'boss' && pick({ boss: true, shade: true }) === 'shade', 'bosses: a great beast, a dungeon\'s, the Shade');
  check(pick({ raid: true, inDungeon: true }) === 'raid' && MU.pickTheme({ mode: 'menu' }) === 'menu', 'the raid; the menu');
  check(pick({ area: 'nowhere' }) === 'home', 'somewhere with no piece of its own: the start\'s');
  // the director: a fight's music stays a few seconds; danger's a while; a town ends danger at once
  const dir = new MU.Director();
  let t = 0;
  dir.update({ mode: 'play', region: 'thornwood', area: 'thornwood' }, t);
  dir.update({ mode: 'play', region: 'thornwood', danger: true }, (t += 0.1));
  check(dir.theme === 'thornwood', 'danger waits a moment before it takes over (a step over a line does not flip it)');
  dir.update({ mode: 'play', region: 'thornwood', danger: true }, (t += 2));
  check(dir.theme === 'thornwood_danger', '... then it does');
  dir.update({ mode: 'play', region: 'thornwood' }, (t += 3));
  check(dir.theme === 'thornwood_danger', `out of danger, it lingers (${M.fade.danger_after} s)`);
  dir.update({ mode: 'play', region: 'thornwood' }, (t += 9)); dir.update({ mode: 'play', region: 'thornwood' }, (t += 2));
  check(dir.theme === 'thornwood', '... then the land\'s piece comes back');
  dir.update({ mode: 'play', region: 'thornwood', fighting: true }, (t += 0.1));
  check(dir.theme === 'thornwood_combat', 'a fight takes over at once');
  dir.update({ mode: 'play', region: 'thornwood' }, (t += 3));
  check(dir.theme === 'thornwood_combat', 'and stays a few seconds after');
  dir.update({ mode: 'play', region: 'thornwood', danger: true }, (t += 0.5));
  dir.update({ mode: 'play', region: 'thornwood', town: true }, (t += 7)); dir.update({ mode: 'play', region: 'thornwood', town: true }, (t += 2));
  check(dir.theme === 'thornwood_town', 'walking into a town ends danger\'s music');
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
