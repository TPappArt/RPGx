// RPGx Lab: the painted look (round 43; owner, 2026-12-22: "can we use a shader like this in the whole game ... make it
// light on the phone", then "lets use soft").
//
// Light breaks into brush strokes, edges catch violet on one side and sea green on the other, shadows lean violet. It lives
// in the shader every lit surface already uses: no extra pass over the picture. One small tile of strokes, drawn here at the
// start (no download), read ONCE per pixel; on the land it takes the place of the three reads of the detail textures.
//   tile: r,g: which way the paint is tilted; b: lighter or darker; a: dry bristles
//   RPGxPaint.u = [strength (0: off), -, size of the strokes on the land, on people and beasts]
// Defines a material can carry: RIM (people, beasts: their strokes are fixed to the body), NOEDGE (blades of grass).
(function () {
  const N = 512;
  function brushes() {
    const d = new Uint8Array(N * N * 4); for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 128; d[i + 3] = 0; }
    let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 1150; k++) {
      const big = 1 - k / 1150, L = 26 + 52 * big * R() + 14 * R(), W = 7 + 13 * big + 5 * R(), a = -0.75 + (R() - 0.5) * 1.5 + (R() < 0.2 ? 1.5 : 0), ca = Math.cos(a), sa = Math.sin(a);
      const cx = R() * N, cy = R() * N, tone = 128 + (R() - 0.5) * 170, ta = R() * 6.283, tx = Math.cos(ta) * 62, ty = Math.sin(ta) * 62, seed = R() * 50, bend = (R() - 0.5) * 0.012, E = Math.ceil(L + W), H = new Float32Array(Math.ceil(W) * 8 + 9), HM = H.length >> 1;
      for (let h = 0; h < H.length; h++) { const v = (h - HM) / 4; H[h] = Math.sin(v * 1.9 + seed) * 0.5 + Math.sin(v * 3.7 + seed * 2.3) * 0.5; }          // the bristles, along the stroke
      const EX = Math.ceil(Math.abs(ca) * L + Math.abs(sa) * W + 3), EY = Math.ceil(Math.abs(sa) * L + Math.abs(ca) * W + 3 + Math.abs(bend) * L * L);
      for (let y = -Math.min(E, EY); y <= Math.min(E, EY); y++) for (let x = -Math.min(E, EX); x <= Math.min(E, EX); x++) {
        const u = x * ca + y * sa, v = -x * sa + y * ca + bend * u * u, q = Math.abs(v) / W, e = Math.abs(u) / L; if (q >= 1 || e >= 1) continue;
        const hair = H[Math.round(v * 4) + HM];
        if (e > 0.8 + 0.18 * hair || q > 0.94) continue;                                               // ragged ends
        const i = (((cy + y) & (N - 1)) * N + ((cx + x) & (N - 1))) * 4, m = Math.min(1, (1 - q) * 5) * (u > 0 ? Math.min(1, (1 - e) * 3 + 0.3) : 1), side = v / W;
        const nr = 128 + tx - sa * side * 58 + hair * 7, ng = 128 + ty + ca * side * 58 + hair * 7, nb = tone + hair * 17 - side * 16, na = 128 + 110 * hair;
        d[i] += (nr - d[i]) * m; d[i + 1] += (ng - d[i + 1]) * m; d[i + 2] += (Math.max(0, Math.min(255, nb)) - d[i + 2]) * m; d[i + 3] += (na - d[i + 3]) * m;
      }
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    t.isTexture = false;                                         // (so that three.js shares it between materials instead of copying it)
    return t;
  }
  const u = new Float32Array([0, 0, 0.34, 1.0])                          // (three.js hands this very array to every material: change it, and all change)
    ;
  function patch() {
    const L = THREE.ShaderLib.physical;
    L.uniforms.uPaint = { value: u }; const t0 = performance.now(); L.uniforms.paintTile = { value: brushes() }; window.RPGxPaint.tileMs = Math.round(performance.now() - t0);
    L.vertexShader = 'uniform vec4 uPaint;\nvarying vec3 vPaint;\n' + L.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      #ifdef USE_SKINNING
        vPaint = position * uPaint.w;                            // (fixed to the body: the strokes move with it)
      #else
        { vec4 pw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            pw = instanceMatrix * pw;
          #endif
          vPaint = (modelMatrix * pw).xyz * uPaint.z; }
      #endif`);
    L.fragmentShader = 'uniform vec4 uPaint;\nuniform sampler2D paintTile;\nvarying vec3 vPaint;\nconst vec3 PLUM = vec3(0.299, 0.587, 0.114);\n' + L.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 pn = normalize(cross(dFdx(vPaint), dFdy(vPaint))), pa = abs(pn);
      vec4 ps = texture2D(paintTile, pa.y > max(pa.x, pa.z) ? vPaint.xz : pa.x > pa.z ? vPaint.zy : vPaint.xy);      // (one read: facets are flat, so each has one side to paint from)
      float pk = uPaint.x;
      vec3 pUp = (viewMatrix * vec4(0.03, 1.0, 0.02, 0.0)).xyz, pT = normalize(cross(pUp, normal) + vec3(1e-4)), pB = cross(normal, pT);
      #ifdef RIM
        float pTilt = 1.05; vec3 pLo = vec3(0.80, 0.80, 0.94), pHi = vec3(1.20, 1.13, 0.98);
      #elif defined(NOEDGE)
        float pTilt = 0.0; vec3 pLo = vec3(0.78, 0.84, 0.88), pHi = vec3(1.14, 1.10, 0.96);
      #else
        float pTilt = 0.95; vec3 pLo = vec3(0.64, 0.72, 0.92), pHi = vec3(1.20, 1.13, 0.96);
      #endif
      normal = normalize(normal + (pT * (ps.r - 0.5) + pB * (ps.g - 0.5)) * pTilt * pk);
      diffuseColor.rgb *= mix(vec3(1.0), mix(pLo, pHi, ps.b), pk);`)
      .replace('#ifdef RIM\n          vec3 rimV', `if (pk > 0.0) {
          float dl = dot(diffuseColor.rgb, PLUM) + 0.02, lit = dot(outgoingLight, PLUM) / dl;
          float px = lit * 3.0 + (ps.b - 0.5) * 0.9, pf = floor(px), pq = (pf + smoothstep(0.3, 0.7, px - pf)) / 3.0;      // light in a few tones, their edges broken by the strokes
          outgoingLight *= mix(1.0, clamp(pq / max(lit, 0.05), 0.62, 1.45), 0.7 * pk);
          float ol = dot(outgoingLight, PLUM);
          outgoingLight = mix(vec3(ol), outgoingLight, 1.0 + 0.12 * pk);
          outgoingLight += vec3(0.020, 0.010, 0.050) * (1.0 - smoothstep(0.0, 0.30, ol)) * pk;                            // violet in the shadows
          float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition))), pd = -vViewPosition.z;
          pd = length(vViewPosition);
          #ifdef RIM
            float pw = 1.0;
          #elif defined(NOEDGE)
            float pw = 0.0;
          #else
            float pw = (1.0 - smoothstep(0.45, 0.8, pa.y)) * (1.0 - smoothstep(12.0, 40.0, pd)) * 0.7;
          #endif
          float pe = smoothstep(0.66, 0.84, fr + (ps.b - 0.5) * 0.3) * pw * pk;                                           // coloured light round the edges: violet one side, sea green the other
          outgoingLight += mix(vec3(0.42, 0.22, 1.0), vec3(0.12, 0.85, 0.72), smoothstep(-0.35, 0.35, normal.x)) * pe * (0.20 + 0.45 * dl);
          outgoingLight += vec3(1.0, 0.96, 0.88) * smoothstep(0.55, 0.85, ps.a) * smoothstep(0.80, 0.92, fr + (ps.b - 0.5) * 0.3) * pw * 0.22 * pk;     // dry white at the very edge
        }
        #ifdef RIM
          vec3 rimV`);
    if (L.fragmentShader.indexOf('float pe =') < 0) throw new Error('paint: nothing to patch');
  }
  // The far mountains (unlit): broad strokes of lighter and darker, nothing else.
  function far(material) {
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uPaint = { value: u }; sh.uniforms.paintTile = THREE.ShaderLib.physical.uniforms.paintTile;
      sh.vertexShader = 'varying vec3 vPaint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPaint = position * 0.0075;');
      sh.fragmentShader = 'uniform vec4 uPaint;\nuniform sampler2D paintTile;\nvarying vec3 vPaint;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float ps = texture2D(paintTile, vec2(vPaint.x + vPaint.z, vPaint.y * 2.2)).b;
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.90, 0.92, 0.97), vec3(1.07, 1.05, 1.0), ps), uPaint.x);`);
    };
    material.customProgramCacheKey = () => 'far43';
    return material;
  }
  const SOFT = 0.6;
  window.RPGxPaint = { u, patch, far, SOFT, set: (on) => { u[0] = on ? SOFT : 0; } };
})();
