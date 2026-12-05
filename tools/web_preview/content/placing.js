// Helpers for content scripts that put things in the Frontier (round 33, from content/r32.js's own): the land
// (frontier.js), the built parts' colliders, the roads, the towns' flattened grounds.
//   const P = require('./placing.js')(D, WORLD);   P.dry(x, z), P.nearBox(x, z, r), P.roadDist(x, z), P.padOf(place) ...
'use strict';
const path = require('path');
const HERE = path.resolve(__dirname, '..');
const FR = require(path.join(HERE, 'frontier.js'));

const i16 = (b64) => { const u = Buffer.from(b64, 'base64'); return Array.from(new Int16Array(u.buffer, u.byteOffset, u.length >> 1)); };

module.exports = function placing(D, WORLD) {
  const W2 = D.world, F2 = W2.frontier;
  const land = new FR.Land(WORLD.frontier, F2, W2.nodes);
  const pads = F2.pads || [];
  // every built part's colliders: [x, z, half width, half depth, yaw]
  const boxes = [];
  for (const P of WORLD.frontier.parts) {
    if (!P.colliders) continue;
    const d = i16(P.colliders.d), o = P.colliders.o;
    for (let i = 0; i < d.length; i += 8) boxes.push([o[0] + d[i] / 100, o[2] + d[i + 2] / 100, d[i + 3] / 200, d[i + 5] / 200, (d[i + 6] / 100) * Math.PI / 180]);
  }
  const nearBox = (x, z, r) => boxes.some(([bx, bz, hw, hd, yaw]) => {
    if (Math.abs(x - bx) > hw + hd + r + 1 || Math.abs(z - bz) > hw + hd + r + 1) return false;
    const c = Math.cos(yaw), s = Math.sin(yaw), lx = (x - bx) * c - (z - bz) * s, lz = (x - bx) * s + (z - bz) * c;
    return Math.abs(lx) < hw + r && Math.abs(lz) < hd + r;
  });
  const roadSegs = [];
  for (const r of F2.roads || []) { const pts = r.points || r; for (let i = 0; i + 1 < pts.length; i++) roadSegs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]); }
  const segDist = (x, z, [ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  };
  const roadDist = (x, z) => roadSegs.reduce((m, sg) => Math.min(m, segDist(x, z, sg)), Infinity);
  const dry = (x, z) => land.inside(x, z) && land.waterAt(x, z) === null && !land.deepSea(x, z);
  const padOf = (pl) => pads.find((p) => Math.hypot(p[0] - pl.pos[0], p[1] - pl.pos[1]) < 3) || null;
  // a clear straight walk from a to b (nothing built in the way, `r` m either side)
  const clearLine = (ax, az, bx, bz, r = 0.45) => {
    const L = Math.hypot(bx - ax, bz - az);
    for (let u = 0.6; u < L - 0.4; u += 0.4) if (nearBox(ax + (bx - ax) * u / L, az + (bz - az) * u / L, r)) return false;
    return true;
  };
  return { land, pads, boxes, nearBox, roadSegs, segDist, roadDist, dry, padOf, clearLine, i16 };
};
