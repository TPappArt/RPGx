// Test for round 30 (owner, 2026-12-01: "show on map cities, travel stones, dungeons and quests you already took, and
// where to go. put fog of war on the map, just let it peak through the map a bit without any points. water bodies have a
// shore deep whater inaccessible. Add ruins poking out here and there in the water bodies"):
//   - the water: a shallow shore you can wade, deep water further out you can't; nothing you need is in deep water, and
//     everything you need can still be walked to from the dig camp; ruins stand out of the water;
//   - the fog of war: the atlas sees round you as you go, keeps it in the save, and an older save sees round what it found.
// Run: node tools/web_preview/tests/round30.js   (prints PASS or FAIL lines; exits 1 on a failure)
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));
const WD = require(path.join(HERE, 'world.js'));
const WORLD = require(path.join(HERE, 'data/world.json'));
const D = require(path.join(HERE, 'combat_data.json'));

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
const land = new FR.Land(WORLD.frontier, D.world.frontier || {}, []);

// ---- the water's depth
check(!!land.depth, 'the land has a depth for its water (content/water30.js)');
{
  // walk out from the shore of the big lake by Stillwater, and from the coast into the sea
  const probe = (x, z, dx, dz) => {
    let shallow = 0, deepAt = null;
    for (let s = 0; s < 400; s += 1) {
      const px = x + dx * s, pz = z + dz * s;
      if (land.waterAt(px, pz) === null) { if (shallow || deepAt !== null) break; continue; }
      if (land.deepSea(px, pz)) { deepAt = s; break; }
      shallow++;
    }
    return { shallow, deepAt };
  };
  // find shores: water corners next to dry corners, sea and lake
  const NX = land.nx + 1;
  const lake = Buffer.from(WORLD.frontier.terrain.lake, 'base64');
  let seaShores = 0, seaOk = 0, lakeShores = 0, lakeOk = 0, deepBottom = 0, deepN = 0;
  for (let j = 1; j < land.nz; j += 3) {
    for (let i = 1; i < land.nx; i += 3) {
      const k = j * NX + i;
      if (!lake[k] || Number.isNaN(land.wl[k])) continue;
      const dry = [k - 1, k + 1, k - NX, k + NX].find((kk) => Number.isNaN(land.wl[kk]));
      if (dry === undefined) continue;
      const di = (k % NX) - (dry % NX), dj = Math.floor(k / NX) - Math.floor(dry / NX);
      const x = land.x0 + (dry % NX) * land.cell, z = land.z0 + Math.floor(dry / NX) * land.cell;
      const r = probe(x, z, di, dj), sea = lake[k] === 255;
      if (sea) { seaShores++; if (r.shallow >= 6 && (r.deepAt === null || r.deepAt <= 60)) seaOk++; } else { lakeShores++; if (r.shallow >= 4) lakeOk++; }
    }
  }
  check(seaOk / seaShores > 0.9, `the sea has a wading shore before it gets deep (${seaOk} of ${seaShores} shores checked)`);
  check(lakeOk / lakeShores > 0.9, `the lakes have a wading shore too (${lakeOk} of ${lakeShores})`);
  for (let k = 0; k < land.depth.length; k++) {
    if (land.depth[k] <= FR.DEEP_AT) continue;
    deepN++;
    const x = land.x0 + (k % NX) * land.cell, z = land.z0 + Math.floor(k / NX) * land.cell;
    if (land.heightAt(x, z) < land.waterAt(x, z) - 2.5) deepBottom++;
  }
  check(deepN > 1000 && deepBottom / deepN > 0.6, `deep water is deep: the bottom drops well under the water (${deepBottom} of ${deepN} deep corners more than 2.5 m down)`);
  check(land.depthAt(0, 0) === 0 && !land.deepSea(0, 0), 'the dig camp is dry');
}
// ---- nothing you need is in deep water
{
  const W = D.world, bad = [];
  const look = (what, x, z) => { if (land.inside(x, z) && land.deepSea(x, z)) bad.push(`${what} (${Math.round(x)}, ${Math.round(z)})`); };
  for (const p of W.places) if (p.kind !== 'territory') look(p.id, p.pos[0], p.pos[1]);
  for (const p of W.places) if (p.mouth) look(p.id + ' (its way in)', p.mouth.enter[0], p.mouth.enter[2]);
  for (const c of W.camps) look(c.id, c.pos[0], c.pos[2]);
  for (const n of W.npcs) look(n.id, n.pos[0], n.pos[2]);
  for (const s of W.waystones) look(s.id, s.pos[0], s.pos[1]);
  for (const c of W.chests) look(c.id, c.pos[0], c.pos[2]);
  for (const s of Object.entries(W.quest_spots)) look(s[0], s[1].pos[0], s[1].pos[2]);
  for (const b of W.world_bosses) look(b.id, b.pos[0], b.pos[2]);
  for (const p of W.pockets) look(`a ${p.species} pocket`, p.pos[0], p.pos[2]);
  check(!bad.length, `no place, camp, person, waystone, chest, quest spot, boss or creature pocket is in deep water ${bad.length ? bad.slice(0, 4).join(', ') : ''}`);
}
// ---- and all of them can be walked to from the dig camp (on the land's grid, round deep water)
{
  const NX = land.nx + 1, N = NX * (land.nz + 1), walk = (k) => !(land.depth[k] > FR.DEEP_AT && !Number.isNaN(land.wl[k]));
  const seen = new Uint8Array(N), start = Math.round((0 - land.z0) / land.cell) * NX + Math.round((0 - land.x0) / land.cell), q = [start];
  seen[start] = 1;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % NX, j = Math.floor(k / NX);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a > land.nx || c > land.nz) continue;
      const kk = c * NX + a;
      if (!seen[kk] && walk(kk)) { seen[kk] = 1; q.push(kk); }
    }
  }
  const W = D.world, cut = [];
  const at = (x, z) => Math.round((z - land.z0) / land.cell) * NX + Math.round((x - land.x0) / land.cell);
  for (const p of W.places) if (p.kind !== 'territory' && land.inside(p.pos[0], p.pos[1]) && !seen[at(p.pos[0], p.pos[1])]) cut.push(p.id);
  for (const s of W.waystones) if (land.inside(s.pos[0], s.pos[1]) && !seen[at(s.pos[0], s.pos[1])]) cut.push(s.id);
  for (const n of W.npcs) if (land.inside(n.pos[0], n.pos[2]) && !seen[at(n.pos[0], n.pos[2])]) cut.push(n.id);
  check(!cut.length, `every place, waystone and person can be walked to from the dig camp ${cut.slice(0, 4).join(', ')}`);
}
// ---- ruins stand out of the water
{
  const ruins = WORLD.frontier.parts.filter((P) => P.id.startsWith('ruin30_'));
  const sea = ruins.filter((P) => Math.abs(land.waterAt(P.centre[0], P.centre[2]) - land.sea) < 0.01).length;
  check(ruins.length >= 30 && sea >= 10 && ruins.length - sea >= 10, `ruins stand in the water here and there (${ruins.length}: ${sea} in the sea, ${ruins.length - sea} in lakes)`);
  let out = 0, all = 0;
  for (const P of ruins) {
    for (const [shape, set] of Object.entries(P.instances)) {
      const top = { column: 3.02, column_broken: 1.112, arch: 6.214, ruin_tower: 4.928, ruin_wall: 2.707 }[shape];
      const d = Buffer.from(set.d, 'base64'), a = new Int16Array(d.buffer, d.byteOffset, d.length >> 1);
      for (let i = 0; i < a.length; i += 12) { all++; if (a[i + 1] / 100 + top * a[i + 7] / 100 > 0.2) out++; }
    }
  }
  check(out / all > 0.9, `and poke out of it (${out} of ${all} stones stand above the water)`);
  check(ruins.every((P) => land.deepSea(P.centre[0], P.centre[2])), 'each group stands in deep water, out of reach');
}

// ---- the fog of war
{
  check(!!WD.FOG && WD.FOG.nx * WD.FOG.nz > 5000, `the Frontier in ${WD.FOG.cell} m squares for the fog (${WD.FOG.nx} x ${WD.FOG.nz})`);
  const a = new WD.Atlas();
  const s0 = a.seenShare();
  check(a.seen(0, 0) && !a.seen(-1300, 0) && s0 < 0.05, `a new game sees round the dig camp only (${(s0 * 100).toFixed(1)}%)`);
  a.update({ x: -1300, z: 0 }, 1);
  check(a.seen(-1300, 0) && a.seen(-1300 + 100, 0) && !a.seen(-1300 + 300, 0), 'walking somewhere clears the fog round you (about 140 m), not further');
  const back = WD.Atlas.load(JSON.parse(JSON.stringify(a.save())));
  check(back.seen(-1300, 0) && Math.abs(back.seenShare() - a.seenShare()) < 1e-9, 'what you have seen is kept in the save');
  const old = WD.Atlas.load({ found: ['fr_tidemark', 'fr_brightwater'], stones: ['ws_dig_camp'], areas: [] });
  const td = D.world.places.find((p) => p.id === 'fr_tidemark'), bw = D.world.places.find((p) => p.id === 'fr_brightwater');
  check(old.seen(td.pos[0], td.pos[1]) && old.seen(bw.pos[0], bw.pos[1]) && !old.seen(1600, -1100), 'a save from before the fog sees round the places it had found');
  a.clearFog(true);
  check(a.seenShare() === 1, 'the Lab can clear it all');
  a.clearFog(false);
  check(a.seenShare() < 0.05 && a.seen(0, 0), '... and bring it back');
}

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log('\nall passed');
