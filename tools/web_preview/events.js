// Round 33 (round 28's plan, which the owner said yes to; owner 2026-12-05: "continue"): region chapters and road
// events, the parts that need no 3D page (the page, app.js, draws them, spawns the foes and pays).
//
// - Chapters: each region's short list (combat_data.json "chapters"): the story here, half its quests, its dungeons, a
//   world boss, three territory chiefs, its waystone. status(chapter, ctx) says how far along it is; ctx gives
//   stage(questId), flag(name) (story flags: 'den:<id>', 'wboss:<id>', 'chief:<territory>', 'raid_done') and
//   stone(id) (touched).
// - RoadEvents: when the next one is due, and where on a road it happens (ahead of you, the way you are going). The
//   page asks tick(dt, ctx) every frame; it answers null, or {kind, x, z, dx, dz} for the page to start.
(function (root) {
  'use strict';
  const DATA = root.RPGX_COMBAT || require('./combat_data.json');
  const CH = DATA.chapters || [];
  const RE = DATA.road_events || null;
  const ROADS = ((DATA.world && DATA.world.frontier && DATA.world.frontier.roads) || []).map((r) => r.points || r);

  // ------------------------------------------------------------------ chapters
  const chapterOf = (area) => CH.find((c) => c.area === area) || null;
  function status(c, ctx) {
    const rows = [];
    const done = (q) => ctx.stage(q) === 'done';
    const row = (key, label, have, need, total) => rows.push({ key, label, have, need, total, done: have >= need });
    if (c.story.length) row('story', 'The story here', c.story.filter(done).length, c.story.length, c.story.length);
    if (c.quests.length) row('quests', 'Quests done', c.quests.filter(done).length, c.need_quests, c.quests.length);
    if (c.dungeons.length) row('dungeons', c.dungeons.length === 1 ? `${c.dungeons[0].name} cleared` : 'Dungeons cleared', c.dungeons.filter((d) => ctx.flag(d.flag)).length, c.dungeons.length, c.dungeons.length);
    if (c.bosses.length) row('bosses', 'A world boss felled', c.bosses.filter((b) => ctx.flag('wboss:' + b)).length, c.need_bosses, c.bosses.length);
    if (c.chiefs.length) row('chiefs', 'Territory chiefs felled', c.chiefs.filter((t) => ctx.flag('chief:' + t)).length, c.need_chiefs, c.chiefs.length);
    if (c.stones.length) row('stones', 'Its waystone touched', c.stones.filter((s) => ctx.stone(s)).length, c.stones.length, c.stones.length);
    return { rows, done: rows.every((r) => r.done), have: rows.filter((r) => r.done).length, of: rows.length };
  }

  // ------------------------------------------------------------------ road events
  // The nearest point on a road to (x, z): {x, z, d, road, seg, t} (seg: which piece of the road, t: how far along it).
  function nearestRoad(x, z) {
    let best = null;
    ROADS.forEach((pts, road) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
        if (!best || d < best.d) best = { x: px, z: pz, d, road, seg: i, t };
      }
    });
    return best;
  }
  // `dist` m along the road from a nearest point, in the direction closer to (fx, fz): {x, z, dx, dz} (dx, dz: the road's
  // way there), or null if the road ends first.
  function along(at, fx, fz, dist) {
    const pts = ROADS[at.road];
    const [ax, az] = pts[at.seg], [bx, bz] = pts[at.seg + 1];
    let dir = (bx - ax) * fx + (bz - az) * fz >= 0 ? 1 : -1;
    let x = at.x, z = at.z, i = dir > 0 ? at.seg + 1 : at.seg, left = dist, dx = 0, dz = 0;
    while (left > 0) {
      if (i < 0 || i >= pts.length) return null;
      const [nx, nz] = pts[i], L = Math.hypot(nx - x, nz - z);
      if (L > 1e-6) { dx = (nx - x) / L; dz = (nz - z) / L; }
      if (L >= left) return { x: x + dx * left, z: z + dz * left, dx, dz };
      left -= L; x = nx; z = nz; i += dir;
    }
    return { x, z, dx, dz };
  }
  // The kind of event that fits a region: weights, without a caravan where no bandits roam or a runner where no beasts
  // hunt (a rift fits anywhere).
  function kindFor(area, random) {
    const W = Object.assign({}, RE.weights);
    if (!RE.bandits[area]) W.caravan = 0;
    if (!(RE.beasts[area] || []).length) W.runner = 0;
    const sum = Object.values(W).reduce((a, b) => a + b, 0);
    let r = random() * sum;
    for (const [k, w] of Object.entries(W)) { if ((r -= w) <= 0 && w > 0) return k; }
    return 'rift';
  }

  class RoadEvents {
    constructor(random = Math.random) {
      this.random = random;
      this.wait = RE ? RE.first : Infinity;     // seconds to the next one
      this.on = true;                            // (the Lab can stop them)
      this.started = 0;
    }
    // Every frame. ctx: {x, z, fx, fz (the way you face), busy (a fight, a dungeon, building, travelling, a live event),
    // area(x, z) (a region id or null), townNear(x, z) (true in or by a town), ok(x, z) (dry, open land)}.
    tick(dt, ctx) {
      if (!RE || !this.on) return null;
      if (ctx.busy) return null;
      this.wait -= dt;
      if (this.wait > 0) return null;
      const ev = this.place(ctx);
      if (!ev) { this.wait = 20; return null; }                      // (no road near: look again in a while)
      this.wait = RE.every[0] + this.random() * (RE.every[1] - RE.every[0]);
      this.started++;
      return ev;
    }
    // Where (and what) the next one would be from here: on a road within near_road m, ahead of you along it.
    place(ctx, kind = null) {
      const at = nearestRoad(ctx.x, ctx.z);
      if (!at || at.d > RE.near_road) return null;
      const here = ctx.area(ctx.x, ctx.z);          // (in the region you are in: its level, not the next one's over a border)
      for (let k = 0; k < 6; k++) {
        const dist = RE.ahead[0] + this.random() * (RE.ahead[1] - RE.ahead[0]);
        // ahead of you first; then (a town or a border that way) behind you
        const sg = k < 3 ? 1 : -1;
        const s = along(at, sg * ctx.fx, sg * ctx.fz, dist) || along(at, -sg * ctx.fx, -sg * ctx.fz, dist);
        if (!s) continue;
        const area = ctx.area(s.x, s.z);
        if (!area || (here && area !== here) || ctx.townNear(s.x, s.z) || !ctx.ok(s.x, s.z)) continue;
        return { kind: kind || kindFor(area, this.random), area, x: s.x, z: s.z, dx: s.dx, dz: s.dz };
      }
      return null;
    }
  }

  const api = { chapterOf, status, nearestRoad, along, kindFor, RoadEvents, CHAPTERS: CH, RE };
  if (typeof module !== 'undefined') module.exports = api;
  root.RPGxEvents = api;
})(typeof window !== 'undefined' ? window : globalThis);
