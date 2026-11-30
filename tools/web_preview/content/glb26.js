// Round 26: read a GLB (glTF binary) of the owner's models: one mesh, positions, vertex colours, indices (Z up, metres).
// Gives triangles: [{v: [[x,y,z] x3] (converted to the Lab's Y up), c: [r, g, b] (0-255, sRGB)}].
'use strict';
const fs = require('fs');
function readGlb(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(file + ': not a GLB');
  let off = 12, json = null, bin = null;
  while (off < b.length) {
    const len = b.readUInt32LE(off), type = b.readUInt32LE(off + 4), data = b.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8')); else if (type === 0x004e4942) bin = data;
    off += 8 + len;
  }
  const acc = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], start = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], out = [];
    const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], stride = bv.byteStride || n * size;
    for (let k = 0; k < a.count; k++) {
      const row = [];
      for (let j = 0; j < n; j++) {
        const o = start + k * stride + j * size;
        let v = a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : bin.readUInt8(o);
        if (a.normalized) v = a.componentType === 5121 ? v / 255 : v / 65535;
        row.push(v);
      }
      out.push(n === 1 ? row[0] : row);
    }
    return out;
  };
  const tris = [];
  for (const mesh of json.meshes) for (const prim of mesh.primitives) {
    const P = acc(prim.attributes.POSITION), C = prim.attributes.COLOR_0 !== undefined ? acc(prim.attributes.COLOR_0) : null;
    const I = prim.indices !== undefined ? acc(prim.indices) : P.map((_, i) => i);
    for (let t = 0; t + 2 < I.length; t += 3) {
      const ids = [I[t], I[t + 1], I[t + 2]];
      // Z up to Y up, keeping the model's front (-Y in the file) toward the Lab's +Z
      const v = ids.map((i) => [P[i][0], P[i][2], -P[i][1]]);
      const c = C ? [0, 1, 2].map((j) => Math.round(255 * (C[ids[0]][j] + C[ids[1]][j] + C[ids[2]][j]) / 3)) : [180, 180, 180];
      tris.push({ v, c });
    }
  }
  return tris;
}
module.exports = { readGlb };
