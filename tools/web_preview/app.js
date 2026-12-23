// RPGx Lab: renders the simulation (sim.js + combat.js) with three.js and wires up
// keyboard/mouse, touch and gamepad. Built into one page by build.py.
(function () {
  'use strict';
  const S = window.RPGxSim;
  const C = window.RPGxCombat;
  const WL = window.RPGxWildlife;          // wild creatures (wildlife.js)
  const INV = window.RPGxInventory;       // bag, loot, chests, trader (inventory.js)
  const DR = window.RPGxDress;            // what is worn over it (dress.js, round 42)
  const AR = window.RPGxArmour;           // armour shells on the bodies (armour.js)
  const CA = window.RPGxCreatureAnim;     // creature poses (creature_anim.js)
  const IC = window.RPGxIcons;            // drawn item icons (icons.js)
  const SV = window.RPGxSaves;            // save slots and settings (saves.js)
  const QL = window.RPGxQuests;           // quests (quests.js)
  const PR = window.RPGxProgress;         // levels, experience, stats (progression.js)
  const TL = window.RPGxTalents;          // talent trees: Melee, Ranged, Magic (talents.js, 2026-10-26)
  const DN = window.RPGxDungeon;          // the dungeons (dungeon.js)
  const WD = window.RPGxWorld;            // the four areas: places, camps, finding and tracking (world.js)
  const BU = window.RPGxBuild;            // round 16: gathering and building (build.js)
  const FR = window.RPGxFrontier;         // round 17: the Frontier, the continent as land (frontier.js)
  const STY = window.RPGxStory;           // round 14: barks and small story scenes (story.js)
  const EVT = window.RPGxEvents;          // round 33: region chapters and road events (events.js)
  const TR = window.RPGxTrials;           // round 36: Rift Trials and the new quest kinds (trials.js)
  const MU = window.RPGxMusic;            // round 14: the music (music.js)
  const CD = C.DATA;
  const V = S.V;
  const STEP = 1 / 60;
  const MOUSE_SENSITIVITY = 0.0025;   // camera_rig.gd
  const DRAG_SENSITIVITY = 0.005;
  const TOUCH_SENSITIVITY = 0.006;    // touch_controls.gd
  const STICK_SPEED = 3.0;            // camera_rig.gd stick_speed
  const STORE_KEY = 'rpgx-movement-lab-tuning';
  const SOUND_KEY = 'rpgx-lab-sound';
  const SEEN_KEY = 'rpgx-lab-seen';
  const $ = (id) => document.getElementById(id);
  const ROMAN = ['', 'I', 'II', 'III'];   // save slot numbers

  let started = false;

  function loadStored() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
  }
  function store(values) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(values)); } catch (e) { /* storage unavailable */ }
  }
  // Sound settings: on/off and a volume (0-1) for each group. Older pages stored 'on' or 'off'.
  const SOUND_DEFAULTS = { on: true, master: 0.8, world: 0.7, creatures: 0.8, effects: 0.8, music: 0.55, voice: 0.85 };
  function loadSound() {
    let v = null;
    try { v = localStorage.getItem(SOUND_KEY); } catch (e) { /* storage unavailable */ }
    const out = Object.assign({}, SOUND_DEFAULTS);
    if (v === 'off') out.on = false;
    else if (v && v[0] === '{') {
      try {
        const o = JSON.parse(v);
        for (const k of Object.keys(SOUND_DEFAULTS)) if (typeof o[k] === typeof SOUND_DEFAULTS[k]) out[k] = o[k];
      } catch (e) { /* keep the defaults */ }
    }
    return out;
  }
  function storeSound(v) {
    try { localStorage.setItem(SOUND_KEY, JSON.stringify(v)); } catch (e) { /* storage unavailable */ }
  }
  function firstVisit() {
    try {
      if (localStorage.getItem(SEEN_KEY)) return false;
      localStorage.setItem(SEEN_KEY, '1');
    } catch (e) { /* storage unavailable: treat as seen */ return false; }
    return true;
  }
  function clearStore() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* storage unavailable */ }
  }

  function start(saved) {
    if (started) return;
    started = true;
    saved = saved || {};
    // Save slots and the settings shared by all of them (saves.js). A game from before the slots
    // existed moves into slot 1 the first time.
    const saves = new SV.Saves();
    saves.migrate();
    const settings = saves.settings();
    // 'title' (main menu over the world), 'create' (a new character) or 'play'. The world only
    // moves while you play; the slot you play in saves itself (see "save slots and the main menu").
    let mode = 'title', activeSlot = 0, creatingSlot = 0, played = 0, autosaveIn = 20;
    const app = $('app');
    // Round 39 (owner, 2026-12-13: "i never use the lab, you can take it out"): the Lab's tools (the menu's Weapons,
    // Travel and Tune, keys L, V, T) show only with #test or #lab in the address: the automated checks use them.
    const LAB = /(^|[#&])(test|lab)\b/.test(location.hash) && !/(^|[#&])nolab\b/.test(location.hash);     // (#test&nolab: a check of what you see)
    app.classList.toggle('no-lab', !LAB);
    const canvas = $('view');
    // the page never scrolls (a focused control out of view must not shift the whole game)
    app.addEventListener('scroll', () => { app.scrollTop = 0; app.scrollLeft = 0; });
    if (typeof THREE === 'undefined') {
      $('loading-status').textContent = 'The 3D library did not load. Check your connection and reload.';
      return;
    }

    // ---------------------------------------------------------------- renderer & scene
    let renderer;
    // Round 25 (owner, 2026-11-30: "the phone gets very hot"): how hard the game works the device. A phone starts on the
    // battery saver: 30 frames a second, fewer pixels, no smoothing of edges, a smaller shadow map. Smooth: 60 frames a
    // second (the computer's default; no more than that, even on a 120 or 144 Hz screen). Most: as many as the screen
    // shows. Settings → Game → Power. (Smoothing edges only changes when the game next opens.)
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const POWER = {
      saver: { fps: 30, pixel: coarse ? 1.15 : 1.25, shadow: 1024, name: 'Battery saver', text: '30 frames a second, fewer pixels: cooler and longer on battery.' },
      smooth: { fps: 60, pixel: coarse ? 1.5 : 2, shadow: coarse ? 1024 : 2048, name: 'Smooth', text: '60 frames a second.' },
      most: { fps: 0, pixel: coarse ? 1.75 : 2, shadow: 2048, name: 'Most', text: 'As many frames as the screen shows, full detail: the hottest.' },
    };
    let power = POWER[settings.power] ? settings.power : (coarse ? 'saver' : 'smooth');
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: !(coarse && power === 'saver'), powerPreference: coarse ? 'default' : 'high-performance' });
    } catch (e) {
      $('loading-status').textContent = 'This browser could not start WebGL, so the 3D view is unavailable.';
      return;
    }
    // Adaptive resolution: when the frame rate stays low the view draws fewer pixels (down to 72%),
    // and goes back up when it has been smooth for a while (adaptResolution, in frame()).
    let PIXEL_BASE = Math.min(window.devicePixelRatio || 1, POWER[power].pixel);
    let PIXEL_STEPS = [1, 0.85, 0.72].map((k) => PIXEL_BASE * k);
    let pixelLevel = 0;
    renderer.setPixelRatio(PIXEL_STEPS[0]);
    renderer.shadowMap.enabled = true;
    // Phones and tablets: the plain filtered shadows (about half the shadow lookups of the soft ones).
    renderer.shadowMap.type = coarse ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    // Round 42 (owner, 2026-12-22: "Build a better looking world and characters. we still need to look low poly"): every
    // lit surface gets one last touch in its shader, so it costs no extra pass on a phone:
    //   - the haze is a little warm toward the sun and cool away from it, and keeps near things clear for longer;
    //   - a light grade: richer colours, shadows lifted toward blue instead of black;
    //   - people and creatures (RIM) carry a thin edge of sky light, so they stand out from the land.
    {
      const L = THREE.ShaderLib.physical;
      L.fragmentShader = L.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
        #ifdef RIM
          vec3 rimV = normalize(vViewPosition);
          float rimK = pow(1.0 - saturate(dot(normal, rimV)), 2.6);
          float rimUp = 0.45 + 0.55 * saturate(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) + 0.35);
          outgoingLight += (diffuseColor.rgb * 0.9 + vec3(0.10, 0.12, 0.15)) * rimK * rimUp * 0.75;
        #endif
        gl_FragColor = vec4( outgoingLight, diffuseColor.a );`).replace('#include <fog_fragment>', `
        {
          float gl = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 gc = mix(vec3(gl), gl_FragColor.rgb, 1.16);
          float gs = 1.0 - gl;
          gc += vec3(0.012, 0.022, 0.055) * gs * gs * gs;
          gl_FragColor.rgb = clamp(gc, 0.0, 1.0);
        }
        #ifdef USE_FOG
          #ifndef FOG_EXP2
          float fogFactor = pow(smoothstep(fogNear, fogFar, fogDepth), 1.25);
          vec3 fogTone = fogColor;
          #if NUM_DIR_LIGHTS > 0
            float sunward = dot(-normalize(vViewPosition), directionalLights[0].direction);
            fogTone *= mix(vec3(0.93, 0.98, 1.05), vec3(1.05, 1.0, 0.92), smoothstep(-0.5, 0.9, sunward));
            fogTone = mix(fogTone, fogColor, fogFactor);           // (all the way out: the horizon's own colour)
          #endif
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTone, fogFactor);
          #endif
        #endif`);
    }
    window.RPGxPaint.patch();                                 // (round 43: the painted look, paint.js; Settings → Game → Picture)
    window.RPGxPaint.set(settings.painted);
    const scene = new THREE.Scene();
    const srgb = (c) => new THREE.Color(c[0], c[1], c[2]).convertSRGBToLinear();
    // Round 8: the land reaches ~370 m out and the distant mountains ~970 m, so the far plane is far.
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1600);

    // Sky: vertical gradient sphere. Lighting, sky and fog are mirrored in
    // tools/asset_gen/preview_env.py (LIGHT), which renders the environment for checking.
    const HORIZON = ENV.horizon;                 // sRGB, shared with the baked distant hills
    const skyTop = srgb([0.33, 0.53, 0.82]);
    const skyHorizon = srgb(HORIZON);
    // three.js mixes fog in after converting to screen colours, so the fog colour is given as
    // screen (sRGB) values: far things then fade into exactly the horizon colour.
    scene.fog = new THREE.Fog(new THREE.Color(HORIZON[0], HORIZON[1], HORIZON[2]), 40, 190);
    const SKY_R = 1500;                          // beyond the distant mountains (~970 m, seen from anywhere), inside the far plane
    const skyGeo = new THREE.SphereGeometry(SKY_R, 48, 24);
    const skyColors = [];
    const skyPos = skyGeo.attributes.position;
    for (let i = 0; i < skyPos.count; i++) {
      const t = Math.max(0, skyPos.getY(i) / SKY_R);
      const c = skyHorizon.clone().lerp(skyTop, Math.pow(t, 0.6));
      skyColors.push(c.r, c.g, c.b);
    }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyColors, 3));
    const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false,
    }));
    sky.renderOrder = -1;
    scene.add(sky);
    // Round 17c (owner, 2026-11-01: "give us a nice painted skybox"): a painted picture of the whole sky on the
    // same sphere (tools/asset_gen/skypaint.py: its pixels are the sphere's own directions). Below the horizon it
    // is the fog's colour, as the gradient was. The plain gradient stays for a Lab tools switch, and if it can't load.
    const plainSky = sky.material;
    let paintedSky = null;
    function skyPainted(on) { sky.material = on && paintedSky ? paintedSky : plainSky; }
    function skyIsPainted() { return !!paintedSky && sky.material === paintedSky; }
    if (typeof WORLD !== 'undefined' && WORLD.sky && THREE.TextureLoader) {
      new THREE.TextureLoader().load(WORLD.sky, (tex) => {
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 4;
        paintedSky = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
        skyPainted(true);
      });
    }

    // Golden late-afternoon light after the concept art (cool sky light, warm low sun, long shadows).
    const hemi = new THREE.HemisphereLight(srgb([0.66, 0.77, 0.97]), srgb([0.56, 0.52, 0.42]), 1.12);     // (round 42: more sky light: the shadows are blue, not black)
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(srgb([1.0, 0.85, 0.62]), 2.0);
    // Lower than the Godot sun (about 38 degrees up), from the same side.
    const SUN_OFFSET = new THREE.Vector3(12.65, 17.0, 18.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(POWER[power].shadow, POWER[power].shadow);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);
    scene.add(sun.target);

    // Round 10 texture pass: small tileable grey textures (tools/asset_gen/textures.py), tiled over the
    // ground, rocks, trees and buildings on top of their colours (2 x the texture: mid-grey changes
    // nothing). Every triangle names its texture (detailLayer, materials.py). A texture array needs
    // WebGL2; without it the colours stay plain.
    const DETAIL_UNIFORMS = { map: { value: null }, scale: { value: [] }, strength: { value: [] }, on: false };
    if (typeof DETAIL !== 'undefined' && DETAIL && renderer.capabilities && renderer.capabilities.isWebGL2) {
      DETAIL_UNIFORMS.on = true;
      DETAIL_UNIFORMS.scale.value = DETAIL.scale.map((s) => 1 / s);
      // (round 42: the textures were as loud as the shapes: a hint of them now, the facets and colours do the work)
      const QUIET = { grass: 0.16, dirt: 0.26, sand: 0.18, rock: 0.38, cobble: 0.45, masonry: 0.42, planks: 0.38, bark: 0.4, thatch: 0.42, plaster: 0.16, leaves: 0.14, cloth: 0.2 };
      DETAIL_UNIFORMS.strength.value = DETAIL.layers.map((n, i) => (QUIET[n] !== undefined ? QUIET[n] : DETAIL.strength[i]));
      const img = new Image();
      img.onload = () => {
        const n = DETAIL.size, L = DETAIL.layers.length;
        const c = document.createElement('canvas');
        c.width = n; c.height = n * L;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const px = g.getImageData(0, 0, n, n * L).data, data = new Uint8Array(n * n * L);
        for (let i = 0; i < data.length; i++) data[i] = px[i * 4];
        const tex = new THREE.DataTexture2DArray(data, n, n, L);
        tex.format = THREE.RedFormat;
        tex.type = THREE.UnsignedByteType;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.unpackAlignment = 1;
        tex.needsUpdate = true;
        DETAIL_UNIFORMS.map.value = tex;
      };
      img.src = 'data:image/png;base64,' + DETAIL.png;
    }

    // ---------------------------------------------------------------- environment
    // Terrain, trees, rocks, ruins and props come from tools/asset_gen/environment.py
    // (env_data.json, embedded by build.py). Each prop shape is drawn with instancing and split
    // into 40 m chunks, so chunks off screen (or outside the sun's shadow area) are skipped.
    const SRGB_TO_LINEAR = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const c = i / 255;
      SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    function bytesOf(b64) {
      const text = atob(b64);
      const out = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
      return out;
    }
    function int16Of(b64) { const u = bytesOf(b64); return new Int16Array(u.buffer, 0, u.length >> 1); }
    // Flat-shaded triangles: 9 position numbers (metres) and 3 sRGB bytes per triangle.
    // `layers` (round 10): the texture of each triangle (one byte each; textures.py LAYERS).
    function facetGeometry(positions, colors, layers) {
      const n = positions.length / 9;
      const col = new Float32Array(n * 9);
      for (let t = 0; t < n; t++) {
        const r = SRGB_TO_LINEAR[colors[t * 3]], g = SRGB_TO_LINEAR[colors[t * 3 + 1]], b = SRGB_TO_LINEAR[colors[t * 3 + 2]];
        for (let v = 0; v < 3; v++) { col[t * 9 + v * 3] = r; col[t * 9 + v * 3 + 1] = g; col[t * 9 + v * 3 + 2] = b; }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (layers) {
        const lay = new Uint8Array(n * 3);
        for (let t = 0; t < n; t++) lay[t * 3] = lay[t * 3 + 1] = lay[t * 3 + 2] = layers[t] || 0;
        geo.setAttribute('detailLayer', new THREE.BufferAttribute(lay, 1));
      }
      geo.computeVertexNormals();
      return geo;
    }
    // The texture pass in a material's shaders (round 10): world-space position to the fragment
    // shader; there the facet's own normal (from the screen derivatives: these are flat facets)
    // weighs three projections of its texture, which darkens or lightens its colour.
    const DETAIL_ON = typeof DETAIL_UNIFORMS !== 'undefined' && DETAIL_UNIFORMS.on;
    function withDetail(material, key) {
      if (!DETAIL_ON) return material;
      const before = material.onBeforeCompile, oldKey = material.customProgramCacheKey;
      material.onBeforeCompile = (shader, r) => {
        if (before) before(shader, r);
        shader.uniforms.detailMap = DETAIL_UNIFORMS.map;
        shader.uniforms.detailScale = DETAIL_UNIFORMS.scale;
        shader.uniforms.detailStrength = DETAIL_UNIFORMS.strength;
        shader.vertexShader = 'attribute float detailLayer;\nvarying float vDetailLayer;\nvarying vec3 vDetailPos;\n' +
          shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          vDetailLayer = detailLayer;
          vec4 dwp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            dwp = instanceMatrix * dwp;
          #endif
          vDetailPos = (modelMatrix * dwp).xyz;`);
        const L = DETAIL_UNIFORMS.strength.value.length;
        shader.fragmentShader = `uniform mediump sampler2DArray detailMap;
uniform float detailScale[${L}];
uniform float detailStrength[${L}];
varying float vDetailLayer;
varying vec3 vDetailPos;
` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          {
            int dl = int(vDetailLayer + 0.5);
            float ds = dl > 0 && dl < ${L} ? detailStrength[dl] : 0.0;
            if (ds > 0.0) {
              vec3 dn = normalize(cross(dFdx(vDetailPos), dFdy(vDetailPos)));
              vec3 dw = abs(dn); dw = dw * dw; dw = dw * dw; dw /= (dw.x + dw.y + dw.z);
              vec3 dp = vDetailPos * detailScale[dl];
              float dt = 0.5;
              if (uPaint.x <= 0.0) { dt = 0.0;                    // (round 43: painted, the strokes take the place of these three reads)
              if (dw.y > 0.02) dt += texture(detailMap, vec3(dp.xz, vDetailLayer)).r * dw.y;
              if (dw.x > 0.02) dt += texture(detailMap, vec3(dp.zy, vDetailLayer)).r * dw.x;
              if (dw.z > 0.02) dt += texture(detailMap, vec3(dp.xy, vDetailLayer)).r * dw.z; }
              diffuseColor.rgb *= mix(1.0, dt * 2.0, ds);
              // round 42: the ground in broad soft patches (sunny, mossy, dry); crowns light on top and deep below
              if (dl >= 1 && dl <= 3) {
                vec2 gp = vDetailPos.xz;
                float g1 = sin(gp.x * 0.11 + sin(gp.y * 0.07) * 1.7) * sin(gp.y * 0.13 + 1.3 + sin(gp.x * 0.05) * 1.4);
                float g2 = sin(gp.x * 0.43 + gp.y * 0.21) * sin(gp.y * 0.37 - gp.x * 0.17 + 0.8);
                float gv = g1 * 0.7 + g2 * 0.3;
                diffuseColor.rgb *= dl == 1 ? mix(vec3(0.56, 0.84, 0.78), vec3(0.86, 0.98, 0.84), gv * 0.5 + 0.5) : mix(vec3(0.90, 0.92, 0.96), vec3(1.09, 1.04, 0.96), gv * 0.5 + 0.5);
              } else if (dl == 11) {
                diffuseColor.rgb *= mix(vec3(0.70, 0.82, 0.86), vec3(1.20, 1.15, 0.90), clamp(abs(dn.y) * 0.75 + 0.2, 0.0, 1.0));
              }
            }
          }`);
      };
      material.customProgramCacheKey = () => (oldKey && oldKey !== THREE.Material.prototype.customProgramCacheKey ? oldKey.call(material) : '') + '+detail';
      return material;
    }
    const envMaterial = withDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true }));
    // Plants sway in the wind: the vertex shader bends each copy by its height above its base
    // (taller = more), with a slow gust that rolls across the land (Lab "faux atmospherics").
    const wind = { time: { value: 0 }, strength: { value: 1 } };
    function swaying(material) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.windTime = wind.time;
        shader.uniforms.windStrength = wind.strength;
        shader.vertexShader = 'uniform float windTime;\nuniform float windStrength;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec2 base = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          #endif
          #ifdef USE_INSTANCING
            float hgt = max(transformed.y, 0.0), size = 1.0;
          #else
            // merged copies (the hub's plants, see mergeInstances): base and size come per vertex
            vec2 base = swayBase.xz;
            float size = swayBase.w, hgt = max((transformed.y - swayBase.y) / size, 0.0);
          #endif
          float gust = 0.55 + 0.45 * sin(windTime * 0.35 + base.x * 0.045 + base.y * 0.03);
          float bend = windStrength * gust * hgt * hgt * 0.0042 * size;
          float wob = sin(windTime * 1.7 + base.x * 0.31 + base.y * 0.27 + hgt * 0.6);
          transformed.x += bend * (0.8 + 0.35 * wob);
          transformed.z += bend * 0.35 * cos(windTime * 1.3 + base.y * 0.2);`);
        shader.vertexShader = '#ifndef USE_INSTANCING\nattribute vec4 swayBase;\n#endif\n' + shader.vertexShader;
      };
      material.customProgramCacheKey = () => 'sway';
      return material;
    }
    const foliageMaterial = withDetail(swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true })));
    const isFoliage = (id) => id.startsWith('patch_') || id.startsWith('meadow');
    // The open land: each 40 m chunk of plants is drawn in 3D only near the camera; further away
    // its trees become their image-card twins and small plants are hidden (frame() switches them).
    // Each kind of plant (and of card) is ONE instanced mesh holding only the chunks shown now,
    // refilled when the camera crosses a chunk edge: a handful of draw calls instead of one per
    // chunk and kind (round 8 fix: ~400 draws of one to three copies each).
    const LOD = ENV.lod || { chunk: 40, near: 55 };
    const lodNear = coarse ? LOD.near * 0.75 : LOD.near;
    const lodSets = [];            // { mesh, twin, total, full (matrices), tint (colours), chunks }
    const lodChunks = [];          // every chunk of every set: { x0, z0, idx (copies), on, twin, set }
    const fireMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });     // flames: flicker in frame()
    const glyphMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });    // rune glow: slow pulse
    const envStats = { props: 0, placed: 0, terrain: 0, meshes: 0, cards: 0 };
    // Place copies of one shape: `set` is {k, d} from env_data.json (k 's' = x,y,z,yaw,scale in
    // cm/milliradians/thousandths; 'f' = x,y,z, 3 angles, 3 scales in cm and a tint).
    const CHUNK = 40;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    const p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), c3 = new THREE.Color(), corner = new THREE.Vector3();
    // One instanced mesh for the whole set. `lod` 'near' (plants) or 'twin' (their far cards): the
    // copies are kept per 40 m chunk and updateLod() puts the shown chunks' copies in the mesh.
    // `parent`/`off`: an area's copies are stored relative to its middle and drawn in a group placed there.
    function placeInstances(base, reach, set, material, castShadow, receiveShadow, lod, parent = scene, off = null) {
      // (round 32: whole copies only: a set whose numbers did not divide drew its last copy from garbage, a huge black
      // shape over a capital: owner, "there is a black dome on one of the capitals"; content/r32.js mends the data)
      const d = int16Of(set.d), stride = set.k === 's' ? 5 : 12, count = Math.floor(d.length / stride);
      const geo = new THREE.BufferGeometry();         // shares the shape's buffers
      for (const name of Object.keys(base.attributes)) geo.setAttribute(name, base.attributes[name]);
      const mesh = new THREE.InstancedMesh(geo, material, count);
      const box = new THREE.Box3();
      const chunks = lod ? new Map() : null;
      for (let i = 0; i < count; i++) {
        const o = i * stride;
        p3.set(d[o] / 100, d[o + 1] / 100, d[o + 2] / 100);
        if (stride === 5) {
          e.set(0, d[o + 3] / 1000, 0);
          s3.setScalar(d[o + 4] / 1000);
        } else {
          e.set(d[o + 3] / 1000, d[o + 4] / 1000, d[o + 5] / 1000);
          s3.set(d[o + 6] / 100, d[o + 7] / 100, d[o + 8] / 100);
          mesh.setColorAt(i, c3.setRGB(SRGB_TO_LINEAR[d[o + 9]], SRGB_TO_LINEAR[d[o + 10]], SRGB_TO_LINEAR[d[o + 11]]));
        }
        q.setFromEuler(e);
        mesh.setMatrixAt(i, m4.compose(p3, q, s3));
        const r = reach * Math.max(s3.x, s3.y, s3.z);
        box.expandByPoint(corner.set(p3.x - r, p3.y - r, p3.z - r));
        box.expandByPoint(corner.set(p3.x + r, p3.y + r, p3.z + r));
        if (chunks) {
          const key = Math.floor(p3.x / CHUNK) + ',' + Math.floor(p3.z / CHUNK);
          if (!chunks.has(key)) chunks.set(key, []);
          chunks.get(key).push(i);
        }
      }
      // Every copy gets a colour (white when the set has no tints). three.js r128 picks a material's
      // shader for the first mesh it draws and does not switch it between meshes with and without
      // instance colours: a tinted set drawn first made the next plain one crash every frame (round 8
      // bug: "Loading arena" stayed up and nobody was drawn), a plain one first dropped the tints.
      if (!mesh.instanceColor) { mesh.setColorAt(0, c3.setRGB(1, 1, 1)); mesh.instanceColor.array.fill(1); }
      // Culling uses the geometry's bounding sphere: make it cover the copies.
      geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      parent.add(mesh);
      envStats.meshes++;
      if (chunks) {
        const entry = { mesh, twin: lod === 'twin', total: count, chunks: [],
          full: mesh.instanceMatrix.array.slice(), tint: mesh.instanceColor.array.slice() };
        for (const [key, idx] of chunks) {
          const [cx, cz] = key.split(',').map(Number);
          const c = { x0: cx * CHUNK + (off ? off.x : 0), z0: cz * CHUNK + (off ? off.z : 0), idx, on: null, twin: entry.twin, set: entry };
          entry.chunks.push(c);
          lodChunks.push(c);
        }
        lodSets.push(entry);
        mesh.count = 0;                               // updateLod() fills it on the first frame
        mesh.visible = false;
      }
      return count;
    }
    // Put a set's shown chunks' copies at the front of its mesh and draw only those.
    function fillLod(s) {
      const m = s.mesh, A = m.instanceMatrix.array, C = m.instanceColor.array;
      let n = 0;
      for (const c of s.chunks) {
        if (!c.on) continue;
        for (const i of c.idx) {
          A.set(s.full.subarray(i * 16, i * 16 + 16), n * 16);
          C.set(s.tint.subarray(i * 3, i * 3 + 3), n * 3);
          n++;
        }
      }
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
    // The hub's scenery never changes, so its copies are baked into one mesh per 40 m chunk (and
    // per material and shadow setting): far fewer draw calls than one instanced mesh per shape.
    // Plants keep their sway: each vertex carries its copy's base and size (swayBase).
    const merged = new Map();          // key -> { material, cast, receive, sway, parts: [] }
    // (test_env.js builds the scene both ways and checks they match)
    const MERGE_HUB = typeof LAB_MERGE_HUB === 'undefined' ? true : LAB_MERGE_HUB;
    function mergeInstances(base, set, material, castShadow, receiveShadow, off = null) {
      const d = int16Of(set.d), stride = set.k === 's' ? 5 : 12, count = Math.floor(d.length / stride);
      const sway = material === foliageMaterial, ox = off ? off.x : 0, oz = off ? off.z : 0;
      for (let i = 0; i < count; i++) {
        const o = i * stride;
        const key = [Math.floor((d[o] / 100 + ox) / CHUNK), Math.floor((d[o + 2] / 100 + oz) / CHUNK), sway ? 'plants' : 'solid', castShadow, receiveShadow].join('|');
        if (!merged.has(key)) merged.set(key, { material, cast: castShadow, receive: receiveShadow, sway, parts: [], tris: 0 });
        const m = merged.get(key);
        m.parts.push({ base, d, o, stride, ox, oz });
        m.tris += base.attributes.position.count / 3;
      }
      return count;
    }
    function buildMerged() {
      for (const m of merged.values()) {
        const n = m.tris * 3;
        const pos = new Float32Array(n * 3), col = new Uint16Array(n * 3), sway = m.sway ? new Float32Array(n * 4) : null;
        const lay = new Uint8Array(n);                     // round 10: each copy keeps its triangles' textures
        let k = 0;
        for (const { base, d, o, stride, ox, oz } of m.parts) {
          p3.set(d[o] / 100 + ox, d[o + 1] / 100, d[o + 2] / 100 + oz);
          let tint = null;
          if (stride === 5) { e.set(0, d[o + 3] / 1000, 0); s3.setScalar(d[o + 4] / 1000); } else {
            e.set(d[o + 3] / 1000, d[o + 4] / 1000, d[o + 5] / 1000);
            s3.set(d[o + 6] / 100, d[o + 7] / 100, d[o + 8] / 100);
            tint = [SRGB_TO_LINEAR[d[o + 9]], SRGB_TO_LINEAR[d[o + 10]], SRGB_TO_LINEAR[d[o + 11]]];
          }
          const te = m4.compose(p3, q.setFromEuler(e), s3).elements;
          const bp = base.attributes.position.array, bc = base.attributes.color.array, size = Math.max(s3.x, s3.y, s3.z);
          const bl = base.attributes.detailLayer ? base.attributes.detailLayer.array : null;
          for (let i = 0; i < bp.length / 3; i++, k++) {
            const x = bp[i * 3], y = bp[i * 3 + 1], z = bp[i * 3 + 2];
            pos[k * 3] = te[0] * x + te[4] * y + te[8] * z + te[12];
            pos[k * 3 + 1] = te[1] * x + te[5] * y + te[9] * z + te[13];
            pos[k * 3 + 2] = te[2] * x + te[6] * y + te[10] * z + te[14];
            for (let c = 0; c < 3; c++) col[k * 3 + c] = Math.round(65535 * Math.min(1, bc[i * 3 + c] * (tint ? tint[c] : 1)));
            if (sway) { sway[k * 4] = p3.x; sway[k * 4 + 1] = p3.y; sway[k * 4 + 2] = p3.z; sway[k * 4 + 3] = size; }
            if (bl) lay[k] = bl[i];
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
        if (sway) geo.setAttribute('swayBase', new THREE.BufferAttribute(sway, 4));
        geo.setAttribute('detailLayer', new THREE.BufferAttribute(lay, 1));
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        if (m.sway && geo.boundingSphere) geo.boundingSphere.radius += 1;     // room for the sway
        const mesh = new THREE.Mesh(geo, m.material);
        mesh.castShadow = m.cast;
        mesh.receiveShadow = m.receive;
        scene.add(mesh);
        envStats.meshes++;
        envStats.merged = (envStats.merged || 0) + 1;
        envStats.mergedCopies = (envStats.mergedCopies || 0) + m.parts.length;
      }
      merged.clear();
    }
    // Round 25 (the phone gets hot): things that never move (the land's pieces, the parts, the areas) have their place
    // worked out once, not again every frame for each of the scene's two thousand objects.
    function freeze(o) {
      o.updateMatrixWorld(true);
      o.traverse((c) => { c.matrixAutoUpdate = false; c.matrixWorldNeedsUpdate = false; });
    }
    function reachOf(positions) {
      let reach = 0;
      for (let i = 0; i < positions.length; i += 3) reach = Math.max(reach, Math.hypot(positions[i], positions[i + 1], positions[i + 2]));
      return reach;
    }
    const waterMeshes = [];
    const walkGrounds = [];         // the walkable height grids (home land, each area), for sim.js Ground (collision)
    let backdropMesh = null;        // the distant hills (hidden in the cave)
    // Prop shapes: the few detail patches (tree, bushes, grass, rock merged into one shape),
    // the walls' stones and planks, and the props of the camp, yard, ruins, arena and the cave.
    const shapes = {};
    // Round 42: what makes a house look lived in, as boxes laid on its walls (it stands 5 x 6 m, its ridge along z, the
    // door at the +z end): a stone footing, framed windows with a warm light in them, shutters, flower boxes, a hood over
    // the door with its step, beams under the eaves, a ridge board and a chimney.
    function dressHouse(id) {
      if (id !== 'house_timber' && id !== 'house_stone') return null;
      const p = [], c = [], m = [], timber = id === 'house_timber', LAY = { stone: 6, wood: 7, flat: 0, leaf: 11 };
      let seed = timber ? 3 : 8, top = 0;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const box = (x, y, z, w, h, d, col, lay, tilt = 0) => {
        const v = [];
        for (const [a, b, e] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) v.push([x + a * w / 2, y + b * h / 2 + tilt * a * w / 2, z + e * d / 2]);
        top = Math.max(top, y + h / 2);
        for (const [a, b, e, f] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]]) {
          const k = 0.92 + 0.14 * rnd();
          for (const t of [[a, b, e], [a, e, f]]) { for (const i of t) p.push(...v[i]); c.push(...col.map((n) => Math.max(0, Math.min(255, Math.round(n * k))))); m.push(LAY[lay]); }
        }
      };
      const WOOD = [104, 72, 46], DARK = [78, 53, 35], STONE = [150, 143, 130], GLOW = [255, 205, 118], SHUT = timber ? [72, 112, 108] : [142, 74, 56];
      const E = timber ? 3.0 : 3.2;
      box(0, 0.16, 0, 5.24, 0.36, 6.24, STONE, 'stone');
      const windowX = (sx, z, box42) => {                       // on a long wall
        const X = sx * 2.56;
        box(X, 1.92, z, 0.05, 0.78, 0.78, GLOW, 'flat');
        for (const e of [-0.44, 0.44]) box(X + sx * 0.03, 1.92, z + e, 0.12, 0.98, 0.1, WOOD, 'wood');
        for (const e of [-0.44, 0.44]) box(X + sx * 0.03, 1.92 + e, z, 0.12, 0.1, 0.98, WOOD, 'wood');
        box(X + sx * 0.03, 1.92, z, 0.07, 0.8, 0.05, DARK, 'wood'); box(X + sx * 0.03, 1.92, z, 0.07, 0.05, 0.8, DARK, 'wood');
        for (const e of [-0.74, 0.74]) box(X + sx * 0.03, 1.92, z + e, 0.07, 0.92, 0.42, SHUT, 'wood');
        if (box42) {
          box(X + sx * 0.17, 1.34, z, 0.28, 0.2, 1.0, DARK, 'wood');
          for (let k = 0; k < 5; k++) { box(X + sx * 0.18, 1.5, z - 0.4 + k * 0.2, 0.18, 0.16, 0.16, [86, 128, 60], 'leaf'); if (k % 2 === 0) box(X + sx * 0.2, 1.61, z - 0.4 + k * 0.2, 0.11, 0.1, 0.11, k === 2 ? [240, 226, 210] : [214, 84, 74], 'flat'); }
        }
      };
      windowX(1, 0.9, true); windowX(-1, 0.9, timber); windowX(1, -1.5, !timber); windowX(-1, -1.5, false);
      // the door's end
      box(0, 0.1, 3.34, 1.5, 0.2, 0.7, STONE, 'stone');
      for (const e of [-0.68, 0.68]) box(e, 1.14, 3.1, 0.14, 2.28, 0.16, DARK, 'wood');
      box(0, 2.32, 3.1, 1.56, 0.16, 0.18, DARK, 'wood');
      box(-0.42, 2.62, 3.46, 0.95, 0.07, 0.86, WOOD, 'wood', 0.42); box(0.42, 2.62, 3.46, 0.95, 0.07, 0.86, WOOD, 'wood', -0.42);
      for (const e of [-0.72, 0.72]) box(e, 2.36, 3.4, 0.08, 0.1, 0.6, DARK, 'wood');
      box(0.98, 1.95, 3.14, 0.16, 0.26, 0.16, GLOW, 'flat'); box(0.98, 2.12, 3.14, 0.22, 0.06, 0.22, DARK, 'wood');
      // the roof: rafters' ends under the eaves, a ridge board, bargeboards
      for (let z = -2.9; z <= 2.95; z += 0.83) for (const e of [-1, 1]) box(e * 2.76, E - 0.09, z, 0.4, 0.11, 0.12, DARK, 'wood');
      box(0, 5.03, 0, 0.24, 0.14, 6.75, timber ? [132, 78, 52] : [66, 70, 78], 'wood');
      const run = 2.95, rise = 5.0 - (E - 0.05), sl = rise / run;
      for (const z of [-3.34, 3.34]) for (const e of [-1, 1]) box(e * run / 2, E - 0.05 + rise / 2 - 0.02, z, run + 0.06, 0.2, 0.08, WOOD, 'wood', -e * sl);
      if (timber) {
        box(-1.35, 4.75, -1.5, 0.74, 1.9, 0.74, STONE, 'stone'); box(-1.35, 5.72, -1.5, 0.9, 0.14, 0.9, [124, 117, 106], 'stone');
        box(0, 3.75, 3.33, 0.13, 1.5, 0.05, DARK, 'wood');
      }
      return { p, c, m, top };
    }
    const shapeOf = (id) => {
      if (shapes[id]) return shapes[id];
      const tpl = ENV.templates[id] || WORLD.kit[id];                 // round 8: the areas' and dungeons' extra shapes
      const raw = int16Of(tpl.p);
      const positions = new Float32Array(raw.length);
      for (let i = 0; i < raw.length; i++) positions[i] = raw[i] / 1000;
      let top = 0;
      for (let i = 1; i < positions.length; i += 3) top = Math.max(top, positions[i]);
      const more = tpl.m && dressHouse(id);                          // (round 42: houses with windows, shutters, a chimney...)
      if (more) {
        const P = new Float32Array(positions.length + more.p.length), C0 = bytesOf(tpl.c), M0 = bytesOf(tpl.m), C1 = new Uint8Array(C0.length + more.c.length), M1 = new Uint8Array(M0.length + more.m.length);
        P.set(positions); P.set(more.p, positions.length); C1.set(C0); C1.set(more.c, C0.length); M1.set(M0); M1.set(more.m, M0.length);
        shapes[id] = { tpl, geo: facetGeometry(P, C1, M1), reach: reachOf(P), tris: P.length / 9, top: Math.max(top, more.top) };
        return shapes[id];
      }
      shapes[id] = { tpl, geo: facetGeometry(positions, bytesOf(tpl.c), tpl.m ? bytesOf(tpl.m) : null), reach: reachOf(positions), tris: positions.length / 9, top };
      return shapes[id];
    };
    const materialOf = (id, tpl) => (tpl.glow === 'fire' ? fireMaterial : tpl.glow === 'glyph' ? glyphMaterial : isFoliage(id) ? foliageMaterial : envMaterial);
    // Copies of shapes: open-land patches (lod 'near') are drawn per 40 m chunk near the camera only;
    // the rest is merged into a few meshes (the hub's way) unless it glows.
    function placeSets(sets, lod, parent, off) {
      for (const [id, set] of Object.entries(sets)) {
        const { tpl, geo, reach, tris, top } = shapeOf(id);
        const material = materialOf(id, tpl);
        // knee-high plants (flowers, heather, lavender, mushrooms) cast no shadow: the shadow pass
        // costs as much as drawing them again, for shadows you would hardly see
        const cast = !!tpl.shadow && !(isFoliage(id) && top < 1.0);
        const count = lod || tpl.glow || !MERGE_HUB ? placeInstances(geo, reach, set, material, cast, !tpl.glow, lod, parent, off)
          : mergeInstances(geo, set, material, cast, true, off);
        envStats.props += tris * count;
        envStats.placed += count;
      }
    }
    // Distant trees: image cards of the same patches (two crossed quads, see-through edges).
    let cardMaterial = null;
    const cardGeos = {};
    function cardGeo(id) {
      if (cardGeos[id]) return cardGeos[id];
      if (!cardMaterial) {
        const tex = new THREE.TextureLoader().load(ENV.cards.atlas);
        tex.encoding = THREE.sRGBEncoding;
        cardMaterial = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false });
      }
      const it = ENV.cards.items[id];
      const x0 = it.x0, x1 = it.x0 + it.w, h = it.h;
      const qa = [[x0, 0, 0], [x1, 0, 0], [x1, h, 0], [x0, h, 0]];
      const qb = [[0, 0, -x0], [0, 0, -x1], [0, h, -x1], [0, h, -x0]];     // same quad turned 90 degrees
      const uv = [[it.u0, it.v0], [it.u1, it.v0], [it.u1, it.v1], [it.u0, it.v1]];
      const pos = [], uvs = [];
      for (const quad of [qa, qb]) {
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(quad[k][0], quad[k][1], quad[k][2]); uvs.push(uv[k][0], uv[k][1]); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      cardGeos[id] = { geo, reach: reachOf(pos) };
      return cardGeos[id];
    }
    function addWater(w) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(w.r, 28),
        new THREE.MeshStandardMaterial({ color: srgb([0.30, 0.44, 0.45]), roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.82 }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(w.x, w.y, w.z);
      disc.receiveShadow = true;
      disc.renderOrder = 1;
      scene.add(disc);
      waterMeshes.push(disc);
    }
    // A ground grid: two triangles per cell (black ones are holes: another grid draws that bit).
    function addGround(g) {
      const h = int16Of(g.h), col = bytesOf(g.c), nx = g.nx, gm = g.m ? bytesOf(g.m) : null;
      const pos = [], cols = [], lays = [];
      const vx = (i, j) => [g.x0 + i * g.cell, h[j * (nx + 1) + i] / 100, g.z0 + j * g.cell];
      let t = 0;
      for (let j = 0; j < g.nz; j++) {
        for (let i = 0; i < nx; i++) {
          const a = vx(i, j), b = vx(i + 1, j), cc = vx(i, j + 1), dd = vx(i + 1, j + 1);
          const pair = (i + j) % 2 === 0 ? [a, cc, dd, a, dd, b] : [a, cc, b, b, cc, dd];   // same as environment.py
          for (let k = 0; k < 2; k++, t++) {
            if (!col[t * 3] && !col[t * 3 + 1] && !col[t * 3 + 2]) continue;          // hole under the fine grid
            for (let v = 0; v < 3; v++) pos.push(pair[k * 3 + v][0], pair[k * 3 + v][1], pair[k * 3 + v][2]);
            cols.push(col[t * 3], col[t * 3 + 1], col[t * 3 + 2]);
            lays.push(gm ? gm[t] : 0);
          }
        }
      }
      if (g.walk) {
        const hm = new Float32Array(h.length);
        for (let i = 0; i < h.length; i++) hm[i] = h[i] / 100;
        walkGrounds.push({ x0: g.x0, z0: g.z0, cell: g.cell, nx: g.nx, nz: g.nz, h: hm });
      }
      const ground = new THREE.Mesh(facetGeometry(new Float32Array(pos), cols, lays), envMaterial);
      ground.receiveShadow = true;
      scene.add(ground);
      envStats.terrain += pos.length / 9;
      return ground;
    }
    function buildEnvironment() {
      placeSets(ENV.instances, null, scene, null);
      placeSets(ENV.wild || {}, 'near', scene, null);
      if (ENV.cards) {
        for (const id of Object.keys(ENV.cards.instances)) {
          const { geo, reach } = cardGeo(id);
          envStats.cards += placeInstances(geo, reach, ENV.cards.instances[id], cardMaterial, false, false);
          if (ENV.cards.twins && ENV.cards.twins[id]) envStats.cards += placeInstances(geo, reach, ENV.cards.twins[id], cardMaterial, false, false, 'twin');
        }
      }
      for (const w of ENV.water || []) addWater(w);
      // Ground: a fine flat grid over the play area and a coarse hilly one around it.
      for (const g of ENV.terrain) addGround(g);
      // Round 8: the four areas (make_world.py): ground, water, buildings and plants, each area's
      // copies in a group placed at its middle.
      for (const A of Object.values(WORLD.areas)) {
        const off = { x: A.centre[0], z: A.centre[2] };
        const group = new THREE.Group();
        group.position.set(off.x, 0, off.z);
        scene.add(group);
        placeSets(A.instances, null, group, off);
        placeSets(A.wild, 'near', group, off);
        for (const [id, set] of Object.entries(A.twins || {})) {
          if (!ENV.cards || !ENV.cards.items[id]) continue;
          const { geo, reach } = cardGeo(id);
          envStats.cards += placeInstances(geo, reach, set, cardMaterial, false, false, 'twin', group, off);
        }
        for (const w of A.water) addWater(w);
        addGround(A.terrain);
      }
      buildMerged();
      // Distant hills and mountains: unlit, no fog, colours already shaded and hazed.
      const bp = int16Of(ENV.backdrop.p);
      const bpos = new Float32Array(bp.length);
      const unit = ENV.backdrop.unit || 0.01;                   // decimetres: it reaches ~970 m out
      for (let i = 0; i < bp.length; i++) bpos[i] = bp[i] * unit;
      backdropMesh = new THREE.Mesh(facetGeometry(bpos, bytesOf(ENV.backdrop.c)),
        window.RPGxPaint.far(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));
      scene.add(backdropMesh);
    }
    buildEnvironment();
    // Collision boxes of an area or a dungeon (make_world.py): x, y, z, size x, y, z in cm from the
    // origin, yaw in hundredths of a degree, 1 if the camera stops at it.
    function blocksOf(c) {
      const d = int16Of(c.d), o = c.o, out = [];
      for (let i = 0; i < d.length; i += 8) {
        const spec = { pos: [o[0] + d[i] / 100, o[1] + d[i + 1] / 100, o[2] + d[i + 2] / 100], size: [d[i + 3] / 100, d[i + 4] / 100, d[i + 5] / 100] };
        if (d[i + 6]) spec.rot = [0, d[i + 6] / 100, 0];
        if (!d[i + 7]) spec.cam = false;
        out.push(spec);
      }
      // (round 25) tilted boxes (a castle keep's stone stairs): `t`, nine numbers each, the pitch (degrees x100) before the turn
      const t = c.t ? int16Of(c.t) : [];
      for (let i = 0; i < t.length; i += 9) {
        const spec = { pos: [o[0] + t[i] / 100, o[1] + t[i + 1] / 100, o[2] + t[i + 2] / 100], size: [t[i + 3] / 100, t[i + 4] / 100, t[i + 5] / 100],
          rot: [t[i + 6] / 100, t[i + 7] / 100, 0] };
        if (!t[i + 8]) spec.cam = false;
        out.push(spec);
      }
      return out;
    }
    const areaBlocks = [].concat(...Object.values(WORLD.areas).map((A) => blocksOf(A.colliders)));
    const dungeonBlocks = [].concat(...Object.values(WORLD.dungeons).map((G) => blocksOf(G.colliders)));
    // Show open-land chunks in 3D near the camera, their card twins further out (4 times a second).
    let lodAt = -1;
    function updateLod(t) {
      if (t - lodAt < 0.25) return;
      lodAt = t;
      const cx = camera.position.x, cz = camera.position.z;
      for (const s of lodSets) {
        let changed = false;
        for (const c of s.chunks) {
          const dx = Math.max(c.x0 - cx, 0, cx - (c.x0 + CHUNK)), dz = Math.max(c.z0 - cz, 0, cz - (c.z0 + CHUNK));
          const near = Math.hypot(dx, dz) < lodNear;
          const on = s.twin ? !near : near;
          if (on !== c.on) { c.on = on; changed = true; }
        }
        if (changed) fillLod(s);
      }
    }
    // ---------------------------------------------------------------- (end of the environment section)

    // Any block without an environment look (a new test piece) still shows as a dev checker box.
    function makeGridTexture() {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#ececec'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
      g.strokeStyle = '#c4c4c4'; g.lineWidth = 1;
      for (let p = 0; p <= 256; p += 32) {
        g.beginPath(); g.moveTo(p + 0.5, 0); g.lineTo(p + 0.5, 256); g.moveTo(0, p + 0.5); g.lineTo(256, p + 0.5); g.stroke();
      }
      g.strokeStyle = '#aaaaaa'; g.lineWidth = 2; g.strokeRect(1, 1, 254, 254);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      return tex;
    }
    for (const el of document.querySelectorAll('[data-ui]')) el.innerHTML = window.RPGxIcons.uiIcon(el.dataset.ui);       // (round 42)
    const grid = makeGridTexture();
    const blockMaterials = {};
    for (const spec of S.BLOCKS) {
      if (ENV.skinned.indexOf(spec.color) >= 0) continue;
      const [w, h, d] = spec.size;
      const geo = new THREE.BoxGeometry(w, h, d);
      // One checker repeat per 2 m on every face, like the Godot world-triplanar material.
      const uv = geo.attributes.uv;
      const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let f = 0; f < 6; f++) {
        for (let k = 0; k < 4; k++) {
          const i = f * 4 + k;
          uv.setXY(i, uv.getX(i) * faces[f][0] * 0.5, uv.getY(i) * faces[f][1] * 0.5);
        }
      }
      if (!blockMaterials[spec.color]) {
        blockMaterials[spec.color] = new THREE.MeshStandardMaterial({
          color: srgb(S.COLORS[spec.color]), map: grid, roughness: 0.9, metalness: 0,
        });
      }
      const mesh = new THREE.Mesh(geo, blockMaterials[spec.color]);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      if (spec.rot) {
        mesh.rotation.order = 'YXZ';
        mesh.rotation.set(spec.rot[0] * S.DEG, spec.rot[1] * S.DEG, spec.rot[2] * S.DEG);
      }
      mesh.castShadow = spec.color !== 'floor';
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // ---------------------------------------------------------------- characters
    // The owner's ten base bodies (Human, Brann, Veyli, Nymari, Keth; male and female), rigged by
    // tools/asset_gen/bases.py: a skinned mesh whose bones carry the same joint names the
    // animator (anim.js) drives. No armour for now. Weapons and the dummy still come from .glb.
    const geometryCache = new Map();
    function geometry(key, mmVertices) {
      if (!geometryCache.has(key)) {
        const positions = new Float32Array(mmVertices.length);
        for (let i = 0; i < mmVertices.length; i++) positions[i] = mmVertices[i] / 1000;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.computeVertexNormals();
        geometryCache.set(key, geo);
      }
      return geometryCache.get(key);
    }
    const materialCache = new Map();
    // m = [r, g, b] linear, metalness, roughness (weapons and the dummy).
    function material(owner, name, m) {
      const key = owner + '/' + name;
      if (!materialCache.has(key)) {
        const doubleSided = name.indexOf('Cloth') === 0 || name === 'Fur' || name === 'String';
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(m[0], m[1], m[2]), metalness: m[3], roughness: m[4], flatShading: true,
          side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
        });
        if (name === 'Gem' || name === 'Crystal') { mat.emissive = mat.color.clone(); mat.emissiveIntensity = 0.7; }
        materialCache.set(key, mat);
      }
      return materialCache.get(key);
    }
    function mesh(geo, mat) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }
    // One material for every body: colours are per facet (vertex colours). r128 needs skinning: true.
    const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, metalness: 0, skinning: true });
    bodyMaterial.defines.RIM = '';                        // (round 42)
    const toLinear = (c) => c.map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
    // Body geometry for one base, skin option and colour overrides ({material name: sRGB}).
    // `hide`: armour region codes whose triangles are left out (covered by armour).
    // Animated (skinned) meshes are culled with their rest pose's sphere made 2.5 times as big: that holds
    // every pose, a body lying flat too. (They used to be drawn always, shadows too: in a dungeon every
    // bandit of every chamber, ~50 extra draws.)
    function padSphere(geo, k = 2.5) {
      const p = geo.attributes.position.array;
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < p.length; i += 3) {
        x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]);
      }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
      let r = 0;
      for (let i = 0; i < p.length; i += 3) r = Math.max(r, Math.hypot(p[i] - cx, p[i + 1] - cy, p[i + 2] - cz));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.max(0.3, r) * k);
      return geo;
    }
    function bodyGeometry(baseId, skin, overrides, hide) {
      const key = baseId + '/' + skin + '/' + JSON.stringify(overrides || {}) + '/' + (hide || []).join(',');
      if (geometryCache.has(key)) return geometryCache.get(key);
      const b = MODEL.bases[baseId];
      const v = int16Of(b.v), sk = bytesOf(b.sk), sw = bytesOf(b.sw), m = bytesOf(b.m);
      const fb = bytesOf(b.f), f = new Uint16Array(fb.buffer, 0, fb.length >> 1);
      const skinRGB = b.skins[skin] || b.skins[0], baseSkin = b.skins[0];
      const rg = hide && hide.length ? bytesOf(b.rg) : null;
      const colours = b.mats.map((mt) => {
        let c = mt.c;
        if (overrides && overrides[mt.n]) c = overrides[mt.n];
        else if (mt.n.indexOf('skin') === 0) c = c.map((x, k) => Math.min(1, x * skinRGB[k] / Math.max(baseSkin[k], 1e-3)));
        // (round 42: eyes you can read from across a camp: bright whites, a clear iris)
        if (mt.n === 'eye_white') c = [0.93, 0.93, 0.88]; else if (mt.n === 'iris') c = c.map((x) => Math.min(1, x * 1.45 + 0.04));
        return toLinear(c);
      });
      // round 42: hair (and beards, manes) in clumps: every facet of it rises to a point, leaning down and back, so it
      // reads as cut locks and not as a cap
      const locks = [], hairy = b.mats.map((mt) => mt.n === 'hair');
      const keep = [];
      const HD = AR.decode(b), gloved = hide && hide.indexOf(4) >= 0;                   // (closed fists in place of the open hands: dress.js)
      for (let t = 0; t < f.length / 3; t++) if ((!rg || hide.indexOf(rg[t]) < 0) && !(AR.handVert(HD, f[t * 3]) && AR.handVert(HD, f[t * 3 + 1]) && AR.handVert(HD, f[t * 3 + 2]))) keep.push(t);
      const fist = gloved ? { pos: [], col: [], sk: [], sw: [] } : DR.fists(b, colours[b.mats.findIndex((mt) => mt.n.indexOf('skin') === 0)]);
      const P0 = (i) => [v[i * 3] / 1000, v[i * 3 + 1] / 1000, v[i * 3 + 2] / 1000];
      for (const t of keep) {
        if (!hairy[m[t]]) continue;
        const A = P0(f[t * 3]), B = P0(f[t * 3 + 1]), D = P0(f[t * 3 + 2]);
        const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
        const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], area = Math.hypot(...nn);
        if (area < 2.4e-4) continue;                               // (brows, lashes: as they are)
        const h1 = Math.abs(Math.sin(t * 91.7 + 1.3) * 43758.5453) % 1, h = Math.min(0.05, Math.sqrt(area) * (0.38 + 0.4 * h1));
        const tip = [0, 1, 2].map((k) => (A[k] + B[k] + D[k]) / 3 + nn[k] / area * h + (k === 1 ? -0.35 * h : k === 2 ? -0.3 * h : 0));
        locks.push({ t, tip, h1 });
      }
      const own = (keep.length + locks.length * 3) * 3, corners = own + fist.pos.length / 3, pos = new Float32Array(corners * 3), col = new Float32Array(corners * 3);
      const si = new Uint16Array(corners * 4), swt = new Float32Array(corners * 4);
      pos.set(fist.pos, own * 3); col.set(fist.col, own * 3); si.set(fist.sk, own * 4); swt.set(fist.sw, own * 4);
      locks.forEach(({ t, tip, h1 }, li) => {
        for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) {
          const o = (keep.length + li * 3 + e) * 3 + k, i = f[t * 3 + (k === 2 ? 0 : (e + k) % 3)], q0 = k === 2 ? tip : P0(i), c = colours[m[t]], sh = (k === 2 ? 1.75 : 0.95) * (0.85 + 0.35 * h1);
          pos.set(q0, o * 3);
          col[o * 3] = c[0] * sh; col[o * 3 + 1] = c[1] * sh; col[o * 3 + 2] = c[2] * sh;
          for (let q = 0; q < 4; q++) { si[o * 4 + q] = sk[i * 4 + q]; swt[o * 4 + q] = sw[i * 4 + q] / 255; }
        }
      });
      for (let n = 0; n < keep.length; n++) {
        const t = keep[n];
        const h = Math.sin(t * 12.9898 + 4.1) * 43758.5453;
        const shade = 0.96 + 0.08 * (h - Math.floor(h));          // each facet a slightly different shade
        const c = colours[m[t]];
        for (let k = 0; k < 3; k++) {
          const o = n * 3 + k, i = f[t * 3 + k];
          pos[o * 3] = v[i * 3] / 1000; pos[o * 3 + 1] = v[i * 3 + 1] / 1000; pos[o * 3 + 2] = v[i * 3 + 2] / 1000;
          col[o * 3] = c[0] * shade; col[o * 3 + 1] = c[1] * shade; col[o * 3 + 2] = c[2] * shade;
          for (let q = 0; q < 4; q++) { si[o * 4 + q] = sk[i * 4 + q]; swt[o * 4 + q] = sw[i * 4 + q] / 255; }
        }
      }
      const geo = new THREE.BufferGeometry();
      DR.paint(pos, col, { facets: 0.07 });
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(swt, 4));
      geo.computeVertexNormals();
      padSphere(geo);
      geometryCache.set(key, geo);
      return geo;
    }
    // Armour pieces as one skinned mesh sharing the body's skeleton (armour.js builds the shells).
    // Round 22 art pass (owner, 2026-11-29: "do a general art direction pass"): nobody walks about in their underwear. An empty
    // chest, legs or boots slot shows plain clothes (docs/VISUAL_STYLE.md: "practical frontier equipment", "layered cloth"):
    // a linen tunic (a townsperson's in their own colour), wool trousers, leather boots. A look only: no armour, no item.
    const PLAIN_SLOTS = ['chest', 'legs', 'boots'];
    const armourSets = Object.assign({}, CD.armour_sets);
    function plainSet(tint) {
      const key = 'plain' + (tint ? ':' + tint.map((v) => Math.round(v * 100)).join('-') : '');
      if (!armourSets[key]) {
        const linen = [0.66, 0.6, 0.47], base = tint ? linen.map((v, i) => v * 0.45 + tint[i] * 0.55) : linen;
        armourSets[key] = { name: 'Plain clothes', plain: true, armour: 0, thickness: 0.006,
          colors: { base, dark: [0.33, 0.27, 0.21], strap: [0.37, 0.25, 0.15], trim: [0.25, 0.18, 0.12], metal: [0.48, 0.45, 0.4] } };
      }
      return key;
    }
    function withPlainClothes(look) {
      if (look.bare) return look;                                 // (a look that asks for no clothes keeps none)
      const a = Object.assign({}, look.armour || {});
      let added = false;
      for (const slot of PLAIN_SLOTS) if (!a[slot]) { a[slot] = plainSet(look.overrides && look.overrides.underwear); added = true; }
      return added ? Object.assign({}, look, { armour: a }) : look;
    }
    // Round 42: what is worn over the tight clothes (dress.js: cowls, plates, belts, strips, bracers, boots).
    function armourGeometry(baseId, armour) {
      const key = 'armour/' + baseId + '/' + JSON.stringify(armour);
      if (geometryCache.has(key)) return geometryCache.get(key);
      const a = AR.buildArmour(MODEL.bases[baseId], armour, armourSets, MODEL.regions);
      const col = new Float32Array(a.col.length);
      for (let i = 0; i < col.length; i += 3) {
        const c = toLinear([a.col[i], a.col[i + 1], a.col[i + 2]]);
        col[i] = c[0]; col[i + 1] = c[1]; col[i + 2] = c[2];
      }
      const geo = new THREE.BufferGeometry(), extra = DR.dress(MODEL.bases[baseId], armour, armourSets);
      const join = (x, y, T) => { const o = new T(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
      const P = join(a.pos, extra.pos, Float32Array), K = join(col, extra.col, Float32Array);
      DR.paint(P, K);
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(K, 3));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(join(a.sk, extra.sk, Uint16Array), 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(join(a.sw, extra.sw, Float32Array), 4));
      geo.computeVertexNormals();
      padSphere(geo);
      const out = { geo, hide: a.hide, tris: a.tris + extra.pos.length / 9 };
      geometryCache.set(key, out);
      return out;
    }
    const wearsArmour = (look) => !!(look.armour && Object.keys(look.armour).some((k) => k !== 'accent' && look.armour[k]));
    // look = {base: 'keth_female', skin: 0, overrides?: {underwear: [r, g, b]}, armour?: {slot: set}}
    // Round 25 (the phone gets hot): a person or a creature out of sight (hidden past its drawing range) is not worked
    // through every frame: three.js would still place each of its joints (over a thousand pieces for the creatures alone).
    function skipWhenHidden(force) { if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, force); }
    function buildLook(look) {
      look = withPlainClothes(look);
      const b = MODEL.bases[look.base];
      const arm = wearsArmour(look) ? armourGeometry(look.base, look.armour) : null;
      const root = new THREE.Group(), visual = new THREE.Group(), model = new THREE.Group();
      root.name = "look";
      root.updateMatrixWorld = skipWhenHidden;
      root.add(visual);
      visual.add(model);
      const bones = [], joints = {};
      b.joints.forEach((j) => {
        const bone = new THREE.Bone();
        bone.name = j.n;
        bone.rotation.order = 'YXZ';
        bone.position.set(j.t[0] / 1000, j.t[1] / 1000, j.t[2] / 1000);
        if (j.p >= 0) bones[j.p].add(bone);
        bones.push(bone);
        joints[j.n] = bone;
        // (round 42, the character art direction's "big heads, chunky hands": a touch, so faces and grips read)
        if (j.n === 'Head') bone.scale.setScalar(1.1); else if (j.n === 'HandL' || j.n === 'HandR') bone.scale.setScalar(1.42);
      });
      const body = new THREE.SkinnedMesh(bodyGeometry(look.base, look.skin || 0, look.overrides, arm ? arm.hide : null), bodyMaterial);
      body.add(bones[0]);
      body.bind(new THREE.Skeleton(bones));
      body.castShadow = true;
      body.receiveShadow = true;
      model.add(body);
      if (arm && arm.tris) {
        const worn = new THREE.SkinnedMesh(arm.geo, bodyMaterial);
        worn.bind(body.skeleton, body.bindMatrix);
        worn.castShadow = true;
        worn.receiveShadow = true;
        model.add(worn);
      }
      const shown = body.geometry.attributes.position.count / 3;
      return { root, visual, model, joints, bodyTris: shown, gearTris: arm ? arm.tris : 0, hipsY: joints.Hips.position.y, weapon: null };
    }
    // The training dummy (assets/models/props/dummy.glb): one "Hips" joint to wobble.
    function buildDummy() {
      const root = new THREE.Group(), visual = new THREE.Group(), model = new THREE.Group(), hips = new THREE.Group();
      hips.rotation.order = 'YXZ';
      root.add(visual); visual.add(model); model.add(hips);
      MODEL.dummy.pieces.forEach((piece, i) => {
        hips.add(mesh(geometry('dummy:' + i, piece.v), material('dummy', piece.m, MODEL.dummy.materials[piece.m])));
      });
      return { root, visual, model, joints: { Hips: hips }, bodyTris: 0, gearTris: 0, hipsY: 0, weapon: null, dummy: true };
    }
    // Put weapon `id` in the hand that holds it (replacing any weapon already there).
    function setWeaponVisual(vis, id) {
      if (vis.weapon) { vis.weapon.parent.remove(vis.weapon); vis.weapon = null; }
      const w = id && MODEL.weapons[id];
      if (!w || !vis.joints[w.joint]) return;
      const group = new THREE.Group();
      w.pieces.forEach((piece, i) => group.add(mesh(geometry('weapon:' + id + ':' + i, piece.v), material('weapon:' + id, piece.m, w.materials[piece.m]))));
      vis.joints[w.joint].add(group);
      // (blades and heads thicker and broader than life, about the grip, like the fists that hold them)
      const fat = { sword: [1.7, 1.55], dagger: [1.8, 1.6], axe: [1.7, 1.25], spear: [1.5, 1.3], mace: [1.25, 1.2], hammer: [1.1, 1.1] }[id] || [1.15, 1.1];
      group.scale.set(fat[0], fat[1], 0.86); group.position.y = -0.095 * (0.9 - fat[1]);
      vis.weapon = group;
      vis.weaponTris = w.pieces.reduce((n, piece) => n + piece.v.length / 9, 0);
    }
    const baseId = (race, gender) => race + '_' + gender;
    const portraitOf = (key) => MODEL.portraits[key] || '';

    // ---------------------------------------------------------------- creatures (looks)
    // Models from tools/asset_gen/creatures.py: rigid parts on a few joints, drawn as one skinned
    // mesh each; creature_anim.js poses the joints. Butterflies get a colour each, fish a faint glow.
    const creatureMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0, skinning: true });
    creatureMaterial.defines.RIM = '';                    // (round 42)
    const fishMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.4, metalness: 0, skinning: true,
      emissive: srgb([0.22, 0.18, 0.42]), emissiveIntensity: 0.6, transparent: true, opacity: 0.88 });
    const BUTTERFLY_COLOURS = [[0.98, 0.78, 0.28], [0.95, 0.95, 0.9], [0.62, 0.72, 0.98], [0.95, 0.55, 0.32], [0.82, 0.62, 0.92]];
    const butterflyMaterials = BUTTERFLY_COLOURS.map((c) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true,
      roughness: 0.8, metalness: 0, skinning: true, side: THREE.DoubleSide, color: srgb(c) }));
    const creatureGeos = {};
    function creatureGeometry(sid) {
      if (creatureGeos[sid]) return creatureGeos[sid];
      const sp = CREATURES.species[sid];
      const p = int16Of(sp.p), c = bytesOf(sp.c), j = bytesOf(sp.j);
      const n = j.length;
      const pos = new Float32Array(n * 9), col = new Float32Array(n * 9), si = new Uint16Array(n * 12), sw = new Float32Array(n * 12);
      for (let t = 0; t < n; t++) {
        const r = SRGB_TO_LINEAR[c[t * 3]], g = SRGB_TO_LINEAR[c[t * 3 + 1]], b = SRGB_TO_LINEAR[c[t * 3 + 2]];
        for (let k = 0; k < 3; k++) {
          const o = t * 3 + k;
          pos[o * 3] = p[o * 3] / 1000; pos[o * 3 + 1] = p[o * 3 + 1] / 1000; pos[o * 3 + 2] = p[o * 3 + 2] / 1000;
          col[o * 3] = r; col[o * 3 + 1] = g; col[o * 3 + 2] = b;
          si[o * 4] = j[t]; sw[o * 4] = 1;
        }
      }
      const geo = new THREE.BufferGeometry();
      DR.paint(pos, col, { facets: 0.12 });
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      geo.computeVertexNormals();
      padSphere(geo);
      creatureGeos[sid] = geo;
      return geo;
    }
    // (round 21: a ranged beast is its kind's model in its own colour, `tint`: one material for each)
    const tintedCreature = {};
    function creatureTint(tint) {
      const key = tint.join(',');
      return tintedCreature[key] || (tintedCreature[key] = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85,
        metalness: 0, skinning: true, color: new THREE.Color(tint[0], tint[1], tint[2]) }));
    }
    function buildCreature(sid, variant = 0, tint = null) {
      const sp = CREATURES.species[sid];
      const root = new THREE.Group(), visual = new THREE.Group();
      root.name = 'creature';
      root.updateMatrixWorld = skipWhenHidden;
      visual.rotation.order = 'YXZ';
      root.add(visual);
      const bones = [], byName = {}, bind = {};
      for (const jt of sp.joints) {
        const bone = new THREE.Bone();
        bone.rotation.order = 'YXZ';
        const parent = jt.parent ? sp.joints.find((x) => x.n === jt.parent) : null;
        const local = parent ? [jt.p[0] - parent.p[0], jt.p[1] - parent.p[1], jt.p[2] - parent.p[2]] : jt.p.slice();
        bone.position.set(local[0], local[1], local[2]);
        if (parent) byName[parent.n].add(bone);
        bones.push(bone);
        byName[jt.n] = bone;
        bind[jt.n] = local;
      }
      const mat = sid === 'ribbonfin' ? fishMaterial : sid === 'butterfly' ? butterflyMaterials[variant % butterflyMaterials.length] : tint ? creatureTint(tint) : creatureMaterial;
      const mesh = new THREE.SkinnedMesh(creatureGeometry(sid), mat);
      mesh.add(bones[0]);
      mesh.bind(new THREE.Skeleton(bones));
      const big = sp.radius > 0.3;
      mesh.castShadow = big;
      mesh.receiveShadow = big;
      visual.add(mesh);
      return { root, visual, mesh, bones: byName, bind, sp, sid };
    }
    function poseCreature(vis, state, t, o) {
      const P = CA.pose(vis.sp, vis.sid, state, t, o);
      for (const n of Object.keys(vis.bones)) {
        const q = P[n], b = vis.bones[n], l = vis.bind[n];
        b.position.set(l[0] + q.dx, l[1] + q.dy, l[2] + q.dz);
        b.rotation.set(q.rx, q.ry, q.rz);
        b.scale.set(q.sx, q.sy, q.sz);
      }
    }

    // Test pieces + trees, rocks, props; the open land's ground grids underfoot outside the walls.
    // (the dungeons' walls too: they lie far off, past the edge of the land; see dungeon.js)
    // (round 15c: and the waystones, see below)
    const world = new S.World(S.BLOCKS.concat(ENV.colliders, areaBlocks, dungeonBlocks, frontierWalls(), waystoneBlocks()), walkGrounds);
    // round 17: the Frontier (frontier.js, lab_frontier.py): the continent plan as land, far past the
    // dungeons. Its ground answers wherever it lies (World.ground asks it first there); its towns', camps'
    // and sites' walls are solid like the areas'.
    const frontier = frontierLand(), frontierBlocks = frontierWalls();
    if (frontier) world.ground = new FR.Composite(world.ground, frontier);
    var frontierMade;                // (made on first use: the world above needs it before this line)
    function frontierLand() {
      if (frontierMade === undefined) {
        frontierMade = { land: WORLD.frontier && FR ? new FR.Land(WORLD.frontier, WD.W.frontier || {}, (WD.W.nodes || []).filter((n) => n.area === 'frontier')) : null };
        frontierMade.walls = frontierMade.land ? [].concat(...WORLD.frontier.parts.map((P) => blocksOf(P.colliders))) : [];
      }
      return frontierMade.land;
    }
    function frontierWalls() { frontierLand(); return frontierMade.walls; }
    // round 15c: the waystones (fast travel; world.js): each a tall standing stone, solid like any prop
    function waystoneBlocks() {
      const size = [0.95, 2.3, 0.72], land = frontierLand(), ground = land ? new FR.Composite(new S.GroundSet(walkGrounds), land) : new S.GroundSet(walkGrounds);
      return WD.STONES.map((st) => {
        const g = ground.at(st.pos[0], st.pos[1]), y = g ? g.y : 0;
        return { pos: [st.pos[0], y + size[1] / 2 - 0.15, st.pos[1]], size, rot: [0, st.yaw / S.DEG, 0] };
      });
    }
    // what they look like: the land's standing stone, stretched tall, with a rune on its face that glows
    // teal once you have touched it (a rune nobody can read)
    const STONE_PORTAL = [0.36, 0.86, 0.82];
    const runeAwake = new THREE.MeshBasicMaterial({ color: new THREE.Color(...STONE_PORTAL), side: THREE.DoubleSide });
    const runeAsleep = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.17, 0.2, 0.2), side: THREE.DoubleSide });
    const runeGeo = (() => {
      const strokes = [[0, 0.95, 0, 1.8], [0, 1.6, 0.2, 1.8], [0, 1.6, -0.2, 1.8], [0, 1.25, 0.17, 1.08], [0, 1.25, -0.17, 1.08]], w = 0.075, pos = [];
      for (const [x1, y1, x2, y2] of strokes) {
        const L = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / L * w / 2, ny = (x2 - x1) / L * w / 2;
        const a = [x1 + nx, y1 + ny], b = [x1 - nx, y1 - ny], c = [x2 - nx, y2 - ny], d = [x2 + nx, y2 + ny];
        for (const q of [a, b, c, a, c, d]) pos.push(q[0], q[1], 0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      return g;
    })();
    const stoneGeo = shapeOf('standing_stone').geo.clone();
    stoneGeo.scale(0.9, 2.1, 0.7);
    const stoneRunes = new Map();
    for (const st of WD.STONES) {
      const g = new THREE.Group();
      g.position.set(st.pos[0], world.groundY(st.pos[0], st.pos[1]) - 0.05, st.pos[1]);
      g.rotation.y = st.yaw;
      const m = new THREE.Mesh(stoneGeo, envMaterial);
      m.castShadow = m.receiveShadow = true;
      const rune = new THREE.Mesh(runeGeo, runeAsleep);
      rune.position.z = 0.37;
      g.add(m, rune);
      scene.add(g);
      stoneRunes.set(st.id, rune);
    }
    function refreshStones() { for (const [id, rune] of stoneRunes) rune.material = atlas && atlas.knowsStone(id) ? runeAwake : runeAsleep; }

    // ---------------------------------------------------------------- the Frontier, drawn near you (round 17)
    // Owner, 2026-11-01: "can we add the new map we developed as well. populate with current monsters for now".
    // Its ground is built in FR.CHUNK m pieces round you (a few a frame, nearest first; far ones are dropped)
    // with its water, roads and rivers and its trees and rocks (one instanced mesh per shape for all of
    // them; the solid ones get a trunk or rock box while their piece is built). Its towns, camps and sites
    // (lab_frontier.py parts) are built when you first come within PART_NEAR m and shown only that near.
    const FRONTIER_NEAR = coarse ? 210 : 270;
    const PART_NEAR = FRONTIER_NEAR + 25;              // (round 17b: the fog hides anything further; the land is crowded now)
    // (round 20: on the half-size land twice as many are in sight: a bandit camp or a little scene only this near)
    const SMALL_PART_NEAR = coarse ? 150 : 190;
    const fr = frontier ? {
      chunks: new Map(), queue: [], props: {}, propsDirty: false, parts: WORLD.frontier.parts.map((P) => ({ P, group: null, small: /_camp\d+$|^fr_v_/.test(P.id) })),
      at: 0, look: false, seg: -2, safe: null, fog: null, seaAt: 0,
      waterMat: new THREE.MeshStandardMaterial({ color: srgb([0.30, 0.44, 0.45]), roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.82 }),
      // round 30: the water coloured by its depth (a light shore, the deep water dark) when the land has depths
      deepMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.86 }),
      roadMat: new THREE.MeshStandardMaterial({ color: srgb([0.50, 0.42, 0.31]), roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      riverMat: new THREE.MeshStandardMaterial({ color: srgb([0.27, 0.42, 0.45]), roughness: 0.3, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    } : null;
    // Round 42: the water moves: small faceted waves that catch the sun, the sky in it at a low angle, and a line of
    // foam that breathes along the shallows (the deep-water mesh knows its depth by its colours)
    const waterTime = { value: 0 };
    function livingWater(mat, foam) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.waterTime = waterTime;
        shader.vertexShader = 'varying vec3 vWater;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWater = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = 'uniform float waterTime;\nvarying vec3 vWater;\n' + shader.fragmentShader
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec2 wp = vWater.xz;
            vec2 wt = floor(wp / 1.1 + 0.35 * vec2(sin(wp.y * 0.6), sin(wp.x * 0.7)));                  // facets about a metre wide
            float wh = fract(sin(dot(wt, vec2(12.9898, 78.233))) * 43758.5453);
            vec2 ws = vec2(sin(wp.x * 0.55 + waterTime * 0.9 + sin(wp.y * 0.31) * 1.5), cos(wp.y * 0.61 - waterTime * 0.8 + sin(wp.x * 0.27) * 1.5)) * 0.09;
            ws += vec2(sin(waterTime * 1.3 + wh * 6.283), cos(waterTime * 1.1 + wh * 9.0)) * 0.055;
            normal = normalize(normal + (viewMatrix * vec4(ws.x, 0.0, ws.y, 0.0)).xyz);`)
          .replace('vec3 outgoingLight =', `float wf = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
            reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(0.42, 0.60, 0.74), wf * 0.62);
            ${foam ? `float shal = smoothstep(0.17, 0.30, vColor.g);
            float line = sin(shal * 9.0 - waterTime * 1.1 + sin(vWater.x * 0.8) * 0.6 + sin(vWater.z * 0.9) * 0.6);
            float fo = smoothstep(0.55, 0.95, line) * shal * smoothstep(1.0, 0.6, fogDepth / 120.0);
            reflectedLight.indirectDiffuse += vec3(0.42, 0.46, 0.44) * fo;` : ''}
            vec3 outgoingLight =`);
      };
      mat.customProgramCacheKey = () => 'water42' + (foam ? 'f' : '');
      return mat;
    }
    if (fr) { livingWater(fr.deepMat, true); livingWater(fr.waterMat, false); livingWater(fr.riverMat, false); }
    const frEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    // Round 30: the water's colour by its depth (linear, for vertex colours): green-blue at the shore, the usual mid-way,
    // a dark blue where it is too deep to wade.
    const WATER_TINT = [[0.3, srgb([0.40, 0.56, 0.50])], [1.05, srgb([0.29, 0.43, 0.45])], [1.6, srgb([0.18, 0.31, 0.38])], [3.8, srgb([0.10, 0.20, 0.29])]];
    function waterTint(d) {
      let a = WATER_TINT[0], b = WATER_TINT[WATER_TINT.length - 1];
      for (let k = 0; k + 1 < WATER_TINT.length; k++) if (d >= WATER_TINT[k][0] && d <= WATER_TINT[k + 1][0]) { a = WATER_TINT[k]; b = WATER_TINT[k + 1]; break; }
      if (d < WATER_TINT[0][0]) b = a;
      const t = b[0] > a[0] ? Math.min(1, Math.max(0, (d - a[0]) / (b[0] - a[0]))) : 0;
      return [a[1].r + (b[1].r - a[1].r) * t, a[1].g + (b[1].g - a[1].g) * t, a[1].b + (b[1].b - a[1].b) * t];
    }
    function frMesh(pos, material) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, material);
      m.receiveShadow = true;
      return m;
    }
    // one piece of ground: its triangles, water, roads and rivers, its trees' and rocks' boxes, and a small
    // picture of it for the minimap (2 m a pixel)
    function frBuildChunk(i, j, key) {
      const c = frontier.chunk(i, j), group = new THREE.Group();
      group.name = 'chunk';
      const ground = new THREE.Mesh(facetGeometry(c.pos, c.col, c.lay), envMaterial);
      ground.receiveShadow = true;
      group.add(ground);
      const sq = frontier.water(i, j);
      if (sq.length) {
        const pos = [], col = [], deep = !!frontier.depth;
        for (const [x, z, size, y] of sq) {
          const h = size / 2;
          pos.push(x - h, y, z - h, x - h, y, z + h, x + h, y, z + h, x - h, y, z - h, x + h, y, z + h, x + h, y, z - h);
          if (deep) for (let v = pos.length - 18; v < pos.length; v += 3) col.push(...waterTint(frontier.depthAt(pos[v], pos[v + 2]) || 0.3));
        }
        const m = frMesh(pos, deep ? fr.deepMat : fr.waterMat);
        if (deep) m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        m.renderOrder = 1;
        group.add(m);
      }
      const rb = frontier.ribbons(i, j);
      if (rb.road.length) group.add(frMesh(rb.road, fr.roadMat));
      if (rb.river.length) group.add(frMesh(rb.river, fr.riverMat));
      scene.add(group);
      const props = frontier.props(i, j), blocks = [];
      for (const pr of props) {
        if (!pr.solid) continue;
        blocks.push(world.addBlock({ pos: [pr.x, pr.y + pr.solid[1] / 2, pr.z], size: pr.solid, rot: [0, pr.yaw / S.DEG, 0], cam: !FR.TREE.has(pr.id) }));
      }
      // round 20: the natural barriers' discs whose middles are here: you can't walk in (sim.js Pillar), arrows and
      // sight stop at them, and the camera too (as at a wall: not lost in the leaves)
      for (const bi of frontier.barriersIn(i, j)) {
        for (const [x, z, r] of frontier.barriers[bi].discs) {
          if (frontier.chunkAt(x, z)[0] !== i || frontier.chunkAt(x, z)[1] !== j) continue;
          const pl = world.addPillar({ pos: [x, frontier.groundY(x, z), z], r: r - frontier.blockIn, cam: true });
          pl.barrier = bi;
          blocks.push(pl);
        }
      }
      // the minimap's picture: each pixel the colour of the triangle under it (water where it lies)
      const mini = document.createElement('canvas');
      const per = FR.CHUNK / FR.STEP, P = per * 2;
      mini.width = mini.height = P;
      const g2 = mini.getContext('2d'), img = g2.createImageData(P, P);
      for (let py = 0; py < P; py++) {
        for (let px = 0; px < P; px++) {
          const ci = px >> 1, cj = py >> 1, u = (px & 1) * 0.5 + 0.25, w = (py & 1) * 0.5 + 0.25;
          const gi = i * per + ci, gj = j * per + cj;
          const k = (gi + gj) % 2 === 0 ? (u <= w ? 0 : 1) : (u + w <= 1 ? 0 : 1);
          const t = (cj * per + ci) * 2 + k, o = (py * P + px) * 4;
          const x = c.x0 + px * 2 + 1, z = c.z0 + py * 2 + 1, wl = frontier.waterAt(x, z);
          const y = (c.pos[t * 9 + 1] + c.pos[t * 9 + 4] + c.pos[t * 9 + 7]) / 3;
          if (wl !== null && y < wl) {
            const deepHere = frontier.depth && frontier.deepSea(x, z);           // (round 30: deep water darker)
            img.data[o] = deepHere ? 44 : 79; img.data[o + 1] = deepHere ? 86 : 127; img.data[o + 2] = deepHere ? 108 : 136;
          } else {
            img.data[o] = Math.min(255, c.col[t * 3] * 1.18); img.data[o + 1] = Math.min(255, c.col[t * 3 + 1] * 1.18); img.data[o + 2] = Math.min(255, c.col[t * 3 + 2] * 1.18);
          }
          img.data[o + 3] = 255;
        }
      }
      g2.putImageData(img, 0, 0);
      freeze(group);
      fr.chunks.set(key, { i, j, x0: c.x0, z0: c.z0, group, props, blocks, mini });
      fr.propsDirty = true;
    }
    function frDropChunk(key, ch) {
      scene.remove(ch.group);
      ch.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      world.removeBlocks(ch.blocks);
      fr.chunks.delete(key);
      fr.propsDirty = true;
    }
    // every tree, bush and rock on the pieces built now: one instanced mesh per shape
    // Round 17c: with the woods' undergrowth and the meadows' flowers there are thousands of small things; past
    // SMALL_NEAR m (in the haze) they are left out, trees, logs and rocks are not.
    const SMALL_NEAR = coarse ? 105 : 150, SMALL_STEP = 35;
    // Round 22 speed pass: the sun's shadow covers 32 m round you, but every tree and rock of the land (all copies of a shape
    // are one instanced mesh, out to 270 m) was drawn into the shadow too: half of a frame's triangles. Now the big
    // meshes cast none; a shadow-only copy of each holds just the copies within SHADE_NEAR m of you (drawn into the shadow,
    // invisible on screen) and follows you every SHADE_STEP m.
    const SHADE_NEAR = coarse ? 30 : 36, SHADE_STEP = 5;
    const shadeOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    // and the woods are thinned out in the haze: past THIN_NEAR m only THIN_KEEP of their trees are drawn
    const THIN_NEAR = coarse ? 95 : 140, THIN_KEEP = coarse ? 0.45 : 0.6;
    // (round 22 speed pass: past FAR_THIN m, deep in the fog, two trees in five; the woods still read as woods)
    const FAR_THIN = coarse ? 150 : 195, FAR_KEEP = 0.4;
    const isSmall = (id) => !FR.TREE.has(id) && !/rock|stone|log|stump|column/.test(id);
    const ONE3 = [1, 1, 1];
    function frFillProps() {
      fr.propsDirty = false;
      const by = {}, cp = camera.position;
      fr.fillAt = { x: cp.x, z: cp.z };
      for (const ch of fr.chunks.values()) {
        for (const pr of ch.props) {
          const d = Math.hypot(pr.x - cp.x, pr.z - cp.z);
          const wall = pr.bar !== undefined;                    // (round 20: a barrier's bushes and trees stay: they are its wall)
          if (isSmall(pr.id) && d > SMALL_NEAR && !(wall && /bush/.test(pr.id))) continue;
          if (d > THIN_NEAR && FR.TREE.has(pr.id) && !wall && FR.hash2(Math.round(pr.x * 10), Math.round(pr.z * 10), 31) > (d > FAR_THIN ? THIN_KEEP * FAR_KEEP : THIN_KEEP)) continue;
          (by[pr.id] = by[pr.id] || []).push(pr);
        }
      }
      for (const id of FR.SHAPES) {
        const list = by[id] || [];
        let entry = fr.props[id];
        if (!list.length && !entry) continue;
        if (!entry || entry.cap < list.length) {
          if (entry) { scene.remove(entry.mesh); entry.mesh.dispose(); }
          const { tpl, geo } = shapeOf(id);
          const g = new THREE.BufferGeometry();
          for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.attributes[name]);
          const mesh = new THREE.InstancedMesh(g, materialOf(id, tpl), Math.max(64, Math.ceil(list.length * 1.5)));
          mesh.setColorAt(0, c3.setRGB(1, 1, 1));              // (every copy coloured: see placeInstances)
          mesh.instanceColor.array.fill(1);
          mesh.castShadow = false;                              // (round 22: the shadow-only copy below casts it)
          mesh.name = 'prop';
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;                           // copies all round you: no one sphere holds them
          scene.add(mesh);
          if (entry && entry.shade) { scene.remove(entry.shade); entry.shade.dispose(); }
          let shade = null;
          if (tpl.shadow) {
            shade = new THREE.InstancedMesh(g, shadeOnly, 256);
            shade.castShadow = true; shade.receiveShadow = false; shade.frustumCulled = false; shade.count = 0; shade.name = 'shade';
            scene.add(shade);
          }
          entry = fr.props[id] = { mesh, cap: mesh.count, shade, list: [] };
        }
        entry.list = list;
        const leafy = !/rock|stone|pebble|column|log|stump/.test(id);
        list.forEach((pr, k) => {
          entry.mesh.setMatrixAt(k, m4.compose(p3.set(pr.x, pr.y, pr.z), q.setFromEuler(frEuler.set(0, pr.yaw, 0)), s3.setScalar(pr.s)));
          // (round 17c, owner: "Add some variation": whole stretches of wood a little warmer or cooler, and each
          // tree, bush and rock its own shade within that)
          const hx = Math.round(pr.x * 10), hz = Math.round(pr.z * 10), v = 0.86 + 0.24 * FR.hash2(hx, hz, 9);
          const warm = FR.field(pr.x, pr.z, 90, 5) - 0.5, own = FR.hash2(hx, hz, 21) - 0.5, how = leafy ? 1 : 0.35;
          const tn = pr.tint || ONE3;                           // (round 20: a barrier's look may tint its rocks or bushes)
          entry.mesh.setColorAt(k, c3.setRGB(v * tn[0] * (1 + (warm * 0.55 + own * 0.14) * how), v * tn[1] * (1 + (own * 0.07 - Math.abs(warm) * 0.06) * how),
            v * tn[2] * (0.97 - (warm * 0.5 - own * 0.1) * how)));
        });
        entry.mesh.count = list.length;
        entry.mesh.visible = list.length > 0;
        entry.mesh.instanceMatrix.needsUpdate = true;
        entry.mesh.instanceColor.needsUpdate = true;
      }
      fr.shadeAt = null;                                        // (the shadow copies follow at once)
    }
    // round 22: the shadow-only copies: the copies of each shape within SHADE_NEAR m of you
    function frFillShade(at) {
      fr.shadeAt = { x: at.x, z: at.z };
      for (const entry of Object.values(fr.props)) {
        if (!entry.shade) continue;
        let n = 0;
        for (let k = 0; k < entry.list.length && n < entry.shade.instanceMatrix.count; k++) {
          const pr = entry.list[k];
          if (Math.abs(pr.x - at.x) > SHADE_NEAR || Math.abs(pr.z - at.z) > SHADE_NEAR || Math.hypot(pr.x - at.x, pr.z - at.z) > SHADE_NEAR) continue;
          entry.shade.setMatrixAt(n++, m4.compose(p3.set(pr.x, pr.y, pr.z), q.setFromEuler(frEuler.set(0, pr.yaw, 0)), s3.setScalar(pr.s)));
        }
        entry.shade.count = n;
        entry.shade.visible = n > 0 && entry.mesh.visible;
        entry.shade.instanceMatrix.needsUpdate = true;
      }
    }
    function frBuildPart(pp) {
      const P = pp.P, group = new THREE.Group();
      group.name = 'part:' + (pp.small ? 'small' : P.id.replace(/^fr_/, '').split('_')[0]);
      group.position.set(P.centre[0], P.centre[1], P.centre[2]);
      for (const [id, set] of Object.entries(P.instances)) {
        const { tpl, geo, reach } = shapeOf(id);
        placeInstances(geo, reach, set, materialOf(id, tpl), !!tpl.shadow, !tpl.glow, null, group, null);
      }
      scene.add(group);
      freeze(group);
      pp.group = group;
    }
    // ---- round 42: grass that stands up: tufts of a few blades in patches round you (the owner likes growth in places,
    // not spread evenly), in the colour of the ground they grow from, with a flower here and there. Cells of 8 m are worked
    // out once and kept; the drawn copies follow the camera. Blades lean with the wind and shrink away with distance.
    const GRASS = { cell: 8, r: coarse ? 26 : 42, per: coarse ? 34 : 64, max: coarse ? 1900 : 7000, step: 3 };
    const grass = { cells: new Map(), mesh: null, flowers: null, at: null, count: 0, blooms: 0, todo: [] };
    const grassFade = { value: new THREE.Vector3() }, grassPush = { value: new THREE.Vector3() };
    function bladeGeometry(flower) {
      const pos = [], col = [], nor = [], idx = [];
      const tri = (a, b, c, ca, cc) => { for (const w of [[a, b, c], [b, a, c]]) { for (const q of w) { pos.push(...q); const t = q === c ? cc : ca; col.push(t[0], t[1], t[2]); nor.push(0, 1, 0); } } };
      const n = flower ? 1 : 5;
      for (let k = 0; k < n; k++) {
        const a = k * 2.4 + 0.3, r = flower ? 0 : 0.05 + 0.05 * (k % 3), x = Math.cos(a) * r, z = Math.sin(a) * r, h = flower ? 0.34 : 0.2 + 0.09 * ((k * 7) % 4);
        const w = flower ? 0.012 : 0.028, dx = Math.cos(a + 1.57) * w, dz = Math.sin(a + 1.57) * w, lx = Math.cos(a) * h * 0.38, lz = Math.sin(a) * h * 0.38;
        tri([x - dx, -0.03, z - dz], [x + dx, -0.03, z + dz], [x + (flower ? 0 : lx), h, z + (flower ? 0 : lz)], flower ? [0.10, 0.22, 0.05] : [0.72, 0.76, 0.66], flower ? [0.14, 0.3, 0.07] : [1.5, 1.5, 1.12]);
      }
      if (flower) for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, b = a + 0.95, R = 0.055; tri([0, 0.335, 0], [Math.cos(a) * R, 0.36, Math.sin(a) * R], [Math.cos(b) * R, 0.36, Math.sin(b) * R], [1, 1, 1], [1, 1, 1]); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      return g;
    }
    function grassMaterial() {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
      m.onBeforeCompile = (shader) => {
        shader.uniforms.windTime = wind.time; shader.uniforms.windStrength = wind.strength;
        shader.uniforms.grassFade = grassFade; shader.uniforms.grassPush = grassPush;
        shader.vertexShader = 'uniform float windTime;\nuniform float windStrength;\nuniform vec3 grassFade;\nuniform vec3 grassPush;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vec2 gb = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float gd = distance(gb, grassFade.xy) / grassFade.z;
          float gk = 1.0 - smoothstep(0.72, 1.0, gd);
          transformed *= gk;
          float gh = max(transformed.y, 0.0);
          float gw = sin(windTime * 1.6 + gb.x * 0.35 + gb.y * 0.22) * 0.5 + sin(windTime * 0.5 + gb.x * 0.05) * 0.5;
          vec2 away = gb - grassPush.xz; float ad = length(away);
          vec2 shove = ad < 0.9 ? away / max(ad, 0.05) * (0.9 - ad) : vec2(0.0);
          transformed.xz += (vec2(0.32, 0.14) * gw * windStrength + shove * 1.1) * gh;`);
      };
      m.customProgramCacheKey = () => 'grass42';
      m.defines.NOEDGE = '';                                    // (round 43: thin blades take the paint's colour, not its edges)
      return m;
    }
    // the ground's facet under a point (its colour and kind), or null where no piece is built
    function facetUnder(x, z) {
      const [i, j] = frontier.chunkAt(x, z), ch = fr.chunks.get(i + ',' + j);
      if (!ch) return null;
      const per = FR.CHUNK / FR.STEP, fx = (x - ch.x0) / FR.STEP, fz = (z - ch.z0) / FR.STEP, ci = Math.min(per - 1, Math.floor(fx)), cj = Math.min(per - 1, Math.floor(fz)), u = fx - ci, w = fz - cj;
      const k = (i * per + ci + j * per + cj) % 2 === 0 ? (u <= w ? 0 : 1) : (u + w <= 1 ? 0 : 1), t = (cj * per + ci) * 2 + k;
      const A = ch.group.children[0].geometry.attributes;
      return { c: A.color.array, o: t * 9, layer: A.detailLayer ? A.detailLayer.array[t * 3] : 1 };
    }
    const BLOOMS = [[0.95, 0.80, 0.24], [0.93, 0.93, 0.90], [0.62, 0.42, 0.85], [0.92, 0.42, 0.40]].map((c) => srgb(c));
    const GRASSY = { grass: 1, dirt: 0.16 };
    const LAYER_NAME = typeof DETAIL !== 'undefined' && DETAIL ? DETAIL.layers : ['flat', 'grass'];
    function growCell(ci, cj) {
      const G = GRASS, x0 = ci * G.cell, z0 = cj * G.cell, out = { tufts: [], blooms: [] };
      const patch = FR.field(x0 + 4, z0 + 4, 26, 71);
      if (patch < 0.36) return out;
      const thick = Math.min(1, (patch - 0.36) / 0.22), n = Math.round(G.per * (0.25 + 0.75 * thick));
      const blocks = world.nearbyBlocks(x0 + 4, z0 + 4, 8);
      for (let k = 0; k < n; k++) {
        const a = FR.hash2(ci * 131 + k, cj * 17, 81), b = FR.hash2(ci * 131 + k, cj * 17, 82), c = FR.hash2(ci * 131 + k, cj * 17, 83);
        const x = x0 + a * G.cell, z = z0 + b * G.cell;
        if (!frontier.inside(x, z) || frontier.waterAt(x, z) !== null) continue;
        const f = facetUnder(x, z);
        if (!f) return null;                                    // (its ground is not built yet: try again later)
        const keep = GRASSY[LAYER_NAME[f.layer]] || 0;
        if (!keep || FR.hash2(ci * 131 + k, cj * 17, 84) > keep || frontier.roadDist(x, z) < 0.6) continue;
        const y = world.groundY(x, z);
        if (blocks.some((bl) => Math.hypot(bl.center.x - x, bl.center.z - z) < Math.max(bl.half.x, bl.half.z) + 0.25)) continue;
        const v = 0.92 + 0.3 * c, tuft = { x, y, z, yaw: c * 6.28, s: 1.05 + 0.9 * thick * FR.hash2(ci * 131 + k, cj * 17, 85), r: f.c[f.o] * v, g: f.c[f.o + 1] * v, b: f.c[f.o + 2] * v };
        out.tufts.push(tuft);
        if (keep === 1 && c > 0.86 && FR.field(x, z, 40, 72) > 0.52) out.blooms.push({ x: x + 0.12, y, z: z + 0.1, yaw: a * 6, s: 0.8 + b * 0.5, c: BLOOMS[Math.floor(FR.field(x, z, 60, 73) * 3.99) % 4] });
      }
      return out;
    }
    const townFloor = (x, z) => WD.PLACES.some((p) => p.kind === 'town' && Math.hypot(p.pos[0] - x, p.pos[1] - z) < (p.r || 18) * 0.62);
    function updateGrass() {
      if (!frontier) return;
      const on = !den.active && !trial && frontier.inside(camera.position.x, camera.position.z);
      if (!grass.mesh) {
        if (!on) return;
        const mk = (flower, cap) => { const m = new THREE.InstancedMesh(bladeGeometry(flower), grassMaterial(), cap); m.setColorAt(0, c3.setRGB(1, 1, 1)); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.name = 'grass'; scene.add(m); return m; };
        grass.mesh = mk(false, GRASS.max); grass.flowers = mk(true, Math.round(GRASS.max / 6));
      }
      grass.mesh.visible = grass.flowers.visible = on;
      if (!on) return;
      const cx = camera.position.x, cz = camera.position.z, G = GRASS;
      grassFade.value.set(cx, cz, G.r); grassPush.value.set(player.position.x, 0, player.position.z);
      // a few cells a frame, nearest first
      let dirty = false;
      for (let k = 0; k < 3 && grass.todo.length; k++) {
        const t = grass.todo.shift(), key = t[0] + ',' + t[1];
        if (grass.cells.has(key)) continue;
        const cell = townFloor(t[0] * G.cell + 4, t[1] * G.cell + 4) ? { tufts: [], blooms: [] } : growCell(t[0], t[1]);
        if (cell) { grass.cells.set(key, cell); dirty = dirty || cell.tufts.length > 0; }
      }
      const moved = !grass.at || Math.hypot(grass.at.x - cx, grass.at.z - cz) > G.step;
      if (moved || (!grass.todo.length && (grass.again = (grass.again || 0) + 1) % 40 === 0)) {
        grass.todo.length = 0;
        const c0 = Math.floor(cx / G.cell), c1 = Math.floor(cz / G.cell), R = Math.ceil(G.r / G.cell);
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) <= R + 0.5 && !grass.cells.has((c0 + i) + ',' + (c1 + j))) grass.todo.push([c0 + i, c1 + j, Math.hypot(i, j)]);
        grass.todo.sort((a, b) => a[2] - b[2]);
        if (grass.cells.size > 900) for (const key of grass.cells.keys()) { const [a, b] = key.split(',').map(Number); if (Math.hypot(a - c0, b - c1) > R + 6) grass.cells.delete(key); }
      }
      if (!moved && !(dirty && !(grass.wait = !grass.wait))) return;
      grass.at = { x: cx, z: cz };
      let n = 0, f = 0;
      const c0 = Math.floor(cx / G.cell), c1 = Math.floor(cz / G.cell), R = Math.ceil(G.r / G.cell);
      for (let ring = 0; ring <= R; ring++) for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const cell = grass.cells.get((c0 + i) + ',' + (c1 + j));
        if (!cell) continue;
        for (const t of cell.tufts) { if (n >= G.max) break; grass.mesh.setMatrixAt(n, m4.compose(p3.set(t.x, t.y, t.z), q.setFromEuler(frEuler.set(0, t.yaw, 0)), s3.setScalar(t.s))); grass.mesh.setColorAt(n++, c3.setRGB(t.r, t.g, t.b)); }
        for (const t of cell.blooms) { if (f >= grass.flowers.instanceMatrix.count) break; grass.flowers.setMatrixAt(f, m4.compose(p3.set(t.x, t.y, t.z), q.setFromEuler(frEuler.set(0, t.yaw, 0)), s3.setScalar(t.s))); grass.flowers.setColorAt(f++, t.c); }
      }
      grass.mesh.count = grass.count = n; grass.flowers.count = grass.blooms = f;
      for (const m of [grass.mesh, grass.flowers]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
    // In the Frontier: a longer view (the fog further out) and no far hills of the home land.
    function frontierLook(on) {
      if (on === fr.look) return;
      fr.look = on;
      if (!fr.fog) fr.fog = { near: scene.fog.near, far: scene.fog.far };
      if (on) { scene.fog.near = 70; scene.fog.far = FRONTIER_NEAR - 15; } else if (!den.active) { scene.fog.near = fr.fog.near; scene.fog.far = fr.fog.far; }
      if (backdropMesh && !den.active) backdropMesh.visible = !on;
    }
    const inFrontier = (pos) => !!(frontier && !den.active && frontier.inside(pos.x, pos.z));
    function updateFrontier(dt) {
      if (!frontier) return;
      const cp = camera.position, pl = player.position, M = FRONTIER_NEAR;
      const near = !den.active && pl.x > frontier.x0 - M && pl.x < frontier.x1 + M && pl.z > frontier.z0 - M && pl.z < frontier.z1 + M;
      const inside = near && frontier.inside(pl.x, pl.z);
      frontierLook(inside);
      fr.at -= dt;
      if (fr.at <= 0) {
        fr.at = 0.25;
        const [nI, nJ] = frontier.chunkCount(), C2 = FR.CHUNK;
        fr.queue.length = 0;
        if (near) {
          const [ci, cj] = frontier.chunkAt(cp.x, cp.z), r = Math.ceil(M / C2) + 1;
          for (let j = cj - r; j <= cj + r; j++) {
            for (let i = ci - r; i <= ci + r; i++) {
              if (i < 0 || j < 0 || i >= nI || j >= nJ) continue;
              const d = Math.hypot(frontier.x0 + (i + 0.5) * C2 - cp.x, frontier.z0 + (j + 0.5) * C2 - cp.z), key = i + ',' + j;
              if (d < M + C2 * 0.7 && !fr.chunks.has(key)) fr.queue.push({ i, j, key, d });
            }
          }
          fr.queue.sort((a, b) => a.d - b.d);
        }
        for (const [key, ch] of fr.chunks) {
          const d = Math.hypot(ch.x0 + C2 / 2 - cp.x, ch.z0 + C2 / 2 - cp.z);
          if (!near || d > M + C2 * 1.6) frDropChunk(key, ch);
        }
        for (const pp of fr.parts) {
          const d = Math.hypot(pp.P.centre[0] - cp.x, pp.P.centre[2] - cp.z);
          const lim = pp.small ? SMALL_PART_NEAR : PART_NEAR;
          if (near && d < lim && !pp.group) frBuildPart(pp);
          if (pp.group) pp.group.visible = near && d < lim;
        }
      }
      for (let k = 0, n = fr.chunks.size < 4 ? 4 : 1; k < n && fr.queue.length; k++) {
        const c = fr.queue.shift();
        if (!fr.chunks.has(c.key)) frBuildChunk(c.i, c.j, c.key);
      }
      // (round 17c: the small things, ferns, flowers, grass, are only put out near you: again every SMALL_STEP m you go)
      if (near && fr.fillAt && Math.hypot(cp.x - fr.fillAt.x, cp.z - fr.fillAt.z) > SMALL_STEP) fr.propsDirty = true;
      if (fr.propsDirty) frFillProps();
      if (near && (!fr.shadeAt || Math.hypot(pl.x - fr.shadeAt.x, pl.z - fr.shadeAt.z) > SHADE_STEP)) frFillShade(pl);
      if (!inside || mode !== 'play') { fr.safe = null; return; }
      // (the regions are the world's areas: world.js Atlas says which one you walk into)
      // out at sea: too deep to wade, back you go
      if (frontier.deepSea(pl.x, pl.z) && fr.safe) {
        player.position.x = fr.safe.x; player.position.z = fr.safe.z;
        player.position.y = Math.max(player.position.y, world.groundY(fr.safe.x, fr.safe.z));
        player.velocity = V.make();
        if (cw.time > fr.seaAt) { fr.seaAt = cw.time + 6; toast(frontier.depth ? 'The water is too deep to go any further.' : 'The sea is too deep to wade any further.'); }
      } else if (!frontier.deepSea(pl.x, pl.z)) fr.safe = V.copy(pl);
    }
    // the region you are in ({name, levels, ...}) or null
    const frontierRegion = (pos) => (inFrontier(pos) ? frontier.segment(pos.x, pos.z) : null);
    const rig = new S.CameraRig();
    const input = {
      keys: new Set(), jumpQueued: false, dashQueued: false,
      touchMove: { x: 0, y: 0 }, touchJump: false, touchSprint: false,
      padMove: { x: 0, y: 0 }, padJump: false, padSprint: false, padDash: false, padBack: false,
    };
    const held = (...codes) => codes.some((c) => input.keys.has(c));

    // The browser version of PlayerController (player_controller.gd).
    let playerCombat = null;
    const playerController = {
      updateIntent(ch) {
        let x = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
        let y = (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0);
        x += input.touchMove.x + input.padMove.x;
        y += input.touchMove.y + input.padMove.y;
        const length = Math.hypot(x, y);
        if (length > 1) { x /= length; y /= length; }
        const steer = rig.moveDirection(x, y);
        // Walks into range of the target when you're not steering (combat.js playerMove).
        const move = playerCombat ? C.playerMove(playerCombat, steer) : steer;
        ch.setMoveInput(move, held('ShiftLeft', 'ShiftRight') || input.touchSprint || input.padSprint);
        ch.setJumpHeld(held('Space') || input.touchJump || input.padJump);
        if (input.jumpQueued) { ch.requestJump(); input.jumpQueued = false; }
        if (input.dashQueued) { ch.requestDash(); input.dashQueued = false; }
      },
    };

    const player = new S.GameCharacter(S.DEFINITIONS.wanderer, S.PLAYER_START, playerController);
    world.characters.push(player);
    // Villagers: one of each other people, using the bodies of their portraits.
    // The Cindermaw trader (items_data.py TRADER) wears what she sells.
    const TRADER = CD.trader;
    const traderWear = {};
    for (const id of TRADER.look.wear) traderWear[CD.items[id].slot] = CD.items[id].set;
    // She keeps to her stall and turns to face you when you come close.
    function StallKeeper(home, facing) {
      return {
        updateIntent(ch) {
          const d = V.sub(home, ch.position); d.y = 0;
          if (V.len(d) > 0.3) { ch.setMoveInput(V.scale(V.norm(d), 0.4), false); return; }
          ch.setMoveInput(V.make(), false);
          const to = V.sub(player.position, ch.position);
          ch.setFaceDirection(Math.hypot(to.x, to.z) < 7 ? to : facing);
        },
      };
    }
    const NPC_LOOKS = {
      brann_villager: { base: TRADER.look.base, skin: TRADER.look.skin, armour: traderWear }, nymari_villager: { base: 'nymari_female', skin: 1 },
      veyli_villager: { base: 'veyli_male', skin: 0 }, keth_villager: { base: 'keth_female', skin: 0 },
    };
    const QUEST_GIVERS = CD.quest_givers || {};
    for (const [id, g] of Object.entries(QUEST_GIVERS)) NPC_LOOKS[id] = { base: g.look.base, skin: g.look.skin || 0, armour: Object.assign({}, g.look.wear || {}) };
    const npcLooks = [];
    for (const npc of S.NPCS) {
      const def = S.DEFINITIONS[npc.id];
      // The trader keeps to her stall; quest givers (quests_data.py) stand at their spot, facing the start.
      const giver = QUEST_GIVERS[npc.id];
      const home = V.make(...npc.pos);
      const facing = giver ? V.sub(V.make(...S.PLAYER_START), home) : V.make(1, 0, 0);
      world.characters.push(new S.GameCharacter(def, npc.pos, npc.id === TRADER.npc || giver ? StallKeeper(home, facing) : new S.WanderController()));
      npcLooks.push(NPC_LOOKS[npc.id] || { base: baseId(def.race, 'male'), skin: 0 });
    }
    const actors = world.characters.map((ch) => ({ ch, vis: null, anim: null, prev: V.copy(ch.position), look: null }));
    function placeVisual(actor) {
      const p = actor.ch.position;
      actor.vis.root.position.set(p.x, p.y, p.z);
      actor.vis.visual.rotation.y = actor.ch.facingYaw;
      scene.add(actor.vis.root);
      actor.anim = new S.CharacterAnimator(actor.ch, actor.vis.joints, actor.vis.hipsY);
      if (actor.ch !== player) actor.anim.idle = Math.abs(Math.round(p.x * 7.3 + p.z * 3.1)) % S.IDLES.length;        // (round 42: how they stand about)
      if (actor.ch.combat) setWeaponVisual(actor.vis, actor.ch.combat.weaponId);
    }
    function setLook(actor, look) {
      if (actor.vis) scene.remove(actor.vis.root);
      S.applyRace(actor.ch.def, MODEL.bases[look.base].race);
      actor.look = Object.assign({}, look);
      actor.vis = buildLook(actor.look);
      if (look.model && CREATURES.species[look.model]) dressAsAncient(actor, look.model, look.scale);
      placeVisual(actor);
    }
    // Round 26 (owner: "here are the 3d models for the ancients"): a person who is one of the Ancients wears the owner's
    // model (a creature body, creature_anim.js `biped`) over an unseen person, who stands and turns as people do. A
    // sleeper (`still`) does not even breathe.
    function dressAsAncient(actor, model, scale) {
      const vis = actor.vis, sp = CREATURES.species[model];
      vis.model.visible = false;
      const body = buildCreature(model), k = scale || 1;
      body.root.updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
      body.root.scale.setScalar(k);                              // (round 26: the Caretaker stands a head taller)
      vis.visual.add(body.root);
      vis.ancient = body;
      actor.ch.def.capsule_height = Math.max(actor.ch.def.capsule_height, sp.height * 0.92 * k);
    }
    function poseAncients() {
      const t = cw.time;
      for (const a of actors) {
        if (!a.vis || !a.vis.ancient || !a.vis.root.visible) continue;
        if (a.npc && a.npc.still) continue;
        poseCreature(a.vis.ancient, 'idle', t + (a.seed || 0) * 7, { seed: (a.npc && a.npc.pos[0] % 1) || 0.3 });
      }
    }
    const playerActor = actors[0];
    const follow = { position: V.copy(player.position) };
    rig.setTarget(player);
    rig.target = follow;

    // ---------------------------------------------------------------- combat world
    const cw = new C.CombatWorld(world, (Date.now() % 100000) + 1);
    playerCombat = cw.addPlayer(player);
    // Coins, the bag and worn armour (inventory.js); armour softens every hit you take.
    // Coins, the bag, worn armour and the weapon in hand (inventory.js). The game itself (this, the
    // look, where you are…) comes from a save slot (saves.js) once you pick one in the main menu;
    // until then a fresh start stands behind the menu.
    let inventory = INV.Inventory.starting();
    let questLog = new QL.QuestLog();          // quests (quests.js), kept in the save slot
    let progress = new PR.Progress();          // level, experience and stats (progression.js), kept in the slot
    let statSpeed = 1;                         // Agility: you walk and run a little faster
    let statRegen = 0, fedWell = false;        // (round 32: Intellect's health back; Flatbread's more health while it lasts)
    // Round 32: food from the fields at work: Flatbread's health comes and goes with it; Cabbage Stew gives health back
    function updateFood() {
      const well = inventory.foodHealth(cw.time) > 1;
      if (well !== fedWell) { fedWell = well; applyStats(); }
      playerCombat.bonusRegen = statRegen + inventory.foodRegen(cw.time) * playerCombat.maxHealth;
    }
    let talentTaken = 1;                       // round 21: the survival trees take a share off every hit
    playerCombat.takenMultiplier = () => inventory.damageTaken(cw.time) * talentTaken;
    playerCombat.setWeapon(inventory.equipped.weapon || CD.start.weapon);
    syncHeldWeapon();
    playerCombat.autoApproach = settings.autoApproach;
    playerCombat.autoTarget = settings.autoTarget;
    // Your stats (progression.js) with the bonuses on what you wear and hold: max health, damage
    // and attack speed with the weapon in hand, move speed, and health back every second.
    function applyStats() {
      inventory.level = progress.level;                        // (round 28: item levels are measured against yours)
      // (round 29: your path's bar: Fury, Focus or Arcana; it starts where the path says)
      const rk = CD.resource && CD.resource.kinds[inventory.cls] ? inventory.cls : null;
      if (playerCombat.resKind !== rk) { playerCombat.resKind = rk; playerCombat.res = rk ? CD.resource.kinds[rk].start || 0 : 0; }
      const e = progress.effects(inventory.gearStats());
      const tf = progress.talents.effects();                   // (round 21: health, damage taken, critical hits, lifesteal)
      e.health = Math.round(e.health * (1 + tf.health) * inventory.foodHealth(cw.time));    // (round 32: Flatbread, "Well fed")
      playerCombat.charLevel = progress.level;               // (round 14: a bandit above it won't give up)
      const share = playerCombat.maxHealth > 0 ? playerCombat.health / playerCombat.maxHealth : 1;
      playerCombat.maxHealth = e.health;
      if (!playerCombat.dead) playerCombat.health = Math.min(e.health, Math.max(1, Math.round(share * e.health)));
      playerCombat.critBonus = tf.crit;
      playerCombat.lifesteal = tf.lifesteal;
      talentTaken = 1 - tf.taken;
      // talents (2026-10-26): the tree of the weapon in hand adds damage or speed; the ability buttons
      playerCombat.statDamage = (w) => PR.Progress.damageFor(e, w) * progress.talents.damageFor(w) * inventory.weaponMult() * inventory.foodDamage(cw.time);   // (round 31: Drake Steak)
      playerCombat.attackRate = () => e.rate * progress.talents.rateFor(playerCombat.weaponId);
      // (round 42: until three abilities are learned, the first empty button holds your path's guard breaker, free to use:
      // there is something to press from level 1)
      playerCombat.abilityFor = (slot, w) => {
        const own = progress.talents.ability(slot, w);
        // (round 46, owner: "I have it from level 1 ... on other classes too": from level 3, and your path's own, whatever you hold)
        if (own || slot > 2 || !CD.breakers || !unlocked('skill') || !inventory.cls) return own;
        for (let k = 0; k < slot; k++) if (!progress.talents.ability(k, w)) return null;
        const id = CD.breakers[inventory.cls], spec = CD.specials[id];
        return spec ? { id, spec, values: Object.assign({}, spec.params), name: spec.name, slot, cooldown: spec.cooldown, power: 1, refund: 0, free: true } : null;
      };
      playerCombat.bonusRegen = statRegen = e.regen;
      statSpeed = e.speed;
      return e;
    }
    applyStats();
    const actorByCh = new Map(actors.map((x) => [x.ch, x]));
    // Enemies use the bodies too (no armour yet): race from combat_data, and their cloth colour
    // on the underwear so bandits read as one gang. Dummies stay dummies.
    const ENEMY_GENDER = { bandit: 'male', bandit_archer: 'male', brute: 'male' };
    // Bandits wear odd bits of leather (their red cloth still shows), the brute iron.
    const ENEMY_ARMOUR = { bandit: { chest: 'leather', boots: 'leather' }, bandit_archer: { gloves: 'leather', boots: 'leather' },
      brute: { chest: 'iron', gloves: 'iron', boots: 'iron' } };
    function lookOf(id) {
      const e = CD.enemies[id];
      if (e.model === 'dummy') return null;
      // Lab-only enemies carry their own look (the Sandscar bandits: dungeon_data.py)
      if (e.look) return { base: baseId(e.race, e.look.gender || 'male'), skin: e.look.skin || 0,
        overrides: e.look.cloth ? { underwear: e.look.cloth } : null, armour: e.look.cloth ? Object.assign({}, e.look.armour, { accent: e.look.cloth }) : e.look.armour || null };       // (round 42: a band wears its colour)
      const cloth = e.colors && e.colors.Cloth;
      return { base: baseId(e.race, ENEMY_GENDER[id] || 'male'), skin: id === 'brute' ? 1 : 0,
        overrides: cloth ? { underwear: cloth } : null, armour: cloth ? Object.assign({}, ENEMY_ARMOUR[id], { accent: cloth }) : ENEMY_ARMOUR[id] || null };
    }
    function addCombatActor(c) {
      const actor = { ch: c.ch, vis: null, anim: null, prev: V.copy(c.ch.position), look: null, combatant: c };
      const look = lookOf(c.id);
      actor.vis = look ? buildLook(look) : buildDummy();
      if (c.size) actor.vis.root.scale.setScalar(c.size);           // (round 13: an elite is bigger)
      placeVisual(actor);
      actors.push(actor);
      actorByCh.set(c.ch, actor);
    }
    function removeActor(ch) {
      const actor = actorByCh.get(ch);
      if (!actor) return;
      scene.remove(actor.vis.root);
      actors.splice(actors.indexOf(actor), 1);
      actorByCh.delete(ch);
      dropPlate(actor);
    }
    // The player's look: {base, skin, name}. Older saves stored {race, outfit}: keep the race.
    setLook(playerActor, { base: 'human_male', skin: MODEL.bases.human_male.skin || 0, name: '', armour: inventory.look() });
    actors.slice(1).forEach((actor, i) => setLook(actor, npcLooks[i]));
    C.placeTrainingYard(cw);
    // (2026-10-26: no bandit camp by the dig camp any more; the watchtower stands there. The
    // EnemyCamp code stays for the tests and the Godot port.)
    const arena = new C.ArenaChallenge(cw);
    // Round 24 (owner: "make the arena a quest with a cooldown"): the gate opens while the arena master's challenge is
    // under way; the fighters come at your level
    const ARENA_QUEST = 'arena_challenge';
    if (CD.quests[ARENA_QUEST]) {
      arena.allow = () => questLog.stage(ARENA_QUEST) === 'active';
      arena.levelOf = () => progress.level;
    }
    // The dungeons (dungeon.js): their bandits only exist while you are inside one. `den` is the one
    // you are in (den.id; den.active), whichever it is.
    const den = new DN.Dungeon(cw);
    const DUNGEONS = CD.dungeons || {};
    // Round 8: bandit camps out in the areas (world.js) and the places you have found and track.
    const camps = new WD.Camps(cw);
    // Round 13: the world bosses, one in each area's clearing (world.js; their fights: bossfight.js)
    const worldBosses = new WD.WorldBosses(cw);
    // (round 23: a quest's own boss is only out while that quest is under way)
    const labOpen38 = new Set();          // (round 38: quest bosses let out for the Lab, to fight their new kits)
    worldBosses.allow = (spec) => spec.opening ? !!(dis && dis.stage === 'boss') :          // (round 40: the disaster's Riftborn)
      !spec.quest || questLog.stage(spec.quest) === 'active' || labOpen38.has(spec.id);
    let atlas = new WD.Atlas();
    let roadEvent = null;               // (round 33) the road event on now: {kind, K, x, z, yaw, area, level, foes, props, people, wave, t, engaged, state}
    let trial = null, task = null;      // (round 36) the Rift Trial on now; the defend / hold / chase / rescue quest under way here
    let trialStats = { tried: 0, won: 0, best: 0 };

    // ---------------------------------------------------------------- the open land: creatures, loot, chests
    // wildlife.js runs the creatures (fighters join the combat world), inventory.js the loot bags
    // and chests. Here they get their looks.
    // (round 8: the areas' creature pockets too, each with its level, and their chests)
    // (round 20: the territories hold 12 to 20 each, so packs come in a little nearer than before; nearer still on a phone)
    const wilds = new WL.Wilds(cw, { wildlife: (ENV.wildlife || []).concat(WD.W.pockets || []), water: ENV.water }, CREATURES.species,
      { lazy: true, near: coarse ? 110 : 135, far: coarse ? 150 : 185 });
    const ALL_CHESTS = (ENV.chests || []).concat(WD.W.chests || []);
    let pickups = new INV.Pickups(ALL_CHESTS, ENV.ground_items || []);
    const creatureActors = [];
    const creatureByCh = new Map();
    function addCreature(c) {
      const vis = buildCreature(c.wild.model || c.wild.species, 0, c.profile.tint || null);
      if (c.size) vis.root.scale.setScalar(c.size);                 // (round 13: an elite is bigger)
      const actor = { kind: 'fighter', ch: c.ch, combatant: c, vis, prev: V.copy(c.ch.position), seed: c.wild.seed };
      scene.add(vis.root);
      creatureActors.push(actor);
      creatureByCh.set(c.ch, actor);
    }
    function addWalker(w) {
      const vis = buildCreature('hollowback');
      const actor = { kind: 'walker', ch: w.ch, walker: w, vis, prev: V.copy(w.ch.position), seed: w.seed };
      scene.add(vis.root);
      creatureActors.push(actor);
    }
    wilds.critters.forEach((cr, i) => {
      const vis = buildCreature(cr.species, i);
      scene.add(vis.root);
      creatureActors.push({ kind: 'critter', cr, vis, seed: cr.seed });
    });
    function removeCreature(ch) {
      const actor = creatureByCh.get(ch);
      if (!actor) return false;
      scene.remove(actor.vis.root);
      creatureActors.splice(creatureActors.indexOf(actor), 1);
      creatureByCh.delete(ch);
      dropPlate(actor);
      return true;
    }
    // What the animator should show for a fighter right now.
    function creatureState(a) {
      const c = a.combatant, w = c.wild;
      const speed = a.ch.getHorizontalSpeed();
      let st = w.anim || 'idle';
      if ((st === 'graze' || st === 'idle' || st === 'still') && speed > 0.5 && w.species !== 'shardmantis') st = 'walk';
      if (st === 'walk' && speed > 2.6) st = 'run';
      if (w.species === 'shardmantis' && st === 'attack') st = 'strike';
      return { st, speed };
    }
    function updateCreatures(alpha) {
      const cx = camera.position.x, cz = camera.position.z, t = cw.time;
      for (const a of creatureActors) {
        let x, y, z, yaw, pitch = 0, roll = 0, state, o;
        if (a.kind === 'critter') {
          const cr = a.cr;
          x = cr.pos.x; y = cr.pos.y; z = cr.pos.z; yaw = cr.yaw; roll = cr.roll || 0;
          state = cr.anim || 'idle';
          if (cr.species === 'songbird' && state === 'fly') pitch = -0.2;
          o = { speed: cr.speed, seed: a.seed };
        } else {
          const p = a.prev, c = a.ch.position;
          x = p.x + (c.x - p.x) * alpha; y = p.y + (c.y - p.y) * alpha; z = p.z + (c.z - p.z) * alpha;
          yaw = a.ch.facingYaw;
          if (a.kind === 'walker') {
            state = a.walker.anim; o = { speed: a.ch.getHorizontalSpeed(), seed: a.seed };
          } else {
            const c2 = a.combatant;
            if (c2.dead) { state = 'dead'; o = { deadFor: t - c2.deadTime, seed: a.seed }; } else {
              const cs = creatureState(a);
              state = cs.st;
              o = { speed: cs.speed, act: c2.wild.act || 0, hit: c2.hitFlash / 0.25, seed: a.seed, sink: c2.wild.sink || 0 };
              y += c2.wild.lift || 0;              // round 13: a boss leaping or up in the air (bossfight.js)
            }
          }
        }
        const d = Math.hypot(x - cx, z - cz);
        const sp = a.vis.sp;
        // (round 20: the territories put 12 to 20 in one stretch: the bigger ones drawn to 115 m, 90 on a phone; small in the haze past that)
        const range = sp.radius > 0.3 || a.vis.sid === 'bellkite' ? (coarse ? 90 : 115) : (a.vis.sid === 'butterfly' ? 30 : 50);
        a.vis.root.visible = d < range && !(a.combatant && a.combatant.vanish);
        if (!a.vis.root.visible) continue;
        a.vis.root.position.set(x, y, z);
        a.vis.visual.rotation.set(pitch, yaw, roll);
        poseCreature(a.vis, state, t + a.seed * 10, o);
      }
    }

    // Loot bags and chests.
    const sackMaterial = new THREE.MeshStandardMaterial({ color: srgb([0.52, 0.40, 0.25]), roughness: 0.9, flatShading: true });
    const tieMaterial = new THREE.MeshStandardMaterial({ color: srgb([0.80, 0.62, 0.30]), roughness: 0.6, flatShading: true });
    const glowMaterial = new THREE.MeshBasicMaterial({ color: srgb([1.0, 0.82, 0.45]), transparent: true, opacity: 0.45,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const sackGeo = new THREE.IcosahedronGeometry(0.22, 0);
    sackGeo.scale(1, 0.85, 1);
    const tieGeo = new THREE.CylinderGeometry(0.05, 0.09, 0.14, 6);
    const ringGeo = new THREE.RingGeometry(0.42, 0.62, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const propShapes = {};
    for (const id of Object.keys(ENV.props || {})) {
      const tpl = ENV.props[id];
      const raw = int16Of(tpl.p);
      const positions = new Float32Array(raw.length);
      for (let i = 0; i < raw.length; i++) positions[i] = raw[i] / 1000;
      propShapes[id] = facetGeometry(positions, bytesOf(tpl.c));
    }
    const pickupVisuals = new Map();
    // A weapon lying on the ground: its hand-held model turned so the long side lies flat.
    function weaponLying(id) {
      const w = MODEL.weapons[id];
      const g = new THREE.Group();
      if (!w) return g;
      const inner = new THREE.Group();
      w.pieces.forEach((piece, i) => inner.add(mesh(geometry('weapon:' + id + ':' + i, piece.v), material('weapon:' + id, piece.m, w.materials[piece.m]))));
      const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
      if (size.y >= size.x && size.y >= size.z) inner.rotation.z = Math.PI / 2;
      inner.rotation.x = 0.08;
      inner.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(inner);
      const mid = box.getCenter(new THREE.Vector3());
      inner.position.set(-mid.x, 0.03 - box.min.y, -mid.z);
      g.add(inner);
      return g;
    }
    let goldMat = null;
    function goldChestMaterial() {
      if (!goldMat) {
        goldMat = envMaterial.clone();
        goldMat.color = srgb([1.0, 0.78, 0.32]);
        goldMat.emissive = srgb([0.35, 0.22, 0.04]);
        goldMat.metalness = 0.45; goldMat.roughness = 0.45;
      }
      return goldMat;
    }
    // Round 14b (owner, 2026-10-27: "make a glow over drops, chests etc so you can see them"): a soft
    // column of light and a glow over every loot bag, chest and weapon on the ground, in the colour of
    // the best thing in it (grey, green, blue, purple, orange; gold for chests and coins). It goes out
    // when the chest is opened or the bag taken.
    const RARITY_ORDER = ['grey', 'green', 'blue', 'purple', 'orange'];
    const lootBeamGeo = new THREE.CylinderGeometry(0.05, 0.16, 2.8, 8, 1, true);
    lootBeamGeo.translate(0, 1.4, 0);
    let lootBeamTex = null;
    const lootBeamMats = new Map();
    function lootBeamMat(hex) {
      if (!lootBeamTex) {
        const c = document.createElement('canvas');
        c.width = 4; c.height = 64;
        const g2 = c.getContext('2d'), grad = g2.createLinearGradient(0, 0, 0, 64);
        grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.6, 'rgba(255,255,255,0.5)'); grad.addColorStop(1, 'rgba(255,255,255,1)');
        g2.fillStyle = grad; g2.fillRect(0, 0, 4, 64);
        lootBeamTex = new THREE.CanvasTexture(c);
      }
      if (!lootBeamMats.has(hex)) lootBeamMats.set(hex, new THREE.MeshBasicMaterial({ map: lootBeamTex, color: new THREE.Color(hex), transparent: true,
        opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      return lootBeamMats.get(hex);
    }
    function lootColour(p) {
      if (p.kind === 'chest') return p.gold ? '#ffcf4a' : '#ffd88a';
      let best = -1;
      for (const x of p.items || []) { const m = INV.modOf(x); best = Math.max(best, RARITY_ORDER.indexOf((m && m.r) || 'grey')); }
      if (best < 0) return '#ffd88a';                                     // only coins
      return (CD.progression.rarities[RARITY_ORDER[best]] || {}).color || '#ffffff';     // (fix: the rarities live under progression)
    }
    function pickupVisual(p) {
      const g = new THREE.Group();
      g.position.set(p.pos.x, p.pos.y, p.pos.z);
      g.rotation.y = p.yaw || 0;
      const ring = new THREE.Mesh(ringGeo, glowMaterial);
      ring.position.y = 0.03;
      g.add(ring);
      let lid = null;
      if (p.kind === 'chest') {
        const mat = p.gold ? goldChestMaterial() : envMaterial;      // round 9: the golden chest at a dungeon's end
        const base = new THREE.Mesh(propShapes.chest_base, mat);
        base.castShadow = base.receiveShadow = true;
        g.add(base);
        lid = new THREE.Group();
        lid.position.set(0, 0.54, -0.33);
        const lm = new THREE.Mesh(propShapes.chest_lid, mat);
        lm.castShadow = true;
        lid.add(lm);
        g.add(lid);
        ring.scale.setScalar(p.gold ? 2.2 : 1.5);
      } else if (p.kind === 'ground') {
        g.add(weaponLying(CD.items[INV.idOf(p.items[0])].weapon));
        ring.scale.setScalar(1.3);
      } else {
        const sack = new THREE.Mesh(sackGeo, sackMaterial);
        sack.position.y = 0.17; sack.castShadow = true;
        const tie = new THREE.Mesh(tieGeo, tieMaterial);
        tie.position.y = 0.38;
        g.add(sack, tie);
        // a weapon in the loot lies beside the bag
        const wid = p.items.map(INV.idOf).find((id) => CD.items[id].kind === 'weapon');
        if (wid) {
          const wv = weaponLying(CD.items[wid].weapon);
          wv.position.set(0.55, 0, 0.1);
          wv.rotation.y = 0.5;
          g.add(wv);
          ring.scale.setScalar(1.5);
        }
      }
      const hue = lootColour(p), beam = new THREE.Mesh(lootBeamGeo, lootBeamMat(hue));
      const halo = glowSprite(new THREE.Color(hue).toArray(), p.kind === 'chest' ? 1.8 : 1.3);
      halo.material.fog = true; halo.material.opacity = 0.55;
      halo.position.y = p.kind === 'chest' ? 1.0 : 0.6;
      beam.scale.setScalar(p.kind === 'chest' ? 1.25 : 1);
      g.add(beam, halo);
      scene.add(g);
      const v = { group: g, ring, lid, open: 0, beam, halo };
      pickupVisuals.set(p.id, v);
      return v;
    }
    for (const p of pickups.items) pickupVisual(p);
    function updatePickupVisuals(dt, t) {
      // (round 14b fix: the events are taken first, so one that goes wrong is never tried again every frame)
      const evs = pickups.events.splice(0);
      for (const ev of evs) {
        try {
          if (ev.type === 'drop') pickupVisual(ev.pickup);
          if (ev.type === 'expire' || (ev.type === 'take' && ev.pickup.kind !== 'chest')) {
            const v = pickupVisuals.get(ev.pickup.id);
            if (v && (ev.type === 'expire' || ev.pickup.open)) { scene.remove(v.group); pickupVisuals.delete(ev.pickup.id); }
          }
        } catch (err) { reportOnce('pickups', err); }
      }
      const pulse = 0.3 + 0.2 * Math.sin(t * 3);
      glowMaterial.opacity = pulse;
      for (const m of lootBeamMats.values()) m.opacity = 0.4 + 0.18 * Math.sin(t * 2.2);
      for (const p of pickups.items) {
        const v = pickupVisuals.get(p.id);
        if (!v) continue;
        if (p.kind === 'chest') {
          v.open = p.open ? Math.min(1, v.open + dt * 2.5) : 0;      // (round 14b: a chest that filled again is shut)
          v.lid.rotation.x = -1.75 * v.open * (2 - v.open);
          v.ring.visible = v.beam.visible = v.halo.visible = !p.open;
        }
      }
    }
    const npcActor = (id) => { const i = S.NPCS.findIndex((n) => n.id === id); return i < 0 ? null : actors[1 + i] || null; };
    const traderActor = npcActor(TRADER.npc);
    const questActors = {};
    for (const id of Object.keys(QUEST_GIVERS)) if (npcActor(id)) questActors[id] = npcActor(id);

    // ---------------------------------------------------------------- the people of the areas (world.js)
    // The traders, quest givers and folk of the towns and camps (make_world.py) are only in the
    // world while you are within 100 m (they go again past 130 m): bodies cost to draw and animate.
    const TRADERS = CD.traders || {};
    const traderOf = new Map();            // actor -> trader {id, name, title, greeting, stock, face}
    if (traderActor) traderOf.set(traderActor, Object.assign({ id: 'home', face: MODEL.portraitForNpc[TRADER.npc] }, TRADER));
    const areaPeople = new Map();          // npc id -> actor
    function addPerson(n) {
      const race = MODEL.bases[n.base] ? MODEL.bases[n.base].race : 'human';
      const def = Object.assign({}, S.DEFINITIONS[race + '_villager'] || S.DEFINITIONS.wanderer, { id: n.id });
      const home = V.make(...n.pos), facing = V.make(Math.sin(n.yaw), 0, Math.cos(n.yaw));
      const roles = n.roles || [n.role];                   // (round 14d: the raid's keeper both trades and gives a quest)
      const folk = roles.includes('folk');
      const controller = folk ? Object.assign(new S.WanderController(), { radius: 3 }) : StallKeeper(home, facing);
      const ch = new S.GameCharacter(def, n.pos, controller);
      ch.facingYaw = n.yaw;
      world.characters.push(ch);
      const actor = { ch, vis: null, anim: null, prev: V.copy(ch.position), look: null, npc: n };
      actors.push(actor);
      actorByCh.set(ch, actor);
      setLook(actor, { base: n.base, skin: n.skin || 0, armour: Object.assign({}, n.wear || {}), model: n.model || null, scale: n.scale || 1 });
      areaPeople.set(n.id, actor);
      if (roles.includes('trader') && TRADERS[n.trader]) traderOf.set(actor, Object.assign({ id: n.trader, face: MODEL.portraitFor[n.base] }, TRADERS[n.trader]));
      if (roles.includes('giver')) questActors[n.id] = actor;
    }
    // Round 14d: people who stand inside a dungeon (the keeper of the warden-fires in the raid's Great
    // Hall): the dungeon's `npcs`, at world positions.
    const denPeopleOf = {};
    function denPeople(id) {
      const D = DUNGEONS[id];
      if (!D) return [];
      if (!denPeopleOf[id]) denPeopleOf[id] = (D.npcs || []).map((n) => Object.assign({}, n, { pos: [D.origin[0] + n.pos[0], D.origin[1] + 0.05, D.origin[2] + n.pos[2]] }));
      return denPeopleOf[id];
    }
    function removePerson(id) {
      const actor = areaPeople.get(id);
      if (!actor) return;
      if (shopTrader && traderOf.get(actor) === shopTrader) setShop(false);
      if (dialogGiver === id) closeDialog();
      world.removeCharacter(actor.ch);
      scene.remove(actor.vis.root);
      actors.splice(actors.indexOf(actor), 1);
      actorByCh.delete(actor.ch);
      traderOf.delete(actor);
      if (questActors[id] === actor) delete questActors[id];
      areaPeople.delete(id);
    }
    // ---------------------------------------------------------------- round 18: things to find, people to bring home
    // Owner, 2026-11-01: "make a bunch more Quests around the map ' find me this item', 'bring back some guy to a camp'".
    // A 'find' quest's thing lies at its spot (the world index's quest_spots) while you are on it: a small bundle with a
    // glow over it; walk up and press G. An 'escort' quest's person waits at theirs; talk to them (G) and they follow
    // you (they keep up, and come along when you travel by waystone); at the place they're going they walk over to
    // whoever sent you, and go home when you hand the quest in. Nobody attacks them.
    const questThings = new Map(), escorts = new Map();
    const THING_NEAR = 140, PERSON_NEAR = 110;
    function makeQuestThing(qid) {
      const sp = WD.questSpot(qid), y = world.groundY(sp.pos[0], sp.pos[2]);
      const g = new THREE.Group();
      const look = CD.quests[qid].goal.shape;                   // (round 25: 'none': the thing is part of the land, a glow only)
      if (look !== 'none') {
        const shape = shapeOf(look || 'sack');
        const m = new THREE.Mesh(shape.geo, envMaterial);
        m.scale.setScalar(0.9);
        m.rotation.y = sp.yaw || 0;
        m.castShadow = true;
        g.add(m);
      }
      const halo = glowSprite([1.0, 0.85, 0.45], 1.4);
      halo.position.y = 0.6;
      g.add(halo);
      g.position.set(sp.pos[0], y, sp.pos[2]);
      scene.add(g);
      return { group: g, x: sp.pos[0], z: sp.pos[2] };
    }
    // Round 25: the fire on a beacon you lit (a find quest with `lit`): flames over its spot and a warm glow
    const questFires = new Map();
    let smokeMap = null;
    function updateQuestFires(dt) {
      for (const g of questFires.values()) {
        for (const sp of g.userData.puffs || []) {
          const t = sp.userData.t = (sp.userData.t + dt / 9) % 1;        // each puff takes 9 s from the fire to gone
          sp.position.set(t * 2.6, 2.2 + t * 15, t * 0.8);              // (drifting a little with the wind)
          const size = 1.6 + t * 6;
          sp.scale.set(size, size, 1);
          sp.material.opacity = 0.55 * Math.min(1, t * 6) * (1 - t);
        }
      }
    }
    function makeQuestFire(sp, fire) {
      const g = new THREE.Group(), y = world.groundY(sp.pos[0], sp.pos[2]);
      const { geo } = shapeOf('flame');
      for (const [dx, dz, s] of [[0, 0, 2.2], [0.35, 0.2, 1.5], [-0.3, -0.25, 1.6]]) {
        const m = new THREE.Mesh(geo, fireMaterial);
        m.position.set(dx, 0.85, dz); m.scale.setScalar(s); m.rotation.y = s * 2;
        g.add(m);
      }
      const halo = glowSprite([1.0, 0.6, 0.25], 4.5);
      halo.position.y = 2.0;
      g.add(halo);
      // and smoke: soft grey puffs that rise, grow and thin out (updateQuestFires)
      if (!smokeMap) {
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const x = c.getContext('2d'), grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = grad; x.fillRect(0, 0, 64, 64);
        smokeMap = new THREE.CanvasTexture(c);
      }
      g.userData.puffs = [];
      for (let k = 0; k < 7; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeMap, color: srgb([0.42, 0.4, 0.38]), transparent: true, depthWrite: false, opacity: 0.5 }));
        sp.userData.t = k / 7;
        g.add(sp);
        g.userData.puffs.push(sp);
      }
      // (`fire` [x, z]: where the logs are, when the spot is where you stand to light them)
      const f = fire || [sp.pos[0], sp.pos[2]];
      g.position.set(f[0], fire ? world.groundY(f[0], f[1]) : y, f[1]);
      scene.add(g);
      return g;
    }
    function findIt(qid) {
      const q = CD.quests[qid], v = questThings.get(qid);
      if (v) { scene.remove(v.group); questThings.delete(qid); }
      questLog.onFind(qid);
      sound.coin();
      afterQuest();
      toast(q.goal.found || `You found ${q.goal.item}. Take it back to ${QUEST_GIVERS[q.giver].name}.`);
      if (q.goal.lit) questSpotsAt = 0;                         // (round 25: the beacon burns from now on)
    }
    function addEscort(qid, at) {
      const q = CD.quests[qid], who = q.goal.person, sp = WD.questSpot(qid);
      const n = { id: 'escort_' + qid, role: 'escort', base: who.base, skin: who.skin || 0, wear: who.wear || {}, pos: at || sp.pos.slice(), yaw: sp.yaw || 0 };
      n.pos[1] = world.groundY(n.pos[0], n.pos[2]) + 0.05;
      const race = MODEL.bases[n.base] ? MODEL.bases[n.base].race : 'human';
      const def = Object.assign({}, S.DEFINITIONS[race + '_villager'] || S.DEFINITIONS.wanderer, { id: n.id });
      const e = { qid, goal: null, sprint: false };
      const ch = new S.GameCharacter(def, n.pos, {
        updateIntent: (c) => {                         // walk to `goal` (behind you, or to whoever sent you); else stand
          if (!e.goal) { c.setMoveInput(V.make(), false); return; }
          const dx = e.goal.x - c.position.x, dz = e.goal.z - c.position.z, d = Math.hypot(dx, dz);
          if (d < (e.goal.stop || 1.2)) { c.setMoveInput(V.make(), false); return; }
          c.setMoveInput(V.make(dx / d, 0, dz / d), d > 6);
        },
      });
      ch.facingYaw = n.yaw;
      world.characters.push(ch);
      const actor = { ch, vis: null, anim: null, prev: V.copy(ch.position), look: null, npc: n };
      actors.push(actor);
      actorByCh.set(ch, actor);
      setLook(actor, { base: n.base, skin: n.skin, armour: Object.assign({}, n.wear) });
      e.actor = actor;
      escorts.set(qid, e);
      return e;
    }
    function removeEscort(qid) {
      const e = escorts.get(qid);
      if (!e) return;
      world.removeCharacter(e.actor.ch);
      scene.remove(e.actor.vis.root);
      actors.splice(actors.indexOf(e.actor), 1);
      actorByCh.delete(e.actor.ch);
      escorts.delete(qid);
    }
    function meetEscort(qid) {
      const q = CD.quests[qid], e = escorts.get(qid);
      if (!questLog.meet(qid)) return;
      if (e && q.talk.meet) bubble(e.actor, q.talk.meet, q.goal.person.name.split(' ')[0]);
      afterQuest();
    }
    function escortHome(qid) {
      const e = escorts.get(qid);
      if (e) { e.goal = null; e.leaving = 2.5; }           // (they go home a moment after you hand it in)
    }
    // ---- Round 42 (owner, 2026-12-22: "make the questlines more interactive and with a better player experience")
    // Clues: a place you are sent to see has things to look at (goal.clues: what, and what you make of it): a glimmer
    // over each; look at them all, in any order, and you have something to tell.
    const clueThings = new Map();                       // quest id -> [{ group, x, z, k }]
    function syncClues(qid, q, p) {
      const pl = WD.place(q.goal.place), on = questLog.stage(qid) === 'active' && !den.active && pl && Math.hypot(pl.pos[0] - p.x, pl.pos[1] - p.z) < 130, have = clueThings.get(qid);
      if (!on) { if (have) { have.forEach((t) => scene.remove(t.group)); clueThings.delete(qid); } return; }
      if (!have) {
        clueThings.set(qid, q.goal.clues.map((c, k) => {
          // round the middle of the place, on dry open ground (nudged out until it is)
          let x = pl.pos[0], z = pl.pos[1], found = false;
          for (let t = 0; t < 60 && !found; t++) {
            const a = k * 2.094 + 0.5 + (t % 6) * 0.35, r = Math.min(pl.r || 14, 7) * 0.8 + Math.floor(t / 6) * 1.2;
            x = pl.pos[0] + Math.cos(a) * r; z = pl.pos[1] + Math.sin(a) * r;
            const y = world.groundY(x, z), wl = frontier.waterAt(x, z);
            found = (wl === null || wl - y < 0.7 || t > 45) && !world.nearbyBlocks(x, z, 1.4).some((b) => b.sphereHit(V.make(x, y + 0.9, z), 0.7));
          }
          const g = new THREE.Group(), y = Math.max(world.groundY(x, z), frontier.waterAt(x, z) || -1e9);
          const halo = glowSprite([0.55, 0.92, 1.0], 1.5); halo.position.y = 1.0; g.add(halo);
          const gem = new THREE.Mesh(CRYSTAL_GEO, new THREE.MeshStandardMaterial({ color: srgb([0.6, 0.9, 1.0]), emissive: srgb([0.3, 0.65, 0.8]), flatShading: true, roughness: 0.3 }));
          gem.scale.set(0.2, 0.32, 0.2); gem.position.y = 1.0; g.add(gem);
          g.position.set(x, y, z); g.userData.gem = gem;
          scene.add(g);
          return { group: g, x, z, k };
        }));
      }
      const seen = questLog.clues(qid);
      for (const t of clueThings.get(qid)) { t.group.visible = !seen.includes(t.k); t.group.userData.gem.rotation.y = cw.time * 1.4; }
    }
    function lookAtClue(qid, k) {
      const q = CD.quests[qid], c = q.goal.clues[k];
      if (!questLog.onClue(qid, k)) return;
      sound.bell(player.position);
      const left = q.goal.clues.length - questLog.clues(qid).length;
      toast(`${c.text}${left ? '' : ` That is all there is to see: tell ${QUEST_GIVERS[QL.QuestLog.handInTo(qid)].name.split(' ')[0]}.`}`);
      logEvent('clue', `${q.name}: ${c.name}`);
      questSpotsAt = 0; reachTimer = 0;
      afterQuest();
    }
    // The leader: the last of a "defeat" quest is not one more of the same: whoever leads them comes for you (elite, with a
    // name), where the last one fell.
    const leaders = new Map();                          // quest id -> combatant
    let leaderAt = null;
    function leaderDue(fallen) {
      for (const [qid, q] of Object.entries(CD.quests)) {
        if (!q.goal.leader || questLog.stage(qid) !== 'active' || questLog.count(qid) < q.goal.count - 1) continue;
        const kind = fallen.wild ? fallen.wild.species : fallen.id, group = fallen.profile && fallen.profile.group;
        if (q.goal.faction ? q.goal.faction !== group : q.goal.species !== kind) continue;
        const now = leaders.get(qid);
        if (now && !now.dead && cw.combatants.indexOf(now) >= 0) continue;
        const at = V.copy(fallen.ch.position), level = fallen.level || 1;
        leaders.set(qid, null);
        leaderAt = { qid, at, level, t: 1.6 };
      }
    }
    function updateLeaders(dt) {
      if (!leaderAt || (leaderAt.t -= dt) > 0 || playerCombat.dead || den.active) return;
      const L = leaderAt, q = CD.quests[L.qid], g = q.goal, p = player.position;
      leaderAt = null;
      if (questLog.stage(L.qid) !== 'active') return;
      let dx = L.at.x - p.x, dz = L.at.z - p.z; const d = Math.hypot(dx, dz) || 1;
      if (Math.hypot(dx, dz) < 0.5) { dx = Math.sin(player.facingYaw); dz = Math.cos(player.facingYaw); } else { dx /= d; dz /= d; }
      let x = p.x + dx * 9, z = p.z + dz * 9;
      if (frontier.inside(x, z) && frontier.waterAt(x, z) !== null) { x = L.at.x; z = L.at.z; }
      let c;
      if (g.faction) { const id = CD.enemies[g.faction + '_brute'] ? g.faction + '_brute' : Object.keys(CD.enemies).find((k) => CD.enemies[k].group === g.faction); c = cw.spawn(id, [x, world.groundY(x, z) + 0.05, z], { yaw: Math.atan2(p.x - x, p.z - z), leash: 45, despawn: true, level: L.level }); }
      else c = wilds.summon({ level: L.level, members: [], species: g.species, pos: [x, 0, z], r: 12, packState: { alert: true, dart: null, dartUntil: 0 } }, g.species, [x, 0, z], playerCombat);
      C.makeElite(c);
      c.name = g.leader; c.struck = true; c.questLeader = L.qid;
      if (g.faction) cw.becomeHostile(c, playerCombat);
      leaders.set(L.qid, c);
      handleCombatEvents();
      sound.roar(c.ch.position, 0.8);
      toast(`${g.leader} has had enough of you. Bring ${g.faction ? 'them' : 'it'} down!`);
      logEvent('leader', `${q.name}: ${g.leader}`);
    }
    // Word by runner: what you have done for most people can be paid out where you stand (not the story, a choice, an
    // escort or things they are waiting for): the button in your quest list.
    const canSend = (qid) => { const q = CD.quests[qid]; return !!q && questLog.stage(qid) === 'ready' && !q.main && !q.opening && !q.choices && !q.card && !q.turn_in && !q.then && !q.ancient && !['bring', 'escort', 'persuade', 'talk', 'find', 'arena'].includes(q.goal.kind); };
    function sendWord(qid) {
      if (!canSend(qid)) return false;
      if (playerCombat.inCombat()) { toast('Not in the middle of a fight.'); return false; }
      const q = CD.quests[qid], paid = questLog.reward(qid), items = questLog.rewardItems(qid, inventory);
      inventory.stampIl = INV.clampIl(Math.max(1, q.level || progress.level));
      const r = questLog.handIn(qid, inventory, progress);
      if (r === 'full') { toast('No room in your bags for the reward.'); return false; }
      if (r !== 'ok') return false;
      lootPop({ items, coins: paid.coins }, q.name);
      if (paid.coins) sound.coin();
      if (paid.xp) floatText(player.position, `+${paid.xp} XP`, 'xp', 2.5);
      afterInventory(); afterQuest(); afterProgress();
      toast(`A runner takes word to ${QUEST_GIVERS[q.giver].name}, and brings back your reward.`);
      return true;
    }
    let questSpotsAt = 0;
    function updateQuestSpots(dt) {
      updateLeaders(dt);
      // (every frame: the followers' steps; every half second: what should be in the world)
      for (const [qid, e] of escorts) {
        const ch = e.actor.ch, p = player.position, q = CD.quests[qid];
        if (e.leaving !== undefined && (e.leaving -= dt) <= 0) { removeEscort(qid); continue; }
        if (questLog.stage(qid) === 'active' && questLog.following(qid)) {
          const back = V.make(p.x - Math.sin(player.facingYaw) * 2.2, 0, p.z - Math.cos(player.facingYaw) * 2.2);
          e.goal = { x: back.x, z: back.z, stop: 0.8 };
          const far = Math.hypot(ch.position.x - p.x, ch.position.z - p.z);
          if (far > 40 && !den.active) {                       // (you ran ahead, or travelled: they catch up)
            ch.position = V.make(back.x, world.groundY(back.x, back.z) + 0.05, back.z);
            ch.velocity = V.make();
            e.actor.prev = V.copy(ch.position);
          }
          const to = WD.place(q.goal.to);
          if (to && Math.hypot(ch.position.x - to.pos[0], ch.position.z - to.pos[1]) < to.r + 6) {
            questLog.arrive(qid);
            if (q.talk.home) bubble(e.actor, q.talk.home, q.goal.person.name.split(' ')[0]);
            afterQuest();
          }
        } else if (questLog.stage(qid) === 'ready') {
          const g = giverAt(QL.QuestLog.handInTo(qid));            // (round 25: whoever it is handed in to)
          e.goal = g ? { x: g.x + 1.6, z: g.z + 1.2, stop: 1.0 } : null;
        }
      }
      if ((questSpotsAt -= dt) > 0) return;
      questSpotsAt = 0.5;
      const p = player.position;
      for (const [qid, q] of Object.entries(CD.quests)) {
        const g = q.goal;
        if (g.clues) { syncClues(qid, q, p); continue; }                    // (round 42)
        if (g.kind !== 'find' && g.kind !== 'escort') continue;
        const st = questLog.stage(qid), sp = WD.questSpot(qid);
        if (!sp) continue;
        const d = Math.hypot(sp.pos[0] - p.x, sp.pos[2] - p.z);
        if (g.kind === 'find') {
          if (g.lit) {                                            // (round 25: a fire you lit stays burning)
            const burn = (st === 'ready' || st === 'done') && !den.active && d < 260;
            if (burn && !questFires.has(qid)) questFires.set(qid, makeQuestFire(sp, g.fire));
            if (!burn && questFires.has(qid)) { scene.remove(questFires.get(qid)); questFires.delete(qid); }
          }
          const want = st === 'active' && !den.active && d < THING_NEAR;
          if (want && !questThings.has(qid)) questThings.set(qid, makeQuestThing(qid));
          if (!want && questThings.has(qid)) { scene.remove(questThings.get(qid).group); questThings.delete(qid); }
          continue;
        }
        const following = questLog.following(qid), e = escorts.get(qid);
        if (e && e.leaving !== undefined) continue;
        if (st === 'active' && !following) {                      // waiting at their spot while you are near
          if (!e && d < PERSON_NEAR && !den.active) addEscort(qid);
          else if (e && d > PERSON_NEAR + 30) removeEscort(qid);
        } else if (st === 'active' && following) {               // (a loaded game: they are with you)
          if (!e && !den.active) addEscort(qid, [p.x - 2, p.y, p.z - 2]);
        } else if (st === 'ready') {                              // home: by whoever sent you, while you are near
          const giv = giverAt(QL.QuestLog.handInTo(qid)), dg = giv ? Math.hypot(giv.x - p.x, giv.z - p.z) : 1e9;
          if (!e && giv && dg < PERSON_NEAR && !den.active) addEscort(qid, [giv.x + 1.6, 0, giv.z + 1.2]);
          else if (e && dg > PERSON_NEAR + 30) removeEscort(qid);
        } else if (e) removeEscort(qid);
      }
    }

    let peopleTimer = 0;
    // (round 44: `before`: only while that quest has not been taken; and nobody by the wagon but the disaster's own people)
    const personShown = (n) => !(n.place === 'o25_wreck' && (mode === 'intro' || (dis && dis.stage !== 'done'))) && (!n.before || questLog.stage(n.before) === 'offered') && (!n.after || questLog.stage(n.after) === 'done') && (!n.until || questLog.stage(n.until) !== 'done');
    function updatePeople(dt) {
      peopleTimer -= dt;
      if (peopleTimer > 0) return;
      peopleTimer = 0.5;
      const inDen = den.active ? denPeople(den.id) : null;
      // (round 26: some only stand there from a step of the story on: `after`, or until one: `until`)
      const want = new Set(inDen ? inDen.map((n) => n.id) : WD.npcsNear(player.position, areaPeople).filter(personShown).map((n) => n.id));
      for (const id of [...areaPeople.keys()]) if (!want.has(id) && !id.startsWith('event_')) removePerson(id);     // (round 33: a road event's people)
      for (const n of inDen || WD.W.npcs || []) if (want.has(n.id) && !areaPeople.has(n.id)) addPerson(n);
      if (inDen) greetInDen(inDen);
    }
    // Round 14d: the keeper calls out to you the first time you come near on each visit (what she says
    // follows the raid: the seal shut, the seal open, the bottom cleared).
    const greeted = new Set();
    function greetInDen(list) {
      for (const n of list) {
        const a = areaPeople.get(n.id);
        if (!a || !n.greet || greeted.has(n.id)) continue;
        if (Math.hypot(a.ch.position.x - player.position.x, a.ch.position.z - player.position.z) > 13) continue;
        greeted.add(n.id);
        const key = story.flags.has('raid_done') ? 'done' : den.sealOpen() ? 'open' : 'shut';
        if (n.greet[key]) bubble(a, n.greet[key], n.name.split(' ')[0]);
      }
    }
    // Where a quest giver stands (the one in the dig camp, or one out in a town, there or not yet).
    function giverAt(gid) {
      const a = questActors[gid];
      if (a) return { x: a.ch.position.x, z: a.ch.position.z };
      const n = (WD.W.npcs || []).find((x) => x.id === gid);
      if (n) return { x: n.pos[0], z: n.pos[2] };
      // round 14d: someone who stands inside a dungeon (the raid's keeper): its way in
      const D = Object.values(DUNGEONS).find((d) => (d.npcs || []).some((x) => x.id === gid));
      return D && D.mouth ? { x: D.mouth.enter[0], z: D.mouth.enter[2] } : null;
    }
    // Combat options are settings (all slots); weapon levels and difficulty belong to the game.
    function saveCombatSettings() {
      settings.autoApproach = playerCombat.autoApproach;
      settings.autoTarget = playerCombat.autoTarget;
      saves.storeSettings(settings);
      saveGame();
    }

    // ---------------------------------------------------------------- tuning (Lab tools → Tune)
    const sliders = {};
    const sliderBox = $('sliders');
    for (const [prop, label, min, max, step] of S.TUNABLES) {
      const wrap = document.createElement('div');
      wrap.className = 'slider';
      wrap.innerHTML = `<label for="t-${prop}">${label}</label><output id="o-${prop}" for="t-${prop}"></output>` +
        `<input type="range" id="t-${prop}" min="${min}" max="${max}" step="${step}">`;
      sliderBox.appendChild(wrap);
      const range = wrap.querySelector('input');
      const out = wrap.querySelector('output');
      range.addEventListener('input', () => {
        player.def[prop] = parseFloat(range.value);
        out.textContent = formatValue(player.def[prop]);
        store(currentTuning());
      });
      sliders[prop] = { range, out };
    }
    function formatValue(v) { return (Math.round(v * 100) / 100).toFixed(2); }
    function currentTuning() {
      const t = {};
      for (const [prop] of S.TUNABLES) t[prop] = player.def[prop];
      return t;
    }
    function applyTuning(values) {
      if (!values) return;
      for (const [prop, , min, max] of S.TUNABLES) {
        const v = Number(values[prop]);
        if (Number.isFinite(v)) player.def[prop] = Math.min(max, Math.max(min, v));
      }
    }
    function syncSliders() {
      for (const [prop] of S.TUNABLES) {
        sliders[prop].range.value = player.def[prop];
        sliders[prop].out.textContent = formatValue(player.def[prop]);
      }
    }
    applyTuning(saved.tuning || loadStored());
    syncSliders();

    const stats = $('stats');
    const statRows = {};
    for (const [key, label] of [['state', 'State'], ['speed', 'Speed'], ['floor', 'On floor'],
      ['dash', 'Dash ready in'], ['pos', 'Position'], ['fps', 'Frame rate'], ['res', 'Resolution'], ['draws', 'Draw calls'], ['tris', 'Triangles drawn']]) {
      const dt = document.createElement('dt'); dt.textContent = label;
      const dd = document.createElement('dd');
      stats.append(dt, dd);
      statRows[key] = dd;
    }

    function godotNumber(v) {
      const r = Math.round(v * 1000) / 1000;
      return Number.isInteger(r) ? r.toFixed(1) : String(r);
    }
    const copyBox = $('copy-box');
    $('copy-btn').addEventListener('click', () => {
      const text = '# Paste over the matching lines in data/characters/wanderer.tres\n' +
        S.TUNABLES.map(([prop]) => `${prop} = ${godotNumber(player.def[prop])}`).join('\n');
      copyBox.value = text;
      const showBox = () => {
        copyBox.hidden = false;
        copyBox.focus();
        copyBox.select();
        toast('Copying is blocked here. Select the text below and copy it.');
      };
      try {
        navigator.clipboard.writeText(text).then(() => {
          copyBox.hidden = false;
          toast('Copied. Paste it into data/characters/wanderer.tres');
        }, showBox);
      } catch (e) { showBox(); }
    });
    $('reset-btn').addEventListener('click', () => {
      applyTuning(S.DEFINITIONS.wanderer);
      syncSliders();
      clearStore();
      toast('Values reset to the Godot defaults');
    });
    $('respawn-btn').addEventListener('click', () => respawn('Back at the start'));

    // ---------------------------------------------------------------- Character panel
    // Laid out after the owner's character-selection mock-up: race list with portraits, gender,
    // skin, name. Bodies only for now (no armour); the meter shows the 3,300-triangle budget.
    const wardrobeEl = $('wardrobe');
    const raceRows = {}, genderButtons = {};
    function lookOfPlayer() { return playerActor.look; }
    for (const race of MODEL.races) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'race-row';
      row.innerHTML = `<img alt=""><span>${MODEL.raceNames[race]}</span>`;
      row.addEventListener('click', () => {
        const gender = MODEL.bases[lookOfPlayer().base].gender;
        const base = baseId(race, gender);
        applyPlayerLook({ base, skin: MODEL.bases[base].skin || 0 });
        row.blur();
      });
      $('race-list').appendChild(row);
      raceRows[race] = row;
    }
    for (const [gender, label] of [['male', 'Male ♂'], ['female', 'Female ♀']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      b.textContent = label;
      b.addEventListener('click', () => {
        const base = baseId(MODEL.bases[lookOfPlayer().base].race, gender);
        applyPlayerLook({ base, skin: MODEL.bases[base].skin || 0 });
        b.blur();
      });
      $('gender-picks').appendChild(b);
      genderButtons[gender] = b;
    }
    function stepSkin(step) {
      const look = lookOfPlayer(), n = MODEL.bases[look.base].skins.length;
      applyPlayerLook({ base: look.base, skin: ((look.skin || 0) + step + n) % n });
    }
    $('skin-prev').addEventListener('click', () => stepSkin(-1));
    $('skin-next').addEventListener('click', () => stepSkin(1));
    const nameInput = $('name-input');
    nameInput.addEventListener('input', () => {
      playerActor.look.name = nameInput.value.trim().slice(0, 18);
      syncPlayerName();
    });
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); beginGame(); } });
    function applyPlayerLook(look) {
      setLook(playerActor, Object.assign({ name: playerActor.look ? playerActor.look.name : '' }, look, { armour: inventory.look() }));
      syncWardrobe();
    }
    function syncPlayerName() {
      $('me-name').textContent = playerActor.look.name || 'You';
    }
    function syncWardrobe() {
      const look = playerActor.look, b = MODEL.bases[look.base];
      for (const race of MODEL.races) {
        const row = raceRows[race];
        row.setAttribute('aria-pressed', String(race === b.race));
        row.querySelector('img').src = portraitOf(MODEL.portraitFor[baseId(race, b.gender)]);
      }
      for (const g of Object.keys(genderButtons)) genderButtons[g].setAttribute('aria-pressed', String(g === b.gender));
      $('portrait-img').src = portraitOf(MODEL.portraitFor[look.base]);
      $('portrait-img').alt = `${MODEL.raceNames[b.race]} portrait`;
      $('race-name').textContent = MODEL.raceNames[b.race];
      $('race-tagline').textContent = MODEL.raceTaglines[b.race];
      $('skin-n').textContent = `${(look.skin || 0) + 1} / ${b.skins.length}`;
      $('skin-swatch').style.background = `rgb(${b.skins[look.skin || 0].map((c) => Math.round(c * 255)).join(',')})`;
      if (document.activeElement !== nameInput) nameInput.value = look.name || '';
      $('me-portrait').src = portraitOf(MODEL.portraitFor[look.base]);
      syncPlayerName();
      const vis = playerActor.vis, all = vis.bodyTris + (vis.gearTris || 0);
      $('meter-body').style.width = Math.min(100, all / MODEL.budget * 100) + '%';
      $('meter-split').textContent = `body ${vis.bodyTris.toLocaleString('en')} · armour ${(vis.gearTris || 0).toLocaleString('en')}`;
      $('meter-total').textContent = `${all.toLocaleString('en')} / ${MODEL.budget.toLocaleString('en')}`;
    }
    syncWardrobe();
    // While you play the card is a sheet: who you are, difficulty, slot, time played.
    function syncSheet() {
      const b = MODEL.bases[playerActor.look.base];
      $('sheet-name').textContent = playerActor.look.name || 'Wanderer';
      $('sheet-line').textContent = `${MODEL.raceNames[b.race]} · ${cw.diff().name}` +
        (activeSlot ? ` · slot ${ROMAN[activeSlot]} · played ${SV.playedText(played)}` : '');
      renderStats();
    }

    // ---------------------------------------------------------------- level, experience, stats
    // Owner, round 7: Strength, Agility and Intellect start at 5; every level gives a point. The
    // Character card shows them with a + each while you have points; a gold + on your portrait and
    // on the Character icon says you have some to spend.
    const PG = CD.progression;
    const num = (n) => Math.round(n).toLocaleString('en');
    const pct = (k) => (k >= 1 ? '+' : '-') + Math.abs(Math.round((k - 1) * 100)) + '%';
    const STAT_TEXT = PG.stat_text;
    // (round 32: a point is worth a little less each level past 10, as gear brings more of them: say what it does now)
    function statText(st, e) {
      const k = PG.per_point, sc = e.scale || 1, f = (v, d = 1) => (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toString();
      if (sc >= 0.999) return STAT_TEXT[st];
      const at = progress.level;
      if (st === 'str') return `Melee damage +${f(k.str.melee_damage * 100 * sc, 2)}% and health +${f(k.str.health * sc)} for each point above 5, at level ${at}.`;
      if (st === 'agi') return `Attack speed +${f(k.agi.attack_speed * 100 * sc, 2)}% and move speed +${f(k.agi.move_speed * 100 * sc, 2)}% for each point above 5, at level ${at} (move speed at most +${Math.round((PG.stat_scale.speed_max || 0) * 100)}%).`;
      return `Staff and wand damage +${f(k.int.magic_damage * 100 * sc, 2)}%, and +${f(k.int.regen * sc, 2)} health a second, for each point above 5, at level ${at}.`;
    }
    function renderStats() {
      const gear = inventory.gearStats(), e = progress.effects(gear);
      const path = progress.talents.cls && (CD.talents.classes || {})[progress.talents.cls];
      $('sheet-level').textContent = `Level ${progress.level}` + (path ? ` ${path.name}` : '') + (progress.atCap() ? ' · the cap for now' : '');
      $('sheet-xp-fill').style.width = (progress.share() * 100) + '%';
      $('sheet-xp').textContent = progress.atCap() ? 'As far as it goes for now.' :
        `${num(progress.xp)} / ${num(progress.toNext())} experience to level ${progress.level + 1}`;
      const pts = $('stat-points');
      pts.textContent = progress.points ? `· ${progress.points} point${progress.points > 1 ? 's' : ''} to spend` : '';
      pts.className = progress.points ? 'has' : '';
      const list = $('stat-list');
      list.textContent = '';
      for (const st of PR.STATS) {
        const row = document.createElement('div');
        row.className = 'stat';
        const bonus = gear[st] ? `<small title="from your gear">+${gear[st]}</small>` : '';
        row.innerHTML = `<b>${IC.statIcon(st)}${PG.stat_names[st]}</b><span class="v">${e.stats[st] - (gear[st] || 0)}${bonus}</span>` +
          `<button type="button" aria-label="Put a point into ${PG.stat_names[st]}">+</button><p>${statText(st, e)}</p>`;
        const btn = row.querySelector('button');
        btn.disabled = progress.points <= 0;
        btn.title = progress.points > 0 ? `Put a point into ${PG.stat_names[st]}` : 'You get a point with every level';
        btn.addEventListener('click', () => {
          if (!progress.spend(st)) return;
          sound.equip('leather');
          afterProgress();
          const again = $('stat-list').querySelectorAll('.stat button')[PR.STATS.indexOf(st)];
          if (again && !again.disabled) again.focus({ preventScroll: true });
        });
        list.appendChild(row);
      }
      $('derived').innerHTML = `<dt>Gear score</dt><dd>${inventory.gearScore()}</dd><dt>Armour</dt><dd>${inventory.armour()}</dd>` +
        `<dt>Health</dt><dd>${e.health}</dd><dt>Melee damage</dt><dd>${pct(e.melee * inventory.weaponMult())}</dd>` +
        `<dt>Attack speed</dt><dd>${pct(e.rate)}</dd><dt>Staff, wand</dt><dd>${pct(e.magic)}</dd>` +
        `<dt>Move speed</dt><dd>${pct(e.speed)}</dd><dt>Health back</dt><dd>${(Math.round(e.regen * 100) / 100)}/s</dd>`;
    }
    let onProgress = null;
    // Your level on the portrait, experience under your health, the gold + when you have points.
    function syncProgress() {
      $('me-level').textContent = progress.level;
      $('xp-fill').style.width = (progress.share() * 100) + '%';
      $('xp-bar').title = progress.atCap() ? `Level ${progress.level}: the cap for now` :
        `Level ${progress.level}: ${num(progress.xp)} / ${num(progress.toNext())} experience`;
      const n = progress.points, has = n > 0, words = `${n} stat point${n > 1 ? 's' : ''} to spend`;
      $('me-points').hidden = !has;
      $('rail-points').hidden = !has;
      $('me-face').title = has ? `Bag (I). The gold +: ${words} (Character, C)` : 'Bag (I)';
      $('look-btn').title = has ? `Character and stats (C): ${words}` : 'Character and stats (C)';
      const tp = progress.talentPoints();
      $('rail-talents').hidden = tp <= 0;
      $('talent-btn').title = tp > 0 ? `Talents (K): ${tp} point${tp > 1 ? 's' : ''} to spend` : 'Talents: Melee, Ranged, Magic (K)';
      if (!wardrobeEl.hidden && mode === 'play') renderStats();
      if (onProgress) onProgress();          // the talent card and the ability buttons (once they exist)
    }
    syncProgress();
    // After experience or stats change: level-up moments, stats into combat, the HUD, save.
    // Round 27 (owner: "rejig stuff to look more high end ... wow combined with mu and gta"): a region or a capital
    // you come into, and a quest you finish, get a big title in the middle of the view for a few seconds (the toast
    // stays for everything else).
    let zoneTimer = 0, questBannerTimer = 0;
    function zoneBanner(name, sub, line) {
      const el = $('zone-banner');
      $('zone-name').textContent = name; $('zone-sub').textContent = sub || ''; $('zone-line').textContent = line || '';
      el.hidden = false; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
      clearTimeout(zoneTimer); zoneTimer = setTimeout(() => { el.hidden = true; el.classList.remove('on'); }, 5500);
      logEvent('place', `${name}: ${sub || ''}`);
    }
    // (round 46) a dungeon quest's goal met, there at the bottom: a moment of its own, a purse, and the way out
    function questFulfilled(q, name) {
      const kick = $('quest-banner').querySelector('.qb-kicker'), D = DUNGEONS[q.goal.dungeon], xp = Math.round((q.reward.xp || 0) * 0.25);
      kick.textContent = 'Task fulfilled';
      questBanner({ name: q.name });
      setTimeout(() => { kick.textContent = 'Quest complete'; }, 3600);
      if (xp && !progress.atCap()) { progress.gain(xp); floatText(player.position, `+${xp} XP`, 'xp', 2.6); setTimeout(afterProgress, 0); }
      setTimeout(() => toast(`${D ? D.name : 'It'} is done. ${name} is waiting to hear it: climb out by the light past the bottom.`), 3800);
    }
    function questBanner(q) {
      const el = $('quest-banner');
      $('qb-name').textContent = q.name;
      el.hidden = false; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
      clearTimeout(questBannerTimer); questBannerTimer = setTimeout(() => { el.hidden = true; el.classList.remove('on'); }, 3500);
    }
    const levelupEl = $('levelup');
    let levelupTimer = 0;
    function showLevelUp(level, talent) {
      if (quiet()) { setTimeout(() => showLevelUp(level, talent), 1200); return; }        // (round 46: after the fight)
      $('levelup-text').textContent = `Level ${level}`;
      $('levelup-sub').textContent = progress.atCap() && !talent ? 'The cap for now' :
        talent ? `+1 stat point · +1 talent point · ${touchMode ? 'Talents (the branching icon)' : 'Talents (K)'}` :
        `+1 stat point · ${touchMode ? 'tap the gold +' : 'Character (C)'}`;
      levelupEl.hidden = false;
      levelupEl.style.animation = 'none';
      void levelupEl.offsetWidth;
      levelupEl.style.animation = '';
      clearTimeout(levelupTimer);
      levelupTimer = setTimeout(() => { levelupEl.hidden = true; }, 3300);
    }
    // Round 14b: your path (the first talent) decides what you may wear and hold: what isn't for it goes
    // into the bag, and you take up one of its weapons (or its plain starter weapon).
    function syncClass(announce) {
      const cls = progress.talents.cls;
      if (inventory.cls === cls) return;
      const P = (CD.talents.classes || {})[cls];
      const r = inventory.takePath(cls, P ? P.starter : null);
      if (announce && P) toast(`You are a ${P.name} now. ${P.text}${r.removed.length ? ' What you can\'t use went into your bag.' : ''}`);
      afterInventory();
    }
    function afterProgress() {
      let up = false;
      for (const ev of progress.events) if (ev.type === 'level') { up = true; showLevelUp(ev.level, ev.talent); unlocksAt(ev.level); }
      if (up) renderTracker();                              // (round 46: "first reach level 6 (you are 5)")
      progress.events.length = 0;
      syncClass(true);
      applyStats();
      if (up) {
        playerCombat.health = playerCombat.maxHealth;          // a new level: back to full health
        floatText(player.position, 'Level up!', 'crit', 2.6);
        sound.levelUp();
        if (!quiet()) setTimeout(() => narrate('level_up'), 1600);          // (round 41)
      }
      syncProgress();
      saveGame();
    }

    // ---------------------------------------------------------------- the menu rail
    // Icon buttons on the left: the main menu (☰), Bag (I), Character (C) and Settings (O: sound,
    // game, controls, and the Lab tools: weapons, travel, tuning). One card at a time; the trader's
    // card opens on the right, so you can sell from the bag beside it.
    const narrow = () => app.clientWidth < 560;
    const freeMouse = () => { if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock(); };
    const PANELS = {
      bag: { el: $('bag'), btn: $('me-face') },             // your portrait opens the bag
      wardrobe: { el: $('wardrobe'), btn: $('look-btn') },
      settings: { el: $('settings'), btn: $('menu-btn') },     // (round 21: one menu, the button at the top left)
      talents: { el: $('talents'), btn: $('talent-btn') },
    };
    const onPanelOpen = {};               // name -> refresh function (filled in below)
    let openName = null;
    function setTab(name, tab) {
      const el = PANELS[name].el;
      for (const b of el.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
      for (const pane of el.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== tab;
      PANELS[name].tab = tab;
    }
    function openPanel(name, tab) {
      if (name !== openName) uiSound(name ? 'open' : 'close');          // (round 41)
      for (const [k, p] of Object.entries(PANELS)) {
        p.el.hidden = k !== name;
        p.btn.setAttribute('aria-pressed', String(k === name));
      }
      openName = name;
      app.classList.toggle('bag-open', name === 'bag');
      if (!name) return;
      if (tab && !LAB && (tab === 'weapons' || tab === 'travel' || tab === 'tune')) tab = 'saves';     // (round 39)
      if (tab) setTab(name, tab);
      if (onPanelOpen[name]) onPanelOpen[name]();
      if (narrow() || name !== 'bag') setShop(false);      // the trader's card shares the left side with these
      freeMouse();
    }
    // The key or button for a card toggles it; asking for another page of an open card switches page.
    function togglePanel(name, tab) {
      if (openName === name && (!tab || PANELS[name].tab === tab)) openPanel(null);
      else openPanel(name, tab);
    }
    for (const [name, p] of Object.entries(PANELS)) {
      // the gold + on your portrait goes to your stats; the rest of the portrait to the bag
      // (round 21: the menu button has its own: it opens the menu on its Game page, toggleMenu below)
      if (name !== 'settings') p.btn.addEventListener('click', (e) => { togglePanel(name === 'bag' && e.target.closest('.pip') ? 'wardrobe' : name); p.btn.blur(); });
      for (const b of p.el.querySelectorAll('[data-tab]')) {
        b.addEventListener('click', () => { setTab(name, b.dataset.tab); if (onPanelOpen[name]) onPanelOpen[name](); b.blur(); });
      }
      const first = p.el.querySelector('[data-tab]');
      if (first) setTab(name, first.dataset.tab);
    }
    onPanelOpen.wardrobe = () => { syncWardrobe(); syncSheet(); };

    // ---------------------------------------------------------------- talents (2026-10-26)
    // One tree on the card at a time (Melee, Ranged, Magic: tabs, the weapon's tree first). A talent
    // that can be learned now glows; click it to learn it.
    // Round 21: your path's two trees, damage and survival, each a column of twelve learned from the top down, most
    // with ranks; abilities on your four buttons in the order you learn them, the ultimate always the fourth.
    function renderTalents() {
      const T = CD.talents.trees, tal = progress.talents, C = CD.talents.classes || {};
      const trees = tal.cls ? TL.treesOf(tal.cls) : TL.TREE_IDS;
      if (!PANELS.talents.tab || !trees.includes(PANELS.talents.tab)) PANELS.talents.tab = trees[0];
      const tree = PANELS.talents.tab;
      const free = progress.talentPoints(), next = TL.nextPointLevel(progress.level);
      $('tal-points').innerHTML = free > 0 ? `<b>${free}</b> talent point${free > 1 ? 's' : ''} to spend.` :
        progress.level < CD.talents.first_at ? `Your first talent point comes at level ${CD.talents.first_at}.` :
        next <= CD.progression.level_cap ? `No points to spend. The next one comes at level ${next}.` : 'Every point is spent.';
      const tabs = PANELS.talents.el.querySelector('.tabs');
      if (tabs.dataset.trees !== trees.join()) {
        tabs.dataset.trees = trees.join();
        tabs.innerHTML = trees.map((id) => `<button class="pick" type="button" data-tab="${id}"></button>`).join('');
        for (const b of tabs.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { setTab('talents', b.dataset.tab); renderTalents(); });
      }
      for (const b of tabs.querySelectorAll('[data-tab]')) {
        const id = b.dataset.tab, n = tal.spentIn(id);
        b.setAttribute('aria-pressed', String(id === tree));
        b.innerHTML = `${IC.treeIcon(id)}${T[id].name} <small>${T[id].focus === 'damage' ? 'damage' : 'survival'}</small>${n ? ` <b>${n}</b>` : ''}`;
      }
      const w = playerCombat.weaponId, mine = TL.classOfWeapon(w) === T[tree].cls;
      const mixed = tal.cls && TL.treesOf(tal.cls).every((id) => tal.spentIn(id) > 0);
      const path = tal.cls ? ` Your path: ${C[tal.cls].name}.` : ' Your first talent picks your path for good.';
      $('tal-blurb').textContent = T[tree].blurb + path + (mixed ? ' Points in both trees: abilities from both, but no ultimate.' : '');
      const list = $('tal-list');
      list.innerHTML = '';
      const buttons = tal.buttons();
      tal.list(tree, progress.level).forEach((row, i) => {
        const t = row.t, li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tal ' + t.kind + (row.full ? ' learned' : row.rank ? ' part' : '') + (row.next ? ' next' : row.locked ? ' locked' : '');
        let form = '';
        if (t.kind !== 'passive') {
          const wid = mine ? w : T[tree].weapons[0];
          const on = buttons.indexOf(t.id);
          const where = on >= 0 ? `button ${on + 1}` : t.kind === 'ultimate' ? 'button 4' : 'a free button';
          form = `<small>${t.kind === 'ultimate' ? 'Ultimate' : 'Ability'} · ${TL.abilityName(t.forms[wid], wid)}${mine ? '' : ' (' + CD.weapons[wid].name.toLowerCase() + ')'} · ${where}</small>`;
        } else form = `<small>Passive${t.ranks > 1 ? ' · ' + t.ranks + ' ranks' : ''}</small>`;
        const badge = t.ranks > 1 ? `${row.rank}/${t.ranks}` : t.kind === 'ultimate' ? 'U' : t.kind === 'ability' ? 'A' : (row.rank ? '✓' : '');
        b.innerHTML = `<span class="tier pic">${IC.talentIcon(t, tree, mine ? w : T[tree].weapons[0])}<i>${badge}</i></span><span><b>${t.name}</b>${form}${t.text}</span>`;
        b.title = row.full ? 'Learned' : row.next ? 'Click to learn a rank' : row.why ? row.why : row.locked ? 'Fill the talents above it first' : '';
        b.disabled = !row.next;
        if (row.next) b.addEventListener('click', () => {
          const got = progress.learn(tree);
          if (!got) return;
          sound.equip('iron');
          if (got.kind === 'passive') toast(`${got.name}${got.ranks > 1 ? ` (${got.rank}/${got.ranks})` : ''}: ${got.text}`);
          else {
            const k = tal.buttons().indexOf(got.id);
            toast(`Learned ${got.name}: ${TL.abilityName(got.forms[w] || Object.values(got.forms)[0], w)} on button ${k + 1}${touchMode ? '' : ' (key ' + (k + 1) + ')'}.`);
          }
          afterProgress();
          renderTalents();
        });
        li.appendChild(b);
        list.appendChild(li);
      });
    }
    onPanelOpen.talents = () => {
      const trees = progress.talents.cls ? TL.treesOf(progress.talents.cls) : null;
      if (trees && !PANELS.talents.seen) { PANELS.talents.tab = trees.reduce((a, b) => (progress.talents.spentIn(b) > progress.talents.spentIn(a) ? b : a)); PANELS.talents.seen = true; }
      renderTalents();
      renderTalReset();
    };
    // Round 24 (owner, 2026-11-30: "talents can only be retrained in a town"): in a town or a settled camp (or the dig
    // camp), not out in the wilds or in a dungeon.
    function townHere() {
      if (den.active) return null;
      const p = player.position;
      if (p.x > -30 && p.x < 30 && p.z > -30 && p.z < 30) return 'the dig camp';
      const here = WD.placeAt(p.x, p.z, 10);
      return here && here.settled ? here.name : null;
    }
    // Round 28 (owner: "tax or no we need it"): retraining costs gold, more each time
    function retrainCost() {
      const R = CD.retrain || { per_level: 0, growth: 1, cap_per_level: 0 }, L = progress.level;
      return Math.round(Math.min(R.cap_per_level * L, R.per_level * L * Math.pow(R.growth, progress.retrains || 0)));
    }
    function renderTalReset() {
      const town = townHere(), b = $('tal-reset'), spent = progress.talents.spent(), cost = retrainCost();
      b.disabled = !town || !spent || inventory.coins < cost;
      $('tal-reset-note').textContent = town ? (spent ? `You are in ${town}: you can take your points back here for ${cost.toLocaleString('en')} coins${inventory.coins < cost ? ` (you have ${inventory.coins.toLocaleString('en')})` : ''}.` : '') :
        'Talents can be retrained only in a town.';
    }
    setInterval(() => { if (!PANELS.talents.el.hidden) renderTalReset(); }, 1000);
    $('tal-reset').addEventListener('click', () => {
      if (!progress.talents.spent()) return;
      if (!townHere()) { toast('Talents can be retrained only in a town.'); return; }
      const cost = retrainCost();
      if (inventory.coins < cost) { toast(`Retraining costs ${cost.toLocaleString('en')} coins: you have ${inventory.coins.toLocaleString('en')}.`); return; }
      inventory.coins -= cost; progress.retrains = (progress.retrains || 0) + 1; sound.coin(); afterInventory();
      progress.talents.reset();
      playerCombat.abilityLeft = [0, 0, 0, 0];
      toast(`Every talent point is back (${cost.toLocaleString('en')} coins): spend them again.`);
      afterProgress();
      renderTalents();
      renderTalReset();
      $('tal-reset').blur();
    });

    // The two ability buttons (desktop bar and touch): the abilities of your weapon's tree, or what
    // will be there once you learn it.
    // Round 21 (owner: "make 4 total attacks available by the end of it per weapon instead of 2. Make them as a line so its
    // easy to press them ... make the ui around actions sqare"): four ability buttons in a line, keys 1 to 4, the ultimate
    // the fourth; on a phone a line of four squares left of Jump.
    const ABIL_KEYS = ['1', '2', '3', '4'];
    function abilityLabel(slot) {
      const a = playerCombat.ability(slot);
      if (a) return { name: a.name, ready: true, ult: !!a.ultimate, icon: IC.abilityIcon(a.id), title: `${a.name} (${ABIL_KEYS[slot]}): ${a.spec.text}` };
      if (progress.level < CD.talents.first_at && slot === 0) return { name: `Level ${CD.talents.first_at}`, icon: '', title: `Abilities come from talents: the first point at level ${CD.talents.first_at}.` };
      const pv = progress.talents.preview(slot, playerCombat.weaponId);
      if (!pv) return { name: '', icon: '', title: progress.talents.cls ? 'Learn abilities in your talents (K).' : '' };
      const lvl = pv.level && pv.level > progress.level ? `Lv ${pv.level}` : pv.talent.name;
      return { name: lvl, ult: pv.talent.kind === 'ultimate', icon: IC.talentIcon(pv.talent, pv.tree, playerCombat.weaponId),
        title: `${pv.talent.name}: ${pv.level && pv.level > progress.level ? 'at level ' + pv.level + ', ' : ''}learn it in the ${CD.talents.trees[pv.tree].name} talents (K).` };
    }
    // the buttons themselves, made once: [{btn, cd, ico, name, tbtn, tcd, tico, tname}]
    const abilButtons = ABIL_KEYS.map((key, slot) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'sp-btn';
      btn.setAttribute('aria-label', `Ability ${slot + 1}${slot === 3 ? ' (the ultimate)' : ''}`);
      btn.innerHTML = `<span class="cd"></span><span class="sp-ico"></span><span class="sp-name"></span><span class="sp-key key">${key}</span><span class="sp-cost"></span>`;
      btn.addEventListener('click', () => { useSpecial(slot); btn.blur(); });
      $('abil-row').appendChild(btn);
      const tbtn = document.createElement('button');
      tbtn.type = 'button'; tbtn.className = 'tbtn locked'; tbtn.dataset.action = 'ab' + slot;
      tbtn.innerHTML = `<span class="cd"></span><span class="t-ico"></span><span></span><span class="t-cost"></span>`;
      $('t-abil').appendChild(tbtn);
      return { btn, cd: btn.children[0], ico: btn.children[1], name: btn.children[2], cost: btn.children[4], tbtn, tcd: tbtn.children[0], tico: tbtn.children[1], tname: tbtn.children[2], tcost: tbtn.children[3] };
    });
    let abilityKey = '';
    function syncAbilityButtons() {
      const labels = ABIL_KEYS.map((_, slot) => abilityLabel(slot));
      const key = JSON.stringify([labels, playerCombat.weaponId]);
      if (key === abilityKey) return;
      abilityKey = key;
      labels.forEach((l, slot) => {
        const b = abilButtons[slot];
        b.name.textContent = l.name;
        b.ico.innerHTML = l.icon || '';
        b.tico.innerHTML = l.ready ? l.icon : '';
        b.btn.title = l.title;
        b.btn.classList.toggle('locked', !l.ready);
        b.btn.classList.toggle('ult', !!l.ult);
        b.tbtn.classList.toggle('ult', !!l.ult && !!l.ready);
        b.tname.textContent = l.ready ? l.name : '';
        b.tbtn.classList.toggle('locked', !l.ready);
      });
    }

    // ---------------------------------------------------------------- bag, trader, pickups
    const bagEl = PANELS.bag.el, shopEl = $('shop');
    // An item is an id, or a bag entry / loot item {id, r, s} for a green or blue piece (inventory.js).
    // (2026-10-26: "Iron Kettle Helm +1", "Cinderwake +2")
    const itemName = (x) => INV.nameOf(x);
    const rarityCls = (x) => { const r = INV.rarityOf(x); return r === 'grey' ? '' : 'r-' + r; };
    const beltSlotOf = (id) => inventory.belt.indexOf(id);
    // "Uncommon · +2 Strength" for a green or blue piece ('' for grey)
    function rarityLine(x) {
      const m = INV.modOf(x);
      if (!m) return '';
      const up = m.u ? `Better made: +${m.u}` : '';
      // (round 14: a +1 / +2 piece's stats are higher: INV.statsOf)
      if (m.r === 'grey') return `<span class="rar">${up} · ${INV.statText(INV.statsOf(x))}</span>`;
      const named = m.leg && INV.isNamed(m.leg) ? 'Named ' : '';           // (round 18: a named weapon)
      return `<span class="rar r-${m.r}">${named}${CD.progression.rarities[m.r].name} · ${INV.statText(INV.statsOf(x))}${up ? ' · ' + up : ''}</span>`;
    }
    // Weapon numbers (round 9: "we need a way to see stats on weapons"): per hit, how often, per
    // second, reach, the special; compared with the weapon in your hand. Your stats count as they
    // would be holding it (its green or blue bonus instead of the held one's).
    const wnum = (v) => (Math.round(v * 10) / 10).toString();
    function weaponCard(x, held) {
      const id = INV.idOf(x), m = INV.modOf(x);
      const gear = inventory.gearStats(), withIt = Object.assign({}, gear);
      const heldId = inventory.equipped.weapon, heldMod = inventory.mods.weapon;
      if (!held) {
        const mine = INV.statsOf(x), theirs = heldId ? INV.upStats(heldMod, heldId) : {};
        for (const k of Object.keys(withIt)) withIt[k] += (mine[k] || 0) - (theirs[k] || 0);
      }
      // (2026-10-26: its own +1 / +2 on top of any Lab test upgrade)
      const lvlOf = (x2, wid) => Math.min(CD.upgrades.max_level, (playerCombat.levels[wid] || 0) + INV.upOf(x2));
      // (round 28: x its item level against yours; a broken one hits for half)
      const multOf = (x2) => INV.ilMult('weapon', INV.ilOf(x2) || inventory.level, inventory.level) * (INV.durOf(x2) <= 0 ? INV.DUR.broken_weapon : 1);
      const s = INV.weaponStats(id, lvlOf(x, id), progress.effects(withIt), held ? inventory.weaponMult() : multOf(x));
      if (!s) return '';
      const now = heldId ? INV.weaponStats(heldId, lvlOf(inventory.worn('weapon'), heldId), progress.effects(gear), inventory.weaponMult()) : null;
      let compare = '';
      if (!held && now) {
        const d = s.dps - now.dps;
        compare = `<p class="wcmp ${d > 0.05 ? 'up' : d < -0.05 ? 'down' : ''}">${Math.abs(d) < 0.05 ? 'The same damage a second as' : (d > 0 ? '+' : '−') + wnum(Math.abs(d)) + ' damage a second against'} your ${now.name}${now.level ? ' +' + now.level : ''}.</p>`;
      }
      const scales = s.scales ? `Grows with ${CD.progression.stat_names[s.scales]}` : 'Grows with Agility (speed only)';
      return `<dl class="wstats">
        <dt>Damage</dt><dd>${wnum(s.hit)} a hit</dd>
        <dt>Speed</dt><dd>every ${s.every.toFixed(2)} s</dd>
        <dt>Per second</dt><dd><b>${wnum(s.dps)}</b></dd>
        <dt>Reach</dt><dd>${s.kind === 'melee' ? wnum(s.reach) + ' m (close)' : wnum(s.reach) + ' m (ranged)'}</dd>
        <dt>Upgrade</dt><dd>${s.level ? '+' + s.level : 'none'}</dd>
        <dt>Grows</dt><dd>${scales.replace('Grows with ', 'with ')}</dd>
      </dl>${compare}${abilitiesLine(id)}`;
    }
    // Round 28: "Item level 34", ▲ / ▼ against what you wear in its slot, and how worn it is.
    function ilLine(x, where) {
      const id = INV.idOf(x);
      if (!INV.isGear(id)) return '';
      const il = INV.ilOf(x) || inventory.level, d = INV.durOf(x), c = where === 'held' || where === 'worn' ? 0 : cmpWorn(x);
      const arrow = c > 0 ? ' <i class="cmp up" title="Better than what you wear">▲</i>' : c < 0 ? ' <i class="cmp down" title="Worse than what you wear">▼</i>' : '';
      const wear = d >= 100 ? '' : d <= 0 ? ' · <i class="wear broken">Broken: a smith mends it</i>' : ` · <i class="wear${d <= INV.DUR.warn ? ' low' : ''}">Worn ${Math.round(d)}%</i>`;
      return `<span class="ilv">Item level ${il}${arrow}${wear}</span>`;
    }
    // How good a piece is, to set beside what you wear: armour by what it stops (its item level and + count), a weapon by
    // its damage a second in your hands; bonuses count a little. 1 better, -1 worse, 0 the same or not comparable.
    function gearPower(x) {
      const id = INV.idOf(x), it = CD.items[id], m = INV.modOf(x), il = INV.ilOf(x) || inventory.level;
      const st = INV.statsOf(x), bonus = Object.values(st).reduce((a, b) => a + b, 0);
      if (INV.durOf(x) <= 0) return 0;
      if (it.kind === 'armour') return it.armour * (1 + INV.UP.armour * ((m && m.u) || 0)) * INV.ilMult('armour', il, inventory.level) + bonus * 3;
      const s = INV.weaponStats(id, Math.min(CD.upgrades.max_level, (playerCombat.levels[id] || 0) + INV.upOf(x)), progress.effects(inventory.gearStats()), INV.ilMult('weapon', il, inventory.level));
      return s ? s.dps * (1 + bonus * 0.02) : 0;
    }
    function cmpWorn(x) {
      const id = INV.idOf(x), it = CD.items[id];
      if (!it || !INV.isGear(id) || !inventory.allowed(id)) return 0;
      const slot = it.kind === 'weapon' ? 'weapon' : it.slot, worn = inventory.worn(slot);
      if (!worn) return 1;
      const a = gearPower(x), b = gearPower(worn);
      return a > b * 1.01 ? 1 : a < b * 0.99 ? -1 : 0;
    }
    // The talent abilities a weapon gets (2026-10-26: they replace the weapon's own special; round 21: four buttons).
    function abilitiesLine(id) {
      const cls = TL.classOfWeapon(id);
      if (!cls) return '';
      const a = [0, 1, 2, 3].map((slot) => progress.talents.preview(slot, id)).filter(Boolean);
      if (!a.length) return '';
      // (round 33, owner: "when you sell weapons on the weapon popup the icons are huge": each one small, by its name)
      const parts = a.map((p) => `<span class="ab${p.learned ? '' : ' unlearned'}">${IC.abilityIcon(p.id)}<b>${p.name}</b>${p.learned ? '' : '<i>not learned</i>'}</span>`);
      return `<div class="abil"><span class="abil-h">${CD.talents.classes[cls].name} abilities</span>${parts.join('')}</div>`;
    }
    // `where`: 'bag' (the default), 'held', 'buy' (at a trader) or 'sell'.
    // (round 28a, owner: "the text box on the side of the 8nventory is hard to read with long text. maybe make it smallr
    // text?"): in parts, not one run of text: the name and its rarity, the numbers, what it is (smaller), and the price and
    // what a click does in a small line at the foot
    function itemText(x, where = 'bag') {
      const id = INV.idOf(x), it = CD.items[id];
      const head = `<b class="${rarityCls(x)}">${itemName(x)}</b>${rarityLine(x)}${ilLine(x, where)}`;
      const m = INV.modOf(x), legend = m && m.leg ? `<p class="legend">${CD.legendary[m.leg].text}</p>` : '';
      const money = (where === 'buy' ? `Costs ${INV.priceOf(id)} coins.` : `The trader pays ${INV.sellPrice(x)} coins.`) +
        (inventory.allowed(id) ? '' : ` Not for a ${CD.talents.classes[inventory.cls].name}.`);       // (round 14b: paths)
      const desc = (t) => (t ? `<p class="desc">${t}</p>` : '');
      const foot = (...bits) => `<p class="foot">${bits.filter(Boolean).join(' ')}</p>`;
      if (it.kind === 'armour') {
        const arm = INV.durOf(x) <= 0 ? 0 : Math.round(it.armour * (1 + INV.UP.armour * INV.upOf(x)) * INV.ilMult('armour', INV.ilOf(x) || inventory.level, inventory.level));
        return `${head}<dl class="wstats"><dt>Slot</dt><dd>${CD.slot_names[it.slot]}</dd><dt>Armour</dt><dd><b>${arm}</b></dd></dl>` +
          desc(it.text) + foot(money);
      }
      if (it.kind === 'weapon') {
        const held = where === 'held';
        const hint = where === 'held' ? 'In your hand.' : where === 'bag' ? (touchMode ? 'Tap it again to take it up.' : 'Click to take it up.') : '';
        return `${head}${legend}${weaponCard(x, held)}${desc(CD.weapons[id].description)}${foot(money, hint)}`;
      }
      if (it.kind === 'consumable') {
        const slot = beltSlotOf(id);
        if (where === 'buy' || where === 'sell') return `<b>${it.name}</b>${desc(it.text)}${foot(money)}`;
        if (it.cooks) return `<b>${it.name}</b>${desc(it.text)}` + foot(nearFire(player.position) ? 'Click to cook it (all of it) on the fire here.' : 'Stand by a fire, then click it to cook it.');
        if (it.food || it.snack) return `<b>${it.name}</b>${desc(it.text)}` + foot('Click to eat it.');
        return `<b>${it.name}</b>${desc(it.text)}` + foot(slot >= 0 ? `In potion slot ${slot + 1}: press ${slot + 5} to drink.` : 'Click to put it in a potion slot.');
      }
      return `<b>${it.name}</b>${desc(it.text)}${it.kind === 'material' || where === 'buy' ? foot(money) : ''}`;
    }
    function setBag(open) { if (open) openPanel('bag'); else if (openName === 'bag') openPanel(null); if (!open && dropMode) setDropMode(false); }
    function setShop(open) {
      shopEl.hidden = !open;
      if (open) { renderShop(); if (narrow() || (openName && openName !== 'bag')) openPanel(null); freeMouse(); }
    }
    // The picture on a tile: a drawn icon (icons.js): helmet, boots, a sword, a bottle, a horn…
    const glyphOf = (id) => IC.itemIcon(id);
    // `ghost`: the faint outline an empty slot shows (helmet … boots, weapon, potion).
    function tile(x, n, extraClass, label, ghost, where = 'bag') {
      const b = document.createElement('button');
      b.type = 'button';
      const id = INV.idOf(x);
      if (!id) {
        b.className = 'tile empty' + (extraClass ? ' ' + extraClass : '');
        b.innerHTML = (ghost ? IC.slotIcon(ghost) : '') + `<span class="lbl">${label || ''}</span>`;
        return b;
      }
      const it = CD.items[id], rc = rarityCls(x);
      b.className = 'tile' + (it.kind === 'armour' ? ' set-' + it.set : '') + (rc ? ' ' + rc : '') + (extraClass ? ' ' + extraClass : '');
      b.innerHTML = IC.iconOf(x) + `<span class="lbl">${label || itemName(x)}</span>` + (n > 1 ? `<span class="n">${n}</span>` : '');
      // (round 28: better or worse than what you wear; how worn a piece is)
      if (INV.isGear(id)) {
        const c = where === 'worn' || where === 'held' ? 0 : cmpWorn(x), d = INV.durOf(x);
        if (c) b.insertAdjacentHTML('beforeend', `<i class="cmp ${c > 0 ? 'up' : 'down'}" aria-hidden="true">${c > 0 ? '▲' : '▼'}</i>`);
        if (d < 100) { b.classList.add(d <= 0 ? 'broken' : d <= INV.DUR.warn ? 'worn-low' : 'worn'); b.style.setProperty('--wear', `${Math.max(0, d)}%`); }
      }
      const m = INV.modOf(x);
      b.title = itemName(x) + (m && (m.r !== 'grey' || m.u) ? ` (${CD.progression.rarities[m.r].name}: ${INV.statText(INV.statsOf(x))})` : '');
      const show = () => { $('item-detail').innerHTML = itemText(x, where); };
      b.addEventListener('mouseenter', show);
      b.addEventListener('focus', show);
      return b;
    }
    let bagPicked = null;                  // touch: the bag entry tapped once (its details shown)
    // Round 10: Drop (the toggle by "Carried"): while it is on, a click on a bag item puts it on the
    // ground at your feet as a loot bag (all of a stack); pick it up again with G or the middle button.
    let dropMode = false;
    const DROP_LIFE = 300;                 // seconds a dropped item lies there (not kept in the save)
    function dropFromBag(i, which = 'bag') {
      const e = inventory.list(which)[i];
      if (!e) return;
      const items = inventory.dropAt(i, which);
      const f = player.getFacingDirection();
      const at = { x: player.position.x + f.x * 0.9, y: player.position.y, z: player.position.z + f.z * 0.9 };
      pickups.drop(at, { coins: 0, items }, cw.time, DROP_LIFE);
      toast(`Dropped ${e.n > 1 ? e.n + ' × ' : ''}${itemName(e.id)}. It lies at your feet for ${DROP_LIFE / 60} minutes: pick it up with ${touchMode ? 'the middle button' : 'G'}.`);
      sound.equip('leather');
      afterInventory();
      $('item-detail').innerHTML = `Dropped ${itemName(e.id)}. Click another item to drop it too, or Drop to stop.`;
    }
    function setDropMode(on) {
      dropMode = on;
      $('bag-drop').setAttribute('aria-pressed', String(on));
      $('mats-drop').setAttribute('aria-pressed', String(on));
      $('bag-grid').classList.toggle('dropping', on);
      $('mats-grid').classList.toggle('dropping', on);
      $('item-detail').innerHTML = on ? 'Click (or tap) an item to drop it at your feet. Click Drop again to stop.' : BAG_HELP();
    }
    $('bag-drop').addEventListener('click', () => setDropMode(!dropMode));
    $('mats-drop').addEventListener('click', () => setDropMode(!dropMode));
    // Round 21b (owner, 2026-11-07: "all materials includong hammer in another matterial bag. separate from the bag"):
    // the bag window has two tabs, the bag and the materials bag (wood, stone, ore, pelts, horns, trophies and the tools).
    let bagTab = 'bag';
    function setBagTab(t) {
      bagTab = t; if (dropMode) setDropMode(false); bagPicked = null; renderBag();
      $('item-detail').innerHTML = BAG_HELP();
    }
    const BAG_HELP = () => (bagTab === 'mats'
      ? 'Wood and stone to build with, ore and beast trophies for the smith, pelts and horns to sell, meat, grain and cabbages to cook at a fire. Your tools have places of their own. Click something to see what it is.'
      : 'Click armour or a weapon to take it up, a potion to put it in a potion slot. Click what you wear to take it off. Green and blue items add to your stats.');
    $('bag-tab-main').insertAdjacentHTML('afterbegin', IC.bagIcon('bag'));
    $('bag-tab-mats').insertAdjacentHTML('afterbegin', IC.bagIcon('mats'));
    $('bag-tab-main').addEventListener('click', () => setBagTab('bag'));
    $('bag-tab-mats').addEventListener('click', () => setBagTab('mats'));
    function renderBag() {
      $('bag-coins').textContent = inventory.coins;
      const a = inventory.armour();
      $('armour-sum').innerHTML = (a ? `Armour <b>${a}</b> · you take <b>${Math.round((1 - inventory.damageTaken()) * 100)}%</b> less damage` : 'No armour worn') +
        ` · Gear score <b>${inventory.gearScore()}</b>`;
      // what you hold and wear: the weapon first, then the five armour slots
      const gear = $('gear-slots');
      gear.textContent = '';
      const wid = inventory.equipped.weapon, held = inventory.worn('weapon');
      const wt = tile(held, 1, 'held', wid ? null : 'Weapon', 'weapon', 'held');
      if (wid) wt.addEventListener('click', () => { $('item-detail').innerHTML = itemText(held, 'held') + '<p class="foot">Take up another weapon from the bag to swap.</p>'; });
      gear.appendChild(wt);
      for (const slot of INV.SLOTS) {
        const id = inventory.equipped[slot];
        const b = tile(inventory.worn(slot), 1, '', id ? null : CD.slot_names[slot], slot, 'worn');
        if (id) b.addEventListener('click', () => { inventory.unequip(slot); afterInventory(); });
        gear.appendChild(b);
      }
      // the two potion slots (click one to empty it)
      const belt = $('belt-slots');
      belt.textContent = '';
      inventory.belt.forEach((id, i) => {
        const b = tile(id, id ? inventory.count(id) : 0, '', id ? null : `Slot ${i + 1}`, 'potion');
        b.title = id ? `${itemName(id)}: key ${i + 1}. Click to empty the slot.` : `Potion slot ${i + 1}: click a potion below to put it here`;
        if (id) b.addEventListener('click', () => { inventory.clearBelt(i); afterInventory(); });
        belt.appendChild(b);
      });
      const grid = $('bag-grid');
      grid.textContent = '';
      for (let i = 0; i < inventory.bagSize(); i++) {          // (round 21b: ten more places with the bigger bag)
        const e = inventory.bag[i];
        const b = tile(e || null, e ? e.n : 0, i >= CD.bag_size ? 'big-bag' : '');
        // round 14b: gear your path can't use is dimmed and says so
        if (e && !inventory.allowed(e.id)) { b.classList.add('barred'); b.title = `${itemName(e)}: not for a ${CD.talents.classes[inventory.cls].name}.`; }
        if (e && teach && teach.item === e) b.classList.add('lesson');            // (round 46)
        if (e) {
          b.addEventListener('click', () => {
            const it = CD.items[e.id];
            if (dropMode) { bagPicked = null; dropFromBag(i); return; }
            // on a touch screen there is no pointing: the first tap shows what it is, the second takes it up
            if (touchMode && (it.kind === 'armour' || it.kind === 'weapon') && bagPicked !== e) {
              bagPicked = e;
              $('item-detail').innerHTML = itemText(e);
              for (const t of grid.children) t.classList.toggle('picked', t === b);
              return;
            }
            bagPicked = null;
            if (it.kind === 'armour' || it.kind === 'weapon') inventory.equipAt(i);
            else if (it.kind === 'consumable' && (it.cooks || it.food || it.snack)) {          // (round 31: cook it by a fire; eat it; round 32: berries)
              if (it.cooks && nearFire(player.position) && !unlocked('cook')) { notYet('cook'); return; }      // (round 39)
              inventory.use(e.id, playerCombat, { fire: !!nearFire(player.position) });
            } else if (it.kind === 'consumable') {
              const slot = beltSlotOf(e.id);
              // (round 23: the potion keys are 5 and 6 since round 21)
              if (slot >= 0) toast(`${it.name} is in potion slot ${slot + 1}: press ${slot + 5} to drink.`);
              else { const k = inventory.toBelt(e.id); toast(`${it.name} is in potion slot ${k + 1} now (key ${k + 5}).`); }
            } else $('item-detail').innerHTML = itemText(e);
            afterInventory();
          });
        }
        grid.appendChild(b);
      }
      $('bag-count').textContent = `${inventory.bag.length} / ${inventory.bagSize()}`;
      renderMats();
    }
    // Round 21b: the materials bag: the three tools in places of their own, then the materials.
    function renderMats() {
      const tab = bagTab === 'mats';
      $('bag-main').hidden = tab;
      $('bag-mats').hidden = !tab;
      $('bag-tab-main').setAttribute('aria-pressed', String(!tab));
      $('bag-tab-mats').setAttribute('aria-pressed', String(tab));
      $('bag-tab-n').textContent = `${inventory.bag.length}/${inventory.bagSize()}`;
      $('mats-tab-n').textContent = `${inventory.matsUsed()}/${inventory.matSize()}`;
      const tools = $('tool-slots');
      tools.textContent = '';
      for (const t of BU.BD.tools) {
        const i = inventory.mats.findIndex((e) => e.id === t);
        if (i < 0) {
          const b = tile(null, 0, 'no-tool', itemName(t));
          b.innerHTML = IC.itemIcon(t, 'ghost') + `<span class="lbl">${itemName(t)}</span>`;
          b.title = `No ${itemName(t)}: the toolseller in every town sells one.`;
          tools.appendChild(b);
          continue;
        }
        const e = inventory.mats[i], b = tile(e, 1, '', null, null, 'bag');
        b.addEventListener('click', () => {
          if (dropMode) { dropFromBag(i, 'mats'); return; }
          $('item-detail').innerHTML = itemText(e) + (TOOL_HINT[t] ? '<p class="foot">' + TOOL_HINT[t] + '</p>' : '');
        });
        tools.appendChild(b);
      }
      const grid = $('mats-grid');
      grid.textContent = '';
      const mats = inventory.mats.map((e, i) => [e, i]).filter(([e]) => CD.items[e.id].kind !== 'tool');
      for (let k = 0; k < inventory.matSize(); k++) {
        const [e, i] = mats[k] || [null, -1];
        const b = tile(e, e ? e.n : 0);
        if (e) b.addEventListener('click', () => {
          if (dropMode) { dropFromBag(i, 'mats'); return; }
          $('item-detail').innerHTML = itemText(e);
        });
        grid.appendChild(b);
      }
      $('mats-count').textContent = `${inventory.matsUsed()} / ${inventory.matSize()}`;
    }
    onPanelOpen.bag = () => { if (dropMode) setDropMode(false); renderBag(); };   // the bag always opens without Drop on
    let shopTab = 'buy';
    let shopTrader = null;                 // the trader you are talking to (round 8: one in each town)
    // Round 24 (owner: "too many potions. sellers sell 2 with a recharge timer"): how many draughts each trader has left
    // (inventory.js ShopStock; kept in the save)
    let shopStock = new INV.ShopStock();
    const mmss = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    // While the shop is open: the "back in" times count down; when one is back, the list is drawn again.
    setInterval(() => {
      if (shopEl.hidden || shopTab !== 'buy') return;
      const T = shopTrader || traderOf.get(traderActor) || TRADER, tid = T.id || 'home';
      for (const el of $('wares').querySelectorAll('[data-back]')) {
        const id = el.dataset.back, left = shopStock.left(tid, id), next = shopStock.nextIn(tid, id);
        if (left !== +el.dataset.left) { renderShop(); return; }
        if (next) el.textContent = stockText(left, next);
      }
    }, 1000);
    function stockText(left, next) {
      const PS = CD.potion_stock;
      return left ? `${left} of ${PS.per_kind} in stock` + (next ? ` · one more in ${mmss(next)}` : '') : `Sold out · one back in ${mmss(next)}`;
    }
    // Round 20 (owner, 2026-11-05: "Each of them from time to time will sell a random blue item which changes from time to
    // time and it is in the shop 10% of the time. Does not need to keep consistency but needs to stay in the shop while you
    // are near"): coming within shop_blue.near m of a shopkeeper rolls whether they have a blue piece on offer this time
    // (inventory.js rollShopBlue); it stays while you are within `away` m, and is rolled again once you have left.
    const SHOP_BLUE = CD.shop_blue || { near: 30, away: 80 };
    const shopBlue = new Map();            // trader id -> {x, price, sold} | null (nothing this time)
    let shopBlueAll = false;               // (Lab tools: a blue piece in every shop)
    let shopBlueT = 0;
    function updateShopBlue(dt) {
      if ((shopBlueT -= dt) > 0) return;
      shopBlueT = 0.5;
      const p = player.position;
      for (const [actor, T] of traderOf) {
        if (!T.blue_pool) continue;
        const d = Math.hypot(actor.ch.position.x - p.x, actor.ch.position.z - p.z);
        if (d > SHOP_BLUE.away) shopBlue.delete(T.id);
        else if (d <= SHOP_BLUE.near && !shopBlue.has(T.id)) shopBlue.set(T.id, INV.rollShopBlue(T, shopBlueAll ? () => 0 : Math.random, levelHere()));
      }
    }
    function renderShop() {
      const T = shopTrader || traderOf.get(traderActor) || TRADER;
      $('trader-name').textContent = T.name;
      $('trader-greeting').textContent = T.greeting;
      $('trader-face').src = T.img || portraitOf(T.face);
      if (T.anvil) shopTab = 'smith';                                    // (round 37: your anvil: only the smith's work)
      $('tab-buy').hidden = $('tab-sell').hidden = !!T.anvil;
      $('shop-title').textContent = T.anvil ? 'Anvil' : 'Trader';
      $('shop-coins').textContent = inventory.coins;
      $('shop-note').textContent = shopTab === 'buy' ? 'What you buy goes into your bag: wear or hold it from there.' :
        shopTab === 'smith' ? `Make a weapon or armour piece one + better (up to +${CD.smith.max}) for coins and materials from the wilds, beasts and bosses.` :
        `Traders pay ${Math.round(CD.sell_share * 100)}% of an item's worth, more for green and blue ones.`;
      if (T.smith === false && shopTab === 'smith') shopTab = 'buy';            // (round 20: the toolseller is no smith)
      $('tab-smith').hidden = T.smith === false;
      $('tab-buy').setAttribute('aria-pressed', String(shopTab === 'buy'));
      $('tab-sell').setAttribute('aria-pressed', String(shopTab === 'sell'));
      $('tab-smith').setAttribute('aria-pressed', String(shopTab === 'smith'));
      const list = $('wares');
      list.textContent = '';
      const row = (x, price, label, action, enabled, extra) => {
        const id = INV.idOf(x);
        const r = document.createElement('div');
        r.className = 'ware';
        r.innerHTML = `${IC.iconOf(x)}<span class="${rarityCls(x)}">${extra ? extra + ' ' : ''}${itemName(x)}</span><small>${price}</small>`;
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = label; b.disabled = !enabled;
        b.addEventListener('click', action);
        r.appendChild(b);
        const m = INV.modOf(x);
        r.title = (m ? `${CD.progression.rarities[m.r].name}: ${INV.statText(INV.statsOf(x))}. ` : '') + CD.items[id].text;
        // what it is (a weapon's numbers too): pointing at the row, or tapping its name; (round 33) with the row's own button
        // on it, so you can sell (buy, upgrade) from what you are reading
        const show = () => {
          const d = $('shop-detail');
          d.innerHTML = itemText(x, shopTab);
          const act = document.createElement('button');
          act.type = 'button'; act.className = 'btn primary det-act'; act.disabled = !enabled;
          act.textContent = label + (price !== '' && price !== undefined ? ` \u00b7 ${price}` : '');
          act.addEventListener('click', action);
          d.prepend(act);
          for (const o of list.children) o.classList.toggle('picked', o === r);
        };
        r.addEventListener('mouseenter', show);
        r.tabIndex = -1;
        r.querySelector('span').addEventListener('click', show);
        list.appendChild(r);
      };
      $('shop-detail').innerHTML = shopTab === 'buy' ? 'Point at something (or tap its name) to see what it is and, for a weapon, how hard it hits.' :
        shopTab === 'smith' ? 'Each step costs more, and the better the piece, the rarer the materials: pelts, plates and horns from the wilds, then beast trophies, world boss trophies and raid trophies.' :
        'Point at something (or tap its name) to see what it is worth.';
      if (shopTab === 'smith') {
        // round 28 (owner: "tax or no we need it"): mend everything you wear, first
        const rc = inventory.repairCost();
        if (rc.all) {
          const r = document.createElement('div');
          r.className = 'ware mend';
          r.innerHTML = `${IC.slotIcon('chest')}<span>Mend everything you wear<small class="cost">${inventory.worst() <= 0 ? 'something is broken' : `the most worn at ${Math.floor(inventory.worst())}%`}</small></span><small>${rc.all.toLocaleString('en')}</small>`;
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = 'Mend'; b.disabled = inventory.coins < rc.all;
          b.addEventListener('click', () => {
            const res = inventory.repair();
            if (res === 'coins') toast(`Not enough coins: mending costs ${rc.all.toLocaleString('en')}.`);
            else if (typeof res === 'number') { toast(`Mended, for ${res.toLocaleString('en')} coins: everything you wear is as good as new.`); sound.equip('steel'); sound.coin(); }
            inventory.events.length = 0; afterInventory();
          });
          r.appendChild(b);
          list.appendChild(r);
        }
        // round 14b: what you wear and hold first, then the gear in your bag
        const places = ['weapon', ...CD.armour_slots].filter((sl) => inventory.equipped[sl]).concat(inventory.bag.map((e, i) => i).filter((i) => INV.upgradeCost(inventory.bag[i]) || INV.ITEMS[inventory.bag[i].id].kind === 'weapon' || INV.ITEMS[inventory.bag[i].id].kind === 'armour'));
        if (!places.length) list.innerHTML = '<p>Nothing to work on: wear, hold or carry a weapon or a piece of armour.</p>';
        for (const where of places) {
          const x = inventory.gearAt(where);
          if (!x) continue;
          const c = INV.upgradeCost(x), why = inventory.upgradeBlock(where);
          const mats = c ? `${c.count} ${CD.smith.tier_names[c.tier]} (you have ${inventory.materials(c.tier)})` : '';
          // (round 28: up to +9; from +6 the forge can fail: the gold and materials go, the piece stays)
          const odds = c && c.chance < 1 ? ` · works ${Math.round(c.chance * 100)}% of the time` : '';
          const price = c ? `${c.gold.toLocaleString('en')} coins · ${mats}${odds}` : `as good as a smith can make it`;
          row(x, '', c ? `Make +${c.to}` : 'Done', () => {
            const r = inventory.upgrade(where);
            if (r === 'coins') toast('Not enough coins.');
            else if (r === 'materials') toast(`Not enough materials: ${mats}.`);
            else if (r && r.failed) { toast(`The forge failed: ${itemName(inventory.gearAt(where))} stays +${r.to - 1}. The coins and materials are gone.`); sound.equip('iron'); }
            else if (r && r.to) { toast(`${itemName(inventory.gearAt(where))}: the smith's work is done.`); sound.equip(INV.ITEMS[x.id].set || 'steel'); sound.coin(); }
            afterInventory();
          }, !why, typeof where === 'number' ? '' : '(worn)');
          // (round 28: roll a green, blue or purple piece's bonuses again)
          const rf = inventory.reforgeCost(where);
          if (rf !== null) {
            const b2 = document.createElement('button');
            b2.type = 'button'; b2.className = 'reforge'; b2.textContent = 'Reroll'; b2.disabled = inventory.coins < rf;
            b2.title = `Roll its bonuses again: ${rf.toLocaleString('en')} coins`;
            b2.addEventListener('click', () => {
              const r = inventory.reforge(where);
              if (r === 'coins') toast(`Not enough coins: ${rf.toLocaleString('en')}.`);
              else if (r && r.s) { toast(`${itemName(inventory.gearAt(where))}: ${INV.statText(INV.statsOf(inventory.gearAt(where)))} now (${r.gold.toLocaleString('en')} coins).`); sound.equip('iron'); sound.coin(); }
              afterInventory();
            });
            list.lastChild.insertBefore(b2, list.lastChild.querySelector('button'));
          }
          // (the cost under the name: it is long)
          const cost = document.createElement('small');
          cost.className = 'cost' + (why ? ' short' : '');
          cost.textContent = price;
          list.lastChild.querySelector('span').appendChild(cost);
        }
      } else if (shopTab === 'buy') {
        // round 20: a blue piece on offer while you are near (rolled when you came near: updateShopBlue)
        const offer = shopBlue.get(T.id);
        if (offer && !offer.sold && inventory.allowed(INV.idOf(offer.x))) {
          row(offer.x, offer.price, 'Buy', () => {
            const r = INV.buyOffer(inventory, offer);
            if (r === 'coins') toast('Not enough coins.');
            else if (r === 'full') toast('Your bag is full.');
            else { toast(`Bought ${itemName(offer.x)} for ${offer.price} coins.`); sound.coin(); }
            afterInventory();
          }, inventory.coins >= offer.price, '★');
          list.lastChild.classList.add('offer');
        }
        // round 21b (owner, 2026-11-07: "can buy an upgrade +a number of slots in your bag around 10, for 10000gold. just
        // once"): the toolseller sells a bigger bag, once
        const BU_ = CD.bag_upgrade;
        if (BU_ && T.shop === BU_.shop && !inventory.bigBag) {
          const r = document.createElement('div');
          r.className = 'ware bigbag';
          r.innerHTML = `${IC.bagIcon('big_bag')}<span>${BU_.name} (+${BU_.slots} places)</span><small>${BU_.price.toLocaleString('en')}</small>`;
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = 'Buy'; b.disabled = inventory.coins < BU_.price;
          b.addEventListener('click', () => {
            const res = inventory.buyBigBag();
            if (res === 'coins') toast(`Not enough coins: the bigger bag costs ${BU_.price.toLocaleString('en')}.`);
            else if (res === 'ok') { toast(`Bought ${BU_.name}: your bag holds ${inventory.bagSize()} now.`); sound.coin(); sound.equip('leather'); }
            inventory.events.length = 0;
            afterInventory(); saveGame();
          });
          r.appendChild(b);
          r.title = BU_.text;
          const show = () => { $('shop-detail').innerHTML = `<b>${BU_.name}</b>: ${BU_.text} Your bag has ${inventory.bagSize()} places now; the materials bag is apart and stays as it is.`; };
          r.addEventListener('mouseenter', show);
          r.querySelector('span').addEventListener('click', show);
          list.appendChild(r);
        }
        // round 28 (owner: "mounts use a few different ones"): the town's stables, at the toolseller
        if (T.shop === (BU_ ? BU_.shop : 'tools')) {
          const h = document.createElement('p'); h.className = 'ware-head'; h.textContent = 'The stables: ride by yourself once you run out of a fight';
          list.appendChild(h);
          for (const M of INV.MOUNTS) {
            const owned = inventory.mounts.includes(M.id), riding = inventory.mount === M.id, low = progress.level < M.level;
            const r = document.createElement('div');
            r.className = 'ware mount' + (owned ? ' owned' : '');
            r.innerHTML = `${MOUNT_ICON}<span>${M.name}<small class="cost">${M.speed >= 2 ? 'swift, ' : ''}${Math.round((M.speed - 1) * 100)}% faster · from level ${M.level}</small></span><small>${owned ? '' : M.price.toLocaleString('en')}</small>`;
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = riding ? 'Yours' : owned ? 'Ride this' : low ? `Level ${M.level}` : 'Buy';
            b.disabled = riding || (!owned && (low || inventory.coins < M.price));
            b.addEventListener('click', () => {
              if (owned) { inventory.mount = M.id; if (ride.on) dismount(); toast(`You ride the ${M.name} now.`); saveGame(); renderShop(); return; }
              const res = inventory.buyMount(M.id, progress.level);
              if (res === 'coins') toast(`Not enough coins: the ${M.name} costs ${M.price.toLocaleString('en')}.`);
              else if (res === 'level') toast(`The ${M.name} is for level ${M.level} and up.`);
              else if (res === 'ok') { toast(`The ${M.name} is yours${inventory.mount === M.id ? '' : ' (choose it here to ride it)'}. Run for a couple of seconds out of a fight and you are up on it; Z gets on or off.`); sound.coin(); sound.equip('leather'); }
              inventory.events.length = 0; afterInventory(); saveGame();
            });
            r.appendChild(b);
            const show = () => { $('shop-detail').innerHTML = `<b>${M.name}</b><p class="desc">${M.text}</p><p class="foot">${Math.round((M.speed - 1) * 100)}% faster than running. From level ${M.level}.${owned ? ' Yours.' : ` ${M.price.toLocaleString('en')} coins.`}</p>`; };
            r.addEventListener('mouseenter', show);
            r.querySelector('span').addEventListener('click', show);
            list.appendChild(r);
          }
        }
        const tid = T.id || 'home';
        for (const id of T.stock) {
          if (!inventory.allowed(id)) continue;             // (round 14b: only what your path can use)
          // (round 28: gear green at the town's level, priced for it)
          const il = inventory.stampIl || progress.level, shown = INV.isGear(id) ? INV.shopPiece(id, il, () => 0.99) : id;
          const price = INV.shopPrice(id, il), limited = shopStock.limited(id), left = shopStock.left(tid, id);
          row(shown, price, limited && !left ? 'Sold out' : 'Buy', () => {
            const r = INV.buy(inventory, id, T, shopStock, tid);
            if (r === 'coins') toast('Not enough coins.');
            else if (r === 'full') toast('Your bag is full.');
            else if (r === 'out') toast(`${T.name} has no more ${itemName(id)} for now: one is back in ${mmss(shopStock.nextIn(tid, id))}.`);
            else if (r === 'have') toast(`You already carry a ${itemName(id)}: it never wears out.`);
            else { toast(`Bought ${itemName(id)} for ${price} coins.${TOOL_HINT[id] ? ' ' + TOOL_HINT[id] : ''}`); sound.coin(); }
            afterInventory();
          }, inventory.coins >= price && left > 0);
          if (limited) {
            // round 24: how many are left, and when the next is back
            const note = document.createElement('small');
            note.className = 'cost' + (left ? '' : ' short');
            note.dataset.back = id; note.dataset.left = String(left);
            note.textContent = stockText(left, shopStock.nextIn(tid, id));
            list.lastChild.querySelector('span').appendChild(note);
          }
        }
      } else {
        if (!inventory.bag.length && !inventory.mats.length) list.innerHTML = '<p>Your bags are empty. Bring pelts, horns and plates from the wilds.</p>';
        // (round 21b: the bag, then the materials bag)
        for (const which of ['bag', 'mats']) {
          const L = inventory.list(which);
          if (which === 'mats' && L.length) {
            const h = document.createElement('h4');
            h.className = 'ware-head';
            h.innerHTML = `${IC.bagIcon('mats')} From your materials bag`;
            list.appendChild(h);
          }
          L.forEach((e, i) => {
            row(e, INV.sellPrice(e), e.n > 1 ? 'Sell 1' : 'Sell', () => {
              const coins = INV.sell(inventory, i, 1, which);
              toast(`Sold ${itemName(e.id)} for ${coins} coins.`); sound.coin();
              afterInventory();
            }, true, e.n > 1 ? e.n + ' ×' : '');
          });
        }
      }
    }
    $('tab-buy').addEventListener('click', () => { shopTab = 'buy'; renderShop(); });
    $('tab-sell').addEventListener('click', () => { shopTab = 'sell'; renderShop(); });
    $('tab-smith').addEventListener('click', () => { shopTab = 'smith'; renderShop(); });
    $('shop-close').addEventListener('click', () => setShop(false));
    // Round 9: the X in a window's corner closes it (the trader's and the map's have their own ids).
    for (const b of document.querySelectorAll('.x-close[data-close]')) {
      b.addEventListener('click', () => {
        const k = b.dataset.close;
        if (PANELS[k]) { if (openName === k) openPanel(null); } else if (k === 'dialog') closeDialog();
        b.blur();
      });
    }
    // After anything changes in the bag: wear and hold what's equipped, save, refresh what's open.
    let wornKey = JSON.stringify(inventory.look());
    // 2026-10-26: the held weapon's own +1 / +2 and a legendary's extra (combat.js itemLevel, proc)
    function syncHeldWeapon() {
      playerCombat.itemLevel = inventory.weaponUp();
      const leg = inventory.legendary();
      if (playerCombat.proc !== (leg ? leg.proc : null)) { playerCombat.proc = leg ? leg.proc : null; playerCombat.procHits = 0; }
      playerCombat.golden = leg && (leg.rarity || 'orange') === 'orange' ? leg.name : null;    // round 14: bandits may give up before it (combat.js canYield; not a named one)
    }
    function afterInventory() {
      syncHeldWeapon();
      questLog.onBag(inventory);                                      // (round 18: quests that want things from your bag)
      if (questLog.events.length) afterQuest();
      $('build-btn').hidden = !inventory.count('builders_hammer');      // (round 16: the hammer button once you own one)
      if (building) renderBuildBar();
      if (crateOf) renderCrate();
      for (const ev of inventory.events) {
        if (ev.type === 'full') toast(ev.bag === 'mats' ? 'Your materials bag is full: sell some at a shop, or keep it in a crate you build.' : 'Your bag is full: sell something at a shop.');
        if (ev.type === 'equip' || ev.type === 'unequip') sound.equip(CD.items[ev.id].set);
        if (ev.type === 'refused') {                // round 14b: not for your path
          const P = (CD.talents.classes || {})[ev.cls];
          toast(P ? `A ${P.name} can't use ${itemName(ev.id)}. ${P.text}` : `You can't use ${itemName(ev.id)}.`);
        }
        if (ev.type === 'weapon') {
          playerCombat.setWeapon(CD.items[ev.id].weapon);
          syncHeldWeapon();
          saveCombatSettings();
          syncArsenal();
          sound.equip('iron');
          toast(`${itemName(inventory.worn('weapon'))} in hand` + (ev.old ? `; your ${itemName(ev.old)} is in the bag.` : '.'));
        }
        if (ev.type === 'use') sound.drink();
        if (ev.type === 'full_health') toast('You are already at full health.');
        // round 31: cooking and food
        if (ev.type === 'need_fire') toast(`Stand by a fire to cook your ${itemName(ev.id).toLowerCase()}: your campfire (Build, Misc), or a fire in a town or camp.`);
        if (ev.type === 'cooked') { sound.place(); toast(`Cooked: ${ev.n} ${itemName(ev.id).toLowerCase()} into ${itemName(ev.to)}. Click it in your bag to eat it.`); }
        if (ev.type === 'use' && ev.food) {
          const F = CD.items[ev.id].food, n = ev.n || 1;
          // (round 34: meals of a kind add up, to food_stack)
          const others = inventory.meals(cw.time).filter((m) => m.effect !== F.effect).length;
          toast(`${itemName(ev.id)}: ${F.name}${n > 1 ? ` \u00d7${n}` : ''} for ${Math.round(F.seconds / 60)} minutes: ${mealSays(F, n)}.` +
            (n < (CD.food_stack || 1) ? ` Another adds to it (up to ${CD.food_stack}).` : ` That is the most it gives.`) +
            (others ? ` It works with your other meal${others > 1 ? 's' : ''} (${others + 1} at once).` : ''));      // (round 38: meals side by side)
        }
      }
      inventory.events.length = 0;
      const key = JSON.stringify(inventory.look());
      if (key !== wornKey) {
        wornKey = key;
        setLook(playerActor, Object.assign({}, playerActor.look, { armour: inventory.look() }));
        if (!wardrobeEl.hidden) syncWardrobe();
      }
      applyStats();                        // worn gear may add to your stats
      saveGame();
      if (!bagEl.hidden) renderBag();
      if (!shopEl.hidden) renderShop();
      if (!wardrobeEl.hidden && mode === 'play') renderStats();
      syncBelt();
    }
    // The two potion slots under your life bar (keys 1 and 2), and the potions at work.
    const pslots = [0, 1].map((i) => $('pslot-' + i));
    function syncBelt() {
      $('me-coins').textContent = inventory.coins;
      pslots.forEach((el, i) => {
        const id = inventory.belt[i], n = id ? inventory.count(id) : 0;
        el.className = 'pslot' + (!id ? ' empty' : !n ? ' out' : '');
        const pico = el.querySelector('.pico');
        if (pico.dataset.id !== (id || '')) { pico.dataset.id = id || ''; pico.innerHTML = id ? IC.itemIcon(id) : ''; }
        el.querySelector('.n').textContent = id ? n : '';
        const label = id ? `${itemName(id)}: ${n} left (key ${i + 1})` : `Potion slot ${i + 1} is empty: put a potion here from the bag`;
        el.title = label;
        el.setAttribute('aria-label', label);
      });
    }
    function drinkSlot(i) {
      const id = inventory.belt[i];
      if (!id) { toast(`Potion slot ${i + 1} is empty: open the bag (I) and click a potion.`); return; }
      if (!inventory.count(id)) { toast(`No ${itemName(id)} left. The trader sells them.`); return; }
      inventory.useBelt(i, playerCombat);
      afterInventory();
    }
    pslots.forEach((el, i) => el.addEventListener('click', (e) => { drinkSlot(i); e.currentTarget.blur(); }));
    syncBelt();
    // Potions at work: a small flask and the seconds left, beside the slots.
    const buffsEl = $('buffs');
    const BUFF_POTION = { ironskin: 'ironskin_tonic', swift: 'swiftwind_brew' };
    let buffKey = '';
    function updateBuffs() {
      const parts = [];
      for (const [kind, id] of Object.entries(BUFF_POTION)) {
        const left = inventory.buffLeft(kind, cw.time);
        if (left > 0) parts.push([kind, id, Math.ceil(left)]);
      }
      // (round 31: the food you ate, in minutes; round 38: each kind of meal working, side by side)
      for (const m of inventory.meals(cw.time)) parts.push(['fed', m.id, (m.n > 1 ? `\u00d7${m.n} ` : '') + (m.left > 90 ? Math.ceil(m.left / 60) + 'm' : Math.ceil(m.left) + 's')]);
      const key = parts.map((p) => p.join(':')).join(',');
      if (key === buffKey) return;
      buffKey = key;
      buffsEl.innerHTML = parts.map(([kind, id, s]) => `<span class="buff${kind === 'fed' ? ' fed' : ''}" title="${itemName(id)}: ${kind === 'fed' ? CD.items[id].food.name + '. ' : ''}${CD.items[id].text}">${IC.itemIcon(id)}${typeof s === 'number' ? s + 's' : s}</span>`).join('');
    }

    // What's in reach: a loot bag, a weapon on the ground, a chest or the trader. G (or the button in
    // the middle of the screen) acts on it.
    const interactEl = $('interact'), interactText = $('interact-text');
    const heroicEl = $('interact-heroic');                // (round 28: a dungeon's Heroic door)
    let inReach = null, reachTimer = 0;
    function updateReach(dt) {
      reachTimer -= dt;
      if (reachTimer > 0) return;
      reachTimer = 0.1;
      let best = null, bestD = INV.PICK_RANGE;
      const p = pickups.nearest(player.position);
      if (p) { best = p; bestD = Math.hypot(p.pos.x - player.position.x, p.pos.z - player.position.z); }
      for (const [a, T] of traderOf) {
        const d = Math.hypot(a.ch.position.x - player.position.x, a.ch.position.z - player.position.z);
        if (d < 2.8 && d < bestD + 0.6) { best = { kind: 'trader', trader: T }; bestD = d; }
        if (!shopEl.hidden && shopTrader === T && d > 4.5) setShop(false);
      }
      for (const [gid, a] of Object.entries(questActors)) {
        if (!a) continue;
        const d = Math.hypot(a.ch.position.x - player.position.x, a.ch.position.z - player.position.z);
        if (dialogGiver === gid && d > 4.5 && !(calledFrom && Math.hypot(player.position.x - calledFrom.x, player.position.z - calledFrom.z) < 3)) closeDialog();
        // round 14d: someone who trades too (the raid's keeper): the quest when there is one to give or
        // hand in (the conversation has a Trade button), else straight to the trade
        if (traderOf.has(a) && !'!?'.includes(questLog.marker(gid) || '-')) continue;
        if (d < 2.8 && d < bestD + 0.6) { best = { kind: 'quest', giver: gid }; bestD = d; }
      }
      // round 18: a quest's thing lying out in the land; someone waiting to be brought home
      if (!den.active && !gathering) {
        for (const [qid, v] of questThings) {
          const d = Math.hypot(v.x - player.position.x, v.z - player.position.z);
          if (d < 2.2 && (!best || d - 1.5 < bestD)) { best = { kind: 'qfind', qid }; bestD = d - 1.5; }      // (before a barrel beside it)
        }
        for (const [qid, list] of clueThings) for (const t of list) {                 // (round 42: something to look at)
          if (!t.group.visible) continue;
          const d = Math.hypot(t.x - player.position.x, t.z - player.position.z);
          if (d < 2.6 && (!best || d - 1.5 < bestD)) { best = { kind: 'qclue', qid, k: t.k }; bestD = d - 1.5; }
        }
        for (const [qid, e] of escorts) {
          if (questLog.following(qid)) continue;
          const d = Math.hypot(e.actor.ch.position.x - player.position.x, e.actor.ch.position.z - player.position.z);
          if (d < 2.6 && (!best || d - 1.5 < bestD)) { best = { kind: 'qperson', qid }; bestD = d - 1.5; }
        }
      }
      // round 16: a tree, rock or vein to gather (while you gather: how far along); a door or a crate you built
      if (!den.active && gathering) { best = { kind: 'gathering' }; bestD = 0; }
      else if (!den.active) {
        const n = gather.near(player.position);
        const dn = n ? Math.hypot(n.pos[0] - player.position.x, n.pos[1] - player.position.z) - BU.radiusOf(n) : Infinity;
        if (n && (!best || dn < bestD + 0.3)) { best = { kind: 'node', node: n }; bestD = dn; }
        const fy = player.facingYaw, bp = builds.usable(player.position, BU.PIECES.bed ? 2.4 : 1.9, { x: Math.sin(fy), z: Math.cos(fy) });
        const db = bp ? Math.hypot(bp.x - player.position.x, bp.z - player.position.z) : Infinity;
        if (bp && (!best || db < bestD + 0.3)) { best = { kind: 'piece', piece: bp }; bestD = db; }
      }
      // round 31: by a fire with raw meat in the bag: cook it
      {
        const f = nearFire(player.position), raw = RAW_MEAT.filter((id) => inventory.count(id));
        if (f && raw.length) {
          const d = Math.hypot(f.x - player.position.x, f.z - player.position.z);
          if (!best || d < bestD + 0.3) { best = { kind: 'cook', raw }; bestD = d; }
        }
      }
      // round 15c: a waystone
      if (!den.active && !gathering) {
        const ws = WD.stoneNear(player.position);
        const d = ws ? Math.hypot(ws.pos[0] - player.position.x, ws.pos[1] - player.position.z) : Infinity;
        if (ws && (!best || d < bestD + 0.6)) { best = { kind: 'stone', stone: ws }; bestD = d; }
      }
      // (round 33) a town's notice board
      if (!den.active && !gathering) {
        const nb = boardNear(player.position);
        if (nb && (!best || nb.d < bestD + 0.3)) { best = { kind: 'board', board: nb.board }; bestD = nb.d; }
      }
      // (round 36) a rift gate in a town; in the trial, the way back; a captive whose guards are down
      if (!den.active && !trial && !gathering) {
        const gn = gateNear(player.position);
        if (gn && (!best || gn.d < bestD + 0.3)) { best = { kind: 'gate', gate: gn.gate }; bestD = gn.d; }
      }
      if (trial) {
        const ex = trialAt(RTD.exit[0], RTD.exit[1]), d = Math.hypot(ex.x - player.position.x, ex.z - player.position.z);
        if (d < 3) { best = { kind: 'texit' }; bestD = d; }
      }
      if (task && task.kind === 'rescue' && task.guarded && task.state === 'clock' && !taskAlive().length) {
        const a = areaPeople.get('event_task_rescue'), d = a ? Math.hypot(a.ch.position.x - player.position.x, a.ch.position.z - player.position.z) : 99;
        if (d < TKD.rescue.free && (!best || d - 1.5 < bestD)) { best = { kind: 'tfree' }; bestD = d - 1.5; }
      }
      // a dungeon's way in out in the land; inside, its two ways out
      if (den.active) {
        const ex = den.exitNear(player.position);
        if (ex) best = { kind: 'exit', exit: ex };
        // (round 28a: walk into the portal and you are out; G or the button at the portal does it too)
        if (ex && !travelling && !playerCombat.dead && den.exitNear(player.position, 0.9)) { leaveDen(); return; }
      } else {
        for (const [id, D] of Object.entries(DUNGEONS)) {
          if (!D.mouth) continue;
          const ce = D.mouth.enter, d = Math.hypot(ce[0] - player.position.x, ce[2] - player.position.z);
          if (d < 4 && (!best || d < bestD + 0.6)) { best = { kind: 'cave', dungeon: id }; bestD = d; }    // (a wide opening)
        }
      }
      inReach = playerCombat.dead || travelling || (quiet() && best && !['quest', 'exit'].includes(best.kind)) ? null : best;       // (round 46: nothing to pick up in the middle of it)
      interactEl.hidden = !inReach;
      // (round 28: a dungeon's Heroic door, for a gear score of its top level)
      const hero = inReach && inReach.kind === 'cave' ? DUNGEONS[inReach.dungeon] : null;
      heroicEl.hidden = !hero;
      if (hero) {
        const need = DN.heroicNeed(hero), have = inventory.gearScore(), ok = have >= need;
        const html = ok ? `Heroic<small>foes ${DN.HEROIC} levels up, better loot</small>` : `Heroic<small>needs gear score ${need} (yours ${have})</small>`;
        if (heroicEl.dataset.html !== html) { heroicEl.dataset.html = html; $('heroic-text').innerHTML = html; }
        heroicEl.disabled = !ok;
      }
      if (inReach) {
        const html = inReach.kind === 'trader' ? `Talk to ${inReach.trader.name.split(' ')[0]}` :
          inReach.kind === 'quest' ? `Talk to ${QUEST_GIVERS[inReach.giver].name.split(' ')[0]}` :
          inReach.kind === 'cave' ? `Enter ${DUNGEONS[inReach.dungeon].name}<small>${unlocked('dungeon') ? `levels ${DUNGEONS[inReach.dungeon].levels.join('-')}` : `opens at level ${unlockOf('dungeon').level}`}</small>` :
          inReach.kind === 'exit' ? inReach.exit.text :
          inReach.kind === 'stone' ? (atlas.knowsStone(inReach.stone.id) ? `Travel<small>${inReach.stone.name}</small>` : `Touch the waystone<small>${inReach.stone.name}</small>`) :
          inReach.kind === 'gathering' ? `Stop<small>${nodeVerb(gathering.n)}: ${gathering.hits} / ${BU.NODES[gathering.n.type].hits}</small>` :
          inReach.kind === 'qfind' ? `${CD.quests[inReach.qid].goal.verb || 'Pick up'}<small>${CD.quests[inReach.qid].goal.item}</small>` :
          inReach.kind === 'qclue' ? `Look closer<small>${CD.quests[inReach.qid].goal.clues[inReach.k].name}</small>` :
          inReach.kind === 'qperson' ? `Talk to ${CD.quests[inReach.qid].goal.person.name.split(' ')[0]}` :
          inReach.kind === 'node' ? `${nodeVerb(inReach.node)}${canTake(inReach.node) ? '' : `<small>you need a ${itemName(BU.toolOf(inReach.node))}</small>`}` :
          inReach.kind === 'piece' ? (BU.PIECES[inReach.piece.type].door ? (inReach.piece.open ? `Close the ${BU.PIECES[inReach.piece.type].gate ? 'gate' : 'door'}` : `Open the ${BU.PIECES[inReach.piece.type].gate ? 'gate' : 'door'}`) : BU.PIECES[inReach.piece.type].bed ? `Rest<small>Home ${inReach.piece.home}: heal, save, get up here after a fall</small>` :
            BU.PIECES[inReach.piece.type].use === 'anvil' ? 'Work at the anvil<small>make your gear better, reroll, mend</small>' : BU.PIECES[inReach.piece.type].use === 'bell' ? 'Ring the bell' :
            `Open the ${BU.PIECES[inReach.piece.type].name.toLowerCase()}`) :
          inReach.kind === 'board' ? `Read the notice board<small>${inReach.board.name}</small>` :
          inReach.kind === 'gate' ? `Rift Trial<small>level ${trialLevel()} · ticket ${TR.ticket(trialLevel())} coins</small>` :
          inReach.kind === 'texit' ? (trial && trial.run.over ? `Back to ${trial.gate.name}` : 'Step out<small>the ticket is spent</small>') :
          inReach.kind === 'tfree' ? `Free ${task ? task.q.goal.person.name.split(',')[0] : 'them'}` :
          inReach.kind === 'cook' ? `Cook your meat<small>${inReach.raw.map((id) => `${inventory.count(id)} ${itemName(id).toLowerCase()}`).join(', ')}</small>` :
          inReach.kind === 'chest' ? (inReach.gold ? 'Open the golden chest' : guardOf(inReach) ? `Locked<small>${guardOf(inReach)} has the key</small>` : 'Open the chest') : pickupLabel(inReach);
        if (html !== interactHtml) { interactHtml = html; interactText.innerHTML = html; }
      }
    }
    // The pick-up button says what is there: "Pick up [icon] Thorn Pelt ×2 [icon] Iron Cap · 8 coins".
    let interactHtml = '';
    // The same item with the same rarity and bonus counts as one line ("×2").
    function groupItems(list) {
      const groups = new Map();
      for (const x of list) {
        const k = typeof x === 'string' ? x : x.id + '|' + x.r + '|' + JSON.stringify(x.s);
        const g = groups.get(k);
        if (g) g.n++; else groups.set(k, { x, n: 1 });
      }
      return [...groups.values()];
    }
    function pickupLabel(p) {
      const list = groupItems(p.items);
      const parts = list.slice(0, 2).map(({ x, n }) => `${IC.iconOf(x)}<span class="${rarityCls(x)}">${itemName(x)}${n > 1 ? ' ×' + n : ''}</span>`);
      if (list.length > 2) parts.push(`<span>+${list.length - 2} more</span>`);
      if (p.coins) parts.push(`<span class="coin">${p.coins}</span>`);
      return '<span>Pick up</span>' + parts.join('');
    }
    // What you took shows where the button was, then rises and fades.
    const lootPopEl = $('loot-pop');
    let lootPopTimer = 0;
    function lootPop(got, head) {
      const lines = head ? [`<div class="loot-line head">${head}</div>`] : [];
      for (const { x, n } of groupItems(got.items)) {
        const m = INV.modOf(x);
        lines.push(`<div class="loot-line ${rarityCls(x)}">${IC.iconOf(x)}<span>${itemName(x)}${n > 1 ? ' ×' + n : ''}${m && (m.r !== 'grey' || m.u) ? ' · ' + INV.statText(INV.statsOf(x)) : ''}</span></div>`);
      }
      if (got.coins) lines.push(`<div class="loot-line coins"><span class="coin">${got.coins}</span><span>coins</span></div>`);
      if (lines.length <= (head ? 1 : 0)) return;
      lootPopEl.innerHTML = lines.join('');
      if (touchMode) placeFloaters();                // (round 33: where nothing else is)
      clearTimeout(lootPopTimer);
      lootPopTimer = setTimeout(() => { lootPopEl.textContent = ''; }, 3000);
    }
    function lootLine(got) {
      const parts = groupItems(got.items).map(({ x, n }) => itemName(x) + (n > 1 ? ' ×' + n : ''));
      if (got.coins) parts.push(got.coins + ' coins');
      return parts.join(', ');
    }
    // Round 25: a chest kept by a boss (a castle keep's, on its top) is locked while that boss stands: its name, or null.
    function guardOf(p) {
      if (!p || !p.guard) return null;
      const s = worldBosses.at(p.guard);
      if (!s || (s.downAt && cw.time < s.downAt + worldBosses.respawn)) return null;
      return (CD.bosses[s.spec.base || s.spec.id] || {}).name || 'Its keeper';
    }
    function interact() {
      if (ride.on) dismount();                             // (round 28: off the mount to talk, gather, open, travel)
      if (!inReach) { gatherHint(); return; }
      if (inReach.kind === 'chest' && guardOf(inReach)) { toast(`The chest is locked. ${guardOf(inReach)} has the key: bring them down first.`); return; }
      if (inReach.kind === 'trader') { shopTab = 'buy'; shopTrader = inReach.trader; setShop(true); return; }
      if (inReach.kind === 'quest') { openDialog(inReach.giver); return; }
      if (inReach.kind === 'cave') { enterDen(inReach.dungeon); return; }
      if (inReach.kind === 'exit') { leaveDen(); return; }
      if (inReach.kind === 'stone') { useStone(inReach.stone); return; }
      if (inReach.kind === 'gathering') { stopGather(); return; }
      if (inReach.kind === 'node') { startGather(inReach.node); return; }
      if (inReach.kind === 'qfind') { findIt(inReach.qid); return; }
      if (inReach.kind === 'qclue') { lookAtClue(inReach.qid, inReach.k); return; }
      if (inReach.kind === 'qperson') { meetEscort(inReach.qid); return; }
      if (inReach.kind === 'piece') {
        const P = BU.PIECES[inReach.piece.type];
        if (P.door) useDoor(inReach.piece); else if (P.bed) restAt(inReach.piece); else if (P.use === 'anvil') openAnvil(); else if (P.use === 'bell') ringBell(inReach.piece); else openCrate(inReach.piece);
        return;
      }
      if (inReach.kind === 'cook') { cookAll(); return; }
      if (inReach.kind === 'board') { openBoard(inReach.board); return; }
      if (inReach.kind === 'gate') { openGate(inReach.gate); return; }        // (round 36)
      if (inReach.kind === 'texit') { leaveTrial(); return; }
      if (inReach.kind === 'tfree') { freeCaptive(); return; }
      const got = pickups.take(inReach, inventory);
      lootPop(got, inReach.kind === 'chest' ? 'The chest held' : '');
      if (got.left) toast(lootLine(got) ? 'No room in your bags: some things were left behind.' : 'No room in your bags.');
      if (got.coins) sound.coin();
      const kinds = new Set(got.items.map((x) => CD.items[INV.idOf(x)].kind));
      if (kinds.has('armour') || kinds.has('weapon')) {
        setTimeout(() => toast(`New ${kinds.has('armour') ? 'armour' : 'weapon'} in your bag: press I (or click your portrait) to ${kinds.has('armour') ? 'wear' : 'hold'} it.`), 2700);
      }
      afterInventory();
      reachTimer = 0;
    }
    interactEl.addEventListener('click', (e) => { interact(); e.currentTarget.blur(); });
    function enterHeroic() {
      if (!inReach || inReach.kind !== 'cave') return;
      const D = DUNGEONS[inReach.dungeon], need = DN.heroicNeed(D);
      if (inventory.gearScore() < need) { toast(`${D.name} Heroic asks for gear score ${need}: yours is ${inventory.gearScore()}. Wear gear of a higher item level.`); return; }
      if (ride.on) dismount();
      enterDen(inReach.dungeon, true);
    }
    heroicEl.addEventListener('click', (e) => { enterHeroic(); e.currentTarget.blur(); });

    // ---------------------------------------------------------------- quests (quests.js)
    // Talk to a quest giver (G, or the button in the middle): what they say depends on the quest's
    // stage. The tracker under your frame shows the quests you are on.
    const dialogEl = $('dialog'), dialogQuest = $('dialog-quest'), dialogActions = $('dialog-actions');
    let dialogGiver = null;
    let calledFrom = null;          // (round 44) he called over to you from further off: the talk stays until you walk away from here
    function callOver(giver, id) { openDialog(giver, null, id); if (dialogGiver === giver) calledFrom = V.copy(player.position); }
    const speciesName = (id) => (CD.wildlife[id] || CD.enemies[id] || { name: id }).name;
    // Round 46 (owner: "Dungeons should open at level 6 quests that send you to a dungeon should be aware and have a
    // fulfilment thing"): how a quest into a dungeon stands: null for any other; else {locked (its way in is not open to you
    // yet), need (the level that opens it), low (you may go in, but its foes are above you), best, D}.
    function denGate(q) {
      const D = q && q.goal.kind === 'clear' ? DUNGEONS[q.goal.dungeon] : null, u = unlockOf('dungeon');
      if (!D) return null;
      return { D, need: u ? u.level : 1, locked: !unlocked('dungeon'), best: D.levels[0], low: progress.level < D.levels[0] - 1 };
    }
    // its line in your list: getting ready, on your way, and inside: the chambers, the chief, the beast
    function denTask(q) {
      const g = denGate(q);
      if (!g) return null;
      if (g.locked) return { text: `First reach level ${g.need} (you are ${progress.level})`, k: denReady(g.need) };
      if (den.active && den.id === g.D.id) {
        const p = den.progress();
        if (g.D.raid) return null;
        const beast = CD.beasts[g.D.beast];
        if (!p.chief) return p.cleared < p.total ? { text: `Chambers cleared: ${p.cleared} / ${p.total}`, k: p.cleared / (p.total + 2) } : { text: `Bring down ${CD.enemies[g.D.chief].name}`, k: p.total / (p.total + 2) };
        return { text: `Bring down ${beast ? beast.name : 'what lives at the bottom'}`, k: (p.total + 1) / (p.total + 2) };
      }
      return g.low ? { text: `${g.D.name}: best from level ${g.best} (you are ${progress.level})` } : { text: `Go into ${g.D.name} (levels ${g.D.levels.join('\u2013')})` };
    }
    // how far you are from level 1 to `need`, by experience
    function denReady(need) { const all = PR.Progress.xpToReach(need) || 1, now = PR.Progress.xpToReach(progress.level) + (progress.xp || 0); return Math.max(0.04, Math.min(1, now / all)); }
    // while a dungeon is shut to you, its quest's marker leads to work for your level instead
    let readyWork = null, readyAt = -9;
    function workMeanwhile() {
      if (cw.time - readyAt > 2 || cw.time < readyAt) { readyAt = cw.time; readyWork = whereToGo().find((w) => w.kind === 'quests') || null; }
      return readyWork ? { x: readyWork.x, z: readyWork.z, label: 'Work for your level' } : null;
    }
    function dungeonsWaiting() {
      const w = Object.keys(CD.quests).filter((id) => questLog.stage(id) === 'active' && denGate(CD.quests[id]));
      if (!w.length) return '';
      atlas.track('quest:' + w[0]); setTimeout(renderTracker, 0);
      return ` You are ready for ${CD.quests[w[0]].name}: the gold marker leads there now.`;
    }
    // What a quest asks, in a line: "Defeat 3 Thornhounds.", "Go to the Drowned Shrine.", "Defeat Corran Mirewater in Mirewater Grotto."
    function goalText(q) {
      const g = q.goal;
      if (g.clues) return `Go to ${WD.place(g.place) ? WD.place(g.place).name : g.place} and look at what is there.`;      // (round 42)
      if (g.kind === 'reach') return `Go to ${WD.place(g.place) ? WD.place(g.place).name : g.place}.`;
      // (2026-10-26: a dungeon is cleared when the beast in its lair falls, past the chief's hall)
      if (g.kind === 'clear') {
        const D = DUNGEONS[g.dungeon];
        if (D && D.raid) return `Clear ${D.name}: past its six guardians, down to the bottom.`;
        const dg = denGate(q), first = dg && dg.locked ? ` Dungeons open to you at level ${dg.need} (you are ${progress.level}): take other work until then, the marker shows some.` :
          dg && dg.low ? ` Best from level ${dg.best} (you are ${progress.level}).` : '';
        return D ? `Clear ${D.name}: get past ${CD.enemies[D.chief].name} and down to the bottom.${first}` : g.label;
      }
      if (g.kind === 'talk') return `Talk to ${QUEST_GIVERS[g.giver] ? QUEST_GIVERS[g.giver].name : g.giver}.`;
      if (g.kind === 'arena') return `Clear the arena: ${CD.arena.waves.length} waves, ${CD.arena.waves.reduce((n, w) => n + w.length, 0)} fighters at your level.`;
      // (round 18) find something, bring someone home, bring things
      if (g.kind === 'find' && g.verb) return `${g.verb} ${g.item}, then go back to ${QUEST_GIVERS[q.giver] ? QUEST_GIVERS[q.giver].name.split(' ')[0] : 'whoever sent you'}.`;   // (round 25)
      if (g.kind === 'find') return `Find ${g.item} and bring it back.`;
      if (g.kind === 'escort') return `Find ${g.person.name} and bring them to ${WD.place(g.to) ? WD.place(g.to).name : 'safety'}.`;
      if (g.kind === 'bring') return `Bring ${g.count} ${itemName(g.item).toLowerCase()} (you have ${Math.min(inventory.count(g.item), 999)}).`;
      if (g.faction) return `Defeat ${g.count} ${g.label.replace(/ defeated$/, '')}.`;
      return `Defeat ${g.count} ${speciesName(g.species)}${g.count > 1 ? 's' : ''}.`;
    }
    // `say`: which line ('accepted', 'done' ...; else the quest's stage); `only`: talk about this quest.
    // Round 25: a how-to line for a keyboard or a touch screen ({keys, touch}), in the dialog and as a longer toast.
    const tipText = (t) => (touchMode ? t.touch : t.keys) || t.keys || '';
    function tipToast(t) { toast(tipText(t)); }
    // Round 26: the hidden meter is never shown; a choice that moves it gives only a flicker at the edges of the view:
    // warm for the road where old and new join, cold for the fall.
    // The Lab's view of it (Settings → Tune → The hidden meter): the number, where it leans, each choice, the log.
    const tunePane = document.querySelector('[data-pane="tune"]');
    let fateShown = '';
    const LEAN = { fall: 'the fall: below -30 the world is destroyed', refuse: 'the middle: the old world returns, the Formless only banished (-30 to +50)',
      mend: 'two worlds, one door (+51 and up, the hardest ending)' };
    function syncFateLab() {
      fateShown = story.meter + ':' + gameLog.length;
      const M = Object.assign({ refuse: 25, mend: 60 }, CD.story.meter || {});
      $('fate-value').textContent = `${story.meter > 0 ? '+' : ''}${story.meter}: ${LEAN[story.leaning()]}. Refusing at the end needs ${M.refuse}; the good ending +${M.mend}.`;
      const rows = Object.entries(story.chose).map(([qid, cid]) => {
        const q = CD.quests[qid], c = q && (q.choices || []).find((x) => x.id === cid);
        return `<li><b>${q ? q.name : qid}</b>: ${c ? c.label : cid} <i>${c && c.meter ? (c.meter > 0 ? '+' : '') + c.meter : '0'}</i></li>`;
      });
      $('fate-choices').innerHTML = rows.length ? rows.join('') : '<li>No choices made yet.</li>';
      $('fate-log').textContent = gameLog.slice(-10).reverse().map((e) => `${e.at} ${e.kind}: ${e.text}`).join('\n');
    }
    $('fate-down').addEventListener('click', () => { story.meter = Math.max(-100, story.meter - 10); logEvent('meter', `Lab: -10, now ${story.meter}`); fateCue(-10); syncFateLab(); });
    $('fate-up').addEventListener('click', () => { story.meter = Math.min(100, story.meter + 10); logEvent('meter', `Lab: +10, now ${story.meter}`); fateCue(10); syncFateLab(); });
    $('fate-reset').addEventListener('click', () => { story.meter = (CD.story.meter || {}).start || 0; story.chose = {}; logEvent('meter', 'Lab: reset'); syncFateLab(); });
    function fateCue(d) {
      if (!d) return;
      const el = $('fate-cue');
      el.className = d > 0 ? 'warm' : 'cold';
      void el.offsetWidth;                                       // (start the fade again)
      el.classList.add('on');
      setTimeout(() => el.classList.remove('on'), 60);
      if (tunePane && !tunePane.hidden) syncFateLab();
    }
    function openDialog(giver, say, only) {
      // (round 32: the one a persuasion quest sends you to: the conversation, three rounds of answers)
      const talkId = !say && !only ? questLog.persuading(giver) : null;
      if (talkId) { openPersuade(giver, talkId, []); return; }
      const g = QUEST_GIVERS[giver], id = only || questLog.questOf(giver);
      if (!g) return;
      dialogGiver = giver;
      $('dialog-face').src = g.look.model && CD.ancients && CD.ancients.portraits[g.look.model] ? CD.ancients.portraits[g.look.model] : portraitOf(MODEL.portraitForNpc[giver] || MODEL.portraitFor[g.look.base]);
      $('dialog-name').textContent = g.name;
      $('dialog-title').textContent = g.title;
      // (round 19: a bounty just handed in waits a while before it is on offer again)
      const waiting = !!id && questLog.stage(id) === 'offered' && !questLog.open(id) && !!CD.quests[id].repeat;
      const stage = !id || waiting ? 'done' : questLog.stage(id), q = id && CD.quests[id];
      const key = say || { offered: 'offer', active: 'active', ready: 'ready', done: 'done' }[stage];
      // (round 26: a line can differ by what you chose before: `say_if` [{key, flag, text}], the first whose flag is set)
      const alt = id && q && (q.say_if || []).find((a) => a.key === key && story.flags.has(a.flag));
      $('dialog-text').textContent = id ? (alt ? alt.text : questLog.say(id, key)) : idleLine(giver);
      // round 14: the main story's offers and hand-ins are read aloud
      if (id && q && q.main && (CD.story.voiced_keys || []).includes(key)) voice.speak(giver, questLog.say(id, key), g.look.base); else voice.stop();
      dialogQuest.innerHTML = '';
      const handsIn = id && QL.QuestLog.handInTo(id) === giver;          // a "talk" step is handed in to someone else
      if (q && waiting) dialogQuest.innerHTML = `<b>${q.name}</b><small>${q.goal.kind === 'arena' ? 'The arena' : 'Bounty'} · done ${questLog.times(id)} time${questLog.times(id) === 1 ? '' : 's'}</small><span>On offer again in about ${Math.max(1, Math.ceil(questLog.state[id].wait / 60))} minutes.</span>`;
      if (q && stage !== 'done') {
        const where = q.where ? ' ' + q.where + '.' : WD.questSpot(id) ? ' ' + WD.questSpot(id).near : '';      // (round 18: its spot)
        const goal = stage === 'offered' ? `${goalText(q)}${where}` :
          stage === 'ready' && !handsIn ? `${goalText(q)}${where} The marker shows the way.` :
          stage === 'ready' ? 'Done: collect your reward.' : q.goal.count > 1 ? `${q.goal.label}: ${questLog.count(id)} / ${q.goal.count}` : denGate(q) ? goalText(q) : q.goal.label;
        const reward = questLog.rewardItems(id, inventory).map((x) => `${IC.iconOf(x)}<span class="${rarityCls(x)}">${itemName(x)}${INV.modOf(x) && (INV.modOf(x).r !== 'grey' || INV.modOf(x).u) ? ' (' + INV.statText(INV.statsOf(x)) + ')' : ''}</span>`).join('') +
          (questLog.reward(id).coins ? `<span class="coin">${questLog.reward(id).coins}</span>` : '') + (questLog.reward(id).xp ? `<span>${questLog.reward(id).xp} experience</span>` : '');
        const chain = q.repeat ? `<small>Bounty · on offer again a while after you hand it in${questLog.times(id) ? ` · done ${questLog.times(id)}×` : ''}</small>` :
          q.line_name ? `<small>${q.main ? 'Main story · ' : ''}${q.line_name} · ${q.step} of ${q.of}${q.level ? ' · level ' + q.level : ''}</small>` : '';
        dialogQuest.innerHTML = `<b>${q.name}</b>${chain}<span>${goal}</span><span class="reward">Reward: ${reward}</span>`;
        // (round 25: the first quests teach the basics: how, for a keyboard or a touch screen)
        if (q.tip && (key === 'accepted' || key === 'active')) dialogQuest.insertAdjacentHTML('beforeend', `<span class="tip">${tipText(q.tip)}</span>`);
      }
      dialogActions.textContent = '';
      const button = (label, primary, fn) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn' + (primary ? ' primary' : ''); b.textContent = label;
        b.addEventListener('click', fn);
        dialogActions.appendChild(b);
        return b;
      };
      const B = q ? q.buttons : { bye: 'Goodbye' };
      let first = null;
      if (stage === 'offered') {
        first = button(B.accept, true, () => {
          questLog.accept(id, inventory); atlas.track('quest:' + id); afterQuest(); openDialog(giver, 'accepted', id);
          if (q.tip) tipToast(q.tip);
        });
        // (round 42: three ways to take a job: as it is, for more (they pay a quarter more, and think a little less of you),
        // or for nothing (your morale rises: word gets round))
        const D42 = CD.deals;
        if (key === 'offer' && D42 && !q.main && !q.opening && !q.ancient && !q.path && q.goal.kind !== 'persuade' && q.goal.kind !== 'arena' && (q.reward.coins || 0) >= D42.from) {
          const take = (deal) => {
            questLog.accept(id, inventory); questLog.deal(id, deal); atlas.track('quest:' + id);
            const m = D42[deal].morale; story.meter = Math.max(-100, Math.min(100, story.meter + m)); fateCue(m);
            logEvent('deal', `${q.name}: ${deal} (meter ${m > 0 ? '+' : ''}${m}, now ${story.meter})`);
            afterQuest(); saveGame(); openDialog(giver, 'accepted', id);
            const S = D42[deal].say; $('dialog-text').textContent = S[id.length % S.length] + ' ' + questLog.say(id, 'accepted');
          };
          button(`Ask for more (+${Math.round(questLog.reward(id).coins * D42.more.coins)} coins)`, false, () => take('more')).classList.add('choice');
          button('Keep your coins', false, () => take('free')).classList.add('choice');
        }
        if (key === 'offer') button(B.decline, false, () => { questLog.decline(id); afterQuest(); openDialog(giver, 'declined'); });
        else button(B.bye, false, closeDialog);
      } else if (stage === 'ready' && key === 'ready' && handsIn) {
        // (round 26: a quest that ends with a choice: a button for each way to settle it; what you choose moves the hidden
        // meter, and they answer you before the story goes on)
        const settle = (c) => {
          inventory.stampIl = INV.clampIl(Math.max(1, (CD.quests[id] && CD.quests[id].level) || progress.level));   // (round 28: rewards at the quest's level)
          const r = questLog.handIn(id, inventory, progress);
          if (r === 'full') { openDialog(giver, 'full'); return; }
          if (r !== 'ok') { afterQuest(); openDialog(giver, null, id); return; }
          if (q.goal.kind === 'escort') escortHome(id);
          const d = story.choose(id, c);
          const paid = questLog.reward(id), extra = c.extra || {};
          for (const it of extra.items || []) inventory.add(it, 1);
          inventory.coins += extra.coins || 0;
          lootPop({ items: questLog.rewardItems(id, inventory).concat(extra.items || []), coins: paid.coins + (extra.coins || 0) }, q.name);
          if (paid.coins || extra.coins) sound.coin();
          if (paid.xp) floatText(player.position, `+${paid.xp} XP`, 'xp', 2.5);
          logEvent('choice', `${q.name}: ${c.id} (meter ${d >= 0 ? '+' : ''}${d}, now ${story.meter})`);
          fateCue(d);
          afterInventory(); afterQuest(); afterProgress(); saveGame();
          $('dialog-text').textContent = c.say || questLog.say(id, 'done');
          dialogQuest.innerHTML = '';
          dialogActions.textContent = '';
          const next = questLog.nextMain(id) || q.then || Object.keys(CD.quests).find((n) => CD.quests[n].line === q.line && (CD.quests[n].requires || []).includes(id));
          const goOn = () => {
            if (next && CD.quests[next].giver === giver && questLog.stage(next) === 'offered' && questLog.open(next)) openDialog(giver, null, next);
            else closeDialog();
          };
          button(B.go_on || 'Go on', true, () => {
            // (round 26: the last step's answer is the ending: which one, the hidden meter decides)
            if (c.ending) { closeDialog(); showEnding(); return; }
            if (q.card) { closeDialog(); showOpening(q.card, goOn); return; }
            goOn();
          }).focus();
        };
        if (q.choices) {
          dialogQuest.insertAdjacentHTML('beforeend', `<span class="choose">${q.choose_text || 'How do you settle it?'}</span>`);
          for (const c of q.choices) {
            // (round 26: a choice can need the meter at a mark or more; below it, it shows, but cannot be taken)
            const locked = c.need && c.need.meter_min != null && story.meter < c.need.meter_min;
            const b = button(locked ? (c.locked || c.label) : c.label + (c.extra && c.extra.coins ? ` (+${c.extra.coins} coins)` : ''), false, () => { if (!locked) settle(c); });
            b.classList.add('choice');
            if (locked) { b.disabled = true; continue; }
            if (!first) first = b;
          }
        } else first = button(B.hand_in, true, () => {
          inventory.stampIl = INV.clampIl(Math.max(1, (CD.quests[id] && CD.quests[id].level) || progress.level));   // (round 28: rewards at the quest's level)
          const r = questLog.handIn(id, inventory, progress);
          if (r === 'full') { openDialog(giver, 'full'); return; }
          if (r !== 'ok') { afterQuest(); openDialog(giver, null, id); return; }        // (round 18: you sold what you were to bring)
          if (q.goal.kind === 'escort') escortHome(id);
          const paid = questLog.reward(id);
          lootPop({ items: questLog.rewardItems(id, inventory), coins: paid.coins }, q.name);
          if (paid.coins) sound.coin();
          if (paid.xp) floatText(player.position, `+${paid.xp} XP`, 'xp', 2.5);
          afterInventory();
          afterQuest();
          afterProgress();
          // the story goes straight on: the next step, if this person gives it (else their goodbye)
          // (round 25: a line that is not the main story goes on to its own next step too; `then`: the step after it)
          const next = questLog.nextMain(id) || q.then || Object.keys(CD.quests).find((n) => CD.quests[n].line === q.line && (CD.quests[n].requires || []).includes(id));
          if (q.tip_done) setTimeout(() => tipToast(q.tip_done), 1400);
          const goOn = () => {
            if (next && CD.quests[next].giver === giver && questLog.stage(next) === 'offered' && questLog.open(next)) openDialog(giver, null, next);
            else openDialog(giver, 'done', id);
          };
          // (round 26: some steps end on a memory or a sight: a card over the land, then the story goes on)
          if (q.card) { closeDialog(); showOpening(q.card, goOn); } else goOn();
        });
      } else {
        first = button(B.bye, true, closeDialog);
      }
      // (round 19: whatever else they have on offer, a button each)
      if (id) for (const other of questLog.alsoOffered(giver, id).slice(0, 3)) button(CD.quests[other].name, false, () => openDialog(giver, null, other));
      const ta = questActors[giver], T = ta && traderOf.get(ta);       // (round 14d: the raid's keeper trades too)
      if (T) button('Trade', false, () => { closeDialog(); shopTab = 'buy'; shopTrader = T; setShop(true); });
      dialogEl.hidden = false;
      freeMouse();
      if (first && !touchMode) first.focus({ preventScroll: true });
    }
    function closeDialog() { dialogEl.hidden = true; dialogGiver = null; calledFrom = null; persuasion = null; if (typeof voice !== 'undefined') voice.stop(); }

    // ---- Round 32 (owner, 2026-12-01: "add a bunch of social type quests where you try to convince someone to do something
    // and depending on your answers gain or lose morale ... The npc that you try to convince has kind of 3 question lines
    // with 3 answers each. most paths lead to bad 2 to neutral and 1 to the good outcome"): three rounds, three answers
    // each (in an order of their own for each quest and round). All three kind answers: good. Kind first and one hedge
    // after it: neutral. Anything else: bad. Morale moves by the outcome; what the giver wanted sends you back to them for
    // the reward; the rest is paid there and then (a gift of food, now and then gear; or the bribe; a little experience).
    let persuasion = null;                 // {id, target, picks}
    const TARGET_Q = {};
    for (const [qid, q] of Object.entries(CD.quests)) if (q.goal.kind === 'persuade') TARGET_Q[q.goal.target] = qid;
    const MORALE_WORD = { bad: 'Your morale falls', neutral: 'Your morale holds', good: 'Your morale rises' };
    // (someone with nothing for you: a word about how it went, or a nod)
    function idleLine(giver) {
      const qid = TARGET_Q[giver];
      if (qid && questLog.outcome(qid)) return { bad: 'They will not look at you.', neutral: 'They nod to you, a little warily.', good: 'They smile when they see you.' }[questLog.outcome(qid)];
      const g = QUEST_GIVERS[giver];
      return g && g.social32 ? 'They nod to you, and go back to what they were doing.' : '';
    }
    function answersOf(id, r) {
      const A = CD.quests[id].persuade.rounds[r].answers.slice();
      let h = 7;
      for (const ch of id + ':' + r) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      for (let i = A.length - 1; i > 0; i--) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; const j = h % (i + 1); [A[i], A[j]] = [A[j], A[i]]; }
      return A;
    }
    const persuadeOutcome = (picks) => (picks.every((t) => t === 'k') ? 'good' :
      picks[0] === 'k' && picks.filter((t) => t === 'k').length === 2 && picks.includes('h') ? 'neutral' : 'bad');
    function openPersuade(target, id, picks) {
      const q = CD.quests[id], P = q.persuade, g = QUEST_GIVERS[target];
      persuasion = { id, target, picks };
      dialogGiver = target;
      $('dialog-face').src = portraitOf(MODEL.portraitForNpc[target] || MODEL.portraitFor[g.look.base]);
      $('dialog-name').textContent = g.name;
      $('dialog-title').textContent = g.title;
      voice.stop();
      dialogActions.textContent = '';
      const button = (label, primary, fn) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn' + (primary ? ' primary' : ''); b.textContent = label;
        b.addEventListener('click', fn);
        dialogActions.appendChild(b);
        return b;
      };
      if (picks.length < P.rounds.length) {
        const r = picks.length;
        $('dialog-text').textContent = P.rounds[r].say;
        dialogQuest.innerHTML = `<b>${q.name}</b><small>Talking ${g.name.split(' ')[0]} round · ${r + 1} of ${P.rounds.length}</small><span>${q.goal.label}.</span>` +
          `<span class="choose">What do you say?</span>`;
        let first = null;
        for (const a of answersOf(id, r)) {
          const b = button(a.text, false, () => openPersuade(target, id, picks.concat(a.t)));
          b.classList.add('choice'); b.dataset.t = a.t;
          if (!first) first = b;
        }
        button('Leave it for now', false, closeDialog).classList.add('leave');
        dialogEl.hidden = false;
        freeMouse();
        if (first && !touchMode) first.focus({ preventScroll: true });
        return;
      }
      // how it went
      const outcome = persuadeOutcome(picks);
      questLog.settle(id, outcome);
      const d = story.choose(id, { id: outcome, meter: P.morale[outcome], flag: `persuaded:${id}:${outcome}` });
      logEvent('choice', `${q.name}: ${outcome} (${picks.join('')}; morale ${d >= 0 ? '+' : ''}${d}, now ${story.meter})`);
      fateCue(d);
      const giverName = (QUEST_GIVERS[q.giver] || {}).name || 'them';
      const paid = { coins: 0, items: [] };
      let xp = 0;
      if (outcome !== P.pays) {
        xp = outcome === 'neutral' ? P.xp_neutral : q.reward.xp;
        if (outcome === 'good' && P.gift) paid.items = giftFor(q);
        if (outcome === 'bad' && P.bribe) paid.coins = P.bribe;
        inventory.stampIl = INV.clampIl(q.level || progress.level);
        const kept = paid.items.filter((x) => inventory.add(x, 1));
        inventory.coins += paid.coins;
        if (kept.length < paid.items.length) toast('No room in your bag: some of the gift was left behind.');
        if (paid.items.length || paid.coins) lootPop({ items: kept, coins: paid.coins }, q.name);
        if (paid.coins) sound.coin();
        if (xp) { progress.gain(xp); floatText(player.position, `+${xp} XP`, 'xp', 2.5); }
      }
      afterInventory(); afterQuest(); afterProgress(); saveGame();
      $('dialog-text').textContent = P.ends[outcome];
      const signed = (v) => (v > 0 ? '+' : '') + v;
      dialogQuest.innerHTML = `<b>${q.name}</b>` +
        `<span class="morale-line ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${MORALE_WORD[outcome]}${d ? ` (${signed(d)})` : ''}: morale ${signed(story.meter)}.</span>` +
        (outcome === P.pays ? `<span>Go back to ${giverName} for your reward.</span>` :
          `<span>${outcome === 'good' && P.gift ? `${giverName} gets nothing from you, and nor do you from them.` : outcome === 'bad' && P.bribe ? `${giverName} will hear nothing from them.` : 'Nothing changes.'}${xp ? ` (+${xp} experience)` : ''}</span>`);
      button('Go on', true, closeDialog).focus({ preventScroll: true });
      dialogEl.hidden = false;
      freeMouse();
    }
    // the gift for doing right against the giver's wish: two or three of something cooked; now and then a piece of gear for
    // your path at the quest's level (its colour by level: green under 6, blue, now and then Epic from 20)
    function giftFor(q) {
      const L = q.level || progress.level, R = cw.random;
      const foods = ['roast_meat', 'flatbread', 'cabbage_stew'].concat(L >= 20 ? ['drake_steak', 'chitin_roast'] : []).filter((f) => CD.items[f]);
      const [lo, hi] = q.persuade.gift.food, n = lo + Math.floor(R() * (hi - lo + 1)), out = [];
      const f1 = foods[Math.floor(R() * foods.length)], f2 = foods[Math.floor(R() * foods.length)];
      for (let k = 0; k < n; k++) out.push(k < 2 ? f1 : f2);
      if (R() < q.persuade.gift.gear) {
        const C = (CD.talents.classes || {})[inventory.cls] || null;
        const sets = C ? C.armour : ['leather'], weapons = C ? C.weapons.filter((w) => CD.items[w]) : ['sword'];
        const id = R() < 0.35 && weapons.length ? weapons[Math.floor(R() * weapons.length)] : sets[sets.length - 1] + '_' + CD.armour_slots[Math.floor(R() * CD.armour_slots.length)];
        const r = L >= 20 && R() < 0.35 ? 'purple' : L >= 6 ? 'blue' : 'green';
        out.push(INV.carry(INV.gateRarity(INV.rollMod(id, r, R), L), { id, il: L }));
      }
      return out;
    }

    // ---- Round 32: the morale ring round your portrait (owner: "a circle that starts at 12 ocklok north at grey then can go
    // to red to the left as minus 100 or blue, to the right as blue max good doings"): a full turn at +100 or -100
    let ringShown = null;
    function ringPoint(deg, r) { const a = (deg - 90) * Math.PI / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; }
    function arcPath(deg) {
      if (!deg) return '';
      const r = 46, [sx, sy] = ringPoint(0, r);
      if (Math.abs(deg) >= 359.9) { const [hx, hy] = ringPoint(180, r); return `M${sx} ${sy}A${r} ${r} 0 1 1 ${hx} ${hy}A${r} ${r} 0 1 1 ${sx} ${sy}`; }
      const [ex, ey] = ringPoint(deg, r);
      return `M${sx.toFixed(2)} ${sy.toFixed(2)}A${r} ${r} 0 ${Math.abs(deg) > 180 ? 1 : 0} ${deg > 0 ? 1 : 0} ${ex.toFixed(2)} ${ey.toFixed(2)}`;
    }
    function tickPath(deg) { const [ax, ay] = ringPoint(deg, 41), [bx, by] = ringPoint(deg, 51); return `M${ax.toFixed(2)} ${ay.toFixed(2)}L${bx.toFixed(2)} ${by.toFixed(2)}`; }
    const MORALE_LEAN = { fall: 'below -30: the world will fall', refuse: '-30 to +50: the old world returns, the Formless only banished', mend: 'above +50: two worlds, one door' };
    function updateMoraleRing() {
      const m = Math.max(-100, Math.min(100, Math.round(story.meter)));
      if (m === ringShown) return;
      ringShown = m;
      const M = CD.story.meter || {}, ring = $('morale-ring');
      ring.classList.toggle('up', m > 0); ring.classList.toggle('down', m < 0);
      $('morale-arc').setAttribute('d', arcPath(m * 3.6));
      $('morale-tick-low').setAttribute('d', tickPath((M.refuse == null ? -30 : M.refuse) * 3.6));
      $('morale-tick-high').setAttribute('d', tickPath((M.mend == null ? 51 : M.mend) * 3.6));
      $('me-face').title = `Bag (I) · Morale ${m > 0 ? '+' : ''}${m}: ${MORALE_LEAN[story.leaning()]}`;
    }
    // After the quest log changes: say so, update the tracker, save.
    function afterQuest() {
      for (const ev of questLog.events) {
        const q = CD.quests[ev.id];
        const giver = QUEST_GIVERS[q.giver] ? QUEST_GIVERS[q.giver].name : '';
        if (ev.what === 'accepted') { toast(`New quest: ${q.name}`); sound.quest(false); }
        if (ev.what === 'progress') note(`${q.goal.label} ${ev.count} / ${q.goal.count}`);
        if (ev.what === 'ready') {
          const to = QL.QuestLog.handInTo(ev.id), name = QUEST_GIVERS[to] ? QUEST_GIVERS[to].name : giver;
          if (q.goal.kind === 'clear') questFulfilled(q, name);           // (round 46)
          if (q.goal.kind === 'talk') toast(`${q.name}: go to ${name}. The gold marker shows the way.`);
          else { toast(`${q.name}: done. ${QL.QuestLog.handInTo(ev.id) === q.giver ? 'Go back to' : 'Go to'} ${name}.`); sound.quest(false); }
          // (round 26: some goals end on a sight: a card over the land, once)
          if (q.card_ready && !story.flags.has('card:' + ev.id)) { story.flags.add('card:' + ev.id); setTimeout(() => { closeDialog(); showOpening(q.card_ready); }, 600); }
        }
        if (ev.what === 'done') { questBanner(q); sound.quest(true); }
        logEvent('quest', `${ev.what}: ${q.name} (${ev.id})`);
        if (ev.what === 'follow') toast(`${q.goal.person.name.split(' ')[0]} follows you: lead the way to ${WD.place(q.goal.to).name}.`);
      }
      questLog.events.length = 0;
      renderTracker();
      saveGame();
    }
    const trackerEl = $('quest-tracker');
    const onTouch = () => $('app').classList.contains('touch');      // (touchMode is set further down)
    // Click a quest to follow it with the gold marker (the one you just took is followed already).
    // Round 20 (owner, 2026-11-05: "colapsable quest tracker"): its heading folds it away to one line and back (kept for
    // this browser: a convenience only).
    let trackerFolded = false;
    try { trackerFolded = localStorage.getItem('rpgx.trackerFolded') === '1'; } catch (e) { /* (no storage here: open) */ }
    function renderTracker() {
      const list = questLog.tracked();
      if (onTouch()) list.sort((a, b) => atlas.isTracked('quest:' + b.id) - atlas.isTracked('quest:' + a.id));   // (28a: the followed one first)
      // (round 33) a road event on now: a row of its own at the top
      const ev = roadEvent && roadEvent.state === 'live' ? `<button type="button" class="q event${atlas.isTracked('event:road') ? ' on' : ''}" data-ev="1"><b>${roadEvent.K.name}</b><span>${roadEvent.kind === 'rift' ? 'Close the rift' : roadEvent.kind === 'runner' ? 'Save the runner' : 'Drive off the bandits'}${roadEvent.foes.length ? ` · ${roadEvent.foes.filter((c) => c.dead || cw.combatants.indexOf(c) < 0).length} / ${roadEvent.foes.length}` : ''}</span></button>` : '';
      const dr = dis && dis.row && dis.stage !== 'done' && dis.stage !== 'closed' ? `<div class="q event on"><b>Defend Oswin and Lissa</b><span>${dis.row}</span></div>` : '';     // (round 44)
      trackerEl.hidden = !list.length && !ev && !dr;
      trackerEl.classList.toggle('folded', trackerFolded);
      const head = `<button type="button" class="qhead" data-fold aria-expanded="${!trackerFolded}" title="${trackerFolded ? 'Show' : 'Hide'} your quests">` +
        `Quests (${list.length}) <i aria-hidden="true">${trackerFolded ? '▸' : '▾'}</i></button>`;
      // 2026-10-26: a star for the story, and a picture of what each asks (fight, go, clear, talk)
      trackerEl.innerHTML = (dr && !list.length ? '' : head) + dr + (trackerFolded ? '' : ev + list.map((t) => `<button type="button" class="q${t.ready ? ' ready' : ''}${t.main ? ' main' : ''}${atlas.isTracked('quest:' + t.id) ? ' on' : ''}" data-q="${t.id}"><b>${t.main ? IC.goalIcon('main', 'qi') : ''}${t.name}</b>` +
        `<span>${IC.goalIcon(t.ready ? 'talk' : t.kind, 'qi')}${t.kind === 'talk' ? 'Talk to ' + t.giver : t.ready ? (t.back ? 'Go back to ' : 'Go to ') + t.giver : t.total > 1 ? `${t.label}: ${t.count} / ${t.total}` : (denTask(CD.quests[t.id]) || { text: t.label }).text}${task && task.qid === t.id && task.kind === 'rescue' && task.state === 'clock' ? ` · ${TR.clock(task.clock)}` : ''}</span>` +
        (!t.ready && (denTask(CD.quests[t.id]) || {}).k ? `<i class="qbar"><i style="width:${Math.round(denTask(CD.quests[t.id]).k * 100)}%"></i></i>` : '') +
        // (round 26, owner: "quests need some urgency": what is at stake, under the story's step)
        (t.main && CD.quests[t.id].urgent ? `<em class="urgent">${CD.quests[t.id].urgent}</em>` : '') + '</button>' + (canSend(t.id) ? `<button type="button" class="qsend" data-send="${t.id}">Send word, get paid here</button>` : '')).join(''));
      fitTracker();
    }
    // (round 28a, owner: "on mobile ... quest over buttons in landscape"): on a touch screen the quest list stops above the
    // buttons under it on the right (Target, Dash, Jump, the abilities); the rest scrolls inside the list
    function fitTracker() {
      if (!onTouch() || trackerEl.hidden) { trackerEl.style.maxHeight = ''; trackerEl.classList.remove('more'); return; }
      const t = trackerEl.getBoundingClientRect(), app = $('app').getBoundingClientRect();
      let limit = app.bottom - 8;
      for (const b of document.querySelectorAll('#touch .tbtn, #touch .t-abil, #touch .t-pots, #app.touch #vitals')) {
        if (!b.getClientRects().length) continue;
        const r = b.getBoundingClientRect();
        if (!r.width || r.bottom <= t.top || r.right < t.left || r.left > t.right) continue;
        limit = Math.min(limit, r.top - 8);
      }
      const h = Math.max(40, Math.floor(limit - t.top));
      if (trackerEl.style.maxHeight !== h + 'px') trackerEl.style.maxHeight = h + 'px';
      trackerEl.classList.toggle('more', trackerEl.scrollHeight > h + 2 && trackerEl.scrollTop + h < trackerEl.scrollHeight - 2);
    }
    trackerEl.addEventListener('scroll', () => fitTracker(), { passive: true });
    setInterval(() => { if (onTouch() && !trackerEl.hidden) fitTracker(); }, 700);     // (buttons come and go: a target, an ability)
    addEventListener('resize', () => fitTracker());
    trackerEl.addEventListener('click', (e) => {
      const f = e.target.closest('[data-fold]');
      if (f) {
        trackerFolded = !trackerFolded;
        try { localStorage.setItem('rpgx.trackerFolded', trackerFolded ? '1' : '0'); } catch (err) { /* (no storage here) */ }
        renderTracker();
        f.blur();
        return;
      }
      const sw = e.target.closest('[data-send]');
      if (sw) { sendWord(sw.dataset.send); return; }                                              // (round 42)
      if (e.target.closest('[data-ev]')) { track(atlas.isTracked('event:road') ? (roadEvent && roadEvent.prevTrack) || null : 'event:road'); return; }   // (round 33)
      const b = e.target.closest('[data-q]');
      if (!b) return;
      const id = 'quest:' + b.dataset.q;
      track(atlas.isTracked(id) ? null : id);
      renderTracker();
      b.blur();
    });

    let toastTimer = 0;
    // A longer message stays up longer (round 14b: the dungeon and story toasts went before you read them).
    // Round 46 (owner: "The text geta in your way when you are fiting the first boss. So distracting"): in a boss's fight and
    // in the opening's waves the screen keeps quiet: no speech, no story lines, no pick-up button; only what is short (or
    // `must` be said), small, at the top.
    var bossActive = null;            // (var: a line may be said before the bosses are set up)
    const quiet = () => mode === 'play' && !playerCombat.dead && ((!!bossActive && !bossActive.dead && bossActive.state === 'hostile') || (!!dis && (dis.stage === 'hounds' || dis.stage === 'boss')));
    const QUIET_MAX = 44;
    function toast(message, must = false) {
      const el = $('toast'), hush = quiet();
      if (hush && !must && String(message).length > QUIET_MAX) { logEvent('unsaid', String(message)); return; }
      el.classList.toggle('small', hush);
      el.textContent = message;
      el.classList.add('show');
      if (touchMode && typeof placeFloaters === 'function') placeFloaters();      // (round 33: where nothing else is)
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), Math.min(9000, Math.max(2600, 900 + String(message).length * 45)));
    }
    // Round 14b (owner: "i am getting errors on mobile"): every problem the page meets is listed in
    // Settings → Game → Problems (where, what, the time and a line of the code's trail), to copy and send.
    // Round 26 (AGENTS.md: "log important events"): quest steps, choices and the meter, flags; the last 300, for the Lab's
    // Tune page and the browser's console.
    const gameLog = [];
    function logEvent(kind, text) {
      gameLog.push({ at: new Date().toTimeString().slice(0, 8), kind, text });
      if (gameLog.length > 300) gameLog.shift();
      try { console.info(`[rpgx ${kind}] ${text}`); } catch (e) { /* (no console) */ }
    }
    const problems = [];
    function noteProblem(part, msg, stack) {
      if (problems.some((p) => p.part === part && p.msg === msg)) return;
      const line = String(stack || '').split('\n').find((l) => /at /.test(l)) || '';
      problems.push({ part, msg, at: new Date().toTimeString().slice(0, 8), line: line.trim().replace(/\(?file:[^)]*\/(\w+\.html)/, '($1') });
      if (problems.length > 30) problems.shift();
      const list = $('problems-list');
      if (!list) return;
      list.innerHTML = '';
      for (const p of problems) { const li = document.createElement('li'); li.textContent = `${p.at} ${p.part}: ${p.msg}${p.line ? ' (' + p.line + ')' : ''}`; list.appendChild(li); }
      $('problems-note').textContent = `${problems.length} problem${problems.length > 1 ? 's' : ''} this session. Copy the list and send it along with what you were doing.`;
      $('problems-copy').hidden = false;
    }
    $('problems-copy').addEventListener('click', () => {
      const text = problems.map((p) => `${p.at} ${p.part}: ${p.msg} ${p.line}`).join('\n');
      try { navigator.clipboard.writeText(text).then(() => toast('Copied.'), () => toast('Select the list and copy it by hand.')); } catch (e) { toast('Select the list and copy it by hand.'); }
    });
    // anything outside the game's frame: a button, a timer, a loading step
    window.addEventListener('error', (e) => noteProblem('page', (e.error && e.error.message) || e.message || 'error', e.error && e.error.stack));
    window.addEventListener('unhandledrejection', (e) => noteProblem('page', (e.reason && e.reason.message) || String(e.reason), e.reason && e.reason.stack));

    function teleport(pos, yaw, message) {
      fallTop = null;                       // (round 39: no fall measured across a jump from place to place)
      player.position = V.make(pos[0], pos[1], pos[2]);
      player.velocity = V.make();
      playerActor.prev = V.copy(player.position);
      if (typeof yaw === 'number') { player.facingYaw = yaw; rig.yaw = yaw + Math.PI; }
      if (playerCombat.target) playerCombat.disengage();
      if (message) toast(message);
    }
    // (round 17b) a spot `d` m from a place, on the side toward the dig camp, facing it
    function nearPlace(id, d, label) {
      const pl = WD.place(id);
      if (!pl) return { pos: S.PLAYER_START.slice(), yaw: 0, label };
      const a = Math.atan2(-pl.pos[0], -pl.pos[1]);
      return { pos: [pl.pos[0] + Math.sin(a) * d, 0, pl.pos[1] + Math.cos(a) * d], yaw: a + Math.PI, label };
    }
    // Owner, 2026-11-02: "if i travel to the shattered reach and try to walk to the end raid I get teleported back to
    // the beginning village". A bug since round 17b: the Frontier's ground goes well below sea level round the dig
    // camp (a quarter of its dry land is lower than 15 m down), and anything under -15 m counted as falling off the
    // world. Now you have fallen only when you are well under the ground where you stand (then you are put back on
    // it, where you are), or off the land altogether (then back to the start). In a dungeon: as before.
    const groundUnder = () => world.groundY(player.position.x, player.position.z);
    function fellThrough() {
      const p = player.position;
      if (den.active) return p.y < S.FALL_RESET_Y ? 'off' : null;
      if (frontier && frontier.inside(p.x, p.z)) return p.y < groundUnder() - 6 ? 'ground' : null;
      const nearLand = frontier && p.x > frontier.x0 - 300 && p.x < frontier.x1 + 300 && p.z > frontier.z0 - 300 && p.z < frontier.z1 + 300;
      return p.y < (nearLand ? frontier.sea - 120 : S.FALL_RESET_Y) ? 'off' : null;
    }
    function respawn(message) {
      if (den.active) leaveDen(true);
      teleport(S.PLAYER_START, null, message);
      cw.respawnPoint = V.make(...S.PLAYER_START);
    }
    const PLACES = {
      start: { pos: S.PLAYER_START, yaw: Math.PI, label: 'Back at the start' },
      yard: { pos: [20, 0.2, 17.5], yaw: 0, label: 'Training yard: attack a dummy and watch the numbers' },
      camp: { pos: [-12.5, 0.2, 10.5], yaw: Math.atan2(-10.5, 9), label: 'The watchtower: in by its door and up the stair inside, or up the ramp round it' },
      arena: { pos: [27, 0.2, 0], yaw: Math.PI / 2, label: 'Arena gate: take the challenge from the arena master, then walk through' },
      ruins: { pos: [8.5, 0.2, -15], yaw: -2.49, label: 'Ruins of the Ancients, half dug out' },
      trader: { pos: [-6.5, 0.2, 4.6], yaw: -Math.PI / 2, label: `${TRADER.name}, ${TRADER.title}: walk up and press G` },
      quest: { pos: [-3, 0.2, -1.8], yaw: Math.PI, label: 'Teren Vosk, the camp scout, has work for you: press G' },
      hill: nearPlace('ruin_hill', 22, 'The foot of the ruin hill. Something up there does not move. Yet.'),
      hollow: nearPlace('greyhorn_hollow', 34, 'Greyhorn\'s Hollow is just ahead. A line on the ground means a charge, a ring a stomp.'),
      cave: { pos: DUNGEONS.sandscar_den.mouth.out.slice(), yaw: Math.PI, label: `The way into the ${DUNGEONS.sandscar_den.name}: walk up to the dark and press G.` },
    };
    // round 25: where a new game opens (the wagon on its side), and the door of a castle keep
    if (CD.opening) PLACES.wreck = { pos: CD.opening.start.slice(), yaw: CD.opening.yaw, label: 'The broken wagon on the beacon\'s shoulder: where a new game opens. Oswin Tarry has the first quest.' };
    // (round 26: the two capitals, by the palace's and the Spire's doors; the nearest Ancients who talk)
    for (const [key, id, spot, label] of [['cap_tidemark', 'fr_tidemark', 'palace_door', 'Tidemark, the Crown\'s city: the Regent\'s Hall is in front of you; the harbour and the Sea Gate are behind.'],
      ['cap_brightwater', 'fr_brightwater', 'spire_door', 'Brightwater, the Spire City: the Spire\'s door; the Conclave tower is to its right.']]) {
      const pl = WD.place(id), sp = pl && pl.spots && pl.spots[spot];
      if (sp) PLACES[key] = { pos: [sp[0] - Math.sin(sp[3]) * 6, 0, sp[2] - Math.cos(sp[3]) * 6], yaw: sp[3] + Math.PI, label };
    }
    { const n = (WD.W.npcs || []).filter((x) => x.role === 'ancient' && x.lines).sort((a, b) => Math.hypot(a.pos[0], a.pos[2]) - Math.hypot(b.pos[0], b.pos[2]))[0];
      if (n) PLACES.ancients = { pos: [n.pos[0] + Math.sin(n.yaw) * 5, 0, n.pos[2] + Math.cos(n.yaw) * 5], yaw: n.yaw + Math.PI, label: 'Ancients, woken, in a hidden place: walk up and they talk.' }; }
    { const k = WD.place('c24_thornwatch'); if (k && k.door) PLACES.keep = { pos: [k.door[0], 0, k.door[1]], yaw: k.door[2], label: 'Thornwatch Keep: in by the door, up the two stairs; the lord and the locked chest are on the top.' }; }
    // Round 8: each area's way in (just past its pass) and each dungeon's mouth
    for (const a of WD.AREAS) {
      PLACES['area:' + a.id] = { pos: [a.entry[0], 0, a.entry[1]], yaw: Math.atan2(a.centre[0] - a.entry[0], a.centre[1] - a.entry[1]),
        label: `${a.name} (levels ${a.levels.join('-')}): ${a.blurb}` };
    }
    for (const D of Object.values(DUNGEONS)) {
      if (D.area) PLACES['mouth:' + D.id] = { pos: D.mouth.out.slice(), yaw: D.mouth.out_yaw + Math.PI, label: `${D.name}, levels ${D.levels.join('-')}: walk up to it and press G.` };
    }
    // and each town or camp with someone to talk to: just in front of them
    const TOWNS = WD.W.places.filter((pl) => (WD.W.npcs || []).some((n) => n.place === pl.id && n.role !== 'folk'));
    for (const pl of TOWNS) {
      const n = WD.W.npcs.find((x) => x.place === pl.id && x.role === 'giver') || WD.W.npcs.find((x) => x.place === pl.id && x.role === 'trader');
      PLACES['town:' + pl.id] = { pos: [n.pos[0] + Math.sin(n.yaw) * 2.1, 0, n.pos[2] + Math.cos(n.yaw) * 2.1], yaw: n.yaw + Math.PI,
        label: `${pl.name}: ${n.role === 'giver' ? (QUEST_GIVERS[n.id] || {}).name + ' has work' : 'a trader'}. Press G to talk.` };
    }
    const travelPicks = $('travel-picks-world');
    if (travelPicks) {
      for (const a of WD.AREAS) {
        const b = document.createElement('button');
        b.className = 'pick'; b.type = 'button'; b.dataset.go = 'area:' + a.id;
        b.innerHTML = `${a.name}<small>levels ${a.levels.join('-')}</small>`;
        travelPicks.appendChild(b);
      }
      for (const pl of TOWNS) {
        const b = document.createElement('button');
        b.className = 'pick'; b.type = 'button'; b.dataset.go = 'town:' + pl.id;
        b.innerHTML = `${pl.name}<small>${WD.AREAS.find((a) => a.id === pl.area).name}</small>`;
        travelPicks.appendChild(b);
      }
      for (const D of Object.values(DUNGEONS)) {
        if (!D.area) continue;
        const b = document.createElement('button');
        b.className = 'pick'; b.type = 'button'; b.dataset.go = 'mouth:' + D.id;
        b.innerHTML = `${D.name}<small>levels ${D.levels.join('-')}</small>`;
        travelPicks.appendChild(b);
      }
    }
    // round 16: by the starter land's nearest oaks, and its nearest copper (Lab: travel), and the gathering tools
    // (round 17c: the Frontier's, nearest the dig camp; a barrel or a crate to smash; a caravan, a raided one)
    for (const [key, type, label] of [['grove', 'oak', 'Oaks you can fell: an axe and G'], ['rocks', 'copper', 'Copper in the rock (and stone near it): a pickaxe and G'],
      ['barrels', 'barrel', 'A barrel to smash: G (crates too), no tool needed']]) {
      const n = BU.SPOTS.filter((x) => x.type === type).sort((u, v) => Math.hypot(...u.pos) - Math.hypot(...v.pos))[0];
      if (!n) continue;
      const a2 = Math.atan2(-n.pos[0], -n.pos[1]);                 // (on the side toward the camp, facing it)
      PLACES[key] = { pos: [n.pos[0] + Math.sin(a2) * (type === 'barrel' ? 1.6 : 3), 0, n.pos[1] + Math.cos(a2) * (type === 'barrel' ? 1.6 : 3)], yaw: a2 + Math.PI, label };
    }
    for (const [key, kind, label] of [['caravan', 'caravan', 'A caravan stopped by the road'], ['raided', 'raided_caravan', 'A raided caravan (sometimes a chest the bandits missed)'],
      ['woodcutter', 'woodcutter', "A woodcutter's spot: trees to fell round it"], ['quarry', 'quarry', 'A quarry: rocks to break round it']]) {
      const v = ((WD.W.frontier || {}).vignettes || []).filter((x) => x.kind === kind).sort((u, w) => Math.hypot(...u.pos) - Math.hypot(...w.pos))[0];
      if (!v) continue;
      const a2 = v.yaw || 0;                                        // (in front of it: caravans face their road)
      PLACES[key] = { pos: [v.pos[0] + Math.sin(a2) * 9, 0, v.pos[1] + Math.cos(a2) * 9], yaw: a2 + Math.PI, label };
    }
    $('lab-sky').addEventListener('click', (e) => {          // round 17c: the painted sky, or the plain one it replaced
      skyPainted(!skyIsPainted());
      toast(skyIsPainted() ? 'The painted sky.' : 'The plain sky (as before round 17c).');
      e.currentTarget.blur();
    });
    $('lab-tools').addEventListener('click', (e) => {
      for (const t of BU.BD.tools) if (!inventory.count(t)) inventory.add(t, 1);
      inventory.events.length = 0; afterInventory(); saveGame();
      toast('A hammer, an axe and a pickaxe in your materials bag. B builds; G at a tree or a rock gathers.');
      e.currentTarget.blur();
    });
    $('lab-materials').addEventListener('click', (e) => {
      const w = inventory.add('wood', 100), st = inventory.add('stone', 100);
      inventory.events.length = 0; afterInventory(); saveGame();
      toast(`${w} wood and ${st} stone in your materials bag.`);
      e.currentTarget.blur();
    });
    // round 21b: fill the materials bag (some of every material); coins for the bigger bag; back to the small bag
    $('lab-mats-fill').addEventListener('click', (e) => {
      let n = 0;
      for (const [id, it] of Object.entries(CD.items)) if (it.kind === 'material') n += inventory.add(id, (it.stack || CD.stack));
      inventory.events.length = 0; afterInventory(); saveGame();
      toast(`Lab: ${n} things in your materials bag (${inventory.matsUsed()} / ${inventory.matSize()} places). I opens the bag: the Materials tab.`);
      e.currentTarget.blur();
    });
    $('lab-bigbag-coins').addEventListener('click', (e) => {
      inventory.coins += CD.bag_upgrade.price;
      afterInventory(); saveGame();
      toast(`Lab: ${CD.bag_upgrade.price.toLocaleString('en')} coins. The toolseller (Travel → Shops) sells the bigger bag.`);
      e.currentTarget.blur();
    });
    $('lab-bigbag-undo').addEventListener('click', (e) => {
      if (!inventory.bigBag) toast('You have the small bag.');
      else if (inventory.bag.length > CD.bag_size) toast(`Your bag holds ${inventory.bag.length} things: make room down to ${CD.bag_size} first.`);
      else { inventory.bigBag = false; afterInventory(); saveGame(); toast('Lab: back to the small bag; the toolseller sells the bigger one again.'); }
      e.currentTarget.blur();
    });
    $('lab-regrow').addEventListener('click', (e) => {
      gather = BU.Nodes.load(null); refreshNodes(); saveGame();
      toast('Every tree, rock and vein stands again.');
      e.currentTarget.blur();
    });
    $('lab-unbuild').addEventListener('click', (e) => {
      let n = 0;
      for (const p of builds.pieces.slice().sort((u, v) => v.y - u.y)) {
        for (const x of (p.items || []).slice()) inventory.add(x.r || x.il ? { id: x.id, r: x.r || 'grey', s: x.s || {}, u: x.u || 0, leg: x.leg || null, il: x.il || 0, d: x.d } : x.id, x.n);
        for (const [id, k] of Object.entries(BU.PIECES[p.type].cost)) inventory.add(id, k);
        n++;
      }
      builds = BU.Builds.load(null); rebuildPieces(); inventory.events.length = 0; afterInventory(); saveGame();
      toast(n ? `${n} piece${n > 1 ? 's' : ''} taken down; what they cost is back in your bag (as far as there was room).` : 'You have not built anything yet.');
      e.currentTarget.blur();
    });
    // round 15c: in front of each waystone (Lab: travel)
    const stonePicks = $('travel-picks-stones');
    for (const st of WD.STONES) {
      const a = WD.arrival(st);
      PLACES['ws:' + st.id] = { pos: [a.x, 0, a.z], yaw: a.yaw, label: `${st.name}: press G to touch it, then pick where to travel.` };
      if (!stonePicks) continue;
      const b = document.createElement('button');
      b.className = 'pick'; b.type = 'button'; b.dataset.go = 'ws:' + st.id;
      b.innerHTML = `${st.name.replace(/ (waystone|stone)$/, '')}<small>${st.kind === 'pass' ? 'at the pass' : 'waystone'}</small>`;
      stonePicks.appendChild(b);
    }
    $('lab-stones-all').addEventListener('click', (e) => {
      for (const st of WD.STONES) atlas.touchStone(st.id);
      atlas.events.length = 0;
      refreshStones(); saveGame();
      toast(`Every waystone remembered (${WD.STONES.length}). Walk up to one and press G to travel.`);
      e.currentTarget.blur();
    });
    $('lab-stones-forget').addEventListener('click', (e) => {
      atlas.stones = new Set(WD.STONES.filter((st) => st.known).map((st) => st.id));
      refreshStones(); saveGame();
      toast('Waystones forgotten, all but the dig camp\'s.');
      e.currentTarget.blur();
    });
    // round 13: the world bosses, at the edge of each one's clearing (Lab: travel)
    const bossPicks = $('travel-picks-bosses');
    for (const wb of WD.W.world_bosses || []) {
      // (round 17: a Frontier boss is one of today's, `base`, at its region's level)
      const f = CD.bosses[wb.base || wb.id], lair = WD.place(wb.lair), yaw = wb.yaw || 0, lv = wb.level || f.level;
      PLACES['wboss:' + wb.id] = { pos: [wb.pos[0] + Math.sin(yaw) * (wb.r - 3), 0, wb.pos[2] + Math.cos(yaw) * (wb.r - 3)], yaw: yaw + Math.PI,
        label: `${lair ? lair.name : f.name}: ${f.name}, level ${lv}. Walk into the clearing to wake it.` };
      if (!bossPicks) continue;
      const b = document.createElement('button');
      b.className = 'pick'; b.type = 'button'; b.dataset.go = 'wboss:' + wb.id;
      b.innerHTML = `${f.name}<small>${wb.area === 'frontier' ? 'the Frontier, ' : ''}world boss, level ${lv}</small>`;
      bossPicks.appendChild(b);
    }
    for (const k of Object.keys(PLACES)) if (!['start', 'yard', 'camp', 'arena', 'ruins', 'trader', 'quest'].includes(k)) PLACES[k].pos[1] = world.groundY(PLACES[k].pos[0], PLACES[k].pos[2]) + 0.2;
    for (const btn of PANELS.settings.el.querySelectorAll('[data-go]')) {
      btn.addEventListener('click', () => {
        if (btn.dataset.go === 'den') { enterDen('sandscar_den'); btn.blur(); return; }
        const place = PLACES[btn.dataset.go];
        if (den.active) leaveDen(true);
        teleport(place.pos, place.yaw, place.label);
        cw.respawnPoint = landRespawn(player.position);
        if (narrow()) openPanel(null);
        btn.blur();
      });
    }

    // ---------------------------------------------------------------- Lab tools → Weapons (for testing)
    const weaponButtons = {};
    const WEAPON_IDS = Object.keys(CD.weapons);
    for (const id of WEAPON_IDS) {
      const w = CD.weapons[id];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      b.innerHTML = `${w.name}<small>${CD.talents.classes[TL.classOfWeapon(id)].name}</small>`;
      b.addEventListener('click', () => { if (inventory.holdWeapon(id, true)) afterInventory(); b.blur(); });     // (Lab: any path)
      $('weapon-picks').appendChild(b);
      weaponButtons[id] = b;
    }
    function changeLevel(step) {
      playerCombat.setLevel(playerCombat.level() + step);
      saveCombatSettings();
      syncArsenal();
    }
    $('up-minus').addEventListener('click', () => changeLevel(-1));
    $('up-plus').addEventListener('click', () => changeLevel(1));
    // your level, for testing (Settings → Weapons): the points still have to be spent
    $('lv-up').addEventListener('click', () => { progress.gain(Math.max(1, progress.toNext() - progress.xp)); afterProgress(); });
    // (round 26: the main story's thirty steps: start at any one; the ground shakes; the three endings' cards)
    {
      const sel = $('story-pick'), MAIN = Object.keys(CD.quests).filter((k) => CD.quests[k].main).sort((a, b) => CD.quests[a].step - CD.quests[b].step);
      for (const k of MAIN) {
        const q = CD.quests[k], o = document.createElement('option');
        o.value = k; o.textContent = `${q.step}. ${q.name}${q.level ? ' (level ' + q.level + ')' : ''}`;
        sel.appendChild(o);
      }
      $('story-go').addEventListener('click', (e) => {
        e.currentTarget.blur();
        const q = CD.quests[sel.value];
        if (!progress.talents.cls) { toast('Choose your path first (a new game).'); return; }
        for (const k of Object.keys(CD.quests)) if (CD.quests[k].opening) questLog.state[k] = { stage: 'done', count: CD.quests[k].goal.count };
        for (const k of MAIN) {
          if (CD.quests[k].step < q.step) questLog.state[k] = { stage: 'done', count: CD.quests[k].goal.count };
          else delete questLog.state[k];
        }
        if (q.level && progress.level < q.level) progress.gain(PR.Progress.xpToReach(q.level) - PR.Progress.xpToReach(progress.level) - progress.xp);
        afterProgress(); afterQuest();
        if (den.active) leaveDen(true);
        const g = giverAt(q.giver);
        if (g) {
          const n = (WD.W.npcs || []).find((x) => x.id === q.giver), yaw = n ? n.yaw : 0;
          teleport([g.x + Math.sin(yaw) * 3, (n ? n.pos[1] : world.groundY(g.x, g.z)) + 0.2, g.z + Math.cos(yaw) * 3], yaw + Math.PI, `Step ${q.step}: ${q.name}. ${QUEST_GIVERS[q.giver] ? QUEST_GIVERS[q.giver].name : 'They'} has it: press G to talk.`);
          cw.respawnPoint = landRespawn(player.position);
          if (narrow()) openPanel(null);
        } else toast(`Step ${q.step}: ${q.name}. Its giver is in the dig camp.`);
      });
      $('story-tremor').addEventListener('click', (e) => { e.currentTarget.blur(); if (CD.story.tremors) tremorNow(mainDone(), true); });
      for (const b of document.querySelectorAll('[data-ending]')) b.addEventListener('click', (e) => { e.currentTarget.blur(); const E = (CD.story.endings || {})[b.dataset.ending]; if (E) { openPanel(null); showOpening(E); } });
    }
    $('lv-ten').addEventListener('click', () => {
      if (progress.level < 10) progress.gain(PR.Progress.xpToReach(10) - PR.Progress.xpToReach(progress.level) - progress.xp);
      afterProgress();
    });
    // (round 17b: the cap is 60)
    for (const [id, lv] of [['lv-twenty', 20], ['lv-thirty', 30], ['lv-sixty', 60]]) {
      $(id).addEventListener('click', () => {
        if (progress.level < lv) progress.gain(PR.Progress.xpToReach(lv) - PR.Progress.xpToReach(progress.level) - progress.xp);
        afterProgress();
      });
    }
    // 2026-10-26: gear to try the new rarities with (free while testing)
    const giveGear = (items, what) => {
      const got = items.filter((x) => inventory.add(x, 1)).length;
      afterInventory();
      toast(got ? `Lab: ${what} in your bag (I).` : 'Your bag is full.');
    };
    // (round 14: a legendary goes straight into your hand, to test bandits giving up before it)
    const giveLegend = (key, what) => {
      if (!inventory.add(INV.legendaryItem(key), 1)) { toast('Your bag is full.'); return; }
      const i = inventory.bag.findIndex((e) => e.leg === key);
      if (i >= 0) inventory.equipAt(i, true);                 // (Lab: any path)
      afterInventory();
      toast(`Lab: ${what} in your hand (the one you held is in your bag).`);
    };
    $('gear-cinderwake').addEventListener('click', () => giveLegend('cinderwake', 'Cinderwake'));
    // (round 19: the territories: go to one; show them all on the map)
    {
      const sel = $('terr-pick'), T = WD.W.territories || [];
      const regionName = (id) => (WD.AREAS.find((a) => a.id === id) || { name: id }).name;
      for (const t of T) {
        const o = document.createElement('option');
        o.value = t.id; o.textContent = `${t.name}: ${t.what} (${regionName(t.area)}, ${t.levels.join('-')})`;
        sel.appendChild(o);
      }
      $('terr-go').addEventListener('click', (e) => {
        const t = T.find((x) => x.id === sel.value);
        if (t) {
          const a = Math.atan2(-t.pos[0], -t.pos[1]), x = t.pos[0] + Math.sin(a) * (t.r + 25), z = t.pos[1] + Math.cos(a) * (t.r + 25);
          teleport([x, world.groundY(x, z) + 0.1, z], a + Math.PI, `${t.name}: ${t.what}. Walk in when you are ready.`);
        }
        e.currentTarget.blur();
      });
      $('terr-map').addEventListener('click', (e) => {
        for (const a of WD.AREAS) atlas.areas.add(a.id);
        toast('Every region counts as visited: the world map (M) shows every territory.');
        saveGame();
        e.currentTarget.blur();
      });
    }
    // (round 21: talents at level 60: a whole tree, or half and half; a headquarters of a kind; Mossbacks; the ranged beasts)
    function labTalents(split) {
      if (!progress.talents.cls) { toast('Choose your path first (a new game).'); return; }
      const [dmg, surv] = TL.treesOf(progress.talents.cls);
      progress.gain(PR.Progress.xpToReach(60));
      progress.talents.reset();
      for (let k = 0; k < 30; k++) progress.learn(k < split ? dmg : surv);
      playerCombat.abilityLeft = [0, 0, 0, 0];
      afterProgress();
      if (!PANELS.talents.el.hidden) renderTalents();
      toast(split === 30 ? `Level 60, everything in ${CD.talents.trees[dmg].name}.` : split === 0 ? `Level 60, everything in ${CD.talents.trees[surv].name}.` :
        `Level 60, half in each: two abilities from each tree, no ultimate.`);
    }
    $('tal-lab-damage').addEventListener('click', (e) => { labTalents(30); e.currentTarget.blur(); });
    $('tal-lab-survival').addEventListener('click', (e) => { labTalents(0); e.currentTarget.blur(); });
    $('tal-lab-mixed').addEventListener('click', (e) => { labTalents(15); e.currentTarget.blur(); });
    $('tal-lab-cd').addEventListener('click', (e) => { playerCombat.abilityLeft = [0, 0, 0, 0]; toast('Every button is ready.'); e.currentTarget.blur(); });
    $('hq-go').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const kind = $('hq-pick').value, p = player.position;
      const list = (WD.W.territories || []).filter((t) => t.kind === kind && t.hq);
      if (!list.length) { toast('No headquarters of that kind.'); return; }
      const t = list.reduce((a, b) => (Math.hypot(a.pos[0] - p.x, a.pos[1] - p.z) < Math.hypot(b.pos[0] - p.x, b.pos[1] - p.z) ? a : b));
      // a spot 40 m out, on the way in through a gap in its cover (where no barrier is between it and the middle)
      let best = null;
      for (let k = 0; k < 24 && frontier; k++) {
        const a = k / 24 * Math.PI * 2, x = t.pos[0] + Math.sin(a) * 40, z = t.pos[1] + Math.cos(a) * 40;
        let clear = frontier.inside(x, z) && frontier.waterAt(x, z) === null;
        for (let d = 14; d < 40 && clear; d += 2) { const at = frontier.barrierAt(t.pos[0] + Math.sin(a) * d, t.pos[1] + Math.cos(a) * d); if (at && at.depth > -2) clear = false; }
        if (clear) { best = [x, z, a]; break; }
      }
      const [x, z, a] = best || [t.pos[0] + 40, t.pos[1], Math.PI / 2];
      teleport([x, world.groundY(x, z) + 0.1, z], a + Math.PI, `${t.name}: ${t.chief ? t.chief.name + ', ' : ''}its ${t.what}. The middle is ahead, past its rings.`);
    });
    function goToPack(species, what) {
      const p = player.position;
      const list = wilds.pockets.filter((pk) => species.includes(pk.species) && !pk.spots);
      if (!list.length) { toast('None about.'); return; }
      const pk = list.reduce((a, b) => (Math.hypot(a.pos[0] - p.x, a.pos[2] - p.z) < Math.hypot(b.pos[0] - p.x, b.pos[2] - p.z) ? a : b));
      const x = pk.pos[0] + 16, z = pk.pos[2];
      teleport([x, world.groundY(x, z) + 0.1, z], -Math.PI / 2, what);
    }
    $('foe-moss').addEventListener('click', (e) => { e.currentTarget.blur(); goToPack(['mossback'], 'Mossbacks ahead: hit one and it butts back (now and then it stuns you).'); });
    $('foe-ranged').addEventListener('click', (e) => { e.currentTarget.blur(); goToPack(['thornspitter', 'sporeback', 'stonetosser', 'shardling'], 'Ranged beasts ahead: they keep their distance and throw. Step aside from what they throw.'); });
    // (round 20: the natural barriers: go to the nearest of a kind; the shops: a blue piece in each, the dig camp's toolseller)
    $('bar-go').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const kind = $('bar-pick').value, p = player.position;
      const list = frontier ? frontier.barriers.filter((b) => b.kind === kind) : [];
      if (!list.length) { toast('No barrier of that kind here.'); return; }
      const mid = (b) => b.discs[Math.floor(b.discs.length / 2)];
      // the nearest few of the kind; for each, a spot out to the side of its spine on gentle ground level with its edge
      const near = list.map((x) => [Math.hypot(mid(x)[0] - p.x, mid(x)[1] - p.z), x]).sort((u, v) => u[0] - v[0]).slice(0, 6);
      let best = null;
      for (const [, b] of near) {
        for (let k = 1; k < b.discs.length - 1; k += 2) {
          const [x, z, r] = b.discs[k], nb = b.discs[k + 1];
          const al = Math.hypot(nb[0] - x, nb[1] - z) || 1;
          for (const side of [1, -1]) {
            const dx = side * (nb[1] - z) / al, dz = -side * (nb[0] - x) / al;
            const ex = x - dx * r, ez = z - dz * r, back = r + 22, tx = x - dx * back, tz = z - dz * back;
            const at = frontier.barrierAt(tx, tz);
            if (!frontier.inside(tx, tz) || (at && at.depth > -8) || frontier.waterAt(tx, tz) !== null) continue;
            const h = frontier.groundY(tx, tz), slope = Math.abs(frontier.groundY(tx + 3, tz) - frontier.groundY(tx - 3, tz)) + Math.abs(frontier.groundY(tx, tz + 3) - frontier.groundY(tx, tz - 3));
            const score = Math.abs(h - frontier.rawHeight(ex, ez)) + slope * 2;
            if (!best || score < best.score) best = { score, tx, tz, yaw: Math.atan2(dx, dz) };
          }
        }
      }
      if (!best) { toast('No good spot by one near here.'); return; }
      teleport([best.tx, world.groundY(best.tx, best.tz) + 0.1, best.tz], best.yaw, `${frontier.barKinds[kind] ? frontier.barKinds[kind].hint : ''} (Lab: the nearest ${kind} in front of you.)`);
    });
    $('shop-blue').addEventListener('click', (e) => {
      shopBlueAll = !shopBlueAll;
      shopBlue.clear();
      e.currentTarget.setAttribute('aria-pressed', String(shopBlueAll));
      toast(shopBlueAll ? 'Lab: every shop you come near has a blue piece on offer.' : 'Lab: shops have a blue piece a tenth of the time again.');
      e.currentTarget.blur();
    });
    $('shop-go').addEventListener('click', (e) => {
      const n = (WD.W.npcs || []).find((x) => x.id === 'dig_tools');
      if (n) teleport([n.pos[0] + Math.sin(n.yaw) * 3, 0.1, n.pos[2] + Math.cos(n.yaw) * 3], n.yaw + Math.PI, `${n.name}, the toolseller: an axe, a hammer, a pickaxe and the bigger bag.`);
      e.currentTarget.blur();
    });
    // (round 18: the named weapons, by level; and the hit effects switch)
    {
      const sel = $('gear-named');
      for (const [k, l] of Object.entries(CD.legendary).filter(([k]) => INV.isNamed(k)).sort((a, b) => a[1].level - b[1].level)) {
        const o = document.createElement('option');
        o.value = k; o.textContent = `${l.name} +${l.u} (level ${l.level}, ${CD.weapons[l.base].name})`;
        sel.appendChild(o);
      }
      $('gear-named-go').addEventListener('click', (e) => { giveLegend(sel.value, CD.legendary[sel.value].name); e.currentTarget.blur(); });
      $('fx-toggle').addEventListener('click', (e) => { flip.on = !flip.on; toast(flip.on ? 'Hit effects on.' : 'Hit effects off.'); e.currentTarget.blur(); });
    }
    $('gear-thunderhead').addEventListener('click', () => giveLegend('thunderhead', 'Thunderhead'));
    $('gear-epic').addEventListener('click', () => giveGear([INV.rollMod(playerCombat.weaponId, 'purple', cw.random)], `an Epic ${CD.weapons[playerCombat.weaponId].name}`));
    $('gear-steel2').addEventListener('click', () => giveGear(CD.armour_slots.map((sl) => Object.assign(INV.rollMod('steel_' + sl, 'blue', cw.random), { u: 2 })), 'a blue steel set +2'));
    $('lv-reset').addEventListener('click', () => { progress = new PR.Progress(); afterProgress(); toast('Back to level 1, with 5 in every stat.'); });
    $('opt-approach').addEventListener('change', (e) => { playerCombat.autoApproach = e.target.checked; saveCombatSettings(); });
    $('opt-retarget').addEventListener('change', (e) => { playerCombat.autoTarget = e.target.checked; saveCombatSettings(); });
    $('opt-ride').addEventListener('change', (e) => { settings.autoRide = e.target.checked; if (!e.target.checked) dismount(); saveCombatSettings(); });
    const fmt1 = (v) => (Math.round(v * 10) / 10).toString();
    // Difficulty buttons (combat_data.json "difficulties")
    const difficultyButtons = {};
    for (const [id, d] of Object.entries(CD.difficulties)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      b.textContent = d.name;
      b.addEventListener('click', () => {
        cw.setDifficulty(id);
        saveCombatSettings();
        syncArsenal();
        toast(`Difficulty: ${d.name}`);
        b.blur();
      });
      $('difficulty-picks').appendChild(b);
      difficultyButtons[id] = b;
    }
    for (const el of document.querySelectorAll('.diff-choice')) el.hidden = CD.difficulty_choice === false;     // (round 21: Normal only)
    function syncArsenal() {
      for (const [id, b] of Object.entries(difficultyButtons)) b.setAttribute('aria-pressed', String(id === cw.difficulty));
      $('difficulty-note').textContent = cw.diff().text;
      const id = playerCombat.weaponId, w = CD.weapons[id], lvl = playerCombat.level(), held = inventory.worn('weapon');
      const atk = playerCombat.attack();
      for (const k of WEAPON_IDS) weaponButtons[k].setAttribute('aria-pressed', String(k === id));
      // its talent abilities (2026-10-26: they replace the weapon's own special; round 21: four buttons)
      const cls = TL.classOfWeapon(id), tree = cls && progress.talents.cls === cls;
      const abil = [0, 1, 2, 3].map((slot) => progress.talents.preview(slot, id)).filter(Boolean)
        .map((p) => `<b>${p.name}</b> (${p.talent.name}${p.learned ? '' : ', not learned'}): ${CD.specials[p.id].text}`).join('<br>');
      $('weapon-detail').innerHTML =
        `<dl class="stats"><dt>Hit</dt><dd>${Math.round(atk.damage)}</dd><dt>Every</dt><dd>${w.interval.toFixed(2)} s</dd>` +
        `<dt>Per second</dt><dd>${fmt1(atk.damage / w.interval)}</dd><dt>Reach</dt><dd>${w.reach} m</dd></dl>` +
        `<p>${w.description}</p>` +
        `<p class="sp">${tree ? CD.talents.classes[cls].name + ' talents:<br>' : ''}${abil}</p>`;
      $('up-level').textContent = '+' + lvl;
      const u = CD.upgrades;
      $('up-note').textContent = `+${Math.round(u.damage_per_level * 100)}% damage per level (the abilities hit harder too). Free while testing.`;
      $('up-minus').disabled = lvl <= 0;
      $('up-plus').disabled = lvl >= u.max_level;
      $('opt-approach').checked = playerCombat.autoApproach;
      $('opt-retarget').checked = playerCombat.autoTarget;
      $('opt-ride').checked = settings.autoRide !== false;
      $('weapon-name').textContent = held && held.leg ? CD.legendary[held.leg].name : w.name;
      const heldKey = id + (held && held.leg ? ':' + held.leg : '') + (held && held.u ? '+' + held.u : '');
      if ($('weapon-icon').dataset.id !== heldKey) { $('weapon-icon').dataset.id = heldKey; $('weapon-icon').innerHTML = held ? IC.iconOf(held) : IC.itemIcon(id); }
      $('weapon-level').textContent = '+' + lvl;
    }
    syncArsenal();
    // Settings → Game → Camera: field of view and the follow camera (both kept for every slot).
    const fovInput = $('opt-fov'), fovOut = $('opt-fov-o'), followInput = $('opt-follow');
    function syncCameraSettings() {
      fovInput.value = settings.fov;
      fovOut.textContent = settings.fov + '°';
      followInput.checked = settings.follow;
    }
    fovInput.addEventListener('input', () => {
      settings.fov = Number(fovInput.value);
      fovOut.textContent = settings.fov + '°';
      saves.storeSettings(settings);
      resize();
    });
    followInput.addEventListener('change', () => {
      settings.follow = followInput.checked;
      saves.storeSettings(settings);
      toast(settings.follow ? 'The camera now swings round behind you as you turn.' : 'The camera stays where you point it.');
    });
    syncCameraSettings();
    // Round 43: Settings → Game → Picture: the painted look.
    const paintInput = $('opt-painted');
    paintInput.checked = settings.painted;
    paintInput.addEventListener('change', () => {
      settings.painted = paintInput.checked;
      window.RPGxPaint.set(settings.painted);
      saves.storeSettings(settings);
      toast(settings.painted ? 'Painted look on.' : 'Painted look off: plain colours.');
    });
    // Round 25: Settings → Game → Power (POWER, by the renderer): the frame rate, the pixels, the shadow map.
    const powerButtons = {};
    function syncPower() {
      for (const [id, b] of Object.entries(powerButtons)) b.setAttribute('aria-pressed', String(id === power));
      $('power-note').textContent = POWER[power].text + (coarse ? ' A phone starts on the battery saver.' : '');
    }
    function setPower(id) {
      if (!POWER[id] || id === power) return;
      const edges = coarse && (id === 'saver') !== (power === 'saver');
      power = id;
      settings.power = id;
      saves.storeSettings(settings);
      PIXEL_BASE = Math.min(window.devicePixelRatio || 1, POWER[power].pixel);
      PIXEL_STEPS = [1, 0.85, 0.72].map((k) => PIXEL_BASE * k);
      pixelLevel = 0; smoothFor = 0; perfTime = 0; perfFrames = 0;
      renderer.setPixelRatio(PIXEL_STEPS[0]);
      resize();
      if (sun.shadow.mapSize.x !== POWER[power].shadow) {
        sun.shadow.mapSize.set(POWER[power].shadow, POWER[power].shadow);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
      syncPower();
      toast(`Power: ${POWER[power].name}. ${POWER[power].text}${edges ? ' Smoothing of edges changes the next time the game opens.' : ''}`);
    }
    for (const [id, P] of Object.entries(POWER)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pick'; b.textContent = P.name;
      b.addEventListener('click', () => { setPower(id); b.blur(); });
      $('power-picks').appendChild(b);
      powerButtons[id] = b;
    }
    syncPower();
    // Settings holds the Lab tools too for now (owner, round 6): Weapons, Travel, Tune.
    onPanelOpen.settings = () => { syncArsenal(); syncCameraSettings(); syncSliders(); };
    $('weapon-chip').addEventListener('click', () => { togglePanel('bag'); $('weapon-chip').blur(); });

    // ---------------------------------------------------------------- targeting & special
    const SPECIAL_MESSAGES = { cooldown: 'Not ready yet', no_target: 'No enemy in front of you', queued: 'Moving in…', blocked: 'Can’t right now' };
    function useSpecial(slot = 0) {
      const result = playerCombat.useAbility(slot);
      if (SPECIAL_MESSAGES[result]) note(SPECIAL_MESSAGES[result]);
      if (result === 'resource') { const K = playerCombat.resSpec(); note(`Not enough ${K.name}: ${playerCombat.abilityCost(slot)} needed`); }
      if (result === 'none') note(abilityLabel(slot).title || 'No ability on that button yet');
    }
    // Round 42 (owner, 2026-12-22: "fix the combat loop too"): you strike. A click (or ATTACK, or the pad's right trigger) swings
    // now, faster than your character does by itself, and three in a row end in a heavy blow (combat.js strike()). Held
    // down it keeps going. Your character still fights by itself when you do nothing.
    let strikeHeld = false, strikeAt = 0;
    function doStrike() {
      if (mode !== 'play' || playerCombat.dead || building || travelling || teach) return false;
      if (finishFor && playerCombat.target === finishFor && tryFinish()) return true;            // (a reeling foe: end it)
      const r = playerCombat.strike();
      if (r === 'ok' && ride.on) dismount();
      return r !== 'none';
    }
    function updateStrike() {
      if (!strikeHeld) return;
      if (mode !== 'play' || teach || building || (touchMode === false && document.pointerLockElement !== canvas && !input.padStrike)) { strikeHeld = false; return; }
      if (cw.time > strikeAt) { strikeAt = cw.time + 0.08; doStrike(); }
    }
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && e.button === 0) strikeHeld = false; });
    addEventListener('blur', () => { strikeHeld = false; });
    function nextTarget() {
      const t = cw.cycleTarget(playerCombat);
      if (t) playerCombat.engage(t);
      else note('No enemies nearby');
    }
    function clearTarget() { if (playerCombat.target) playerCombat.disengage(); }
    // A ray from the camera through screen point (px, py) picks the enemy under it.
    const raycaster = new THREE.Raycaster();
    function pickAt(px, py) {
      const ndc = new THREE.Vector2(px / app.clientWidth * 2 - 1, -(py / app.clientHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin, d = raycaster.ray.direction;
      const hit = cw.pick(V.make(o.x, o.y, o.z), V.make(d.x, d.y, d.z), (c) => cw.hostile(playerCombat, c), 80, 0.25);
      if (hit) { playerCombat.engage(hit); return true; }
      return false;
    }
    $('target-clear').addEventListener('click', () => { clearTarget(); $('target-clear').blur(); });
    // round 24b (owner: "On the phone, the cancel target cant be closed by taping whilst walking so second finger doesnt
    // register"): a phone sends no click while another finger is down (on the move stick), but it does send pointerdown
    $('target-clear').addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      e.preventDefault(); e.stopPropagation();
      clearTarget();
    });
    // Round 27c (owner: "still pressing a healt pot or other stuff in the ui while walking forward still doesnt work"):
    // the same for every button: a phone sends no click for a tap while another finger is down (the move stick), so a
    // tap on a button that begins while another finger is down is turned into that button's click when the finger
    // lifts (if it did not slide off). Should the phone send its own click after all, that one is dropped (no double).
    {
      const touchesDown = new Set();
      let tap = null, madeAt = 0, madeOn = null;
      const TAPPABLE = 'button, [role="button"], a[href], summary, input[type="checkbox"], input[type="radio"], .minimap';
      document.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        const others = touchesDown.size;
        touchesDown.add(e.pointerId);
        if (!others) return;
        const el = e.target && e.target.closest ? e.target.closest(TAPPABLE) : null;
        if (!el || el.disabled || el.closest('#touch .tbtn') || el.id === 'target-clear') return;      // (those act on pointerdown already; round 33: the potions there do not)
        tap = { id: e.pointerId, el, x: e.clientX, y: e.clientY };
      }, true);
      const lift = (e) => {
        touchesDown.delete(e.pointerId);
        if (!tap || tap.id !== e.pointerId) return;
        const t = tap; tap = null;
        if (e.type !== 'pointerup' || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 26) return;
        madeAt = performance.now(); madeOn = t.el;
        t.el.click();
      };
      document.addEventListener('pointerup', lift, true);
      document.addEventListener('pointercancel', lift, true);
      document.addEventListener('click', (e) => {
        if (!e.isTrusted || !madeOn || performance.now() - madeAt > 700) return;
        if (e.target === madeOn || madeOn.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); madeOn = null; }
      }, true);
    }


    // ---------------------------------------------------------------- floating text, health plates, effects
    const floaters = $('floaters');
    const floats = [];
    const projected = new THREE.Vector3();
    function screenOf(pos, lift) {
      projected.set(pos.x, pos.y + lift, pos.z).project(camera);
      if (projected.z > 1) return null;
      return { x: (projected.x + 1) / 2 * app.clientWidth, y: (1 - projected.y) / 2 * app.clientHeight };
    }
    function floatText(pos, text, cls, lift = 2.0) {
      if (cls === 'note' && quiet()) return;                     // (round 46)
      const el = document.createElement('div');
      el.className = 'floater ' + (cls || '');
      el.textContent = text;
      floaters.appendChild(el);
      floats.push({ el, pos: V.copy(pos), age: 0, life: 1.0, lift, dx: (Math.random() - 0.5) * 40 });
      if (floats.length > 60) { const old = floats.shift(); old.el.remove(); }
    }
    function note(text) { floatText(player.position, text, 'note', 2.25); }
    function updateFloats(dt) {
      for (const f of floats.slice()) {
        f.age += dt;
        if (f.age >= f.life) { f.el.remove(); floats.splice(floats.indexOf(f), 1); continue; }
        const s = screenOf(f.pos, f.lift + f.age * 0.9);
        if (!s) { f.el.style.opacity = 0; continue; }
        f.el.style.opacity = String(Math.min(1, (f.life - f.age) * 3));
        f.el.style.transform = `translate(${s.x + f.dx * f.age - f.el.offsetWidth / 2}px, ${s.y}px)`;
      }
    }
    // Round 14: speech bubbles over people's heads (story.js picks the words): townsfolk, traders,
    // bandits, the people in the small story scenes. One at a time per person; it follows them and
    // fades after its time (a longer line stays up longer). `who`: an actor, or a combatant.
    const bubbles = [];
    function headOf(who) {
      const a = who && who.vis ? who : who && who.ch ? actorByCh.get(who.ch) : null;
      if (!a || !a.vis) return null;
      // (round 14d: above the name tag of a trader or quest giver, not over it)
      const tagged = traderOf.has(a) || Object.values(questActors).includes(a);
      return { pos: a.vis.root.position, h: a.ch.def.capsule_height + (tagged ? 1.25 : 0.62) };
    }
    function bubble(who, text, name = '', time = STY.lineTime(text), cls = '') {
      if (quiet()) return;                                       // (round 46)
      for (const b of bubbles.slice()) if (b.who === who) { b.el.remove(); bubbles.splice(bubbles.indexOf(b), 1); }
      const el = document.createElement('div');
      el.className = 'bubble' + (cls ? ' ' + cls : '');
      if (name) { const b = document.createElement('b'); b.textContent = name; el.appendChild(b); }
      el.appendChild(document.createTextNode(text));
      floaters.appendChild(el);
      bubbles.push({ el, who, age: 0, life: time });
      while (bubbles.length > 5) bubbles.shift().el.remove();
    }
    function updateBubbles(dt) {
      for (const b of bubbles.slice()) {
        b.age += dt;
        const head = headOf(b.who);
        if (b.age >= b.life || !head) { b.el.remove(); bubbles.splice(bubbles.indexOf(b), 1); continue; }
        const far = Math.hypot(head.pos.x - camera.position.x, head.pos.z - camera.position.z) > 40;
        const s = far ? null : screenOf(head.pos, head.h);
        if (!s) { b.el.style.opacity = '0'; continue; }
        b.el.style.opacity = String(Math.min(1, (b.life - b.age) * 2.5, b.age * 6));
        b.el.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, -100%)`;
      }
    }
    // Round 23 (owner, 2026-11-30: "add level distinguishers on enemies. on enemies 10 levels higher use a skull instead"):
    // a foe's level in a coloured chip, by how it stands to yours: grey far below, green below, yellow about even, orange
    // and red above; ten or more above, a skull instead of the number. On the name tags, the target frame and the boss bar.
    const SKULL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.4c-3.4 0-5.6 2.3-5.6 5.4 0 1.7.7 3 1.8 3.9v2.1c0 .5.4.9.9.9h.9v-1.3h1v1.3h2v-1.3h1v1.3h.9c.5 0 .9-.4.9-.9v-2.1c1.1-.9 1.8-2.2 1.8-3.9 0-3.1-2.2-5.4-5.6-5.4z" fill="currentColor"/><circle cx="5.7" cy="7.4" r="1.5" fill="#1a0806"/><circle cx="10.3" cy="7.4" r="1.5" fill="#1a0806"/><path d="M8 9.1l-.9 1.6h1.8z" fill="#1a0806"/></svg>';
    const escapeHtml = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    const CON_WORDS = { grey: 'far below you', green: 'below you', yellow: 'about your level', orange: 'above you', red: 'well above you', skull: 'ten or more levels above you: deadly' };
    function conOf(level) {
      const d = level - progress.level;
      return d >= 10 ? 'skull' : d >= 5 ? 'red' : d >= 3 ? 'orange' : d >= -2 ? 'yellow' : d >= -6 ? 'green' : 'grey';
    }
    function levelChip(level) {
      if (!level) return '';
      const con = conOf(level);
      return `<b class="lv lv-${con}" title="Level ${level}: ${CON_WORDS[con]}">${con === 'skull' ? SKULL : level}</b>`;
    }
    // Name and health above every enemy and dummy that is near, hurt, fighting or targeted.
    const plates = new Map();
    function plateFor(actor) {
      if (!plates.has(actor)) {
        const el = document.createElement('div');
        el.className = 'nameplate';
        el.innerHTML = '<i><span class="lvc"></span><span class="nm"></span></i><div class="bar"><span></span></div><small></small>';
        floaters.appendChild(el);
        plates.set(actor, { el, name: el.querySelector('.nm'), chip: el.querySelector('.lvc'), chipKey: '', fill: el.querySelector('.bar span'), extra: el.querySelector('small') });
      }
      return plates.get(actor);
    }
    // Round 31 (owner, 2026-12-01: "put icons on the merchants describing their role, above their heads under quest
    // marker if applies"): a round badge over every trader: crossed swords (weapons), a shield (armour; with a little anvil
    // where the smith works), a hammer and a pick (tools; and the stables), a flame (the raid's keeper of the fires).
    // Over their name; a quest mark, if they have one, goes above it.
    const ROLE = (T) => (T.shop === 'weapons' ? 'weapons' : T.shop === 'armour' ? (T.smith ? 'smith' : 'armour') : T.shop === 'tools' ? 'tools' : 'keeper');
    const ROLE_WORDS = { weapons: 'Weapons', armour: 'Armour', smith: 'Armour and the smith', tools: 'Tools and the stables', keeper: 'Supplies' };
    const BADGE_NEAR = 40, BADGE_PX = 34, NAME_PX = 30;
    // the badge keeps one size on the screen and sits just over the name tag (the tag is a fixed size on the screen, so
    // the badge's height over the head grows with distance): {up, size} in metres at `d` m from the camera
    function badgeAt(d) {
      const k = app.clientHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
      return { up: 0.45 + (NAME_PX + BADGE_PX / 2 + 2) * d / k, size: BADGE_PX * d / k, top: 0.45 + (NAME_PX + BADGE_PX + 6) * d / k };
    }
    const badgeMats = {};
    function badgeMaterial(role) {
      if (badgeMats[role]) return badgeMats[role];
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      const g = c.getContext('2d');
      g.beginPath(); g.arc(48, 48, 42, 0, Math.PI * 2); g.fillStyle = 'rgba(16, 26, 24, 0.9)'; g.fill();
      g.lineWidth = 5; g.strokeStyle = '#d9a24e'; g.stroke();
      g.beginPath(); g.arc(48, 48, 35, 0, Math.PI * 2); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255, 226, 160, 0.45)'; g.stroke();
      g.lineCap = 'round'; g.lineJoin = 'round';
      const steel = '#e8ecee', wood = '#b57f45', gold = '#ffd36b';
      const blade = (x0, y0, x1, y1) => {                          // a sword from its tip (x0, y0) to its pommel
        g.strokeStyle = steel; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + (x1 - x0) * 0.68, y0 + (y1 - y0) * 0.68); g.stroke();
        const gx = x0 + (x1 - x0) * 0.68, gy = y0 + (y1 - y0) * 0.68, nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny);
        g.strokeStyle = gold; g.lineWidth = 5; g.beginPath(); g.moveTo(gx + nx / L * 10, gy + ny / L * 10); g.lineTo(gx - nx / L * 10, gy - ny / L * 10); g.stroke();
        g.strokeStyle = wood; g.lineWidth = 5; g.beginPath(); g.moveTo(gx, gy); g.lineTo(x1, y1); g.stroke();
      };
      if (role === 'weapons') { blade(26, 24, 70, 72); blade(70, 24, 26, 72); }
      else if (role === 'armour' || role === 'smith') {
        g.beginPath(); g.moveTo(48, 20); g.lineTo(70, 28); g.lineTo(68, 52); g.quadraticCurveTo(64, 68, 48, 77); g.quadraticCurveTo(32, 68, 28, 52); g.lineTo(26, 28); g.closePath();
        g.fillStyle = '#7f8c96'; g.fill(); g.lineWidth = 4; g.strokeStyle = steel; g.stroke();
        g.beginPath(); g.moveTo(48, 24); g.lineTo(48, 72); g.moveTo(31, 40); g.lineTo(65, 40); g.lineWidth = 4; g.strokeStyle = gold; g.stroke();
        if (role === 'smith') {                                    // a little anvil, bottom right
          g.fillStyle = '#2b2f33'; g.strokeStyle = gold; g.lineWidth = 2;
          g.beginPath(); g.moveTo(62, 66); g.lineTo(84, 66); g.lineTo(80, 72); g.lineTo(76, 72); g.lineTo(78, 80); g.lineTo(66, 80); g.lineTo(68, 72); g.lineTo(64, 72); g.closePath(); g.fill(); g.stroke();
        }
      } else if (role === 'tools') {
        g.strokeStyle = wood; g.lineWidth = 6;
        g.beginPath(); g.moveTo(28, 74); g.lineTo(62, 30); g.moveTo(68, 74); g.lineTo(34, 30); g.stroke();
        g.fillStyle = steel; g.fillRect(52, 20, 22, 14);                                     // the hammer's head
        g.strokeStyle = steel; g.lineWidth = 6; g.beginPath(); g.moveTo(20, 34); g.quadraticCurveTo(34, 18, 50, 28); g.stroke();   // the pick's
      } else {                                                       // a flame
        g.beginPath(); g.moveTo(48, 18); g.quadraticCurveTo(70, 42, 62, 62); g.quadraticCurveTo(56, 78, 48, 78); g.quadraticCurveTo(36, 78, 32, 64); g.quadraticCurveTo(28, 46, 48, 18);
        g.fillStyle = '#ff8a2a'; g.fill();
        g.beginPath(); g.moveTo(48, 40); g.quadraticCurveTo(58, 54, 54, 66); g.quadraticCurveTo(50, 74, 46, 72); g.quadraticCurveTo(38, 66, 42, 54); g.closePath(); g.fillStyle = '#ffe08a'; g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      badgeMats[role] = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, fog: false });
      return badgeMats[role];
    }
    const badges = new Map();                    // actor -> sprite
    function updateTraderBadges() {
      for (const [a, T] of traderOf) {
        let b = badges.get(a);
        const near = a.vis && a.vis.root.visible && !intro && Math.hypot(a.ch.position.x - player.position.x, a.ch.position.z - player.position.z) < BADGE_NEAR;   // (round 41: none in the intro)
        if (!near) { if (b) b.visible = false; continue; }
        if (!b) {
          b = new THREE.Sprite(badgeMaterial(ROLE(T)));
          b.scale.set(0.62, 0.62, 1);
          b.renderOrder = 7;
          b.userData.role = ROLE(T);
          scene.add(b);
          badges.set(a, b);
        }
        b.visible = true;
        const r = a.vis.root.position, at = badgeAt(Math.max(2, camera.position.distanceTo(r)));
        b.position.set(r.x, r.y + a.ch.def.capsule_height + at.up, r.z);
        b.scale.set(at.size, at.size, 1);
      }
      for (const [a, b] of badges) if (!traderOf.has(a)) { scene.remove(b); badges.delete(a); }
    }
    // The nearest trader's name over their head (round 8: one in each town).
    const traderTag = $('trader-tag'), traderTagName = $('trader-tag-name');
    function updateTraderTag() {
      let best = null, bestD = 14;
      for (const [a, T] of traderOf) {
        if (!a.vis) continue;
        const r = a.vis.root.position, d = Math.hypot(r.x - player.position.x, r.z - player.position.z);
        if (d < bestD) { best = [a, T]; bestD = d; }
      }
      const s2 = best ? screenOf(best[0].vis.root.position, best[0].ch.def.capsule_height + 0.45) : null;
      traderTag.hidden = !s2;
      if (!s2) return;
      if (traderTagName.textContent !== best[1].name) traderTagName.textContent = best[1].name;
      traderTag.style.transform = `translate(${s2.x}px, ${s2.y}px) translate(-50%, -100%)`;
    }
    // The nearest quest giver's name, with ! / ? / … over their head (seen from further away than names).
    const questTag = $('quest-tag'), questMark = $('quest-mark'), questTagName = $('quest-tag-name'), questTagTitle = $('quest-tag-title');
    function updateQuestTag() {
      let best = null, bestD = Infinity;
      for (const [gid, a] of Object.entries(questActors)) {
        if (!a || !a.vis) continue;
        const r = a.vis.root.position, mark = questLog.marker(gid);
        const d = Math.hypot(r.x - player.position.x, r.z - player.position.z);
        if (d < (mark && mark !== '…' ? 45 : 14) && d < bestD) { best = { gid, a, mark }; bestD = d; }
      }
      const s2 = best ? screenOf(best.a.vis.root.position, best.a.ch.def.capsule_height + (traderOf.has(best.a) ? badgeAt(Math.max(2, camera.position.distanceTo(best.a.vis.root.position))).top : 0.45)) : null;   // (round 31: above a trader's badge)
      questTag.hidden = !s2;
      if (s2 && traderOf.has(best.a)) traderTag.hidden = true;
      if (!s2) return;
      const g = QUEST_GIVERS[best.gid];
      if (questTagName.textContent !== g.name) { questTagName.textContent = g.name; questTagTitle.textContent = g.title || ''; }
      questTag.style.transform = `translate(${s2.x}px, ${s2.y}px) translate(-50%, -100%)`;
      const kind = questLog.markerKind(best.gid);              // (round 19: bounties blue; round 26: a star behind the story's and your path's)
      const cls = 'qmark' + (best.mark === '…' ? ' wait' : kind ? ' ' + kind : '');
      if (questMark.textContent !== best.mark || questMark.className !== cls) { questMark.textContent = best.mark; questMark.className = cls; }
    }
    function dropPlate(actor) {
      const p = plates.get(actor);
      if (p) { p.el.remove(); plates.delete(actor); }
    }
    function dpsText(c) {
      const d = c.dps;
      if (cw.time - d.last > CD.rules.dummy_reset || d.total <= 0) return '';
      const span = Math.max(1, d.last - d.start + 0.5);
      return `${fmt1(d.total / span)} per second · ${Math.round(d.total).toLocaleString('en')} total`;
    }
    function updatePlates() {
      updateTraderTag();
      updateQuestTag();
      updateTraderBadges();                      // (round 31)
      for (const actor of actors.concat(creatureActors)) {
        const c = actor.combatant;
        if (!c) continue;
        // A creature too far to draw keeps its model where it last stood (the middle of the map if it
        // was never drawn): its tag hung there, over the start (round 8 bug, seen in the real 3D view).
        if (!actor.vis.root.visible) { if (plates.has(actor)) plates.get(actor).el.style.display = 'none'; continue; }
        const r = actor.vis.root.position;
        const dist = Math.hypot(r.x - player.position.x, r.z - player.position.z);
        // (2026-10-26: not the boss you are fighting, whose bar is at the top, nor a beast under the ground)
        const show = (!!c.helper || !c.dead) && c !== bossActive && !c.hidden && (!!c.helper || c === playerCombat.target || c.state === 'hostile' || c.health < c.maxHealth || (c.isDummy && dist < 16) || dist < 9);
        if (!show) { if (plates.has(actor)) plates.get(actor).el.style.display = 'none'; continue; }
        const p = plateFor(actor);
        const s = screenOf(r, actor.ch.def.capsule_height + 0.35);
        if (!s || dist > 45) { p.el.style.display = 'none'; continue; }
        p.el.style.display = '';
        p.el.style.transform = `translate(${s.x}px, ${s.y}px)`;
        // (round 31: a passive one's name is yellow until you provoke it, an aggressive one's red)
        p.el.className = 'nameplate' + (c.helper ? ' ally' + (c.dead ? ' down' : '') : '') + (c.state === 'neutral' ? ' neutral' : '') + (c.isDummy || c.helper ? '' : c.calm() ? ' passive' : c.state !== 'hostile' ? ' aggressive' : '') + (c === playerCombat.target ? ' targeted' : '') + (c.elite ? ' elite' : '');
        if (p.name.textContent !== c.name) p.name.textContent = c.name;
        const ck = c.isDummy || c.helper || !c.level ? '' : c.level + ':' + progress.level;
        if (p.chipKey !== ck) { p.chipKey = ck; p.chip.innerHTML = ck ? levelChip(c.level) : ''; }
        p.fill.style.width = Math.max(0, c.health / c.maxHealth * 100) + '%';
        p.extra.textContent = c.isDummy ? dpsText(c) : c.helper && c.dead ? 'Down: stand close' : '';
      }
    }

    // Projectiles and effects, rebuilt from the simulation every frame.
    const PROJECTILE_LOOK = {
      arrow: { len: 0.7, r: 0.02, color: [0.55, 0.38, 0.22] }, bolt: { len: 0.5, r: 0.025, color: [0.35, 0.25, 0.18] },
      pbolt: { len: 0.7, r: 0.04, color: [1.0, 0.85, 0.5], glow: true }, bullet: { len: 0.12, r: 0.04, color: [0.25, 0.25, 0.28] },
      spark: { len: 0.18, r: 0.07, color: [0.55, 0.85, 1.0], glow: true }, orb: { len: 0.2, r: 0.1, color: [0.78, 0.55, 1.0], glow: true },
      fireball: { len: 0.4, r: 0.22, color: [1.0, 0.5, 0.15], glow: true },
      // round 13: the bosses' volleys (bossfight.js)
      shard: { len: 0.55, r: 0.08, color: [0.62, 0.86, 1.0], glow: true }, shade: { len: 0.24, r: 0.13, color: [0.55, 0.3, 0.85], glow: true },
      // round 21: the ranged beasts' thorns, spore clods and stones
      thorn: { len: 0.45, r: 0.05, color: [0.55, 0.4, 0.2] }, spore: { len: 0.2, r: 0.16, color: [0.78, 0.86, 0.45], glow: true },
      stone: { len: 0.24, r: 0.17, color: [0.52, 0.49, 0.45] },
      ancient: { len: 0.2, r: 0.18, color: [0.35, 0.95, 0.9], glow: true },          // (round 26: an Ancient caster's bolt of light)
    };
    const projectileMeshes = new Map();
    const projectileGeo = {};
    function projectileMesh(kind) {
      const look = PROJECTILE_LOOK[kind] || PROJECTILE_LOOK.arrow;
      if (!projectileGeo[kind]) {
        const geo = look.len > look.r * 4 ? new THREE.CylinderGeometry(look.r, look.r, look.len, 5) : new THREE.IcosahedronGeometry(look.r, 0);
        if (look.len > look.r * 4) geo.rotateX(Math.PI / 2);
        projectileGeo[kind] = geo;
      }
      const color = srgb(look.color);
      const mat = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.6,
        emissive: look.glow ? color : new THREE.Color(0, 0, 0), emissiveIntensity: look.glow ? 1.2 : 0 });
      return new THREE.Mesh(projectileGeo[kind], mat);
    }
    function updateProjectiles() {
      const live = new Set();
      for (const p of cw.projectiles) {
        live.add(p.id);
        let m = projectileMeshes.get(p.id);
        if (!m) { m = projectileMesh(p.kind); scene.add(m); projectileMeshes.set(p.id, m); }
        m.position.set(p.pos.x, p.pos.y, p.pos.z);
        m.lookAt(p.pos.x + p.dir.x, p.pos.y + p.dir.y, p.pos.z + p.dir.z);
      }
      for (const [id, m] of projectileMeshes) {
        if (!live.has(id)) { scene.remove(m); m.material.dispose(); projectileMeshes.delete(id); }
      }
    }
    const effects = [];
    const FX_COLORS = { steel: [0.85, 0.9, 1.0], earth: [0.75, 0.55, 0.3], fire: [1.0, 0.55, 0.2], chain: [0.6, 0.85, 1.0], blast: [1.0, 0.85, 0.5],
      stone: [0.7, 0.66, 0.6], sand: [0.95, 0.78, 0.5],
      // 2026-10-26: the beasts' falling shards and rocks, sand spouts and silt
      shards: [0.62, 0.86, 1.0], rocks: [0.55, 0.5, 0.46], silt: [0.42, 0.5, 0.34],
      // round 13: thorns, spores, the dark of the raid
      thorn: [0.6, 0.42, 0.2], spores: [0.78, 0.86, 0.45], shadow: [0.45, 0.25, 0.7],
      // round 38: the Ash-Mother's ash; a boss mending
      ash: [0.52, 0.49, 0.47], mend: [0.45, 0.95, 0.55] };
    const fallGeo = { shards: new THREE.OctahedronGeometry(0.42, 0), rocks: new THREE.DodecahedronGeometry(0.5, 0) };
    fallGeo.shards.scale(0.55, 1.6, 0.55);
    function addEffect(obj, life, grow, pulse = false) {
      scene.add(obj);
      effects.push({ obj, age: 0, life, grow, pulse });
    }

    // Round 18 (owner, 2026-11-01: "some subtle animations on attack, png sequence on a sheet, short impactful"):
    // little painted flipbooks (tools/asset_gen/fxsheet.py: WORLD.fx, a row of frames each), a quarter of a second
    // or so on a quad facing the camera (the whirlwind lies flat round you): a sweep, a thrust, a smash or a burst of
    // magic where your hit lands (by your weapon's style), a starburst on a critical hit, and the tricks of the named
    // weapons and legendaries. Lab tools → Weapons: hit effects on / off.
    const FXM = (typeof WORLD !== 'undefined' && WORLD.fx) || null;
    const flip = { on: true, pool: [], live: [], mats: null, made: 0 };
    const FLIP_MAX = 28, FLIP_FAR = 45;
    if (FXM && THREE.TextureLoader) {
      const tex = new THREE.TextureLoader().load(FXM.img);
      tex.encoding = THREE.sRGBEncoding;
      const mk = (add) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false,
        side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, premultipliedAlpha: add });
      flip.mats = { add: mk(true), plain: mk(false) };
    }
    const flipQ = new THREE.Quaternion(), flipZ = new THREE.Vector3(0, 0, 1), flipV = new THREE.Vector3(), flipW = new THREE.Vector3();
    // play the `name` row at `at` ({x, y, z}), `size` m across; opts: roll (radians on screen), mirror, flat (lying
    // flat, spinning), life (s, else the row's own)
    function flipbook(name, at, size, opts = {}) {
      if (!flip.on || !flip.mats || !FXM || !at) return null;
      const row = FXM.rows.indexOf(name);
      if (row < 0 || Math.hypot(at.x - camera.position.x, at.z - camera.position.z) > FLIP_FAR) return null;
      let m = flip.pool.pop();
      if (!m && flip.live.length >= FLIP_MAX) { const old = flip.live.shift(); scene.remove(old.mesh); m = old.mesh; }
      if (!m) { m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flip.mats.add); m.renderOrder = 7; m.frustumCulled = false; flip.made++; }
      m.material = FXM.additive.includes(name) ? flip.mats.add : flip.mats.plain;
      m.position.set(at.x, at.y, at.z);
      m.scale.set(size * (opts.mirror ? -1 : 1), size, 1);
      const f = { mesh: m, row, age: 0, life: opts.life || FXM.life[name] || 0.25, roll: opts.roll || 0, flat: !!opts.flat, frame: -1, spin: opts.spin || 0 };
      setFlipFrame(f, 0);
      placeFlip(f);
      scene.add(m);
      flip.live.push(f);
      return f;
    }
    function setFlipFrame(f, k) {
      if (f.frame === k) return;
      f.frame = k;
      const u0 = k / FXM.frames, u1 = (k + 1) / FXM.frames, v1 = 1 - f.row / FXM.rows.length, v0 = 1 - (f.row + 1) / FXM.rows.length;
      const uv = f.mesh.geometry.attributes.uv;
      uv.array.set([u0, v1, u1, v1, u0, v0, u1, v0]);
      uv.needsUpdate = true;
    }
    function placeFlip(f) {
      if (f.flat) { f.mesh.rotation.set(-Math.PI / 2, 0, f.spin * f.age); return; }
      f.mesh.quaternion.copy(camera.quaternion).multiply(flipQ.setFromAxisAngle(flipZ, f.roll));
    }
    function updateFlipbooks(dt) {
      for (let i = flip.live.length - 1; i >= 0; i--) {
        const f = flip.live[i];
        f.age += dt;
        if (f.age >= f.life) { scene.remove(f.mesh); flip.pool.push(f.mesh); flip.live.splice(i, 1); continue; }
        setFlipFrame(f, Math.min(FXM.frames - 1, Math.floor(f.age / f.life * FXM.frames)));
        placeFlip(f);
      }
    }
    // the angle on screen from a to b (for a thrust's streak, a sweep's lean)
    function screenAngle(a, b) {
      flipV.set(a.x, a.y, a.z).project(camera); flipW.set(b.x, b.y, b.z).project(camera);
      return Math.atan2(flipW.y - flipV.y, (flipW.x - flipV.x) * camera.aspect);
    }
    const chestOf = (c, k = 0.6) => ({ x: c.ch.position.x, y: c.ch.position.y + c.ch.def.capsule_height * k, z: c.ch.position.z });
    // a hit landed: the effect of the attacker's weapon (by its style), a starburst on a critical hit
    function hitFx(e) {
      const t = e.target, s = e.source;
      if (!t || !t.ch || e.kind === 'bleed' || e.kind === 'burn' || e.kind === 'proc' || !flip.on) return;
      const at = chestOf(t), from = s && s.ch ? chestOf(s) : at;
      const onYou = t === playerCombat, big = (e.kind === 'special' ? 1.3 : 1) * (onYou ? 0.65 : 1);
      const w = s && s.weaponId ? CD.weapons[s.weaponId] : null, style = w ? w.style : 'claw';
      const ang = screenAngle(from, at), toward = Math.hypot(from.x - at.x, from.z - at.z) || 1;
      const near = { x: at.x + (from.x - at.x) / toward * 0.3, y: at.y, z: at.z + (from.z - at.z) / toward * 0.3 };
      const mirror = Math.random() < 0.5;
      if (style === 'slash' || style === 'claw') flipbook('slash', near, (style === 'claw' ? 1.3 : 2.0) * big, { roll: ang * 0.3 + (Math.random() - 0.5) * 0.8, mirror });
      else if (style === 'stab' || style === 'thrust') flipbook('thrust', near, 1.5 * big, { roll: ang });
      else if (style === 'overhead') flipbook('smash', { x: at.x, y: t.ch.position.y + 0.25, z: at.z }, 2.0 * big);
      else if (style === 'cast' || style === 'staff') flipbook('magic', at, 1.3 * big, { roll: Math.random() * 6.28 });
      if (style !== 'cast' && style !== 'staff') flipbook('impact', at, (w && w.kind !== 'melee' ? 1.0 : 0.9) * big, { roll: Math.random() * 6.28 });
      if (e.crit) flipbook('crit', at, 1.7 * big, { roll: Math.random() * 6.28 });
    }
    // a named weapon's trick or a legendary's (combat.js procHit 'proc' events)
    function procFx(e) {
      const at = e.at, who = e.who && e.who.ch ? e.who : null, tgt = e.target && e.target.ch ? e.target : null;
      const chest = tgt ? chestOf(tgt) : { x: at.x, y: at.y + 1, z: at.z };
      if (e.kind === 'whirlwind') flipbook('whirl', { x: at.x, y: at.y + 0.9, z: at.z }, (e.radius || 2.8) * 2.2, { flat: true, spin: -9 });
      else if (e.kind === 'bleed') flipbook('bleed', chest, 1.3);
      else if (e.kind === 'shockwave') flipbook('smash', { x: at.x, y: at.y + 0.3, z: at.z }, (e.radius || 2.5) * 1.5, { life: 0.5 });
      else if (e.kind === 'cleave' && who) {
        const d = e.dir || { x: 0, z: 1 };
        flipbook('slash', { x: at.x + d.x * 1.3, y: at.y + 1.0, z: at.z + d.z * 1.3 }, 3.0, { roll: (Math.random() - 0.5) * 0.4, mirror: Math.random() < 0.5 });
      } else if (e.kind === 'split') for (const pt of e.points || []) flipbook('impact', pt, 1.0, { roll: Math.random() * 6.28 });
      else if (e.kind === 'leech' && who) { flipbook('magic', chestOf(who), 1.1); flipbook('magic', chest, 0.9); }
      else if (e.kind === 'crush') flipbook('crit', chest, 1.9, { roll: Math.random() * 6.28 });
      else if (e.kind === 'nova') flipbook('fire', { x: at.x, y: at.y + 0.8, z: at.z }, 3.2);
      else if (e.kind === 'chain') flipbook('shock', chest, 1.7);
    }
    function spawnFx(e) {
      if (e.fx === 'ring') {
        const geo = new THREE.RingGeometry(0.85, 1, 32);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: srgb(FX_COLORS[e.color] || FX_COLORS.steel), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
        const ring = new THREE.Mesh(geo, mat);
        ring.position.set(e.at.x, e.at.y + 0.08, e.at.z);
        // a warning (a meteor about to fall): stays full size until it lands, pulsing
        if (e.warn) { ring.scale.set(e.radius, 1, e.radius); addEffect(ring, e.warn, 0, true); } else addEffect(ring, 0.45, e.radius);
      } else if (e.fx === 'chain') {
        const pts = e.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: srgb(FX_COLORS[e.color] || FX_COLORS.chain), transparent: true, opacity: 1 }));
        addEffect(line, 0.35, 0);
      } else if (e.fx === 'fall' && fallGeo[e.color]) {
        // a shard or a rock coming down from the roof onto its ring (it lands when the ring is full)
        const mat = new THREE.MeshStandardMaterial({ color: srgb(FX_COLORS[e.color]), roughness: 0.5, flatShading: true, transparent: true, opacity: 1,
          emissive: e.color === 'shards' ? srgb([0.2, 0.4, 0.6]) : new THREE.Color(0, 0, 0) });
        const m = new THREE.Mesh(fallGeo[e.color], mat);
        const y1 = world.groundY(e.at.x, e.at.z) + 0.3;
        m.position.set(e.at.x, y1 + 9, e.at.z);
        m.rotation.set(Math.random() * 0.6, Math.random() * 6.3, Math.random() * 0.6);
        scene.add(m);
        effects.push({ obj: m, age: 0, life: e.time + 0.25, grow: 0, fall: { y0: y1 + 9, y1, time: e.time }, shared: true });
      } else if (e.fx === 'rumble') {
        // the ground stirs under you: something is coming up
        const geo = new THREE.RingGeometry(0.5, 1, 20);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: srgb(FX_COLORS[e.color] || FX_COLORS.sand), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
        const ring = new THREE.Mesh(geo, mat);
        ring.position.set(e.at.x, world.groundY(e.at.x, e.at.z) + 0.06, e.at.z);
        addEffect(ring, 0.5, 1.6);
      } else if (e.fx === 'pool') {
        // round 13: burning slag, rotten silt, spores: it stays where it landed and hurts while you stand in it
        const geo = new THREE.CircleGeometry(1, 20);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: srgb(FX_COLORS[e.color] || FX_COLORS.fire), transparent: true, opacity: 0.5, side: THREE.DoubleSide,
          depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const disc = new THREE.Mesh(geo, mat);
        disc.scale.set(e.radius, 1, e.radius);
        disc.position.set(e.at.x, world.groundY(e.at.x, e.at.z) + 0.05, e.at.z);
        effects.push({ obj: disc, age: 0, life: e.life, grow: 0, pool: true });
        scene.add(disc);
      } else if (e.fx === 'trap') {
        addTrap38(e);                    // (round 38: a boss's snap trap)
      } else if (e.fx === 'cone') {
        const half = e.angle / 2 * Math.PI / 180;
        const geo = new THREE.CircleGeometry(e.range, 12, -half, half * 2);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: srgb(FX_COLORS[e.color] || FX_COLORS.blast), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
        const cone = new THREE.Mesh(geo, mat);
        cone.position.set(e.at.x, e.at.y + 0.1, e.at.z);
        cone.rotation.y = Math.atan2(e.dir.x, e.dir.z) - Math.PI / 2;
        addEffect(cone, 0.3, 0);
      }
    }
    function updateEffects(dt) {
      for (const f of effects.slice()) {
        f.age += dt;
        const k = f.age / f.life;
        if (k >= 1) { scene.remove(f.obj); if (!f.shared) f.obj.geometry.dispose(); f.obj.material.dispose(); effects.splice(effects.indexOf(f), 1); continue; }
        if (f.pool) {          // a pool simmers, then fades in its last second
          f.obj.material.opacity = (0.42 + 0.1 * Math.sin(f.age * 4)) * Math.min(1, (f.life - f.age) / 1.0, f.age / 0.3);
          continue;
        }
        if (f.fall) {          // falls faster and faster, then lies a moment where it struck
          const q = Math.min(1, f.age / Math.max(0.05, f.fall.time));
          f.obj.position.y = f.fall.y0 + (f.fall.y1 - f.fall.y0) * q * q;
          f.obj.material.opacity = f.age > f.fall.time ? Math.max(0, 1 - (f.age - f.fall.time) / 0.25) : 1;
          continue;
        }
        f.obj.material.opacity = f.pulse ? 0.35 + 0.35 * Math.abs(Math.sin(f.age * 9)) : (1 - k) * 0.85;
        if (f.grow) { const s = f.grow * (0.35 + 0.65 * Math.sqrt(k)); f.obj.scale.set(s, 1, s); }
      }
    }

    // Danger on the ground: Old Greyhorn's charge shows as a line, his stomp as a ring. A paler
    // shape marks the whole area at once; a brighter one fills it up during the windup, and when it
    // is full the hit lands. Both follow the shape of the ground.
    const warnAreaMat = new THREE.MeshBasicMaterial({ color: srgb([1.0, 0.45, 0.25]), transparent: true, opacity: 0.22,
      depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const warnFillMat = new THREE.MeshBasicMaterial({ color: srgb([1.0, 0.22, 0.1]), transparent: true, opacity: 0.42,
      depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const telegraphs = [];
    const LINE_STEPS = 18, RING_SIDES = 36, RING_BANDS = 4;
    function warnMesh(nVerts, index, mat) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nVerts * 3), 3));
      geo.setIndex(index);
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = 2;
      scene.add(m);
      return m;
    }
    // Lay a line (from `at` along `dir`, `len` long) or a ring (`r` wide) on the ground.
    function shapeLine(m, at, dir, len, width) {
      const pos = m.geometry.attributes.position.array, sx = -dir.z * width / 2, sz = dir.x * width / 2;
      for (let i = 0; i <= LINE_STEPS; i++) {
        const k = len * i / LINE_STEPS, cx = at.x + dir.x * k, cz = at.z + dir.z * k;
        for (let side = 0; side < 2; side++) {
          const x = cx + (side ? sx : -sx), z = cz + (side ? sz : -sz), o = (i * 2 + side) * 3;
          pos[o] = x; pos[o + 1] = world.groundY(x, z) + 0.07; pos[o + 2] = z;
        }
      }
      m.geometry.attributes.position.needsUpdate = true;
    }
    function shapeRing(m, at, r) {
      const pos = m.geometry.attributes.position.array;
      pos[0] = at.x; pos[1] = world.groundY(at.x, at.z) + 0.07; pos[2] = at.z;
      for (let b = 1; b <= RING_BANDS; b++) {
        for (let i = 0; i < RING_SIDES; i++) {
          const a = i / RING_SIDES * Math.PI * 2, rr = r * b / RING_BANDS;
          const x = at.x + Math.cos(a) * rr, z = at.z + Math.sin(a) * rr, o = (1 + (b - 1) * RING_SIDES + i) * 3;
          pos[o] = x; pos[o + 1] = world.groundY(x, z) + 0.07; pos[o + 2] = z;
        }
      }
      m.geometry.attributes.position.needsUpdate = true;
    }
    const LINE_INDEX = [], RING_INDEX = [];
    for (let i = 0; i < LINE_STEPS; i++) { const a = i * 2; LINE_INDEX.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    for (let i = 0; i < RING_SIDES; i++) RING_INDEX.push(0, 1 + i, 1 + (i + 1) % RING_SIDES);
    for (let b = 1; b < RING_BANDS; b++) {
      for (let i = 0; i < RING_SIDES; i++) {
        const a = 1 + (b - 1) * RING_SIDES, n = a + RING_SIDES, j = (i + 1) % RING_SIDES;
        RING_INDEX.push(a + i, n + i, a + j, a + j, n + i, n + j);
      }
    }
    // round 13: a wedge in front of a boss (a cleave, a breath, a spray): a fan of `angle` degrees, `r` long
    const CONE_STEPS = 16;
    function shapeCone(m, at, dir, r, angle) {
      const pos = m.geometry.attributes.position.array, base = Math.atan2(dir.z, dir.x), half = angle / 2 * Math.PI / 180;
      pos[0] = at.x; pos[1] = world.groundY(at.x, at.z) + 0.07; pos[2] = at.z;
      for (let b = 1; b <= RING_BANDS; b++) {
        for (let i = 0; i <= CONE_STEPS; i++) {
          const a = base - half + 2 * half * i / CONE_STEPS, rr = r * b / RING_BANDS;
          const x = at.x + Math.cos(a) * rr, z = at.z + Math.sin(a) * rr, o = (1 + (b - 1) * (CONE_STEPS + 1) + i) * 3;
          pos[o] = x; pos[o + 1] = world.groundY(x, z) + 0.07; pos[o + 2] = z;
        }
      }
      m.geometry.attributes.position.needsUpdate = true;
    }
    const CONE_INDEX = [];
    for (let i = 0; i < CONE_STEPS; i++) CONE_INDEX.push(0, 1 + i, 2 + i);
    for (let b = 1; b < RING_BANDS; b++) {
      for (let i = 0; i < CONE_STEPS; i++) {
        const a = 1 + (b - 1) * (CONE_STEPS + 1), n = a + CONE_STEPS + 1;
        CONE_INDEX.push(a + i, n + i, a + i + 1, a + i + 1, n + i, n + i + 1);
      }
    }
    // (a volley's fan is only a faint warning: the shots themselves are what to dodge)
    const warnFaintMat = warnAreaMat.clone();
    warnFaintMat.opacity = 0.12;
    function addTelegraph(e) {
      const line = e.shape === 'line', cone = e.shape === 'cone';
      const verts = line ? (LINE_STEPS + 1) * 2 : cone ? 1 + (CONE_STEPS + 1) * RING_BANDS : 1 + RING_SIDES * RING_BANDS;
      const index = line ? LINE_INDEX : cone ? CONE_INDEX : RING_INDEX;
      const area = warnMesh(verts, index, e.faint ? warnFaintMat : warnAreaMat), fill = warnMesh(verts, index, e.faint ? warnFaintMat : warnFillMat);
      const g = { e, area, fill, age: 0, at: V.copy(e.at), dir: e.dir ? V.copy(e.dir) : null };
      if (line) shapeLine(area, g.at, g.dir, e.length, e.width);
      else if (cone) shapeCone(area, g.at, g.dir, e.range, e.angle);
      else shapeRing(area, g.at, e.radius);
      telegraphs.push(g);
      sound.warn();
      if (e.who && e.who.bossFight && e.shape === 'ring' && e.who.state === 'hostile') setTimeout(() => teachDodge(e), 0);   // (round 41: get out of it)
    }
    function updateTelegraphs(dt) {
      for (const g of telegraphs.slice()) {
        g.age += dt;
        const e = g.e, k = Math.min(1, g.age / Math.max(0.05, e.time));
        if (e.shape === 'line') shapeLine(g.fill, g.at, g.dir, e.length * k, e.width);
        else if (e.shape === 'cone') shapeCone(g.fill, g.at, g.dir, e.range * k, e.angle);
        else shapeRing(g.fill, g.at, e.radius * k);
        if (g.age > e.time + 0.12 || (e.who && e.who.dead)) {
          for (const m of [g.area, g.fill]) { scene.remove(m); m.geometry.dispose(); }
          telegraphs.splice(telegraphs.indexOf(g), 1);
        }
      }
    }

    // ---------------------------------------------------------------- round 38: the bosses' newer moves, to see
    // (owner, 2026-12-08: "gibe bosses some different abilities"; bossfight.js does them). A puff of smoke (or a flash,
    // or dust) where one vanishes and where it comes out; a curved shield in front of one with its guard up; a line of
    // dark beads from you to one that grips you; a green glow round one that mends; snap traps on the ground; a net
    // round you while you are held.
    const DEG38 = Math.PI / 180;
    let puffTex = null;
    function puffTexture() {
      if (puffTex) return puffTex;
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      puffTex = new THREE.CanvasTexture(c);
      return puffTex;
    }
    const puffs = [];
    function puff(at, color, n = 10, size = 1.3) {
      if (!at || Math.hypot(at.x - camera.position.x, at.z - camera.position.z) > 90) return;
      const light = color === 'blast' || color === 'fire' || color === 'mend';
      const col = srgb(FX_COLORS[color] || FX_COLORS.shadow);
      for (let k = 0; k < n; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: col, transparent: true, depthWrite: false, opacity: 0.85, fog: false,
          blending: light ? THREE.AdditiveBlending : THREE.NormalBlending }));
        const a = Math.random() * Math.PI * 2, r = Math.random() * 0.5;
        sp.position.set(at.x + Math.cos(a) * r, at.y + 0.3 + Math.random() * 1.4, at.z + Math.sin(a) * r);
        sp.scale.setScalar(size * (0.6 + Math.random() * 0.5));
        sp.renderOrder = 6;
        scene.add(sp);
        puffs.push({ sp, age: 0, life: 0.55 + Math.random() * 0.4, vx: Math.cos(a) * (0.8 + Math.random()), vz: Math.sin(a) * (0.8 + Math.random()), vy: 0.5 + Math.random() * 0.8, s0: sp.scale.x });
      }
    }
    function updatePuffs(dt) {
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { scene.remove(p.sp); p.sp.material.dispose(); puffs.splice(i, 1); continue; }
        p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.position.z += p.vz * dt;
        p.sp.scale.setScalar(p.s0 * (1 + k * 1.2));
        p.sp.material.opacity = 0.85 * (1 - k) * Math.min(1, p.age / 0.06);
      }
    }

    // What each fight shows while one of its moves lasts (its boss's shield, grip, glow).
    const looks38 = new Map();              // fight -> {shield, beads, glow, ring}
    const SHIELD_LOOK = { color: [0.5, 0.68, 0.98], horns: [0.78, 0.66, 0.46] };
    function look38(f) {
      let L = looks38.get(f);
      if (L) return L;
      L = { shield: null, beads: null, glow: null, ring: null };
      looks38.set(f, L);
      return L;
    }
    function dropLook38(f, L) {
      for (const o of [L.shield, L.beads, L.glow, L.ring]) {
        if (!o) continue;
        scene.remove(o);
        o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); });
      }
      looks38.delete(f);
    }
    function shieldLook(c, arc, beast) {
      const r = c.ch.def.capsule_radius + (beast ? 0.5 : 0.65), h = Math.max(1.7, c.ch.def.capsule_height * 0.95);
      const geo = new THREE.CylinderGeometry(r, r * 1.08, h, 12, 1, true, -arc / 2 * DEG38, arc * DEG38);
      geo.translate(0, h / 2 + 0.05, 0);
      const col = srgb(beast ? SHIELD_LOOK.horns : SHIELD_LOOK.color);
      const g = new THREE.Group();
      // a pale, see-through wall with its slats and rims drawn (not every triangle: that read as a white cage)
      const skin = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      const grid = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 4), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
      skin.renderOrder = 5; grid.renderOrder = 5;
      g.add(skin, grid);
      g.userData = { skin, grid };
      scene.add(g);
      return g;
    }
    function beadsLook() {
      const g = new THREE.Group();
      for (let k = 0; k < 14; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: srgb([0.72, 0.38, 1.0]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        sp.renderOrder = 6;
        g.add(sp);
      }
      scene.add(g);
      return g;
    }
    function mendLook() {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: srgb(FX_COLORS.mend), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      glow.renderOrder = 6;
      scene.add(glow);
      const geo = new THREE.RingGeometry(0.82, 1, 40);
      geo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: srgb(FX_COLORS.mend), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      ring.renderOrder = 4;
      scene.add(ring);
      return { glow, ring };
    }
    function updateLooks38(dt) {
      const t = cw.time;
      for (const [f, L] of looks38) {
        const c = f.boss, alive = c && !c.dead && cw.combatants.indexOf(c) >= 0;
        if (!alive) { dropLook38(f, L); continue; }
        const at = c.ch.position;
        // shield up (or horns down): a curved, faintly gridded shield in front of it, turning with it
        const up = f.mood === 'guard' && f.stage === 'up' && f.move;
        if (up && !L.shield) L.shield = shieldLook(c, f.move.arc || 140, !!c.wild);
        if (L.shield) {
          L.shield.visible = !!up;
          if (up) {
            L.shield.position.set(at.x, at.y + ((c.wild && c.wild.lift) || 0), at.z);
            L.shield.rotation.y = c.ch.facingYaw;
            const flash = Math.max(0, 1 - (t - (f.blockedAt || -9)) / 0.35);
            L.shield.userData.skin.material.opacity = 0.18 + 0.05 * Math.sin(t * 6) + 0.3 * flash;
            L.shield.userData.grid.material.opacity = 0.4 + 0.45 * flash;
          } else { scene.remove(L.shield); L.shield.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); L.shield = null; }
        }
        // a grip: beads of dark light run from you to it
        const grip = f.mood === 'tether' && f.stage !== 'dazed' && cw.player && !cw.player.dead;
        if (grip && !L.beads) L.beads = beadsLook();
        if (L.beads) {
          L.beads.visible = !!grip;
          if (grip) {
            const a = chestOf(cw.player, 0.55), b = chestOf(c, 0.6), n = L.beads.children.length;
            L.beads.children.forEach((sp, k) => {
              const q = ((k / n) + t * 0.9) % 1, w = Math.sin(q * Math.PI);
              sp.position.set(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q + Math.sin(t * 7 + k) * 0.12 * w, a.z + (b.z - a.z) * q);
              sp.scale.setScalar(0.32 + 0.22 * w);
              sp.material.opacity = 0.55 + 0.4 * w;
            });
          }
        }
        // mending: a green glow on it and a ring round its feet, pulsing
        const mending = f.mood === 'mend' && f.stage === 'mend';
        if (mending && !L.glow) { const m = mendLook(); L.glow = m.glow; L.ring = m.ring; }
        if (L.glow) {
          L.glow.visible = L.ring.visible = mending;
          if (mending) {
            const p = 0.5 + 0.5 * Math.sin(t * 5), h = c.ch.def.capsule_height;
            L.glow.position.set(at.x, at.y + h * 0.55, at.z);
            L.glow.scale.setScalar(h * (1.3 + 0.3 * p));
            L.glow.material.opacity = 0.35 + 0.3 * p;
            const r = c.ch.def.capsule_radius + 1.2 + 0.25 * p;
            L.ring.position.set(at.x, world.groundY(at.x, at.z) + 0.07, at.z);
            L.ring.scale.set(r, 1, r);
            L.ring.material.opacity = 0.35 + 0.35 * p;
          }
        }
      }
      updatePuffs(dt);
      updateTraps38(dt);
      updateNet38();
    }

    // Snap traps: iron jaws (or a tangle of bramble) on the ground; armed, they glint red. Gone when sprung or old.
    const traps38 = [];
    function addTrap38(e) {
      const tr = e.trap, R = tr.radius, bramble = e.color === 'thorn';
      const g = new THREE.Group();
      const metal = new THREE.MeshStandardMaterial({ color: srgb(bramble ? [0.36, 0.26, 0.14] : [0.42, 0.42, 0.45]), roughness: bramble ? 0.9 : 0.45, metalness: bramble ? 0 : 0.6, flatShading: true });
      const base = new THREE.Mesh(new THREE.TorusGeometry(R * 0.82, 0.07, 5, 18), metal);
      base.rotation.x = Math.PI / 2;
      base.position.y = 0.06;
      g.add(base);
      const tooth = new THREE.ConeGeometry(0.07, 0.3, 4);
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, m = new THREE.Mesh(tooth, metal);
        m.position.set(Math.cos(a) * R * 0.82, 0.18, Math.sin(a) * R * 0.82);
        m.rotation.set(0, -a, (bramble ? 0.9 : 0.55));      // (leaning in: jaws)
        g.add(m);
      }
      const plate = new THREE.Mesh(new THREE.CircleGeometry(R * 0.4, 12), new THREE.MeshBasicMaterial({ color: srgb([1.0, 0.25, 0.15]), transparent: true, opacity: 0, depthWrite: false }));
      plate.rotation.x = -Math.PI / 2;
      plate.position.y = 0.05;
      g.add(plate);
      g.position.set(tr.at.x, world.groundY(tr.at.x, tr.at.z), tr.at.z);
      g.rotation.y = Math.random() * 6.28;
      scene.add(g);
      traps38.push({ g, tr, fight: e.fight, plate, metal });
      puff({ x: tr.at.x, y: g.position.y - 0.2, z: tr.at.z }, bramble ? 'thorn' : 'stone', 3, 0.8);
    }
    function updateTraps38() {
      for (let i = traps38.length - 1; i >= 0; i--) {
        const T = traps38[i];
        if (T.fight.traps.indexOf(T.tr) < 0) {
          scene.remove(T.g);
          const geos = new Set(), mats = new Set();
          T.g.traverse((m) => { if (m.geometry) geos.add(m.geometry); if (m.material) mats.add(m.material); });
          geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose());
          traps38.splice(i, 1);
          continue;
        }
        const armed = cw.time >= T.tr.armAt;
        T.plate.material.opacity = armed ? 0.35 + 0.25 * Math.sin(cw.time * 6 + i) : 0;
      }
    }

    // Held fast: a net (or roots, or a bola's cords) round you while it lasts.
    let net38 = null, netFx = 'thorn';
    function updateNet38() {
      const held = playerCombat.snareUntil > cw.time && !playerCombat.dead;
      if (held && !net38) {
        const col = netFx === 'thorn' ? [0.45, 0.36, 0.2] : netFx === 'silt' ? [0.5, 0.56, 0.46] : [0.6, 0.6, 0.62];
        const geo = new THREE.SphereGeometry(0.9, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62);
        net38 = new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: srgb(col), transparent: true, opacity: 0.9 }));
        geo.dispose();
        scene.add(net38);
      }
      if (!net38) return;
      if (!held) { scene.remove(net38); net38.geometry.dispose(); net38.material.dispose(); net38 = null; return; }
      const p = playerActor.vis.root.position, left = playerCombat.snareUntil - cw.time;
      net38.position.set(p.x, p.y + 0.15, p.z);
      net38.scale.set(1, 1.25 + 0.05 * Math.sin(cw.time * 9), 1);
      net38.material.opacity = Math.min(0.9, left * 2);
    }

    // ---------------------------------------------------------------- round 39: things open over time
    // (owner, 2026-12-13: "unlock things over time too"). combat_data.json "unlocks": each opens at a level, or with a
    // quest (the world-state flag `unlock:<id>`); a banner says what and how, and what it `gives` lands in your bag. A
    // new game holds those back (start.held_back). Tried before: "<what> opens at level N". The Lab's checks (#test,
    // #lab) start with everything open (`gate39` turns the gates on).
    var unlockGate = !LAB;
    const UNLOCKS = CD.unlocks || [];
    const unlockOf = (id) => UNLOCKS.find((u) => u.id === id) || null;
    function unlocked(id) {
      const u = unlockOf(id);
      return !unlockGate || !u || progress.level >= u.level || story.flags.has('unlock:' + id);
    }
    function notYet(id) {
      const u = unlockOf(id);
      if (u) toast(id === 'dungeon' ? `Dungeons open to you at level ${u.level} (you are ${progress.level}). The marker shows work for your level.` : `${u.title} opens at level ${u.level} (you are ${progress.level}).`);
      if (id === 'dungeon' && !(atlas.tracked || '').startsWith('quest:')) { const w = whereToGo().find((x) => x.kind === 'quests'); if (w) atlas.track(w.id); }
      uiSound('deny');                                 // (round 41)
    }
    const unlockQueue = [];
    let unlockTimer = 0;
    function unlocksAt(level) {
      if (!unlockGate) return;
      for (const u of UNLOCKS) {
        if (u.level !== level || story.flags.has('unlock:' + u.id)) continue;
        story.flags.add('unlock:' + u.id);
        for (const id of u.gives || []) if (!inventory.count(id)) inventory.add(id, 1);
        inventory.events.length = 0;
        unlockQueue.push(u);
        logEvent('unlock', `${u.id} at level ${level}`);
      }
      if (unlockQueue.length) { afterInventory(); if (!unlockTimer) unlockTimer = setTimeout(showUnlock, 3400); }
    }
    function showUnlock(now = false) {
      unlockTimer = 0;
      // (round 44: not in the middle of the opening's fight, nor over what Oswin asks after it)
      if ((now !== true && dis && (dis.stage !== 'done' || !dis.asked || dialogGiver)) || (now !== true && quiet())) { unlockTimer = setTimeout(showUnlock, 1500); return; }
      const u0 = unlockQueue.shift();
      if (!u0) return;
      const u = Object.assign({}, u0, (u0.paths || {})[inventory.cls] || {});      // (round 46: your path's own words)
      if (u.id === 'dungeon') u.text += dungeonsWaiting();
      syncAbilityButtons();
      const el = $('unlock');
      const next = UNLOCKS.find((x) => x.level > progress.level);
      $('unlock-title').textContent = u.title;
      $('unlock-text').textContent = u.text;
      $('unlock-next').textContent = next ? `Next: ${next.title} at level ${next.level}` : '';
      el.hidden = false;
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      sound.bell(player.position);
      // (round 41, owner: "when a new thing unlocks freze time and show that"): time stops, everything grey but the
      // card and what it opens (`spot`: the build button, the map...), until Got it
      const nextOne = () => { unlockTimer = unlockQueue.length ? setTimeout(showUnlock, 400) : 0; };
      if (startTeach({ id: 'unlock_' + u.id, wait: 'ok', card: el, holes: (u.spot || []).map((sel) => ({ el: sel })), after: nextOne })) { unlockTimer = 0; return; }
      unlockTimer = setTimeout(() => { el.hidden = true; nextOne(); }, 7000);
    }

    // ---------------------------------------------------------------- round 39: falls hurt; being knocked out costs
    // (owner, 2026-12-13: "add fall damagr"). A drop of more than `safe` m takes `per_m` of your health for each metre
    // past it, measured from the highest point since you left the ground (combat_data.json "fall"); landing in water
    // takes nothing; no armour softens it. Knocked out (by a foe or a fall): a healer gets you up for `fee` of your
    // coins (at most `fee_cap_per_level` a level), and your meals wear off (your gear wears too, as since round 28).
    var fallTop = null;                     // (var: teleport() may clear it before this line has run)
    function updateFall() {
      const y = player.position.y, x = player.position.x, z = player.position.z;
      if (mode !== 'play' || playerCombat.dead || travelling) { fallTop = null; return; }
      // in the water (or landing in it): nothing to measure, nothing hurts
      const wl = !den.active && frontier && frontier.inside(x, z) ? frontier.waterAt(x, z) : null;
      if (wl !== null && wl > y + 0.3) { if (fallTop !== null && fallTop - y > (CD.fall || {}).safe) floatText(player.position, 'Splash', 'note', 2.0); fallTop = null; return; }
      if (!player.onFloor) { fallTop = fallTop === null ? y : Math.max(fallTop, y); return; }
      if (fallTop === null) return;
      const drop = fallTop - y, F = CD.fall || {};
      fallTop = null;
      if (drop > 1.2) sound.land(drop);                  // (round 41)
      const over = drop - (F.safe || 6);
      if (over <= 0) return;
      const n = cw.hurt(playerCombat, playerCombat.maxHealth * (F.per_m || 0.07) * over, 'fall');
      lastFall = { drop: +drop.toFixed(1), took: n, at: cw.time };
      sound.thump(player.position);
      floatText(player.position, `Fall: ${drop.toFixed(0)} m`, 'note', 2.6);
      handleCombatEvents();
    }
    let lastFall = null;
    function knockedOutCost() {
      const F = CD.fall || {};
      const fee = Math.min(Math.floor(inventory.coins * (F.fee || 0)), (F.fee_cap_per_level || 40) * progress.level);
      if (fee > 0) inventory.coins -= fee;
      const meals = inventory.meals(cw.time).length;
      inventory.buffs.meals = {};
      applyStats();
      return { fee, meals };
    }

    // ---------------------------------------------------------------- round 39: the parry, to see and to press
    // (owner, 2026-12-13: "add the parry too"; combat.js parry()). E, a right click, PARRY on a phone, RB on a pad.
    // A blow about to land on you is shown `cue` s before: a gold star flashes over the foe (or on the arrow coming at
    // you), with a soft ting. While you parry a gold shield shows in front of you; a parry: hit-stop, a ring of light,
    // a clang, "Parried!" (a shot: "Deflected!"), and your next hit says "Riposte!".
    let parryShow = -9;
    function doParry() {
      if (mode !== 'play' || playerCombat.dead || building || travelling) return false;
      // (round 41: the parry the card asks for: time goes on and the blow it was holding is parried)
      if (teach) {
        if (teach.wait !== 'parry') return false;
        const left = teach.left || 0.3;
        endTeach();
        playerCombat.parryReadyAt = 0; playerCombat.stunLeft = 0;
        const ok = cw.parry(playerCombat);
        playerCombat.parryUntil = Math.max(playerCombat.parryUntil || 0, cw.time + left + 0.2);
        return ok;
      }
      return cw.parry(playerCombat);
    }
    let starTex = null;
    function starTexture() {
      if (starTex) return starTex;
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const glow = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      glow.addColorStop(0, 'rgba(255,255,240,1)'); glow.addColorStop(0.25, 'rgba(255,220,140,0.55)'); glow.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
      g.fillStyle = 'rgba(255,250,225,1)';
      g.beginPath();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? 5 : 31; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
      g.closePath(); g.fill();
      starTex = new THREE.CanvasTexture(c);
      return starTex;
    }
    const cueStars = new Map();          // who (or a shot) -> sprite
    const cued = new WeakSet();          // swings already rung for
    function cueStar(key) {
      let sp = cueStars.get(key);
      if (!sp) {
        sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
        sp.renderOrder = 20;
        scene.add(sp);
        cueStars.set(key, sp);
      }
      sp.userData.seen = true;
      return sp;
    }
    // What is about to hit you, and how soon (0..1: 1 = now): a foe's blow, a boss's wedge, bash or charge, a shot.
    function incoming() {
      const P = CD.parry || {}, cue = P.cue || 0.35, out = [], me = playerCombat, p = player.position;
      if (me.dead) return out;
      for (const c of cw.combatants) {
        if (c.dead || c === me || c.hidden || c.state !== 'hostile' || c.isDummy) continue;
        if (Math.hypot(c.ch.position.x - p.x, c.ch.position.z - p.z) > 14) continue;
        const a = c.action, f = c.bossFight;
        if (a && a.type === 'attack' && !a.fired && a.target === me && a.atk && a.atk.kind === 'melee') {
          const left = a.hitAt - a.t;
          if (left <= cue) out.push({ key: c, at: c, k: 1 - Math.max(0, left) / cue, swing: a });
        }
        if (f && f.boss === c && f.move) {
          const m = f.move;
          let left = null;
          if (f.mood === 'cone' && !f.hit) left = f.wind - f.moodT;
          else if (f.mood === 'guard' && f.stage === 'bash' && !f.hit) left = f.bashWind - f.moodT;
          else if (f.mood === 'line' && !f.hit && f.moodT > f.wind) left = Math.max(0, C.edgeDist(c.ch, me.ch) - 0.5) / Math.max(1, m.speed || 12);
          if (left !== null && left <= cue && (f.mood !== 'cone' || Math.hypot(c.ch.position.x - p.x, c.ch.position.z - p.z) < (m.range || 5) + 1.5)) out.push({ key: c, at: c, k: 1 - Math.max(0, left) / cue, swing: f.move });
        }
      }
      for (const s of cw.projectiles) {
        if (!s.owner || s.owner === me || !cw.hostile(s.owner, me) || s.target) continue;
        const to = V.sub(V.make(p.x, p.y + 1, p.z), s.pos), d = V.len(to);
        if (d > 12 || V.dot(to, s.dir) < d * 0.85) continue;
        const left = d / s.speed;
        if (left <= cue) out.push({ key: s, shot: s, k: 1 - left / cue });
      }
      return out;
    }
    let parryArc = null;
    function updateParry38(dt) {
      for (const sp of cueStars.values()) sp.userData.seen = false;
      for (const w of incoming()) {
        const sp = cueStar(w.key);
        if (w.shot) sp.position.set(w.shot.pos.x, w.shot.pos.y, w.shot.pos.z);
        else { const c = w.at; sp.position.set(c.ch.position.x, c.ch.position.y + c.ch.def.capsule_height * 0.92 + ((c.wild && c.wild.lift) || 0), c.ch.position.z); }
        const k = w.k;
        sp.scale.setScalar((w.shot ? 0.55 : 0.7) + 0.6 * k);
        sp.material.rotation = cw.time * 3;
        sp.material.opacity = 0.55 + 0.45 * k;
        if (w.swing && !cued.has(w.swing)) { cued.add(w.swing); sound.cue(); }
        if (w.swing && w.at && w.at.bossFight && !teach) teachParry(w);           // (round 41: time stops: parry it)
      }
      for (const [key, sp] of cueStars) if (!sp.userData.seen) { scene.remove(sp); sp.material.dispose(); cueStars.delete(key); }
      // your shield, while you parry (and a flash when one lands)
      const up = cw.time - parryShow < 0.45, flash = Math.max(0, 1 - (cw.time - (playerCombat.parriedFlash || -9)) / 0.4);
      if ((up || flash > 0) && !parryArc) {
        const geo = new THREE.CylinderGeometry(0.95, 0.95, 1.5, 14, 1, true, -55 * DEG38, 110 * DEG38);
        geo.translate(0, 0.95, 0);
        parryArc = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: srgb([1.0, 0.82, 0.42]), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        parryArc.renderOrder = 6;
        scene.add(parryArc);
      }
      if (parryArc) {
        if (!up && flash <= 0) { scene.remove(parryArc); parryArc.geometry.dispose(); parryArc.material.dispose(); parryArc = null; }
        else {
          const r = playerActor.vis.root.position;
          parryArc.position.set(r.x, r.y, r.z);
          parryArc.rotation.y = player.facingYaw;
          parryArc.material.opacity = Math.max(up ? 0.35 * (1 - (cw.time - parryShow) / 0.45) : 0, 0.9 * flash);
          parryArc.scale.setScalar(1 + 0.25 * flash);
        }
      }
    }
    function onParry(e) {
      if (e.who !== playerCombat) return;
      const from = e.from, at = from ? from.ch.position : player.position;
      playerCombat.parriedFlash = cw.time;
      hitStop = Math.max(hitStop, e.how === 'shot' ? 0.06 : 0.14);
      sound.clang(player.position, 1.5);
      sound.parry();
      const mid = from ? { x: (player.position.x + at.x) / 2, y: player.position.y + 1.1, z: (player.position.z + at.z) / 2 } : { x: player.position.x, y: player.position.y + 1.1, z: player.position.z };
      puff(mid, 'blast', 7, 0.7);
      spawnFx({ type: 'fx', fx: 'ring', at: V.make(player.position.x, player.position.y, player.position.z), radius: 1.8, color: 'blast' });
      if (from) floatText(at, e.how === 'shot' ? 'Deflected!' : 'Parried!', 'crit', from.ch.def.capsule_height + 0.6);
      else floatText(player.position, 'Parried!', 'crit', 2.3);
      if (!playerCombat.parryTaught) { playerCombat.parryTaught = true; }
    }

    // ================================================================ round 40: a world that changes; the disaster
    // (owner, 2026-12-13: "Add a world that chamges visibly ... Lets makr it start in the middle of a disaster like you
    // mentioned"). The sky, the fog and the light turn as the main story darkens and morale falls (brighter as it rises),
    // with ash past the worst (STY.mood, combat_data.json "mood"); rifts tear open across the land as the story goes on
    // and can be closed (world.scars); towns put up barricades while things are bad and banners once their region's
    // chapter is done. A new game opens on the beacon's shoulder as the ground breaks (opening.disaster).
    const MOOD = CD.mood || null;
    const MAIN_IDS = Object.keys(CD.quests).filter((id) => CD.quests[id].main);
    let moodNow = { dread: 0, hope: 0 }, moodShown = { dread: 0, hope: 0 }, moodClock = 0, moodBoost = 0, sunMood = 1, moodOverride = null;
    const SUN_COLOR = sun.color.clone();
    const mainCount = () => MAIN_IDS.filter((id) => questLog.stage(id) === 'done').length;
    function updateMood(dt) {
      if (!MOOD) return;
      if ((moodClock -= dt) <= 0) { moodClock = 1; moodNow = moodOverride || STY.mood(mainCount(), MAIN_IDS.length, story.meter, MOOD); }
      const want = { dread: Math.max(moodNow.dread, moodBoost), hope: moodBoost > 0 ? 0 : moodNow.hope };
      const k = 1 - Math.exp(-dt * (moodBoost > moodShown.dread ? 2.2 : 0.6));
      moodShown.dread += (want.dread - moodShown.dread) * k;
      moodShown.hope += (want.hope - moodShown.hope) * k;
      if (inDenLook || trialLook) { sunMood = 1; ash.visible = false; return; }
      const d = moodShown.dread, h = moodShown.hope, Dk = MOOD.dark, Br = MOOD.bright;
      scene.fog.color.copy(FOG_LAND.color).lerp(new THREE.Color(...Dk.fog), d * 0.85).lerp(new THREE.Color(...Br.fog), h * 0.35);
      scene.fog.far = FOG_LAND.far + (Dk.fog_far - FOG_LAND.far) * d + (Br.fog_far - FOG_LAND.far) * h;
      hemi.color.copy(HEMI_LAND.sky).lerp(srgb(Dk.hemi), d * 0.8).lerp(srgb(Br.hemi), h * 0.35);
      const tint = [0, 1, 2].map((i) => 1 + (Dk.sky[i] - 1) * d + (Br.sky[i] - 1) * h);
      sky.material.color.setRGB(tint[0], tint[1], tint[2]);
      sun.color.copy(SUN_COLOR).lerp(srgb(Dk.sun), d).lerp(srgb(Br.sun), h * 0.5);
      sunMood = 1 + (Dk.sun_k - 1) * d + (Br.sun_k - 1) * h;
      updateAsh(dt, d);
    }
    // ash falling round you past the worst (a cloud of flakes that follows the camera)
    const ASH_N = 420, ASH_BOX = 36;
    const ashGeo = new THREE.BufferGeometry(), ashPos = new Float32Array(ASH_N * 3);
    for (let i = 0; i < ASH_N; i++) { ashPos[i * 3] = (Math.random() - 0.5) * ASH_BOX; ashPos[i * 3 + 1] = Math.random() * 18; ashPos[i * 3 + 2] = (Math.random() - 0.5) * ASH_BOX; }
    ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
    const ash = new THREE.Points(ashGeo, new THREE.PointsMaterial({ color: srgb([0.62, 0.58, 0.6]), size: 0.13, transparent: true, opacity: 0, depthWrite: false }));
    ash.frustumCulled = false; ash.visible = false; scene.add(ash);
    function updateAsh(dt, d) {
      const on = MOOD && d > MOOD.ash;
      ash.visible = on;
      if (!on) return;
      ash.material.opacity = Math.min(0.85, (d - MOOD.ash) / (1 - MOOD.ash) * 1.2);
      const c = camera.position, t = cw.time;
      for (let i = 0; i < ASH_N; i++) {
        let y = ashPos[i * 3 + 1] - dt * (0.6 + (i % 7) * 0.08);
        if (y < 0) y += 18;
        ashPos[i * 3 + 1] = y;
        ashPos[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.25;
      }
      ashGeo.attributes.position.needsUpdate = true;
      ash.position.set(c.x, c.y - 8, c.z);
    }

    // ---------------------------------------------------------------- rift scars
    const SCARS = WD.W.scars || [], SC = CD.scar || null;
    const scarLooks = new Map();          // scar id -> { g, state, rift, crystals, flowers }
    const scarGuards = new Map();         // scar id -> [combatants]
    const scarForce = new Set();          // (checks: open now)
    function scarState(s) {
      if (story.flags.has('scar:' + s.id)) return 'closed';
      if (scarForce.has(s.id)) return 'open';
      const need = s.opens_at - (SC && story.meter < SC.low ? SC.sooner : 0);
      return mainCount() >= need ? 'open' : 'dormant';
    }
    const CRYSTAL_GEO = new THREE.OctahedronGeometry(0.5, 0);
    function buildScar(s, state) {
      const g = new THREE.Group(), y = world.groundY(s.pos[0], s.pos[2]);
      g.position.set(s.pos[0], y, s.pos[2]);
      const open = state === 'open';
      const mat = new THREE.MeshStandardMaterial({ color: srgb(open ? [0.22, 0.1, 0.3] : [0.78, 0.7, 0.9]), emissive: srgb(open ? [0.35, 0.1, 0.55] : [0.12, 0.08, 0.18]),
        roughness: 0.35, metalness: 0.1, flatShading: true });
      for (let k = 0; k < 11; k++) {
        const a = k / 11 * Math.PI * 2 + (k % 3) * 0.2, r = 3.2 + (k % 4) * 0.7, h = open ? 1.1 + (k % 3) * 0.5 : 0.6 + (k % 3) * 0.25;
        const m = new THREE.Mesh(CRYSTAL_GEO, mat);
        m.position.set(Math.cos(a) * r, world.groundY(s.pos[0] + Math.cos(a) * r, s.pos[2] + Math.sin(a) * r) - y + h * 0.3, Math.sin(a) * r);
        m.scale.set(0.45, h, 0.45);
        m.rotation.set((k % 2 ? 0.3 : -0.25), a, (k % 3 - 1) * 0.3);
        m.castShadow = true;
        g.add(m);
      }
      let rift = null;
      if (open) {
        rift = makeRiftProp();
        rift.position.set(0, 2.6, 0); rift.scale.setScalar(1.5);
        g.add(rift);
      } else {
        // closed: the dead ground greening, flowers coming up through it
        const cols = [[0.95, 0.85, 0.35], [0.85, 0.5, 0.9], [1, 1, 1], [0.6, 0.85, 1]];
        for (let k = 0; k < 26; k++) {
          const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 4.2, fx = Math.cos(a) * r, fz = Math.sin(a) * r;
          const f = new THREE.Mesh(CRYSTAL_GEO, new THREE.MeshStandardMaterial({ color: srgb(cols[k % 4]), roughness: 0.8, flatShading: true }));
          f.scale.set(0.16, 0.1, 0.16);
          f.position.set(fx, world.groundY(s.pos[0] + fx, s.pos[2] + fz) - y + 0.22, fz);
          g.add(f);
        }
      }
      g.userData = { state, rift, mat };
      scene.add(g);
      return g;
    }
    function dropScarLook(id) {
      const L = scarLooks.get(id);
      if (!L) return;
      scene.remove(L);
      const geos = new Set(), mats = new Set();
      L.traverse((o) => { if (o.geometry && o.geometry !== CRYSTAL_GEO) geos.add(o.geometry); if (o.material) mats.add(o.material); });
      geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose());
      scarLooks.delete(id);
    }
    let scarClock = 0;
    function updateScars(dt) {
      if (!SC || !frontier || den.active || trial) return;
      const p = player.position;
      for (const L of scarLooks.values()) if (L.userData.rift && L.visible) L.userData.rift.userData.tick(dt);
      if ((scarClock -= dt) > 0) return;
      scarClock = 0.5;
      for (const s of SCARS) {
        const st = scarState(s), d = Math.hypot(s.pos[0] - p.x, s.pos[2] - p.z);
        if (st === 'open' && !story.flags.has('scar_seen:' + s.id)) {
          story.flags.add('scar_seen:' + s.id);
          const a = WD.AREAS.find((x) => x.id === s.area);
          toast(SC.say.open.replace('{area}', a ? a.name : 'the land'));
          narrate('rift_open');                                // (round 41)
          sound.tremor();
          logEvent('scar', `${s.id} open`);
        }
        const L = scarLooks.get(s.id);
        if (st === 'dormant' || d > 260) { if (L) dropScarLook(s.id); continue; }
        if (!L || L.userData.state !== st) { dropScarLook(s.id); scarLooks.set(s.id, buildScar(s, st)); }
        if (st !== 'open') continue;
        // its guards come out as you come near; when the last falls, it folds shut
        let gs = scarGuards.get(s.id);
        if (!gs && d < SC.near) {
          const set = SC.guards[s.level > 30 ? 1 : 0];
          gs = set.map((id, k) => {
            const a = k / set.length * Math.PI * 2 + 0.4, x = s.pos[0] + Math.cos(a) * 3.5, z = s.pos[2] + Math.sin(a) * 3.5;
            const c = cw.spawn(id, [x, world.groundY(x, z) + 0.05, z], { yaw: Math.atan2(p.x - x, p.z - z), leash: 40, despawn: true, level: s.level });
            c.scar = s.id;
            return c;
          });
          if (gs[0]) C.makeElite(gs[0]);
          scarGuards.set(s.id, gs);
          toast(SC.say.near);
          handleCombatEvents();
        }
        if (gs && gs.every((c) => c.dead || cw.combatants.indexOf(c) < 0)) {
          scarGuards.delete(s.id);
          if (gs.some((c) => c.dead) && d < 45) closeScar(s);
        }
      }
    }
    function closeScar(s) {
      story.flags.add('scar:' + s.id);
      const L = scarLooks.get(s.id), at = { x: s.pos[0], y: world.groundY(s.pos[0], s.pos[2]) + 2.4, z: s.pos[2] };
      puff(at, 'shadow', 16, 2.2); puff(at, 'blast', 8, 1.4);
      sound.tremor(); sound.quest(true);
      const coins = SC.reward.coins[0] + SC.reward.coins[1] * s.level;
      inventory.coins += coins;
      const xp = Math.round(SC.reward.xp * (PR.Progress.xpFor({ id: 'riftsworn_brute', level: s.level, profile: CD.enemies.riftsworn_brute }) || 0));
      if (xp && !progress.atCap()) { progress.gain(xp); afterProgress(); }
      afterInventory();
      toast(`${SC.say.closed} (+${coins} coins${xp ? `, +${xp} XP` : ''})`);
      narrate('rift_closed');                                  // (round 41)
      logEvent('scar', `${s.id} closed`);
      if (L) dropScarLook(s.id);
      saveGame();
    }

    // ---------------------------------------------------------------- towns: barricades while it is bad, banners after
    const TOWNS40 = WD.PLACES.filter((p) => p.kind === 'town');
    const townLooks = new Map();          // town id -> group
    const townSaid = new Set();
    const BANNER = { dig_country: [0.72, 0.52, 0.22], hollow_vale: [0.3, 0.6, 0.4], reedmere: [0.28, 0.52, 0.6], drowned_coast: [0.2, 0.36, 0.7],
      thornwood: [0.4, 0.5, 0.25], bellkite_crags: [0.55, 0.6, 0.75], greyspine: [0.5, 0.5, 0.55], ochre_wastes: [0.8, 0.45, 0.2],
      the_greening: [0.35, 0.7, 0.35], sunken_sands: [0.85, 0.7, 0.35], ashen_marches: [0.6, 0.25, 0.2], shattered_reach: [0.45, 0.35, 0.65] };
    function townState(t) {
      if (story.flags.has('chapter:' + t.area)) return 'saved';
      return moodShown.dread > 0.22 || mainCount() >= 6 ? 'threat' : 'plain';
    }
    const POLE_GEO = new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), LOG_GEO = new THREE.CylinderGeometry(0.13, 0.15, 2.6, 6);
    function buildTown(t, state) {
      const g = new THREE.Group();
      const ring = (k, n, r) => { const a = k / n * Math.PI * 2 + 0.3, x = t.pos[0] + Math.cos(a) * r, z = t.pos[1] + Math.sin(a) * r; return [x, world.groundY(x, z), z, a]; };
      const okAt = (x, z) => frontier.waterAt(x, z) === null && !world.nearbyBlocks(x, z, 1.2).some((b) => b.sphereHit(V.make(x, world.groundY(x, z) + 1, z), 0.6));
      if (state === 'saved') {
        const col = srgb(BANNER[t.area] || [0.7, 0.5, 0.3]);
        const wood = new THREE.MeshStandardMaterial({ color: srgb([0.42, 0.3, 0.18]), roughness: 0.8 });
        const cloth = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, side: THREE.DoubleSide });
        const tops = [];
        const n = 8;
        for (let k = 0; k < n; k++) {
          const [x, y, z, a] = ring(k, n, (t.r || 18) + 1.5);
          if (!okAt(x, z)) continue;
          const pole = new THREE.Mesh(POLE_GEO, wood); pole.position.set(x, y + 2.1, z); pole.castShadow = true; g.add(pole);
          const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.7), cloth); flag.position.set(x + Math.cos(a + Math.PI / 2) * 0.5, y + 3.1, z + Math.sin(a + Math.PI / 2) * 0.5);
          flag.rotation.y = -a; g.add(flag);
          tops.push(new THREE.Vector3(x, y + 4.1, z));
        }
        // lanterns strung between the poles
        const lamp = new THREE.SpriteMaterial({ map: puffTexture(), color: srgb([1.0, 0.78, 0.42]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        for (let k = 0; k + 1 < tops.length; k++) {
          const a = tops[k], b = tops[k + 1];
          if (a.distanceTo(b) > 22) continue;
          const pts = [];
          for (let j = 0; j <= 8; j++) { const f = j / 8; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f - Math.sin(f * Math.PI) * 0.9, a.z + (b.z - a.z) * f)); }
          g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: srgb([0.25, 0.2, 0.14]) })));
          for (let j = 1; j < 8; j += 2) { const sp = new THREE.Sprite(lamp); sp.position.copy(pts[j]); sp.scale.setScalar(0.55); g.add(sp); }
        }
      } else if (state === 'threat') {
        const wood = new THREE.MeshStandardMaterial({ color: srgb([0.36, 0.26, 0.17]), roughness: 0.9, flatShading: true });
        for (let k = 0; k < 6; k++) {
          const [x, y, z, a] = ring(k, 6, (t.r || 18) + 3.5);
          if (!okAt(x, z)) continue;
          // a barricade: crossed stakes
          for (const tilt of [0.75, -0.75]) {
            const m = new THREE.Mesh(LOG_GEO, wood);
            m.position.set(x, y + 0.75, z);
            m.rotation.set(0, -a + Math.PI / 2, tilt);
            m.castShadow = true;
            g.add(m);
          }
          const bar = new THREE.Mesh(LOG_GEO, wood); bar.position.set(x, y + 0.7, z); bar.rotation.set(0, -a, Math.PI / 2); g.add(bar);
        }
        // smoke rising from somewhere in the town
        const smoke = new THREE.SpriteMaterial({ map: puffTexture(), color: srgb([0.3, 0.29, 0.3]), transparent: true, opacity: 0.5, depthWrite: false });
        for (let k = 0; k < 2; k++) {
          const [x, y, z] = ring(k * 3 + 1, 6, (t.r || 18) * 0.5);
          for (let j = 0; j < 6; j++) { const sp = new THREE.Sprite(smoke.clone()); sp.position.set(x, y + 3 + j * 2.4, z); sp.scale.setScalar(2.4 + j * 0.9); sp.userData.smoke = { x, y, j }; g.add(sp); }
        }
      }
      g.userData = { state };
      scene.add(g);
      return g;
    }
    function dropTown(id) {
      const g = townLooks.get(id);
      if (!g) return;
      scene.remove(g);
      const geos = new Set(), mats = new Set();
      g.traverse((o) => { if (o.geometry && o.geometry !== POLE_GEO && o.geometry !== LOG_GEO) geos.add(o.geometry); if (o.material) mats.add(o.material); });
      geos.forEach((x) => x.dispose()); mats.forEach((x) => { if (x.map !== puffTex || x.isSpriteMaterial) x.dispose(); });
      townLooks.delete(id);
    }
    let townClock = 0;
    function updateTowns(dt) {
      if (!frontier || den.active || trial) return;
      const p = player.position, t0 = cw.time;
      for (const g of townLooks.values()) {
        if (g.userData.state !== 'threat') continue;
        for (const sp of g.children) { const S2 = sp.userData.smoke; if (!S2) continue; const f = ((t0 * 0.25 + S2.j / 6) % 1); sp.position.y = S2.y + 3 + f * 14; sp.material.opacity = 0.45 * (1 - f); sp.scale.setScalar(2.2 + f * 6); }
      }
      if ((townClock -= dt) > 0) return;
      townClock = 1;
      for (const t of TOWNS40) {
        const d = Math.hypot(t.pos[0] - p.x, t.pos[1] - p.z), st = townState(t), g = townLooks.get(t.id);
        if (d > 230 || st === 'plain') { if (g) dropTown(t.id); continue; }
        if (!g || g.userData.state !== st) {
          dropTown(t.id); townLooks.set(t.id, buildTown(t, st));
          if (st === 'saved' && g && !townSaid.has(t.id)) { townSaid.add(t.id); toast(`${t.name} celebrates: banners go up for what you did here.`); narrate('town_saved'); }
        }
      }
    }

    // ---------------------------------------------------------------- the disaster: a new game on the beacon's shoulder
    // (CD.opening.disaster; content/r40.js). calm: the wagon, Oswin and Lissa, the quiet; quake: the ground heaves, rocks
    // come down (rings to get out of), the wagon goes over the edge; tear: the rift opens; hounds: rift-touched
    // thornhounds; boss: the Riftborn (a world boss of its own); closed: the rift folds shut, the beacon is the first quest.
    var disasterOn = !LAB;                  // (the Lab's checks start as before, unless `disaster40` turns it on)
    var dis = null;
    const DIS = CD.opening && CD.opening.disaster;
    function startDisaster() {
      const O = DIS;
      dropDisaster();
      dis = { stage: 'card', t: 0, rocks: [], hounds: [], props: [], people: [], rift: null, nextRock: 0, said: new Set(), wagon: null, broken: false, helpers: [], wave: 0, foes: [], rest: 0, barkAt: 0, row: '' };
      peopleTimer = 0; updatePeople(0);        // (the Oswin and Lissa who stand there afterwards are not there yet)
      teleport(O.start, O.yaw);
      cw.respawnPoint = V.make(...O.start);
      const wagon = new THREE.Mesh(roadGeo('wagon'), envMaterial);
      wagon.position.set(O.wagon.at[0], O.wagon.at[1], O.wagon.at[2]); wagon.rotation.y = O.wagon.yaw; wagon.castShadow = true;
      scene.add(wagon); dis.props.push(wagon); dis.wagon = wagon;
      dis.people.push(eventPerson('event_o40_oswin', 'human_male', O.oswin, O.wagon.yaw, { chest: 'leather', boots: 'leather' }));
      dis.people.push(eventPerson('event_o40_lissa', 'human_female', O.lissa, O.wagon.yaw + 2.4, { chest: 'cloth', boots: 'leather' }));
      const mine = dis;
      showOpening(O, () => { if (dis === mine) { dis.stage = 'calm'; dis.t = 0; } });
    }
    const disSay = (k, line) => { if (dis.said.has(k)) return; dis.said.add(k); toast(line || DIS.say[k], k === 'hounds'); };
    function updateDisaster(dt) {
      if (!dis || dis.stage === 'card' || dis.stage === 'done') return;
      const O = DIS, p = player.position;
      dis.t += dt;
      if (dis.rift) dis.rift.userData.tick(dt);
      if (dis.stage === 'calm' && dis.t > O.calm) { dis.stage = 'quake'; dis.t = 0; tremorAmp = 0.42; tremorLeft = O.quake.time + 1; sound.tremor(); disSay('quake'); narrate('quake'); }
      if (dis.stage === 'quake') {
        tremorLeft = Math.max(tremorLeft, 0.6);
        const Q = O.quake;
        if (dis.t >= dis.nextRock && dis.rocks.length < Q.rocks * 2) {
          dis.nextRock = dis.t + Q.every;
          const a = Math.random() * Math.PI * 2, r = dis.rocks.length % 3 === 0 ? 0.3 : 1.5 + Math.random() * 3;
          const at = V.make(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
          at.y = world.groundY(at.x, at.z);
          dis.rocks.push({ at, due: dis.t + Q.windup });
          cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(at), radius: Q.radius, time: Q.windup, who: null });
          cw.events.push({ type: 'fx', fx: 'fall', at: V.copy(at), color: 'rocks', time: Q.windup });
          handleCombatEvents();
          if (dis.rocks.length === 1) teachDodge({ at, radius: Q.radius });       // (round 41: time stops: get out of the ring)
        }
        for (const r of dis.rocks) {
          if (r.done || dis.t < r.due) continue;
          r.done = true;
          spawnFx({ type: 'fx', fx: 'ring', at: r.at, radius: Q.radius, color: 'stone' });
          puff({ x: r.at.x, y: r.at.y, z: r.at.z }, 'stone', 5, 1.2);
          sound.thump(r.at);
          if (r.wagon) breakWagon();
          if (Math.hypot(p.x - r.at.x, p.z - r.at.z) < Q.radius + 0.3) { cw.hurt(playerCombat, playerCombat.maxHealth * Q.hurt, 'rock'); floatText(p, 'Rockfall', 'note', 2.4); handleCombatEvents(); }
        }
        // (round 44, owner: "break the cariage not destroy it") a boulder comes down on the wagon: it breaks where it stands
        if (dis.t > 3.4 && !dis.boulder) {
          const w = O.wagon.at, at = V.make(w[0], world.groundY(w[0], w[2]), w[2]);
          dis.boulder = true;
          dis.rocks.push({ at, due: dis.t + 1.4, wagon: true });
          cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(at), radius: Q.radius, time: 1.4, who: null }, { type: 'fx', fx: 'fall', at: V.copy(at), color: 'rocks', time: 1.4 });
          handleCombatEvents();
        }
        if (dis.t > O.quake.time) { dis.stage = 'tear'; dis.t = 0; }
      }
      if (dis.stage === 'tear') {
        if (!dis.rift) {
          const r = O.rift;
          dis.rift = makeRiftProp();
          dis.rift.position.set(r[0], r[1] + 3.0, r[2]); dis.rift.scale.setScalar(0.05);
          scene.add(dis.rift); dis.props.push(dis.rift);
          moodBoost = MOOD ? MOOD.rift : 0;
          sound.tremor(); sound.whoosh({ x: r[0], z: r[2] });
          puff({ x: r[0], y: r[1] + 2, z: r[2] }, 'shadow', 18, 2.6);
          disSay('tear');
          armFriends();
        }
        dis.rift.scale.setScalar(Math.min(1.8, 0.05 + dis.t * 1.2));
        if (dis.t > 2.6) { dis.stage = 'hounds'; dis.t = 0; spawnWave(0); disSay('hounds', touchMode ? DIS.say.hounds_touch || DIS.say.hounds : DIS.say.hounds); }
      }
      if (dis.stage === 'hounds') {
        updateWaves(dt);
      }
      // ('boss': the world boss is out (worldBosses.allow) until it falls: disasterBossDown)
      // (round 41: it comes for you wherever you stand on the shoulder, not only inside its ring)
      if (dis.stage === 'boss') {
        const sp = worldBosses.at(DIS.boss), c = sp && sp.fight && sp.fight.boss;
        if (playerCombat.dead) for (const h of dis.helpers) if (h.dead || h.health < h.maxHealth) cw.helperUp(h);
        if (c && !c.dead && c.state !== 'hostile' && Math.hypot(c.ch.position.x - p.x, c.ch.position.z - p.z) < 30 && !playerCombat.dead) c.engage(playerCombat);
      }
      if (dis.stage === 'closed') {
        if (dis.rift) {
          const k = Math.max(0, 1 - dis.t / 1.4);
          dis.rift.scale.setScalar(1.8 * k);
          if (k <= 0) { scene.remove(dis.rift); dis.rift = null; puff({ x: O.rift[0], y: O.rift[1] + 2.5, z: O.rift[2] }, 'blast', 12, 1.8); }
        }
        if (dis.t > 3.2) {
          disSay('beacon');
          dis.stage = 'done';
          story.flags.add('disaster:done');
          standDown();
          for (const o of dis.props) scene.remove(o);
          renderTracker();
          // (round 44) and Oswin himself asks you to light the beacon
          const mine = dis;
          setTimeout(() => lootLesson(mine, () => {
            mine.asked = true;
            if (dis !== mine || dialogGiver || teach || mode !== 'play' || playerCombat.dead || questLog.stage(CD.opening.first) !== 'offered') return;
            if (questActors[CD.opening.giver]) callOver(CD.opening.giver, CD.opening.first);
          }), 1400);
          saveGame();
        }
      }
    }
    // ---- round 44 (owner, 2026-12-23: "you have to defend them from the waves from the portal. they help you in the fight
    // each does 20% of your damage"): Oswin and Lissa beside you (combat.js addHelper), three waves (CD.opening.disaster.waves)
    const friendActor = (k) => areaPeople.get('event_o40_' + k);
    function breakWagon() {
      if (dis.broken) return;
      dis.broken = true;
      scene.remove(dis.wagon);
      wagonTimer = 0; updateWagon(0);
      disSay('wagon');
      const w = DIS.wagon.at;
      sound.smash(); sound.bellow({ x: w[0], y: w[1], z: w[2] });
      for (let k = 0; k < 3; k++) puff({ x: w[0] + (k - 1) * 0.8, y: w[1] + 0.8, z: w[2] + (k - 1) }, k === 1 ? 'stone' : 'sand', 9, 2.2);
      shake = Math.max(shake, 0.3);
      for (const h of DIS.helpers) {
        const a = friendActor(h.id);
        if (a) a.ch.applyKnockback(V.norm(V.make(a.ch.position.x - w[0], 0, a.ch.position.z - w[2])), 1.6);
      }
    }
    function armFriends() {
      for (const h of DIS.helpers) {
        const a = friendActor(h.id);
        if (!a || a.combatant) continue;
        a.combatant = cw.addHelper(a.ch, Object.assign({ face: [DIS.rift[0], DIS.rift[2]] }, h));
        setWeaponVisual(a.vis, h.weapon);
        dis.helpers.push(a.combatant);
      }
    }
    // they are ordinary people again, where they stand: the ones who give you the opening's quests take their places
    function standDown() {
      const at = {};
      for (const h of DIS.helpers) {
        const a = friendActor(h.id);
        if (!a) continue;
        at[h.id] = [V.copy(a.ch.position), a.ch.facingYaw];
        if (a.combatant) { cw.dismiss(a.combatant); a.combatant = null; dropPlate(a); }
        removePerson('event_o40_' + h.id);
      }
      dis.people = []; dis.helpers = [];
      peopleTimer = 0; updatePeople(0);
      for (const [k, id] of [['oswin', CD.opening.giver], ['lissa', 'o44_lissa']]) {
        const a = areaPeople.get(id);
        if (a && at[k]) { a.ch.position = V.copy(at[k][0]); a.ch.facingYaw = at[k][1]; a.prev = V.copy(at[k][0]); }
      }
    }
    // (another game is loaded, or a new one begun, in the middle of it)
    function dropDisaster() {
      // (round 46: the last game's Riftborn came along into a new one)
      worldBosses.drop();
      bossActive = null;
      if (!dis) { handleCombatEvents(); return; }
      if (dis.stage === 'card') $('opening').hidden = true;
      for (const c of dis.hounds) if (cw.combatants.indexOf(c) >= 0) cw.remove(c);
      if (dis.stage !== 'done') { dis.stage = 'done'; standDown(); }
      for (const o of dis.props) scene.remove(o);
      moodBoost = 0;
      dis = null;
      handleCombatEvents();
    }
    function spawnWave(n) {
      const O = DIS, V0 = O.wave, r = O.rift, list = O.waves[n];
      dis.wave = n; dis.foes = []; dis.rest = 0;
      list.forEach(([species, whom], k) => {
        const a = k / list.length * Math.PI * 2, x = r[0] + Math.cos(a) * 2.2, z = r[2] + Math.sin(a) * 2.2;
        const friend = dis.helpers.find((h) => h.helper.id === whom && !h.dead);
        const pocket = { level: V0.level, members: [], species, pos: [r[0], r[1], r[2]], r: 10, packState: { alert: true, dart: null, dartUntil: 0 } };
        const c = wilds.summon(pocket, species, [x, 0, z], friend || playerCombat);
        c.struck = true; c.riftTouched = true; c.name = V0.names[species] || c.name; c.task = true;
        dis.foes.push(c); dis.hounds.push(c);
        puff({ x, y: c.ch.position.y + 0.8, z }, 'shadow', 6, 1.4);
      });
      sound.whoosh({ x: r[0], z: r[2] });
      if (n > 0) toast(O.say.wave.replace('{n}', n + 1).replace('{of}', O.waves.length), true);
      dis.barkAt = cw.time + 1.5;
      handleCombatEvents();
    }
    // the same wave again after a breath (you fell, or both of them did)
    function againWave() {
      for (const c of dis.foes) if (cw.combatants.indexOf(c) >= 0) cw.remove(c);
      dis.foes = [];
      for (const h of dis.helpers) cw.helperUp(h);
      dis.rest = DIS.wave.pause; dis.next = dis.wave;
      handleCombatEvents();
    }
    function updateWaves(dt) {
      const W0 = DIS.wave, me = playerCombat, p = player.position;
      if (me.dead) { if (dis.foes.length) againWave(); return; }
      if (dis.rest > 0) { dis.rest -= dt; if (dis.rest <= 0) spawnWave(dis.next); }
      else {
        const alive = dis.foes.filter((c) => !c.dead && cw.combatants.indexOf(c) >= 0);
        if (!alive.length) {
          for (const h of dis.helpers) if (h.dead || h.health < h.maxHealth) cw.helperUp(h);
          if (dis.wave + 1 >= DIS.waves.length) { dis.stage = 'boss'; dis.t = 0; disSay('boss'); dis.foes = []; handleCombatEvents(); disasterRow(); return; }
          dis.rest = W0.pause; dis.next = dis.wave + 1;
          toast(DIS.say.breath);
          handleCombatEvents();
        } else {
          cw.findFight(alive, [me, ...dis.helpers]);
          for (const c of alive) c.struck = true;
          const down = dis.helpers.filter((h) => h.dead);
          if (down.length && down.length === dis.helpers.length) { toast(DIS.say.both); againWave(); }
          else for (const h of down) {
            const near = Math.hypot(h.ch.position.x - p.x, h.ch.position.z - p.z) < W0.help_reach;
            h.helpT = near ? (h.helpT || 0) + dt : 0;
            if (h.helpT >= W0.help) { h.helpT = 0; cw.helperUp(h, W0.help_share); toast(DIS.say.up.replace('{name}', h.name)); handleCombatEvents(); }
          }
        }
      }
      if (cw.time > (dis.barkAt || 0)) {
        dis.barkAt = cw.time + 6 + Math.random() * 4;
        const up = dis.helpers.filter((h) => !h.dead && h.engaged), h = up[Math.floor(Math.random() * up.length)];
        if (h) { const L = DIS.barks[h.helper.id]; bubble(h, L[Math.floor(Math.random() * L.length)], h.name, 2.4); }
      }
      disasterRow();
    }
    // the row at the top of your quests: which wave, and how they are doing
    function disasterRow() {
      const r = dis && dis.stage === 'hounds' ? `Wave ${dis.wave + 1} of ${DIS.waves.length}` +
        dis.helpers.map((h) => ` \u00b7 ${h.name} ${h.dead ? 'down' : Math.max(5, Math.ceil(h.health / h.maxHealth * 20) * 5) + '%'}`).join('') : '';
      if (dis && r !== dis.row) { dis.row = r; renderTracker(); }
    }
    // The broken wagon on the shoulder: there from the moment it breaks, and for good (not in the intro, whose wagon is whole).
    let wagonTimer = 0, wagonLook = null, wagonBlock = null;
    function updateWagon(dt) {
      if (!DIS || (wagonTimer -= dt) > 0) return;
      wagonTimer = 0.5;
      const w = DIS.wagon, B0 = w.broken, near = Math.hypot(player.position.x - w.at[0], player.position.z - w.at[2]) < 230;
      const want = near && !den.active && mode !== 'intro' && !(dis && dis.stage !== 'done' && !dis.broken);
      if (want && !wagonLook) {
        wagonLook = new THREE.Group();
        const body = new THREE.Mesh(roadGeo('wagon_broken'), envMaterial), bits = new THREE.Mesh(roadGeo('wagon_bits'), envMaterial);
        // (down on the corner nearest you, across the line between the two wheels next to it)
        body.setRotationFromAxisAngle(new THREE.Vector3(0.691, 0, -0.723), -B0.tilt);
        body.castShadow = bits.castShadow = true;
        wagonLook.add(body, bits);
        wagonLook.position.set(w.at[0], world.groundY(w.at[0], w.at[2]), w.at[2]); wagonLook.rotation.y = w.yaw;
        scene.add(wagonLook);
        wagonBlock = world.addBlock({ pos: [w.at[0], wagonLook.position.y + B0.block[1] / 2, w.at[2]], size: B0.block, rot: [0, w.yaw / S.DEG, 0], cam: false });
      } else if (!want && wagonLook) {
        scene.remove(wagonLook); wagonLook = null;
        world.removeBlock(wagonBlock); wagonBlock = null;
      }
    }
    function disasterBossDown() {
      if (!dis || dis.stage === 'done') return;
      dis.stage = 'closed'; dis.t = 0;
      moodBoost = 0;
      disSay('closed');
      narrate('riftborn');                           // (round 41)
      story.flags.add('scar:o40_opening');
    }
    // rift-touched creatures: a violet glow on them
    const auras = new Map();
    function updateAuras() {
      for (const [c, sp] of auras) if (c.dead || cw.combatants.indexOf(c) < 0) { scene.remove(sp); sp.material.dispose(); auras.delete(c); }
      if (!dis || !dis.hounds.length) return;
      for (const c of dis.hounds) {
        if (c.dead) continue;
        let sp = auras.get(c);
        if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: srgb([0.7, 0.35, 1.0]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(sp); auras.set(c, sp); }
        sp.position.set(c.ch.position.x, c.ch.position.y + c.ch.def.capsule_height * 0.55, c.ch.position.z);
        sp.scale.setScalar(c.ch.def.capsule_height * 1.6 * (0.85 + 0.15 * Math.sin(cw.time * 6)));
        sp.material.opacity = 0.55;
      }
    }

    // ================================================================ round 41: time stops to teach; the intro; the
    // narrator; more sound (owner, 2026-12-14: "I want to make a video intro similar to darkest dungeon. also the
    // starting event boss is hard to beat for a complete new player without a tutorial. so first attack from the boss,
    // freeze time and tel user to use parry because damage. same way when a new thing unlocks freze time and show that.
    // would be good everything to be grayscale except wht you need to do. ... add some more sound design throughout")

    // ---- teach moments. The world stops (frameBody takes no steps), everything goes grey but the holes (spotlights on
    // what you need: a foe, a ring on the ground, a button), a card says what to do; it goes on when you do it (parry;
    // move or dash) or press Got it. Each once a save (flag teach:<id>). The Lab's checks have them off (`teach41`).
    var teachOn = !LAB;
    let teach = null;
    const teachQueue = [];
    const TEACH = CD.teach || {};
    const teachWrap = $('teach-wrap'), teachGrey = $('teach'), teachRingsEl = $('teach-rings'), teachCard = $('teach-card');
    const teachRings = [];
    const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'Space']);
    const teachSeen = (id) => story.flags.has('teach:' + id);
    const fillIn = (str, vars) => String(str || '').replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
    const escHtml = (str) => String(str).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const kbdHtml = (str) => escHtml(str).replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>');
    function startTeach(t) {
      if (!t.force && (!teachOn || mode !== 'play' || playerCombat.dead || travelling)) return false;
      if (t.id && teachSeen(t.id) && !t.force) return false;
      if (teach) { if (!teachQueue.some((q) => q.id === t.id)) teachQueue.push(t); return true; }
      if (t.id) story.flags.add('teach:' + t.id);
      teach = Object.assign({ t: 0, keys0: new Set([...input.keys].filter((k) => MOVE_KEYS.has(k))), maskKey: '' }, t);
      input.dashQueued = false; input.jumpQueued = false;
      const spec = TEACH[t.kind || t.id] || {};
      if (t.card) {
        teachCard.hidden = true;
        t.card.hidden = false; t.card.classList.add('held');
      } else {
        $('teach-title').textContent = fillIn(t.title || spec.title, t.vars);
        $('teach-text').textContent = fillIn(t.text || spec.text, t.vars);
        $('teach-how').innerHTML = kbdHtml(fillIn(t.how || (touchMode ? spec.touch : spec.desk) || '', t.vars));
        const skips = teach.wait === 'bag' || teach.wait === 'wear';           // (round 46: a way out, for anyone who is stuck)
        $('teach-ok').hidden = teach.wait !== 'ok' && !skips;
        $('teach-ok').textContent = skips ? 'Later' : 'Got it';
        teachCard.classList.toggle('low', teach.wait === 'bag'); app.classList.toggle('teach-bag', teach.wait === 'wear');
        teachCard.hidden = false;
        teachCard.style.animation = 'none'; void teachCard.offsetWidth; teachCard.style.animation = '';
      }
      teachWrap.hidden = false;
      app.classList.add('teaching');
      if (teach.wait === 'ok' || teach.wait === 'bag' || teach.wait === 'wear') freeMouse();
      sound.freeze();
      logEvent('teach', `${t.id || 'moment'} (${teach.wait})`);
      updateTeach(0);
      return true;
    }
    function endTeach() {
      if (!teach) return;
      const t = teach;
      teach = null;
      teachWrap.hidden = true; teachCard.hidden = true;
      for (const r of teachRings) r.hidden = true;
      app.classList.remove('teaching', 'teach-bag');
      if (t.card) { t.card.classList.remove('held'); t.card.hidden = true; }
      sound.unfreeze();
      const spec = TEACH[t.kind || t.id] || {};
      if (spec.after && !t.card && !t.skipped) toast(fillIn(spec.after, t.vars));
      if (t.after) t.after(!!t.skipped);
      if (teachQueue.length) { const n = teachQueue.shift(); setTimeout(() => { if (!startTeach(n) && n.after) n.after(); }, 300); }
    }
    $('teach-ok').addEventListener('click', (e) => { e.currentTarget.blur(); if (teach && (teach.wait === 'bag' || teach.wait === 'wear')) { teach.skipped = true; endTeach(); } else if (teach && teach.wait === 'ok') endTeach(); });
    $('unlock-ok').addEventListener('click', (e) => { e.currentTarget.blur(); if (teach && teach.wait === 'ok') endTeach(); });
    // (a tap on the card does what it asks, for anyone who cannot find the button)
    teachCard.addEventListener('pointerdown', (e) => {
      if (!teach || e.target.closest('button')) return;
      if (teach.wait === 'parry') doParry(); else if (teach.wait === 'move') endTeach();
    });
    // where a hole is on the screen: a thing on the screen (a selector), a point with a size (a foe), a ring on the ground
    const _tv = new THREE.Vector3(), _tq = new THREE.Vector3();
    function teachScreen(x, y, z) { _tv.set(x, y, z).project(camera); return _tv.z < 1 ? { x: (_tv.x + 1) / 2 * app.clientWidth, y: (1 - _tv.y) / 2 * app.clientHeight } : null; }
    function teachHoles() {
      const holes = [], A = app.getBoundingClientRect();
      for (const h of teach.holes || []) {
        if (h.el) {
          for (const el of document.querySelectorAll(h.el)) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            holes.push({ x: r.left - A.left + r.width / 2, y: r.top - A.top + r.height / 2, rx: r.width / 2 + 16, ry: r.height / 2 + 16, ui: true });
          }
          continue;
        }
        const p = typeof h.at === 'function' ? h.at() : h.at;
        if (!p) continue;
        if (h.ground) {           // a ring on the ground: the box round four points on its edge
          const pts = [[h.r, 0], [-h.r, 0], [0, h.r], [0, -h.r]].map(([dx, dz]) => teachScreen(p.x + dx, p.y + 0.1, p.z + dz)).filter(Boolean);
          if (pts.length < 4) continue;
          const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
          holes.push({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, rx: Math.max(46, (Math.max(...xs) - Math.min(...xs)) / 2 + 18), ry: Math.max(34, (Math.max(...ys) - Math.min(...ys)) / 2 + 18) });
        } else {
          const c = teachScreen(p.x, p.y, p.z);
          if (!c) continue;
          _tq.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(h.r);
          const e = teachScreen(p.x + _tq.x, p.y + _tq.y, p.z + _tq.z);
          const r = e ? Math.max(50, Math.hypot(e.x - c.x, e.y - c.y)) : 60;
          holes.push({ x: c.x, y: c.y, rx: r, ry: r * 1.15 });
        }
      }
      return holes;
    }
    function updateTeach(dt) {
      if (!teach) return;
      teach.t += dt;
      const holes = teachHoles();
      const key = holes.map((h) => `${h.x | 0},${h.y | 0},${h.rx | 0},${h.ry | 0}`).join(';');
      if (key !== teach.maskKey) {
        teach.maskKey = key;
        const m = holes.length ? holes.map((h) => `radial-gradient(${h.rx.toFixed(0)}px ${h.ry.toFixed(0)}px at ${h.x.toFixed(0)}px ${h.y.toFixed(0)}px, transparent 80%, #000 100%)`).join(', ') : 'linear-gradient(#000, #000)';
        teachGrey.style.webkitMaskImage = m; teachGrey.style.maskImage = m;
        holes.forEach((h, i) => {
          let r = teachRings[i];
          if (!r) { r = document.createElement('div'); r.className = 'teach-ring'; teachRingsEl.appendChild(r); teachRings.push(r); }
          r.hidden = false;
          Object.assign(r.style, { left: (h.x - h.rx * 0.86) + 'px', top: (h.y - h.ry * 0.86) + 'px', width: (h.rx * 1.72) + 'px', height: (h.ry * 1.72) + 'px' });
          r.classList.toggle('ui', !!h.ui);
        });
        for (let i = holes.length; i < teachRings.length; i++) teachRings[i].hidden = true;
      }
      // (round 46: the bag open; the thing in your hand)
      if (teach.wait === 'bag' && !bagEl.hidden) { endTeach(); return; }
      if (teach.wait === 'wear') {
        if (inventory.worn('weapon') === teach.item || !inventory.bag.includes(teach.item)) { endTeach(); return; }
        if (bagEl.hidden) { teach.skipped = true; endTeach(); return; }              // (closed it: later, then)
      }
      // move: a fresh press of a way to go (or dash, or jump), the stick, the pad
      if (teach.wait === 'move' && teach.t > 0.3) {
        for (const k of [...teach.keys0]) if (!input.keys.has(k)) teach.keys0.delete(k);
        const fresh = [...input.keys].some((k) => MOVE_KEYS.has(k) && !teach.keys0.has(k));
        const tm = input.touchMove || { x: 0, y: 0 }, pm = input.padMove || { x: 0, y: 0 };
        if (fresh || Math.hypot(tm.x, tm.y) > 0.35 || Math.hypot(pm.x, pm.y) > 0.35 || input.dashQueued || input.jumpQueued) endTeach();
      }
    }
    // the keyboard while time stands still: only what the card asks for
    function teachKey(e) {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (teach.wait === 'ok' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape' || e.code === 'NumpadEnter')) { endTeach(); return; }
      if (teach.wait === 'parry' && e.code === 'KeyE') { doParry(); return; }
      if (teach.wait === 'bag' && e.code === 'KeyI') { openPanel('bag'); return; }
      if ((teach.wait === 'bag' || teach.wait === 'wear') && e.code === 'Escape') { teach.skipped = true; endTeach(); return; }
      if (teach.wait === 'move' && MOVE_KEYS.has(e.code)) {
        input.keys.add(e.code);
        if (e.code === 'KeyQ') input.dashQueued = true;
        if (e.code === 'Space') input.jumpQueued = true;
      }
    }
    // Round 46 (owner: "The tutorial should also show you your inventory after the boss dies and make you equip the loot"):
    // what the Riftborn leaves is your path's own weapon, a better one; time stops: open your bag, take it up; then Oswin.
    function lootLesson(mine, then) {
      const Z = DIS.prize && DIS.prize[inventory.cls];
      if (!Z || dis !== mine || story.flags.has('prize:o40')) { then(); return; }
      if (teach || mode !== 'play' || playerCombat.dead || travelling) { setTimeout(() => lootLesson(mine, then), 700); return; }
      story.flags.add('prize:o40');
      inventory.stampIl = INV.clampIl(Math.max(2, progress.level + 1));
      const it = JSON.parse(JSON.stringify(Z)), had = inventory.bag.slice();
      inventory.add(it, 1); inventory.coins += DIS.prize.coins || 0;
      const got = inventory.bag.find((e) => e && e.id === Z.id && !had.includes(e));
      afterInventory();
      lootPop({ items: [got || it], coins: DIS.prize.coins || 0 }, 'The Riftborn left');
      sound.loot(3);
      if (!got || !teachOn) { then(); return; }
      const vars = { item: itemName(got), stats: INV.statText(INV.statsOf(got)) || 'better than the one you hold' };
      const done = () => { setTimeout(() => { if (openName === 'bag') openPanel(null); then(); }, 1300); };
      const wear = () => {
        openPanel('bag'); setTab('bag', 'gear');
        const ok = startTeach({ id: 'loot_wear', wait: 'wear', item: got, vars, holes: [{ el: '#bag-grid .tile.lesson' }], after: (skipped) => (skipped ? then() : done()) });
        if (!ok) { then(); return; }
        renderBag();
        // (a phone: the bag covers the card, so the words stand in the bag's own corner, and the weapon is scrolled into sight)
        const how = touchMode ? 'Tap it, then tap it again to put it in your hand.' : 'Click it to put it in your hand.';
        $('item-detail').innerHTML = `<p class="lesson-say"><b>Take it up</b>${vars.item}: ${vars.stats}. Better gear is how you grow stronger.<em>${how}</em></p>`;
        const tileEl = document.querySelector('#bag-grid .tile.lesson');
        if (tileEl) tileEl.scrollIntoView({ block: 'center' });
      };
      setTimeout(() => { if (!startTeach({ id: 'loot_bag', wait: 'bag', vars, holes: [{ el: '#me-face' }], after: (skipped) => (skipped ? then() : setTimeout(wear, 60)) })) then(); }, 900);
    }

    // the first blow of a boss that can be parried: parry it (the blow is held until you do)
    function teachParry(w) {
      if (teach || !teachOn || teachSeen('parry')) return;
      const c = w.at, m = w.swing || {}, cue = (CD.parry || {}).cue || 0.35;
      // (its own blow: the swing's numbers; a move of its kit: the move's)
      const dmg = Math.round(m.atk ? m.atk.damage : (m.damage || 30) * (c.power || 1) * (cw.diff().enemy_damage || 1));
      startTeach({ id: 'parry', wait: 'parry', left: Math.max(0.05, (1 - w.k) * cue),
        vars: { name: c.name, move: m.atk ? 'its blow' : (m.name || 'its blow'), damage: dmg, health: Math.round(playerCombat.maxHealth) },
        holes: [{ at: () => ({ x: c.ch.position.x, y: c.ch.position.y + c.ch.def.capsule_height * 0.6, z: c.ch.position.z }), r: c.ch.def.capsule_height * 0.75 + 0.5 },
          ...(touchMode ? [{ el: '#touch .tbtn.parry' }] : [])] });
    }
    // a ring of a boss's that cannot be parried, or the first rocks coming down: get out
    function teachDodge(e) {
      if (teach || !teachOn || mode !== 'play') return;
      if (Math.hypot(e.at.x - player.position.x, e.at.z - player.position.z) > (e.radius || 2) + 6) return;
      const boss = e.who && e.who.bossFight ? e.who : null;
      const id = boss ? 'dodge' : 'rocks';
      if (teachSeen(id)) return;
      const m = boss ? (boss.bossFight.move || {}) : {};
      const dmg = boss ? Math.round((m.damage || 30) * (boss.power || 1) * (cw.diff().enemy_damage || 1)) : Math.round(playerCombat.maxHealth * ((DIS && DIS.quake.hurt) || 0.08));
      const at = V.copy(e.at);
      startTeach({ id, wait: 'move', vars: { name: boss ? boss.name : '', move: m.name || 'its blow', damage: dmg, health: Math.round(playerCombat.maxHealth) },
        holes: [{ at: () => ({ x: at.x, y: world.groundY(at.x, at.z), z: at.z }), r: e.radius || 2, ground: true },
          ...(touchMode ? [{ el: '#stick-base' }, { el: '#touch .tbtn.dash' }] : [])] });
    }

    // ---- the intro (owner: "a video intro similar to darkest dungeon"): before a new game, a narrated run of shots of
    // the world in an inked look, between black bars (CD.intro; the voice in data/voice41.json), the title, then the
    // disaster. Skip: the button, Esc, Enter or Space. The Lab's checks skip it (`intro41`).
    var introOn = !LAB;
    let intro = null;
    const INTRO = CD.intro;
    const introEl = $('intro');
    // each shot's light: the picture's grade (a CSS filter on the view), the fog's colour and reach, the sky's tint, the
    // sun's strength: a warm ink for the day, a cold blue-black for the night, violet for the rift
    // (round 45, owner: "add a bit of saturation to the intro, very dark": still dark, but the colours let through)
    const INTRO_LOOK = {
      dawn: { f: 'sepia(0.18) saturate(1.12) contrast(1.26) brightness(0.8)', fog: [0.7, 0.5, 0.4], far: 200, sky: [0.9, 0.68, 0.56], sun: 0.85 },
      day: { f: 'sepia(0.1) saturate(1.05) contrast(1.24) brightness(0.82)', fog: [0.6, 0.6, 0.6], far: 210, sky: [0.92, 0.88, 0.82], sun: 0.9 },
      dusk: { f: 'sepia(0.12) saturate(1.15) contrast(1.3) brightness(0.74)', fog: [0.44, 0.26, 0.24], far: 160, sky: [0.7, 0.42, 0.36], sun: 0.6 },
      night: { f: 'saturate(1.12) contrast(1.28) brightness(0.72)', fog: [0.07, 0.1, 0.22], far: 130, sky: [0.14, 0.19, 0.4], sun: 0.36 },
      rift: { f: 'saturate(1.25) contrast(1.28) brightness(0.8)', fog: [0.2, 0.08, 0.3], far: 125, sky: [0.36, 0.17, 0.52], sun: 0.45 },
    };
    const introText = (b) => (INTRO.lines || {})[b.line] || '';
    function playIntro(done, fromMenu = false) {
      if (!INTRO || !INTRO.beats || !INTRO.beats.length) { done(); return; }
      const was = { pos: [player.position.x, player.position.y, player.position.z], yaw: player.facingYaw, mode, menu: !menuEl.hidden };
      intro = { i: -1, t: 0, dur: 1, done, fromMenu, was, props: [], people: [], clips: {}, ready: false, voices: false, spoke: false, title: false, ending: false };
      mode = 'intro';
      menuEl.hidden = true; app.classList.remove('in-menu');
      openPanel(null);
      app.classList.add('in-intro');
      introEl.hidden = false;
      introBlack(1, 0.01);
      $('intro-line').classList.remove('on');
      $('intro-title').classList.remove('on');
      if (!$('intro-logo').src) $('intro-logo').src = document.querySelector('.ld-logo').src;
      playerActor.vis.root.visible = false;
      freeMouse();
      input.keys.clear();
      sound.start();
      try { if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume(); } catch (e) { /* no sound */ }
      sound.hush(true);
      sound.drone(true);
      // (round 41b, owner: "load the assets faster and fade from black slower so the loading is not visible"): first,
      // under black, a quick visit to every shot (its ground, its town, its people, its props are built and their
      // shaders made) while the voices are decoded; then each shot waits under black until nothing more appears, and
      // only then fades in, slowly
      intro.warm = { list: INTRO.beats.filter((b) => b.shot), i: -1, t: 1, done: false };
      const ids = [...new Set(INTRO.beats.map((b) => b.line).filter(Boolean))];
      Promise.all(ids.map((id) => sound.clip(id).then((b) => { if (intro) intro.clips[id] = b; }))).then(() => { if (intro) intro.voices = true; });
      setTimeout(() => { if (intro) intro.voices = true; }, 4000);       // never waits long for the sound
      logEvent('intro', fromMenu ? 'from the menu' : 'a new game');
    }
    function introProps(list) {
      for (const o of intro.props) scene.remove(o);
      for (const id of intro.people) removePerson(id);
      intro.props = []; intro.people = [];
      for (const pr of list || []) {
        let o = null;
        if (pr.kind === 'rift') { o = makeRiftProp(); o.scale.setScalar(pr.scale || 1.6); }
        else if (pr.kind === 'wagon') { o = new THREE.Mesh(roadGeo('wagon'), envMaterial); o.castShadow = true; }
        else if (pr.kind === 'beast') { o = introBeast(pr); scene.add(o); intro.props.push(o); continue; }
        else if (pr.kind === 'person') { intro.people.push(eventPerson(pr.id, pr.base, [pr.at[0], world.groundY(pr.at[0], pr.at[2]), pr.at[2]], pr.yaw || 0, pr.wear || {})); continue; }
        if (!o) continue;
        o.position.set(pr.at[0], world.groundY(pr.at[0], pr.at[2]) + (pr.lift || 0), pr.at[2]);
        o.rotation.y = pr.yaw || 0;
        scene.add(o); intro.props.push(o);
      }
    }
    // (round 45) a beast running at you over the shot
    function introBeast(pr) {
      const vis = buildCreature(pr.species), o = vis.root, yaw = Math.atan2(pr.to[0] - pr.at[0], pr.to[2] - pr.at[2]);
      o.rotation.y = yaw;
      const put = () => {
        const k = intro && !intro.warmBeat ? Math.min(1, intro.t / intro.dur) : 0, x = pr.at[0] + (pr.to[0] - pr.at[0]) * k, z = pr.at[2] + (pr.to[2] - pr.at[2]) * k;
        o.position.set(x, world.groundY(x, z), z);
        poseCreature(vis, pr.state || 'run', intro ? intro.t + pr.at[2] : 0, { speed: pr.state === 'walk' ? 1.2 : 5, act: 0, seed: 0.3 });
      };
      o.userData.tick = put; put();
      return o;
    }
    // (round 45, owner: "first person") your own hand at the edge of the picture, with a torch or a sword in it
    const introHands = {};
    function introHand(kind) {
      for (const k of Object.keys(introHands)) introHands[k].visible = k === kind;
      if (!kind || introHands[kind]) return;
      const g = new THREE.Group(), lam = (c) => new THREE.MeshLambertMaterial({ color: srgb(c), flatShading: true, emissive: srgb(c), emissiveIntensity: 0.28 });
      const box = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); g.add(m); return m; };
      // the sleeve and the fist, reaching in from below
      const arm = box(0.115, 0.42, 0.115, [0.2, 0.3, 0.42], 0.05, -0.27, 0.1); arm.rotation.set(0.5, 0, 0.18);
      const cuff = box(0.135, 0.09, 0.135, [0.2, 0.13, 0.09], 0.015, -0.1, 0.03); cuff.rotation.set(0.5, 0, 0.18);
      box(0.105, 0.115, 0.12, [0.27, 0.17, 0.11], 0, 0, 0);
      for (let k = 0; k < 4; k++) box(0.03, 0.028, 0.05, [0.34, 0.22, 0.14], -0.05, 0.04 - k * 0.028, -0.045);
      if (kind === 'torch') {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.52, 6), lam([0.36, 0.22, 0.12])); st.position.y = 0.16; g.add(st);
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.12, 6), lam([0.2, 0.13, 0.09])); head.position.y = 0.42; g.add(head);
        const f = new THREE.Mesh(shapeOf('flame').geo, fireMaterial); f.position.y = 0.45; f.scale.set(0.2, 0.24, 0.2); g.add(f);
        const glow = glowSprite([0.62, 0.3, 0.1], 0.5); glow.position.y = 0.53; g.add(glow);
      } else {
        const hand = new THREE.Group(); hand.rotation.set(-Math.PI * 0.94, 0, 0); g.add(hand);
        setWeaponVisual({ joints: { HandR: hand, HandL: hand }, weapon: null }, kind);
      }
      g.scale.setScalar(0.8);
      g.traverse((o) => { o.frustumCulled = false; });
      introHands[kind] = g; scene.add(g);
    }
    const handAt = new THREE.Vector3(), handTurn = new THREE.Euler(), handQ = new THREE.Quaternion();
    function placeHand(steps, t) {
      for (const [kind, g] of Object.entries(introHands)) {
        if (!g.visible) continue;
        const wide = Math.min(1, camera.aspect / 1.5), sway = Math.sin(steps * Math.PI), dip = Math.abs(Math.cos(steps * Math.PI));
        handAt.set(0.16 + 0.2 * wide + sway * 0.012, (kind === 'torch' ? -0.3 : -0.27) - dip * 0.014 + Math.sin(t * 1.7) * 0.004, -0.62).applyQuaternion(camera.quaternion).add(camera.position);
        handTurn.set(-0.12, 0.1, kind === 'torch' ? 0.1 : 0.42 + sway * 0.02);
        g.position.copy(handAt); g.quaternion.copy(camera.quaternion).multiply(handQ.setFromEuler(handTurn));
      }
    }
    function dropHands() { for (const k of Object.keys(introHands)) { scene.remove(introHands[k]); introHands[k].traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial) { o.geometry.dispose(); o.material.dispose(); } }); delete introHands[k]; } }
    function introBeat(i) {
      if (!intro) return;
      const b = INTRO.beats[i];
      if (!b) { introTitle(); return; }
      intro.i = i; intro.t = 0; intro.spoke = false; intro.fading = false; intro.stepped = 0;
      const clip = b.line ? intro.clips[b.line] : null;
      const speak = b.line ? (clip ? clip.duration : 1 + introText(b).length * 0.062) : 0;
      intro.lead = b.lead !== undefined ? b.lead : 0.12;                   // (the voice with the picture: round 45, quick)
      intro.dur = Math.max(b.dur || 0, intro.lead + speak + (b.pad !== undefined ? b.pad : -0.35) + (b.shot ? INTRO_FADE_OUT : 0));
      introHand(b.shot ? b.hand : null);
      const L = INTRO_LOOK[b.look] || INTRO_LOOK.day;
      canvas.style.filter = L.f;
      intro.look = L;
      moodOverride = { dread: 0, hope: 0 }; moodShown.dread = 0; moodShown.hope = 0; moodClock = 0;
      if (b.shot) {
        const s = b.shot.to;
        teleport([s[3], world.groundY(s[3], s[5]) + 0.2, s[5]]);
        playerActor.prev = V.copy(player.position);
      }
      introProps(b.props);
      intro.settle = b.shot ? { t: 0, still: 0, calls: -1, tris: -1 } : null;          // (round 41b: shown once it is all there)
      introBlack(1, 0.05);
      $('intro-line').classList.remove('on');
      if (b.boom) sound.boom(b.boom);
    }
    // the black over the picture: 1 hides it, 0 shows it; the fade takes `secs`
    function introBlack(on, secs) {
      const el = $('intro-black');
      el.style.transition = `opacity ${secs}s ${on ? 'ease-in' : 'ease-out'}`;
      el.style.opacity = String(on);
    }
    const INTRO_FADE_IN = 0.4, INTRO_FADE_OUT = 0.22;          // (round 45: quick cuts; still only once the shot is all there)
    // a shot's camera at k (0..1 of its move)
    function introCamera(b, k) {
      const f = b.shot.from, to = b.shot.to, e = b.walk ? Math.min(1, Math.max(0, k)) : ease(k), mix = (a, c) => a + (c - a) * e;
      const x = mix(f[0], to[0]), z = mix(f[2], to[2]), lx = mix(f[3], to[3]), lz = mix(f[5], to[5]);
      camera.position.set(x, world.groundY(x, z) + mix(f[1], to[1]), z);
      camera.lookAt(lx, world.groundY(lx, lz) + mix(f[4], to[4]), lz);
      // (round 45: through your own eyes: every step dips and tips the picture a little; not with reduced motion)
      const steps = b.walk ? Math.hypot(x - f[0], z - f[2]) / 0.95 : 0;
      if (b.walk && !calmMotion) { camera.position.y += Math.abs(Math.sin(steps * Math.PI)) * 0.055 - 0.03; camera.rotateZ(Math.sin(steps * Math.PI) * 0.009); }
      if (b.walk && intro && !intro.settle && !intro.hold && Math.floor(steps) > intro.stepped) { intro.stepped = Math.floor(steps); sound.step(b.look === 'dawn' || b.look === 'day' ? 'grass' : 'stone', 0.8); }
      camera.updateMatrixWorld();
      placeHand(steps, intro ? intro.t : 0);
    }
    const calmMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const ease = (k) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, k)));
    function updateIntro(dt) {
      if (!intro) return;
      const W = intro.warm;
      if (W && !W.done) {                     // the visit under black: a fifth of a second at each shot
        W.t += dt;
        if (W.t > 0.22) {
          W.t = 0; W.i++;
          const b = W.list[W.i];
          if (b) {
            const s = b.shot.to;
            teleport([s[3], world.groundY(s[3], s[5]) + 0.2, s[5]]);
            playerActor.prev = V.copy(player.position);
            intro.warmBeat = b;
            introProps(b.props); introHand(b.hand);
          } else {
            W.done = true; intro.warmBeat = null;
            introProps([]);
            try { renderer.compile(scene, camera); } catch (e) { /* only a head start */ }
          }
        }
        if (intro.warmBeat) introCamera(intro.warmBeat, 0.5);
        return;
      }
      if (!intro.ready) {
        if (intro.voices) { intro.ready = true; introBeat(0); }
        else { camera.position.set(0, 400, 0); return; }
      }
      if (intro.title) {                       // the title: the logo on black, then the game
        intro.t += dt;
        if (intro.t > 2.6 && !intro.ending) { intro.ending = true; endIntro(); }
        return;
      }
      const b = INTRO.beats[intro.i];
      if (!b) return;
      // under black until what the shot shows has all appeared (the draw calls and triangles stop changing), then in
      const S = intro.settle;
      if (S) {
        S.t += dt;
        const info = renderer.info.render, calls = info.calls, tris = info.triangles;
        if (Math.abs(calls - S.calls) <= 1 && Math.abs(tris - S.tris) <= Math.max(200, S.tris * 0.01)) S.still += dt; else S.still = 0;
        S.calls = calls; S.tris = tris;
        if (b.shot) introCamera(b, 0);
        if ((S.t > 0.25 && S.still > 0.22) || S.t > 1.4) { intro.settled = S; intro.settle = null; introBlack(0, INTRO_FADE_IN); }
        return;
      }
      if (!intro.hold) intro.t += dt;
      const k = intro.t / intro.dur;
      if (b.shot) introCamera(b, k);
      for (const o of intro.props) if (o.userData.tick) o.userData.tick(dt);
      const L = intro.look;
      if (L) { scene.fog.color.setRGB(...L.fog); scene.fog.far = L.far; sky.material.color.setRGB(...L.sky); sunMood = L.sun; }
      if (!intro.spoke && intro.t >= intro.lead && b.line) {
        intro.spoke = true;
        const line = $('intro-line');
        line.textContent = introText(b);
        line.classList.add('on');
        const clip = intro.clips[b.line];
        if (clip) intro.src = sound.speakClip(clip, null);
      }
      // the line goes a moment before the picture; the picture fades to black at the end of a beat
      if (intro.t > intro.dur - INTRO_FADE_OUT - 0.2) $('intro-line').classList.remove('on');
      if (intro.t > intro.dur - INTRO_FADE_OUT && !intro.fading && !intro.hold) { intro.fading = true; introBlack(1, INTRO_FADE_OUT); }
      if (intro.t >= intro.dur) { intro.fading = false; introBeat(intro.i + 1); }
    }
    function introTitle() {
      intro.title = true; intro.t = 0;
      introBlack(1, 0.2); introHand(null);
      $('intro-line').classList.remove('on');
      setTimeout(() => { if (intro) { $('intro-title').classList.add('on'); sound.boom(1.2); } }, 120);
      sound.drone(false);
    }
    function endIntro() {
      if (!intro) return;
      const it = intro;
      intro = null;
      try { if (it.src) it.src.stop(); } catch (e) { /* done */ }
      for (const o of it.props) scene.remove(o);
      for (const id of it.people) removePerson(id);
      dropHands();
      canvas.style.filter = '';
      moodOverride = null; moodClock = 0;
      introEl.hidden = true;
      $('intro-title').classList.remove('on');
      app.classList.remove('in-intro');
      sound.drone(false);
      sound.hush(false);
      playerActor.vis.root.visible = true;
      if (it.fromMenu) {
        teleport(it.was.pos, it.was.yaw);
        mode = it.was.mode === 'intro' ? 'title' : it.was.mode;
        if (it.was.menu) { mode = 'title'; app.classList.add('in-menu'); menuEl.hidden = false; renderMenu(); }
      } else mode = 'play';
      it.done();
    }
    function skipIntro() { if (intro && !intro.ending) { intro.ending = true; endIntro(); } }
    $('intro-skip').addEventListener('click', (e) => { e.currentTarget.blur(); skipIntro(); });
    $('menu-intro').addEventListener('click', (e) => { e.currentTarget.blur(); playIntro(() => {}, true); });

    // ---- the narrator in play (CD.narrator): at big moments, now and then, his line under the top of the screen
    var narrOn = !LAB;
    let narrAt = -1e9, narrBusy = false, narrTimer = 0, lowSaid = false;
    const narrEl = $('narr');
    function narrate(key) {
      const N = CD.narrator, K = N && N.keys[key];
      if (!K || !narrOn || intro || (quiet() && key !== 'knocked_out')) return false;
      if (K.once && story.flags.has('narr:' + key)) return false;
      const now = performance.now() / 1000;
      if (narrBusy || now - narrAt < (N.gap || 40)) return false;
      if (!K.once && Math.random() > (K.chance === undefined ? 1 : K.chance)) return false;
      const ids = Object.keys(K.lines), id = ids[Math.floor(Math.random() * ids.length)], text = K.lines[id];
      if (K.once) story.flags.add('narr:' + key);
      narrAt = now; narrBusy = true;
      narrEl.textContent = text; narrEl.hidden = false;
      narrEl.classList.remove('on'); void narrEl.offsetWidth; narrEl.classList.add('on');
      const done = () => { narrBusy = false; narrEl.classList.remove('on'); clearTimeout(narrTimer); narrTimer = setTimeout(() => { narrEl.hidden = true; }, 600); };
      sound.clip(id).then((buf) => {
        const secs = buf ? buf.duration : 1.2 + text.length * 0.06;
        clearTimeout(narrTimer);
        narrTimer = setTimeout(done, (secs + 0.6) * 1000);
        if (buf) sound.speakClip(buf, null);
      });
      logEvent('narrator', `${key}: ${id}`);
      return true;
    }

    // ---- sound: steps by the ground under you, a jump, the beds (water, a town, a rift) by where you are
    let stepDist = 0, wasOnFloor = true, bedClock = 0;
    function surfaceUnder() {
      const p = player.position;
      if (den.active) return 'stone';
      if (frontier && frontier.inside(p.x, p.z)) {
        const wl = frontier.waterAt(p.x, p.z);
        if (wl !== null && wl > p.y - 0.05) return 'water';
        if (p.y > world.groundY(p.x, p.z) + 0.25) return 'wood';            // on something built
        const a = WD.areaAt(p.x, p.z), id = a ? a.id : '';
        if (id === 'sunken_sands' || id === 'ochre_wastes') return 'sand';
        if (id === 'greyspine' || id === 'bellkite_crags' || id === 'shattered_reach' || id === 'ashen_marches') return 'stone';
        const town = TOWNS40.find((t) => Math.hypot(t.pos[0] - p.x, t.pos[1] - p.z) < (t.r || 30) * 0.8);
        if (town) return 'dirt';
      }
      return 'grass';
    }
    function updateSound41(dt) {
      if (mode !== 'play' || travelling || teach) return;
      const v = player.velocity || { x: 0, z: 0 }, speed = Math.hypot(v.x, v.z);
      if (player.onFloor && speed > 0.8) {
        stepDist += speed * dt;
        const stride = ride.on ? 2.6 : speed > 6.5 ? 1.55 : 1.15;
        if (stepDist > stride) { stepDist = 0; const s = ride.on ? 'hoof' : surfaceUnder(); sound.step(s === 'dirt' ? 'grass' : s, ride.on ? 1 : Math.min(1, 0.55 + speed * 0.06)); }
      } else if (!player.onFloor) stepDist = 0.9;
      if (wasOnFloor && !player.onFloor && (v.y || 0) > 2) sound.jump();
      wasOnFloor = !!player.onFloor;
      // low on health in a fight: the narrator, once in a while
      if (playerCombat.health < playerCombat.maxHealth * 0.25 && !playerCombat.dead) { if (!lowSaid) { lowSaid = true; narrate('low_health'); } }
      else if (playerCombat.health > playerCombat.maxHealth * 0.5) lowSaid = false;
      if ((bedClock -= dt) > 0) return;
      bedClock = 0.5;
      const p = player.position;
      let water = 0, town = 0, rift = 0;
      if (!den.active && frontier && frontier.inside(p.x, p.z)) {
        let wet = 0, n = 0;
        for (const r of [7, 18, 32]) for (let a = 0; a < 8; a++) { n++; const x = p.x + Math.cos(a * Math.PI / 4) * r, z = p.z + Math.sin(a * Math.PI / 4) * r; if (frontier.waterAt(x, z) !== null) wet += r === 7 ? 1.6 : r === 18 ? 1 : 0.5; }
        water = Math.min(1, wet / (n * 0.45));
        for (const t of TOWNS40) { const d = Math.hypot(t.pos[0] - p.x, t.pos[1] - p.z), R = (t.r || 30) + 25; if (d < R) town = Math.max(town, 1 - d / R); }
        for (const s of SCARS) if (scarState(s) === 'open') { const d = Math.hypot(s.pos[0] - p.x, s.pos[2] - p.z); if (d < 70) rift = Math.max(rift, 1 - d / 70); }
      }
      if (dis && dis.rift) { const r = DIS.rift, d = Math.hypot(r[0] - p.x, r[2] - p.z); rift = Math.max(rift, Math.max(0, 1 - d / 60)); }
      sound.setBeds({ water, town, rift });
    }
    // what happens in a fight, heard: swings, a bow, a spell, a hit's crunch, the hurt, the dying, a roar
    const BOW_STYLES = new Set(['bow', 'aim']), CAST_STYLES = new Set(['cast', 'staff']);
    function sound41Event(e) {
      switch (e.type) {
        case 'attack': {
          const c = e.who, a = c.action || {}, st = a.style || '', at = c === playerCombat ? null : c.ch.position;
          if (BOW_STYLES.has(st) || CAST_STYLES.has(st)) break;                    // (heard when it flies: 'shot')
          if (c.wild) sound.yelp(at, true, (c.ch.def.capsule_height || 1.2) / 1.2);
          else sound.swing(at, st === 'overhead', c === playerCombat ? 1 : 0.7);
          break;
        }
        case 'shot': {
          const p = e.projectile, o = p && p.owner, at = o && o !== playerCombat ? o.ch.position : null;
          if (!p) break;
          if (p.kind === 'arrow' || p.kind === 'bolt' || (o && o.action && BOW_STYLES.has(o.action.style))) sound.bowstring(at); else sound.cast(at, false);
          break;
        }
        case 'special': if (e.who === playerCombat) { const st = playerCombat.attack().style; if (CAST_STYLES.has(st)) sound.cast(null, true); else if (!BOW_STYLES.has(st)) sound.swing(null, true); } break;
        case 'damage':
          if (e.kind === 'bleed' || e.kind === 'burn') break;
          if (e.target === playerCombat || e.source === playerCombat) sound.crunch(e.source === playerCombat, e.crit, e.target === playerCombat ? null : e.target.ch.position);
          if (e.target !== playerCombat && !e.target.dead && Math.random() < 0.35) sound.yelp(e.target.ch.position, !!e.target.wild, (e.target.ch.def.capsule_height || 1.6) / 1.6);
          break;
        case 'death':
          if (e.who === playerCombat) { sound.die(null, false, 1); narrate('knocked_out'); }
          else sound.die(e.who.ch.position, !!e.who.wild, (e.who.ch.def.capsule_height || 1.6) / 1.6);
          break;
        case 'finisher': sound.execute(e.at); narrate('execute'); break;
        case 'parry': if (e.who === playerCombat) narrate('first_parry'); break;
        case 'wild': if (e.what === 'charge' || e.what === 'wake') sound.roar(e.who.ch.position, 0.75); break;
        case 'boss': if (e.what === 'start') { sound.roar(e.who.ch.position, e.who.wild ? 1.3 : 1); if (!(dis && dis.stage === 'boss')) narrate('boss'); } break;
        default: break;
      }
    }

    // A boss's bar at the top of the screen while you fight it (Old Greyhorn, Vesh Sandscar).
    // Events may carry their own line to show (dungeon.js).
    let shake = 0;
    let immuneShown = 0;             // when "No effect" last floated over an untouchable boss
    function handleBossEvent(e) {
      const c = e.who, at = c.ch.position, beast = !!c.wild;
      if (e.what === 'start') {
        bossActive = c;
        if (beast) sound.bellow(at); else sound.shout(at);
        toast(e.line || `${c.name} charges out of his hollow! Watch the ground: a line means a charge, a ring a stomp.`);
      } else if (e.what === 'call') {
        if (beast) sound.bellow(at); else sound.shout(at);
        floatText(at, beast ? 'Howls' : 'Whistles', 'note', c.ch.def.capsule_height + 0.6);
        toast(e.line);
      } else if (e.what === 'herd') {
        sound.bellow(at);
        floatText(at, 'Bellows', 'note', c.ch.def.capsule_height + 0.6);
        toast(`${c.name} bellows: Crag Horns answer the call!`);
      } else if (e.what === 'enrage') {
        if (beast) sound.bellow(at); else sound.shout(at);
        floatText(at, 'Enraged!', 'crit', c.ch.def.capsule_height + 0.6);
        toast(e.line || `${c.name} is enraged: he charges and stomps more often.`);
      } else if (e.what === 'reset') {
        if (bossActive === c) bossActive = null;
        toast(e.line || `${c.name} goes back to his hollow and gets his strength back.`);
      } else if (e.what === 'stomp' || e.what === 'whirl') {
        sound.thump(at);
        shake = Math.max(shake, Math.max(0, 1 - Math.hypot(at.x - player.position.x, at.z - player.position.z) / 18) * 0.35);
      // 2026-10-26: the bosses' phases (round 13: bossfight.js runs them all)
      } else if (e.what === 'phase2') {
        sound.bellow(at);
        shake = Math.max(shake, 0.3);
        floatText(at, 'Phase 2', 'crit', c.ch.def.capsule_height + 0.8);
        if (e.line) toast(e.line);
        // what to do now (the boss bar keeps showing it)
        if (e.hint) setTimeout(() => { if (bossActive === c) toast(e.hint); }, e.line ? 3200 : 1600);
      } else if (e.what === 'cast') {
        sound.bellow(at);
        floatText(at, e.name || 'Screech', 'note', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'hazard') {
        const h = e.at || at;
        sound.thump(h);
        shake = Math.max(shake, Math.max(0, 1 - Math.hypot(h.x - player.position.x, h.z - player.position.z) / 10) * 0.18);
      } else if (e.what === 'burrow') {
        sound.thump(at);
        floatText(at, 'Burrows', 'note', 1.2);
        toast(e.line);
      } else if (e.what === 'surface') {
        sound.thump(at);
        sound.bellow(at);
        shake = Math.max(shake, Math.max(0, 1 - Math.hypot(at.x - player.position.x, at.z - player.position.z) / 14) * 0.45);
      } else if (e.what === 'crack') {
        sound.thump(at);
        floatText(at, 'Shell cracked!', 'crit', c.ch.def.capsule_height + 0.7);
        toast(e.line);
      // round 13: the shared boss engine's newer moves (bossfight.js)
      } else if (e.what === 'leap') {
        if (beast) sound.bellow(at); else sound.shout(at);
        floatText(at, e.name || 'Leaps', 'note', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'cone') {
        sound.thump(at);
        shake = Math.max(shake, Math.max(0, 1 - Math.hypot(at.x - player.position.x, at.z - player.position.z) / 12) * 0.2);
      } else if (e.what === 'pull') {
        if (beast) sound.bellow(at); else sound.shout(at);
        floatText(at, e.name || 'Pulls', 'crit', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'aloft') {
        sound.bellow(at);
        floatText(at, 'Takes wing', 'note', c.ch.def.capsule_height + 0.6);
        if (e.line) toast(e.line);
      } else if (e.what === 'land') {
        sound.thump(at);
        shake = Math.max(shake, Math.max(0, 1 - Math.hypot(at.x - player.position.x, at.z - player.position.z) / 16) * 0.45);
        floatText(at, 'Dazed!', 'crit', c.ch.def.capsule_height + 0.6);
        if (e.line) toast(e.line);
      } else if (e.what === 'ward') {
        sound.bell(at);                // (round 14 fix: without `at` this threw once sound was on, every frame: the Shardmother "crash")
        floatText(at, 'Warded', 'note', c.ch.def.capsule_height + 0.6);
        if (e.line) toast(e.line);
      } else if (e.what === 'ward_down') {
        sound.thump(at);
        floatText(at, 'Ward broken!', 'crit', c.ch.def.capsule_height + 0.7);
        if (e.line) toast(e.line);
      // round 38: the newer moves (bossfight.js)
      } else if (e.what === 'blink') {
        puff(e.at || at, e.fx, 12);
        sound.whoosh(at);
        if (!e.again) floatText(at, e.name || 'Vanishes', 'note', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'strike') {
        puff(e.at || at, e.fx, 9);
        sound.thump(at);
        floatText(at, e.name || 'Strikes', 'crit', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'guard') {
        look38(c.bossFight);
        sound.clang(at, 0.6);
        floatText(at, e.name || 'Shield up', 'note', c.ch.def.capsule_height + 0.6);
        if (e.line) toast(e.line);
      } else if (e.what === 'guard_down') {
        if (beast) sound.bellow(at); else sound.shout(at);
        floatText(at, e.name || 'Bash', 'crit', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'blocked') {
        sound.clang(at, 1);
        floatText(at, 'Blocked: go round!', 'note', c.ch.def.capsule_height + 0.3);
      } else if (e.what === 'flurry') {
        floatText(at, e.name || 'Flurry', 'note', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'mend') {
        look38(c.bossFight);
        sound.drink();
        floatText(at, e.name || 'Mending', 'heal', c.ch.def.capsule_height + 0.6);
        if (e.line) toast(e.line);
      } else if (e.what === 'mend_broken') {
        sound.smash();
        puff(chestOf(c, 0.4), 'mend', 8, 1.0);
        floatText(at, 'Broken!', 'crit', c.ch.def.capsule_height + 0.7);
        if (e.line) toast(e.line);
      } else if (e.what === 'mended') {
        floatText(at, 'Mended', 'heal', c.ch.def.capsule_height + 0.6);
      } else if (e.what === 'tether') {
        look38(c.bossFight);
        sound.drain(at);
        floatText(at, e.name || 'Grips you', 'crit', c.ch.def.capsule_height + 0.6);
        if (e.line) toast(e.line);
      } else if (e.what === 'tether_snap') {
        sound.smash();
        floatText(at, 'Grip broken!', 'crit', c.ch.def.capsule_height + 0.7);
        if (e.line) toast(e.line);
      } else if (e.what === 'snared') {
        if (e.target === playerCombat) {
          netFx = e.fx || 'thorn';
          floatText(player.position, 'Held!', 'crit', 2.2);
          sound.snap(player.position);
        }
      } else if (e.what === 'trap') {
        sound.snap(e.at || at);
        puff(e.at || at, 'stone', 4, 0.7);
      }
    }

    function handleCombatEvents() {
      for (const e of cw.events) {
        if (e.type === 'problem') { noteProblem(e.part, e.msg, e.stack); continue; }                 // (round 34b: a creature that broke)
        try { handleCombatEvent(e); } catch (err) { console.error('combat event', e.type, err); noteProblem('fight: ' + e.type, (err && err.message) || String(err), err && err.stack); }    // one bad event never stops the game
        try { sound41Event(e); } catch (err) { console.error('combat sound', e.type, err); }          // (round 41)
      }
      cw.events.length = 0;
    }
    const PROC_WORD = { nova: 'Burst', chain: 'Thunder', whirlwind: 'Whirlwind', bleed: 'Bleeding', shockwave: 'Shockwave', cleave: 'Sweep',
      split: 'Split shot', leech: 'Drink', crush: 'Crush' };
    function handleCombatEvent(e) {
      {
        switch (e.type) {
          case 'spawn': if (e.who.wild) addCreature(e.who); else addCombatActor(e.who); break;
          case 'wild_walker': addWalker(e.walker); break;
          case 'despawn': if (!removeCreature(e.ch)) removeActor(e.ch); break;
          case 'telegraph': addTelegraph(e); break;
          case 'boss': handleBossEvent(e); break;
          case 'wild':
            if (e.what === 'charge') floatText(e.who.ch.position, 'Charge!', 'note', e.who.ch.def.capsule_height + 0.5);
            else if (e.what === 'howl') { floatText(e.who.ch.position, 'Growl', 'note', e.who.ch.def.capsule_height + 0.4); sound.growl(e.who.ch.position); }
            else if (e.what === 'wake') floatText(e.who.ch.position, '!', 'crit', e.who.ch.def.capsule_height + 0.4);
            else if (e.what === 'flee') floatText(e.who.ch.position, 'Flees', 'note', e.who.ch.def.capsule_height + 0.4);
            break;
          case 'damage': {
            const t = e.target;
            hitFx(e);
            weightOf(e);                                     // (round 29: the hit's weight)
            const cls = e.target === playerCombat ? 'hurt' : (e.kind === 'bleed' || e.kind === 'burn') ? 'dot' : t.helper ? 'hurt' : e.source && e.source.helper ? 'ally' : e.crit ? 'crit' : e.kind === 'special' ? 'special' : '';
            floatText(t.ch.position, (e.target === playerCombat ? '−' : '') + e.amount + (e.crit ? '!' : ''), cls, t.ch.def.capsule_height + 0.1);
            if (e.riposte) { floatText(t.ch.position, 'Riposte!', 'crit', t.ch.def.capsule_height + 0.75); hitStop = Math.max(hitStop, 0.09); }      // (round 39)
            if (e.target === playerCombat) sound.hit(false);
            else if (e.source === playerCombat) sound.hit(true, e.crit);
            if (t !== playerCombat && !t.dead && !t.hurtSaid && t.health < t.maxHealth * 0.35) { t.hurtSaid = true; banditBark(t, 'hurt'); }
            break;
          }
          case 'heal': floatText(e.who.ch.position, '+' + e.amount, 'heal', 2.1); break;
          case 'aggro': if (e.target === playerCombat) banditBark(e.who, 'aggro'); break;     // (round 14)
          case 'helper_down': floatText(e.who.ch.position, 'Down!', 'hurt', 1.9); sound.thump(e.who.ch.position); if (dis && dis.stage === 'hounds') toast(DIS.say.down.replace('{name}', e.who.name)); break;    // (round 44)
          case 'helper_up': puff({ x: e.who.ch.position.x, y: e.who.ch.position.y + 1, z: e.who.ch.position.z }, 'sand', 4, 1); break;
          case 'yield': onYield(e); floatText(e.who.ch.position, 'Gives up', 'note', e.who.ch.def.capsule_height + 0.5); break;
          case 'proc':        // a legendary's extra (2026-10-26); a named weapon's trick (round 18)
            if (e.kind !== 'leech' || e.amount) floatText(e.at, PROC_WORD[e.kind] || 'Burst', 'special', 2.2);
            if (e.kind !== 'bleed' && e.kind !== 'leech') sound.thump(e.at);
            if (e.kind === 'whirlwind') e.who.spin = cw.time;           // you spin round with it (as Vesh's Sand Whirl)
            procFx(e);
            break;
          case 'stun': if (!e.who.staggered() && !(e.who.parriedAt > cw.time - 0.05)) floatText(e.who.ch.position, 'Stunned', 'note', e.who.ch.def.capsule_height + 0.55); break;
          case 'parry_try': if (e.who === playerCombat) { parryShow = cw.time; sound.swish(); } break;          // (round 39)
          case 'parry': onParry(e); break;
          case 'stagger':     // (round 29) a weakened foe reels: finish it
            floatText(e.who.ch.position, 'Staggered', 'crit', e.who.ch.def.capsule_height + 0.55);
            sound.thump(e.who.ch.position);
            break;
          case 'finish_start':
            if (e.kind === 'ranged') slowMo = 0.5;          // a Ranger's shot: the world slows while you draw
            break;
          case 'finisher': {
            const W = CD.weight, at = e.at;
            hitStop = Math.max(hitStop, W ? W.hitstop.finisher : 0.15);
            shake = Math.max(shake, W ? W.kick.finisher : 0.2);
            sound.thump(at); sound.hit(true, true);
            spawnFx({ fx: 'ring', at, radius: 3.2, color: e.kind === 'magic' ? 'chain' : e.kind === 'ranged' ? 'steel' : 'fire' });
            if (e.kind === 'magic') spawnFx({ fx: 'ring', at, radius: 1.6, color: 'chain' });
            floatText(at, e.kind === 'magic' ? 'Shattered' : e.kind === 'ranged' ? 'Deadeye' : 'Executed', 'crit', e.target.ch.def.capsule_height + 0.9);
            break;
          }
          case 'immune':      // a beast roaring between its phases, or under the ground
            if (cw.time - immuneShown > 0.8) { immuneShown = cw.time; floatText(e.target.ch.position, 'No effect', 'note', e.target.ch.def.capsule_height + 0.3); }
            break;
          case 'miss': if (e.target === playerCombat) floatText(player.position, 'Dodged', 'note', 2.2); break;
          case 'fx': spawnFx(e); break;
          case 'broken': {                                        // (round 42: a foe's guard gives way)
            const at = e.who.ch.position;
            floatText(at, 'Guard broken!', 'crit', e.who.ch.def.capsule_height + 0.9);
            puff({ x: at.x, y: at.y + e.who.ch.def.capsule_height * 0.6, z: at.z }, 'blast', 12, 1.2);
            spawnFx({ type: 'fx', fx: 'ring', at: V.copy(at), radius: 2.4, color: 'blast' });
            sound.smash(); sound.clang(at, 1.2);
            hitStop = Math.max(hitStop, 0.13); shake = Math.max(shake, 0.16);
            break;
          }
          case 'heavy': shake = Math.max(shake, 0.1); hitStop = Math.max(hitStop, 0.06); break;
          case 'death':
            if (e.who === playerCombat) {
              // (round 28, owner: "tax or no we need it": falling wears everything you wear; any smith mends it)
              const broke = inventory.wear(INV.DUR.death);
              // (round 39, owner: "add fall damagr": being knocked out costs something more: the healer's fee, and
              // what you ate wears off)
              const cost = knockedOutCost();
              inventory.events.length = 0; afterInventory();
              toast(`${e.killer ? 'You were defeated.' : 'The fall knocked you out.'} ${builds.homes().length ? 'Choose where to get up.' : 'Back on your feet in a moment.'} Your gear wears (${INV.DUR.death}%)${broke.length ? ': something broke, see a smith' : ''}${cost.fee ? `; the healer takes ${cost.fee} coins` : ''}${cost.meals ? '; your meals wore off' : ''}.`);
              offerRespawn();                  // (round 31: here, or a home)
            }
            else {
              // (round 13: a boss fight tells its own end: the dungeon, the raid, the world bosses)
              if (e.who === bossActive) { bossActive = null; if (!e.who.bossFight) toast(`${e.who.name} falls! His loot lies where he fell.`); }
              const xp = PR.Progress.xpFor(e.who);
              if (xp && !progress.atCap()) {
                progress.gain(xp);
                floatText(e.who.ch.position, `+${xp} XP`, 'xp', e.who.ch.def.capsule_height + 0.75);
                afterProgress();
              }
              questLog.onDefeat(e.who);
              leaderDue(e.who);                                   // (round 42)
              // (round 33: a territory's chief felled counts in its region's chapter)
              if (e.who.chief) { const t = (e.who.wild && e.who.wild.pocket && (e.who.wild.pocket.hq || e.who.wild.pocket.territory)) || (e.who.camp && e.who.camp.spec.territory); if (t) story.flags.add('chief:' + t); }
              if (questLog.events.length) afterQuest();
              const loot = INV.lootFor(e.who, cw.random, { cls: inventory.cls, heroic: !!(den.active && den.heroic) });   // (round 13: an elite's drop is better; 14d: for your path; 28: at its level)
              if (loot) {
                pickups.drop(e.who.ch.position, loot, cw.time);
                const tier = Math.max(0, ...(loot.items || []).map((x) => ['grey', 'green', 'blue', 'purple', 'orange'].indexOf(INV.rarityOf(x))));
                if (tier >= 3) sound.loot(tier);           // (round 41: an epic or a legendary drops)
              }
            }
            break;
          case 'revive': fallTop = null; playerActor.prev = V.copy(player.position); if (trial) leaveTrial(); break;     // (round 36: a fall in the trial ends it)
          case 'weapon': if (e.who === playerCombat) setWeaponVisual(playerActor.vis, playerCombat.weaponId); break;
          case 'arena':
            if (e.state === 'countdown') toast('Arena: get ready!');
            else if (e.state === 'closed') toast(questLog.waitOf(ARENA_QUEST) > 0 ? `The sand is resting: the arena opens again in about ${Math.max(1, Math.ceil(questLog.waitOf(ARENA_QUEST) / 60))} minutes.` : `The arena is closed. ${QUEST_GIVERS[CD.quests[ARENA_QUEST].giver].name}, by the gate, opens it for a challenge.`);
            else if (e.state === 'cleared') {
              questLog.onArena(); afterQuest();
              toast(`Arena cleared! Go back to ${QUEST_GIVERS[CD.quests[ARENA_QUEST].giver].name} by the gate for your purse.`);
            }
            else if (e.state === 'failed') toast('Defeated in the arena. Walk out through the gate to reset it.');
            break;
          default: break;
        }
      }
    }

    // ---------------------------------------------------------------- dungeons: going in and out
    // Each dungeon lies far beyond the edge of the land (make_world.py: WORLD.dungeons holds its rock,
    // floor and walls, CD.dungeons its rooms and bandits). Going in shows a loading screen while its
    // rock, floor and lights are put in (kept for the next visit), the sky and the distant hills go,
    // and a fog in the dungeon's own colour closes in; you carry a torch and the bandits' fires light
    // their chambers (two lights in all, added only inside, so the open land pays nothing for them).
    const builtDungeons = {};
    const torch = new THREE.PointLight(srgb([1.0, 0.74, 0.46]), 0, 17, 1.5);
    const fireLight = new THREE.PointLight(srgb([1.0, 0.55, 0.25]), 0, 15, 1.5);
    const HEMI_LAND = { sky: hemi.color.clone(), ground: hemi.groundColor.clone(), intensity: hemi.intensity };
    const FOG_LAND = { color: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far };
    const cellNoise = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };
    function glowSprite(color, scale) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: srgb(color), transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      sp.scale.set(scale, scale, 1);
      return sp;
    }

    // Round 14 (owner, 2026-10-27: "Add portal animation for dungeon entrances and exits"): a swirl of
    // light fills every dungeon's way in out in the land (violet at the Sealed Rift, cold blue at the
    // others) and each way out inside a dungeon (warm daylight). Two discs turn against each other inside
    // a bright rim, and motes spiral into the middle; it turns faster and glows brighter as you come
    // close. The Sealed Rift's keep also sends a violet beam into the sky, seen from all over the land.
    const PORTAL_COLORS = { land: [0.45, 0.78, 1.0], raid: [0.72, 0.42, 1.0], out: [1.0, 0.66, 0.3] };
    const portals = [], landPortals = new THREE.Group();
    scene.add(landPortals);
    let swirlTex = null, dotTex = null, beacon = null;
    function swirlTexture() {
      if (swirlTex) return swirlTex;
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.22, 'rgba(255,255,255,0.32)');
      grad.addColorStop(0.8, 'rgba(255,255,255,0.14)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) {            // three arms curling into the middle, thicker outside
        let px = 64, py = 64;
        for (let k = 1; k <= 64; k++) {
          const t = k / 64, a = arm * Math.PI * 2 / 3 + Math.sqrt(t) * 5.6, x = 64 + Math.cos(a) * 60 * t, y = 64 + Math.sin(a) * 60 * t;
          g.beginPath(); g.moveTo(px, py); g.lineTo(x, y);
          g.lineWidth = 1.5 + 11 * t;
          g.strokeStyle = `rgba(255,255,255,${(0.25 + 0.5 * t) * Math.min(1, (1 - t) / 0.25)})`;
          g.stroke();
          px = x; py = y;
        }
      }
      swirlTex = new THREE.CanvasTexture(c);
      return swirlTex;
    }
    function dotTexture() {
      if (dotTex) return dotTex;
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d'), grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
      dotTex = new THREE.CanvasTexture(c);
      return dotTex;
    }
    const glowMat = (color, opacity, map = null) => new THREE.MeshBasicMaterial({ map, color: srgb(color), transparent: true, opacity,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    // A portal `r` m wide (an upright oval) facing `yaw`, its middle at `at` (world or the parent's frame).
    function makePortal(color, r, at, yaw, parent, worldAt, k = 1) {
      const group = new THREE.Group(), inner = new THREE.Group();
      group.position.set(at[0], at[1], at[2]);
      group.rotation.y = yaw;
      inner.scale.set(r * 0.82, r * 1.12, 1);
      const disc = new THREE.CircleGeometry(1, 40);
      const a = new THREE.Mesh(disc, glowMat(color, 0.7, swirlTexture()));
      const b = new THREE.Mesh(disc, glowMat(color, 0.45, swirlTexture()));
      b.scale.set(0.7, 0.7, 1); b.position.z = 0.03; b.rotation.y = Math.PI;    // the inner disc mirrored: it turns the other way
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.04, 48), glowMat(color, 0.85));
      const n = 24, seeds = [];
      for (let i = 0; i < n; i++) seeds.push({ a: Math.random() * 6.283, r: 0.15 + Math.random() * 0.9, sp: 0.3 + Math.random() * 0.4 });
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const motes = new THREE.Points(pg, new THREE.PointsMaterial({ map: dotTexture(), color: srgb(color), size: 0.2, transparent: true,
        opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
      motes.frustumCulled = false;
      inner.add(a, b, rim, motes);
      const halo = glowSprite(color, r * 3.4);
      halo.material.opacity = 0.32; halo.material.fog = true;
      group.add(inner, halo);
      parent.add(group);
      const p = { group, inner, a, b, rim, motes, seeds, halo, at: worldAt || at, phase: Math.random() * 6.283, near: 0, k };
      portals.push(p);
      return p;
    }
    // Round 14d: the seal on the raid's north stair: a curtain of violet light across the doorway, runes
    // drifting up through it. It fades when the seal opens (dungeon.js: 'seal_open').
    let sealLook = null;
    function sealTexture() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 128;
      const g = c.getContext('2d'), grad = g.createLinearGradient(0, 128, 0, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.42)'); grad.addColorStop(1, 'rgba(255,255,255,0.04)');
      g.fillStyle = grad; g.fillRect(0, 0, 64, 128);
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.lineCap = 'round';
      for (let k = 0; k < 12; k++) {                  // little rune strokes (the texture scrolls up)
        const x = 6 + (k * 37) % 52, y = (k * 53) % 120;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 9); g.moveTo(x - 3, y + 3); g.lineTo(x + 3, y + 6); g.stroke();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    }
    function makeSealLook(D) {
      removeSealLook();
      const s = D && D.seal;
      if (!s) return;
      const group = new THREE.Group();
      group.position.set(D.origin[0] + s.x, D.origin[1], D.origin[2] + s.z);
      group.rotation.y = Math.atan2(-s.dir[0], -s.dir[1]);
      const tex = sealTexture(), mat = glowMat(PORTAL_COLORS.raid, 0.6, tex);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(s.half * 2 + 0.3, 5.6), mat);
      plane.position.y = 2.8;
      const glow = glowSprite(PORTAL_COLORS.raid, 8);
      glow.position.y = 1.6; glow.material.opacity = 0.35; glow.material.fog = true;
      group.add(plane, glow);
      scene.add(group);
      const open = den.sealOpen();
      sealLook = { group, plane, mat, tex, glow, fade: open ? 0 : 1, opening: open };
      group.visible = !open;
    }
    function removeSealLook() {
      if (!sealLook) return;
      scene.remove(sealLook.group);
      sealLook.tex.dispose(); sealLook.mat.dispose(); sealLook.plane.geometry.dispose();
      sealLook = null;
    }
    function openSealLook() { if (sealLook) sealLook.opening = true; }
    function updateSealLook(dt, t) {
      if (!sealLook || !sealLook.group.visible) return;
      sealLook.tex.offset.y -= dt * 0.18;
      if (sealLook.opening) sealLook.fade = Math.max(0, sealLook.fade - dt * 0.6);
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.6);
      sealLook.mat.opacity = 0.62 * pulse * sealLook.fade;
      sealLook.glow.material.opacity = 0.35 * pulse * sealLook.fade;
      if (sealLook.fade <= 0) sealLook.group.visible = false;
    }
    function updatePortals(dt, t) {
      const px = player.position.x, pz = player.position.z;
      for (const p of portals) {
        if (!p.group.parent || !p.group.parent.visible || (p.group.parent !== landPortals && !p.group.parent.parent)) continue;
        const d = Math.hypot(p.at[0] - px, p.at[2] - pz);
        p.group.visible = d < 110;                // (far away: not drawn at all; the mouth's own dark shows)
        if (d > 110) continue;
        p.near += (Math.max(0, Math.min(1, 1 - (d - 2) / 9)) - p.near) * Math.min(1, dt * 3);
        const spin = 0.8 + 2.4 * p.near, pulse = 0.86 + 0.14 * Math.sin(t * 2.2 + p.phase);
        p.a.rotation.z -= dt * spin;
        p.b.rotation.z -= dt * spin * 1.5;
        p.a.material.opacity = (0.55 + 0.35 * p.near) * pulse * p.k;
        p.b.material.opacity = (0.35 + 0.3 * p.near) * pulse * p.k;
        p.rim.material.opacity = (0.65 + 0.3 * Math.sin(t * 3.1 + p.phase)) * p.k;
        p.halo.material.opacity = (0.24 + 0.22 * p.near) * pulse * p.k * p.k;
        const s = 1 + 0.035 * Math.sin(t * 1.6 + p.phase) + 0.06 * p.near;
        p.inner.children[0].scale.set(s, s, 1);
        const arr = p.motes.geometry.attributes.position.array;
        p.seeds.forEach((m, i) => {
          m.r -= dt * m.sp * (1 + 1.5 * p.near);
          if (m.r < 0.04) { m.r = 0.95 + Math.random() * 0.15; m.a = Math.random() * 6.283; }
          m.a += dt * (1.2 + 1.1 / (m.r + 0.25));
          arr[i * 3] = Math.cos(m.a) * m.r; arr[i * 3 + 1] = Math.sin(m.a) * m.r; arr[i * 3 + 2] = 0.06 + (1 - m.r) * 0.2;
        });
        p.motes.geometry.attributes.position.needsUpdate = true;
      }
      if (beacon && beacon.visible) {       // the beam keeps a few pixels wide however far away you are
        const d = Math.hypot(beacon.position.x - camera.position.x, beacon.position.z - camera.position.z);
        const w = Math.max(1, d / 260), k = 0.8 + 0.2 * Math.sin(t * 1.3);
        beacon.children[0].scale.set(w, 1, w);
        beacon.children[1].scale.set(w * 0.45, 1, w * 0.45);
        beacon.children[0].material.opacity = 0.42 * k;
        beacon.children[1].material.opacity = 0.42 * k;
        beacon.children[2].material.opacity = 0.5 + 0.2 * k;
        beacon.children[0].rotation.y += dt * 0.4;
      }
    }
    // the ways in, out in the land: the opening's front is 0.6 m behind where you stand to go in
    const PORTAL_SIZE = { cave: [1.35, 1.45], grotto: [1.35, 1.45], mine: [1.25, 1.4], vault: [1.25, 1.55], rift: [1.6, 2.05] };
    for (const D of Object.values(DUNGEONS)) {
      if (!D.mouth) continue;
      const m = D.mouth, y = m.out_yaw, fx = Math.sin(y), fz = Math.cos(y), [r, h] = PORTAL_SIZE[D.style] || PORTAL_SIZE.cave;
      const back = D.style === 'vault' || D.style === 'rift' ? 0.85 : 0.45;
      makePortal(D.raid ? PORTAL_COLORS.raid : PORTAL_COLORS.land, r, [m.enter[0] - fx * back, m.enter[1] + h, m.enter[2] - fz * back], y, landPortals);
    }
    // the Sealed Rift's beam: a slow violet column out of its keep, never fogged out
    for (const pl of WD.W.places || []) {
      if (!pl.beacon || beacon) continue;
      beacon = new THREE.Group();
      beacon.position.set(pl.beacon[0], pl.beacon[1], pl.beacon[2]);
      const c = document.createElement('canvas');
      c.width = 4; c.height = 128;
      const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.55, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = grad; g.fillRect(0, 0, 4, 128);
      const tex = new THREE.CanvasTexture(c);
      // (the outer beam is drawn over the sky, not added to it, so it stays violet against a bright sky)
      const beam = (rad, op, color, add) => {
        const geo = new THREE.CylinderGeometry(rad, rad * 1.4, 160, 12, 1, true);
        geo.translate(0, 80, 0);
        const mt = glowMat(color, op, tex);
        mt.fog = false;
        if (!add) mt.blending = THREE.NormalBlending;
        return new THREE.Mesh(geo, mt);
      };
      const foot = glowSprite(PORTAL_COLORS.raid, 14);
      foot.material.opacity = 0.6;
      beacon.add(beam(2.2, 0.3, [0.46, 0.2, 0.78], false), beam(2.2, 0.75, PORTAL_COLORS.raid, true), foot);
      for (const ch of beacon.children) ch.frustumCulled = false;
      landPortals.add(beacon);
    }
    function buildDungeon(id) {
      if (builtDungeons[id]) return builtDungeons[id];
      const G = WORLD.dungeons[id], D = DUNGEONS[id];
      const group = new THREE.Group();
      group.position.set(G.origin[0], G.origin[1], G.origin[2]);
      for (const [tid, set] of Object.entries(G.instances)) {
        const { tpl, geo, reach } = shapeOf(tid);
        const material = tpl.glow === 'fire' ? fireMaterial : tpl.glow === 'glyph' ? glyphMaterial : envMaterial;
        placeInstances(geo, reach, set, material, false, false, null, group);
      }
      // the floor: the dungeon's 1 m plan in its floor colour, darker along the walls
      const g = G.grid, cells = bytesOf(g.d), pos = [], cols = [];
      for (let j = 0; j < g.nz; j++) {
        for (let i = 0; i < g.nx; i++) {
          const v = cells[j * g.nx + i];
          if (!v) continue;
          const x = g.x0 + i * g.cell, z = g.z0 + j * g.cell, c = g.cell;
          pos.push(x, 0, z, x, 0, z + c, x + c, 0, z + c, x, 0, z, x + c, 0, z + c, x + c, 0, z);
          const k = (0.86 + 0.26 * cellNoise(i, j)) * (v === 2 ? 0.72 : 1);
          for (let t = 0; t < 2; t++) for (const f of g.floor) cols.push(Math.round(Math.min(1, f * k) * 255));
        }
      }
      const floor = new THREE.Mesh(facetGeometry(new Float32Array(pos), Uint8Array.from(cols), new Uint8Array(pos.length / 9).fill(g.layer || 0)), envMaterial);
      floor.receiveShadow = false;
      group.add(floor);
      // round 24 (owner: "revamp the way dungeons look and feel"): soft light of the dungeon's own colour over its
      // crystals, pools, runes and forges (content/dungeons24.js)
      for (const [x, y, z, s] of G.glows || []) {
        const sp = glowSprite(D.look.accent || [1, 0.8, 0.5], s);
        sp.position.set(x, y, z);
        sp.material.opacity = 0.55;
        group.add(sp);
      }
      // daylight at the two ways out (at the far end of their short passages)
      for (const e of D.exits) {
        const glow = glowSprite([1.0, 0.93, 0.78], 4.5);
        glow.position.set(e.end[0], 2.0, e.end[2]);
        group.add(glow);
        // round 14: a warm portal across the passage, a little before the daylight, facing back in
        const nx = e.pos[0] - e.end[0], nz = e.pos[2] - e.end[2];
        const at = DN.Dungeon.portalOf(e);
        makePortal(PORTAL_COLORS.out, 1.15, at, Math.atan2(nx, nz), group, [G.origin[0] + at[0], G.origin[1] + at[1], G.origin[2] + at[2]], 0.6);
      }
      builtDungeons[id] = { group };
      return builtDungeons[id];
    }
    let inDenLook = false, lookId = null, fireAt = 0;
    function setDenLook(on, id = null) {
      if (on === inDenLook && id === lookId) return;
      if (lookId && builtDungeons[lookId]) scene.remove(builtDungeons[lookId].group);
      inDenLook = on;
      lookId = on ? id : null;
      sky.visible = !on;
      if (backdropMesh) backdropMesh.visible = !on;
      for (const w of waterMeshes) w.visible = !on;
      flies.visible = !on;
      landPortals.visible = !on;
      if (on) {
        const L = DUNGEONS[id].look;
        scene.fog.color.setRGB(L.fog[0], L.fog[1], L.fog[2]);
        scene.fog.near = L.near; scene.fog.far = L.far;
        scene.background = new THREE.Color(L.fog[0], L.fog[1], L.fog[2]);
        hemi.color.copy(srgb(L.sky)); hemi.groundColor.copy(srgb(L.ground)); hemi.intensity = L.hemi;
        scene.add(buildDungeon(id).group, torch, fireLight);
        torch.intensity = 1.6; fireLight.intensity = 2.6;
        torch.color.copy(srgb(L.torch || [1.0, 0.74, 0.46])); fireLight.color.copy(srgb(L.fire || [1.0, 0.55, 0.25]));    // (round 24: each its own)
        motes.material.color.copy(srgb(L.motes)); motes.material.opacity = 0.35;
        // The fog is solid from L.far on and the background is the fog's colour: draw nothing beyond it
        // (the next chambers' bandits, walls and fires were drawn into the fog; round 8 optimisation).
        camera.far = L.far + 12;
      } else {
        scene.fog.color.copy(FOG_LAND.color); scene.fog.near = FOG_LAND.near; scene.fog.far = FOG_LAND.far;
        scene.background = null;
        hemi.color.copy(HEMI_LAND.sky); hemi.groundColor.copy(HEMI_LAND.ground); hemi.intensity = HEMI_LAND.intensity;
        scene.remove(torch, fireLight);
        motes.material.color.copy(srgb([1.0, 0.93, 0.72])); motes.material.opacity = 0.6;
        camera.far = 1600;
      }
      camera.updateProjectionMatrix();
    }
    // Your torch follows you; the second light sits in the nearest fire (checked four times a second).
    function updateDenLights(t, rp) {
      if (!inDenLook) return;
      torch.position.set(rp.x, rp.y + 2.7, rp.z);
      torch.intensity = 1.5 + 0.12 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 0.7);
      if (t > fireAt) {
        fireAt = t + 0.25;
        const G = WORLD.dungeons[lookId], o = G.origin;
        let best = null, bestD = Infinity;
        for (const f of G.fires) {
          const d = Math.hypot(o[0] + f[0] - rp.x, o[2] + f[2] - rp.z);
          if (d < bestD) { best = f; bestD = d; }
        }
        if (best) fireLight.position.set(o[0] + best[0], o[1] + best[1] + 0.6, o[2] + best[2]);
        fireLight.userData.base = best ? 2.6 * (best[3] || 1) : 0;
      }
      fireLight.intensity = (fireLight.userData.base || 0) * (0.88 + 0.12 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1.3));
    }

    // The loading screen: the world stops, the swap happens behind it, then it lifts.
    const travelEl = $('travel');
    let travelling = false;
    let denLine = 0;
    // `portal`: the colour of the portal you step through (round 14): the screen swirls in it
    function travel(title, text, swap, portal = null) {
      if (travelling) return false;
      travelling = true;
      $('travel-title').textContent = title;
      $('travel-text').textContent = text;
      travelEl.hidden = false;
      travelEl.classList.remove('done', 'go', 'portal');
      if (portal) {
        travelEl.style.setProperty('--pc', portal.map((v) => Math.round(v * 255)).join(','));
        travelEl.classList.add('portal');
        sound.portal(portal === PORTAL_COLORS.raid);
      }
      void travelEl.offsetWidth;
      travelEl.classList.add('go');
      openPanel(null); setShop(false); closeDialog(); setWorldMap(false); freeMouse();
      input.keys.clear();
      const t0 = performance.now();
      setTimeout(() => {
        // (round 14b: a mistake in the swap must never leave the loading screen up and the game stopped)
        try { swap(); } catch (err) { console.error('travel', err); }
        setTimeout(() => {                 // a few frames render behind the screen first (that builds the cave's shaders)
          travelEl.classList.add('done');
          travelling = false;
          setTimeout(() => { travelEl.hidden = true; }, 380);
        }, Math.max(250, 1200 - (performance.now() - t0)));
      }, 90);
      return true;
    }
    function denArrival() { const a = den.arrival; return V.make(a.x, a.y + 0.05, a.z); }
    // Where you get up again after a fall out in the land: the start in the home land, an area's
    // way in (the pass) out in the areas.
    function landRespawn(pos) {
      if (dis && dis.stage !== 'done' && DIS) return V.make(...DIS.start);   // (round 40: up again on the shoulder, in the disaster)
      const o = openingRespawn(pos);                               // (round 25: on the hill, by the wagon, while the opening is under way)
      if (o) return o;
      const a = pos && WD.areaAt(pos.x, pos.z);
      if (a) {                                                     // round 17b: the nearest waystone you touched
        const st = WD.STONES.filter((x) => x.area === a.id && atlas.knowsStone(x.id))
          .sort((u, v) => Math.hypot(u.pos[0] - pos.x, u.pos[1] - pos.z) - Math.hypot(v.pos[0] - pos.x, v.pos[1] - pos.z))[0];
        if (st) { const w = WD.arrival(st); return V.make(w.x, world.groundY(w.x, w.z) + 0.2, w.z); }
      }
      return a ? V.make(a.entry[0], world.groundY(a.entry[0], a.entry[1]) + 0.2, a.entry[1]) : V.make(...S.PLAYER_START);
    }
    function enterDen(id = 'sandscar_den', heroic = false) {
      const D = DUNGEONS[id];
      if (!D) return;
      if (!unlocked(heroic ? 'heroic' : 'dungeon')) { notYet(heroic ? 'heroic' : 'dungeon'); return; }          // (round 39)
      if (den.active) leaveDen(true);
      travel(heroic ? `${D.name}: Heroic` : D.name, D.lines[denLine++ % D.lines.length], () => {
        den.enter(id, heroic);
        renderTracker();
        if (heroic) setTimeout(() => toast(`Heroic: everything in here is ${DN.HEROIC} levels tougher, and so is what it drops.`), 4200);
        handleCombatEvents();                // their bodies, before the screen lifts
        setDenLook(true, id);
        cw.respawnPoint = denArrival();
        const a = cw.respawnPoint;
        teleport([a.x, a.y, a.z], D.arrive.yaw);
        bossActive = null;
        atlas.found.add(id);
        setTimeout(() => narrate('dungeon'), 2600);          // (round 41)
        saveGame();
        const n = D.rooms.filter((r) => r.kind === 'pack').length;
        // round 14d: the castle's side rooms each have a chest (filled afresh every visit, for your path);
        // the seal on the north stair; the keeper in the Great Hall
        for (const c of D.side_chests || []) {
          const chest = pickups.addChest(V.make(D.origin[0] + c.pos[0], D.origin[1], D.origin[2] + c.pos[2]), c.yaw,
            INV.rollLoot(c.table, cw.random, { cls: inventory.cls }), false);
          chest.den = den.id;
        }
        makeSealLook(D);
        greeted.clear();
        peopleTimer = 0;
        // round 13: the raid
        if (D.raid) {
          setTimeout(() => toast(`The end of the land's levels (${D.levels[1]}). Six guardians stand between you and the bottom of the rift, the ${D.faction_name} between them. The light behind you is the way out.`), 1300);
          if (D.npcs && D.npcs.length) setTimeout(() => toast(`Past the Gatewarden is the Great Hall, where ${D.npcs[0].name} keeps the warden-fires: the ${D.faction_name} won't cross them. She trades. The wings west and east hold four guardians; the stair north is sealed until they fall.`), 8200);
        }
        else setTimeout(() => toast(`${n} chambers of ${D.faction_name}, levels ${D.levels.join(' to ')}. ${CD.enemies[D.chief].name} keeps the last hall, and something bigger lies past it. The light behind you is the way out.`), 1300);
      }, D.raid ? PORTAL_COLORS.raid : PORTAL_COLORS.land);
    }
    function leaveDen(instant) {
      const D = DUNGEONS[den.id];
      const swap = () => {
        den.leave();
        pickups.removeWhere((p) => p.gold || p.den);  // its golden chest (round 14d: and the castle's chests) stay behind
        removeSealLook();
        handleCombatEvents();
        setDenLook(false);
        const o = D.mouth ? D.mouth.out : S.PLAYER_START;
        teleport([o[0], world.groundY(o[0], o[2]) + 0.1, o[2]], D.mouth ? D.mouth.out_yaw : Math.PI);
        cw.respawnPoint = landRespawn(player.position);
        bossActive = null;
        saveGame();
      };
      if (instant) swap();
      else travel(D.out_title || 'Daylight', D.out_text || '', swap, PORTAL_COLORS.out);
    }
    function handleDenEvents() {
      for (const ev of den.events) {
        const D = DUNGEONS[ev.id || den.id];
        if (ev.what === 'wake') { note(`${D.faction_name}!`); sound.shout(player.position); }
        else if (ev.what === 'cleared') {
          renderTracker();                                       // (round 46: chambers cleared, in your list)
          if (D.raid) toast('Chamber cleared. The way down goes on.');
          else toast(ev.left ? `Chamber cleared. ${ev.left} more, then ${CD.enemies[D.chief].name}.` : `Every chamber cleared. ${CD.enemies[D.chief].name} waits in the last hall.`);
        } else if (ev.what === 'boss_down') {
          // round 13: one of the raid's guardians (its loot lies where it fell)
          toast(ev.line || `${ev.name} falls.`); sound.quest(true);
          setTimeout(() => note(`Guardian ${ev.n} of ${ev.total} down. Its loot lies where it fell.`), 2600);
          // round 14d: how many the seal on the north stair still waits for
          const wait = den.sealStanding().length;
          if (ev.seal && wait) setTimeout(() => toast(`The seal on the north stair waits for ${wait} more: ${den.sealStanding().map((f) => f.name).join(', ')}.`), 5200);
          if (ev.left === 1) setTimeout(() => toast('One left. The way on goes down into the cold, to the bottom of the rift.'), 5200);
        } else if (ev.what === 'sealed') {
          // round 14d: you walked into the seal on the north stair
          toast(`The seal holds: Cindermaw runes, cold to the touch. It opens when ${ev.standing.length > 1 ? 'these fall' : 'this one falls'}: ${ev.standing.join(', ')}.`);
          sound.bell(player.position);
        } else if (ev.what === 'seal_open') {
          openSealLook();
          sound.portal(true);
          setTimeout(() => toast('Behind you, stone grinds on stone: the seal on the north stair is open. The way down goes on past the Great Hall.'), 1800);
        } else if (ev.what === 'raid_cleared') {
          toast(ev.line || `${ev.name} falls.`); sound.quest(true);
          story.flags.add('raid_done');                          // (round 14: the warden at the gate knows)
          if (D.raid_chest) {
            const c = D.raid_chest, at = V.make(D.origin[0] + c.pos[0], D.origin[1], D.origin[2] + c.pos[2]);
            pickups.addChest(at, c.yaw, INV.rollLoot(c.table, cw.random, { cls: inventory.cls, il: levelHere(true), level: levelHere(true) }));
            setTimeout(() => note('A golden chest stands where the shadow was.'), 3200);
          }
          setTimeout(() => toast(`${D.name} is cleared. Whatever was at the bottom is gone, for now.`), 6200);
          questLog.onClear(ev.id);
          if (questLog.events.length) afterQuest();
        } else if (ev.what === 'chief_down') {
          toast(ev.line || `${CD.enemies[D.chief].name} falls.`); sound.quest(true);
          renderTracker();
          // round 9: the chief's treasure stands in the hall now, in a golden chest
          if (D.chest) {
            const c = D.chest, at = V.make(D.origin[0] + c.pos[0], D.origin[1], D.origin[2] + c.pos[2]);    // (the floor is flat)
            pickups.addChest(at, c.yaw, INV.rollLoot(c.table, cw.random, { cls: inventory.cls, il: levelHere(true), level: levelHere(true) }));
            setTimeout(() => note('A golden chest stands at the back of the hall.'), 2600);
          }
          // 2026-10-26: and the way on, to the beast's lair (the dungeon is cleared when it falls)
          if (D.beast) setTimeout(() => toast('Past the hall the tunnel goes down. Something big breathes in the dark at the bottom.'), 5200);
        } else if (ev.what === 'beast_down') {
          const B = CD.beasts[D.beast];
          toast(ev.line || `${B ? B.name : 'The beast'} falls.`); sound.quest(true);
          if (D.beast_chest) {
            const c = D.beast_chest, at = V.make(D.origin[0] + c.pos[0], D.origin[1], D.origin[2] + c.pos[2]);
            pickups.addChest(at, c.yaw, INV.rollLoot(c.table, cw.random, { cls: inventory.cls, il: levelHere(true), level: levelHere(true) }));
            setTimeout(() => note('A golden chest stands behind its bed.'), 2600);
          }
          setTimeout(() => toast(`${D.name} is cleared.`), 4400);
          story.flags.add('den:' + ev.id);                       // (round 33: the region's chapter knows)
          questLog.onClear(ev.id);
          if (questLog.events.length) afterQuest();
        }
      }
      den.events.length = 0;
      for (const ev of camps.events) {
        if (ev.what === 'wake') { if (!ev.camp.spec.lone) note(`${ev.camp.spec.name}!`); sound.shout(player.position); }
      }
      camps.events.length = 0;
      // round 13: a world boss falls (its drop lies where it fell; it comes back in a while)
      for (const ev of worldBosses.events) {
        if (ev.what === 'down') {
          if (DIS && ev.id === DIS.boss) disasterBossDown();      // (round 40: the rift folds shut)
          story.flags.add('wboss:' + ev.id);                     // (round 14: the fisher by Mirefang's reeds knows)
          toast(ev.line || 'The world boss falls.');
          sound.quest(true);
          const qs = worldBosses.at(ev.id);
          // (round 25: any world boss counts for a quest that wants it slain: a castle's lord is always there now)
          questLog.onSlay(ev.id); afterQuest();
          if (qs && qs.spec.quest) continue;                       // (round 23: a quest's boss: it stays down)
          const mins = Math.round(worldBosses.respawn / 60);
          setTimeout(() => note(`Its loot lies where it fell. It will be back in about ${mins} minutes.`), 2600);
        }
      }
      worldBosses.events.length = 0;
    }

    // ---------------------------------------------------------------- the land from above: minimap and world map
    // One picture of the whole land (1.5 px a metre: the home land, the four areas, the far hills,
    // water, walls and buildings) feeds both the minimap and the world map. Dungeons have their own.
    const mmCanvas = $('minimap'), mmCtx = mmCanvas.getContext('2d'), mmPlace = $('mm-place');
    function mapLayer(x0, z0, x1, z1, px) {
      const c = document.createElement('canvas');
      c.width = Math.round((x1 - x0) * px); c.height = Math.round((z1 - z0) * px);
      return { canvas: c, g: c.getContext('2d'), x0, z0, x1, z1, px };
    }
    const MAP_RECT = [-380, -370, 370, 370];
    const landMap = (function () {
      const m = mapLayer(MAP_RECT[0], MAP_RECT[1], MAP_RECT[2], MAP_RECT[3], 1.5), g = m.g;
      g.fillStyle = '#5b6a40'; g.fillRect(0, 0, m.canvas.width, m.canvas.height);
      const grids = ENV.terrain.slice().sort((a, b) => b.cell - a.cell).concat(Object.values(WORLD.areas).map((A) => A.terrain));
      for (const t of grids) {
        const col = bytesOf(t.c);
        for (let j = 0; j < t.nz; j++) {
          for (let i = 0; i < t.nx; i++) {
            const x = t.x0 + i * t.cell, z = t.z0 + j * t.cell;
            if (x + t.cell < m.x0 || z + t.cell < m.z0 || x > m.x1 || z > m.z1) continue;
            const k = (j * t.nx + i) * 2 * 3;
            const r = col[k], gg = col[k + 1], b = col[k + 2];
            if (!r && !gg && !b) continue;                       // a hole: another grid draws it
            g.fillStyle = `rgb(${Math.min(255, r * 1.18) | 0},${Math.min(255, gg * 1.18) | 0},${Math.min(255, b * 1.18) | 0})`;
            g.fillRect((x - m.x0) * m.px, (z - m.z0) * m.px, t.cell * m.px + 0.6, t.cell * m.px + 0.6);
          }
        }
      }
      g.fillStyle = '#4f7f88';
      const waters = (ENV.water || []).concat(...Object.values(WORLD.areas).map((A) => A.water));
      for (const w of waters) { g.beginPath(); g.arc((w.x - m.x0) * m.px, (w.z - m.z0) * m.px, w.r * m.px * 0.92, 0, Math.PI * 2); g.fill(); }
      // walls, ruins, rocks and tents (not trunks, posts or barrels: those let the camera through)
      g.fillStyle = 'rgba(44, 34, 24, 0.78)';
      for (const b of S.BLOCKS.concat(ENV.colliders, areaBlocks)) {
        if (b.cam === false || b.size[1] < 0.9 || b.color === 'floor' || b.color === 'sand' || b.size[0] > 60) continue;
        g.save();
        g.translate((b.pos[0] - m.x0) * m.px, (b.pos[2] - m.z0) * m.px);
        if (b.rot) g.rotate(-b.rot[1] * Math.PI / 180);
        g.fillRect(-b.size[0] / 2 * m.px, -b.size[2] / 2 * m.px, b.size[0] * m.px, b.size[2] * m.px);
        g.restore();
      }
      return m;
    })();
    // round 17: the Frontier's own map (the continent plan's picture, make_continent.py)
    const frontierMap = frontier && WORLD.frontier.map ? (() => {
      const img = new Image();
      img.onload = () => { if (!wmEl.hidden) drawWorldMap(); };
      img.src = WORLD.frontier.map;
      return { canvas: img, x0: frontier.x0, z0: frontier.z0, x1: frontier.x1, z1: frontier.z1 };
    })() : null;
    let wmView = null;            // 'land' | 'frontier' (the switch on the map), else where you are
    const wmFrontier = () => !!frontierMap && (!WD.AREAS.some((a) => a.kind === 'continent') || (wmView ? wmView === 'frontier' : wmFrom ? wmFrom.area === 'frontier' : inFrontier(player.position)));
    const onlyFrontier = () => !!frontierMap && !WD.AREAS.some((a) => a.kind === 'continent');    // (round 17b: the Lab's only land)
    const denMaps = {};
    function denMap(id) {
      if (denMaps[id]) return denMaps[id];
      const G = WORLD.dungeons[id], gr = G.grid, cells = bytesOf(gr.d);
      const m = mapLayer(gr.x0, gr.z0, gr.x0 + gr.nx * gr.cell, gr.z0 + gr.nz * gr.cell, 3), g = m.g;
      const floor = gr.floor.map((v) => Math.round(Math.min(1, v * 1.9) * 255)), wall = gr.floor.map((v) => Math.round(v * 0.9 * 255));
      for (let j = 0; j < gr.nz; j++) {
        for (let i = 0; i < gr.nx; i++) {
          const v = cells[j * gr.nx + i];
          if (!v) continue;
          g.fillStyle = v === 1 ? `rgb(${floor.join(',')})` : `rgb(${wall.join(',')})`;
          g.fillRect(i * gr.cell * m.px, j * gr.cell * m.px, gr.cell * m.px + 0.5, gr.cell * m.px + 0.5);
        }
      }
      g.fillStyle = '#b4532a';                                   // fires: small and dull (gold dots are bandits)
      for (const f of G.fires) { g.beginPath(); g.arc((f[0] - m.x0) * m.px, (f[2] - m.z0) * m.px, 2, 0, Math.PI * 2); g.fill(); }
      m.x0 += G.origin[0]; m.z0 += G.origin[2];                 // world positions from here on
      denMaps[id] = m;
      return m;
    }
    let mmTimer = 0, placeHtml = '';
    const POCKET_AT = (sp) => { const p = (ENV.wildlife || []).find((w) => w.species === sp); return p ? { x: p.pos[0], z: p.pos[2] } : null; };
    const HOLLOW_AT = POCKET_AT('greyhorn'), HILL_AT = POCKET_AT('shardmantis'), POND_AT = (ENV.water && ENV.water[0]) || null;
    function placeName(p) {
      if (den.active) {
        const pr = den.progress(), D = DUNGEONS[den.id];
        const beastName = D.beast && CD.beasts[D.beast] ? CD.beasts[D.beast].name : 'the beast';
        if (pr.raid) return `${D.name}<small>${pr.raid.down >= pr.raid.total ? 'Cleared' : `Guardians down ${pr.raid.down} / ${pr.raid.total}`}</small>`;
        return `${D.name}<small>${pr.beast ? 'Cleared' : pr.chief ? `${beastName} waits below` : `Chambers cleared ${pr.cleared} / ${pr.total}`}</small>`;
      }
      if (trial) return `The Rift Trial<small>level ${trial.level} · from ${trial.gate.name}</small>`;      // (round 36)
      const x = p.x, z = p.z, near = (a, r) => a && Math.hypot(x - a.x, z - a.z) < r;
      const area = WD.areaAt(x, z), here = WD.placeAt(x, z, 6);
      // (round 17b: the world is the Frontier; the dig camp's yard and arena keep their names)
      if (x > -30 && x < 30 && z > -30 && z < 30) return `The dig camp<small>${area ? area.name : 'The Dig Country'}</small>`;
      if (x >= 30 && x < 70 && z > -17 && z < 17) return `Arena<small>${area ? area.name : 'The Dig Country'}</small>`;
      if (here && here.mouth && Math.hypot(x - here.mouth.enter[0], z - here.mouth.enter[2]) < 14) return `${here.name}<small>the way in · levels ${here.levels.join('-')}</small>`;
      if (area) return here ? `${here.name}<small>${area.name}</small>` : `${area.name}<small>levels ${area.levels.join('-')}${area.perilous ? ' · perilous' : ''}</small>`;
      if (!WD.AREAS.length && x > -30 && x < 30 && z > -30 && z < 30) return 'Dig camp';
      if (WD.AREAS.length) return 'Out on the water';
      if (x >= 30 && x < 70 && z > -17 && z < 17) return 'Arena';
      if (near(HOLLOW_AT, 30)) return 'Greyhorn\'s Hollow';
      if (near(HILL_AT, 28)) return 'Ruin hill';
      if (near(POND_AT, 22)) return 'The pond';
      if (x < -40) return 'Western forest';
      if (z > 32) return 'South meadows';
      if (x > 28 && z < -30) return 'Rocky heath';
      return 'Open land';
    }
    // Where the thing you track is: a place (a dungeon: its way in), or a quest's goal. {x, z, label} or null.
    function trackTarget() {
      const id = atlas.tracked;
      if (!id) return null;
      if (id.startsWith('quest:')) {
        const qid = id.slice(6);
        const things = (clueThings.get(qid) || []).filter((t) => t.group.visible).sort((a, b) => Math.hypot(a.x - player.position.x, a.z - player.position.z) - Math.hypot(b.x - player.position.x, b.z - player.position.z));
        if (things.length) return { x: things[0].x, z: things[0].z, label: CD.quests[qid].goal.clues[things[0].k].name };       // (round 42)
        if (questLog.stage(qid) === 'active' && (denGate(CD.quests[qid]) || {}).locked) { const w = workMeanwhile(); if (w) return w; }      // (round 46)
        return WD.targetOf(CD.quests[qid], questLog.stage(qid), player.position, giverAt, questLog.following(qid));
      }
      if (id.startsWith('ws:')) {                               // round 15c: a waystone
        const st = WD.stone(id.slice(3));
        return st ? { x: st.pos[0], z: st.pos[1], label: st.name } : null;
      }
      if (id === 'event:road') return roadEvent && roadEvent.state === 'live' ? { x: roadEvent.x, z: roadEvent.z, label: roadEvent.K.name } : null;    // (round 33)
      if (id.startsWith('giver:')) {                            // round 30: someone to talk to (Where to go)
        const gid = id.slice(6), g = giverAt(gid);
        return g ? { x: g.x, z: g.z, label: (CD.quest_givers[gid] || {}).name || 'them' } : null;
      }
      const p = WD.place(id);
      if (!p) return null;
      const m = p.mouth ? p.mouth.enter : null;
      return { x: m ? m[0] : p.pos[0], z: m ? m[2] : p.pos[1], label: p.name };
    }
    function drawMouth(ctx, u, v, s = 1) {           // a dungeon's way in: a dark arch
      ctx.beginPath(); ctx.arc(u, v + 3 * s, 8 * s, Math.PI, 0); ctx.lineTo(u + 8 * s, v + 6 * s); ctx.lineTo(u - 8 * s, v + 6 * s); ctx.closePath();
      ctx.fillStyle = '#1b130d'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#e3a46a'; ctx.stroke();
    }
    function drawDiamond(ctx, u, v, r) {             // what you track: a gold diamond
      ctx.beginPath(); ctx.moveTo(u, v - r); ctx.lineTo(u + r * 0.75, v); ctx.lineTo(u, v + r); ctx.lineTo(u - r * 0.75, v); ctx.closePath();
      ctx.fillStyle = '#ffd36b'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#1a1208'; ctx.stroke();
    }
    function updateMinimap(dt) {
      mmTimer -= dt;
      if (mmTimer > 0) return;
      mmTimer = 1 / 15;
      const ctx = mmCtx, W = mmCanvas.width, R = W / 2, inside = den.active;
      const span = inside ? 34 : 60, k = R / span, p = player.position, map = inside ? denMap(den.id) : landMap;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = inside ? '#0b0806' : '#3a4a2c';
      ctx.fillRect(0, 0, W, W);
      ctx.save();
      ctx.translate(R, R);
      if (!inside && fr && fr.look) {
        // round 17: the Frontier: the pieces of ground built round you, their roads and rivers, walls and buildings
        ctx.scale(k, k);
        ctx.translate(-p.x, -p.z);
        const C2 = FR.CHUNK, reach = span * 1.5 + C2;
        for (const ch of fr.chunks.values()) if (Math.abs(ch.x0 + C2 / 2 - p.x) < reach && Math.abs(ch.z0 + C2 / 2 - p.z) < reach) ctx.drawImage(ch.mini, ch.x0, ch.z0, C2, C2);
        ctx.lineCap = 'round';
        for (const ch of fr.chunks.values()) {
          if (Math.abs(ch.x0 + C2 / 2 - p.x) > reach || Math.abs(ch.z0 + C2 / 2 - p.z) > reach) continue;
          for (const pc of frontier.pieces.get(ch.i + ',' + ch.j) || []) {
            ctx.strokeStyle = pc[5] === 'river' ? '#4f7f88' : '#a08664';
            ctx.lineWidth = pc[4];
            ctx.beginPath(); ctx.moveTo(pc[0], pc[1]); ctx.lineTo(pc[2], pc[3]); ctx.stroke();
          }
        }
        ctx.fillStyle = 'rgba(44, 34, 24, 0.78)';
        for (const b of frontierBlocks.concat(ENV.colliders)) {
          if (b.cam === false || b.color === 'floor' || b.color === 'sand' || b.size[0] > 60 || b.size[1] < 0.9 || Math.abs(b.pos[0] - p.x) > span * 1.5 || Math.abs(b.pos[2] - p.z) > span * 1.5) continue;
          ctx.save();
          ctx.translate(b.pos[0], b.pos[2]);
          if (b.rot) ctx.rotate(-b.rot[1] * Math.PI / 180);
          ctx.fillRect(-b.size[0] / 2, -b.size[2] / 2, b.size[0], b.size[2]);
          ctx.restore();
        }
      } else {
        ctx.scale(k / map.px, k / map.px);
        ctx.translate(-(p.x - map.x0) * map.px, -(p.z - map.z0) * map.px);
        ctx.drawImage(map.canvas, 0, 0);
      }
      ctx.restore();
      const at = (x, z) => [R + (x - p.x) * k, R + (z - p.z) * k];
      const dot = (x, z, r, fill) => {
        const [u, v] = at(x, z);
        if (Math.hypot(u - R, v - R) > R - 2) return;
        ctx.beginPath(); ctx.arc(u, v, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
      };
      // a landmark: drawn where it is, or on the rim pointing to it when it is further away
      const mark = (x, z, draw, rimOnly) => {
        let [u, v] = at(x, z);
        const d = Math.hypot(u - R, v - R), rim = R - 11;
        if (d > rim) { if (rimOnly === false) return; u = R + (u - R) / d * rim; v = R + (v - R) / d * rim; }
        draw(u, v, d > rim);
      };
      for (const c of cw.combatants) {
        if (c.dead || c.isPlayer || c.isDummy || Math.abs(c.ch.position.x - p.x) > span || Math.abs(c.ch.position.z - p.z) > span) continue;
        const boss = !!(c.profile && c.profile.boss);
        const fill = c.helper ? '#7fdc8f' : c.state === 'hostile' ? '#ff5b4a' : c.wild ? '#e9dfc6' : '#f2b64e';
        dot(c.ch.position.x, c.ch.position.z, boss ? 5.5 : c.wild ? 3 : 3.6, fill);
      }
      ctx.font = '700 17px "Marcellus SC", Georgia, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (inside) {
        const D = DUNGEONS[den.id];
        for (const e of D.exits) {
          mark(D.origin[0] + e.pos[0], D.origin[2] + e.pos[2], (u, v) => {
            ctx.beginPath(); ctx.arc(u, v, 6, 0, Math.PI * 2); ctx.fillStyle = '#fff1c9'; ctx.fill();
            ctx.lineWidth = 2; ctx.strokeStyle = '#7a5530'; ctx.stroke();
          });
        }
        // round 14d: the castle: chests you have not opened (once you are near), the keeper, the seal while it holds
        for (const c of pickups.items) {
          if (!c.den || c.open) continue;
          mark(c.pos.x, c.pos.z, (u, v) => {
            ctx.fillStyle = '#ffd36b'; ctx.fillRect(u - 4.5, v - 3.5, 9, 7);
            ctx.lineWidth = 1.5; ctx.strokeStyle = '#1a1208'; ctx.strokeRect(u - 4.5, v - 3.5, 9, 7);
          }, false);
        }
        for (const [a, T] of traderOf) if (a.vis) dot(a.ch.position.x, a.ch.position.z, 4.5, '#e3a46a');
        for (const [gid, a] of Object.entries(questActors)) {
          const m = questLog.marker(gid);
          if (!a || (m !== '!' && m !== '?')) continue;
          const [ink, edge] = giverInk(gid), star = starOf(gid);
          mark(a.ch.position.x, a.ch.position.z, (u, v) => {
            if (star) drawStarBurst(ctx, u, v - 12, 13, star);
            ctx.lineWidth = 4; ctx.strokeStyle = edge; ctx.strokeText(m, u, v - 9);
            ctx.fillStyle = ink; ctx.fillText(m, u, v - 9);
          });
        }
        if (D.seal && !den.sealOpen()) {
          const s = D.seal, [u, v] = at(D.origin[0] + s.x, D.origin[2] + s.z);
          if (Math.hypot(u - R, v - R) < R - 6) {
            const hx = -s.dir[1] * s.half * k, hz = s.dir[0] * s.half * k;
            ctx.beginPath(); ctx.moveTo(u - hx, v - hz); ctx.lineTo(u + hx, v + hz);
            ctx.lineWidth = 4; ctx.strokeStyle = '#b47bff'; ctx.stroke();
          }
        }
      } else {
        for (const D of Object.values(DUNGEONS)) {             // ways into dungeons: where they are, when near or found
          if (!D.mouth) continue;
          const m = D.mouth.enter, near = Math.hypot(m[0] - p.x, m[2] - p.z) < span * 1.6;
          if (near || (atlas.has(D.id) && Math.hypot(m[0] - p.x, m[2] - p.z) < 160)) mark(m[0], m[2] - 3, (u, v) => drawMouth(ctx, u, v, 0.8), near ? undefined : false);
        }
        for (const v of nodeVis.values()) {                    // round 16: trees, rocks and ore near you (standing ones)
          if (!v.up || !v.up.visible || Math.hypot(v.n.pos[0] - p.x, v.n.pos[1] - p.z) > span * 1.2) continue;
          const kind = BU.NODES[v.n.type].kind;
          if (kind === 'breakable' || kind === 'crop') continue;   // (round 17c: barrels and crates: plain to see, no dots; round 32: fields too)
          dot(v.n.pos[0], v.n.pos[1], kind === 'tree' ? 2.4 : 3, kind === 'tree' ? '#6fae5a' : v.n.type === 'copper' ? '#3fae8c' : v.n.type === 'iron' ? '#c06a3e' : '#b8b2a8');
        }
        for (const p2 of builds.pieces) if (Math.hypot(p2.x - p.x, p2.z - p.z) < span * 1.2) dot(p2.x, p2.z, 2.2, '#e3c08a');
        for (const st of WD.STONES) {                          // round 15c: waystones near you
          const d = Math.hypot(st.pos[0] - p.x, st.pos[1] - p.z);
          if (d < span * 1.6) mark(st.pos[0], st.pos[1], (u, v) => drawStone(ctx, u, v, 0.85, atlas.knowsStone(st.id), false), false);
        }
        for (const [a, T] of traderOf) if (a.vis) dot(a.ch.position.x, a.ch.position.z, 4.5, '#e3a46a');
        for (const gid of Object.keys(QUEST_GIVERS)) {
          const m = questLog.marker(gid), g = giverAt(gid);
          if (!g) continue;
          const far = Math.hypot(g.x - p.x, g.z - p.z);
          if (!m || m === '…') { if (questActors[gid]) dot(g.x, g.z, 4, '#ffe2b8'); continue; }
          if (far > 220) continue;                                // far off: the world map shows them
          const [ink, edge] = giverInk(gid), star = starOf(gid);
          mark(g.x, g.z, (u, v) => {
            if (star) drawStarBurst(ctx, u, v - 2, 13, star);
            ctx.lineWidth = 4; ctx.strokeStyle = edge; ctx.strokeText(m, u, v + 1);
            ctx.fillStyle = ink; ctx.fillText(m, u, v + 1);
          });
        }
      }
      const tt = trackTarget();
      if (tt && !inside) mark(tt.x, tt.z, (u, v, rim) => drawDiamond(ctx, u, v, rim ? 7 : 8));
      // you: an arrow the way you face
      ctx.save();
      ctx.translate(R, R);
      ctx.rotate(Math.PI - player.facingYaw);
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath();
      ctx.fillStyle = '#fff6e4'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1a1208'; ctx.stroke();
      ctx.restore();
      const html = placeName(p);
      if (html !== placeHtml) { placeHtml = html; mmPlace.innerHTML = html; }
    }

    // The world map (M, or click the minimap): the whole land, the places you have found, the quests'
    // goals; click a place (on the map or in the list) to track it. A tracked place shows on the
    // minimap's rim and as a marker in the world with its distance.
    const wmEl = $('worldmap'), wmCanvas = $('wm-canvas'), wmCtx = wmCanvas.getContext('2d'), wmList = $('wm-list');
    // Round 22 (owner, 2026-11-29: "blue quest givers should be blue on the map"): a giver's ! on the maps in the colour it
    // has over their head: gold for a quest, blue for a bounty (.qmark.bounty).
    const giverInk = (gid) => (questLog.markerKind(gid) === 'bounty' ? ['#8fd8ff', '#0d2c40'] : ['#ffd36b', '#1a1208']);
    // Round 26: a turning star behind the story's marks (gold) and your path's (violet) on the minimap and the world map.
    const starOf = (gid) => ({ story: [255, 210, 90], path: [200, 160, 255] })[questLog.markerKind(gid)] || null;
    function drawStarBurst(ctx, u, v, r, [cr, cg, cb]) {
      const turn = (performance.now() / 1000) * 0.6, n = 8;
      ctx.save();
      const glow = ctx.createRadialGradient(u, v, 0, u, v, r);
      glow.addColorStop(0, `rgba(${cr},${cg},${cb},0.75)`); glow.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const a = turn + (i * Math.PI) / n, rr = i % 2 ? r * 0.38 : r;
        ctx.lineTo(u + Math.cos(a) * rr, v + Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    const KIND_NAMES = { town: 'Town', camp: 'Camp', ruin: 'Ruin', dungeon: 'Dungeon', lair: 'Lair', landmark: 'Landmark' };
    let wmHit = [];                                             // [{id, u, v}] for clicks
    // round 15c: opened from a waystone (`from`), the map is for travelling: the stones you have touched
    let wmFrom = null;
    // Round 22 (owner, 2026-11-29: "shpuld be able to zoom in on the map"): zoom (wheel, pinch, + and -), drag to look round.
    // wmZoom 1 shows the whole land; wmCx, wmCz: the middle of the view (null: the land's middle).
    let wmZoom = 1, wmCx = null, wmCz = null, wmMoved = false, wmFresh = false;
    const WM_ZOOM_MAX = 8;
    const wmMapNow = () => (wmFrontier() ? frontierMap : landMap);
    // the canvas drawn at its size on screen (sharp when zoomed, and a click lands where it looks)
    function wmFit() {
      const r = wmCanvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(200, Math.round(r.width * dpr)), H = Math.max(160, Math.round(r.height * dpr));
      if (wmCanvas.width !== W || wmCanvas.height !== H) { wmCanvas.width = W; wmCanvas.height = H; }
    }
    // the view: metres to canvas pixels (`k`), and both ways between a place and the canvas
    function wmFrame(m) {
      const W = wmCanvas.width, H = wmCanvas.height, mw = m.x1 - m.x0, mh = m.z1 - m.z0;
      const k = Math.min(W / mw, H / mh) * wmZoom, hw = W / 2 / k, hh = H / 2 / k;
      let cx = wmCx === null ? (m.x0 + m.x1) / 2 : wmCx, cz = wmCz === null ? (m.z0 + m.z1) / 2 : wmCz;
      cx = mw / 2 > hw ? Math.min(m.x1 - hw, Math.max(m.x0 + hw, cx)) : (m.x0 + m.x1) / 2;       // (never past the land's edge)
      cz = mh / 2 > hh ? Math.min(m.z1 - hh, Math.max(m.z0 + hh, cz)) : (m.z0 + m.z1) / 2;
      wmCx = cx; wmCz = cz;
      return { k, at: (x, z) => [(x - cx) * k + W / 2, (z - cz) * k + H / 2], to: (u, v) => [cx + (u - W / 2) / k, cz + (v - H / 2) / k] };
    }
    // zoom by `f` keeping the point under (u, v) where it is
    function wmZoomAt(f, u, v) {
      const m = wmMapNow(), [wx, wz] = wmFrame(m).to(u, v);
      const z2 = Math.min(WM_ZOOM_MAX, Math.max(1, wmZoom * f));
      if (Math.abs(z2 - wmZoom) < 1e-3) return;
      wmZoom = z2;
      const W = wmCanvas.width, H = wmCanvas.height, k2 = Math.min(W / (m.x1 - m.x0), H / (m.z1 - m.z0)) * wmZoom;
      wmCx = wx - (u - W / 2) / k2; wmCz = wz - (v - H / 2) / k2;
      drawWorldMap();
    }
    function wmZoomButtons() {
      $('wm-zoom-in').disabled = wmZoom >= WM_ZOOM_MAX - 1e-3;
      $('wm-zoom-out').disabled = wmZoom <= 1 + 1e-3;
    }
    function setWorldMap(open, from = null) {
      if (open && wmEl.hidden) { wmView = null; wmZoom = 1; wmCx = wmCz = null; wmFresh = true; }      // (round 17: a fresh map shows where you are; round 22: all of it)
      wmFrom = open ? from : null;
      wmEl.classList.toggle('travelling', !!wmFrom);
      $('wm-title').textContent = wmFrom ? 'Waystones' : 'The world';
      $('wm-hint').textContent = wmFrom ? 'Pick a waystone you have touched, on the map or in the list, to travel there. Touch more stones out in the land to travel to them too.'
        : 'Click a place, on the map or in the list, to track it: a gold marker shows the way. Gold diamonds: quests you took. Pins: where to go next. Land you have not seen lies under fog. Drag to look round; the wheel or + and \u2212 zoom.';
      $('wm-all').hidden = !!wmFrom;
      if (open === !wmEl.hidden) { if (open) { drawWorldMap(); renderWorldList(); } return; }
      wmEl.hidden = !open;
      if (open) { openPanel(null); setShop(false); closeDialog(); drawWorldMap(); renderWorldList(); freeMouse(); }
    }
    // Round 24: a castle on the world map: a little keep with battlements, in stone grey with a dark edge.
    function drawCapital(ctx, u, v, fs) {
      ctx.save();
      ctx.beginPath(); ctx.arc(u, v, 9 * fs, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe2a0'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#1a1208'; ctx.stroke();
      ctx.beginPath();                                        // a crown
      const w = 6 * fs, h = 5 * fs, y0 = v + 2.5 * fs;
      ctx.moveTo(u - w, y0); ctx.lineTo(u - w, y0 - h); ctx.lineTo(u - w / 2, y0 - h * 0.45); ctx.lineTo(u, y0 - h * 1.15);
      ctx.lineTo(u + w / 2, y0 - h * 0.45); ctx.lineTo(u + w, y0 - h); ctx.lineTo(u + w, y0); ctx.closePath();
      ctx.fillStyle = '#b8862a'; ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }
    function drawCastle(ctx, u, v, fs) {
      const w = 7 * fs, h = 6 * fs, t = 2.2 * fs;
      ctx.beginPath();
      ctx.moveTo(u - w, v + h); ctx.lineTo(u - w, v - h);
      for (let k = 0; k < 3; k++) { const x0 = u - w + k * (2 * w / 3); ctx.lineTo(x0 + w / 3 - 0.5, v - h); ctx.lineTo(x0 + w / 3 - 0.5, v - h + t); ctx.lineTo(x0 + 2 * w / 3, v - h + t); ctx.lineTo(x0 + 2 * w / 3, v - h); }
      ctx.lineTo(u + w, v + h); ctx.closePath();
      ctx.fillStyle = '#d8cdb8'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1a1208'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(u - 1.8 * fs, v + h); ctx.lineTo(u - 1.8 * fs, v + 0.5 * fs); ctx.arc(u, v + 0.5 * fs, 1.8 * fs, Math.PI, 0); ctx.lineTo(u + 1.8 * fs, v + h);
      ctx.fillStyle = '#1a1208'; ctx.fill();
    }
    function drawStone(ctx, u, v, s, known, here) {             // a waystone: a teal standing stone
      ctx.beginPath(); ctx.moveTo(u - 3.6 * s, v + 6 * s); ctx.lineTo(u - 2.8 * s, v - 6 * s); ctx.lineTo(u + 2.4 * s, v - 7 * s); ctx.lineTo(u + 3.6 * s, v + 6 * s); ctx.closePath();
      ctx.fillStyle = here ? '#fff6e4' : known ? '#7fe3dc' : 'rgba(127, 170, 168, 0.55)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#0d1d1e'; ctx.stroke();
    }
    // ---------------------------------------------------------------- round 30: fog, region levels, where to go
    // Owner, 2026-12-01: "show on map cities, travel stones, dungeons and quests you already took, and where to go. put fog
    // of war on the map, just let it peak through the map a bit without any points." The Frontier's map now shows towns and
    // castles, waystones and dungeons in the land you have seen, your quests' goals, and Where to go; the rest (camps, ruins,
    // lairs, territories, quests on offer) only with "Show everything". Land you have not seen lies under a fog.
    let wmAll = false;                                          // "Show everything"
    const CITY = (pl) => pl.kind === 'town' || pl.kind === 'castle' || !!pl.capital;
    const fogShown = () => !!(atlas.fog && WD.FOG);
    // the fog: one pixel a 32 m square, blurred up and given a cloudy grain (made again only when you have seen more)
    const fogPic = { small: null, big: null, cloud: null, rev: -1, of: null };
    function fogPicture() {
      const G = WD.FOG;
      if (!fogPic.small) {
        fogPic.small = document.createElement('canvas'); fogPic.small.width = G.nx; fogPic.small.height = G.nz;
        fogPic.big = document.createElement('canvas'); fogPic.big.width = G.nx * 6; fogPic.big.height = G.nz * 6;
        // the cloud: soft blotches of lighter and darker mist (always the same)
        const cl = document.createElement('canvas'); cl.width = fogPic.big.width; cl.height = fogPic.big.height;
        const c2 = cl.getContext('2d');
        c2.fillStyle = 'rgba(16, 30, 33, 0.82)'; c2.fillRect(0, 0, cl.width, cl.height);
        let sd = 30;
        const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        for (let k = 0; k < 340; k++) {
          const x = rnd() * cl.width, y = rnd() * cl.height, r = 14 + rnd() * 46, light = rnd() < 0.5;
          const g = c2.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, light ? 'rgba(70, 92, 96, 0.16)' : 'rgba(6, 14, 16, 0.14)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          c2.fillStyle = g; c2.beginPath(); c2.arc(x, y, r, 0, Math.PI * 2); c2.fill();
        }
        fogPic.cloud = cl;
      }
      if (fogPic.rev === atlas.fogRev && fogPic.of === atlas) return fogPic.big;
      fogPic.rev = atlas.fogRev; fogPic.of = atlas;
      const sc = fogPic.small.getContext('2d'), img = sc.createImageData(G.nx, G.nz);
      for (let k = 0; k < G.nx * G.nz; k++) img.data[k * 4 + 3] = atlas.fog[k >> 3] & (1 << (k & 7)) ? 0 : 255;
      sc.putImageData(img, 0, 0);
      const bc = fogPic.big.getContext('2d');
      bc.globalCompositeOperation = 'source-over';
      bc.clearRect(0, 0, fogPic.big.width, fogPic.big.height);
      bc.imageSmoothingEnabled = true; bc.imageSmoothingQuality = 'high';
      try { bc.filter = 'blur(5px)'; } catch (e) { /* (an old browser: a harder edge) */ }
      bc.drawImage(fogPic.small, 0, 0, fogPic.big.width, fogPic.big.height);
      try { bc.filter = 'none'; } catch (e) { /* */ }
      bc.globalCompositeOperation = 'source-in';
      bc.drawImage(fogPic.cloud, 0, 0);
      bc.globalCompositeOperation = 'source-over';
      return fogPic.big;
    }
    function drawFog(ctx, at) {
      if (!fogShown()) return;
      const G = WD.FOG, pic = fogPicture(), [u0, v0] = at(G.x0, G.z0), [u1, v1] = at(G.x0 + G.nx * G.cell, G.z0 + G.nz * G.cell);
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(pic, u0, v0, u1 - u0, v1 - v0); ctx.restore();
    }
    // a mark shows on the Frontier's map only in land you have seen
    const seenOnMap = (x, z) => !fogShown() || atlas.seen(x, z);
    // how a region's levels sit with yours: [colour, words]
    function fitOf(levels) {
      const L = progress.level, [lo, hi] = levels;
      if (L >= lo && L <= hi) return ['#a8e890', 'fits your level'];
      if (L < lo) return lo - L <= 3 ? ['#ffd36b', 'a little above you'] : ['#ff8f72', 'too strong for you yet'];
      return ['#b9b2a4', 'below your level'];
    }
    // each region's name goes at its most inland point (the corner furthest from its edge), worked out once
    let regionSpots = null;
    function frontierRegionSpots() {
      if (regionSpots || !frontier) return regionSpots || [];
      const L = frontier, NX = L.nx + 1, n = NX * (L.nz + 1), d = new Int16Array(n).fill(-1), q = [];
      const segOf = (k) => L.bs[k] >> 4;
      for (let k = 0; k < n; k++) {
        const sg = segOf(k);
        if (sg === 15) continue;
        const i = k % NX, j = Math.floor(k / NX);
        const edge = i === 0 || j === 0 || i === L.nx || j === L.nz || segOf(k - 1) !== sg || segOf(k + 1) !== sg || segOf(k - NX) !== sg || segOf(k + NX) !== sg;
        if (edge) { d[k] = 0; q.push(k); }
      }
      for (let h = 0; h < q.length; h++) {
        const k = q[h], i = k % NX, j = Math.floor(k / NX);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, c = j + dj;
          if (a < 0 || c < 0 || a > L.nx || c > L.nz) continue;
          const kk = c * NX + a;
          if (d[kk] < 0 && segOf(kk) === segOf(k)) { d[kk] = d[k] + 1; q.push(kk); }
        }
      }
      const best = {};
      for (let k = 0; k < n; k++) { const sg = segOf(k); if (sg !== 15 && (!best[sg] || d[k] > best[sg].d)) best[sg] = { d: d[k], k }; }
      regionSpots = Object.entries(best).map(([sg, b]) => {
        const seg = L.segments[+sg];
        return seg ? { id: seg.id, x: L.x0 + (b.k % NX) * L.cell, z: L.z0 + Math.floor(b.k / NX) * L.cell } : null;
      }).filter(Boolean);
      return regionSpots;
    }
    function drawRegionNames(ctx, at, fs) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = wmZoom >= 3 ? 0.5 : 0.92;
      const W2 = ctx.canvas.width;
      for (const sp of frontierRegionSpots()) {
        const a = WD.AREAS.find((x) => x.id === sp.id);
        if (!a || !a.levels) continue;
        const [ink] = fitOf(a.levels);
        let [u, v] = at(sp.x, sp.z);
        ctx.font = `400 ${Math.round(16 * fs)}px "Marcellus SC", Georgia, serif`;
        const half = ctx.measureText(a.name).width / 2 + 6 * fs;
        if (u < 0 || u > W2 || v < 0 || v > ctx.canvas.height) continue;           // (its middle is off the view: not drawn)
        u = Math.min(W2 - half, Math.max(half, u));                // (never cut off at the map's edge)
        ctx.lineWidth = 3.6 * fs; ctx.strokeStyle = 'rgba(9, 18, 18, 0.85)'; ctx.strokeText(a.name, u, v - 7 * fs);
        ctx.fillStyle = atlas.areas.has(a.id) ? '#f6ecd8' : '#d9c8a8'; ctx.fillText(a.name, u, v - 7 * fs);
        ctx.font = `700 ${Math.round(12 * fs)}px "Barlow Semi Condensed", Arial, sans-serif`;
        const line = `levels ${a.levels.join('\u2013')}`;
        ctx.lineWidth = 3.2 * fs; ctx.strokeText(line, u, v + 8 * fs);
        ctx.fillStyle = ink; ctx.fillText(line, u, v + 8 * fs);
      }
      ctx.restore();
    }
    // Where to go: the story's next step, the region that fits your level, quests for your level near you.
    // [{id (what tracking it follows), kind: 'story' | 'level' | 'quests', title, sub, x, z}]
    function whereToGo() {
      const out = [], L = progress.level, pos = player.position;
      const main = questLog.currentMain();
      if (main) {
        const q = CD.quests[main], st = questLog.stage(main);
        if (st === 'offered') {
          const g = giverAt(q.giver), who = (CD.quest_givers[q.giver] || {}).name || 'them';
          if (g) out.push({ id: 'giver:' + q.giver, kind: 'story', title: `Story: ${q.name}`, sub: `Talk to ${who}${q.level && q.level > L + 1 ? ` (best at level ${q.level})` : ''}`, x: g.x, z: g.z });
        } else {
          const g = WD.targetOf(q, st, pos, giverAt, questLog.following(main));
          const dl = st === 'active' ? denTask(q) : null;
          if (g) out.push({ id: 'quest:' + main, kind: 'story', title: `Story: ${q.name}`, sub: dl ? dl.text : st === 'ready' ? `Go back to ${(CD.quest_givers[QuestLogHandIn(main)] || {}).name || 'them'}` : q.goal.label, x: g.x, z: g.z });
        }
      }
      // the region that fits your level (the newest one you are ready for)
      const fits = WD.AREAS.filter((a) => a.kind !== 'continent' && a.levels && L >= a.levels[0] && L <= a.levels[1]).sort((a, b) => b.levels[0] - a.levels[0]);
      if (fits.length && !(fits.length === 1 && WD.areaAt(pos.x, pos.z) === fits[0] && out.length)) {
        const a = fits[0];
        const far = (p) => Math.hypot(p.pos[0] - pos.x, p.pos[1] - pos.z) - (p.capital ? 1e5 : 0) - (p.kind === 'town' ? 1e4 : 0);
        const towns = WD.PLACES.filter((p) => p.area === a.id && CITY(p)).sort((p1, p2) => far(p1) - far(p2));      // (its capital, else its nearest town)
        const stone = WD.STONES.find((st) => st.area === a.id);
        const to = towns[0] ? { id: towns[0].id, x: towns[0].pos[0], z: towns[0].pos[1], name: towns[0].name } : stone ? { id: 'ws:' + stone.id, x: stone.pos[0], z: stone.pos[1], name: stone.name } : null;
        if (to) out.push({ id: to.id, kind: 'level', title: `Fits your level: ${a.name}`, sub: `Levels ${a.levels.join('\u2013')} \u00b7 ${WD.areaAt(pos.x, pos.z) === a ? 'you are here' : 'head for ' + to.name}`, x: to.x, z: to.z });
      }
      // quests on offer for your level, the nearest giver
      let best = null;
      for (const gid of Object.keys(QUEST_GIVERS)) {
        if (questLog.marker(gid) !== '!' || questLog.markerKind(gid) === 'bounty' || (main && CD.quests[main].giver === gid)) continue;
        const q = CD.quests[questLog.questOf(gid)], ga = WD.areaAt(...giverXZ(gid)), lv = q && (q.level || (ga && ga.levels ? ga.levels[0] : 0));
        if (lv && (lv > L + 2 || lv < L - 6)) continue;
        const g = giverAt(gid);
        if (!g) continue;
        const d = Math.hypot(g.x - pos.x, g.z - pos.z);
        if (!best || d < best.d) best = { gid, g, d, q };
      }
      if (best) {
        const npc = (WD.W.npcs || []).find((n) => n.id === best.gid), pl = npc && npc.place ? WD.place(npc.place) : null;
        out.push({ id: 'giver:' + best.gid, kind: 'quests', title: `Quests for your level: ${(CD.quest_givers[best.gid] || {}).name || 'someone'}`, sub: `${pl ? pl.name + ' \u00b7 ' : ''}${Math.round(best.d)} m away`, x: best.g.x, z: best.g.z });
      }
      return out;
    }
    const giverXZ = (gid) => { const g = giverAt(gid); return g ? [g.x, g.z] : [0, 0]; };
    const QuestLogHandIn = (id) => CD.quests[id].turn_in || CD.quests[id].giver;
    // a Where to go pin: a tall gold pin with a star (the story), green (your level) or pale (quests)
    function drawGoPin(ctx, u, v, fs, kind, tracked) {
      const col = { story: ['#ffd36b', '#8d5a1d'], level: ['#a8e890', '#2c5a22'], quests: ['#fff1c9', '#6d5634'] }[kind];
      ctx.save();
      const t = performance.now() / 1000, r = (11 + Math.sin(t * 3) * 1.5) * fs;
      if (kind === 'story') drawStarBurst(ctx, u, v - 22 * fs, 18 * fs, [255, 210, 90]);
      ctx.beginPath(); ctx.ellipse(u, v, 7 * fs, 3 * fs, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0, 0, 0, 0.35)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(u, v); ctx.lineTo(u - 7 * fs, v - 14 * fs); ctx.arc(u, v - 22 * fs, 9 * fs, Math.PI * 0.8, Math.PI * 0.2); ctx.closePath();
      ctx.fillStyle = col[0]; ctx.fill(); ctx.lineWidth = 2.2 * fs; ctx.strokeStyle = '#1a1208'; ctx.stroke();
      ctx.beginPath(); ctx.arc(u, v - 22 * fs, 3.6 * fs, 0, Math.PI * 2); ctx.fillStyle = col[1]; ctx.fill();
      if (tracked) { ctx.beginPath(); ctx.arc(u, v - 10 * fs, r + 8 * fs, 0, Math.PI * 2); ctx.lineWidth = 2.5 * fs; ctx.strokeStyle = 'rgba(255, 211, 107, 0.9)'; ctx.stroke(); }
      ctx.restore();
    }
    function drawWorldMap() {
      wmFit();
      const W2 = wmCanvas.width, H2 = wmCanvas.height, onFrontier = wmFrontier(), m = onFrontier ? frontierMap : landMap;
      if (wmFresh) {               // (round 22: on a tall screen, an upright phone, the map opens filling it, round where you are)
        wmFresh = false;
        const mw = m.x1 - m.x0, mh = m.z1 - m.z0, cover = Math.max(W2 / mw, H2 / mh) / Math.min(W2 / mw, H2 / mh);
        if (cover > 1.3 && !den.active) { wmZoom = Math.min(cover, 3); wmCx = player.position.x; wmCz = player.position.z; }
      }
      const onMap = (x, z) => x >= m.x0 && x <= m.x1 && z >= m.z0 && z <= m.z1;
      const sw = $('wm-switch');
      if (sw) { sw.hidden = !frontierMap || onlyFrontier(); sw.textContent = onFrontier ? 'Show the home lands' : 'Show the Frontier'; }
      // on a small screen the map is shrunk: draw names and marks bigger so they stay readable
      const fs = Math.min(2.4, Math.max(1, W2 / Math.max(1, wmCanvas.clientWidth || W2) * 0.85));
      const F = wmFrame(m), k = F.k, at = F.at;
      const ctx = wmCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#0d2426'; ctx.fillRect(0, 0, W2, H2);
      const [iu, iv] = at(m.x0, m.z0);
      ctx.imageSmoothingQuality = 'high';
      if (!m.canvas.width && !m.canvas.naturalWidth) { /* (the picture is still loading) */ } else ctx.drawImage(m.canvas, iu, iv, (m.x1 - m.x0) * k, (m.z1 - m.z0) * k);
      // round 22: zoomed in, the rivers and roads drawn sharp over the picture
      if (onFrontier && wmZoom >= 1.8) {
        const FR = CD.world.frontier || {}, line = (pts, w, col) => {
          ctx.beginPath(); pts.forEach(([x, z], i) => { const [u, v] = at(x, z); if (i) ctx.lineTo(u, v); else ctx.moveTo(u, v); });
          ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
        };
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const r of FR.rivers || []) line(r.points, Math.max(1.6 * fs, r.width * k), 'rgba(92, 170, 205, 0.9)');
        for (const r of FR.roads || []) {
          const pts = r.points || r, w = r.kind === 'trail' ? 2.4 : 4.2;
          line(pts, Math.max((r.kind === 'trail' ? 1.6 : 2.6) * fs, w * k) + 2 * fs, 'rgba(40, 28, 14, 0.55)');
          line(pts, Math.max((r.kind === 'trail' ? 1.6 : 2.6) * fs, w * k), r.kind === 'trail' ? 'rgba(214, 190, 142, 0.85)' : 'rgba(232, 206, 150, 0.95)');
        }
      }
      // areas you have not been to yet lie under a veil
      for (const a of onFrontier ? [] : WD.AREAS.filter((x) => x.kind !== 'continent')) {
        const [x0, x1, z0, z1] = a.rect, [u0, v0] = at(x0, z0), [u1, v1] = at(x1, z1);
        const been = atlas.areas.has(a.id);
        if (!been) { ctx.fillStyle = 'rgba(9, 29, 31, 0.55)'; ctx.fillRect(u0, v0, u1 - u0, v1 - v0); }
        ctx.font = `400 ${Math.round(19 * fs)}px "Marcellus SC", Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(9, 20, 20, 0.9)';
        const label = `${a.name} · levels ${a.levels.join('-')}`;
        ctx.strokeText(label, (u0 + u1) / 2, v0 + 6); ctx.fillStyle = been ? '#f1e8d8' : '#c9b597'; ctx.fillText(label, (u0 + u1) / 2, v0 + 6);
      }
      wmHit = [];
      // round 20: the natural barriers (thickets, hedges, bogs, deadfall, ridges): the land's own, always shown
      for (const b of onFrontier && frontier ? frontier.barriers : []) {
        const K = frontier.barKinds[b.kind];
        ctx.beginPath();
        for (const [x, z, r] of b.discs) { const [u, v] = at(x, z), R = Math.max(1.2, r * k); ctx.moveTo(u + R, v); ctx.arc(u, v, R, 0, Math.PI * 2); }
        ctx.fillStyle = (K && K.map) || 'rgba(40, 60, 36, 0.8)';
        ctx.fill();
      }
      // round 19: whose ground is whose, in the regions you have been to: bandit holds red, beast grounds amber
      for (const t of onFrontier && wmAll ? (WD.W.territories || []) : []) {          // (round 30: only with "Show everything")
        if (!atlas.areas.has(t.area) || !onMap(t.pos[0], t.pos[1]) || !seenOnMap(t.pos[0], t.pos[1])) continue;
        const [u, v] = at(t.pos[0], t.pos[1]);
        ctx.beginPath(); ctx.arc(u, v, Math.max(6 * fs, t.r * k), 0, Math.PI * 2);
        ctx.fillStyle = t.kind === 'bandit_hold' ? 'rgba(214, 72, 52, 0.28)' : 'rgba(232, 160, 60, 0.24)'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = t.kind === 'bandit_hold' ? 'rgba(255, 120, 96, 0.8)' : 'rgba(255, 200, 120, 0.75)'; ctx.stroke();
      }
      // round 30: the fog over land you have not seen, then the regions' names and levels (coloured by how they fit you)
      if (onFrontier) { drawFog(ctx, at); drawRegionNames(ctx, at, fs); }
      // (round 40) the rifts: open ones a violet diamond, closed ones a pale ring
      for (const sc of onFrontier ? SCARS : []) {
        const st = scarState(sc);
        if (st === 'dormant' || !onMap(sc.pos[0], sc.pos[2])) continue;
        const [u, v] = at(sc.pos[0], sc.pos[2]), R = 7 * fs;
        ctx.beginPath();
        if (st === 'open') { ctx.moveTo(u, v - R); ctx.lineTo(u + R * 0.75, v); ctx.lineTo(u, v + R); ctx.lineTo(u - R * 0.75, v); ctx.closePath(); ctx.fillStyle = '#b47cff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1a0f26'; ctx.stroke(); }
        else { ctx.arc(u, v, R * 0.6, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(214, 196, 240, 0.85)'; ctx.stroke(); }
      }
      ctx.font = `600 ${Math.round(14 * fs)}px "Barlow Semi Condensed", Arial, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      for (const pl of WD.PLACES) {
        if (!onMap(pl.pos[0], pl.pos[1])) continue;
        const m2 = pl.mouth ? pl.mouth.enter : null, [px, pz] = m2 ? [m2[0], m2[2]] : [pl.pos[0], pl.pos[1]];
        // (round 30: on the Frontier, towns, castles and dungeons in land you have seen; the rest only with "Show everything")
        const main = CITY(pl) || pl.kind === 'dungeon';
        if (onFrontier ? (!seenOnMap(px, pz) || !(atlas.has(pl.id) || main) || (!main && !wmAll) || pl.kind === 'territory' && !wmAll) : !atlas.has(pl.id)) continue;
        const [u, v] = at(px, pz);
        if (pl.kind === 'dungeon') drawMouth(ctx, u, v - 3 * fs, 0.75 * fs);
        else if (pl.kind === 'castle') drawCastle(ctx, u, v, fs);          // (round 24: castles)
        else if (pl.capital) drawCapital(ctx, u, v, fs);                     // (round 26: the two capitals, bigger, with a crown)
        else {
          ctx.beginPath(); ctx.arc(u, v, 5.5 * fs, 0, Math.PI * 2);
          // (round 13: a world boss's lair in red)
          ctx.fillStyle = pl.boss || pl.territory === 'bandit_hold' ? '#ff7a5a' : pl.territory ? '#f0a848' : pl.kind === 'town' || pl.kind === 'camp' ? '#ffe2a0' : pl.kind === 'ruin' ? '#cfe1e6' : '#f1e8d8'; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = '#1a1208'; ctx.stroke();
        }
        if (atlas.isTracked(pl.id)) { ctx.beginPath(); ctx.arc(u, v, 12 * fs, 0, Math.PI * 2); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffd36b'; ctx.stroke(); }
        const label = pl.territory ? `${pl.name} (${pl.holds})` : pl.name;          // (round 19: what holds a territory)
        // (round 30: towns always named; dungeons once zoomed in a little; the rest closer in)
        const named = !onFrontier || CITY(pl) || atlas.isTracked(pl.id) || (pl.kind === 'dungeon' ? wmZoom >= 1.5 : wmZoom >= 2.2);
        if (named) {
          ctx.font = CITY(pl) && onFrontier ? `700 ${Math.round((pl.capital ? 15.5 : 14) * fs)}px "Barlow Semi Condensed", Arial, sans-serif` : `600 ${Math.round(13 * fs)}px "Barlow Semi Condensed", Arial, sans-serif`;
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(9, 20, 20, 0.9)'; ctx.strokeText(label, u + 9 * fs, v);
          ctx.fillStyle = pl.kind === 'dungeon' ? '#f0c9a0' : '#f1e8d8'; ctx.fillText(label, u + 9 * fs, v);
        }
        wmHit.push({ id: pl.id, u, v });
      }
      // round 15c: the waystones: the ones you touched bright (named when you travel), others once you have been there
      for (const st of WD.STONES) {
        const known = atlas.knowsStone(st.id);
        if (onFrontier ? !(known || seenOnMap(st.pos[0], st.pos[1])) : (!known && st.area && !atlas.areas.has(st.area))) continue;      // (round 30: in land you have seen)
        if (!onMap(st.pos[0], st.pos[1])) continue;
        const [u, v] = at(st.pos[0], st.pos[1]), here = wmFrom && wmFrom.id === st.id;
        drawStone(ctx, u, v, (wmFrom && known ? 1.25 : 0.95) * fs, known, here);
        if (atlas.isTracked('ws:' + st.id)) { ctx.beginPath(); ctx.arc(u, v, 12 * fs, 0, Math.PI * 2); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffd36b'; ctx.stroke(); }
        if ((wmFrom && known) || (!wmFrom && onFrontier && wmZoom >= 2.2)) {
          ctx.font = `600 ${Math.round(12.5 * fs)}px "Barlow Semi Condensed", Arial, sans-serif`;
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(9, 20, 20, 0.9)'; ctx.strokeText(here ? 'You are here' : st.name, u + 9 * fs, v);
          ctx.fillStyle = here ? '#fff6e4' : '#9ff0ea'; ctx.fillText(here ? 'You are here' : st.name, u + 9 * fs, v);
        }
        wmHit.push({ id: 'ws:' + st.id, u, v });
      }
      // quest goals and givers with something for you
      ctx.font = `700 ${Math.round(16 * fs)}px "Marcellus SC", Georgia, serif`; ctx.textAlign = 'center';
      // (round 30: the quests you took show wherever their goal is, fog or not: you were told where to go)
      for (const t of questLog.tracked()) {
        const g = WD.targetOf(CD.quests[t.id], questLog.stage(t.id), player.position, giverAt, questLog.following(t.id));
        if (!g || !onMap(g.x, g.z)) continue;
        const [u, v] = at(g.x, g.z), mine = atlas.tracked === 'quest:' + t.id;
        drawDiamond(ctx, u, v, (mine ? 8 : 5.5) * fs);
        if (mine || wmZoom >= 1.6) {
          ctx.save(); ctx.font = `600 ${Math.round(12 * fs)}px "Barlow Semi Condensed", Arial, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(9, 20, 20, 0.9)'; ctx.strokeText(t.name, u + 10 * fs, v); ctx.fillStyle = '#ffe7a6'; ctx.fillText(t.name, u + 10 * fs, v);
          ctx.restore();
        }
        wmHit.push({ id: 'quest:' + t.id, u, v });
      }
      for (const gid of Object.keys(QUEST_GIVERS)) {
        const mk = questLog.marker(gid), g = giverAt(gid);
        if (!g || (mk !== '!' && mk !== '?') || !onMap(g.x, g.z)) continue;
        if (onFrontier && mk === '!' && (!wmAll || !seenOnMap(g.x, g.z))) continue;     // (round 30: quests on offer: "Show everything")
        const [u, v] = at(g.x, g.z), [ink, edge] = giverInk(gid), star = starOf(gid);
        if (star) drawStarBurst(ctx, u, v - 16 * fs, 15 * fs, star);
        ctx.lineWidth = 4; ctx.strokeStyle = edge; ctx.strokeText(mk, u, v - 12 * fs); ctx.fillStyle = ink; ctx.fillText(mk, u, v - 12 * fs);
      }
      // round 30: where to go (the story's next step, the region for your level, quests for your level)
      if (onFrontier && !wmFrom) {
        for (const w of whereToGo()) {
          if (!onMap(w.x, w.z)) continue;
          const [u, v] = at(w.x, w.z);
          drawGoPin(ctx, u, v, fs * (w.kind === 'story' ? 1 : 0.85), w.kind, atlas.isTracked(w.id));
          wmHit.push({ id: w.id, u, v: v - 18 * fs });
        }
      }
      const tt = trackTarget();
      if (tt && onMap(tt.x, tt.z)) { const [u, v] = at(tt.x, tt.z); drawDiamond(ctx, u, v, 9 * fs); }
      if (onFrontier) {                                         // a scale bar (round 22: a round length that fits the zoom)
        const metres = [50, 100, 250, 500, 1000].reduce((b, x) => (Math.abs(x * k - 120 * fs) < Math.abs(b * k - 120 * fs) ? x : b), 500);
        const u0 = 14 * fs, v0 = Math.min(H2, (m.z1 - m.z0) * k + iv) - 16 * fs, len = metres * k;
        ctx.fillStyle = 'rgba(9, 20, 20, 0.75)'; ctx.fillRect(u0 - 6, v0 - 20 * fs, len + 12 + 46 * fs, 28 * fs);
        ctx.fillStyle = '#f1e8d8'; ctx.fillRect(u0, v0 - 3 * fs, len, 4 * fs);
        ctx.font = `600 ${Math.round(12 * fs)}px "Barlow Semi Condensed", Arial, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(metres >= 1000 ? '1 km' : metres + ' m', u0 + len + 6, v0 + 2 * fs);
      }
      wmZoomButtons();
      // you
      const [pu, pv] = den.active || !onMap(player.position.x, player.position.z) ? [null, null] : at(player.position.x, player.position.z);
      if (pu !== null) {
        ctx.save(); ctx.translate(pu, pv); ctx.scale(fs, fs); ctx.rotate(Math.PI - player.facingYaw);
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-7, 7); ctx.closePath();
        ctx.fillStyle = '#fff6e4'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1a1208'; ctx.stroke(); ctx.restore();
      }
      $('wm-where').innerHTML = wmFrom ? `Travel from ${wmFrom.name}<small>${atlas.destinations(wmFrom.id).length || 'no'} other stone${atlas.destinations(wmFrom.id).length === 1 ? '' : 's'} to go to</small>` : placeName(player.position);
    }
    function renderWorldList() {
      let groups = [{ name: 'The dig camp\'s land', levels: [1, 6], places: WD.PLACES.filter((p) => !p.area) }]
        .concat(WD.AREAS.map((a) => ({ name: a.name, levels: a.levels, places: WD.PLACES.filter((p) => p.area === a.id), far: a.kind === 'continent' })));
      if (wmFrontier()) groups = groups.filter((g) => g.far).concat(groups.filter((g) => !g.far));       // (round 17: the map shows the Frontier: its places first)
      wmList.textContent = '';
      // round 15c: from a waystone, the list is where you can go
      if (wmFrom) {
        const h = document.createElement('h3'); h.textContent = 'Travel to'; wmList.appendChild(h);
        const dest = atlas.destinations(wmFrom.id);
        for (const st of dest) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'wm-row stone';
          const f = fareOf(wmFrom, st);                       // (round 28: a fare)
          b.innerHTML = `<b>${st.name}</b><small>${stoneWhere(st)} · <span class="coin">${f}</span>${inventory.coins < f ? ' (you have ' + inventory.coins + ')' : ''}</small>`;
          b.addEventListener('click', () => travelTo(st));
          wmList.appendChild(b);
        }
        const left = WD.STONES.length - 1 - dest.length;
        const d = document.createElement('div'); d.className = 'wm-row unknown';
        d.textContent = dest.length ? (left ? `${left} more out in the land: touch them to travel there.` : 'You have touched every waystone.')
          : 'No other stone yet: touch waystones out in the land, and you can travel to them from here.';
        wmList.appendChild(d);
        return;
      }
      // round 30: where to go, first
      if (wmFrontier()) {
        const go = whereToGo();
        if (go.length) {
          const h = document.createElement('h3'); h.textContent = 'Where to go'; wmList.appendChild(h);
          for (const w of go) { const b = trackButton(w.id, w.title, w.sub); b.classList.add('go', w.kind); wmList.appendChild(b); }
        }
        renderChapters(wmList);                 // (round 33)
        // the key to the regions' level colours on the map
        const key = document.createElement('div'); key.className = 'wm-key';
        key.innerHTML = '<span style="--k:#a8e890">fits you</span><span style="--k:#ffd36b">a little above</span><span style="--k:#ff8f72">too strong</span><span style="--k:#b9b2a4">below you</span>';
        key.title = 'The colour of a region\'s levels on the map';
        wmList.appendChild(key);
      }
      const known = WD.STONES.filter((st) => atlas.knowsStone(st.id));
      if (known.length) {
        const h = document.createElement('h3'); h.textContent = 'Waystones'; wmList.appendChild(h);
        for (const st of known) wmList.appendChild(trackButton('ws:' + st.id, st.name, stoneWhere(st) + ' · touch any waystone to travel'));
      }
      const questRows = questLog.tracked();
      if (questRows.length) {
        const h = document.createElement('h3'); h.textContent = 'Quests'; wmList.appendChild(h);
        for (const t of questRows) wmList.appendChild(trackButton('quest:' + t.id, t.name, t.ready ? 'Go back to ' + t.giver : `${t.label} ${t.total > 1 ? t.count + ' / ' + t.total : ''}`));
      }
      for (const gr of groups) {
        if (!gr.places.length) continue;
        const h = document.createElement('h3');
        h.textContent = `${gr.name} · levels ${gr.levels.join('-')}`;
        if (wmFrontier() && gr.levels && gr.places.some((pl) => pl.area)) { const [ink, words] = fitOf(gr.levels); const f = document.createElement('span'); f.className = 'fit'; f.style.color = ink; f.textContent = ` · ${words}`; h.appendChild(f); }
        wmList.appendChild(h);
        if (gr.places.length > 6 || WD.W.frontier) {      // round 17: the Frontier: what you found, and how much more there is
          // (round 30: towns, castles and dungeons; everything else with "Show everything")
          const found = gr.places.filter((pl) => atlas.has(pl.id) && (wmAll || CITY(pl) || pl.kind === 'dungeon'));
          for (const pl of found) wmList.appendChild(trackButton(pl.id, pl.name, (KIND_NAMES[pl.kind] || '') + (pl.levels ? ` · levels ${pl.levels.join('-')}` : '')));
          const d = document.createElement('div'); d.className = 'wm-row unknown';
          const counted = gr.places.filter((pl) => wmAll || CITY(pl) || pl.kind === 'dungeon'), left = counted.length - found.length;
          if (left > 0) {
            d.textContent = wmAll ? `${left} more place${left === 1 ? '' : 's'} not found yet: go and look.` : `${left} more town${left === 1 ? '' : 's'}, castle${left === 1 ? '' : 's'} or dungeon${left === 1 ? '' : 's'} not found yet.`;
            wmList.appendChild(d);
          }
          continue;
        }
        for (const pl of gr.places) {
          if (!atlas.has(pl.id)) {
            const d = document.createElement('div'); d.className = 'wm-row unknown'; d.textContent = '? Not found yet'; wmList.appendChild(d);
            continue;
          }
          const sub = (KIND_NAMES[pl.kind] || '') + (pl.levels ? ` · levels ${pl.levels.join('-')}` : '');
          wmList.appendChild(trackButton(pl.id, pl.name, sub));
        }
      }
    }
    function trackButton(id, name, sub) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wm-row';
      b.setAttribute('aria-pressed', String(atlas.isTracked(id)));
      b.innerHTML = `<b>${name}</b><small>${sub}</small>`;
      b.addEventListener('click', () => { track(atlas.isTracked(id) ? null : id); drawWorldMap(); renderWorldList(); });
      return b;
    }
    function track(id) {
      atlas.track(id);
      renderTracker();
      const t = trackTarget();
      if (id && t) toast(`Tracking ${t.label}: follow the gold marker.`);
      saveGame();
    }
    // round 22: drag to look round (one finger or the mouse), pinch or the wheel to zoom, the buttons
    const wmUV = (e) => { const r = wmCanvas.getBoundingClientRect(); return [(e.clientX - r.left) * wmCanvas.width / r.width, (e.clientY - r.top) * wmCanvas.height / r.height]; };
    const wmPtrs = new Map();
    let wmStart = null, wmPinch = 0;
    wmCanvas.addEventListener('wheel', (e) => { e.preventDefault(); const [u, v] = wmUV(e); wmZoomAt(Math.exp(-e.deltaY * 0.0016), u, v); }, { passive: false });
    wmCanvas.addEventListener('pointerdown', (e) => {
      try { wmCanvas.setPointerCapture(e.pointerId); } catch (err) { /* (an old browser) */ }
      wmPtrs.set(e.pointerId, wmUV(e));
      if (wmPtrs.size === 1) { wmStart = wmUV(e); wmMoved = false; }
      if (wmPtrs.size === 2) { const [a, b] = [...wmPtrs.values()]; wmPinch = Math.hypot(a[0] - b[0], a[1] - b[1]); wmMoved = true; }
    });
    wmCanvas.addEventListener('pointermove', (e) => {
      if (!wmPtrs.has(e.pointerId)) return;
      const prev = wmPtrs.get(e.pointerId), cur = wmUV(e);
      wmPtrs.set(e.pointerId, cur);
      if (wmPtrs.size === 2) {
        const [a, b] = [...wmPtrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (wmPinch > 0 && d > 0) wmZoomAt(d / wmPinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        wmPinch = d;
        return;
      }
      if (!wmMoved && wmStart && Math.hypot(cur[0] - wmStart[0], cur[1] - wmStart[1]) < 8 * Math.min(2, window.devicePixelRatio || 1)) return;
      wmMoved = true;
      wmCanvas.classList.add('dragging');
      const k = wmFrame(wmMapNow()).k;
      wmCx -= (cur[0] - prev[0]) / k; wmCz -= (cur[1] - prev[1]) / k;
      drawWorldMap();
    });
    const wmUp = (e) => { wmPtrs.delete(e.pointerId); if (wmPtrs.size < 2) wmPinch = 0; if (!wmPtrs.size) wmCanvas.classList.remove('dragging'); };
    wmCanvas.addEventListener('pointerup', wmUp);
    wmCanvas.addEventListener('pointercancel', wmUp);
    const wmMid = () => [wmCanvas.width / 2, wmCanvas.height / 2];
    // round 30: "Show everything": camps, ruins, lairs, territories and quests on offer too (in land you have seen)
    $('wm-all').addEventListener('click', (e) => {
      wmAll = !wmAll;
      e.currentTarget.setAttribute('aria-pressed', String(wmAll));
      drawWorldMap(); renderWorldList(); e.currentTarget.blur();
    });
    $('wm-zoom-in').addEventListener('click', (e) => { wmZoomAt(1.6, ...wmMid()); e.currentTarget.blur(); });
    $('wm-zoom-out').addEventListener('click', (e) => { wmZoomAt(1 / 1.6, ...wmMid()); e.currentTarget.blur(); });
    $('wm-zoom-me').addEventListener('click', (e) => {
      wmZoom = Math.max(wmZoom, 3.5); wmCx = player.position.x; wmCz = player.position.z;
      drawWorldMap(); e.currentTarget.blur();
    });
    window.addEventListener('resize', () => { if (!wmEl.hidden) drawWorldMap(); });
    wmCanvas.addEventListener('click', (e) => {
      if (wmMoved) { wmMoved = false; return; }                 // (that was a drag or a pinch, not a click)
      const r = wmCanvas.getBoundingClientRect(), u = (e.clientX - r.left) * wmCanvas.width / r.width, v = (e.clientY - r.top) * wmCanvas.height / r.height;
      let best = null, bestD = 18 * Math.max(1, wmCanvas.width / Math.max(1, r.width));
      for (const h of wmHit) { const d = Math.hypot(h.u - u, h.v - v); if (d < bestD) { best = h; bestD = d; } }
      if (best && best.id.startsWith('ws:')) {
        const st = WD.stone(best.id.slice(3));
        if (wmFrom) {                                          // travelling: a stone you touched takes you there
          if (st.id === wmFrom.id) toast('You are at this stone.');
          else if (atlas.knowsStone(st.id)) travelTo(st);
          else toast(`${st.name}: touch it first, out in the land, to travel there.`);
          return;
        }
        if (!atlas.knowsStone(st.id)) { toast(`${st.name}: walk up to it and touch it (G) to travel there from any waystone.`); return; }
      }
      if (best) { track(atlas.isTracked(best.id) ? null : best.id); drawWorldMap(); renderWorldList(); }
    });
    // ---------------------------------------------------------------- fast travel (round 15c)
    // Owner, 2026-10-31: "lets implement fast travel too". Touch a waystone (G) and it remembers you;
    // the map then opens on the stones you can travel to. Not in a fight or a dungeon (world.js).
    function stoneWhere(st) {
      const a = st.area ? WD.AREAS.find((x) => x.id === st.area) : null;
      return a ? `${a.name} · levels ${a.levels.join('-')}` : 'The dig camp\'s land · levels 1-5';
    }
    function useStone(st) {
      if (atlas.touchStone(st.id)) {
        if (st.area === 'frontier') cw.respawnPoint = landRespawn(player.position);     // (round 17: get up at the nearest stone you touched)
        refreshStones();
        sound.quest(false);
        toast(`${st.name}: the stone hums under your hand. You can come back here from any waystone.`);
        saveGame();
      }
      setWorldMap(true, st);
    }
    // Round 28 (owner: "tax or no we need it"): a fare at the waystones, by how far and your level
    function fareOf(from, to) {
      const F = CD.fares || { base: 0, per_km: 0, level_step: 0 };
      if (!from || !to) return 0;
      const km = Math.hypot(from.pos[0] - to.pos[0], from.pos[1] - to.pos[1]) / 1000;
      return Math.round((F.base + F.per_km * km) * (1 + F.level_step * (progress.level - 1)));
    }
    function travelTo(st) {
      const why = WD.travelBlock({ fighting: playerCombat.inCombat(), inDungeon: den.active, dead: playerCombat.dead });
      if (why) { toast(why); return false; }
      const fare = fareOf(wmFrom, st);
      if (fare > inventory.coins) { toast(`The fare to ${st.name} is ${fare} coins: you have ${inventory.coins}.`); return false; }
      if (fare) { inventory.coins -= fare; sound.coin(); afterInventory(); }
      const a = WD.arrival(st);
      return travel(st.name, fare ? `The stone takes its fare (${fare} coins), hums, and the land folds round you.` : 'The stone hums, and the land folds round you.', () => {
        teleport([a.x, world.groundY(a.x, a.z) + 0.2, a.z], a.yaw);
        cw.respawnPoint = landRespawn(player.position);
        saveGame();
      }, STONE_PORTAL);
    }
    $('wm-close').addEventListener('click', () => setWorldMap(false));
    // ---------------------------------------------------------------- gathering and building (round 16)
    // Owner, 2026-10-31: "trees to be farmable like in Valheim more or less. Trees and ore for now. You would
    // be able to build walls with wood or stone, doors windows roofs and storage crates" ... "no workbench
    // needed just a hammer that you buy. doesnt break like valheim. same for cutting trees and ore a pickaxe
    // and a axe. Enemies dont attack builds." The rules: build.js; the numbers: building_data.py; where the
    // trees, rocks and veins stand: lab_gathering.py. Here: how they look, the swings, the hammer's build
    // mode (B), doors, the crate window, saving.
    const TOOL_HINT = { builders_hammer: 'Press B (or the hammer on the left) to build.', wood_axe: 'Walk up to a tree and press G.',
      pickaxe: 'Walk up to a rock or an ore vein and press G.' };
    const LAYER_OF = {};
    ((typeof DETAIL !== 'undefined' && DETAIL && DETAIL.layers) || []).forEach((n, i) => { LAYER_OF[n] = i; });
    const shapeGeo = (m) => facetGeometry(new Float32Array(m.p), new Uint8Array(m.c), new Uint8Array(m.l.map((n) => LAYER_OF[n] || 0)));
    const groundAt = (x, z) => { const g = world.ground && world.ground.at(x, z); return g ? g.y : null; };
    let gather = BU.Nodes.load(null), builds = BU.Builds.load(null);

    // the trees, rocks and veins: standing (solid), or a stump / rubble while they grow back.
    // Round 17c: about 1300 of them now, the barrels and crates to smash too. Each look is made once
    // (NODE_LOOKS of each kind, turned and sized per node) and a node's meshes only once you come near it.
    const nodeVis = new Map(), nodeGeos = new Map();
    const NODE_LOOKS = 4;
    const isSmash = (n) => BU.NODES[n.type].kind === 'breakable';
    function nodeGeo(n, taken) {
      if (!taken && isSmash(n)) return shapeOf(n.type).geo;          // (the land's own barrel and crate)
      const look = Math.abs(Math.round(n.pos[0] * 7 + n.pos[1] * 13)) % NODE_LOOKS, key = n.type + (taken ? ':down:' : ':up:') + look;
      if (!nodeGeos.has(key)) nodeGeos.set(key, shapeGeo(BU.nodeShape({ type: n.type, pos: [look, 0], scale: 1, yaw: 0 }, taken)));
      return nodeGeos.get(key);
    }
    function nodeObject(v, taken) {
      const n = v.n, s = n.scale || 1, g = new THREE.Group(), mesh = new THREE.Mesh(nodeGeo(n, taken), envMaterial);
      g.name = 'node';
      mesh.rotation.y = n.yaw || 0;
      mesh.scale.setScalar(s);
      if (!taken && n.type === 'crate') mesh.position.y = 0.5 * s;        // (the land's crate is centred)
      mesh.castShadow = !taken; mesh.receiveShadow = true;
      g.add(mesh);
      g.position.set(n.pos[0], v.y, n.pos[1]);
      g.visible = false;
      scene.add(g);
      return g;
    }
    // the barrels and crates: one instanced mesh of each (a few hundred, two draws), a copy put away when smashed
    const smashMesh = {}, sm4 = new THREE.Matrix4(), sp3 = new THREE.Vector3(), sq = new THREE.Quaternion(), ss3 = new THREE.Vector3(), sEuler = new THREE.Euler();
    for (const type of ['barrel', 'crate']) {
      const n = BU.SPOTS.filter((x) => x.type === type).length;
      if (!n || !THREE.InstancedMesh) continue;
      const g = new THREE.BufferGeometry(), geo = shapeOf(type).geo;
      for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.attributes[name]);
      const mesh = new THREE.InstancedMesh(g, envMaterial, n);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));            // (three r128 shares one program between instanced meshes:
      mesh.instanceColor.array.fill(1);                         //  every one gets copy colours, as frFillProps's have)
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;                               // (spread all over the land: no one sphere holds them)
      mesh.used = 0;
      scene.add(mesh);
      smashMesh[type] = mesh;
    }
    function setSmash(v, size, tiltX = 0, tiltZ = 0) {
      const n = v.n, s = (n.scale || 1) * size, mesh = v.smash;
      sp3.set(n.pos[0], v.y + (n.type === 'crate' ? 0.5 * s : 0), n.pos[1]);
      mesh.setMatrixAt(v.slot, sm4.compose(sp3, sq.setFromEuler(sEuler.set(tiltX, n.yaw || 0, tiltZ)), ss3.setScalar(Math.max(1e-4, s))));
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const n of BU.SPOTS) {
      const y = world.groundY(n.pos[0], n.pos[1]);
      const nb = BU.nodeBlock(n, y);                            // (round 32: none for a crop)
      const v = { n, up: null, down: null, y, block: nb ? world.addBlock(nb) : null, fall: 0, fallDir: null, shake: 0, far: true };
      if (smashMesh[n.type]) { v.smash = smashMesh[n.type]; v.slot = v.smash.used++; setSmash(v, 1); }
      nodeVis.set(n.id, v);
    }
    // Round 20 (round 20's woodlots and quarries put dozens round every town: one draw each was too many): past
    // NODE_NEAR m the standing (or taken) ones are drawn as copies, one instanced mesh per look; near you each has
    // its own meshes (it shakes and falls).
    const NODE_NEAR = coarse ? 45 : 60;
    const nodeInst = new Map();                                  // look key -> {mesh, cap}
    let nodeInstDirty = true;
    const nodeKeyOf = (n, taken) => n.type + (taken ? ':down:' : ':up:') + (Math.abs(Math.round(n.pos[0] * 7 + n.pos[1] * 13)) % NODE_LOOKS);
    const ni4 = new THREE.Matrix4(), niP = new THREE.Vector3(), niQ = new THREE.Quaternion(), niS = new THREE.Vector3(), niE = new THREE.Euler();
    function fillNodeInstances() {
      nodeInstDirty = false;
      const by = new Map();
      for (const v of nodeVis.values()) {
        if (!v.mid || v.smash) continue;
        const taken = !gather.up(v.n.id), key = nodeKeyOf(v.n, taken);
        if (!by.has(key)) by.set(key, { taken, list: [] });
        by.get(key).list.push(v);
      }
      for (const [key, e] of nodeInst) if (!by.has(key)) e.mesh.count = 0;
      for (const [key, { taken, list }] of by) {
        let e = nodeInst.get(key);
        if (!e || e.cap < list.length) {
          if (e) { scene.remove(e.mesh); e.mesh.dispose(); }
          const geo = nodeGeo(list[0].n, taken), g = new THREE.BufferGeometry();
          for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.attributes[name]);
          const mesh = new THREE.InstancedMesh(g, envMaterial, Math.max(16, Math.ceil(list.length * 1.5)));
          mesh.setColorAt(0, c3.setRGB(1, 1, 1));                // (every copy coloured: see placeInstances)
          mesh.instanceColor.array.fill(1);
          mesh.castShadow = !taken; mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          scene.add(mesh);
          e = { mesh, cap: mesh.count };
          nodeInst.set(key, e);
        }
        list.forEach((v, k) => {
          const s = v.n.scale || 1;
          e.mesh.setMatrixAt(k, ni4.compose(niP.set(v.n.pos[0], v.y, v.n.pos[1]), niQ.setFromEuler(niE.set(0, v.n.yaw || 0, 0)), niS.setScalar(s)));
        });
        e.mesh.count = list.length;
        e.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    function showNode(v, standing) {
      v.fall = 0;
      if (v.mid) nodeInstDirty = true;
      if (standing && !v.block && BU.nodeBlock(v.n, v.y)) v.block = world.addBlock(BU.nodeBlock(v.n, v.y));
      if (!standing && v.block) { world.removeBlock(v.block); v.block = null; }
      if (v.smash) {                                            // (a barrel or a crate: its copy, and its boards once smashed)
        setSmash(v, standing ? 1 : 0);
        if (!standing && !v.far && !v.down) v.down = nodeObject(v, true);
        if (v.down) v.down.visible = !standing && !v.far;
        return;
      }
      if (v.far) { if (v.up) v.up.visible = v.down.visible = false; return; }
      if (!v.up) { v.up = nodeObject(v, false); v.down = nodeObject(v, true); }
      v.up.visible = standing; v.down.visible = !standing; v.up.quaternion.identity(); v.up.scale.setScalar(1);
    }
    function refreshNodes() { for (const v of nodeVis.values()) showNode(v, gather.up(v.n.id)); }

    // ---- gathering: walk up with the tool, press G; a swing every SWING s, the hits it takes, then it is yours
    let gathering = null;               // {n, hits, t, hitIn, from}
    const isCrop = (n) => BU.NODES[n.type].kind === 'crop';       // (round 32: the fields by the towns)
    const nodeVerb = (n) => (isSmash(n) ? `Smash the ${BU.NODES[n.type].name}` : isCrop(n) ? (n.type === 'berry' ? 'Pick the berries' : `Gather the ${BU.NODES[n.type].name}`) :
      BU.NODES[n.type].kind === 'tree' ? `Fell the ${BU.NODES[n.type].name}` : n.type === 'rock' ? 'Break the rock' : `Mine the ${BU.NODES[n.type].name}`);
    // (round 17c: a barrel or a crate needs no tool: you break it with whatever you hold)
    const canTake = (n) => !BU.toolOf(n) || !!inventory.count(BU.toolOf(n));
    function startGather(n) {
      const tool = BU.toolOf(n), [item, , most] = BU.NODES[n.type].gives;
      if (tool && !unlocked('gather')) { notYet('gather'); return; }          // (round 39: crops by hand are open from the start)
      if (!canTake(n)) { toast(`You need a ${itemName(tool)} for that: every trader sells one.`); return; }
      if (!isSmash(n) && BU.roomFor(inventory, item) < most) { toast(isCrop(n) ? 'Your bag is too full to carry more.' : 'Your materials bag is too full to carry more.'); return; }
      if (playerCombat.inCombat()) { toast('Not now: something is after you.'); return; }
      if (building) setBuild(false);
      gathering = { n, hits: 0, t: 0, hitIn: -1, from: V.copy(player.position) };
      if (tool) setWeaponVisual(playerActor.vis, tool === 'wood_axe' ? 'axe' : 'hammer');
    }
    function stopGather() {
      if (!gathering) return;
      gathering = null;
      if (playerCombat.action && !playerCombat.action.atk) playerCombat.action = null;
      setWeaponVisual(playerActor.vis, playerCombat.weaponId);
    }
    function updateGathering(dt) {
      const g = gathering;
      if (!g) return;
      const n = g.n, spec = BU.NODES[n.type];
      const moved = Math.hypot(player.position.x - g.from.x, player.position.z - g.from.z) > 0.7;
      if (moved || playerCombat.inCombat() || playerCombat.dead || den.active || travelling || !gather.up(n.id)) { stopGather(); return; }
      player.setFaceDirection(V.make(n.pos[0] - player.position.x, 0, n.pos[1] - player.position.z));
      if ((g.t -= dt) <= 0 && isCrop(n)) {          // (round 32: a crop is picked by hand: no swing, a rustle)
        g.t = BU.BD.swing; g.hitIn = BU.BD.swing * 0.45;
      } else if (g.t <= 0) {                        // a swing: the axe's slash, the pick's overhead blow
        g.t = BU.BD.swing;
        const tool = BU.toolOf(n), held = CD.weapons[playerCombat.weaponId];
        const w = tool ? CD.weapons[tool === 'wood_axe' ? 'axe' : 'hammer'] : held && held.kind === 'melee' ? held : CD.weapons.mace;
        playerCombat.action = { type: 'attack', style: w.style, variant: g.hits, t: 0, hitAt: BU.BD.swing * 0.45, duration: BU.BD.swing * 0.95, atk: null, target: null, fired: false };
        g.hitIn = BU.BD.swing * 0.45;
      }
      if (g.hitIn > 0 && (g.hitIn -= dt) <= 0) {
        g.hits++;
        if (spec.kind === 'crop') sound.equip('leather'); else if (spec.kind === 'tree' || spec.kind === 'breakable') sound.chop(); else sound.chip();
        const v = nodeVis.get(n.id);
        if (v) v.shake = 0.25;
        if (g.hits >= spec.hits) finishGather(n);
      }
    }
    function finishGather(n) {
      const got = gather.take(n.id);
      gather.events.length = 0;
      stopGather();
      if (!got) return;
      const v = nodeVis.get(n.id);
      if (v && isCrop(n)) nodeInstDirty = true;                // (round 32: its copy turns to stubble)
      else if (v) {
        if (v.block) { world.removeBlock(v.block); v.block = null; }
        const d = V.make(n.pos[0] - player.position.x, 0, n.pos[1] - player.position.z), L = Math.hypot(d.x, d.z) || 1;
        v.fall = 0.0001; v.fallDir = { x: d.x / L, z: d.z / L };
        if (v.smash && !v.down) v.down = nodeObject(v, true);
        if (v.down) v.down.visible = true;
      }
      if (isSmash(n)) {                             // a barrel or a crate: its wood, coins, now and then a draught
        const loot = BU.smashLoot(n), items = Array(got.n).fill(got.item).concat(loot.items);
        let kept = 0;
        for (const id of items) kept += inventory.add(id, 1);
        inventory.coins += loot.coins;
        inventory.events.length = 0;
        sound.smash();
        if (items.length || loot.coins) lootPop({ items: items.slice(0, kept), coins: loot.coins }, `The ${BU.NODES[n.type].name} breaks open`);
        else toast(`The ${BU.NODES[n.type].name} was empty.`);
        if (kept < items.length) toast('No room in your bags: some of it was left behind.');
        afterInventory();
        saveGame();
        return;
      }
      const left = got.n - inventory.add(got.item, got.n);
      inventory.events.length = 0;
      lootPop({ items: Array(got.n - left).fill(got.item), coins: 0 }, BU.NODES[n.type].kind === 'tree' ? 'The tree is down' : isCrop(n) ? 'From the field' : 'Broken out of the rock');
      if (left) toast(isCrop(n) ? 'Your bag is full: some of it was left behind.' : 'Your materials bag is full: some of it was left behind.');
      if (BU.NODES[n.type].kind === 'tree') sound.fall();
      afterInventory();
      saveGame();
    }
    // a tree topples away from you (1.1 s), a rock crumbles (0.4 s); a hit shakes it
    const fallAxis = new THREE.Vector3();
    function updateNodeVisuals(dt, t) {
      for (const v of nodeVis.values()) {
        if (!v.up && !v.smash) continue;
        if (v.shake > 0) {
          v.shake = Math.max(0, v.shake - dt);
          const k = v.shake * 0.12 * Math.sin(t * 60);
          if (v.smash) setSmash(v, 1, k, k * 0.6); else v.up.rotation.set(k, 0, k * 0.6);
        }
        if (v.fall > 0) {
          v.fall += dt;
          if (v.smash) {                                        // (a barrel or a crate bursts: 0.3 s)
            setSmash(v, Math.max(0.01, 1 - v.fall / 0.3) * (1 + 0.25 * Math.sin(Math.min(1, v.fall / 0.3) * Math.PI)));
            if (v.fall > 0.3) showNode(v, false);
          } else if (BU.NODES[v.n.type].kind === 'tree') {
            const a = Math.min(1, v.fall / 1.1);
            fallAxis.set(v.fallDir.z, 0, -v.fallDir.x);
            v.up.quaternion.setFromAxisAngle(fallAxis, Math.PI / 2 * a * a);
            if (v.fall > 1.6) showNode(v, false);
          } else {
            v.up.scale.setScalar(Math.max(0.01, 1 - v.fall / 0.4));
            if (v.fall > 0.4) showNode(v, false);
          }
        }
      }
      gather.update(dt, player.position);
      for (const ev of gather.events) if (ev.type === 'back') { const v = nodeVis.get(ev.node.id); if (v && v.fall <= 0) showNode(v, true); }
      gather.events.length = 0;
      updateNodeSigns(dt, t);
    }
    // Owner, 2026-11-01: "I saw the message to fell the tree before i got an axe but after i buy the axe, option
    // to fell is not there any more." Only the trees, rocks and veins placed for gathering can be taken (not the
    // land's scenery trees), and they were hard to tell apart. Now, once you carry its tool, each one near you
    // (SIGN_NEAR m) has a sign floating over it, an axe or a pick, seen through leaves and walls.
    const SIGN_NEAR = 30;
    const NODE_FAR = FRONTIER_NEAR, SMASH_FAR = 70;              // trees, rocks and veins (barrels, crates) further than this are not drawn
    const signTex = {};
    function signTexture(kind) {
      if (signTex[kind]) return signTex[kind];
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fillStyle = 'rgba(14, 24, 22, 0.82)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = kind === 'tree' ? '#8fd16f' : '#e3c08a'; g.stroke();
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = '#a77a4c'; g.lineWidth = 5;                      // the handle
      g.beginPath(); g.moveTo(22, 46); g.lineTo(42, 18); g.stroke();
      g.fillStyle = '#e8ecee'; g.strokeStyle = '#e8ecee'; g.lineWidth = 4;
      if (kind === 'tree') {                                           // an axe head
        g.beginPath(); g.moveTo(37, 16); g.quadraticCurveTo(52, 16, 50, 30); g.lineTo(42, 25); g.closePath(); g.fill();
      } else {                                                         // a pick head
        g.beginPath(); g.moveTo(28, 14); g.quadraticCurveTo(42, 12, 54, 26); g.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      signTex[kind] = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, fog: false });
      return signTex[kind];
    }
    let signAt = 0;
    function updateNodeSigns(dt, t) {
      signAt -= dt;
      const check = signAt <= 0;
      if (check) signAt = 0.25;
      for (const v of nodeVis.values()) {
        const kind = BU.NODES[v.n.type].kind === 'tree' ? 'tree' : 'rock', smash = isSmash(v.n);
        if (check && v.fall <= 0) {                           // (round 17b: far ones are not drawn at all: there are hundreds)
          const d = Math.hypot(v.n.pos[0] - camera.position.x, v.n.pos[1] - camera.position.z);
          // (round 32: a field's crops are always drawn as copies, a few draws for a whole field)
          const far = d > (smash ? SMASH_FAR : isCrop(v.n) ? 0 : NODE_NEAR), mid = !smash && far && d <= NODE_FAR;     // (round 20: copies between)
          if (mid !== !!v.mid) { v.mid = mid; nodeInstDirty = true; }
          if (far !== !!v.far) {
            v.far = far;
            if (far) { if (v.up) v.up.visible = false; if (v.down) v.down.visible = false; } else showNode(v, gather.up(v.n.id));
          }
        }
        if (check) {
          const want = !smash && !den.active && !!v.up && v.up.visible && v.fall <= 0 && !!inventory.count(BU.toolOf(v.n)) && (!gathering || gathering.n.id !== v.n.id)
            && Math.hypot(v.n.pos[0] - player.position.x, v.n.pos[1] - player.position.z) < SIGN_NEAR;
          if (want && !v.sign) {
            v.sign = new THREE.Sprite(signTexture(kind));
            v.sign.scale.set(0.75, 0.75, 1);
            v.sign.renderOrder = 6;
            scene.add(v.sign);
          }
          if (v.sign) v.sign.visible = want;
        }
        if (v.sign && v.sign.visible) v.sign.position.set(v.n.pos[0], v.y + (kind === 'tree' ? 5.2 : 2.3) + 0.12 * Math.sin(t * 2.2 + v.n.pos[0]), v.n.pos[1]);
      }
      if (nodeInstDirty && check) fillNodeInstances();
    }
    // G with nothing in reach while you carry an axe or a pick: say which trees and rocks can be taken.
    let gatherHintAt = -1e9;
    function gatherHint() {
      if (den.active || cw.time - gatherHintAt < 4) return;
      const hasAxe = inventory.count('wood_axe') > 0, hasPick = inventory.count('pickaxe') > 0;
      if (!hasAxe && !hasPick) return;
      let best = null, bestD = Infinity;
      for (const v of nodeVis.values()) {
        if (isSmash(v.n) || !gather.up(v.n.id) || !inventory.count(BU.toolOf(v.n))) continue;
        const d = Math.hypot(v.n.pos[0] - player.position.x, v.n.pos[1] - player.position.z);
        if (d < bestD) { best = v; bestD = d; }
      }
      gatherHintAt = cw.time;
      const what = hasAxe && hasPick ? 'trees and rocks' : hasAxe ? 'trees' : 'rocks and ore veins';
      const where = best && bestD < 400 ? ` The nearest is ${Math.round(bestD)} m away${bestD < SIGN_NEAR ? ': look for its sign' : ''}.` : ' None near here: try the groves and rocks out in the land.';
      toast(`Only the ${what} with a sign floating over them can be taken (green and grey dots on the minimap), not every tree you see.${where}`);
    }

    // ---- what you built: its look (the pieces from build.js, the land's crate), solid, doors that swing
    const pieceGeos = {};
    const pieceGeoOf = (type, part = 'all') => pieceGeos[type + part] || (pieceGeos[type + part] = shapeGeo(BU.pieceShape(type, part)));
    const pieceVis = new Map();                     // piece id -> {group, hinge, blocks}
    const pieceBlocks = new Set();
    function pieceGroup(p, mat = null) {
      const P = BU.PIECES[p.type], g = new THREE.Group(), m = mat || envMaterial;
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = p.rot * Math.PI / 2;
      // (round 31: a ground tile has its own shape, following the ground under it; the new free pieces their own)
      const geo = p.type === 'crate' ? shapeOf('crate').geo : P.tile ? shapeGeo(BU.pieceShape(p.type, 'all', p.c)) : pieceGeoOf(p.type);
      const body = new THREE.Mesh(geo, m);
      body.castShadow = !mat && !P.tile;
      body.receiveShadow = !mat;
      g.add(body);
      if (P.tile) g.userData.ownGeo = geo;
      // (round 31) a campfire's and a torch's flames, and a warm glow (not on the see-through ghost)
      if ((P.fire || P.light) && !mat) {
        const { geo: fg } = shapeOf('flame');
        const flames = P.flames || (P.fire ? [[0, 0.1, 0, 1.0], [0.18, 0.08, 0.1, 0.7], [-0.15, 0.08, -0.12, 0.75]] : [[0, 1.84, 0, 0.42]]);   // (round 37: the piece's own)
        for (const [x, y, z, sc] of flames) { const f = new THREE.Mesh(fg, fireMaterial); f.position.set(x, y, z); f.scale.setScalar(sc); f.rotation.y = sc * 3; g.add(f); }
        const gl = P.glow || [0, P.fire ? 0.7 : 2.0, 0, P.fire ? 3.2 : 1.6];
        const halo = glowSprite([1.0, 0.6, 0.25], gl[3]);
        halo.position.set(gl[0], gl[1], gl[2]);
        g.add(halo);
      }
      let hinge = null;
      if (P.door) {
        hinge = new THREE.Group();
        hinge.position.set(-BU.GRID / 2 + 0.24, 0, 0);
        const leaf = new THREE.Mesh(pieceGeoOf(p.type, 'leaf'), m);
        leaf.castShadow = !mat;
        hinge.add(leaf);
        hinge.rotation.y = p.open ? -1.75 : 0;
        g.add(hinge);
      }
      g.userData.hinge = hinge;
      return g;
    }
    function setPieceBlocks(p) {
      const v = pieceVis.get(p.id);
      for (const b of v.blocks) { world.removeBlock(b); pieceBlocks.delete(b); }
      v.blocks = BU.blocksOf(p).map((s) => { const b = world.addBlock(s); pieceBlocks.add(b); return b; });
    }
    function addPieceVis(p) {
      const group = pieceGroup(p);
      scene.add(group);
      pieceVis.set(p.id, { group, hinge: group.userData.hinge, blocks: [], p });
      setPieceBlocks(p);
    }
    function removePieceVis(p) {
      const v = pieceVis.get(p.id);
      if (!v) return;
      scene.remove(v.group);
      if (v.group.userData.ownGeo) v.group.userData.ownGeo.dispose();
      for (const b of v.blocks) { world.removeBlock(b); pieceBlocks.delete(b); }
      pieceVis.delete(p.id);
    }
    function rebuildPieces() {
      for (const v of [...pieceVis.values()]) removePieceVis(v.p);
      for (const p of builds.pieces) addPieceVis(p);
    }
    function updatePieceVisuals(dt) {
      for (const v of pieceVis.values()) {
        if (!v.hinge) continue;
        const want = v.p.open ? -1.75 : 0;
        v.hinge.rotation.y += (want - v.hinge.rotation.y) * Math.min(1, dt * 7);
      }
    }
    // (round 37) your own anvil: the smith's work (make better, reroll, mend) without a smith; a bell to ring
    const ANVIL_IMG = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const g = c.getContext('2d');
      g.fillStyle = '#2a2420'; g.fillRect(0, 0, 96, 96);
      g.fillStyle = '#8a5a34'; g.fillRect(30, 62, 36, 30);
      g.fillStyle = '#4a4846'; g.beginPath(); g.moveTo(14, 34); g.lineTo(70, 34); g.lineTo(88, 40); g.lineTo(70, 46); g.lineTo(58, 46); g.lineTo(54, 56); g.lineTo(62, 62); g.lineTo(34, 62); g.lineTo(42, 56); g.lineTo(38, 46); g.lineTo(18, 46); g.closePath(); g.fill();
      g.fillStyle = '#8a8884'; g.fillRect(14, 32, 56, 4);
      g.fillStyle = '#ff9a3a'; for (const [x, y] of [[24, 24], [32, 18], [44, 22], [52, 14]]) { g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill(); }
      return c.toDataURL();
    })();
    const ANVIL = { id: 'home_anvil', name: 'Your anvil', title: 'At home', greeting: 'Your own anvil: make your gear better, roll its bonuses again, mend what is worn. The same costs as a smith in town.', anvil: true, smith: true, stock: [], img: ANVIL_IMG };
    function openAnvil() { shopTab = 'smith'; shopTrader = ANVIL; setShop(true); sound.equip('iron'); }
    function ringBell(p) {
      sound.bell({ x: p.x, z: p.z });
      floatText(V.make(p.x, p.y + 2.2, p.z), 'Dong!', 'xp', 1.6);
    }
    function useDoor(p) {
      builds.toggleDoor(p);
      builds.events.length = 0;
      setPieceBlocks(p);
      sound.place();
      saveGame();
    }

    // ---- build mode (B, with a Builder's Hammer): a piece, a see-through ghost where it would go (green: it
    // may; red: why not, in the hint), Place (click, Enter, or the button), Turn (Q / E), Take down (X), Done (B, Esc)
    let building = null;                // {type, turn, remove, spot, why}
    const buildEl = $('buildbar'), buildHint = $('build-hint');
    const ghostOk = new THREE.MeshBasicMaterial({ color: 0x7fe3a0, transparent: true, opacity: 0.42, depthWrite: false });
    const ghostNo = new THREE.MeshBasicMaterial({ color: 0xff7a5a, transparent: true, opacity: 0.42, depthWrite: false });
    let ghost = null, ghostKey = '';
    const camDir = (() => { const v = new THREE.Vector3(); return () => { camera.getWorldDirection(v); return { x: v.x, z: v.z }; }; })();
    const BUILD_ENV = {
      // towns and camps, and the walled dig camp with its yard and arena (no building in a town: owner)
      places: WD.PLACES.filter((p) => p.kind === 'town' || p.kind === 'camp').map((p) => ({ name: p.name, pos: p.pos, r: p.r }))
        .concat([{ name: 'the dig camp', pos: [20, 0], r: 52 }]),
      roads: (ENV.paths || []).concat(...Object.values(WORLD.areas).map((A) => A.paths || []), ((WD.W.frontier || {}).roads || []).map((r) => r.points)),
      // (round 17: the Frontier's lakes, rivers and sea)
      wet: (x, z) => !!(frontier && frontier.inside(x, z) && frontier.waterAt(x, z) !== null && frontier.groundY(x, z) < frontier.waterAt(x, z) + 0.3),
      water: (ENV.water || []).concat(...Object.values(WORLD.areas).map((A) => A.water || [])),
      mouths: Object.values(DUNGEONS).filter((D) => D.mouth).map((D) => ({ name: D.name, x: D.mouth.enter[0], z: D.mouth.enter[2] })),
      stones: WD.STONES.map((st) => ({ x: st.pos[0], z: st.pos[1] })),
      camps: (WD.W.camps || []).map((c) => ({ x: c.pos[0], z: c.pos[2] })),
      clearings: (WD.W.world_bosses || []).map((b) => ({ name: (WD.place(b.lair) || {}).name || CD.bosses[b.base || b.id].name, x: b.pos[0], z: b.pos[2], r: b.r }))
        .concat(WD.PLACES.filter((p) => p.kind === 'lair').map((p) => ({ name: p.name, x: p.pos[0], z: p.pos[1], r: p.r }))),
    };
    function buildEnv() {
      return Object.assign({}, BUILD_ENV, {
        inDungeon: den.active, player: player.position,
        blocked: (s) => BU.probesOf(s).some((q) => world.nearbyBlocks(q.x, q.z, q.r + 2)
          .some((b) => !pieceBlocks.has(b) && b.sphereHit(V.make(q.x, q.y, q.z), q.r))),
      });
    }
    const hasHammer = () => inventory.count('builders_hammer') > 0;
    function setBuild(on) {
      if (on && !unlocked('build')) { notYet('build'); return; }          // (round 39)
      if (on && !hasHammer()) { toast('You need a Builder\'s Hammer to build: every trader sells one.'); return; }
      if (on && den.active) { toast('No building in a dungeon.'); return; }
      if (on && playerCombat.inCombat()) { toast('Not now: something is after you.'); return; }
      if (on && !building) {
        stopGather();
        building = { type: building ? building.type : BU.ORDER[0], turn: 0, remove: false, spot: null, why: null, tab: (BU.TABS.find((t) => t.pieces.includes(lastPiece)) || BU.TABS[0]).id };
        if (lastPiece && BU.PIECES[lastPiece]) building.type = lastPiece;
        if (playerCombat.target) playerCombat.disengage();
        setWeaponVisual(playerActor.vis, 'hammer');
        openPanel(null); setShop(false); closeDialog(); setWorldMap(false); closeCrate();
      } else if (!on && building) {
        building = null;
        setWeaponVisual(playerActor.vis, playerCombat.weaponId);
      }
      if (ghost) { scene.remove(ghost); ghost = null; ghostKey = ''; }
      buildEl.hidden = !building;
      $('actionbar').hidden = !!building;
      $('app').classList.toggle('building', !!building);          // (round 31: a phone's ability buttons step aside)
      $('build-btn').setAttribute('aria-pressed', String(!!building));
      renderBuildBar();
    }
    let lastPiece = null;                       // (round 31: the bar opens on the piece and tab you used last)
    function pieceIcon(type) {
      const P = BU.PIECES[type], wood = P.look === 'wood', f = wood ? '#a8743e' : '#9a968e', d = wood ? '#5a3a1e' : '#4a4740';
      const s = (body) => `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
      const k = '#1a1208';
      // round 37: copper and iron, the home
      const I37 = {
        iron_door: `<rect x="4" y="5" width="24" height="23" fill="#a8743e" stroke="${k}" stroke-width="1.2"/><rect x="10" y="10" width="12" height="18" fill="#7a5230" stroke="${k}" stroke-width="1.2"/><path d="M10 13h12M10 19h12M10 25h12" stroke="#3e3c3a" stroke-width="2"/><circle cx="19.5" cy="17" r="1.4" fill="none" stroke="#9a9894" stroke-width="0.9"/>`,
        iron_gate: `<path d="M5 29 V4 M27 29 V4" stroke="#2e2c2a" stroke-width="3"/><path d="M8 28 V9 M11 28 V8 M14 28 V9 M17 28 V8 M20 28 V9 M23 28 V8" stroke="#4a4846" stroke-width="1.4"/><path d="M7 12 H25 M7 21 H25 M7 27 H25" stroke="#3e3c3a" stroke-width="1.6"/><path d="M11 8 L11 5 M17 8 L17 5 M23 8 L23 5" stroke="#8a8884" stroke-width="1.2"/>`,
        barred_window: `<rect x="4" y="5" width="24" height="23" fill="#9a968e" stroke="${k}" stroke-width="1.2"/><path d="M4 11h24M4 17h24M4 23h24M12 5v6M20 11v6M12 17v6M20 23v5" stroke="#4a4740" stroke-width="0.8"/><rect x="10" y="9" width="12" height="10" fill="#1a2630" stroke="#4a4740" stroke-width="1.4"/><path d="M12.5 9v10M15 9v10M17.5 9v10M20 9v10" stroke="#5a5856" stroke-width="1.2"/>`,
        iron_railing: `<path d="M3 13 H29 M3 27 H29" stroke="#3e3c3a" stroke-width="2"/><path d="M4 11 V29 M16 11 V29 M28 11 V29" stroke="#2e2c2a" stroke-width="2.6"/><path d="M7 13 V27 M10 13 V27 M13 13 V27 M19 13 V27 M22 13 V27 M25 13 V27" stroke="#5a5856" stroke-width="1"/><circle cx="4" cy="10" r="1.6" fill="#8a8884"/><circle cx="16" cy="10" r="1.6" fill="#8a8884"/><circle cx="28" cy="10" r="1.6" fill="#8a8884"/>`,
        wood_fence: `<path d="M5 29 V10 L7 7 L9 10 V29 Z M14 29 V10 L16 7 L18 10 V29 Z M23 29 V10 L25 7 L27 10 V29 Z" fill="#5a3a1e" stroke="${k}" stroke-width="0.8"/><path d="M3 14 H29 M3 22 H29" stroke="#a8743e" stroke-width="3"/>`,
        copper_roof: `<path d="M3 24 L29 10 L29 15 L3 29 Z" fill="#58987f" stroke="${k}" stroke-width="1.2"/><path d="M8 26.4 L8 21.3 M13 23.7 L13 18.6 M18 21 L18 15.9 M23 18.3 L23 13.2" stroke="#3c705f" stroke-width="1.6"/><path d="M3 29 L29 15" stroke="#b6683a" stroke-width="1.4"/>`,
        copper_lantern: `<path d="M9 30 V5 H22" fill="none" stroke="#5a3a1e" stroke-width="2.4"/><path d="M21 5 V8" stroke="#2e2c2a" stroke-width="1"/><path d="M17 11 L21 8 L25 11 Z" fill="#b6683a" stroke="${k}" stroke-width="0.8"/><rect x="18" y="11" width="6" height="8" fill="#ffd68c" stroke="#b6683a" stroke-width="1.2"/><path d="M18 19 H24 L21 22 Z" fill="#b6683a"/>`,
        iron_stove: `<rect x="6" y="13" width="16" height="13" fill="#3e3c3a" stroke="${k}" stroke-width="1.2"/><rect x="5" y="11" width="18" height="3" fill="#2e2c2a"/><rect x="9" y="17" width="10" height="6" fill="#ff7a2c" stroke="#6a6866" stroke-width="1.2"/><path d="M11 17v6M14 17v6M17 17v6" stroke="#2e2c2a" stroke-width="0.8"/><path d="M18 11 V3 H22 V11" fill="#2e2c2a" stroke="${k}" stroke-width="0.8"/><path d="M7 26 V29 M21 26 V29" stroke="#2e2c2a" stroke-width="2"/>`,
        anvil: `<path d="M3 11 H22 L29 14 L22 17 H19 L17 21 L21 24 H9 L13 21 L11 17 H6 Z" fill="#4a4846" stroke="${k}" stroke-width="1"/><path d="M3 11 H22" stroke="#9a9894" stroke-width="1.4"/><rect x="9" y="24" width="12" height="6" fill="#8a5a34" stroke="${k}" stroke-width="0.8"/><path d="M5 8 L13 6" stroke="#8a5a34" stroke-width="1.6"/><rect x="3" y="5" width="4" height="3" fill="#2e2c2a"/>`,
        iron_chest: `<rect x="4" y="13" width="24" height="14" fill="#7a5230" stroke="${k}" stroke-width="1.2"/><path d="M4 13 Q16 4 28 13 Z" fill="#a8743e" stroke="${k}" stroke-width="1.2"/><path d="M9 7.6 V27 M23 7.6 V27" stroke="#3e3c3a" stroke-width="2.4"/><rect x="14" y="14" width="4" height="5" fill="#9a9894" stroke="${k}" stroke-width="0.8"/>`,
        chair: `<path d="M10 4 V28 M22 16 V28 M10 16 H24 M14 16 V28" stroke="#5a3a1e" stroke-width="2.2"/><path d="M9 16 H25 V19 H9 Z" fill="#c08a52" stroke="${k}" stroke-width="0.8"/><path d="M10 7 H14 M10 11 H14" stroke="#a8743e" stroke-width="2"/>`,
        shelves: `<path d="M5 3 V30 M27 3 V30" stroke="#5a3a1e" stroke-width="2.4"/><path d="M5 9 H27 M5 18 H27 M5 27 H27" stroke="#c08a52" stroke-width="2"/><rect x="8" y="12" width="4" height="6" fill="#a85c38"/><rect x="15" y="13" width="3" height="5" fill="#ccbea0"/><rect x="21" y="12" width="4" height="6" fill="#60789a"/><rect x="10" y="21" width="4" height="6" fill="#b6683a"/><rect x="19" y="22" width="3" height="5" fill="#8ca06e"/>`,
        weapon_rack: `<path d="M4 29 H28 M5 29 V5 M27 29 V5 M4 7 H28 M4 19 H28" stroke="#5a3a1e" stroke-width="2"/><path d="M10 27 V9" stroke="#c8c6c0" stroke-width="2"/><path d="M8 10 H12" stroke="#4a4846" stroke-width="1.6"/><path d="M16 27 V6" stroke="#8a5a34" stroke-width="1.6"/><path d="M16 9 L20.5 7 V14 L16 12 Z" fill="#9a9894"/><path d="M23 27 V8" stroke="#8a5a34" stroke-width="1.4"/><path d="M23 3 L24.5 8 H21.5 Z" fill="#c8c6c0"/>`,
        armour_stand: `<path d="M16 29 V8 M9 29 H23" stroke="#5a3a1e" stroke-width="2"/><path d="M10 12 H22 L20.5 24 H11.5 Z" fill="#8a8884" stroke="${k}" stroke-width="1.1"/><circle cx="16" cy="7" r="4" fill="#5a5856" stroke="${k}" stroke-width="1"/><path d="M13 8 H19" stroke="#2e2c2a" stroke-width="1.4"/><ellipse cx="9.5" cy="12.5" rx="2.6" ry="2" fill="#5a5856"/><ellipse cx="22.5" cy="12.5" rx="2.6" ry="2" fill="#5a5856"/>`,
        copper_bell: `<path d="M5 30 V4 M27 30 V4 M3 5 H29" stroke="#5a3a1e" stroke-width="2.4"/><path d="M16 5 V9" stroke="#2e2c2a" stroke-width="1.2"/><path d="M11 22 Q11 9 16 9 Q21 9 21 22 L23 24 H9 Z" fill="#b6683a" stroke="${k}" stroke-width="1"/><circle cx="16" cy="25.5" r="1.6" fill="#2e2c2a"/>`,
        copper_bath: `<path d="M3 14 H29 Q28 25 22 26 H10 Q4 25 3 14 Z" fill="#b6683a" stroke="${k}" stroke-width="1.2"/><path d="M3 14 H29" stroke="#d68e56" stroke-width="2"/><path d="M5 15.4 H27" stroke="#6096b2" stroke-width="1.8"/><path d="M8 26 L7 29 M24 26 L25 29" stroke="#d68e56" stroke-width="2"/><path d="M12 11 Q13 8 12 5 M17 11 Q18 8 17 5" stroke="#c8d4dc" stroke-width="1" fill="none"/>`,
        stone_pillar: `<rect x="9" y="26" width="14" height="4" fill="#74706a" stroke="${k}" stroke-width="0.8"/><rect x="12" y="7" width="8" height="19" fill="#9a968e" stroke="${k}" stroke-width="1"/><path d="M14.6 7 V26 M17.4 7 V26" stroke="#74706a" stroke-width="0.8"/><rect x="9" y="3" width="14" height="4" fill="#aca8a0" stroke="${k}" stroke-width="0.8"/>`,
      };
      if (I37[type]) return s(I37[type]);
      // round 31: the new pieces
      if (P.palisade) return s([5, 10, 15, 20, 25].map((x) => `<path d="M${x} 29 V9 L${x + 2.5} 4 L${x + 5} 9 V29 Z" fill="${x % 10 ? '#a8743e' : '#8a5a34'}" stroke="${k}" stroke-width="1"/>`).join('') + `<path d="M4 14h25M4 22h25" stroke="#5a3a1e" stroke-width="1.6"/>`);
      if (P.battlement) return s(`<path d="M3 29 V14 H9 V8 H14 V14 H18 V8 H23 V14 H29 V29 Z" fill="${f}" stroke="${k}" stroke-width="1.2"/><path d="M3 21h26M10 14v7M22 14v7M16 21v8" stroke="${d}" stroke-width="0.8"/>`);
      if (P.slit) return s(`<rect x="4" y="5" width="24" height="23" fill="${f}" stroke="${k}" stroke-width="1.2"/><path d="M4 11h24M4 17h24M4 23h24" stroke="${d}" stroke-width="0.8"/><rect x="14" y="8" width="4" height="15" fill="#1a2630" stroke="${d}" stroke-width="1.2"/>`);
      if (P.floor) return s(`<path d="M3 17 L16 10 L29 17 L16 24 Z" fill="${wood ? '#c08a52' : '#aeaaa2'}" stroke="${k}" stroke-width="1.2"/><path d="M3 17 V20 L16 27 L29 20 V17 L16 24 Z" fill="${d}" stroke="${k}" stroke-width="1"/><path d="${wood ? 'M7 15 L20 22 M11 13 L24 20 M15 11 L27 17.6' : 'M9.5 13.5 L22.5 20.5 M9.5 20.5 L22.5 13.5'}" stroke="${d}" stroke-width="0.8"/>`);
      if (P.tile) return s(`<path d="M3 20 L16 13 L29 20 L16 27 Z" fill="${wood ? '#c08a52' : '#aeaaa2'}" stroke="${k}" stroke-width="1.2"/><path d="${wood ? 'M7 18 L20 25 M11 16 L24 23 M15 14 L27 20.6' : 'M9.5 16.5 L22.5 23.5 M9.5 23.5 L22.5 16.5'}" stroke="${d}" stroke-width="0.8"/><path d="M5 30 Q16 26 27 30" stroke="#5f7a3a" stroke-width="1.4" fill="none"/>`);
      if (P.stairs) return s(`<path d="M3 29 V24 H9 V19 H15 V14 H21 V9 H29 V29 Z" fill="${f}" stroke="${k}" stroke-width="1.2"/><path d="M3 24h6M9 19h6M15 14h6M21 9h8" stroke="${wood ? '#e0b070' : '#d6d2ca'}" stroke-width="1"/>`);
      if (P.door && !wood) return s(`<rect x="4" y="5" width="24" height="23" fill="${f}" stroke="${k}" stroke-width="1.2"/><path d="M4 11h24M4 17h24M4 23h24" stroke="${d}" stroke-width="0.8"/><path d="M10 28 V14 Q16 8 22 14 V28 Z" fill="#c08a52" stroke="${d}" stroke-width="1.4"/><circle cx="19" cy="21" r="1" fill="${k}"/>`);
      if (P.fire) return s(`<path d="M16 5 Q23 12 21 18 Q19.5 22 16 22 Q12.5 22 11 18 Q9 12 16 5 Z" fill="#ff8a2a" stroke="#7a2a0c" stroke-width="1"/><path d="M16 11 Q19 15 18 18 Q17 20 16 20 Q15 20 14 18 Q13 15 16 11 Z" fill="#ffe08a"/><path d="M6 27 L26 21 M6 21 L26 27" stroke="#5a3a1e" stroke-width="3"/><ellipse cx="16" cy="26" rx="12" ry="3" fill="none" stroke="#8a867e" stroke-width="2" stroke-dasharray="3 2"/>`);
      if (P.bed) return s(`<path d="M3 26 V12 H7 V18 H29 V26" fill="none" stroke="${k}" stroke-width="1.4"/><rect x="7" y="17" width="22" height="6" fill="#ded2b6" stroke="${k}" stroke-width="1"/><rect x="15" y="16" width="14" height="7" fill="#96302a" stroke="${k}" stroke-width="1"/><rect x="8" y="14" width="6" height="4" rx="1" fill="#f0ead8" stroke="${k}" stroke-width="0.8"/><path d="M3 26h26" stroke="#5a3a1e" stroke-width="2.4"/>`);
      if (P.light) return s(`<path d="M15 30 V13 H17 V30 Z" fill="#5a3a1e" stroke="${k}" stroke-width="0.8"/><path d="M12.5 13 H19.5 L18 10 H14 Z" fill="#3e3c3a" stroke="${k}" stroke-width="0.8"/><path d="M16 2 Q20.5 6 19 9.6 Q18 11 16 11 Q14 11 13 9.6 Q11.5 6 16 2 Z" fill="#ff9a3a" stroke="#7a2a0c" stroke-width="0.8"/>`);
      if (type === 'banner') return s(`<path d="M8 30 V3" stroke="#5a3a1e" stroke-width="2"/><path d="M8 5 H25" stroke="#5a3a1e" stroke-width="1.6"/><path d="M10 5 H24 V23 L17 19 L10 23 Z" fill="#96302a" stroke="${k}" stroke-width="1"/><path d="M17 9 L20 12 L17 15 L14 12 Z" fill="#d6aa50"/>`);
      if (type === 'table') return s(`<path d="M3 13 L22 9 L29 13 L10 17 Z" fill="#c08a52" stroke="${k}" stroke-width="1.1"/><path d="M5 14 V25 M10 17 V28 M27 14 V24 M21 11 V20" stroke="#5a3a1e" stroke-width="2"/>`);
      if (type === 'bench') return s(`<path d="M3 17 L24 13 L29 16 L8 20 Z" fill="#c08a52" stroke="${k}" stroke-width="1.1"/><path d="M6 19 V26 M25 16 V23" stroke="#5a3a1e" stroke-width="3"/>`);
      if (type === 'barrel') return s(`<path d="M9 5 H23 Q26 16 23 28 H9 Q6 16 9 5 Z" fill="#a8743e" stroke="${k}" stroke-width="1.2"/><path d="M8 10 H24 M7.6 22 H24.4" stroke="#46423e" stroke-width="2"/><path d="M13 5 Q12 16 13 28 M19 5 Q20 16 19 28" stroke="#5a3a1e" stroke-width="0.8" fill="none"/>`);
      if (P.slot === 'cell') return s(`<path d="M3 24 L29 10 L29 15 L3 29 Z" fill="${P.look === 'stone' ? '#5a6070' : '#8a5a34'}" stroke="#1a1208" stroke-width="1.2"/><path d="M9 23.5 L29 13 M16 20 L29 13.4" stroke="#1a1208" stroke-width="0.8" opacity="0.5"/>`);
      if (P.slot === 'free') return s(`<rect x="6" y="11" width="20" height="15" rx="1" fill="#a8743e" stroke="#1a1208" stroke-width="1.2"/><path d="M6 17h20M12 11v15M20 11v15" stroke="#5a3a1e" stroke-width="1"/>`);
      const frame = `<rect x="4" y="5" width="24" height="23" fill="${f}" stroke="#1a1208" stroke-width="1.2"/>`;
      const lines = wood ? '<path d="M4 11h24M4 17h24M4 23h24" stroke="#5a3a1e" stroke-width="0.8"/>' : '<path d="M4 11h24M4 17h24M4 23h24M12 5v6M20 11v6M12 17v6M20 23v5" stroke="#4a4740" stroke-width="0.8"/>';
      if (P.door) return s(`${frame}<rect x="10" y="10" width="12" height="18" fill="#c08a52" stroke="${d}" stroke-width="1.2"/><circle cx="19" cy="19" r="1" fill="#1a1208"/>`);
      if (P.window) return s(`${frame}${lines}<rect x="11" y="9" width="10" height="9" fill="#2a3c48" stroke="${d}" stroke-width="1.4"/><path d="M16 9v9M11 13.5h10" stroke="${d}" stroke-width="1"/>`);
      return s(frame + lines);
    }
    const TAB_INK = { wood: '#b07a40', stone: '#a7a39b', metal: '#6fae96', home: '#c98e6a', misc: '#d9a24e' };     // (round 37: Metal, Home)
    function tabOf() { return BU.TABS.find((t) => t.id === (building && building.tab)) || BU.TABS[0]; }
    function renderBuildBar() {
      const list = $('build-pieces'), tabs = $('build-tabs');
      list.textContent = ''; tabs.textContent = '';
      if (!building) return;
      // round 31: Wood, Stone, Misc down the side (R for the next); the open one's pieces (1 to 9)
      const open = tabOf();
      for (const t of BU.TABS) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btab'; b.setAttribute('role', 'tab'); b.dataset.tab = t.id;
        b.setAttribute('aria-selected', String(t === open));
        b.style.setProperty('--k', TAB_INK[t.id] || '#888');
        b.title = `${t.name}: ${t.pieces.map((x) => BU.PIECES[x].name).join(', ')} (R for the next kind)`;
        b.innerHTML = `<i></i>${t.name}<span class="n">${t.pieces.length}</span>${t === open ? '<span class="key">R</span>' : ''}`;
        b.addEventListener('click', () => { pickTab(t.id); b.blur(); });
        tabs.appendChild(b);
      }
      open.pieces.forEach((type, k) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'bp';
        b.setAttribute('aria-pressed', String(!building.remove && building.type === type));
        const short = BU.shortOf(type, inventory);
        b.classList.toggle('short', !!short);
        b.title = `${BU.PIECES[type].name}: ${BU.costText(type)} (${k + 1})`;
        b.innerHTML = `${pieceIcon(type)}<span class="bp-name">${BU.PIECES[type].name}</span><small>${BU.costText(type)}</small><span class="key">${k + 1}</span>`;
        b.addEventListener('click', () => { pickPiece(type); b.blur(); });
        list.appendChild(b);
      });
      $('build-remove').setAttribute('aria-pressed', String(building.remove));
      $('build-remove').innerHTML = building.remove ? `Back to building <span class="key">X</span>` : `Take down <span class="key">X</span>`;
      // (round 23: taking down, the bar says so: Place becomes Take down, and Next steps through the pieces near you)
      $('build-next').hidden = !building.remove;
      $('build-place').innerHTML = building.remove ? `Take down <span class="key">${touchMode ? 'Tap' : 'Click'}</span>` : `Place <span class="key">${touchMode ? 'Tap' : 'Click'}</span>`;
      $('build-place').classList.toggle('taking', building.remove);
      $('buildbar').classList.toggle('taking', building.remove);
      // (round 37: and copper and iron, when you have some or the tab open builds with them)
      const cu = inventory.count('copper_ore'), fe = inventory.count('iron_ore'), metal = building && ['metal', 'home', 'misc'].includes(building.tab);
      $('build-have').textContent = `You carry ${inventory.count('wood')} wood, ${inventory.count('stone')} stone` + (cu || fe || metal ? `, ${cu} copper ore, ${fe} iron ore` : '') + (builds.homes().length ? ` · ${builds.homes().length} of ${BU.BD.homes.max} homes` : '');
    }
    function pickPiece(type) {
      if (!building) return;
      building.type = type; building.remove = false; building.turn = 0; lastPiece = type;
      const t = BU.TABS.find((x) => x.pieces.includes(type));
      if (t) building.tab = t.id;
      renderBuildBar();
    }
    // round 31: open another kind of piece (its first piece, or the one you used in it last)
    const lastInTab = {};
    function pickTab(id) {
      if (!building) return;
      const t = BU.TABS.find((x) => x.id === id);
      if (!t) return;
      if (building.type) lastInTab[building.tab] = building.type;
      building.tab = id;
      pickPiece(lastInTab[id] && t.pieces.includes(lastInTab[id]) ? lastInTab[id] : t.pieces[0]);
    }
    function updateBuild() {
      if (!building) return;
      if (den.active || playerCombat.dead || travelling) { setBuild(false); return; }
      if (playerCombat.inCombat()) { setBuild(false); toast('Something is after you: the hammer goes away.'); return; }
      const dir = camDir();
      let s = null, why = null, key = '';
      if (building.remove) {
        const p = aimPiece();
        if (p) { s = p; key = 'remove:' + p.id; why = builds.removeBlock(p, inventory); }
        const near = p ? 0 : removeCandidates().length;
        buildHint.textContent = p ? (why || `Take down the ${BU.PIECES[p.type].name.toLowerCase()}: ${BU.costText(p.type)} back. ${touchMode ? 'Tap Take down, or Next for another piece.' : 'Click or Enter; Tab for the next piece.'}`)
          : near ? `Look at what you built, or ${touchMode ? 'tap Next' : 'press Tab'} to pick the pieces near you one by one.` : 'Nothing you built is within reach.';
      } else {
        s = builds.spot(building.type, player.position, dir, building.turn, groundAt);
        why = builds.check(s, buildEnv(), inventory);
        key = `${s.type}:${s.rot}` + (s.c ? ':' + s.c.join(',') : '');
        buildHint.textContent = why || `${BU.PIECES[s.type].name}: ${BU.costText(s.type)}. ${touchMode ? 'Tap Place to build it here.' : 'Click, Enter or Place to build it here.'}`;
      }
      building.spot = s; building.why = why;
      buildHint.classList.toggle('no', !!why || !s);
      const mat = building.remove ? ghostNo : why ? ghostNo : ghostOk;
      if (!s) { if (ghost) ghost.visible = false; return; }
      if (key !== ghostKey) {
        if (ghost) { scene.remove(ghost); if (ghost.userData.ownGeo) ghost.userData.ownGeo.dispose(); }
        ghost = pieceGroup(Object.assign({}, s, { open: false }), mat);
        ghost.scale.setScalar(building.remove ? 1.04 : 1);
        scene.add(ghost);
        ghostKey = key;
      }
      ghost.visible = true;
      ghost.position.set(s.x, s.y + (building.remove ? -0.02 : 0), s.z);
      ghost.traverse((o) => { if (o.isMesh) o.material = mat; });
    }
    // Round 23 (owner, 2026-11-30: "make build menu easier to use. at the moment breaking a built thing is hrd especially
    // for roofs"). The piece to take down: the one under the middle of the view, now up to TAKE_REACH m from you along the
    // ground at any height (a roof's middle was more than the old 5 m from your chest), else the one nearest the middle
    // of the view; Next (Tab) steps through every piece near you, the nearest to where you look first, and holds it until
    // you turn away or walk on.
    const ray = new THREE.Raycaster(), rayMid = new THREE.Vector2(0, 0), camFwd = new THREE.Vector3(), toPiece = new THREE.Vector3();
    const TAKE_REACH = 7, TAKE_CONE = 0.28;
    const flatFrom = (x, z) => Math.hypot(x - player.position.x, z - player.position.z);
    function pieceCentre(v) {
      if (!v.centre) v.centre = new THREE.Box3().setFromObject(v.group).getCenter(new THREE.Vector3());
      return v.centre;
    }
    function lookedAtPiece() {
      ray.setFromCamera(rayMid, camera);
      ray.far = 26;
      const vs = [...pieceVis.values()];
      for (const h of ray.intersectObjects(vs.map((v) => v.group), true)) {
        let o = h.object;
        while (o && !vs.some((v) => v.group === o)) o = o.parent;
        const v = vs.find((x) => x.group === o);
        if (v && flatFrom(h.point.x, h.point.z) < TAKE_REACH) return v.p;
      }
      return null;
    }
    // every piece within reach, by how far from the middle of the view it is (radians)
    function removeCandidates() {
      camera.getWorldDirection(camFwd);
      const out = [];
      for (const v of pieceVis.values()) {
        const c = pieceCentre(v);
        if (flatFrom(c.x, c.z) > TAKE_REACH) continue;
        toPiece.copy(c).sub(camera.position).normalize();
        out.push({ p: v.p, ang: Math.acos(Math.max(-1, Math.min(1, toPiece.dot(camFwd)))) });
      }
      return out.sort((a, b) => a.ang - b.ang);
    }
    function aimPiece() {
      const pin = building.pinned;
      if (pin) {
        const v = pieceVis.get(pin.p.id);
        const turned = Math.abs(Math.atan2(Math.sin(player.facingYaw - pin.yaw), Math.cos(player.facingYaw - pin.yaw))) > 0.6 || Math.abs(camYawNow() - pin.cam) > 0.6;
        if (v && !turned && flatFrom(pin.x, pin.z) < 1.5 && flatFrom(pieceCentre(v).x, pieceCentre(v).z) < TAKE_REACH) return pin.p;
        building.pinned = null;
      }
      const hit = lookedAtPiece();
      if (hit) return hit;
      const c = removeCandidates();
      return c.length && c[0].ang < TAKE_CONE ? c[0].p : null;
    }
    function camYawNow() { camera.getWorldDirection(camFwd); return Math.atan2(camFwd.x, camFwd.z); }
    function nextPiece() {
      if (!building) return;
      if (!building.remove) { building.remove = true; renderBuildBar(); }
      const c = removeCandidates();
      if (!c.length) { toast('Nothing you built is within reach.'); return; }
      const cur = building.spot && building.spot.id !== undefined ? building.spot : null;
      const i = c.findIndex((x) => x.p === cur);
      building.pinned = { p: c[(i + 1) % c.length].p, yaw: player.facingYaw, cam: camYawNow(), x: player.position.x, z: player.position.z };
      ghostKey = '';
    }
    function buildHere() {
      if (!building) return;
      updateBuild();                       // (where it goes now: the piece, turn and look of this moment, not the last frame's)
      if (!building || !building.spot) return;
      if (building.why) { toast(building.why); return; }
      const swing = CD.weapons.hammer;
      playerCombat.action = { type: 'attack', style: swing.style, variant: 0, t: 0, hitAt: 0.25, duration: 0.5, atk: null, target: null, fired: false };
      if (building.remove) {
        const p = building.spot, why = builds.remove(p, inventory);
        builds.events.length = 0;
        if (why) { toast(why); return; }
        removePieceVis(p);
        building.pinned = null;
        toast(`Taken down: ${BU.costText(p.type)} back in your bag.`);
      } else {
        const p = builds.place(building.spot, inventory);
        builds.events.length = 0;
        addPieceVis(p);
      }
      inventory.events.length = 0;
      sound.place();
      afterInventory();
      ghostKey = '';
      renderBuildBar();
      saveGame();
    }
    $('build-btn').addEventListener('click', (e) => { setBuild(!building); e.currentTarget.blur(); });
    $('build-turn').addEventListener('click', (e) => { if (building) building.turn++; e.currentTarget.blur(); });
    $('build-remove').addEventListener('click', (e) => { if (building) { building.remove = !building.remove; building.pinned = null; renderBuildBar(); } e.currentTarget.blur(); });
    $('build-next').addEventListener('click', (e) => { nextPiece(); e.currentTarget.blur(); });
    $('build-place').addEventListener('click', (e) => { buildHere(); e.currentTarget.blur(); });
    $('build-done').addEventListener('click', (e) => { setBuild(false); e.currentTarget.blur(); });
    // keys while the hammer is out (the rest of the keys work as always)
    function buildKey(code) {
      if (!building) return false;
      const k = /^(Digit|Numpad)([1-9])$/.exec(code), here = tabOf().pieces;
      if (k && here[+k[2] - 1]) { pickPiece(here[+k[2] - 1]); return true; }
      if (code === 'KeyR') { const i = BU.TABS.indexOf(tabOf()); pickTab(BU.TABS[(i + 1) % BU.TABS.length].id); return true; }     // (round 31: the next kind)
      if (code === 'KeyQ' || code === 'KeyE') { building.turn += code === 'KeyE' ? 1 : 3; return true; }
      if (code === 'KeyX') { building.remove = !building.remove; building.pinned = null; renderBuildBar(); return true; }
      if (code === 'Tab') { nextPiece(); return true; }                          // (round 23: the next piece near you)
      if (code === 'Enter' || code === 'NumpadEnter') { buildHere(); return true; }
      if (code === 'Escape' || code === 'KeyB') { setBuild(false); return true; }
      return false;
    }

    // ---- round 31: fires to cook at, beds to rest in (homes), and where you get up after a fall
    const RAW_MEAT = Object.keys(CD.items).filter((id) => CD.items[id].cooks);
    // (round 34) what n meals of a food do, in words
    function mealSays(F, n) {
      const p = Math.round(Math.abs(F.per !== undefined ? F.per * n : (F.effect === 'warm' ? F.value : F.value - 1)) * 1000) / 10;
      return { hearty: `you take ${p}% less damage`, fire: `you hit ${p}% harder`, light: `you run ${p}% faster`, well: `your health is ${p}% greater`,
        warm: `you get back ${p}% of your health a second` }[F.effect] || F.name;
    }
    let worldFires = null;
    // Every fire you can cook at: the campfires you built, the fires in towns and camps (the land's parts), a beacon you
    // lit, the fires in the dungeon you are in. {x, y, z} of the nearest within reach of `pos`, or null.
    function nearFire(pos, reach = (BU.BD.cook || { reach: 3.5 }).reach) {
      if (!worldFires) {
        worldFires = [];
        for (const P of (WORLD.frontier && WORLD.frontier.parts) || []) for (const f of P.fires || []) worldFires.push({ x: f[0], y: f[1], z: f[2] });
      }
      let best = null, bestD = reach;
      const look = (x, y, z) => { const d = Math.hypot(x - pos.x, z - pos.z); if (d < bestD && Math.abs(y - pos.y) < 3) { best = { x, y, z }; bestD = d; } };
      for (const p of builds.pieces) if (BU.PIECES[p.type].fire) look(p.x, p.y, p.z);
      if (!den.active) for (const f of worldFires) look(f.x, f.y, f.z);
      for (const g of questFires.values()) look(g.position.x, g.position.y, g.position.z);
      if (den.active && WORLD.dungeons[den.id]) {
        const G = WORLD.dungeons[den.id], o = G.origin;
        for (const f of G.fires || []) look(o[0] + f[0], o[1] + f[1], o[2] + f[2]);
      }
      return best;
    }
    function cookAll() {
      if (!unlocked('cook')) { notYet('cook'); return; }          // (round 39)
      const f = nearFire(player.position);
      for (const id of RAW_MEAT) if (inventory.count(id)) inventory.use(id, playerCombat, { fire: !!f });
      afterInventory();
    }
    // Rest in a bed: your health back, the game saved; it is a home you can get up at after a fall
    function restAt(bed) {
      if (playerCombat.inCombat()) { toast('Not now: something is after you.'); return; }
      playerCombat.health = playerCombat.maxHealth;
      saveGame();
      sound.place();
      const near = nearestPlaceName(bed.x, bed.z);
      toast(`Home ${bed.home}${near ? ` (${near})` : ''}: you rest, and the game is saved. If you fall, you can get up here.`);
    }
    function nearestPlaceName(x, z) {
      let best = null, bestD = Infinity;
      for (const p of WD.PLACES) {
        if (p.kind === 'territory') continue;
        const d = Math.hypot(p.pos[0] - x, p.pos[1] - z);
        if (d < bestD) { best = p; bestD = d; }
      }
      return best ? (bestD < (best.r || 30) + 20 ? `in ${best.name}` : `near ${best.name}`) : '';
    }
    // where you get up at a home: beside the bed, on its floor or the ground
    function homeSpot(bed) {
      const a = bed.rot * Math.PI / 2, side = [Math.cos(a) * 1.3, -Math.sin(a) * 1.3];
      for (const k of [1, -1]) {
        const x = bed.x + side[0] * k, z = bed.z + side[1] * k;
        const onFloor = builds.pieces.some((f) => BU.isFloor(f.type) && Math.abs(f.y - bed.y) < 0.05 && Math.abs(f.x - x) <= BU.GRID / 2 && Math.abs(f.z - z) <= BU.GRID / 2);
        const y = onFloor ? bed.y + 0.05 : world.groundY(x, z) + 0.2;
        if (!onFloor && bed.y > world.groundY(bed.x, bed.z) + 1.2) continue;      // (a bed upstairs: get up on its floor)
        return { x, y, z, yaw: Math.atan2(bed.x - x, bed.z - z) };
      }
      return { x: bed.x, y: bed.y + 0.6, z: bed.z, yaw: 0 };
    }
    // Owner: "a bed for a save spot where you can select to respawn after death [current place/home1/home2/home 3(max)]".
    // You fall: a choice comes up (when you have a home): get up here (the nearest waystone you touched, as before), or
    // at Home 1, 2 or 3. Until you choose you stay down.
    const fallenEl = $('fallen');
    function offerRespawn() {
      const homes = builds.homes();
      if (!homes.length) {
        if (!fallenHinted) { fallenHinted = true; setTimeout(() => toast('Build a bed (Build, Misc) and it is a home: when you fall, you can choose to get up there.'), 2600); }
        return;
      }
      cw.holdRevive = true;
      const list = $('fallen-list');
      list.textContent = '';
      const here = cw.respawnPoint, hereName = den.active ? 'the way in' : nearestPlaceName(here.x, here.z);
      const row = (label, sub, go) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'pick fallen-row';
        b.innerHTML = `${label}<small>${sub}</small>`;
        b.addEventListener('click', () => { b.blur(); go(); });
        list.appendChild(b);
      };
      row('Here', den.active ? 'At the dungeon\'s way in' : `The nearest waystone you touched${hereName ? ', ' + hereName : ''}`, () => getUp(null));
      for (const bed of homes) row(`Home ${bed.home}`, nearestPlaceName(bed.x, bed.z) || 'your bed', () => getUp(bed));
      setTimeout(() => { if (playerCombat.dead && cw.holdRevive) { fallenEl.hidden = false; freeMouse(); } }, 900);
    }
    let fallenHinted = false;
    function getUp(bed) {
      fallenEl.hidden = true;
      if (bed) {
        const sp = homeSpot(bed);
        if (den.active) leaveDen(true);
        if (trial) leaveTrial(true, true);
        cw.respawnPoint = V.make(sp.x, sp.y, sp.z);
        cw.holdRevive = false;
        cw.revive(playerCombat);
        teleport([sp.x, sp.y, sp.z], sp.yaw, `Home ${bed.home}: you wake in your own bed.`);
        cw.respawnPoint = landRespawn(V.make(sp.x, sp.y, sp.z));
      } else {
        cw.holdRevive = false;
        cw.revive(playerCombat);
      }
    }

    // ---- a storage crate: what it holds and your bag side by side; tap a row to move it across
    const crateEl = $('crate');
    let crateOf = null;
    function openCrate(p) { crateOf = p; crateEl.hidden = false; openPanel(null); setShop(false); renderCrate(); freeMouse(); }
    function closeCrate() { if (crateEl.hidden) return; crateEl.hidden = true; crateOf = null; }
    function crateRow(x, onClick) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'crate-row';
      b.innerHTML = `${IC.iconOf(x)}<span class="${rarityCls(x)}">${itemName(x)}</span><b>${x.n > 1 ? '×' + x.n : ''}</b>`;
      b.addEventListener('click', onClick);
      return b;
    }
    function renderCrate() {
      if (!crateOf) return;
      const cap = BU.PIECES[crateOf.type].store, inside = $('crate-in'), bagList = $('crate-bag');
      inside.textContent = ''; bagList.textContent = '';
      $('crate-count').textContent = `${crateOf.items.length} / ${cap}`;
      $('crate-name').textContent = BU.PIECES[crateOf.type].name;               // (round 37: or an iron-bound chest)
      crateOf.items.forEach((x, k) => inside.appendChild(crateRow(x, () => {
        if (!builds.takeOut(crateOf, inventory, k)) toast(CD.items[crateOf.items[k].id] && inventory.whichOf(crateOf.items[k].id) === 'mats' ? 'Your materials bag is full.' : 'Your bag is full.');
        inventory.events.length = 0; afterInventory(); renderCrate(); saveGame();
      })));
      if (!crateOf.items.length) { const d = document.createElement('p'); d.className = 'crate-empty'; d.textContent = 'Empty. Tap something in your bag to put it here.'; inside.appendChild(d); }
      // (round 21b: from the bag and the materials bag)
      for (const which of ['bag', 'mats']) inventory.list(which).forEach((x, k) => {
        if (CD.items[x.id].kind === 'tool') return;            // (your tools stay with you)
        bagList.appendChild(crateRow(x, () => {
          if (!builds.store(crateOf, inventory, k, which)) toast(`The crate is full (${cap} kinds of thing).`);
          afterInventory(); renderCrate(); saveGame();
        }));
      });
    }
    $('crate-close').addEventListener('click', () => closeCrate());
    // Lab tools (round 9): see a dungeon's end without fighting it: its boss falls, the golden chest appears
    // round 13: the raid: stand at the way into the next guardian's room (everything before it falls),
    // or fell the guardian you are fighting
    function nextRaidFight() { return den.raidFights.find((f) => f.boss && !f.boss.dead) || null; }
    $('lab-raid-next').addEventListener('click', () => {
      const f = den.active && den.raid ? nextRaidFight() : null;
      if (!f) { toast(den.active && den.raid ? 'Every guardian is down.' : 'Go into the Sealed Rift first (Travel).'); return; }
      const D = DUNGEONS[den.id], i = D.rooms.findIndex((r) => r.fight === f.id), room = D.rooms[i], prev = den.roomBefore(i);
      for (const r of den.rooms) if (r.index < i) for (const m of r.members) if (!m.dead) cw.kill(m, playerCombat);
      const d = Math.hypot(prev.x - room.x, prev.z - room.z) || 1, ux = (prev.x - room.x) / d, uz = (prev.z - room.z) / d;
      // (inside its room, near enough that it gets up)
      const k = Math.max(5, room.r - (f.spec.wake_in || 3.5) - 2.5);
      teleport([D.origin[0] + room.x + ux * k, D.origin[1] + 0.1, D.origin[2] + room.z + uz * k], Math.atan2(-ux, -uz));
      toast(`Lab: ${f.spec.name} is right in front of you.`);
    });
    // round 14d: the raid's Great Hall (the keeper, the seal)
    $('lab-raid-hall').addEventListener('click', () => {
      if (!den.active || !den.raid) { toast('Go into the Sealed Rift first (Travel).'); return; }
      const D = DUNGEONS[den.id], hub = D.rooms.find((r) => r.kind === 'hub');
      if (!hub) return;
      const gate = den.raidFights.find((g) => g.id === 'gatewarden');
      if (gate && gate.boss && !gate.boss.dead) cw.kill(gate.boss, playerCombat);
      teleport([D.origin[0] + hub.x, D.origin[1] + 0.1, D.origin[2] + hub.z + hub.d / 2 - 3], Math.PI);
      toast('Lab: the Great Hall. The keeper is to your right; the sealed stair ahead.');
    });
    $('lab-win-boss').addEventListener('click', () => {
      if (den.active && den.raid) {
        const f = nextRaidFight();
        if (!f) { toast('Every guardian is down.'); return; }
        cw.kill(f.boss, playerCombat);
        toast(`Lab: ${f.spec.name} falls.`);
        return;
      }
      if (!den.active || !den.chief || den.chief.dead) { toast(den.active ? 'The boss is already down.' : 'Go into a dungeon first (Travel).'); return; }
      cw.kill(den.chief, playerCombat);
      // and stand you in the hall, a few steps in front of where the chest will be
      const D = DUNGEONS[den.id], c = D.chest;
      if (c) teleport([D.origin[0] + c.pos[0] - Math.sin(c.yaw + Math.PI) * 5.5, D.origin[1] + 0.1, D.origin[2] + c.pos[2] - Math.cos(c.yaw + Math.PI) * 5.5], c.yaw + Math.PI);
      toast('Lab: the boss falls. Its golden chest is in front of you.');
    });
    // Lab tools (2026-10-26): the beast at the bottom of the dungeon
    function lairOf(D) {
      const lair = D.rooms.find((r) => r.kind === 'lair'), prev = D.rooms[D.rooms.indexOf(lair) - 1];
      const d = Math.hypot(prev.x - lair.x, prev.z - lair.z) || 1, ux = (prev.x - lair.x) / d, uz = (prev.z - lair.z) / d;
      return { lair, ux, uz };
    }
    $('lab-to-beast').addEventListener('click', () => {
      if (!den.active || !den.beast) { toast(den.active ? 'This dungeon has no beast.' : 'Go into a dungeon first (Travel).'); return; }
      for (const room of den.rooms) for (const m of room.members) if (!m.dead && m !== den.beast) cw.kill(m, playerCombat);
      const D = DUNGEONS[den.id], { lair, ux, uz } = lairOf(D);
      const x = lair.x + ux * (lair.r + 2), z = lair.z + uz * (lair.r + 2);
      teleport([D.origin[0] + x, D.origin[1] + 0.1, D.origin[2] + z], Math.atan2(-ux, -uz));
      toast(`Lab: every bandit is down. ${den.beast.name}'s lair is right in front of you.`);
    });
    $('lab-beast-p2').addEventListener('click', () => {
      const b = den.active && den.beast;
      if (!b || b.dead) { toast(den.active ? 'The beast is down already.' : 'Go into a dungeon first (Travel).'); return; }
      if (b.state === 'neutral') cw.becomeHostile(b, playerCombat);
      b.health = Math.min(b.health, Math.floor(b.maxHealth * b.bossFight.spec.phases[1].at) - 1);
      toast(`Lab: ${b.name} drops under half its health: the second phase. (Stay in the lair or it goes back to its bed.)`);
    });
    // round 13: the world boss you are nearest (within 80 m)
    function nearWorldBoss() {
      const fs = worldBosses.fights.filter((f) => f.boss && !f.boss.dead);
      fs.sort((a, b) => Math.hypot(a.boss.ch.position.x - player.position.x, a.boss.ch.position.z - player.position.z) -
        Math.hypot(b.boss.ch.position.x - player.position.x, b.boss.ch.position.z - player.position.z));
      const f = fs[0];
      return f && Math.hypot(f.boss.ch.position.x - player.position.x, f.boss.ch.position.z - player.position.z) < 80 ? f : null;
    }
    $('lab-wboss-p2').addEventListener('click', () => {
      const f = nearWorldBoss();
      if (!f) { toast('Go to a world boss first (Travel: World bosses).'); return; }
      const b = f.boss;
      if (b.state === 'neutral') cw.becomeHostile(b, playerCombat);
      b.health = Math.min(b.health, Math.floor(b.maxHealth * f.spec.phases[1].at) - 1);
      toast(`Lab: ${b.name} drops under ${Math.round(f.spec.phases[1].at * 100)}% of its health: the second phase.`);
    });
    $('lab-win-wboss').addEventListener('click', () => {
      const f = nearWorldBoss();
      if (!f) { toast('Go to a world boss first (Travel: World bosses).'); return; }
      cw.kill(f.boss, playerCombat);
      toast(`Lab: ${f.boss.name} falls. Its loot lies where it fell.`);
    });
    $('lab-win-beast').addEventListener('click', () => {
      const b = den.active && den.beast;
      if (!b || b.dead) { toast(den.active ? 'The beast is down already.' : 'Go into a dungeon first (Travel).'); return; }
      cw.kill(b, playerCombat);
      const D = DUNGEONS[den.id], c = D.beast_chest;
      if (c) teleport([D.origin[0] + c.pos[0] - Math.sin(c.yaw + Math.PI) * 5.5, D.origin[1] + 0.1, D.origin[2] + c.pos[2] - Math.cos(c.yaw + Math.PI) * 5.5], c.yaw + Math.PI);
      toast(`Lab: ${b.name} falls. Its golden chest is in front of you.`);
    });
    $('map-btn').addEventListener('click', (e) => { setWorldMap(wmEl.hidden); e.currentTarget.blur(); });
    if ($('wm-switch')) $('wm-switch').addEventListener('click', (e) => { wmView = wmFrontier() ? 'land' : 'frontier'; drawWorldMap(); renderWorldList(); e.currentTarget.blur(); });
    mmCanvas.parentElement.addEventListener('click', () => setWorldMap(true));
    let wmTimer = 0;
    // Round 20: walking into a natural barrier says what it is and to go round (once in a while, not every bump).
    const barHint = { at: -1e9, kind: null };
    function barrierHint() {
      if (!frontier || !frontier.barriers.length) return;
      const p = player.position, b = frontier.barrierAt(p.x, p.z);
      if (!b || b.depth < -0.6) return;
      const kind = frontier.barriers[b.b].kind, K = frontier.barKinds[kind], now = performance.now() / 1000;
      if (!K || (now - barHint.at < 25 && barHint.kind === kind)) return;
      barHint.at = now;
      barHint.kind = kind;
      toast(K.hint);
    }
    // Finding places as you come near (world.js Atlas): say so, count it for quests that send you
    // there, and get up again at an area's pass after a fall out there.
    function updateAtlas(dt) {
      atlas.update(player.position, dt);
      for (const ev of atlas.events) {
        if (ev.what === 'found') {
          const pl = ev.place;
          if (dis && dis.stage !== 'done') continue;                       // (round 40: not over the disaster's lines)
          if (pl.territory) toast(`${pl.name}: ${pl.blurb}`);                // (round 19: whose ground you walked onto)
          else if (pl.capital) zoneBanner(pl.name, pl.title || 'A capital', 'It is on your map (M).');       // (round 27)
          else toast(`Found: ${pl.name}${pl.levels ? ` (levels ${pl.levels.join('-')})` : ''}. It is on your map (M).`);
          sound.quest(false);
        } else if (ev.what === 'area') {
          cw.respawnPoint = landRespawn(player.position);
          if (ev.area) setTimeout(() => zoneBanner(ev.area.name, `Levels ${ev.area.levels.join(' to ')}`, ev.area.blurb), 300);
        }
      }
      atlas.events.length = 0;
      barrierHint(dt);
      for (const id of atlas.near) questLog.onReach(id);
      if (questLog.events.length) afterQuest();
      // a tracked quest that is handed in: follow the next one of its chain, else nothing
      if (atlas.tracked && atlas.tracked.startsWith('quest:') && questLog.stage(atlas.tracked.slice(6)) === 'done') {
        const q = CD.quests[atlas.tracked.slice(6)];
        const next = q && q.line ? questLog.tracked().find((t) => CD.quests[t.id].line === q.line) : null;
        atlas.track(next ? 'quest:' + next.id : null);
      }
    }
    // The marker in the world: over what you track, with its distance (at the screen's edge when it is behind you).
    const trackEl = $('track-mark'), trackLabel = $('track-label');
    let trackHtml = '';
    function updateTrackMark() {
      const t = den.active ? null : trackTarget();
      if (!t) { trackEl.hidden = true; return; }
      const d = Math.hypot(t.x - player.position.x, t.z - player.position.z);
      if (d < 6) { trackEl.hidden = true; return; }
      const y = world.groundY(t.x, t.z) + 3.2;
      p3.set(t.x, y, t.z).project(camera);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      let x = (p3.x * 0.5 + 0.5) * w, yy = (-p3.y * 0.5 + 0.5) * h;
      const behind = p3.z > 1;
      if (behind) { x = w - x; yy = h - 60; }
      const pad = 40, cx = Math.min(w - pad, Math.max(pad, x)), cy = Math.min(h - 70, Math.max(70, yy));
      trackEl.hidden = false;
      trackEl.classList.toggle('edge', behind || cx !== x || cy !== yy);
      trackEl.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -100%)`;
      const html = `${t.label}<small>${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}</small>`;
      if (html !== trackHtml) { trackHtml = html; trackLabel.innerHTML = html; }
    }

    // ---------------------------------------------------------------- faux atmospherics
    // Drifting pollen round the camera, fireflies by the pond and the forest edge, light that dims
    // as clouds pass, wind in the plants (see `swaying`), and a soft soundscape (WebAudio, no files):
    // wind, birdsong near the birds, the Bellkites' bell-like calls, coins, armour, a drink.
    const MOTES = coarse ? 150 : 300, MOTE_BOX = 34;
    const motePos = new Float32Array(MOTES * 3), moteSeed = new Float32Array(MOTES);
    for (let i = 0; i < MOTES; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * MOTE_BOX; motePos[i * 3 + 1] = Math.random() * 9; motePos[i * 3 + 2] = (Math.random() - 0.5) * MOTE_BOX;
      moteSeed[i] = Math.random() * 100;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: srgb([1.0, 0.93, 0.72]), size: 0.06, transparent: true,
      opacity: 0.6, depthWrite: false, sizeAttenuation: true }));
    motes.frustumCulled = false;
    scene.add(motes);
    const moteCentre = new THREE.Vector3();
    function updateMotes(dt, t) {
      const c = camera.position, h = MOTE_BOX / 2;
      moteCentre.set(c.x, 0, c.z);
      const ground = world.groundY(c.x, c.z);
      for (let i = 0; i < MOTES; i++) {
        const k = i * 3, sd = moteSeed[i];
        motePos[k] += (0.35 + 0.25 * Math.sin(t * 0.3 + sd)) * dt;                      // the breeze carries them east
        motePos[k + 1] += 0.12 * Math.sin(t * 0.8 + sd * 1.7) * dt;
        motePos[k + 2] += 0.2 * Math.cos(t * 0.5 + sd) * dt;
        // keep them in a box that follows the camera
        let x = motePos[k] - c.x, z = motePos[k + 2] - c.z;
        if (x > h) motePos[k] -= MOTE_BOX; else if (x < -h) motePos[k] += MOTE_BOX;
        if (z > h) motePos[k + 2] -= MOTE_BOX; else if (z < -h) motePos[k + 2] += MOTE_BOX;
        const y = motePos[k + 1] - ground;
        if (y > 9) motePos[k + 1] -= 9; else if (y < 0.2) motePos[k + 1] += 8.5;
        x = 0; z = 0;
      }
      moteGeo.attributes.position.needsUpdate = true;
    }
    // Fireflies: a few dozen warm sparks that blink near the water and under the forest edge.
    const FLIES = 70;
    const flyPos = new Float32Array(FLIES * 3), flyCol = new Float32Array(FLIES * 3), flyHome = [];
    const pond = (ENV.water && ENV.water[0]) || { x: -62, z: 6, r: 11, y: -0.45 };
    for (let i = 0; i < FLIES; i++) {
      const a = Math.random() * Math.PI * 2;
      const atPond = i < 40;
      const r = atPond ? pond.r * (0.9 + Math.random() * 0.7) : 8 + Math.random() * 30;
      const x = atPond ? pond.x + Math.cos(a) * r : -48 - Math.random() * 30, z = atPond ? pond.z + Math.sin(a) * r : -40 + Math.random() * 80;
      flyHome.push([x, world.groundY(x, z) + 0.5 + Math.random() * 1.6, z, Math.random() * 10]);
    }
    const flyGeo = new THREE.BufferGeometry();
    flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
    flyGeo.setAttribute('color', new THREE.BufferAttribute(flyCol, 3));
    const flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    flies.frustumCulled = false;
    scene.add(flies);
    function updateFlies(t) {
      for (let i = 0; i < FLIES; i++) {
        const [x, y, z, sd] = flyHome[i];
        flyPos[i * 3] = x + Math.sin(t * 0.37 + sd) * 1.2;
        flyPos[i * 3 + 1] = y + Math.sin(t * 0.61 + sd * 2) * 0.4;
        flyPos[i * 3 + 2] = z + Math.cos(t * 0.29 + sd) * 1.2;
        const glow = Math.pow(Math.max(0, Math.sin(t * 1.3 + sd * 3)), 6) * 0.9 + 0.08;
        flyCol[i * 3] = 1.0 * glow; flyCol[i * 3 + 1] = 0.78 * glow; flyCol[i * 3 + 2] = 0.32 * glow;
      }
      flyGeo.attributes.position.needsUpdate = true;
      flyGeo.attributes.color.needsUpdate = true;
    }
    // Clouds passing over: the sun dims and brightens slowly (two slow waves, never fully gone).
    const SUN_BASE = sun.intensity;
    function updateClouds(t) {
      const c = 0.5 + 0.5 * Math.sin(t * 0.045) * Math.sin(t * 0.071 + 1.3);
      const shade = 1 - 0.28 * Math.pow(c, 3);
      sun.intensity = inDenLook ? 0 : SUN_BASE * shade * (typeof sunMood === 'number' ? sunMood : 1);           // no sun in the cave (round 40: the world's mood)
      wind.strength.value = 0.85 + 0.6 * Math.max(0, Math.sin(t * 0.13) * Math.sin(t * 0.051 + 2));
    }

    // Sound (starts on the first click or key press: browsers block sound before that).
    // Three groups, each with its own volume in Settings → Sound, under one master volume:
    // world (wind, birds, the Bellkites' bells), creatures (growls, the boss) and effects
    // (hits, coins, armour, drinks).
    // (round 14: Music, and Voices: the lines read aloud, which don't go through these groups)
    const SOUND_GROUPS = [['master', 'Master'], ['world', 'Wind and birds'], ['creatures', 'Creatures'], ['effects', 'Hits and items'],
      ['music', 'Music'], ['voice', 'Voices']];
    var sound41 = null;                          // (round 41: the menus' sounds; openPanel runs before the sound is made)
    function uiSound(kind) { if (sound41) sound41.ui(kind); }
    const sound = (function () {
      const cfg = loadSound();
      let ctx = null, birdsAt = 0, hitAt = 0, dripAt = 0;
      const bus = {};
      let music = null, musicId = null;              // round 14: the music player (music.js) and what it plays
      const director = new MU.Director();
      let musicForced = null;                          // (round 35: the Lab's "Play" holds a piece until "Back to where you are")
      function start() {
        if (ctx || !cfg.on) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // (round 27b, owner on the Android app: "sound is buzzing as well artifacty"): on a phone the sound gets a bigger
        // buffer (no gaps while the page is busy drawing), a limiter (many sounds at once never clip) and nothing under
        // 90 Hz (a phone's speaker cannot play it and buzzes trying); the music's echo is a cheap one there (music.js)
        const phone = touchMode || ('ontouchstart' in window) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
        try { ctx = new AC(phone ? { latencyHint: 'playback' } : undefined); } catch (e) { try { ctx = new AC(); } catch (e2) { return; } }
        bus.master = ctx.createGain();
        {
          const lim = ctx.createDynamicsCompressor();
          lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
          bus.master.connect(lim);
          if (phone) { const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.7; lim.connect(hp); hp.connect(ctx.destination); }
          else lim.connect(ctx.destination);
        }
        for (const [k] of SOUND_GROUPS.slice(1)) { bus[k] = ctx.createGain(); bus[k].connect(bus.master); }
        bus.wind = ctx.createGain(); bus.wind.gain.value = 0; bus.wind.connect(bus.world);
        applyVolumes();
        // wind: soft filtered noise whose loudness follows the gusts
        const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) { last = last * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = last * 6; }
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 420; band.Q.value = 0.6;
        src.connect(band); band.connect(bus.wind);
        src.start();
        try { music = new MU.Player(ctx, bus.music, { light: phone }); } catch (e) { music = null; }
        try { makeBeds(); } catch (e) { amb = null; }             // (round 41)
      }
      // volume curve: the slider is linear, ears are not
      function applyVolumes() {
        if (!ctx) return;
        bus.master.gain.value = 0.7 * Math.pow(cfg.master, 2);
        for (const [k] of SOUND_GROUPS.slice(1)) bus[k].gain.value = Math.pow(cfg[k], 2) * 1.25;
      }
      function tone(group, freq, time, dur, vol, type = 'sine', slide = 0) {
        if (!ctx || !cfg.on) return;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, time);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), time + dur);
        g.gain.setValueAtTime(0.0001, time); g.gain.exponentialRampToValueAtTime(vol, time + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
        o.connect(g); g.connect(bus[group]); o.start(time); o.stop(time + dur + 0.05);
      }
      function birdsong(vol) {
        const t0 = ctx.currentTime + 0.05, base = 2600 + Math.random() * 1400, notes = 3 + Math.floor(Math.random() * 5);
        for (let k = 0; k < notes; k++) tone('world', base * (0.85 + Math.random() * 0.4), t0 + k * (0.09 + Math.random() * 0.06), 0.08, vol, 'sine', 1.25);
      }
      const near = (at) => Math.hypot(at.x - player.position.x, at.z - player.position.z);
      const ready = () => ctx && cfg.on;
      // ---- round 41 (owner: "add some more sound design throughout"): noise shaped by a filter, for the sounds that
      // are not notes (steps, swings, cloth, water, crowds); a few beds that play on under everything (water near you,
      // a town's murmur, a rift's hum), turned up and down as you go; the narrator's voice (data/voice41.json), and the
      // music hushed while he speaks or while the intro plays.
      let noiseBuf = null, amb = null, hushed = false, duck = 1, freezeGain = 1;
      function noise() {
        if (noiseBuf) return noiseBuf;
        const len = ctx.sampleRate * 2;
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return noiseBuf;
      }
      // o: { type (a filter: lowpass, bandpass, highpass), f0, f1 (its frequency, sliding), q, dur, vol, attack, delay }
      function burst(group, o) {
        if (!ctx || !cfg.on || !(o.vol > 0.0002)) return;
        const t0 = ctx.currentTime + (o.delay || 0), dur = o.dur || 0.1, a = Math.min(o.attack || 0.004, dur * 0.8);
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = noise(); src.playbackRate.value = o.rate || 1;
        f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
        f.frequency.setValueAtTime(o.f0 || 1000, t0);
        if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.vol, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(bus[group] || bus.effects);
        src.start(t0, Math.random() * 1.6); src.stop(t0 + dur + 0.05);
      }
      const farK = (at, range) => (at ? Math.max(0, 1 - near(at) / range) : 1);
      function tonesAt(group, list, k = 1) { const t0 = ctx.currentTime; for (const [f, d, v, type, slide, dl] of list) tone(group, f, t0 + (dl || 0), d, v * k, type, slide); }
      // the beds: water (a low rush), a town (voices too far off to make out), a rift (a deep beating hum)
      function makeBeds() {
        const loop = (fType, f, q) => {
          const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
          src.buffer = noise(); src.loop = true; fl.type = fType; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0;
          src.connect(fl); fl.connect(g); g.connect(bus.world); src.start();
          return { g, fl };
        };
        amb = { water: loop('lowpass', 620, 0.6), town: loop('bandpass', 520, 0.9), rift: null, levels: { water: 0, town: 0, rift: 0 } };
        const rg = ctx.createGain(); rg.gain.value = 0; rg.connect(bus.world);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.connect(rg);
        for (const [f, type, v] of [[55, 'sawtooth', 0.5], [55.6, 'sawtooth', 0.5], [82.4, 'triangle', 0.6], [164.8, 'sine', 0.25]]) {
          const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(lp); o.start();
        }
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.7; lg.gain.value = 140; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
        amb.rift = { g: rg, fl: lp };
      }
      return {
        start,
        cfg,
        setOn(on) {
          cfg.on = on; storeSound(cfg);
          if (on) { start(); if (ctx && ctx.state === 'suspended') ctx.resume(); } else if (ctx) ctx.suspend();
          syncSoundPanel();
        },
        toggle() { this.setOn(!cfg.on); toast(cfg.on ? 'Sound on' : 'Sound off'); },
        // round 14b: quiet while the game is hidden (another app on a phone), back when you return
        hidden(h) {
          if (!ctx) return;
          try { if (h) { ctx.suspend(); if (window.speechSynthesis) window.speechSynthesis.cancel(); } else if (cfg.on) ctx.resume(); } catch (e) { /* nothing to do */ }
        },
        setVolume(group, v) { cfg[group] = Math.min(1, Math.max(0, v)); storeSound(cfg); applyVolumes(); },
        update(t) {
          if (!ready()) return;
          // round 14: the music for where you are (a fight, a boss, the raid, a dungeon, a town, the area)
          if (music) {
            const where = director.update(musicState(), t);
            const id = cfg.music > 0 && !hushed ? musicForced || where : null;     // (round 41: hushed for the intro)
            if (id !== musicId) { music.play(id); musicId = id; }
            music.update();
          }
          // (round 41) the music lower while the narrator speaks or time stands still; the beds follow where you are
          bus.music.gain.setTargetAtTime(Math.pow(cfg.music, 2) * 1.25 * duck * freezeGain, ctx.currentTime, 0.25);
          if (amb) {
            const L = amb.levels, w = inDenLook ? 0 : 1;
            amb.water.g.gain.setTargetAtTime(0.11 * L.water * w, ctx.currentTime, 0.6);
            amb.town.g.gain.setTargetAtTime(0.05 * L.town * w * (0.75 + 0.25 * Math.sin(t * 0.9) * Math.sin(t * 2.3)), ctx.currentTime, 0.3);
            amb.rift.g.gain.setTargetAtTime(0.07 * L.rift, ctx.currentTime, 0.5);
            if (L.town > 0.3 && t > (amb.clinkAt || 0)) {                 // a smith at work somewhere in town
              amb.clinkAt = t + 2.5 + Math.random() * 5;
              const v = 0.018 * L.town, t0 = ctx.currentTime;
              for (let k = 0; k < 2 + Math.floor(Math.random() * 3); k++) { tone('world', 1900 + Math.random() * 300, t0 + k * 0.42, 0.25, v, 'triangle', 0.98); tone('world', 2900, t0 + k * 0.42, 0.12, v * 0.4, 'sine'); }
            }
          }
          if (inDenLook) {                     // in the cave: hardly any wind, water dripping now and then
            bus.wind.gain.setTargetAtTime(0.01, ctx.currentTime, 0.8);
            if (t > dripAt) {
              dripAt = t + 1.4 + Math.random() * 4;
              const t0 = ctx.currentTime, f = 1300 + Math.random() * 700;
              tone('world', f, t0, 0.14, 0.022, 'sine', 0.45);
              tone('world', f * 0.5, t0 + 0.05, 0.3, 0.008, 'sine', 0.7);
            }
            return;
          }
          bus.wind.gain.setTargetAtTime(0.05 + 0.09 * (wind.strength.value - 0.85), ctx.currentTime, 0.8);
          // birds sing more where the songbirds and forest are
          if (t > birdsAt) {
            birdsAt = t + 1.2 + Math.random() * 3.5;
            let d = Infinity;
            for (const cr of wilds.critters) if (cr.species === 'songbird') d = Math.min(d, near(cr.pos));
            birdsong(d < 60 ? 0.05 * (1 - d / 60) + 0.008 : 0.006);
          }
        },
        get musicId() { return musicId; },
        // (round 35) the Lab: hold a piece (null: back to where you are); what plays now and why
        forceMusic(id) { musicForced = id && MU.MUSIC.themes[id] ? id : null; if (!ctx) start(); if (ctx && ctx.state === 'suspended') ctx.resume(); return musicForced; },
        musicNow() { return { id: musicId, forced: musicForced, where: director.theme, on: !!ctx && cfg.on, volume: cfg.music, name: musicId && MU.MUSIC.themes[musicId] ? MU.MUSIC.themes[musicId].name : null }; },
        bell(at) {
          if (!ready()) return;
          const vol = 0.09 * Math.max(0.08, 1 - near(at) / 150);
          const t0 = ctx.currentTime + 0.02, f = 480 + Math.random() * 120;
          tone('world', f, t0, 2.4, vol); tone('world', f * 2.76, t0, 1.2, vol * 0.35); tone('world', f * 5.4, t0, 0.6, vol * 0.15);
        },
        // round 14: stepping through a portal: a rising rush of air and a soft rising pair of notes
        portal(raid) {
          if (!ready()) return;
          const t0 = ctx.currentTime, len = Math.floor(ctx.sampleRate * 1.2), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.6;
          f.frequency.setValueAtTime(240, t0); f.frequency.exponentialRampToValueAtTime(2200, t0 + 0.7); f.frequency.exponentialRampToValueAtTime(500, t0 + 1.15);
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
          src.connect(f); f.connect(g); g.connect(bus.effects); src.start(t0); src.stop(t0 + 1.2);
          const base = raid ? 175 : 262;
          tone('effects', base, t0 + 0.05, 1.1, 0.03, 'sine', 2.0); tone('effects', base * 1.5, t0 + 0.15, 0.95, 0.02, 'sine', 2.0);
        },
        coin() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 1800, t0, 0.12, 0.05, 'triangle'); tone('effects', 2600, t0 + 0.07, 0.18, 0.04, 'triangle'); } },
        equip(set) {
          if (!ready()) return;
          const t0 = ctx.currentTime;
          if (set === 'leather') tone('effects', 160, t0, 0.15, 0.08, 'triangle', 0.6);
          else { tone('effects', set === 'steel' ? 900 : 620, t0, 0.35, 0.05, 'square', 0.9); tone('effects', 220, t0, 0.12, 0.06, 'triangle'); }
        },
        drink() { if (ready()) { const t0 = ctx.currentTime; for (let k = 0; k < 3; k++) tone('effects', 330 + k * 40, t0 + k * 0.13, 0.1, 0.04, 'sine', 0.7); } },
        // a short knock for a hit you land, a lower thud for one you take (at most ~12 a second)
        hit(mine, crit) {
          if (!ready() || ctx.currentTime < hitAt) return;
          hitAt = ctx.currentTime + 0.08;
          const t0 = ctx.currentTime;
          if (mine) { tone('effects', crit ? 300 : 220, t0, 0.09, crit ? 0.09 : 0.06, 'triangle', 0.5); }
          else { tone('effects', 120, t0, 0.16, 0.09, 'sine', 0.55); tone('effects', 70, t0, 0.2, 0.06, 'triangle', 0.8); }
        },
        // round 16: an axe in wood, a pick on stone, a tree coming down, a piece set in place (or a door)
        chop() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 170, t0, 0.13, 0.08, 'triangle', 0.5); tone('effects', 95, t0, 0.18, 0.05, 'sine', 0.6); } },
        chip() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 1250, t0, 0.07, 0.035, 'square', 0.4); tone('effects', 480, t0, 0.12, 0.05, 'triangle', 0.5); } },
        smash() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 240, t0, 0.08, 0.07, 'square', 0.35); tone('effects', 130, t0 + 0.03, 0.2, 0.07, 'triangle', 0.5); tone('effects', 620, t0 + 0.05, 0.06, 0.03, 'square', 0.4); } },
        fall() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 66, t0 + 0.6, 0.7, 0.11, 'sine', 0.7); tone('effects', 120, t0 + 0.62, 0.3, 0.05, 'triangle', 0.6); } },
        // (round 26: the ground shakes: a long, deep rumble that comes in and goes out)
        tremor() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 38, t0, 2.6, 0.16, 'sine', 0); tone('effects', 51, t0 + 0.25, 2.1, 0.09, 'triangle', 0.85); tone('effects', 45, t0 + 0.6, 2.4, 0.12, 'sine', 0.9); tone('effects', 82, t0 + 0.4, 1.2, 0.035, 'sawtooth', 0.6); } },
        place() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 230, t0, 0.1, 0.07, 'triangle', 0.5); tone('effects', 150, t0 + 0.09, 0.12, 0.06, 'triangle', 0.5); } },
        // (round 37) a copper bell, struck: a hum under it, the strike note, the bright partials dying first
        bell(at) {
          if (!ready() || (at && near(at) > 60)) return;
          const t0 = ctx.currentTime, f = 330, k = at ? Math.max(0.25, 1 - near(at) / 60) : 1;
          for (const [r, v, d] of [[0.5, 0.05, 3.4], [1, 0.07, 2.8], [1.19, 0.035, 2.0], [1.5, 0.03, 1.6], [2, 0.03, 1.3], [2.52, 0.02, 0.9], [2.67, 0.015, 0.8], [3.17, 0.01, 0.5]]) tone('effects', f * r, t0, d, v * k);
        },
        growl(at) { if (ready()) tone('creatures', 95, ctx.currentTime, 0.6, 0.07 * (at ? Math.max(0.2, 1 - near(at) / 40) : 1), 'sawtooth', 0.7); },
        // round 38: a boss vanishing (a rush of air, falling); a blow on a raised shield; a trap or a net snapping shut;
        // a grip that drains you (a low, wavering hum)
        whoosh(at) {
          if (!ready()) return;
          const t0 = ctx.currentTime, k = at ? Math.max(0.2, 1 - near(at) / 50) : 1, len = Math.floor(ctx.sampleRate * 0.5);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          src.buffer = buf; f.type = 'bandpass'; f.Q.value = 2;
          f.frequency.setValueAtTime(1800, t0); f.frequency.exponentialRampToValueAtTime(260, t0 + 0.45);
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12 * k, t0 + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.48);
          src.connect(f); f.connect(g); g.connect(bus.effects); src.start(t0); src.stop(t0 + 0.5);
        },
        // round 39: the parry: a shield swung up (a short swish), the ting of a blow about to land, a parry's ring
        swish() {
          if (!ready()) return;
          const t0 = ctx.currentTime;
          tone('effects', 520, t0, 0.07, 0.03, 'triangle', 0.4); tone('effects', 780, t0 + 0.03, 0.06, 0.02, 'triangle', 0.4);
        },
        cue() {
          if (!ready()) return;
          const t0 = ctx.currentTime;
          tone('effects', 1760, t0, 0.12, 0.022, 'sine', 0.6);
        },
        parry() {
          if (!ready()) return;
          const t0 = ctx.currentTime;
          tone('effects', 880, t0, 0.5, 0.05, 'triangle', 0.92); tone('effects', 1318, t0 + 0.02, 0.6, 0.035, 'sine', 0.92); tone('effects', 1976, t0 + 0.04, 0.4, 0.02, 'sine', 0.9);
        },
        clang(at, v = 1) {
          if (!ready()) return;
          const t0 = ctx.currentTime, k = v * (at ? Math.max(0.25, 1 - near(at) / 40) : 1);
          tone('effects', 1180, t0, 0.35, 0.04 * k, 'square', 0.9); tone('effects', 1720, t0, 0.22, 0.025 * k, 'triangle', 0.6); tone('effects', 190, t0, 0.12, 0.05 * k, 'triangle', 0.5);
        },
        snap(at) {
          if (!ready()) return;
          const t0 = ctx.currentTime, k = at ? Math.max(0.3, 1 - near(at) / 35) : 1;
          tone('effects', 900, t0, 0.05, 0.06 * k, 'square', 0.3); tone('effects', 320, t0 + 0.02, 0.1, 0.05 * k, 'triangle', 0.4);
        },
        drain(at) {
          if (!ready()) return;
          const t0 = ctx.currentTime, k = at ? Math.max(0.3, 1 - near(at) / 40) : 1;
          tone('creatures', 62, t0, 2.2, 0.08 * k, 'sawtooth', 0.85); tone('creatures', 93, t0 + 0.1, 1.8, 0.04 * k, 'sine', 0.8);
        },
        bellow(at) {
          if (!ready()) return;
          const t0 = ctx.currentTime, v = 0.11 * Math.max(0.25, 1 - near(at) / 70);
          tone('creatures', 70, t0, 1.4, v, 'sawtooth', 0.75); tone('creatures', 105, t0 + 0.05, 1.2, v * 0.6, 'sawtooth', 0.7);
        },
        thump(at) {
          if (!ready()) return;
          const t0 = ctx.currentTime, v = 0.16 * Math.max(0.2, 1 - near(at) / 50);
          tone('creatures', 55, t0, 0.5, v, 'sine', 0.6); tone('creatures', 140, t0, 0.15, v * 0.6, 'triangle', 0.4);
        },
        warn() { if (ready()) { const t0 = ctx.currentTime; tone('effects', 440, t0, 0.12, 0.035, 'square', 1.0); tone('effects', 440, t0 + 0.16, 0.12, 0.035, 'square', 1.0); } },
        // a bandit's shout (the Sandscars waking, their chief)
        shout(at) {
          if (!ready()) return;
          const t0 = ctx.currentTime, v = 0.06 * Math.max(0.3, 1 - near(at) / 40);
          tone('creatures', 210, t0, 0.32, v, 'sawtooth', 1.25); tone('creatures', 260, t0 + 0.13, 0.28, v * 0.7, 'sawtooth', 0.8);
        },
        levelUp() {
          if (!ready()) return;
          const t0 = ctx.currentTime;
          [392, 523, 659, 784, 1047].forEach((f, k) => { tone('effects', f, t0 + k * 0.09, 0.7, 0.05, 'triangle'); tone('effects', f * 2, t0 + k * 0.09, 0.4, 0.012, 'sine'); });
        },
        quest(done) {
          if (!ready()) return;
          const t0 = ctx.currentTime, notes = done ? [523, 659, 784, 1047] : [587, 784];
          notes.forEach((f, k) => { tone('effects', f, t0 + k * 0.11, 0.5, 0.05, 'triangle'); tone('effects', f * 2, t0 + k * 0.11, 0.3, 0.012, 'sine'); });
        },
        // ---- round 41: steps by the ground under you, a landing, a jump, swings, a bowstring, a spell, a hit's crunch,
        // creatures hurt and dying, a roar, the menus, rare loot, time stopping and going again, the intro's drone
        step(surface, v = 1) {
          if (!ready()) return;
          const r = 0.85 + Math.random() * 0.3;
          if (surface === 'water') { burst('effects', { type: 'bandpass', f0: 1500 * r, f1: 420, q: 1.1, dur: 0.24, vol: 0.05 * v, attack: 0.012 }); burst('effects', { type: 'lowpass', f0: 520, dur: 0.3, vol: 0.03 * v }); }
          else if (surface === 'sand') burst('effects', { type: 'highpass', f0: 2600 * r, q: 0.5, dur: 0.13, vol: 0.028 * v, attack: 0.025 });
          else if (surface === 'snow') burst('effects', { type: 'bandpass', f0: 1700 * r, f1: 900, q: 0.8, dur: 0.13, vol: 0.04 * v, attack: 0.015 });
          else if (surface === 'stone') { burst('effects', { type: 'bandpass', f0: 2500 * r, q: 2.2, dur: 0.045, vol: 0.03 * v }); tonesAt('effects', [[165 * r, 0.05, 0.028, 'triangle', 0.7]], v); }
          else if (surface === 'wood') { tonesAt('effects', [[135 * r, 0.09, 0.05, 'triangle', 0.7]], v); burst('effects', { type: 'bandpass', f0: 650, q: 1.5, dur: 0.05, vol: 0.022 * v }); }
          else if (surface === 'hoof') { tonesAt('effects', [[118 * r, 0.1, 0.06, 'sine', 0.6], [118 * r, 0.1, 0.05, 'sine', 0.6, 0.11]], v); burst('effects', { type: 'bandpass', f0: 1900, q: 3, dur: 0.035, vol: 0.03 * v }); burst('effects', { type: 'bandpass', f0: 1900, q: 3, dur: 0.035, vol: 0.025 * v, delay: 0.11 }); }
          else { burst('effects', { type: 'lowpass', f0: 760 * r, f1: 300, q: 0.7, dur: 0.09, vol: 0.035 * v }); tonesAt('effects', [[92, 0.06, 0.018, 'sine', 0.8]], v); }
        },
        land(drop = 2) {
          if (!ready()) return;
          const v = Math.min(1, 0.35 + drop * 0.12);
          tonesAt('effects', [[72, 0.22, 0.09, 'sine', 0.6]], v);
          burst('effects', { type: 'lowpass', f0: 520, f1: 160, dur: 0.18, vol: 0.06 * v });
        },
        jump() { if (ready()) burst('effects', { type: 'bandpass', f0: 700, f1: 1500, q: 0.8, dur: 0.13, vol: 0.022, attack: 0.04 }); },
        swing(at, heavy, v = 1) {
          if (!ready() || (at && ctx.currentTime < (amb && amb.swingAt || 0))) return;          // (foes' swings: at most ~14 a second)
          const k = farK(at, 26) * v;
          if (k < 0.04) return;
          if (at && amb) amb.swingAt = ctx.currentTime + 0.07;
          burst('effects', { type: 'bandpass', f0: heavy ? 2600 : 3400, f1: heavy ? 420 : 700, q: 1.5, dur: heavy ? 0.28 : 0.17, vol: (heavy ? 0.07 : 0.05) * k, attack: heavy ? 0.06 : 0.03 });
        },
        bowstring(at) {
          if (!ready()) return;
          const k = farK(at, 30);
          tonesAt('effects', [[196, 0.28, 0.05, 'triangle', 0.97], [392, 0.16, 0.018, 'sine', 0.98]], k);
          burst('effects', { type: 'highpass', f0: 4200, dur: 0.035, vol: 0.022 * k });
          burst('effects', { type: 'bandpass', f0: 3200, f1: 1400, q: 5, dur: 0.26, vol: 0.02 * k, delay: 0.04, attack: 0.05 });
        },
        cast(at, big) {
          if (!ready()) return;
          const k = farK(at, 30);
          tonesAt('effects', [[620, 0.38, 0.03, 'sine', 1.7], [930, 0.32, 0.018, 'sine', 1.6, 0.03]], k * (big ? 1.3 : 1));
          burst('effects', { type: 'highpass', f0: 5200, dur: 0.34, vol: 0.016 * k, attack: 0.12 });
        },
        crunch(mine, crit, at) {
          if (!ready()) return;
          const k = farK(at, 30);
          burst('effects', { type: 'lowpass', f0: crit ? 1600 : 1200, f1: 260, dur: crit ? 0.14 : 0.09, vol: (mine ? 0.05 : 0.04) * k });
          if (crit) { tonesAt('effects', [[54, 0.3, 0.09, 'sine', 0.7]], k); burst('effects', { type: 'bandpass', f0: 3200, q: 2, dur: 0.05, vol: 0.035 * k }); }
        },
        yelp(at, beast, size = 1) {
          if (!ready() || ctx.currentTime < (amb && amb.yelpAt || 0)) return;
          const k = farK(at, 30);
          if (k < 0.05) return;
          if (amb) amb.yelpAt = ctx.currentTime + 0.12;
          const f = (beast ? 560 : 165) / Math.sqrt(Math.max(0.4, size)) * (0.9 + Math.random() * 0.2);
          if (beast) tonesAt('creatures', [[f, 0.16, 0.035, 'sawtooth', 0.55], [f * 1.5, 0.12, 0.012, 'sine', 0.6]], k);
          else { tonesAt('creatures', [[f, 0.13, 0.035, 'sawtooth', 0.8]], k); burst('creatures', { type: 'bandpass', f0: 760, q: 3, dur: 0.1, vol: 0.016 * k }); }
        },
        die(at, beast, size = 1) {
          if (!ready()) return;
          const k = farK(at, 40);
          if (k < 0.05) return;
          const f = (beast ? 320 : 175) / Math.sqrt(Math.max(0.4, size));
          tonesAt('creatures', beast ? [[f, 0.75, 0.05, 'sawtooth', 0.35], [f * 0.66, 0.65, 0.03, 'sawtooth', 0.4, 0.05]] : [[f, 0.5, 0.045, 'sawtooth', 0.6]], k);
          if (!beast) burst('creatures', { type: 'lowpass', f0: 650, f1: 250, dur: 0.45, vol: 0.03 * k, attack: 0.05 });
          tonesAt('effects', [[62, 0.26, 0.06, 'sine', 0.6, 0.38]], k);
          burst('effects', { type: 'lowpass', f0: 420, dur: 0.2, vol: 0.04 * k, delay: 0.38 });
        },
        roar(at, size = 1) {
          if (!ready()) return;
          const k = farK(at, 60);
          burst('creatures', { type: 'bandpass', f0: 420 / size, f1: 260 / size, q: 0.8, dur: 1.1, vol: 0.09 * k, attack: 0.12 });
          tonesAt('creatures', [[82 / size, 1.1, 0.07, 'sawtooth', 0.72], [124 / size, 0.95, 0.04, 'sawtooth', 0.7, 0.04]], k);
        },
        ui(kind) {
          if (!ready()) return;
          if (kind === 'open') { burst('effects', { type: 'bandpass', f0: 1700, f1: 850, q: 0.7, dur: 0.13, vol: 0.026, attack: 0.03 }); tonesAt('effects', [[560, 0.07, 0.012, 'sine']]); }
          else if (kind === 'close') burst('effects', { type: 'bandpass', f0: 850, f1: 1700, q: 0.7, dur: 0.1, vol: 0.022, attack: 0.02 });
          else if (kind === 'tab') { tonesAt('effects', [[1150, 0.035, 0.018, 'triangle']]); burst('effects', { type: 'highpass', f0: 4200, dur: 0.02, vol: 0.01 }); }
          else if (kind === 'tick') tonesAt('effects', [[1650, 0.03, 0.011, 'sine']]);
          else if (kind === 'deny') tonesAt('effects', [[230, 0.09, 0.025, 'square', 0.9], [185, 0.13, 0.025, 'square', 0.9, 0.1]]);
          else if (kind === 'pick') { burst('effects', { type: 'lowpass', f0: 950, dur: 0.1, vol: 0.03 }); tonesAt('effects', [[720, 0.06, 0.022, 'triangle', 1.2]]); }
        },
        loot(tier) {
          if (!ready() || tier < 3) return;
          const notes = tier >= 4 ? [784, 988, 1175, 1568, 1976, 2349] : [880, 1109, 1319, 1760], t0 = ctx.currentTime;
          notes.forEach((f, k) => { tone('effects', f, t0 + k * 0.07, 0.55, 0.026, 'sine'); tone('effects', f * 2, t0 + k * 0.07, 0.25, 0.008, 'sine'); });
          burst('effects', { type: 'highpass', f0: 6000, dur: 0.6, vol: 0.012, attack: 0.2 });
          if (tier >= 4) tonesAt('effects', [[196, 1.6, 0.05, 'triangle'], [294, 1.4, 0.03, 'sine', 1, 0.05]]);
        },
        // time stops: a low thud, the air sucked out, a high ring that hangs; and goes again: a rush back in
        freeze() {
          if (!ready()) return;
          tonesAt('effects', [[58, 1.2, 0.13, 'sine', 0.75], [1760, 1.8, 0.016, 'sine', 1, 0.05], [2637, 1.2, 0.009, 'sine', 1, 0.07]]);
          burst('effects', { type: 'lowpass', f0: 2400, f1: 180, dur: 0.6, vol: 0.06, attack: 0.01 });
          freezeGain = 0.3;
        },
        unfreeze() {
          freezeGain = 1;
          if (!ready()) return;
          burst('effects', { type: 'bandpass', f0: 260, f1: 2600, q: 1, dur: 0.32, vol: 0.05, attack: 0.26 });
        },
        execute(at) {
          if (!ready()) return;
          tonesAt('effects', [[46, 0.6, 0.13, 'sine', 0.6], [1250, 0.4, 0.03, 'square', 0.9, 0.02]]);
          burst('effects', { type: 'lowpass', f0: 2200, f1: 200, dur: 0.32, vol: 0.08 });
        },
        boom(v = 1) {
          if (!ready()) return;
          tonesAt('music', [[48, 1.8, 0.16, 'sine', 0.7], [96, 0.6, 0.04, 'triangle', 0.6]], v);
          burst('music', { type: 'lowpass', f0: 700, f1: 110, dur: 1.4, vol: 0.1 * v, attack: 0.01 });
        },
        // the intro's drone: low strings, a slow pulse in their colour
        drone(on) {
          if (!ready()) return;
          if (on && !amb.drone) {
            const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 0.8;
            g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 4);
            lp.connect(g); g.connect(bus.music);
            const os = [];
            for (const [f, type, v] of [[41.2, 'sawtooth', 0.6], [41.5, 'sawtooth', 0.6], [61.7, 'sawtooth', 0.35], [82.4, 'triangle', 0.3], [98, 'sine', 0.12]]) {
              const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(lp); o.start(); os.push(o);
            }
            const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.12; lg.gain.value = 160; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); os.push(lfo);
            amb.drone = { g, os };
          } else if (!on && amb.drone) {
            const d = amb.drone; amb.drone = null;
            d.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.8);
            setTimeout(() => { for (const o of d.os) try { o.stop(); } catch (e) { /* stopped */ } }, 4000);
          }
        },
        hush(on) { hushed = !!on; },
        setBeds(levels) { if (amb) Object.assign(amb.levels, levels); },
        bedLevels() { return amb ? Object.assign({}, amb.levels) : null; },
        // the narrator: a clip (base64 Ogg Opus) decoded once and kept; the music lower while he speaks
        clips: new Map(),
        async clip(id) {
          if (!ctx || !window.VOICE41 || !VOICE41[id]) return null;
          if (this.clips.has(id)) return this.clips.get(id);
          const bin = atob(VOICE41[id]), bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const buf = await new Promise((res, rej) => ctx.decodeAudioData(bytes.buffer, res, rej)).catch(() => null);
          this.clips.set(id, buf);
          return buf;
        },
        speakClip(buf, onEnd) {
          if (!ready() || !buf) { if (onEnd) onEnd(); return null; }
          const src = ctx.createBufferSource(), g = ctx.createGain();
          src.buffer = buf; g.gain.value = 1.1; src.connect(g); g.connect(bus.voice);
          duck = 0.45;
          src.onended = () => { duck = 1; if (onEnd) onEnd(); };
          src.start();
          return src;
        },
        get ctx() { return ctx; },
      };
    })();
    sound41 = sound;
    // (round 41) a page's tab, a button in a card: a soft tick
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button');
      if (!b || b.closest('#touch') || b.classList.contains('rail-btn') || b.id === 'finish-btn') return;
      uiSound(b.closest('.tabs') ? 'tab' : 'tick');
    }, true);
    // Settings → Sound: the on switch and a slider per group.
    const sndOn = $('snd-on');
    const volumeInputs = {};
    for (const [k, label] of SOUND_GROUPS) {
      const wrap = document.createElement('div');
      wrap.className = 'slider';
      wrap.innerHTML = `<label for="vol-${k}">${label}</label><output id="vol-${k}-o" for="vol-${k}"></output>` +
        `<input type="range" id="vol-${k}" min="0" max="100" step="5">`;
      $('volumes').appendChild(wrap);
      const range = wrap.querySelector('input'), out = wrap.querySelector('output');
      range.addEventListener('input', () => {
        sound.setVolume(k, range.value / 100);
        out.textContent = range.value + '%';
        sound.start();
        if (k === 'effects' || k === 'master') sound.coin();
      });
      if (k === 'voice') range.addEventListener('change', () => voice.speak('veyli_villager', 'Like this, then.', 'veyli_male'));   // (round 14)
      volumeInputs[k] = { range, out };
    }
    function syncSoundPanel() {
      sndOn.checked = sound.cfg.on;
      for (const [k] of SOUND_GROUPS) {
        const v = Math.round(sound.cfg[k] * 100);
        volumeInputs[k].range.value = v;
        volumeInputs[k].out.textContent = v + '%';
        volumeInputs[k].range.disabled = !sound.cfg.on;
      }
    }
    sndOn.addEventListener('change', () => sound.setOn(sndOn.checked));
    syncSoundPanel();
    window.addEventListener('pointerdown', () => sound.start(), { once: false, passive: true });
    window.addEventListener('keydown', () => sound.start(), { passive: true });
    function handleWildEvents() {
      for (const ev of wilds.events) if (ev.type === 'critter' && ev.what === 'bell') sound.bell(ev.at);
      wilds.events.length = 0;
    }

    // Round 14 (owner, 2026-10-27: "make the music a bit better"): what the music should fit
    // (music.js pickTheme): the menu, the Shade, a boss, a fight, the raid, a dungeon, a town, the area.
    // (round 35, owner: "use different music for danger or normal areas dungeons. give big areas individual audios";
    // "in combat music too"): the region (a dungeon's own, inside one), which dungeon, a boss in the land or below it, and
    // danger: ground whose lowest level is well over yours, the heart of a hostile territory, near a bandit camp, a road
    // event near (combat_data.json music.danger)
    let musicDangerAt = -1, musicDangerWas = false;
    function musicDanger(p, area) {
      const now = performance.now();
      if (now - musicDangerAt < 500) return musicDangerWas;
      musicDangerAt = now;
      const DG = MU.MUSIC.danger || {};
      let d = !!(area && area.levels && area.levels[0] >= progress.level + (DG.above || 3));
      if (!d) d = (WD.W.territories || []).some((t) => (DG.kinds || []).includes(t.kind) && Math.hypot(t.pos[0] - p.x, t.pos[1] - p.z) < t.r * (DG.heart || 0.55));
      if (!d) d = (WD.W.camps || []).some((c) => Math.hypot(c.pos[0] - p.x, c.pos[2] - p.z) < (c.r || 10) + (DG.camp || 35));
      if (!d && roadEvent && roadEvent.state === 'live') d = Math.hypot(roadEvent.x - p.x, roadEvent.z - p.z) < (DG.event || 90);
      return (musicDangerWas = d);
    }
    function musicState() {
      const p = player.position, D = den.active ? DUNGEONS[den.id] : null;
      const place = den.active ? null : WD.placeAt(p.x, p.z), area = den.active ? null : WD.areaAt(p.x, p.z);
      const boss = bossActive && !bossActive.dead ? (bossActive.bossFight ? bossActive.bossFight.id : bossActive.id) : null;
      const fighting = mode === 'play' && !playerCombat.dead && cw.combatants.some((o) => !o.dead && o.state === 'hostile' && o.target === playerCombat && !o.isDummy);
      const town = !!(place && (place.kind === 'town' || place.kind === 'camp'));
      const tBoss = !!(trial && !trial.run.over && trial.run.status().boss);       // (round 36: the Gatebreaker)
      return { mode: travelling ? 'play' : mode, shade: boss === 'the_shade', boss: !!boss || tBoss, bossTheme: den.active || tBoss ? 'boss' : 'boss_world', fighting, trial: !!trial,
        raid: !!(D && D.raid), inDungeon: den.active, dungeon: den.active ? den.id : null, town,
        danger: !den.active && !town && mode === 'play' ? musicDanger(p, area) : false,
        area: area ? area.id : null, region: D ? D.area : area ? area.id : null };
    }

    // Round 14 (owner, 2026-10-27: "main story quests might have a bit of voiceover here and there"):
    // some lines are read aloud by the browser's own speech voices (none in some browsers: then
    // nothing is said). Each speaker has a pitch and a rate (story_events_data.py VOICES); Settings →
    // Sound → Voices sets the loudness (0: none).
    const voice = (function () {
      const synth = window.speechSynthesis;
      let voices = [];
      const load = () => { try { voices = synth ? synth.getVoices() : []; } catch (e) { voices = []; } };
      if (synth) { load(); try { synth.addEventListener('voiceschanged', load); } catch (e) { /* older browsers */ } }
      const FEMALE = /female|woman|zira|susan|samantha|victoria|karen|moira|tessa|fiona|hazel|serena|libby|sonia|aria|jenny|kate|emma/i;
      const MALE = /\bmale|\bman\b|david|mark|daniel|alex|fred|george|guy|ryan|thomas|oliver|arthur|james|brian/i;
      function pick(gender, seed) {
        const en = voices.filter((v) => /^en/i.test(v.lang));
        const pool = en.length ? en : voices;
        if (!pool.length) return null;
        const want = gender === 'female' ? pool.filter((v) => FEMALE.test(v.name)) : gender === 'male' ? pool.filter((v) => MALE.test(v.name) && !FEMALE.test(v.name)) : [];
        const list = want.length ? want : pool;
        return list[seed % list.length];
      }
      return {
        speak(who, text, base = '') {
          if (!synth || !sound.cfg.on || !(sound.cfg.voice > 0) || !text) return false;
          const P = (CD.story.voices || {})[who] || {};
          const gender = P.gender && P.gender !== 'any' ? P.gender : /female/.test(base) ? 'female' : 'male';
          try {
            synth.cancel();
            const u = new SpeechSynthesisUtterance(text);
            const seed = [...String(who)].reduce((a, c) => a + c.charCodeAt(0), 0);
            const v = pick(gender, seed);
            if (v) u.voice = v;
            u.pitch = P.pitch || 1; u.rate = P.rate || 1;
            u.volume = Math.min(1, sound.cfg.voice * Math.max(0.3, sound.cfg.master) * 1.1);
            synth.speak(u);
            return true;
          } catch (e) { return false; }
        },
        stop() { try { if (synth) synth.cancel(); } catch (e) { /* nothing to stop */ } },
      };
    })();

    // ---------------------------------------------------------------- storytelling (round 14, story.js)
    // Owner, 2026-10-27: "Add a bit of story telling in parts. Events that make up a bit of a story.
    // people saying things, bad guys giving up when they see a golden weapon stuff like that."
    // Townsfolk and traders say things as you pass; bandits shout, and give up before a golden weapon
    // (combat.js); small scenes play out at their places (story.js, story_events_data.py).
    const barks = new STY.Barks(cw.random);
    const STORY_PLACES = {}, STORY_MOUTHS = {};
    for (const p of (WD.W.home || []).concat(WD.W.places || [])) STORY_PLACES[p.id] = { x: p.pos[0], z: p.pos[1] };
    for (const b of WD.W.world_bosses || []) STORY_PLACES['wboss:' + b.id] = { x: b.pos[0], z: b.pos[2] };
    for (const [id, D] of Object.entries(DUNGEONS)) if (D.mouth) STORY_MOUTHS[id] = { x: D.mouth.out[0], z: D.mouth.out[2], yaw: D.mouth.out_yaw };
    const story = new STY.Story({ places: STORY_PLACES, mouths: STORY_MOUTHS, random: cw.random });
    const storyCast = new Map();       // '<event>:<who>' -> actor (people put in for a scene)
    const storyFoes = new Map();       // event -> its foes (combatants)
    const HOME_FOLK = { nymari_villager: 'dig_camp', keth_villager: 'dig_camp' };
    let folkBarkAt = 0, banditBarkAt = 0, storyTick = 0;
    function mainDone() {
      const out = new Set();
      for (const [id, q] of Object.entries(CD.quests)) if (q.main && questLog.stage(id) === 'done') out.add(id);
      return out;
    }
    // A person who stands at a spot (and turns to you when you are near, unless `still`).
    function Stand(home, facing, still) {
      return {
        updateIntent(ch) {
          const d = V.sub(home, ch.position); d.y = 0;
          if (V.len(d) > 0.3) { ch.setMoveInput(V.scale(V.norm(d), 0.4), false); return; }
          ch.setMoveInput(V.make(), false);
          const to = V.sub(player.position, ch.position);
          ch.setFaceDirection(!still && Math.hypot(to.x, to.z) < 6 ? to : facing);
        },
      };
    }
    // A person walking (running, `run`) to a point, or to you ('player'); `actor.arrived` once there.
    function Walker(actor, to, run) {
      return {
        updateIntent(ch) {
          const goal = to === 'player' ? player.position : to;
          const d = V.sub(goal, ch.position); d.y = 0;
          if (V.len(d) < (to === 'player' ? 2.3 : 0.8)) {
            ch.setMoveInput(V.make(), false);
            actor.arrived = true;
            ch.setFaceDirection(V.sub(player.position, ch.position));
            return;
          }
          ch.setMoveInput(V.norm(d), run);
        },
      };
    }
    function castPerson(cmd) {
      const c = cmd.spec, base = MODEL.bases[c.base] ? c.base : 'human_male';
      const pos = [cmd.x, world.groundY(cmd.x, cmd.z) + 0.05, cmd.z];
      const race = MODEL.bases[base].race;
      const def = Object.assign({}, S.DEFINITIONS[race + '_villager'] || S.DEFINITIONS.wanderer, { id: cmd.ev + ':' + c.id });
      const facing = V.make(Math.sin(cmd.yaw), 0, Math.cos(cmd.yaw));
      const ch = new S.GameCharacter(def, pos, null);
      const actor = { ch, vis: null, anim: null, prev: V.copy(ch.position), look: null, story: { ev: cmd.ev, who: c.id, name: c.name, base } };
      ch.controller = Stand(V.make(...pos), facing, !!c.face);
      ch.facingYaw = cmd.yaw;
      world.characters.push(ch);
      actors.push(actor);
      actorByCh.set(ch, actor);
      setLook(actor, { base, skin: c.skin || 0, armour: Object.assign({}, c.wear || {}) });
      storyCast.set(cmd.ev + ':' + c.id, actor);
    }
    function uncast(key) {
      const actor = storyCast.get(key);
      if (!actor) return;
      world.removeCharacter(actor.ch);
      scene.remove(actor.vis.root);
      if (actors.indexOf(actor) >= 0) actors.splice(actors.indexOf(actor), 1);
      actorByCh.delete(actor.ch);
      storyCast.delete(key);
    }
    function speakerOf(ev, who) {
      if (who.startsWith('foe')) { const f = (storyFoes.get(ev) || [])[+who.slice(3)]; return f && !f.dead ? f : null; }
      return storyCast.get(ev + ':' + who) || null;
    }
    function storyDo(cmd) {
      const E = CD.story.events.find((e) => e.id === cmd.ev) || {};
      if (cmd.do === 'cast') castPerson(cmd);
      else if (cmd.do === 'foes') {
        const group = [];
        for (const f of cmd.list) {
          const c = cw.spawn(f.id, [f.x, world.groundY(f.x, f.z) + 0.05, f.z], { yaw: f.yaw, leash: 24, despawn: true, group, level: cmd.level });
          c.story = cmd.ev;
          group.push(c);
        }
        storyFoes.set(cmd.ev, group);
        handleCombatEvents();
      } else if (cmd.do === 'fight') {
        for (const f of storyFoes.get(cmd.ev) || []) if (!f.dead && f.state === 'neutral') cw.becomeHostile(f, playerCombat);
        handleCombatEvents();
      } else if (cmd.do === 'say') {
        const who = speakerOf(cmd.ev, cmd.who);
        if (!who) return;
        const foe = !!who.ch && !who.vis && who.profile;
        const name = foe ? who.name : (who.story && who.story.name) || '';
        bubble(who, cmd.text, name, cmd.time, foe ? 'foe' : '');
        if (cmd.voice) voice.speak(cmd.who, cmd.text, who.story ? who.story.base : '');
      } else if (cmd.do === 'give') {
        const by = [...storyCast.entries()].find(([k]) => k.startsWith(cmd.ev + ':')), at = by ? by[1].ch.position : player.position;
        const items = (cmd.reward.items || []).map((id) => ({ id }));
        pickups.drop(V.make(at.x + 0.6, at.y, at.z + 0.6), { coins: cmd.reward.coins || 0, items }, cw.time, 300);
        note('A gift: it lies at their feet');
      } else if (cmd.do === 'walk') {
        const actor = storyCast.get(cmd.ev + ':' + cmd.who);
        if (actor) { actor.arrived = false; actor.ch.controller = Walker(actor, 'player', true); }
      } else if (cmd.do === 'leave') {
        // the people walk off, away from you (taken out when you are far, or a little later)
        for (const [key, actor] of storyCast) {
          if (!key.startsWith(cmd.ev + ':')) continue;
          const a = actor.ch.position, away = V.sub(a, player.position); away.y = 0;
          const dir = V.len(away) > 0.1 ? V.norm(away) : V.make(1, 0, 0);
          actor.ch.controller = Walker(actor, V.add(a, V.scale(dir, 30)), false);
        }
      } else if (cmd.do === 'done') {
        if (E.kind === 'scene' && (E.foes || []).length) sound.quest(true);
      } else if (cmd.do === 'gone') {
        for (const key of [...storyCast.keys()]) if (key.startsWith(cmd.ev + ':')) uncast(key);
        for (const f of storyFoes.get(cmd.ev) || []) if (!f.dead && cw.combatants.indexOf(f) >= 0) cw.remove(f);
        storyFoes.delete(cmd.ev);
        handleCombatEvents();
      }
    }
    function updateStory(dt) {
      storyTick += dt;
      if (storyTick < 0.1 || mode !== 'play' || travelling) return;
      const step = storyTick;
      storyTick = 0;
      const area = WD.areaAt(player.position.x, player.position.z);
      const ctx = { x: player.position.x, z: player.position.z, level: progress.level, done: mainDone(), inDungeon: den.active,
        fighting: playerCombat.inCombat ? playerCombat.inCombat() : playerCombat.engaged, area: area ? area.id : null, now: cw.time,
        wbossDown: (id) => story.flags.has('wboss:' + id), raidDone: story.flags.has('raid_done'),
        foesLeft: (ev) => (storyFoes.get(ev) || []).filter((f) => !f.dead).length,
        arrived: (ev) => [...storyCast.entries()].some(([k, a]) => k.startsWith(ev + ':') && a.arrived) };
      for (const cmd of story.update(step, ctx)) storyDo(cmd);
      updateBarks(ctx);
      updateTremors(step, ctx.done);
    }
    // Round 26 (owner: "quests need some urgency to them"): from the hill's waking on, the ground shakes now and then,
    // more often and harder the further the main story goes (`story.tremors`): the view shakes for a few seconds, a
    // deep rumble, and a line of what you feel. Not in a dungeon, not after the last step.
    let tremorAt = 0, tremorLeft = 0, tremorAmp = 0;
    function tremorNow(done, force) {
      const T = CD.story.tremors, s0 = (CD.quests[T.after] || { step: 0 }).step;
      const all = Object.values(CD.quests).filter((q) => q.main && q.step > s0).length || 1;
      const f = Math.min(1, [...done].filter((id) => CD.quests[id].step > s0).length / all);
      tremorAmp = T.shake[0] + (T.shake[1] - T.shake[0]) * f;
      tremorLeft = 2.6 + f * 1.4;
      const lines = T.lines[STY.stageOf(done)] || T.lines.waking || [];
      if (lines.length) toast(lines[Math.floor(cw.random() * lines.length)]);
      sound.tremor();
      logEvent('tremor', `stage ${STY.stageOf(done)}, strength ${tremorAmp.toFixed(2)}${force ? ' (Lab)' : ''}`);
      tremorAt = cw.time + (T.every[0] + (T.every[1] - T.every[0]) * f) * (0.75 + cw.random() * 0.5);
    }
    function updateTremors(dt, done) {
      const T = CD.story.tremors;
      if (!T) return;
      if (tremorLeft > 0) {
        tremorLeft -= dt;
        shake = Math.max(shake, tremorAmp * Math.min(1, tremorLeft / 0.9) * (0.55 + 0.45 * Math.abs(Math.sin(cw.time * 7))));
      }
      if (den.active || !done.has(T.after) || (T.until && done.has(T.until)) || dialogGiver || !$('opening').hidden || (dis && dis.stage !== 'done')) return;
      if (!tremorAt) { const s0 = (CD.quests[T.after] || { step: 0 }).step; tremorAt = cw.time + T.every[0] * (done.size > s0 ? 0.5 : 0.25); return; }
      if (cw.time >= tremorAt) tremorNow(done);
    }
    // Townsfolk say something as you pass (one at a time, now and then); traders greet you.
    function updateBarks(ctx) {
      if (den.active || cw.time < folkBarkAt) return;
      const stage = STY.stageOf(ctx.done);
      for (const a of actors) {
        if (!a.vis || a === playerActor || a.combatant || a.story) continue;
        const d = Math.hypot(a.ch.position.x - player.position.x, a.ch.position.z - player.position.z);
        if (d > 7.5) continue;
        const n = a.npc, homeId = a.ch.def && a.ch.def.id;
        let line = null;
        if (n && n.role === 'folk') { if (cw.random() < 0.35) line = barks.folk(n.id, n.place, stage, cw.time); }
        else if (n && n.role === 'ancient') { if (n.lines && cw.random() < 0.4) line = n.lines[Math.floor(cw.random() * n.lines.length)]; }     // (round 26)
        else if (n && n.role === 'trader') line = barks.trader(n.id, n.trader, cw.time);
        else if (n && n.role === 'event') line = eventLine(n.id);                // (round 33: a road event's people)
        else if (HOME_FOLK[homeId]) { if (cw.random() < 0.35) line = barks.folk(homeId, HOME_FOLK[homeId], stage, cw.time); }
        else if (homeId === TRADER.npc && d < 6) line = barks.trader(homeId, 'home', cw.time);
        if (line) { bubble(a, line); folkBarkAt = cw.time + 5; return; }
      }
      folkBarkAt = cw.time + 1.2;
    }
    // Bandits: a shout when they turn on you, a cry when hurt, and giving up before a golden weapon.
    function banditBark(c, kind) {
      const g = c.profile && c.profile.group;
      if (!g || c.wild) return;
      const forced = kind === 'yield' || kind === 'stand';
      if (!forced && (cw.time < banditBarkAt || cw.random() > (kind === 'hurt' ? 0.45 : 0.4))) return;
      const line = barks.bandit(c, g, kind, cw.time, playerCombat.golden || '');
      if (!line) return;
      bubble(c, line, c.name, kind === 'yield' ? 3.2 : 2.4, 'foe');
      banditBarkAt = cw.time + 2.5;
    }
    function onYield(e) {
      const c = e.who;
      banditBark(c, 'yield');
      sound.coin();
      // a purse where it stood, the experience and the quest's count (you beat it without a blow)
      const [lo, hi] = (CD.story.yield && CD.story.yield.purse) || [6, 14];
      pickups.drop(e.at, { coins: Math.round(lo + cw.random() * (hi - lo)) * Math.max(1, Math.round((c.level || 1) / 4)), items: [] }, cw.time);
      const xp = PR.Progress.xpFor(c);
      if (xp && !progress.atCap()) { progress.gain(xp); floatText(c.ch.position, `+${xp} XP`, 'xp', c.ch.def.capsule_height + 0.75); afterProgress(); }
      questLog.onDefeat(c);
      if (questLog.events.length) afterQuest();
      // a leader who sees its band throw down stands (once)
      for (const m of c.group || []) if (m.elite && !m.dead && !m.stood && m.state === 'hostile') { m.stood = true; setTimeout(() => banditBark(m, 'stand'), 900); }
    }
    // Lab tools → Travel → Story scenes: play one now, whatever the story says (you are put near it;
    // a runner comes to wherever you are).
    for (const E of CD.story.events || []) {
      const b = document.createElement('button');
      b.className = 'pick'; b.type = 'button';
      b.innerHTML = `${E.name}<small>${E.kind === 'messenger' ? 'a runner comes to you' + (E.area === null ? ' (the dig camp\'s land)' : '') : E.kind === 'post' ? 'someone keeping watch' : 'a scene'}</small>`;
      b.addEventListener('click', () => {
        story.force(E.id);
        for (const cmd of story.update(0, { inDungeon: true })) storyDo(cmd);       // (one already going ends first)
        if (E.kind !== 'messenger') {
          // (you stand behind the scene, on the side away from its place: the dig camp's wall and the
          // fortress stay out of the way)
          const spot = STY.spotOf(E.at, STORY_PLACES, STORY_MOUTHS), far = Math.min(15, (E.talk || 10) + 2);
          const x = spot.x - Math.sin(spot.yaw) * far, z = spot.z - Math.cos(spot.yaw) * far;
          if (den.active) leaveDen(true);
          teleport([x, world.groundY(x, z) + 0.2, z], spot.yaw, `${E.name}: walk up to them.`);
          cw.respawnPoint = landRespawn(player.position);
        } else toast(`${E.name}: a runner is on the way.`);
        if (narrow()) openPanel(null);
        b.blur();
      });
      $('travel-picks-story').appendChild(b);
    }

    // ---------------------------------------------------------------- camera follow
    // Settings → Game → Camera: while you move, the camera swings round behind you as you turn.
    // Looking round yourself pauses it for a moment, and walking back toward the camera does not
    // spin it round.
    let lookedAt = -1e9;
    function lookInput(dx, dy) {
      rig.addLookInput(dx, dy);
      if (dx || dy) lookedAt = performance.now();
    }
    function followCamera(dt) {
      if (performance.now() - lookedAt < 900 || playerCombat.dead) return;
      rig.followBehind(player.facingYaw, player.getHorizontalSpeed(), dt);      // sim.js CameraRig
    }

    // ---------------------------------------------------------------- save slots and the main menu
    // Owner, 2026-10-17: "reset new game menu with 3 save slots, char selection there". The main menu
    // opens when the Lab starts and from the ☰ button or Esc. A slot shows who plays it, their
    // weapon, armour, coins and time played; Continue, New game (character creation, with your
    // character shown live in the world) and Delete. The slot you play saves itself every 20 s,
    // whenever the bag changes, and when the page is hidden or closed.
    const menuEl = $('menu'), slotList = $('slot-list'), menuBack = $('menu-back');
    const round2 = (v) => Math.round(v * 100) / 100;
    let labReal = null;                    // (27c) your own body while the Lab's "Try it on" shows another one
    function gameSnapshot() {
      const f = trial ? gateFront(trial.gate) : null;                 // (round 36: a save in a trial is by its gate)
      const p = f ? { x: f.x, y: world.groundY(f.x, f.z) + 0.1, z: f.z } : player.position, look = playerActor.look, own = labReal || look;
      return { look: { base: own.base, skin: own.skin || 0, name: look.name || '' }, inventory: inventory.save(),
        levels: Object.assign({}, playerCombat.levels), difficulty: cw.difficulty,
        pos: [round2(p.x), round2(p.y), round2(p.z)], yaw: round2(player.facingYaw), played: Math.round(played), world: pickups.state(),
        quests: questLog.save(), progress: progress.save(), den: den.save(), atlas: atlas.save(), worldBosses: worldBosses.save(),
        gather: gather.save(), builds: builds.save(),             // round 16: trees and rocks you took, what you built
        story: story.save(), shop: shopStock.save(),             // round 24: the draughts you bought from each trader
        meals: inventory.meals(cw.time).map((m) => ({ id: m.id, left: Math.round(m.left), n: m.n })),   // round 31: the food you ate (round 38: each kind)
        trials: Object.assign({}, trialStats) };                 // round 36: Rift Trials tried, won, the best time
    }
    function saveGame() {
      if (mode !== 'play' || !activeSlot || playerCombat.dead) return false;
      return saves.write(activeSlot, gameSnapshot());
    }
    window.addEventListener('pagehide', () => saveGame());
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); if (typeof sound !== 'undefined') sound.hidden(document.hidden); });

    // Chests and weapons in the land as a slot left them (loot bags are not kept).
    function resetPickups(world) {
      for (const v of pickupVisuals.values()) scene.remove(v.group);
      pickupVisuals.clear();
      pickups = new INV.Pickups(ALL_CHESTS, ENV.ground_items || []);
      pickups.restore(world);
      for (const p of pickups.items) {
        const v = pickupVisual(p);
        if (p.open && v.lid) { v.open = 1; v.lid.rotation.x = -1.75; v.ring.visible = false; }
      }
      inReach = null; reachTimer = 0;
    }
    // Put a game into the world: a slot's, or a fresh one (saves.js fresh()).
    function applyGame(data) {
      labReal = null;
      dropDisaster();                                       // (round 44)
      // (round 46: the last game's cards do not come up in this one)
      unlockQueue.length = 0; clearTimeout(unlockTimer); unlockTimer = 0; $('unlock').hidden = true; teachQueue.length = 0;
      if (teach) { teach.after = null; teach.skipped = true; endTeach(); }
      levelupEl.hidden = true;
      if (trial) leaveTrial(true, true);                    // (round 36: out of a trial, and any quest under way, first)
      if (task) endTask(true);
      const TS = data.trials || {};
      trialStats = { tried: Math.max(0, Math.floor(+TS.tried || 0)), won: Math.max(0, Math.floor(+TS.won || 0)), best: Math.max(0, Math.round(+TS.best || 0)) };
      if (den.active) {                    // out of the cave first (a slot that is inside goes back in below)
        den.leave();
        setTimeout(renderTracker, 0);
        handleCombatEvents();
        setDenLook(false);
        removeSealLook();                  // (round 14d: the raid's seal)
        cw.respawnPoint = V.make(...S.PLAYER_START);
      }
      inventory = INV.Inventory.load(data.inventory);
      // (round 31: the food you ate keeps working where you left off; round 38: each kind of meal; a save from before
      // has one, `fed`)
      for (const [k, m] of [].concat(data.meals || [], data.fed ? [data.fed] : []).entries()) {
        if (!m || !CD.items[m.id] || !CD.items[m.id].food || !(m.left > 0)) continue;
        const F = CD.items[m.id].food, n = Math.max(1, Math.min(CD.food_stack || 1, Math.floor(m.n) || 1));     // (round 34: how many meals)
        const M = inventory.buffs.meals || (inventory.buffs.meals = {});
        if (M[F.effect]) continue;
        M[F.effect] = { until: cw.time + Math.min(F.seconds, m.left), value: INV.mealValue(F, n), effect: F.effect, id: m.id, n, at: cw.time - k };
      }
      inventory.events.length = 0;
      questLog = QL.QuestLog.load(data.quests);
      atlas = WD.Atlas.load(data.atlas);
      if (atlas.tracked === 'event:road') atlas.track(null);          // (round 33: a road event does not outlast the session)
      refreshStones();
      stopGather(); setBuild(false); closeCrate();
      gather = BU.Nodes.load(data.gather);
      builds = BU.Builds.load(data.builds);
      shopStock = INV.ShopStock.load(data.shop);
      refreshNodes(); rebuildPieces();
      worldBosses.load(data.worldBosses);
      for (const cmd of (story.load(data.story), story.update(0, { inDungeon: true }))) storyDo(cmd);    // (round 14: the scenes' people go)
      voice.stop();
      progress = PR.Progress.load(data.progress);
      progress.events.length = 0;
      inventory.level = progress.level;
      inventory.stampMissing(progress.level);                  // (round 28: gear from before item levels gets yours)
      // (round 21: the talent trees changed: an older game's points come back to spend)
      if (progress.talents.migrated) setTimeout(() => toast('The talents have changed: two trees for your path, to level 60. Your points are back to spend (K).'), 2600);
      closeDialog();
      renderTracker();
      if (playerCombat.dead) cw.revive(playerCombat);
      if (playerCombat.target) playerCombat.disengage();
      applyStats();
      playerCombat.health = playerCombat.maxHealth;
      for (const k of Object.keys(playerCombat.levels)) delete playerCombat.levels[k];
      Object.assign(playerCombat.levels, data.levels || {});
      // (round 21, owner: "make the default difficulty of normal no selection any more")
      cw.setDifficulty(CD.difficulty_choice !== false && CD.difficulties[data.difficulty] ? data.difficulty : 'normal');
      playerCombat.setWeapon(inventory.equipped.weapon || CD.start.weapon);
      syncHeldWeapon();
      inventory.cls = progress.talents.cls;              // (round 14b: the path, from the talents)
      const look = data.look && MODEL.bases[data.look.base] ? data.look : { base: 'human_male', skin: 0, name: '' };
      setLook(playerActor, { base: look.base, skin: look.skin || 0, name: (look.name || '').slice(0, 18), armour: inventory.look() });
      wornKey = JSON.stringify(inventory.look());
      resetPickups(data.world);
      let at = Array.isArray(data.pos) && data.pos.length === 3 && data.pos.every(Number.isFinite) ? data.pos : S.PLAYER_START;
      // a slot saved inside a dungeon goes back in (true: the Sandscar Den, from round 7)
      const denId = data.den === true ? 'sandscar_den' : (typeof data.den === 'string' && DUNGEONS[data.den] ? data.den : null);
      const inDungeon = DN.inside(V.make(at[0], at[1], at[2]));
      if (inDungeon && DUNGEONS[inDungeon].mouth) at = DUNGEONS[inDungeon].mouth.out.slice();
      teleport(at, typeof data.yaw === 'number' ? data.yaw : Math.PI);
      bossActive = null;
      played = data.played || 0;
      autosaveIn = 20;
      buffKey = '';
      setShop(false);
      syncWardrobe(); syncSheet(); syncBelt(); syncArsenal(); syncProgress();
      if (!bagEl.hidden) renderBag();
      cw.respawnPoint = landRespawn(player.position);
      if (denId) enterDen(denId);          // saved inside a dungeon: back in (it fills afresh)
    }

    function slotCard(n, data) {
      const el = document.createElement('article');
      el.setAttribute('role', 'listitem');
      const button = (label, cls, fn) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = cls; b.textContent = label;
        b.addEventListener('click', fn);
        return b;
      };
      if (!data) {
        el.className = 'slot empty';
        el.innerHTML = `<span class="slot-n">${ROMAN[n]}</span><span class="slot-mark" aria-hidden="true">${ROMAN[n]}</span><p>Empty slot</p>`;
        el.appendChild(button('New game', 'btn primary', () => startCreation(n)));
        return el;
      }
      const base = MODEL.bases[data.look.base] ? data.look.base : 'human_male';
      const inv = INV.Inventory.load(data.inventory);
      const wid = inv.equipped.weapon && CD.items[inv.equipped.weapon] ? inv.equipped.weapon : CD.start.weapon;
      const level = (data.levels || {})[wid] || 0;
      const diff = CD.difficulty_choice === false ? '' : (CD.difficulties[data.difficulty] || CD.difficulties.normal).name;
      el.className = 'slot used' + (n === activeSlot ? ' active' : '');
      el.innerHTML = `<span class="slot-n">${ROMAN[n]}</span>
        <img class="portrait slot-face" alt="" src="${portraitOf(MODEL.portraitFor[base])}">
        <div class="slot-who"><b></b><span>Level ${PR.Progress.load(data.progress).level} ${MODEL.raceNames[MODEL.bases[base].race]}${diff ? ' · ' + diff : ''}${data.den ? ' · in the Den' : ''}</span></div>
        <div class="slot-stats"><span class="w">${IC.itemIcon(wid)}${CD.items[wid].name} +${level}</span><span>Armour ${inv.armour()}</span><span class="coin">${inv.coins}</span></div>
        <p class="slot-time">Played ${SV.playedText(data.played)} · saved ${SV.savedText(data.saved)}</p>
        <div class="slot-actions"></div>`;
      const who = data.look.name || 'Unnamed';
      el.querySelector('.slot-who b').textContent = who;             // a name the player typed: never as HTML
      const actions = el.querySelector('.slot-actions');
      const ask = (question, yesLabel, yes) => {
        actions.textContent = '';
        actions.className = 'slot-confirm';
        const q = document.createElement('span');
        q.textContent = question;
        const row = document.createElement('div');
        row.className = 'slot-actions';
        row.append(button(yesLabel, 'btn primary', yes), button('Keep it', 'btn', show));
        actions.append(q, row);
        row.firstChild.focus();
      };
      function show() {
        actions.textContent = '';
        actions.className = 'slot-actions';
        actions.append(
          button(n === activeSlot ? 'Back to it' : 'Continue', 'btn primary', () => (n === activeSlot && mode === 'play' ? openPanel(null) : continueSlot(n))),
          button('New game', 'btn', () => ask(`Start a new game in slot ${ROMAN[n]}? ${who}'s game will be gone.`, 'Start over', () => startCreation(n))),
          button('Delete', 'link-btn', () => ask(`Delete ${who}'s game in slot ${ROMAN[n]}?`, 'Delete', () => {
            saves.remove(n);
            if (n === activeSlot) activeSlot = 0;
            renderMenu();
          })));
      }
      show();
      return el;
    }
    function renderMenu() {
      slotList.textContent = '';
      for (const { n, data } of saves.list()) slotList.appendChild(slotCard(n, data));
      menuBack.hidden = !activeSlot;
      // (round 21: the same slots on the menu card's Game page: continue, start a new game, delete)
      const cardSlots = $('menu-slots');
      cardSlots.textContent = '';
      for (const { n, data } of saves.list()) cardSlots.appendChild(slotCard(n, data));
    }
    onPanelOpen.settings = () => { if (PANELS.settings.tab === 'saves') renderMenu(); };
    // (round 27) the logo and the painted Frontier are in the page once, on the loading screen; the start menu and the
    // travel screen show the same pictures
    {
      const logo = document.querySelector('#loading .ld-logo'), map = document.querySelector('#loading .ld-map');
      if (logo && $('menu-logo')) $('menu-logo').src = logo.src;
      if (map) $('travel').style.backgroundImage = `url("${map.src}")`;
    }
    function openMenu() {
      if (mode === 'play') saveGame();
      if (!$('path-pick').hidden) closePathPick();        // (round 20: from the path cards back to the menu)
      endCreationView();
      mode = 'title';
      openPanel(null);
      setShop(false);
      wardrobeEl.classList.remove('creating');
      app.classList.remove('creating');
      app.classList.add('in-menu');
      menuEl.hidden = false;
      renderMenu();
      freeMouse();
      input.keys.clear();
      const first = slotList.querySelector('.btn.primary');
      if (first && !touchMode) first.focus({ preventScroll: true });
    }
    let openingNext = false;              // (round 25: a new game is about to open with the opening's words)
    function closeMenu() {
      menuEl.hidden = true;
      app.classList.remove('in-menu');
      mode = 'play';
      rig.yaw = player.facingYaw + Math.PI;
      // first time here: the controls (round 25: not over the opening of a new game: its quests teach them)
      if (!touchMode && firstVisit() && !(CD.opening && !$('opening').hidden) && !openingNext) openPanel('settings', 'controls');
    }
    menuBack.addEventListener('click', () => { if (activeSlot) closeMenu(); });
    // (round 21: the menu button opens the menu on its Game page, or closes it whatever page it is on)
    const toggleMenu = () => (openName === 'settings' ? openPanel(null) : openPanel('settings', 'saves'));
    $('menu-btn').addEventListener('click', (e) => { toggleMenu(); e.currentTarget.blur(); });
    function continueSlot(n) {
      openPanel(null);                    // (round 21: from the menu card too)
      if (n !== activeSlot) {
        const data = saves.read(n);
        if (!data) { renderMenu(); return; }
        applyGame(data);
        activeSlot = n;
      }
      saves.setLast(n);
      closeMenu();
      toast(`Welcome back, ${playerActor.look.name || 'traveller'}.`);
    }

    // Character creation: the Character card with its pickers, your character in front of the
    // camera (moved aside so the card doesn't cover them), difficulty, then Begin.
    let createDifficulty = 'normal', cameraKeep = null;
    const createDiffButtons = {};
    for (const [id, d] of Object.entries(CD.difficulties)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pick'; b.textContent = d.name;
      b.addEventListener('click', () => { createDifficulty = id; syncCreateDifficulty(); b.blur(); });
      $('create-difficulty').appendChild(b);
      createDiffButtons[id] = b;
    }
    function syncCreateDifficulty() {
      for (const [id, b] of Object.entries(createDiffButtons)) b.setAttribute('aria-pressed', String(id === createDifficulty));
      $('create-difficulty-note').textContent = CD.difficulties[createDifficulty].text + ' You can change it later in Settings.';
    }
    function startCreation(n) {
      if (mode === 'play') saveGame();
      openPanel(null);                    // (round 21: from the menu card too)
      activeSlot = 0;                     // what is in the world now belongs to no slot until you Begin
      creatingSlot = n;
      applyGame(SV.fresh({ base: playerActor.look.base, skin: playerActor.look.skin || 0, name: '' }));
      createDifficulty = 'normal';
      syncCreateDifficulty();
      mode = 'create';
      menuEl.hidden = true;
      app.classList.add('in-menu', 'creating');
      wardrobeEl.classList.add('creating');
      $('wardrobe-title').textContent = 'New character';
      $('create-note').textContent = `Slot ${ROMAN[n]}. Choose your people, looks and name; they stay for this game.`;
      openPanel('wardrobe');
      if (!cameraKeep) cameraKeep = { distance: rig.distance, height: rig.heightOffset, pitch: rig.pitch };
      rig.distance = 3.3; rig.heightOffset = 1.12; rig.pitch = -5 * S.DEG;
      rig.yaw = player.facingYaw;          // in front of you, looking at you
      layoutCreateView();
    }
    // Move the picture so you stand beside the card instead of under it (wide screens).
    function layoutCreateView() {
      const w = Math.max(1, app.clientWidth), h = Math.max(1, app.clientHeight);
      if (mode === 'create' && w > 700) camera.setViewOffset(w, h, -Math.min(wardrobeEl.offsetWidth + 24, w * 0.5) / 2, 0, w, h);
      else if (camera.view && camera.view.enabled) camera.clearViewOffset();
    }
    function endCreationView() {
      if (cameraKeep) { rig.distance = cameraKeep.distance; rig.heightOffset = cameraKeep.height; rig.pitch = cameraKeep.pitch; cameraKeep = null; }
      if (camera.view && camera.view.enabled) camera.clearViewOffset();
      $('wardrobe-title').textContent = 'Character';
    }
    // ---------------------------------------------------------------- round 20: choose your path, after your looks
    // Owner, 2026-11-06: "once you select a new game slot, have the character creator, then ask the player what class he
    // wants to be melee range or caster, have the character stand on a long graphic ... Have the character dressed in the
    // best gear they can have in each class just till you chose". Three cards (talents_data.py CLASSES: Warrior, Ranger,
    // Mage); your character stands on each in that path's `best` set and weapon, drawn by a second small renderer onto
    // #pp-view, one scissored view per card. Choosing sets your path for good (the talents) and the weapon you start with.
    const pathEl = $('path-pick'), ppCards = $('pp-cards'), ppBegin = $('pp-begin');
    const PATHS = CD.talents.classes || {};
    const PATH_LOOK = { melee: 'warrior', ranged: 'ranger', magic: 'mage' };
    let pathPick = null, pathView = null, pathLook = false;          // (pathLook: the Lab tools' look at the cards, nothing chosen)
    // Round 46 (owner: "new game chose a path make it look better please"): your three selves stand on the beacon's hill at
    // dusk, dressed in the best of each path. Touch one (or its name) and it steps forward into the light, and the panel says
    // what it is about. Drawn by the game's own renderer: the second one the cards used was shut down after its first use and
    // came back as a white sheet over the whole screen on the next new game.
    for (const [cid, P] of Object.entries(PATHS)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pp-tab ' + (PATH_LOOK[cid] || ''); b.dataset.path = cid;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `<span class="pp-ico">${IC.treeIcon ? IC.treeIcon(P.trees[0]) : ''}</span><b>${P.name}</b>`;
      b.addEventListener('click', () => { choosePath(cid); });
      ppCards.appendChild(b);
    }
    function choosePath(cid) {
      pathPick = cid;
      const P = PATHS[cid], T = CD.talents.trees, first = CD.breakers && CD.specials[CD.breakers[cid]], at = unlockOf('skill');
      for (const c of ppCards.children) c.setAttribute('aria-pressed', String(c.dataset.path === cid));
      pathEl.dataset.path = PATH_LOOK[cid];
      ppBegin.disabled = false;
      ppBegin.textContent = pathLook ? 'Close (Lab: a look only)' : `Set out as a ${P.name}`;
      $('pp-name').textContent = P.name; $('pp-line').textContent = P.line || P.role || ''; $('pp-about').textContent = P.about || P.text;
      $('pp-bars').innerHTML = Object.entries(P.bars || {}).map(([k, n]) => `<span class="pp-bar"><em>${k}</em><i role="img" aria-label="${n} of 5">${[1, 2, 3, 4, 5].map((q) => `<u class="${q <= n ? 'on' : ''}"></u>`).join('')}</i></span>`).join('');
      $('pp-arms').innerHTML = P.weapons.map((w) => `<span title="${itemName(w)}">${IC.iconOf(w)}</span>`).join('');
      $('pp-grow').innerHTML = (first ? `<span>${IC.abilityIcon(CD.breakers[cid])}<b>${first.name}</b> at level ${at ? at.level : 1}</span>` : '') +
        `<span>${IC.treeIcon ? IC.treeIcon(P.trees[0]) : ''}Grows into a <b>${T[P.trees[0]].name}</b> or a <b>${T[P.trees[1]].name}</b></span>`;
      const pn = $('pp-panel'); pn.style.animation = 'none'; void pn.offsetWidth; pn.style.animation = '';
    }
    function openPathPick(look = false) {
      pathLook = look;
      openPanel(null);
      pathEl.hidden = false;
      app.classList.add('picking');
      $('pp-note').textContent = `Shown in the best each path can wear. You start with its plain weapon and earn the rest. The path is yours for good.`;
      startPathView();
      choosePath(Object.keys(PATHS)[0]);
      if (!touchMode) ppCards.firstChild.focus({ preventScroll: true });
    }
    // touch one of them where they stand
    pathEl.addEventListener('pointerdown', (e) => {
      if (!pathView || e.target.closest('button, .pp-panel')) return;
      const R = app.getBoundingClientRect(), v = new THREE.Vector3();
      let best = null, bd = 1e9;
      for (const f of pathView.figs) { v.set(f.root.position.x, 1.1, f.root.position.z).project(pathView.cam); const d = Math.abs((v.x + 1) / 2 * R.width - (e.clientX - R.left)); if (d < bd) { bd = d; best = f; } }
      if (best && bd < R.width * 0.16) choosePath(best.cid);
    });
    function closePathPick() {
      pathEl.hidden = true;
      app.classList.remove('picking');
      stopPathView();
    }
    const PATH_LIGHT = { melee: [1.0, 0.56, 0.26], ranged: [0.52, 0.9, 0.5], magic: [0.62, 0.5, 1.0] };
    function pathSky() {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 0, 256);
      s.addColorStop(0, '#0d1230'); s.addColorStop(0.42, '#2a2a5c'); s.addColorStop(0.7, '#7a4a6c'); s.addColorStop(0.88, '#d98a5c'); s.addColorStop(1, '#f0b878');
      g.fillStyle = s; g.fillRect(0, 0, 512, 256);
      let seed = 46; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let k = 0; k < 150; k++) { g.fillStyle = `rgba(255,240,220,${0.2 + rnd() * 0.6})`; g.fillRect(rnd() * 512, rnd() * 110, 1, 1); }
      // brushed bands of cloud
      for (let k = 0; k < 60; k++) {
        const y = 70 + rnd() * 160, x = rnd() * 560 - 40, w = 50 + rnd() * 130, warm = y > 150;
        g.strokeStyle = warm ? `rgba(255,${150 + rnd() * 60 | 0},${110 + rnd() * 40 | 0},${0.06 + rnd() * 0.12})` : `rgba(${110 + rnd() * 60 | 0},${100 + rnd() * 50 | 0},190,${0.06 + rnd() * 0.12})`;
        g.lineWidth = 3 + rnd() * 9; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 6 - rnd() * 10, x + w, y + rnd() * 5); g.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
    }
    function startPathView() {
      stopPathView();
      const sc = new THREE.Scene(), own = [];
      const keep = (o) => { own.push(o); return o; };
      sc.fog = new THREE.Fog(srgb([0.3, 0.2, 0.32]), 9, 34);
      const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(74, 34)), keep(new THREE.MeshBasicMaterial({ map: keep(pathSky()), fog: false, toneMapped: false })));
      back.position.set(0, 12, -26); sc.add(back);
      sc.add(new THREE.HemisphereLight(srgb([0.62, 0.6, 0.86]), srgb([0.3, 0.2, 0.18]), 0.62));
      const key = new THREE.DirectionalLight(srgb([1.0, 0.88, 0.74]), 1.7);
      key.position.set(-3.5, 5, 5.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, near: 0.5, far: 20 }); key.shadow.bias = -0.001; sc.add(key);
      const rim = new THREE.PointLight(srgb(PATH_LIGHT.melee), 1.5, 7, 1.6); sc.add(rim);
      const fill = new THREE.PointLight(srgb([1.0, 0.86, 0.72]), 1.1, 6, 1.2); sc.add(fill);
      const stone = keep(new THREE.MeshStandardMaterial({ color: srgb([0.33, 0.31, 0.36]), roughness: 0.95, flatShading: true }));
      const far = keep(new THREE.MeshStandardMaterial({ color: srgb([0.2, 0.18, 0.28]), roughness: 1, flatShading: true }));
      const put = (geo, mat, x, y, z, ry = 0, rz = 0) => { const m = new THREE.Mesh(keep(geo), mat); m.position.set(x, y, z); m.rotation.set(0, ry, rz); m.receiveShadow = true; m.castShadow = mat === stone; sc.add(m); return m; };
      put(new THREE.CylinderGeometry(4.6, 5.0, 0.5, 14), stone, 0, -0.25, 0, 0.2);
      put(new THREE.CylinderGeometry(30, 30, 0.4, 24), far, 0, -0.75, -6);
      // the ring of old stones behind them, the hills behind those
      for (const [x, z, h, w, rz] of [[-4.4, -3.2, 3.4, 0.9, 0.05], [-2.4, -4.6, 4.3, 1.0, -0.03], [2.5, -4.6, 4.0, 1.0, 0.04], [4.6, -3.0, 3.0, 0.9, -0.09]]) put(new THREE.CylinderGeometry(w * 0.44, w * 0.6, h, 5), stone, x, h / 2 - 0.4, z, x, rz);
      put(new THREE.BoxGeometry(6.2, 0.62, 0.95), stone, 0.05, 4.05, -4.6, 0, -0.03);
      for (const [x, z, r, h] of [[-13, -19, 9, 6.5], [-3, -22, 10, 8], [9, -21, 11, 7], [18, -18, 8, 5]]) put(new THREE.ConeGeometry(r, h, 6), far, x, h / 2 - 1.2, z, x);
      const glow = glowSprite(PATH_LIGHT.melee, 4.6); glow.position.set(0, 1.4, -1.2); glow.material.opacity = 0.5; sc.add(glow);
      // embers going up
      const N = 46, ep = new Float32Array(N * 3), es = [];
      for (let k = 0; k < N; k++) es.push([(Math.random() - 0.5) * 9, Math.random() * 5, (Math.random() - 0.5) * 5 - 0.6, 0.15 + Math.random() * 0.35]);
      const eg = keep(new THREE.BufferGeometry()); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
      const em = keep(new THREE.PointsMaterial({ size: 0.075, map: puffTexture(), color: srgb([1.0, 0.72, 0.4]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      const embers = new THREE.Points(eg, em); embers.frustumCulled = false; sc.add(embers);
      const base = playerActor.look, figs = [];
      Object.entries(PATHS).forEach(([cid, P], k) => {
        const best = P.best || { set: P.armour[P.armour.length - 1], weapon: P.starter }, armour = {};
        for (const sl of CD.armour_slots) if (CD.items[best.set + '_' + sl]) armour[sl] = best.set;
        const vis = buildLook({ base: base.base, skin: base.skin || 0, overrides: base.overrides, armour });
        setWeaponVisual(vis, best.weapon);
        sc.add(vis.root);
        const ch = new S.GameCharacter(Object.assign({}, player.def), [0, 0, 0], new S.ScriptedController());
        ch.onFloor = true;
        figs.push({ cid, vis, root: vis.root, anim: new S.CharacterAnimator(ch, vis.joints, vis.hipsY), x: (k - 1) * 1.55, k: 0, weapon: best.weapon });
      });
      pathView = { sc, cam: new THREE.PerspectiveCamera(30, 1, 0.1, 80), figs, own, rim, fill, glow, embers, es, look: 0, tint: srgb(PATH_LIGHT.melee) };
    }
    function drawPathView(dt, t) {
      const V0 = pathView, W = app.clientWidth, H = app.clientHeight, wide = W > H, cam = V0.cam;
      const pick = V0.figs.find((f) => f.cid === pathPick) || V0.figs[0], go = 1 - Math.exp(-5 * dt);
      for (const f of V0.figs) {
        f.k += ((f === pick ? 1 : 0) - f.k) * go;
        f.root.position.set(f.x * (1 - 0.35 * f.k) * (wide ? 1 : 0.78), 0, -0.9 + 1.7 * f.k);
        const turn = f === pick ? 0.16 * Math.sin(t * 0.7) : -f.x * 0.22;
        f.vis.visual.rotation.y += (turn - f.vis.visual.rotation.y) * go;
        f.anim.process(dt);
      }
      const want = srgb(PATH_LIGHT[pick.cid]);
      V0.tint.lerp(want, go); V0.rim.color.copy(V0.tint); V0.glow.material.color.copy(V0.tint);
      V0.look += (pick.root.position.x * 0.55 - V0.look) * go;
      V0.rim.position.set(pick.root.position.x + 0.9, 2.3, pick.root.position.z - 1.3);
      V0.fill.position.set(pick.root.position.x - 0.7, 1.9, pick.root.position.z + 2.2);
      V0.glow.position.set(pick.root.position.x, 1.25, pick.root.position.z - 1.0);
      const P = V0.embers.geometry.attributes.position;
      V0.es.forEach((e, k) => { e[1] += e[3] * dt; if (e[1] > 5) e[1] = 0; P.setXYZ(k, e[0] + 0.25 * Math.sin(t + k), e[1], e[2]); });
      P.needsUpdate = true;
      // the panel takes the right of a wide screen, the foot of an upright one: the picture moves over for it
      const pr = $('pp-panel').getBoundingClientRect();
      if (!wide) { const top = Math.round(pr.top - app.getBoundingClientRect().top + 8) + 'px'; if (V0.top !== top) { V0.top = top; pathEl.style.setProperty('--pp-top', top); } }
      cam.aspect = W / H; cam.fov = wide ? 30 : 34;
      const dist = wide ? 7.2 : 10.2;
      cam.position.set(V0.look, 1.55, dist); cam.lookAt(V0.look * 0.9, wide ? 1.02 : 1.0, 0);
      if (wide) cam.setViewOffset(W, H, Math.min(W * 0.24, pr.width / 2), 0, W, H); else cam.setViewOffset(W, H, 0, Math.min(H * 0.3, pr.height / 2 - 14), W, H);
      cam.updateProjectionMatrix();
      renderer.render(V0.sc, cam);
    }
    function stopPathView() {
      if (!pathView) return;
      for (const o of pathView.own) if (o.dispose) o.dispose();
      pathView = null;
    }
    ppBegin.addEventListener('click', () => { if (pathLook) { closePathPick(); return; } if (pathPick) startGame(pathPick); });
    $('pp-back').addEventListener('click', () => { closePathPick(); if (!pathLook) openPanel('wardrobe'); });
    // (round 29) foes to fight, a full bar, a staggered target
    $('lab29-foes').addEventListener('click', (e) => { e.currentTarget.blur(); const n = spawnFoes(3); if (narrow()) openPanel(null); toast(n.length ? `Lab: ${n.length} ${n[0]}s at your level, coming for you. Hit hard when they are low: they stagger, and F executes them.` : 'Lab: no room for them here.'); });
    $('lab29-fill').addEventListener('click', (e) => { e.currentTarget.blur(); const K = playerCombat.resSpec(); if (!K) { toast('Lab: choose a path first.'); return; } playerCombat.res = CD.resource.max; toast(`Lab: your ${K.name} is full.`); });
    $('lab29-stagger').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const t = playerCombat.target && !playerCombat.target.boss ? playerCombat.target : null;
      if (!t) { toast('Lab: pick a foe first (not a boss): Foes to fight, then Tab.'); return; }
      t.health = Math.max(1, t.maxHealth * 0.2); t.staggerUntil = cw.time + 8; cw.stun(t, 8);
      if (narrow()) openPanel(null);
      toast('Lab: your target reels for 8 seconds. F (or the Execute button) ends it.');
    });
    // (round 41) the intro, the teach moments, the narrator, an unlock as a new character sees it
    $('lab41-intro').addEventListener('click', (e) => { e.currentTarget.blur(); openPanel(null); playIntro(() => {}, true); });
    $('lab41-teach').addEventListener('click', (e) => { e.currentTarget.blur(); teachOn = !teachOn; e.currentTarget.textContent = `Teach moments: ${teachOn ? 'on' : 'off'}`; if (teachOn) for (const f of [...story.flags]) if (f.startsWith('teach:')) story.flags.delete(f); toast(teachOn ? 'Lab: teach moments on (and forgotten: they show again).' : 'Lab: teach moments off.'); });
    $('lab41-narr').addEventListener('click', (e) => { e.currentTarget.blur(); narrOn = true; narrAt = -1e9; narrBusy = false; const keys = Object.keys(CD.narrator.keys); const k = keys[Math.floor(Math.random() * keys.length)]; story.flags.delete('narr:' + k); narrate(k); });
    $('lab41-unlock').addEventListener('click', (e) => { e.currentTarget.blur(); openPanel(null); teachOn = true; story.flags.delete('teach:unlock_build'); const u = UNLOCKS.find((x) => x.id === 'build'); if (u && !inventory.count('builders_hammer')) inventory.add('builders_hammer', 1); afterInventory(); unlockQueue.push(u); showUnlock(); });
    // (round 31) the traders' badges, a passive herd, building, cooking, homes and falling
    $('lab31-town').addEventListener('click', (e) => {
      e.currentTarget.blur();
      // Millford's market square, looking along the stalls (a fixed spot: the traders' average facing put the camera
      // behind a house)
      const place = { pos: [205, 0, -114], yaw: 0.3 };
      if (den.active) leaveDen(true);
      teleport(place.pos, place.yaw, 'Lab: a market. Each trader has a badge over their head: crossed swords for weapons, a shield for armour (an anvil where the smith works), a hammer and pick for tools and the stables.');
      cw.respawnPoint = landRespawn(player.position);
      if (narrow()) openPanel(null);
    });
    $('lab31-passive').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const pk = (WD.W.pockets || []).filter((q) => CD.wildlife[q.species] && CD.wildlife[q.species].temper === 'passive' && q.species === 'mossback')
        .sort((a, b) => Math.hypot(a.pos[0] - player.position.x, a.pos[2] - player.position.z) - Math.hypot(b.pos[0] - player.position.x, b.pos[2] - player.position.z))[0];
      if (!pk) { toast('Lab: no passive herd in this world.'); return; }
      if (narrow()) openPanel(null);
      const x = pk.pos[0] + 9, z = pk.pos[2];
      teleport([x, world.groundY(x, z) + 0.2, z], -Math.PI / 2, 'Lab: Mossbacks, passive (yellow names): walk among them. Hit one and the herd turns on you.');
    });
    $('lab31-kit').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (!inventory.count('builders_hammer')) inventory.add('builders_hammer', 1);
      inventory.add('wood', 300); inventory.add('stone', 300);
      inventory.events.length = 0; afterInventory();
      toast('Lab: a hammer, 300 wood and 300 stone. B to build: Wood, Stone and Misc down the side of the bar (R for the next).');
    });
    $('lab31-meat').addEventListener('click', (e) => {
      e.currentTarget.blur();
      for (const id of RAW_MEAT) inventory.add(id, 5);
      inventory.events.length = 0; afterInventory();
      nearFire(player.position, 0);                                 // (gathers the land's fires)
      const f = worldFires.slice().sort((a, b) => Math.hypot(a.x - player.position.x, a.z - player.position.z) - Math.hypot(b.x - player.position.x, b.z - player.position.z))[0];
      if (!f) { toast('Lab: five of each raw meat. Build a campfire (Misc) to cook it.'); return; }
      if (narrow()) openPanel(null);
      const x = f.x + 1.8, z = f.z;
      teleport([x, world.groundY(x, z) + 0.2, z], -Math.PI / 2, 'Lab: five of each raw meat, and a fire in front of you: G to cook it all, then click the food in your bag to eat it.');
    });
    $('lab31-home').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (den.active) { toast('Lab: not in a dungeon.'); return; }
      if (builds.homes().length >= BU.BD.homes.max) { toast(`Lab: you have ${BU.BD.homes.max} homes already: take one down (B, then X).`); return; }
      const fwd = player.getFacingDirection(), x = Math.round((player.position.x + fwd.x * 2.4) * 2) / 2, z = Math.round((player.position.z + fwd.z * 2.4) * 2) / 2;
      const p = builds.place({ type: 'bed', x, y: world.groundY(x, z) + 0.1, z, rot: Math.abs(fwd.x) > Math.abs(fwd.z) ? 1 : 0 }, { remove() {} });
      builds.events.length = 0;
      addPieceVis(p); saveGame();
      toast(`Lab: Home ${p.home}, a bed in front of you. G to rest in it; when you fall, you can get up here.`);
    });
    $('lab31-fall').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (playerCombat.dead) return;
      if (narrow()) openPanel(null);
      cw.dealDamage(null, playerCombat, playerCombat.health + 10, { roll: false });
      handleCombatEvents();
    });
    // (round 35) the music: every piece to hear; what plays here and why
    {
      const sel = $('lab35-pick'), MUS = MU.MUSIC, out = (html) => { $('lab35-out').innerHTML = html; $('lab35-out').hidden = !html; };
      const add = (group, items) => {
        const g = document.createElement('optgroup'); g.label = group;
        for (const [id, label] of items) { const o = document.createElement('option'); o.value = id; o.textContent = label; g.appendChild(o); }
        sel.appendChild(g);
      };
      const KIND = { explore: 'out in the land', town: 'in town', danger: 'danger', combat: 'a fight' };
      add('The main theme', [['menu', 'The menu']]);
      for (const [rid, set] of Object.entries(MUS.regions || {})) add((WD.AREAS.find((a) => a.id === rid) || { name: rid }).name, Object.entries(set).map(([k, id]) => [id, KIND[k] || k]));
      add('Dungeons', Object.keys(MUS.themes).filter((k) => k.startsWith('dungeon_')).map((k) => [k, MUS.themes[k].name]));
      add('Bosses and the raid', [['boss', 'A boss (dungeon, raid)'], ['boss_world', 'A great beast in the land'], ['raid', 'The Sealed Rift'], ['shade', 'The Shade'], ['trial', 'The Rift Trial (round 36)']]);
      const say = () => {
        const n = sound.musicNow(), s = musicState();
        const why = s.mode !== 'play' ? 'the menu' : s.boss ? 'a boss' : s.fighting ? 'a fight' : s.raid ? 'the raid' : s.inDungeon ? 'a dungeon' : s.town ? 'a town' : s.danger ? 'danger here' : 'the land';
        out(n.on ? `Playing <b>${n.name || 'nothing'}</b>${n.forced ? ' (held from the Lab)' : ''}. Here: ${why}${s.region ? `, ${(WD.AREAS.find((a) => a.id === s.region) || { name: s.region }).name}` : ''}.` +
          (n.volume <= 0 ? ' Music is off: Settings → Sound → Music.' : '') : 'Sound is off: turn it on in Settings → Sound.');
      };
      $('lab35-play').addEventListener('click', (e) => { e.currentTarget.blur(); sound.forceMusic(sel.value); setTimeout(say, 50); });
      $('lab35-back').addEventListener('click', (e) => { e.currentTarget.blur(); sound.forceMusic(null); setTimeout(say, 50); });
      $('lab35-now').addEventListener('click', (e) => { e.currentTarget.blur(); say(); });
    }

    // (round 37) building with copper and iron: a kit; a workshop and a fenced yard put down in front of you (free)
    function labPut(type, x, z, rot) {
      const P = BU.PIECES[type], y = world.groundY(x, z);
      if (P.slot === 'edge') {
        const [[ax, az], [bx, bz]] = rot % 2 === 0 ? [[x - 1, z], [x + 1, z]] : [[x, z - 1], [x, z + 1]];
        const g = Math.min(world.groundY(ax, az), world.groundY(bx, bz), y) - 0.1;
        return builds.place({ type, x, y: g, z, rot }, { remove() {} });
      }
      return builds.place({ type, x, y: y + 0.1, z, rot }, { remove() {} });
    }
    function labLayout(list) {
      if (den.active || trial) { toast('Lab: out in the land, please.'); return 0; }
      const f = player.getFacingDirection(), ax = Math.abs(f.x) > Math.abs(f.z), sx = ax ? Math.sign(f.x) : 0, sz = ax ? 0 : Math.sign(f.z);
      const ox = Math.round((player.position.x + sx * 4) / 2) * 2, oz = Math.round((player.position.z + sz * 4) / 2) * 2;     // (even: on the grid)
      // (the list is in a frame where +z is ahead and +x to the right: turn it to the way you face)
      const turn = ax ? (sx > 0 ? 1 : 3) : (sz > 0 ? 0 : 2), C = [1, 0, -1, 0][turn], S = [0, 1, 0, -1][turn];
      let n = 0;
      for (const [type, lx, lz, r] of list) {
        const x = ox + lx * C + lz * S, z = oz - lx * S + lz * C;
        const rot = BU.PIECES[type].slot === 'edge' ? (r + turn) % 2 : (r + turn) % 4;
        const p = labPut(type, x, z, rot);
        builds.events.length = 0;
        addPieceVis(p); n++;
      }
      saveGame();
      return n;
    }
    // ---------------------------------------------------------------- Lab: round 38 (bosses' new abilities, Greyhorn, meals)
    // Owner, 2026-12-08: "gibe bosses some different abilities", "old grayhorn sometimes doesent attack you and when he
    // summons help, they are 2 far", "multiplet type of food can be used at the same time".
    const KIT38 = Object.keys(CD.bosses).filter((k) => CD.bosses[k].kit38 && worldBosses.at(k));
    const KIND38 = { blink: 'vanishes, comes out behind you', guard: 'shield up', snare: 'a net that holds you', traps: 'snap traps', mend: 'mends itself',
      tether: 'a grip that drains you', quake: 'a row of bursts', cone: 'a wedge', ring: 'a ring', line: 'a charge', leap: 'a leap', hazards: 'falling rings',
      pools: 'burning ground', volley: 'a fan of shots', pull: 'drags you in', burrow: 'under the ground', brood: 'calls its young', call: 'calls for help' };
    {
      const sel = $('lab38-boss');
      for (const id of KIT38) {
        const b = CD.bosses[id], sp = worldBosses.at(id).spec, o = document.createElement('option');
        o.value = id;
        o.textContent = `${b.name}${sp.high ? ' (on its keep)' : ''}, level ${sp.level || b.level}`;
        sel.appendChild(o);
      }
    }
    // the boss fight you are in, else the world boss nearest you
    function fight38() {
      const b = bossActive && !bossActive.dead && bossActive.bossFight ? bossActive.bossFight : null;
      return b || nearWorldBoss();
    }
    function goBoss38(id) {
      const sp = worldBosses.at(id);
      if (!sp) return false;
      labOpen38.add(id);
      const s = sp.spec, yaw = s.yaw || 0, d = s.high ? 3.4 : Math.min(9, s.r - 4);
      const x = s.pos[0] + Math.sin(yaw) * d, z = s.pos[2] + Math.cos(yaw) * d;
      const y = s.high ? s.pos[1] + 0.3 : world.groundY(x, z) + 0.2;
      if (den.active) leaveDen(true);
      teleport([x, y, z], yaw + Math.PI, `Lab: ${CD.bosses[id].name}. It wakes as you come into its arena.`);
      cw.respawnPoint = landRespawn(player.position);
      lab38Key = '';
      return true;
    }
    // make it do its move `i` (of this phase) next
    function forceMove38(f, i) {
      const m = f && f.phaseSpec.moves[i];
      if (!m) return false;
      const now = cw.time;
      f.phaseSpec.moves.forEach((x, k) => { const key = `${f.phase}:${k}`; f.next[key] = k === i ? 0 : Math.max(f.next[key] || 0, now + 4); });
      if (f.boss.state === 'neutral') cw.becomeHostile(f.boss, playerCombat);
      if (m.kind === 'mend' && f.boss.health >= f.boss.maxHealth * (m.below || 0.85)) f.boss.health = Math.floor(f.boss.maxHealth * ((m.below || 0.85) - 0.05));
      return true;
    }
    let lab38Key = '';
    function syncLab38() {
      const el = $('lab38-moves');
      if (!el) return;
      const f = fight38(), key = f && f.boss ? `${f.id}:${f.phase}` : '';
      if (key === lab38Key) return;
      lab38Key = key;
      el.innerHTML = '';
      if (!key) { el.innerHTML = '<small>Fight a boss and its moves show here: pick one and it does that next.</small>'; return; }
      f.phaseSpec.moves.forEach((m, i) => {
        const b = document.createElement('button');
        b.className = 'pick'; b.type = 'button';
        b.innerHTML = `${m.name || m.kind}<small>${KIND38[m.kind] || m.kind}</small>`;
        b.title = 'It does this next';
        b.addEventListener('click', () => { b.blur(); if (forceMove38(f, i)) toast(`Lab: ${f.spec.name} does ${m.name || m.kind} next.`); });
        el.appendChild(b);
      });
    }
    setInterval(() => { try { syncLab38(); } catch (err) { /* the Lab only */ } }, 700);
    $('lab38-go').addEventListener('click', (e) => { e.currentTarget.blur(); goBoss38($('lab38-boss').value); });
    $('lab38-phase').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const f = fight38();
      if (!f || !f.boss) { toast('Go to a boss first: pick one and Fight it.'); return; }
      const b = f.boss, s = f.spec;
      if (f.phase >= s.phases.length) { toast(`${s.name} is in its last phase already.`); return; }
      if (b.state === 'neutral') cw.becomeHostile(b, playerCombat);
      b.health = Math.min(b.health, Math.floor(b.maxHealth * s.phases[f.phase].at) - 1);
      toast(`Lab: ${s.name} drops to phase ${f.phase + 1}.`);
    });
    // Old Greyhorn, woken, just under his herd call: watch the Crag Horns come in close and fight
    function greyhorn38() { return cw.combatants.find((c) => c.wild && c.wild.species === 'greyhorn' && !c.dead) || null; }
    $('lab38-grey').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (den.active) leaveDen(true);
      // (in his hollow, 9 m from its middle, on the side you come from)
      const pk = wilds.pockets.find((q) => q.species === 'greyhorn'), h = { x: pk.pos[0], z: pk.pos[2] };
      const a = Math.atan2(PLACES.hollow.pos[0] - h.x, PLACES.hollow.pos[2] - h.z);      // (toward where the road comes in)
      const x = h.x + Math.sin(a) * 9, z = h.z + Math.cos(a) * 9;
      teleport([x, world.groundY(x, z) + 0.2, z], a + Math.PI, 'Lab: in Greyhorn\'s Hollow. Old Greyhorn wakes, at his herd call: his Crag Horns come in close.');
      cw.respawnPoint = landRespawn(player.position);
      setTimeout(() => {
        const g = greyhorn38();
        if (!g) { toast('Old Greyhorn is not here just now: he comes back a while after he falls.'); return; }
        cw.dealDamage(playerCombat, g, 1, { roll: false });
        g.health = Math.min(g.health, Math.floor(g.maxHealth * 0.59));
      }, 900);
    });
    $('lab38-meals').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const ids = Object.keys(CD.items).filter((k) => CD.items[k].food);
      for (const id of ids) { inventory.add(id, 1); inventory.use(id, playerCombat); }
      afterInventory();
      toast(`Lab: ${ids.map((k) => CD.items[k].name).join(', ')}: ${inventory.meals(cw.time).length} meals at work at once.`);
    });

    $('lab37-kit').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (!inventory.count('builders_hammer')) inventory.add('builders_hammer', 1);
      inventory.add('wood', 150); inventory.add('stone', 150); inventory.add('copper_ore', 60); inventory.add('iron_ore', 60);
      inventory.events.length = 0; afterInventory();
      toast('Lab: a hammer, 150 wood, 150 stone, 60 copper ore, 60 iron ore. B to build: Metal and Home down the side of the bar (R for the next).');
    });
    $('lab37-shop').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const n = labLayout([['anvil', 0, 1, 0], ['iron_stove', -2.2, 1.5, 2], ['iron_chest', 2.2, 1.6, 2], ['copper_lantern', -1.2, -0.6, 0], ['weapon_rack', 1.4, 3.2, 2], ['armour_stand', -1.2, 3.4, 2], ['copper_bell', 3.8, -0.2, 1]]);
      if (n) toast('Lab: a workshop in front of you. G at the anvil: the smith\'s work; at the stove: cook; the chest holds 32; ring the bell.');
    });
    $('lab37-yard').addEventListener('click', (e) => {
      e.currentTarget.blur();
      // a yard two squares by two (4 m by 4 m) on the building grid (an edge along x: x odd, z even; along z: x even, z odd):
      // the iron gate and railing in front, wood fence behind and to the left, railing to the right; a bath in it, a pillar
      const L = [['iron_railing', -1, 0, 0], ['iron_gate', 1, 0, 0], ['wood_fence', -1, 4, 0], ['wood_fence', 1, 4, 0],
        ['wood_fence', -2, 1, 1], ['wood_fence', -2, 3, 1], ['iron_railing', 2, 1, 1], ['iron_railing', 2, 3, 1],
        ['copper_bath', 0, 2.7, 0], ['stone_pillar', -2.9, -0.9, 0]];
      const n = labLayout(L);
      if (n) toast('Lab: a fenced yard in front of you: wood fence, iron railing, an iron gate (G opens it), a copper bath and a stone pillar.');
    });

    // (round 36) Rift Trials and the new kinds of quest
    const lab36Out = (html) => { $('lab36-out').innerHTML = html; $('lab36-out').hidden = !html; };
    function labTakeTask(qid) {
      const q = CD.quests[qid];
      if (!q) return false;
      if (trial) leaveTrial(true);
      if (den.active) leaveDen(true);
      if (task) endTask(true);
      questLog.state[qid] = { stage: 'active', count: 0 };
      questLog.events.push({ type: 'quest', what: 'accepted', id: qid });
      afterQuest();
      const sp = WD.questSpot(q.goal.spot), r = q.goal.kind === 'rescue' ? 70 : 45;
      let at = null;
      for (let k = 0; k < 16 && !at; k++) {
        const a = (sp.yaw || 0) + (k * Math.PI) / 8, x = sp.pos[0] + Math.sin(a) * r, z = sp.pos[2] + Math.cos(a) * r;
        if (okGround(x, z)) at = { x, z, yaw: a + Math.PI };
      }
      at = at || { x: sp.pos[0] + 2, z: sp.pos[2] + 2, yaw: 0 };
      taskRest.delete(qid);
      teleport([at.x, world.groundY(at.x, at.z) + 0.1, at.z], at.yaw, `Lab: ${q.name}. ${q.goal.label}: it starts as you walk up.`);
      cw.respawnPoint = landRespawn(player.position);
      track('quest:' + qid);
      return true;
    }
    function labFinishTask() {
      const T = task;
      if (!T) return false;
      for (const c of taskAlive()) cw.dealDamage(playerCombat, c, c.health + 10, { roll: false });
      handleCombatEvents();
      if (T.state === 'done') return true;
      questLog.progressTo(T.qid, T.q.goal.count);
      T.state = 'done'; T.endT = 4;
      afterQuest();
      return true;
    }
    {
      const sel = $('lab36-quest'), KIND = { defend: 'Defend', hold: 'Hold', chase: 'Chase', rescue: 'Rescue' };
      for (const k of Object.keys(KIND)) {
        const g = document.createElement('optgroup'); g.label = KIND[k];
        for (const [qid, q] of Object.entries(CD.quests)) {
          if (q.goal.kind !== k) continue;
          const o = document.createElement('option'); o.value = qid;
          o.textContent = `${q.name} (${(WD.AREAS.find((a) => a.id === q.goal.area) || { name: q.goal.area }).name})`;
          g.appendChild(o);
        }
        sel.appendChild(g);
      }
      $('lab36-gate').addEventListener('click', (e) => {
        e.currentTarget.blur();
        if (trial) leaveTrial(true);
        if (den.active) leaveDen(true);
        const g = GATES[0], f = gateFront(g);
        teleport([f.x, world.groundY(f.x, f.z) + 0.1, f.z], f.yaw, `Lab: Millford's rift gate. G: a Rift Trial at your level, the ticket ${TR.ticket(trialLevel())} coins.`);
        cw.respawnPoint = landRespawn(player.position);
      });
      $('lab36-trial').addEventListener('click', (e) => {
        e.currentTarget.blur();
        if (trial) { toast('Lab: a trial is on already.'); return; }
        if (den.active) leaveDen(true);
        const near = gateNear(player.position, 400);
        if (narrow()) openPanel(null);
        startTrial(near ? near.gate : GATES[0], true);
      });
      $('lab36-wave').addEventListener('click', (e) => {
        e.currentTarget.blur();
        if (!trial) { toast('Lab: no trial on (Start a trial first).'); return; }
        for (const c of trial.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0) cw.dealDamage(playerCombat, c, c.health + 10, { roll: false });
        handleCombatEvents();
      });
      $('lab36-boss').addEventListener('click', (e) => {
        e.currentTarget.blur();
        if (!trial || trial.run.over) { toast('Lab: no trial on (Start a trial first).'); return; }
        for (const c of trial.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0) cw.remove(c);
        trial.foes = [];
        trial.run.wave = trial.run.waves - 2; trial.run.state = 'break'; trial.run.timer = 1;
        toast('Lab: the Gatebreaker comes next.');
      });
      $('lab36-take').addEventListener('click', (e) => {
        e.currentTarget.blur();
        if (narrow()) openPanel(null);
        labTakeTask(sel.value);
        const q = CD.quests[sel.value];
        lab36Out(`<b>${q.name}</b>: ${q.goal.label}. ${{ defend: 'Walk up: three waves come.', hold: 'Walk into the ring and stay a minute: foes come every 14 s.', chase: 'Walk up: they run. Sprint after them (Shift, or push the stick all the way) and catch them.', rescue: `The clock runs (${TR.clock(TKD.rescue.time)}): put down the guards, then G by the captive.` }[q.goal.kind]}`);
      });
      $('lab36-done').addEventListener('click', (e) => { e.currentTarget.blur(); if (!labFinishTask()) toast('Lab: no quest of the new kinds under way here (Take it and go there, then walk up).'); });
    }

    // (round 34) the colour dice, materials from some foes, meals that add up
    const lab34Out = (html) => { $('lab34-out').innerHTML = html; $('lab34-out').hidden = !html; };
    const pct34 = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
    function diceTable(L, n, floor = 'grey') {
      const c = { grey: 0, green: 0, blue: 0, purple: 0, orange: 0 };
      for (let k = 0; k < n; k++) c[INV.rollRarity(Math.random, L, floor)]++;
      return c;
    }
    $('lab34-dice').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const n = 20000, rows = [[3], [12], [30], [30, 'blue']].map(([L, f]) => [L, f, diceTable(L, n, f)]);
      lab34Out(`<table class="lab-table"><tr><th>Level</th><th>White</th><th>Green</th><th>Blue</th><th>Epic</th><th>Legendary</th></tr>` +
        rows.map(([L, f, c]) => `<tr><td>${L}${f ? ' (a boss)' : ''}</td>${['grey', 'green', 'blue', 'purple', 'orange'].map((r) => `<td>${pct34(c[r], n)}%</td>`).join('')}</tr>`).join('') +
        `</table><p class="dnote">A die for each colour from the top: Legendary 1%, if not Epic 4%, if not blue 12%, if not green 25%, else white. No blue under 6, no Epic or Legendary under 20; a boss's pieces are blue at the least.</p>`);
    });
    // n kills of common foes (a hound pack and bandits) at a level: pieces by colour; kills that gave materials or meat
    function killsTest(L, n) {
      const out = { kills: n, gear: 0, grey: 0, green: 0, blue: 0, purple: 0, orange: 0, mats: 0, matKills: 0 };
      const tables = ['thornhound', DATA_LOOT_FOE()].filter(Boolean);
      for (let k = 0; k < n; k++) {
        const got = INV.rollLoot(tables[k % tables.length], Math.random, { il: L, level: L, cls: inventory.cls, mob: true });
        let m = 0;
        for (const x of got.items) {
          const id = INV.idOf(x);
          if (INV.isGear(id)) { out.gear++; out[INV.rarityOf(x)]++; } else if (INV.isMat(id)) m++;
        }
        out.mats += m; if (m) out.matKills++;
      }
      return out;
    }
    const DATA_LOOT_FOE = () => CD.loot_for_enemy.sandscar_cutthroat || null;
    $('lab34-kills').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const L = progress.level, r = killsTest(L, 200);
      lab34Out(`<b>200 kills at level ${L}</b> (a thornhound pack and Sandscar cutthroats): ${r.gear} pieces of gear: ${r.grey} white, ${r.green} green, ${r.blue} blue, ${r.purple} Epic, ${r.orange} Legendary. ` +
        `Materials or meat from ${r.matKills} of the 200 (${pct34(r.matKills, 200)}%), ${r.mats} things in all.`);
    });
    $('lab34-chances').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const L = progress.level, DR = CD.drop_rate || {};
      const rows = [];
      for (const [who, table] of [['Thornhound', 'thornhound'], ['Sandscar Cutthroat', DATA_LOOT_FOE()]]) {
        const t = CD.loot[table];
        if (!t) continue;
        for (const en of t.items) {
          const id = en.item, isM = id && INV.isMat(id) || (id && (DR.keep || []).includes(id));
          const thin = !isM ? DR.mobs : 1;
          const ch = en.chance * thin * (isM ? DR.mats_kill : 1);
          const what = id ? itemName(id) : en.set ? `a piece of ${en.set}` : en.weapon_of ? 'a weapon' : en.legendary_of ? 'a legendary' : '?';
          rows.push(`<tr><td>${who}</td><td>${what}</td><td>${pct34(ch, 1)}%</td></tr>`);
        }
      }
      lab34Out(`<table class="lab-table"><tr><th>Foe</th><th>Drops</th><th>A kill</th></tr>${rows.join('')}</table>` +
        `<p class="dnote">Each thing's chance a kill: its loot table's, a fifth for gear and potions (round 32), and materials and meat only from 4 kills in 10 (round 34). A piece of gear then rolls its colour (Colour dice).</p>`);
    });
    $('lab34-meat').addEventListener('click', (e) => {
      e.currentTarget.blur();
      for (const id of ['raw_meat', 'grain', 'cabbage']) inventory.add(id, 5);
      inventory.events.length = 0;
      afterInventory();
      setBagTab('mats');
      openPanel('bag');
      toast('Lab: five raw meat, grain and cabbages, in your materials bag. Cook them at a fire (G).');
    });
    $('lab34-eat').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (!inventory.count('roast_meat')) inventory.add('roast_meat', 5);
      inventory.use('roast_meat', playerCombat);
      afterInventory();
      if (narrow()) openPanel(null);
    });

    // (round 33) road events, notice boards, chapters
    const lab33Out = (html) => { $('lab33-out').innerHTML = html; $('lab33-out').hidden = !html; };
    // a road spot to try an event from: where you are if you are out on a road, or a road out of Millford
    function labRoadSpot() {
      const ctx = roadCtx(), at = EVT.nearestRoad(ctx.x, ctx.z);
      if (!den.active && at && at.d < RE.near_road && !ctx.townNear(ctx.x, ctx.z)) return true;
      const mf = WD.place('fr_millford');
      if (!mf) return false;
      const home = ctx.area(mf.pos[0], mf.pos[1]);
      let best = null;
      for (let a = 0; a < 64 && !best; a++) {
        for (const r of [110, 140, 170]) {
          const x = mf.pos[0] + Math.sin(a * 0.1) * r, z = mf.pos[1] + Math.cos(a * 0.1) * r, n = EVT.nearestRoad(x, z);
          if (n && n.d < 5 && ctx.area(n.x, n.z) === home && !ctx.townNear(n.x, n.z) && ctx.ok(n.x, n.z)) { best = n; break; }
        }
      }
      if (!best) return false;
      if (den.active) leaveDen(true);
      const away = Math.atan2(best.x - mf.pos[0], best.z - mf.pos[1]);
      teleport([best.x, 0, best.z], away);
      cw.respawnPoint = landRespawn(player.position);
      return true;
    }
    function labRoadEvent(kind) {
      if (roadEvent) endRoadEvent();
      if (!labRoadSpot()) { toast('Lab: no road near here for an event.'); return false; }
      const ctx = roadCtx(); ctx.busy = false;
      for (const k of [0, Math.PI]) {           // ahead, or behind you if the road ends ahead
        const c2 = Object.assign({}, ctx, { fx: Math.sin(player.facingYaw + k), fz: Math.cos(player.facingYaw + k) });
        const ev = roadEvents.place(c2, kind);
        if (ev) {
          if (ev.kind === 'caravan' && !RE.bandits[ev.area]) ev.kind = 'rift';
          startRoadEvent(ev);
          if (narrow()) openPanel(null);
          return true;
        }
      }
      toast('Lab: no room on this road for an event; try another spot.');
      return false;
    }
    for (const k of ['caravan', 'runner', 'rift']) $('lab33-' + k).addEventListener('click', (e) => { e.currentTarget.blur(); labRoadEvent(k); });
    $('lab33-soon').addEventListener('click', (e) => { e.currentTarget.blur(); roadEvents.on = true; roadEvents.wait = 10; syncRoadLab(); toast('Lab: the next road event in about 10 seconds (out of town, near a road, out of a fight).'); });
    const syncRoadLab = () => { const b = $('lab33-toggle'); b.textContent = `Road events: ${roadEvents.on ? 'on' : 'off'}`; b.setAttribute('aria-pressed', String(roadEvents.on)); };
    $('lab33-toggle').addEventListener('click', (e) => { e.currentTarget.blur(); roadEvents.on = !roadEvents.on; if (!roadEvents.on && roadEvent) endRoadEvent(); syncRoadLab(); });
    $('lab33-board').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const b = BOARDS.find((x) => x.place === 'fr_millford');
      if (!b) return;
      if (den.active) leaveDen(true);
      teleport([b.pos[0] + Math.sin(b.yaw) * 2.2, 0, b.pos[2] + Math.cos(b.yaw) * 2.2], b.yaw + Math.PI, 'Lab: Millford\u2019s notice board. G reads it: pick a notice to mark who posted it.');
      cw.respawnPoint = landRespawn(player.position);
      if (narrow()) openPanel(null);
    });
    const hereChapter = () => { const a = WD.areaAt(player.position.x, player.position.z); return (a && chapterOf(a.id)) || chapterRows()[0] || EVT.CHAPTERS[0]; };
    $('lab33-chapter').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const c = hereChapter(), st = chapterStatus(c), done = story.flags.has('chapter:' + c.area);
      lab33Out(`<b>${c.name}</b> (levels ${c.levels.join('\u2013')}): ${done ? 'complete' : `${st.have} of ${st.of} done`}<br>` +
        st.rows.map((r) => `${r.done ? '\u25CF' : '\u25CB'} ${r.label}: ${Math.min(r.have, r.need)} / ${r.need}${r.total > r.need ? ` (of ${r.total})` : ''}`).join('<br>') +
        `<br>Reward: ${c.reward.coins} coins, ${c.reward.xp} experience, a ${c.reward.gear} piece at level ${c.reward.level}.`);
    });
    $('lab33-finish').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const c = hereChapter();
      story.flags.delete('chapter:' + c.area);
      finishChapter(c);
      if (narrow()) openPanel(null);
    });
    // (round 32) morale, persuasion quests, the fields, loot by level, the stats to level 60
    const lab32Out = (html) => { $('lab32-out').innerHTML = html; $('lab32-out').hidden = !html; };
    $('lab32-persuade').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const qid = 'soc_ring', q = CD.quests[qid], n = (WD.W.npcs || []).find((x) => x.id === q.giver);
      if (!n) return;
      delete questLog.state[qid]; delete story.chose[qid];
      if (den.active) leaveDen(true);
      teleport([n.pos[0] + Math.sin(n.yaw) * 2.6, 0, n.pos[2] + Math.cos(n.yaw) * 2.6], n.yaw + Math.PI, `Lab: ${QUEST_GIVERS[q.giver].name} in Millford has a request (G to talk). Then find her sister: answer with care.`);
      cw.respawnPoint = landRespawn(player.position);
      if (narrow()) openPanel(null);
      renderTracker();
    });
    const moraleBy = (v) => { const d = Math.max(-100, Math.min(100, story.meter + v)) - story.meter; story.meter += d; logEvent('meter', `Lab: ${d >= 0 ? '+' : ''}${d}, now ${story.meter}`); fateCue(d); syncFateLab(); toast(`Lab: morale ${story.meter > 0 ? '+' : ''}${story.meter} (${MORALE_LEAN[story.leaning()]}).`); };
    $('lab32-down').addEventListener('click', (e) => { e.currentTarget.blur(); moraleBy(-20); });
    $('lab32-up').addEventListener('click', (e) => { e.currentTarget.blur(); moraleBy(20); });
    $('lab32-field').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const n = BU.SPOTS.filter((x) => x.kind === 'crop' && x.field32 === 'fr_millford').sort((a, b) => a.pos[0] - b.pos[0])[0];
      if (!n) return;
      if (den.active) leaveDen(true);
      teleport([n.pos[0] - 3, 0, n.pos[1] - 3], Math.atan2(3, 3), 'Lab: a field by Millford. Walk up to a crop and press G: no tool needed. Grain and cabbages cook at a fire; berries are eaten as they are.');
      cw.respawnPoint = landRespawn(player.position);
      if (narrow()) openPanel(null);
    });
    $('lab32-food').addEventListener('click', (e) => {
      e.currentTarget.blur();
      for (const id of ['grain', 'cabbage', 'berries']) inventory.add(id, 5);
      inventory.events.length = 0; afterInventory(); saveGame();
      toast('Lab: five grain, five cabbages and five berries. Cook the first two at a fire (Flatbread: more health; Cabbage Stew: health back).');
    });
    $('lab32-loot').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const rows = [5, 15, 19, 20, 35].map((L) => lootTest(L, 400));
      lab32Out(`<table class="lab-table"><tr><th>Level</th><th>Items a kill</th><th>Gear a kill</th><th>Green</th><th>Blue</th><th>Epic</th></tr>` +
        rows.map((r) => `<tr><td>${r.level}</td><td>${r.items}</td><td>${r.gear}</td><td>${r.green}</td><td>${r.blue}</td><td>${r.purple}</td></tr>`).join('') +
        `</table><p class="dnote">400 thornhound-pack kills at each level (elites rolled as elites). No blue below 6, no Epic below 20; a fifth of the old drops.</p>`);
    });
    $('lab32-balance').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const rows = balanceTable();
      lab32Out(`<table class="lab-table"><tr><th>Level</th><th>Strength</th><th>A point</th><th>Kill</th><th>Survive</th></tr>` +
        rows.map((r) => `<tr><td>${r.level}</td><td>${r.str}</td><td>×${r.scale}</td><td>${r.ttk} s</td><td>${r.ttd} s</td></tr>`).join('') +
        `</table><p class="dnote">A warrior at each level in gear of that level (green under 6, blue, Epic from 20; +1 a smith's step every 12 levels), every point in Strength, against a Rot Bear of the same level: seconds to fell it, seconds it would take to fell you.</p>`);
    });
    // (the Lab's loot table: n kills of a common foe at a level)
    function lootTest(L, n) {
      const table = 'thornhound', out = { level: L, items: 0, gear: 0, green: 0, blue: 0, purple: 0 };
      for (let k = 0; k < n; k++) {
        const elite = k % 10 === 0;
        const got = INV.rollLoot(table, Math.random, { il: L, level: L, cls: inventory.cls, tier: elite ? 'elite' : undefined, mob: true });
        out.items += got.items.length;
        for (const x of got.items) { if (!INV.isGear(INV.idOf(x))) continue; out.gear++; const r = INV.rarityOf(x); if (out[r] !== undefined) out[r]++; }
      }
      out.items = (out.items / n).toFixed(2); out.gear = (out.gear / n).toFixed(2);
      return out;
    }
    // (round 32: the balance to level 60, worked out with the game's own rules)
    function balanceTable(levels = [1, 6, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]) {
      const rar = (L) => (L < 6 ? 'green' : L < 20 ? 'blue' : 'purple'), roll = { green: 2, blue: 4, purple: 5 }, LV = CD.levels, diff = CD.difficulties.normal;
      return levels.map((L) => {
        const inv = new INV.Inventory(); inv.level = L; inv.cls = 'melee';
        const r = rar(L), u = Math.min(9, Math.floor(L / 12)), v = roll[r];
        const st = r === 'green' ? { str: v } : r === 'blue' ? { str: v, agi: v } : { str: v, agi: v, int: v };
        inv.equipped.weapon = 'sword'; inv.mods.weapon = { r, s: Object.assign({}, st), u }; inv.ils.weapon = L;
        for (const slot of CD.armour_slots) { inv.equipped[slot] = 'iron_' + slot; inv.mods[slot] = { r, s: Object.assign({}, st), u }; inv.ils[slot] = L; }
        const pg = new PR.Progress(); pg.level = L; pg.stats.str += L - 1;
        const fx = pg.effects(inv.gearStats()), w = INV.weaponStats('sword', u, fx, 1), crit = 1 + CD.rules.crit_chance * (CD.rules.crit_multiplier - 1);
        const B = CD.wildlife.fam_rot_bear, own = LV.wild.fam_rot_bear || 3;
        const hp = B.max_health * diff.enemy_health * Math.pow(LV.growth_health, L - own), dps = B.attack.damage * diff.enemy_damage * Math.pow(LV.growth_damage, L - own) / B.attack.interval;
        return { level: L, str: fx.stats.str, scale: fx.scale.toFixed(2), ttk: (hp / (w.dps * crit)).toFixed(1), ttd: (fx.health / (dps * inv.damageTaken(0))).toFixed(0) };
      });
    }

    // (round 30) the fog, the ruins in the water, the map
    $('lab30-clear').addEventListener('click', (e) => { e.currentTarget.blur(); atlas.clearFog(true); saveGame(); toast('Lab: the fog has lifted off the whole map.'); });
    $('lab30-fog').addEventListener('click', (e) => { e.currentTarget.blur(); atlas.clearFog(false); atlas.reveal(player.position.x, player.position.z); saveGame(); toast('Lab: fog everywhere but round the dig camp and here. It clears as you walk.'); });
    $('lab30-ruins').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const spot = ruinShore(player.position);
      if (!spot) { toast('Lab: no ruins in this world.'); return; }
      if (narrow()) openPanel(null);
      teleport([spot.x, world.groundY(spot.x, spot.z) + 0.1, spot.z], spot.yaw, `Lab: the shore by ${spot.n} ruined stones in the water. Walk out: the water gets too deep.`);
    });
    $('lab30-map').addEventListener('click', (e) => { e.currentTarget.blur(); openPanel(null); setWorldMap(true); });
    // the dry shore nearest a ruin in the water (the nearest ruin to `from`), facing it
    function ruinShore(from) {
      if (!frontier) return null;
      let best = null;
      for (const P of WORLD.frontier.parts) {
        if (!P.id.startsWith('ruin30_')) continue;
        const d = Math.hypot(P.centre[0] - from.x, P.centre[2] - from.z);
        if (!best || d < best.d) best = { P, d };
      }
      if (!best) return null;
      const [cx, , cz] = best.P.centre;
      let spot = null;
      for (let r = 6; r < 120 && !spot; r += 3) {
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
          if (frontier.inside(x, z) && frontier.depthAt(x, z) === 0 && !frontier.deepSea(x, z)) { spot = { x, z, yaw: a + Math.PI }; break; }
        }
      }
      if (spot) spot.n = Object.values(best.P.instances).reduce((n, set) => n + set.n, 0);
      return spot;
    }
    // (round 28) gear at your level, Heroic-ready gear, wear, coins, the smith's materials, a mount
    {
      const L = () => progress.level;
      const setOf = () => { const C = (CD.talents.classes || {})[inventory.cls]; return C ? C.armour[C.armour.length - 1] : 'leather'; };
      $('lab28-set').addEventListener('click', (e) => {
        e.currentTarget.blur();
        for (const sl of CD.armour_slots) { inventory.add(INV.shopPiece(setOf() + '_' + sl, L()), 1); inventory.equip(setOf() + '_' + sl); }
        const w = inventory.equipped.weapon || CD.start.weapon;
        inventory.add(INV.shopPiece(w, L()), 1); inventory.equipAt(inventory.bag.length - 1, true);
        inventory.events.length = 0; afterInventory();
        toast(`Lab: a green ${setOf()} set and a ${itemName(w)} at item level ${L()}, worn. Gear score ${inventory.gearScore()}.`);
      });
      $('lab28-hero').addEventListener('click', (e) => {
        e.currentTarget.blur();
        for (const sl of CD.armour_slots.concat(['weapon'])) if (inventory.equipped[sl]) inventory.ils[sl] = INV.clampIl(L() + 6);
        inventory.events.length = 0; afterInventory();
        toast(`Lab: everything you wear is item level ${INV.clampIl(L() + 6)}. Gear score ${inventory.gearScore()} (empty slots count 0).`);
      });
      $('lab28-wear').addEventListener('click', (e) => { e.currentTarget.blur(); inventory.wear(80); inventory.events.length = 0; afterInventory(); toast(`Lab: your gear is worn (the most worn at ${Math.floor(inventory.worst())}%). A smith mends it: Upgrade tab, Mend.`); });
      $('lab28-coins').addEventListener('click', (e) => { e.currentTarget.blur(); inventory.coins += 10000; afterInventory(); toast(`Lab: ${inventory.coins.toLocaleString('en')} coins.`); });
      $('lab28-trophies').addEventListener('click', (e) => {
        e.currentTarget.blur();
        for (const id of [].concat(...CD.smith.tiers)) inventory.add(id, 20);
        inventory.events.length = 0; afterInventory(); toast('Lab: 20 of every material the smith asks for.');
      });
      const sel = $('lab28-mount');
      for (const M of INV.MOUNTS) { const o = document.createElement('option'); o.value = M.id; o.textContent = `${M.name} (level ${M.level})`; sel.appendChild(o); }
      $('lab28-ride').addEventListener('click', (e) => {
        e.currentTarget.blur();
        if (!inventory.mounts.includes(sel.value)) inventory.mounts.push(sel.value);
        inventory.mount = sel.value; ride.hold = 0; dismount();
        if (narrow()) openPanel(null);
        setTimeout(() => { if (!mountUp()) toast('Lab: it is yours; out of a fight and out of a dungeon you get on (Z, or just run).'); else toast(`Lab: up on the ${INV.mountOf(sel.value).name}. Z gets off; running out of a fight puts you back up.`); saveGame(); }, 60);
      });
      $('lab28-stables').addEventListener('click', (e) => {
        e.currentTarget.blur();
        $('shop-go').click();
        setTimeout(() => toast('Lab: the toolseller in any town keeps the stables (G to talk to her; the mounts are in her list).'), 400);
      });
    }
    // (27c) a whole armour set on your character, a look only: to check belts, bands and hair under helmets on every body
    for (const [id, b] of Object.entries(MODEL.bases)) {
      const o = document.createElement('option'); o.value = id; o.textContent = `${MODEL.raceNames[b.race]}, ${b.gender}`;
      $('lab-wear-base').appendChild(o);
    }
    $('lab-wear').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const set = $('lab-wear-set').value, base = $('lab-wear-base').value;
      if (base && !labReal) labReal = { base: playerActor.look.base, skin: playerActor.look.skin || 0 };
      const body = base ? { base, skin: 0 } : (labReal || {});
      if (!base) labReal = null;
      const armour = set ? Object.fromEntries(['helmet', 'chest', 'gloves', 'legs', 'boots'].map((k) => [k, set])) : inventory.look();
      setLook(playerActor, Object.assign({}, playerActor.look, body, { armour }));
      const who = base ? $('lab-wear-base').selectedOptions[0].textContent : 'you';
      toast(set ? `Lab: the whole ${set} set on ${who}, a look only (your own gear comes back when you change gear, or with "Your own gear").` : `Lab: your own gear on ${who}.`);
    });
    $('lab-path-cards').addEventListener('click', (e) => { e.currentTarget.blur(); openPathPick(true); toast('Lab: the path cards, as a new character sees them (nothing changes).'); });
    $('lab-loading').addEventListener('click', (e) => {
      e.currentTarget.blur();
      const el = $('loading');
      el.hidden = false; el.classList.remove('gone');
      setTimeout(() => { el.classList.add('gone'); setTimeout(() => { el.hidden = true; }, 700); }, 9000);       // (round 27: long enough to see the road drawn)
    });
    $('lab-zone-title').addEventListener('click', (e) => { e.currentTarget.blur(); if (narrow()) openPanel(null); const a = WD.areaAt(player.position.x, player.position.z) || WD.AREAS[0];
      zoneBanner(a.name, `Levels ${a.levels.join(' to ')}`, a.blurb); });
    $('lab-quest-title').addEventListener('click', (e) => { e.currentTarget.blur(); if (narrow()) openPanel(null); questBanner(CD.quests.story_19); });

    function beginGame() {
      if (mode !== 'create') return;
      openPathPick();
    }
    // (round 20: after the path is chosen) your path for good, its plain weapon in your hand, and off you go
    function startGame(cid) {
      if (mode !== 'create') return;
      closePathPick();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();     // (the name box keeps no keys from the game)
      const P = PATHS[cid];
      progress.talents.cls = cid;
      const old = inventory.equipped.weapon;
      inventory.cls = cid;
      if (P && old && !inventory.allowed(old)) {             // (a new character: the sword was only the stand-in)
        inventory.holdWeapon(P.starter);
        inventory.remove(old, 1);
      }
      // (round 39: the tools come with their unlocks, not in the starting bag)
      if (unlockGate) for (const id of (CD.start.held_back || [])) if (inventory.count(id)) inventory.remove(id, inventory.count(id));
      inventory.cls = null;
      syncClass(false);
      afterInventory();
      const name = (playerActor.look.name || '').trim() || 'Wanderer';
      playerActor.look.name = name;
      syncPlayerName();
      cw.setDifficulty(createDifficulty);
      syncArsenal();
      endCreationView();
      wardrobeEl.classList.remove('creating');
      app.classList.remove('creating');
      openPanel(null);
      activeSlot = creatingSlot;
      creatingSlot = 0;
      played = 0;
      // (round 25: a new game opens on the hill by the wagon on its side, CD.opening; else at the dig camp as before)
      const O = CD.opening;
      // (round 40, owner: "start in the middle of a disaster": up on the beacon's shoulder as the ground breaks)
      if (O && O.disaster && disasterOn) {
        openingNext = true;                   // (no Controls page over the opening's words)
        closeMenu();
        openingNext = false;
        const go = () => {
          startDisaster();
          saves.write(activeSlot, gameSnapshot());
          saves.setLast(activeSlot);
          toast(`${name} the ${P ? P.name : 'wanderer'}. The game saves itself as you play (slot ${ROMAN[activeSlot]}).`);
        };
        if (introOn) playIntro(go); else go();          // (round 41: the narrated intro first)
        return;
      }
      teleport(O ? O.start : S.PLAYER_START, O ? O.yaw : Math.PI);
      if (O) cw.respawnPoint = V.make(...O.respawn);
      openingNext = !!O;
      closeMenu();
      openingNext = false;
      saves.write(activeSlot, gameSnapshot());
      saves.setLast(activeSlot);
      if (O) showOpening(O, () => {
        toast(`${name} the ${P ? P.name : 'wanderer'}. The game saves itself as you play (slot ${ROMAN[activeSlot]}).`);
        // (round 44: a slow phone may take a moment to put him there: try again a few times)
        const ask = (n) => setTimeout(() => {
          if (questLog.stage(O.first) !== 'offered' || dialogGiver || mode !== 'play') return;
          if (questActors[O.giver]) callOver(O.giver, O.first); else if (n > 0) ask(n - 1);
        }, n === 12 ? 900 : 400);
        ask(12);
      });
      else toast(`${name} sets out as a ${P ? P.name : 'wanderer'}. The game saves itself as you play (slot ${ROMAN[activeSlot]}).`);
    }
    // Round 25: the words a new game opens with (CD.opening), a line at a time, then "Get up".
    function showOpening(O, done) {
      const el = $('opening'), lines = $('opening-lines'), go = $('opening-go');
      $('opening-title').textContent = O.title;
      lines.textContent = '';
      const ps = O.lines.map((t) => { const p = document.createElement('p'); p.textContent = t; lines.appendChild(p); return p; });
      go.textContent = O.button || 'Begin';
      go.classList.remove('on');
      const pace = (O.pace || 1.9) * 1000;                       // (round 45: the disaster's come quicker)
      el.hidden = false;
      freeMouse();
      const timers = ps.map((p, i) => setTimeout(() => p.classList.add('on'), 400 + i * pace));
      timers.push(setTimeout(() => { go.classList.add('on'); if (!touchMode) go.focus({ preventScroll: true }); }, 400 + ps.length * pace));
      const finish = () => {
        timers.forEach(clearTimeout);
        el.hidden = true;
        go.removeEventListener('click', finish);
        if (done) done();
      };
      go.addEventListener('click', finish);
      // a tap or a key before the end shows all the lines at once
      el.onpointerdown = (e) => { if (e.target === go) return; ps.forEach((p) => p.classList.add('on')); go.classList.add('on'); };
    }
    // Round 26: the end of the main story (proposed): the hidden meter decides which of the three endings you read.
    function showEnding() {
      const lean = story.leaning(), E = (CD.story.endings || {})[lean];
      story.flags.add('ending:' + lean);
      logEvent('ending', `${lean} (meter ${story.meter})`);
      saveGame();
      if (E) showOpening(E, () => toast('The main story ends here, for now. The world goes on.'));
    }
    // Round 25: while the opening is under way and you are near the wagon, you get up there again after a fall.
    function openingRespawn(pos) {
      const O = CD.opening;
      if (!O || !pos || den.active || questLog.stage(O.until) === 'done') return null;
      if (Math.hypot(pos.x - O.respawn[0], pos.z - O.respawn[2]) > (O.near || 160)) return null;
      return V.make(...O.respawn);
    }
    function backFromCreation() {
      creatingSlot = 0;
      openMenu();
    }
    $('create-begin').addEventListener('click', beginGame);
    $('create-back').addEventListener('click', backFromCreation);

    // ---------------------------------------------------------------- keyboard
    const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE', 'Tab', 'KeyF']);
    window.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (mode === 'intro') { if (['Escape', 'Enter', 'Space', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); skipIntro(); } return; }     // (round 41)
      if (mode !== 'play') {             // main menu / character creation: only Esc does anything
        if (e.code === 'Escape') { if (mode === 'create') backFromCreation(); else if (activeSlot) closeMenu(); }
        return;
      }
      if (teach) { teachKey(e); return; }  // (round 41: time stands still: only what the card asks for)
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (buildKey(e.code)) { if (e.code === 'Enter' || e.code === 'Tab') e.preventDefault(); return; }       // (round 16: the hammer is out)
      input.keys.add(e.code);
      if (e.code === 'Space') input.jumpQueued = true;
      if (e.code === 'KeyQ') input.dashQueued = true;
      if (e.code === 'KeyE' && !e.repeat) doParry();                      // (round 39: E parries; Q still dashes)
      // the menu: I bag, C character, O settings, L lab tools; H controls, V weapons, T tuning
      if (e.code === 'KeyI') togglePanel('bag');
      if (e.code === 'KeyC') togglePanel('wardrobe');
      if (e.code === 'KeyO') togglePanel('settings', 'game');
      if (e.code === 'KeyL' && LAB) togglePanel('settings', 'weapons');      // (round 39: the Lab's tools only for checks)
      if (e.code === 'KeyH') togglePanel('settings', 'controls');
      if (e.code === 'KeyV' && LAB) togglePanel('settings', 'weapons');
      if (e.code === 'KeyT' && LAB) togglePanel('settings', 'tune');
      if (e.code === 'KeyB') setBuild(true);                // round 16: build (with a Builder's Hammer); was "back to the start"
      if (e.code === 'KeyF') { if (!tryFinish()) useSpecial(0); }      // (round 29: F finishes a staggered foe; else the first ability)
      if (e.code === 'KeyR') useSpecial(1);
      for (let k = 0; k < 4; k++) if (e.code === 'Digit' + (k + 1) || e.code === 'Numpad' + (k + 1)) useSpecial(k);      // (round 21: 1 to 4)
      if (e.code === 'KeyK') togglePanel('talents');
      if (e.code === 'Tab') nextTarget();
      if (e.code === 'KeyX') clearTarget();
      if (e.code === 'KeyZ') toggleRide();                 // (round 28: get on or off your mount by hand)
      if (e.code === 'KeyG') interact();
      if (e.code === 'KeyY' && !heroicEl.hidden) enterHeroic();              // (round 28: a dungeon's Heroic door)
      if (e.code === 'Digit5' || e.code === 'Numpad5') drinkSlot(0);      // (round 21: the potions moved to 5 and 6)
      if (e.code === 'Digit6' || e.code === 'Numpad6') drinkSlot(1);
      if (e.code === 'KeyN') sound.toggle();
      if (e.code === 'KeyM') setWorldMap(wmEl.hidden);
      if (!wmEl.hidden && (e.code === 'Equal' || e.code === 'NumpadAdd')) wmZoomAt(1.6, wmCanvas.width / 2, wmCanvas.height / 2);      // (round 22)
      if (!wmEl.hidden && (e.code === 'Minus' || e.code === 'NumpadSubtract')) wmZoomAt(1 / 1.6, wmCanvas.width / 2, wmCanvas.height / 2);
      if (e.code === 'Escape') {
        // (round 21: with nothing open, the menu card at the top left: your game, new game, settings)
        if (!crateEl.hidden) closeCrate(); else if (!wmEl.hidden) setWorldMap(false); else if (!dialogEl.hidden) closeDialog(); else if (!shopEl.hidden) setShop(false); else if (openName) openPanel(null); else openPanel('settings', 'saves');
      }
    });
    window.addEventListener('keyup', (e) => input.keys.delete(e.code));
    window.addEventListener('blur', () => input.keys.clear());

    // ---------------------------------------------------------------- mouse & touch on the view
    const prompt = $('prompt');
    const touchEl = $('touch');
    onProgress = () => {
      if (!PANELS.talents.el.hidden && mode === 'play') renderTalents();
      abilityKey = '';
      syncAbilityButtons();
    };
    onProgress();
    const stickBase = $('stick-base');
    const stickKnob = $('stick-knob');
    let touchMode = false;
    const pointers = new Map();   // pointerId -> {role, x, y}
    let stickCenter = null;

    function setTouchMode(on) {
      if (touchMode === on) return;
      touchMode = on;
      app.classList.toggle('touch', on);
      // (round 33, owner: "move the potions to above the dash target side"): on a touch screen the two potion slots sit
      // over Target in the right-hand column; with a mouse, back in your frame by the coins
      const pots = $('t-pots'), belt = document.querySelector('.me-frame .belt');
      for (const el of pslots) { if (on) pots.appendChild(el); else belt.insertBefore(el, $('me-coins')); }
      touchEl.hidden = !on;
      $('keys-desktop').hidden = on;
      $('keys-touch').hidden = !on;
      prompt.hidden = true;
      if (on && openName === 'settings') openPanel(null);
      placeStickHint();
    }
    function stickRadius() { return stickBase.offsetWidth / 2 || 70; }
    function placeStick(cx, cy, kx, ky) {
      stickBase.style.left = cx + 'px'; stickBase.style.top = cy + 'px';
      stickKnob.style.left = kx + 'px'; stickKnob.style.top = ky + 'px';
    }
    function placeStickHint() {
      const w = app.clientWidth, h = app.clientHeight;
      // (round 33: over the build bar when it is under it)
      const lift = parseFloat(app.style.getPropertyValue('--lift')) || 0;
      const y = lift ? Math.min(h * 0.72, $('buildbar').getBoundingClientRect().top - app.getBoundingClientRect().top - stickRadius() - 8) : h * 0.72;
      placeStick(w * 0.16, y, w * 0.16, y);
      touchEl.classList.add('idle');
    }

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // (round 46: a phone short of memory can take the picture away; it left a white or black screen: save, say so, come back)
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      try { if (mode === 'play') saveGame(); } catch (err) { /* nothing more to do */ }
      noteProblem('picture', 'the graphics were taken away (memory)', '');
      $('gl-lost').hidden = false;
    });
    canvas.addEventListener('webglcontextrestored', () => { $('gl-lost').hidden = true; });
    $('gl-lost').querySelector('button').addEventListener('click', () => location.reload());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus({ preventScroll: true });
      const rect = app.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (mode !== 'play') {             // menu / creation: drag to turn the camera round your character
        pointers.set(e.pointerId, { role: 'look', x, y, sensitivity: DRAG_SENSITIVITY });
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        return;
      }
      if (e.pointerType === 'mouse') {
        if (teach && e.button !== 2) return;                    // (round 41: time stands still)
        if (document.pointerLockElement === canvas) {
          if (e.button === 2 && !building) doParry();           // (round 39: a right click parries)
          if (e.button === 0 && building) buildHere();          // (round 16: with the hammer out, a click builds)
          else if (e.button === 0) { pickAt(app.clientWidth / 2, app.clientHeight / 2); doStrike(); strikeHeld = true; strikeAt = cw.time + 0.25; }     // (round 42: a click strikes)
          return;
        }
        if (e.button === 2 && teach) { doParry(); return; }
        if (e.button === 0 && !building) pickAt(x, y);
        prompt.hidden = true;
        try {
          const request = canvas.requestPointerLock();
          if (request && request.catch) request.catch(() => {});
        } catch (err) { /* pointer lock unavailable: drag to look instead */ }
        pointers.set(e.pointerId, { role: 'look', x, y, sensitivity: DRAG_SENSITIVITY });
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        return;
      }
      setTouchMode(true);
      const usingStick = [...pointers.values()].some((p) => p.role === 'stick');
      const usingLook = [...pointers.values()].some((p) => p.role === 'look');
      if (x < rect.width * 0.45 && !usingStick) {
        pointers.set(e.pointerId, { role: 'stick', x, y });
        stickCenter = { x, y };
        placeStick(x, y, x, y);
        touchEl.classList.remove('idle');
      } else if (!usingLook) {
        pointers.set(e.pointerId, { role: 'look', x, y, sensitivity: TOUCH_SENSITIVITY, startX: x, startY: y, startT: performance.now() });
      } else {
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && document.pointerLockElement === canvas) {
        lookInput(e.movementX * MOUSE_SENSITIVITY, e.movementY * MOUSE_SENSITIVITY);
        return;
      }
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const rect = app.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (p.role === 'look') {
        lookInput((x - p.x) * p.sensitivity, (y - p.y) * p.sensitivity);
      } else if (p.role === 'stick') {
        const r = stickRadius();
        let dx = x - stickCenter.x, dy = y - stickCenter.y;
        const d = Math.hypot(dx, dy);
        if (d > r) {   // floating stick: drag the base along with the thumb
          stickCenter = { x: x - dx / d * r, y: y - dy / d * r };
          dx = x - stickCenter.x; dy = y - stickCenter.y;
        }
        input.touchMove = { x: dx / r, y: dy / r };
        placeStick(stickCenter.x, stickCenter.y, x, y);
      }
      p.x = x; p.y = y;
    });
    function endPointer(e) {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      pointers.delete(e.pointerId);
      // A short tap that didn't drag selects whatever is under the finger.
      if (p.role === 'look' && p.startT !== undefined && e.type === 'pointerup' &&
        performance.now() - p.startT < 300 && Math.hypot(p.x - p.startX, p.y - p.startY) < 14 && !teach) {
        pickAt(p.startX, p.startY);
      }
      if (p.role === 'stick') {
        input.touchMove = { x: 0, y: 0 };
        placeStickHint();
      }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    const crosshair = $('crosshair');
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) prompt.hidden = true;
      crosshair.hidden = document.pointerLockElement !== canvas;
    });
    document.addEventListener('pointerlockerror', () => {
      if (!touchMode) toast('Mouse lock is not available here. Hold the mouse button and drag to look.');
    });

    for (const btn of touchEl.querySelectorAll('.tbtn')) {
      const action = btn.dataset.action;
      const press = (down) => {
        // (round 41: while time stands still only the button the card asks for: PARRY, or DASH / JUMP to get out)
        if (teach && down && !((teach.wait === 'parry' && action === 'parry') || (teach.wait === 'move' && (action === 'dash' || action === 'jump')))) return;
        btn.classList.toggle('down', down);
        if (action === 'jump') { input.touchJump = down; if (down) input.jumpQueued = true; }
        if (action === 'dash' && down) input.dashQueued = true;
        if (action === 'sprint') input.touchSprint = down;
        if (action && action.startsWith('ab') && down) useSpecial(Number(action.slice(2)));           // (round 21: four in a line)
        // (round 42: TARGET is ATTACK: it strikes your target, or the nearest foe; held, it keeps on. Tap a foe to pick it)
        if (action === 'target') { if (down) { if (!doStrike()) nextTarget(); strikeAt = cw.time + 0.25; } strikeHeld = down; }
        if (action === 'parry' && down) doParry();                          // (round 39)
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        setTouchMode(true);
        try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        press(true);
      });
      btn.addEventListener('pointerup', () => press(false));
      btn.addEventListener('pointercancel', () => press(false));
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // ---------------------------------------------------------------- gamepad
    function pollGamepad(dt) {
      if (mode !== 'play') return;
      let pads = [];
      try { pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch (e) { return; }
      const pad = pads.find((p) => p && p.connected);
      if (!pad) { input.padMove = { x: 0, y: 0 }; input.padJump = input.padSprint = false; return; }
      const dz = (v) => (Math.abs(v || 0) < 0.2 ? 0 : v);
      const pressed = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      input.padMove = { x: dz(pad.axes[0]), y: dz(pad.axes[1]) };
      const lx = dz(pad.axes[2]), ly = dz(pad.axes[3]);
      if (lx || ly) lookInput(lx * STICK_SPEED * dt, ly * STICK_SPEED * dt);
      // A jump, B dash, X first ability, RT second ability, Y next target, LB/LT potion slots 1/2, Back
      // the bag, Start the settings, D-pad down picks up and talks
      // (round 21: four abilities: X, RT, d-pad left, d-pad right)
      const jump = pressed(0), dash = pressed(1), back = pressed(8), special = pressed(2), cycle = pressed(3), special2 = pressed(15), hit = pressed(7);      // (round 42: the right trigger strikes)
      const parry = pressed(5);                                                 // (round 39: RB parries; L3 still sprints)
      if (teach) {                                                               // (round 41: time stands still)
        if (parry && !input.padParry) doParry();
        if (jump && !input.padJump) input.jumpQueued = true;
        if (dash && !input.padDash) input.dashQueued = true;
        if (teach && teach.wait === 'ok' && (jump || pressed(9)) && !input.padJump) endTeach();
        input.padParry = parry; input.padJump = jump; input.padDash = dash;
        return;
      }
      if (parry && !input.padParry) doParry();
      input.padParry = parry;
      const special3 = pressed(14), special4 = pressed(15);
      if (special3 && !input.padSpecial3) useSpecial(2);
      if (special4 && !input.padSpecial4) useSpecial(3);
      input.padSpecial3 = special3; input.padSpecial4 = special4;
      if (hit && !input.padHit) { input.padStrike = true; strikeHeld = true; doStrike(); strikeAt = cw.time + 0.25; }
      if (!hit && input.padHit) { input.padStrike = false; strikeHeld = false; }
      input.padHit = hit;
      const pot1 = pressed(4), pot2 = pressed(6), menu = pressed(9), use = pressed(13);
      if (jump && !input.padJump) input.jumpQueued = true;
      if (dash && !input.padDash) input.dashQueued = true;
      if (back && !input.padBack) togglePanel('bag');
      if (menu && !input.padMenu) toggleMenu();
      if (special && !input.padSpecial) useSpecial(0);
      if (special2 && !input.padSpecial2) useSpecial(1);
      if (cycle && !input.padCycle) nextTarget();
      if (pot1 && !input.padPot1) drinkSlot(0);
      if (pot2 && !input.padPot2) drinkSlot(1);
      if (use && !input.padUse) interact();
      input.padJump = jump; input.padDash = dash; input.padBack = back; input.padSpecial = special; input.padSpecial2 = special2; input.padCycle = cycle;
      input.padPot1 = pot1; input.padPot2 = pot2; input.padMenu = menu; input.padUse = use;
      input.padSprint = pressed(10);
    }

    // ---------------------------------------------------------------- layout
    let appW = 0, appH = 0;              // (round 25: the view's size, kept here so nothing asks the page for it every frame)
    function resize() {
      const w = Math.max(1, app.clientWidth), h = Math.max(1, app.clientHeight);
      appW = w; appH = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Keep roughly 70° of view across the narrow side when the phone is upright.
      // Field of view from Settings across the wide side; an upright phone keeps it across the narrow side.
      camera.fov = camera.aspect >= 1 ? settings.fov : Math.min(110, 2 * Math.atan(Math.tan(settings.fov / 2 * S.DEG) / camera.aspect) / S.DEG);
      camera.updateProjectionMatrix();
      layoutCreateView();
      if (touchMode && ![...pointers.values()].some((p) => p.role === 'stick')) placeStickHint();
    }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(app);
    window.addEventListener('resize', resize);
    resize();

    if (coarse) setTouchMode(true);
    else prompt.hidden = false;

    // A live session after the page is updated goes on in its slot; otherwise the main menu.
    const resume = saved.mode === 'play' && saved.slot && saves.read(saved.slot);
    if (resume) {
      applyGame(resume);
      activeSlot = saved.slot;
      mode = 'play';
      if (saved.pos) {
        player.position = V.make(saved.pos[0], saved.pos[1], saved.pos[2]);
        playerActor.prev = V.copy(player.position);
        rig.setTarget(player);
        rig.target = follow;
      }
      if (typeof saved.yaw === 'number') rig.yaw = saved.yaw;
      if (typeof saved.pitch === 'number') rig.pitch = saved.pitch;
    } else {
      openMenu();
    }
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) {
      hot.snapshot(() => {
        saveGame();
        return { tuning: currentTuning(), slot: activeSlot, mode, pos: [player.position.x, player.position.y, player.position.z], yaw: rig.yaw, pitch: rig.pitch };
      });
    }

    // ---------------------------------------------------------------- main loop
    const stateText = $('state-text'), stateDot = $('state-dot'), speedText = $('speed-text');
    let last = performance.now(), accumulator = 0, hudTimer = 0, fpsFrames = 0, fpsTime = 0, fps = 0, gameDt = 0;
    let firstFrame = true;
    // For the browser smoke tests (and curious owners in the console): a read-only peek at the game.
    window.RPGxLabState = { get player() { return player.position; }, get people() { return [...areaPeople.keys()]; },
      get givers() { return Object.keys(questActors); }, get atlas() { return atlas.save(); }, get dungeon() { return den.id; } };

    function handleEvents() {
      for (const a of actors) {
        for (const ev of a.ch.events) {
          if (ev.indexOf('land:') === 0) a.anim.onLanded(parseFloat(ev.slice(5)));
        }
        a.ch.events.length = 0;
      }
      handleCombatEvents();
    }

    // Player health, target frame, special button and the arena banner.
    const hpFill = $('hp-fill'), hpText = $('hp-text'), combatFlag = $('combat-flag');
    const targetFrame = $('target-frame'), targetName = $('target-name'), targetState = $('target-state');
    const targetFill = $('target-fill'), targetText = $('target-text'), targetExtra = $('target-extra');
    const targetFace = $('target-face');
    const banner = $('arena-banner');
    const bossBar = $('boss-bar'), bossName = $('boss-name'), bossState = $('boss-state'), bossFill = $('boss-fill'), bossText = $('boss-text');
    const bossPhase = $('boss-phase'), bossMark = $('boss-mark'), bossHintEl = $('boss-hint');
    // 2026-10-26: a boss's phase, what it is doing and what to do (round 13: every boss fight, bossfight.js), a chief
    // (dungeon.js chiefStatus) or Old Greyhorn (one phase).
    function bossInfo(b) {
      // round 13: every boss fight (bossfight.js): chiefs, beasts, world bosses, the raid
      if (b.bossFight) {
        const st = b.bossFight.status();
        return { phase: st.phase, phases: st.phases, label: st.label, mechanic: st.mechanic, markAt: st.markAt, hint: st.phase > 1 ? st.hint : null };
      }
      const enraged = b.wild && b.wild.enraged;
      return { phase: 0, label: b.stunLeft > 0 ? 'Stunned' : enraged ? 'Enraged' : 'Hostile', mechanic: b.stunLeft > 0 ? 'stunned' : null, markAt: null, hint: null };
    }
    // ---------------------------------------------------------------- round 29: Fury / Focus / Arcana, weight, finishers
    // Owner, 2026-12-01: "furry weight finishers sounds good what about rangers?". Each path has its own bar under your
    // life (CD.resource): a Warrior's Fury fills as you hit and are hit; a Ranger's Focus fills as you hit, more from
    // far off, and drops when you are hit; a Mage's Arcana fills as you hit, most from crits. Abilities spend it (the
    // first is free and fills it). Weight (CD.weight): every hit you land stops the world for a blink, a crit or an
    // ability's hit longer and kicks the view, and throws an ordinary foe back. A weakened foe hit hard staggers: it
    // reels and glows, and F (or the Execute button) ends it. a Warrior leaps in for one blow, a Ranger slows the world
    // for one heavy shot, a Mage freezes it and shatters it; you get health and a good part of your bar back.
    const resBar = $('res-bar'), resFill = $('res-fill'), resText = $('res-text');
    let resShown = '', hitStop = 0, slowMo = 0;
    function updateResHud() {
      const pc = playerCombat, K = pc.resSpec();
      const key = K ? `${K.name}|${Math.round(pc.res)}` : '';
      if (key === resShown) return;
      resShown = key;
      resBar.hidden = !K;
      if (!K) return;
      resBar.style.setProperty('--res', K.color);
      $('app').style.setProperty('--res', K.color);
      resFill.style.width = (pc.res / CD.resource.max * 100) + '%';
      resText.textContent = `${K.name} ${Math.round(pc.res)}`;
      resBar.classList.toggle('full', pc.res >= CD.resource.max - 0.5);
      resBar.title = K.name === 'Fury' ? 'Fury: fills as you hit and as you are hit; your abilities spend it. It fades out of a fight.' :
        K.name === 'Focus' ? 'Focus: fills as you hit, more from 12 m or further; being hit costs some. Your abilities spend it.' :
        'Arcana: fills as you hit, most from a crit; your abilities spend it. It fades out of a fight.';
    }
    // the Finish button and the marker over the foe you can finish
    const finishBtn = $('finish-btn');
    const finishMark = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const g = cv.getContext('2d');
      g.translate(32, 32); g.rotate(Math.PI / 4);
      g.fillStyle = '#2a0c06'; g.strokeStyle = '#ffb04a'; g.lineWidth = 5;
      g.fillRect(-17, -17, 34, 34); g.strokeRect(-17, -17, 34, 34);
      // (round 41: the headsman's axe, as on the Execute button)
      g.rotate(-Math.PI / 4); g.scale(0.95, 0.95); g.rotate(32 * Math.PI / 180); g.translate(-16, -16);
      g.fillStyle = '#ffbf5a';
      g.fillRect(15, 4, 2.2, 26);
      g.fill(new Path2D('M17.2 7.2 C20 7.4 23 5.6 25.2 2.4 C29.6 6.8 30.6 15.6 27.4 22.2 C25.6 19.2 22.2 17.4 17.2 17.2 Z'));
      g.fill(new Path2D('M15 6 L12.6 7.6 L12.6 11.4 L15 12.4 Z'));
      g.fillStyle = '#fff4dc'; g.fill(new Path2D('M25.2 2.4 C29.6 6.8 30.6 15.6 27.4 22.2 C28.4 15.2 27.8 8.6 25.2 2.4 Z'));
      const tex = new THREE.CanvasTexture(cv);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      sp.scale.set(0.7, 0.7, 1); sp.visible = false; sp.renderOrder = 10;
      scene.add(sp);
      return sp;
    })();
    let finishFor = null;
    // Round 42: the guard under a foe's life (target frame and boss bar): your blows wear it down; empty, it is broken.
    // And your combo: three pips over the ability buttons.
    const guardBars = ['target-frame', 'boss-bar'].map((id) => { const d = document.createElement('div'); d.className = 'guard'; d.innerHTML = '<i></i>'; $(id).querySelector('.bar').after(d); return d; });
    const comboEl = $('combo');
    function updateGuard() {
      const show = (el, c) => {
        const G = c && !c.isDummy && !c.dead ? c.guardMax() : 0;
        el.hidden = !G;
        if (!G) return;
        const k = c.broken() ? (c.brokenUntil - cw.time) / Math.max(0.1, c.brokenFor || 3) : 1 - (c.poise || 0) / G;
        el.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
        el.classList.toggle('broken', c.broken());
      };
      show(guardBars[0], playerCombat.target); show(guardBars[1], bossActive);
      const n = cw.time - (playerCombat.comboAt || -9) < (CD.combo.window + 0.4) ? playerCombat.comboStep + 1 : 0;
      if (comboEl.dataset.n !== String(n)) { comboEl.dataset.n = n; }
    }
    function updateFinish() {
      updateGuard(); updateStrike();
      const t = mode === 'play' && !playerCombat.dead ? playerCombat.finishable() : null;
      finishFor = t;
      if (finishBtn.hidden === !!t) $('app').classList.toggle('can-finish', !!t);
      finishBtn.hidden = !t;
      finishMark.visible = !!t;
      if (t) {
        const p = t.ch.position;
        finishMark.position.set(p.x, p.y + t.ch.def.capsule_height + 0.75 + 0.08 * Math.sin(cw.time * 6), p.z);
        const s = 0.62 + 0.08 * Math.sin(cw.time * 9);
        finishMark.scale.set(s, s, 1);
        const txt = t.name || '';
        if ($('finish-text').textContent !== txt) $('finish-text').textContent = txt;
      }
    }
    function tryFinish() {
      if (!finishFor) return false;
      const r = playerCombat.finish(finishFor);
      if (r === 'ok') { if (ride.on) dismount(); return true; }
      return r === 'busy';
    }
    finishBtn.addEventListener('click', (e) => { tryFinish(); e.currentTarget.blur(); });
    finishBtn.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; e.preventDefault(); e.stopPropagation(); tryFinish(); });
    // weight: called for every hit (from handleEvents)
    function weightOf(e) {
      const W = CD.weight;
      if (!W || e.source !== playerCombat || e.target === playerCombat) return;
      if (e.kind === 'bleed' || e.kind === 'burn' || e.kind === 'finisher') return;
      const ranged = playerCombat.fightKind() !== 'melee';
      const heavy = e.crit || e.kind === 'special';
      const stop = ranged ? (e.crit ? W.hitstop.ranged_crit : 0) : heavy ? W.hitstop.heavy : W.hitstop.hit;
      hitStop = Math.max(hitStop, stop);
      if (heavy) shake = Math.max(shake, e.crit ? W.kick.crit : W.kick.heavy);
    }
    // (round 29, Lab) foes to try the weight and finishers on: `n` of `id` at your level, in front of you, coming for you
    function spawnFoes(n = 3, id = 'sandscar_cutthroat') {
      const fwd = player.getFacingDirection(), out = [];
      for (let k = 0; k < n; k++) {
        const side = (k - (n - 1) / 2) * 2.4, x = player.position.x + fwd.x * 7 + fwd.z * side, z = player.position.z + fwd.z * 7 - fwd.x * side;
        const c = cw.spawn(id, [x, world.groundY(x, z) + 0.05, z], { yaw: Math.atan2(-fwd.x, -fwd.z), leash: 40, despawn: true, level: progress.level });
        if (!c) continue;
        cw.becomeHostile(c, playerCombat);
        out.push(c.name);
      }
      handleCombatEvents();
      if (out.length && !playerCombat.target) playerCombat.engage(cw.nearestEnemy(playerCombat, { maxDist: 20 }));
      return out;
    }
    const STATE_LABEL = { neutral: 'Neutral', hostile: 'Hostile', returning: 'Leaving' };
    const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    function updateCombatHud() {
      const pc = playerCombat;
      hpFill.style.width = (pc.health / pc.maxHealth * 100) + '%';
      hpText.textContent = `${Math.ceil(pc.health)} / ${pc.maxHealth}`;
      const fighting = pc.inCombat();
      combatFlag.textContent = pc.dead ? 'Defeated' : fighting ? 'In combat' : 'Out of combat';
      combatFlag.className = 'tag' + (fighting || pc.dead ? ' fight' : '');
      syncAbilityButtons();
      for (let slot = 0; slot < abilButtons.length; slot++) {
        const sp = pc.ability(slot), b = abilButtons[slot];
        const cdShare = sp && sp.cooldown > 0 ? pc.abilityLeft[slot] / sp.cooldown : 0;
        b.cd.style.setProperty('--cd', (cdShare * 100) + '%');
        b.tcd.style.setProperty('--cd', (cdShare * 100) + '%');
        b.btn.classList.toggle('ready', !!sp && cdShare <= 0);
        // (round 29: what it costs from your bar, dimmed while you have too little)
        const cost = sp ? pc.abilityCost(slot) : 0, poor = cost > pc.res + 1e-6;
        const ct = cost ? String(cost) : '';
        if (b.cost.textContent !== ct) { b.cost.textContent = ct; b.tcost.textContent = ct; }
        b.btn.classList.toggle('poor', poor); b.tbtn.classList.toggle('poor', poor);
      }
      updateResHud();
      const b = bossActive && !bossActive.dead ? bossActive : null;
      bossBar.hidden = !b;
      if (b) {
        const bk = (b.level ? b.level + ':' + progress.level : '') + '|' + b.name;
        if (bossName.dataset.k !== bk) { bossName.dataset.k = bk; bossName.innerHTML = levelChip(b.level) + escapeHtml(b.name); }
        const info = bossInfo(b);
        const stateHtml = (info.mechanic ? IC.mechanic(info.mechanic) : '') + `<span>${info.label}</span>`;
        if (bossState.innerHTML !== stateHtml) bossState.innerHTML = stateHtml;
        bossState.className = 'tag hostile' + (info.mechanic ? ' mech-' + info.mechanic : '');
        bossPhase.hidden = !info.phase;
        const phaseHtml = IC.phase(info.phase, '', info.phases || 2) + `<span>Phase ${info.phase}</span>`;
        if (info.phase && bossPhase.innerHTML !== phaseHtml) bossPhase.innerHTML = phaseHtml;
        bossPhase.className = 'boss-phase' + (info.phase >= 2 ? ' two' : '') + (info.phase >= 3 ? ' three' : '');
        bossMark.hidden = !info.markAt;
        if (info.markAt) bossMark.style.left = (info.markAt * 100) + '%';
        bossHintEl.hidden = !info.hint;
        if (info.hint && bossHintEl.textContent !== info.hint) bossHintEl.textContent = info.hint;
        bossFill.style.width = Math.max(0, b.health / b.maxHealth * 100) + '%';
        bossText.textContent = `${Math.ceil(b.health)} / ${b.maxHealth}`;
      }
      const t = pc.target === b ? null : pc.target;     // the boss has his own bar
      targetFrame.hidden = !t;
      if (t) {
        const tk = (t.level && !t.isDummy ? t.level + ':' + progress.level : '') + '|' + t.name;
        if (targetName.dataset.k !== tk) { targetName.dataset.k = tk; targetName.innerHTML = (t.level && !t.isDummy ? levelChip(t.level) : '') + escapeHtml(t.name); }
        const lk = !t.wild && CD.enemies[t.id] && CD.enemies[t.id].look ? lookOf(t.id) : null;
        const face = portraitOf(MODEL.portraitForNpc[t.id] || (lk ? MODEL.portraitFor[lk.base] : undefined));
        if (targetFace.dataset.src !== face) { targetFace.dataset.src = face; targetFace.src = face; targetFace.hidden = !face; }
        const label = t.isDummy ? 'Training' : t.state !== 'hostile' && t.calm() ? 'Passive: fights if provoked' : t.state === 'neutral' && t.faction !== 'friendly' ? 'Aggressive' : (STATE_LABEL[t.state] || '');     // (round 31)
        targetState.textContent = label;
        targetState.className = 'tag ' + (t.isDummy ? '' : t.state + (t.state !== 'hostile' ? (t.calm() ? ' passive' : ' aggressive') : ''));
        targetFrame.className = 'tframe' + (t.isDummy ? '' : ' ' + t.state) + (t.elite ? ' elite' : '');
        targetFrame.title = t.isDummy ? t.name : `${t.name}: ${label}, ${Math.ceil(t.health)} / ${t.maxHealth}`;
        targetFill.style.width = Math.max(0, t.health / t.maxHealth * 100) + '%';
        targetText.textContent = t.isDummy ? 'Never falls' : `${Math.ceil(t.health)} / ${t.maxHealth}`;
        targetExtra.textContent = t.isDummy ? dpsText(t) : t.staggered() ? 'Staggered: execute it (F)' : t.broken() ? 'Guard broken: hit it now' : (t.stunLeft > 0 ? 'Stunned' : '');
      }
      const st = arena.status();
      let html = trial ? trialBanner() : task ? taskBanner() : '';       // (round 36: the Rift Trial; a defend, hold, chase or rescue)
      const level = cw.difficulty !== 'normal' ? ` · ${cw.diff().name}` : '';
      if (html) { /* (the trial's or the quest's) */ }
      else if (st.state === 'countdown') html = `<b>Arena${level}</b> Get ready… ${Math.ceil(st.timer)}`;
      else if (st.state === 'wave') html = `<b>Wave ${st.wave}/${st.waves}</b> ${st.left} of ${st.total} left · ${clock(st.time)}${level}`;
      else if (st.state === 'break') html = `<b>Wave ${st.wave} done</b> Next wave in ${Math.ceil(st.timer)}…`;
      else if (st.state === 'cleared') html = `<b>Cleared</b> 10 of 10 in ${clock(st.time)} · walk out to reset`;
      else if (st.state === 'failed') html = `<b>Defeated</b> ${st.total - st.left} of ${st.total} · walk out to reset`;
      banner.hidden = !html;
      if (html && banner.innerHTML !== html) banner.innerHTML = html;
      layoutTopBars();
    }
    // The boss bar, the enemy frame and the arena banner stack down from the top centre; any of
    // them that would overlap your own frame (top right; narrow screens) drops below it.
    const meFrameEl = $('me-frame');
    let topKey = '';
    function layoutTopBars() {
      const key = [appW, appH, bossBar.hidden, targetFrame.hidden, banner.hidden, banner.textContent.length > 40,
        trackerEl.hidden, trackerEl.textContent].join();
      if (key === topKey) return;
      topKey = key;
      const box = app.getBoundingClientRect(), me0 = meFrameEl.getBoundingClientRect(), ring = $('morale-ring').getBoundingClientRect();
      const me = { left: Math.min(me0.left, ring.left), bottom: Math.max(me0.bottom, ring.bottom) };      // (round 33: the ring hangs below the frame)
      let meLeft = me.left - box.left - 10, meBottom = me.bottom - box.top + 8;
      // the quest tracker hangs under your frame: the bars keep clear of both
      if (!trackerEl.hidden) {
        trackerEl.style.top = (me.bottom - box.top + 6) + 'px';
        const tr = trackerEl.getBoundingClientRect();
        meBottom = Math.max(meBottom, tr.bottom - box.top + 8);
        meLeft = Math.min(meLeft, tr.left - box.left - 10);
      }
      // (round 33, owner: "especially check on portrait on mobile"): and clear of the minimap, its place name and the menu
      // buttons under it (an upright phone: the target's frame sat on the menu buttons)
      const nav = navRect(), navRight = nav ? nav.r - box.left + 10 : -1, navBottom = nav ? nav.b - box.top + 8 : 0;
      let y = 12;
      for (const [el, least, gap] of [[bossBar, 12, 8], [targetFrame, 84, 10], [banner, 64, 10]]) {
        if (el.hidden) continue;
        el.style.top = '0px';
        const r = el.getBoundingClientRect();
        let top = Math.max(y, least);
        for (let k = 0; k < 2; k++) {
          if (r.right - box.left > meLeft && top < meBottom) top = meBottom;
          if (r.left - box.left < navRight && top < navBottom) top = navBottom;
        }
        el.style.top = top + 'px';
        y = top + r.height + gap;
      }
    }
    // the minimap, its place name and the menu buttons, as one box (app coordinates are the page's here)
    const navEl = $('nav');
    function navRect() {
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      for (const el of navEl.querySelectorAll('.minimap, .mm-place, .rail-btn, .map-btn')) {
        if (el.hidden || !el.getClientRects().length) continue;
        const q = el.getBoundingClientRect();
        if (!q.width || !q.height) continue;
        l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
      }
      return r > l ? { l, t, r, b } : null;
    }

    // ---- Round 33 (owner, 2026-12-05: "fix the ui distribution. especially chech on portrait on mobile. Check every time you
    // would get overlaps. no overlaps of the mwnu anywhere"):
    // 1. the screen's state as classes on #app, for the page's rules: ui-panel (a card: menu, character, talents, bag,
    //    trader), ui-dialog (talking to someone, a story card), ui-map (the world map). On a touch screen the controls step
    //    away while one is open (page.html).
    const SCREEN_PANELS = ['settings', 'wardrobe', 'talents', 'bag', 'shop'].map((id) => $(id));
    function screenState() {
      const panel = SCREEN_PANELS.some((el) => !el.hidden), dlg = !dialogEl.hidden || !$('opening').hidden, map = !wmEl.hidden;
      app.classList.toggle('ui-panel', panel); app.classList.toggle('ui-dialog', dlg); app.classList.toggle('ui-map', map);
      app.classList.toggle('ui-open', panel || dlg || map);
      layoutVars();
      placeFloaters();
    }
    const screenWatch = new MutationObserver(() => screenState());
    for (const el of SCREEN_PANELS.concat([dialogEl, $('opening'), wmEl])) screenWatch.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    // 2. where the fixed pieces end, as CSS variables for the page's rules: --nav-r, --nav-b (the minimap and menu buttons),
    //    --frame-l (your frame's left edge)
    let varsKey = '';
    function layoutVars() {
      const box = app.getBoundingClientRect(), nav = navRect(), me = meFrameEl.getBoundingClientRect();
      const bar = $('actionbar'), foot = !touchMode && floatShown(bar) ? Math.ceil(box.bottom - bar.getBoundingClientRect().top) : 0;
      // the hammer out on a touch screen: when the build bar reaches under the right-hand buttons (an upright phone), they
      // and the stick's resting place go up over it by --lift
      let lift = 0;
      const bb = $('buildbar');
      if (touchMode && building && !bb.hidden) {
        const q = bb.getBoundingClientRect(), rr = parseFloat(getComputedStyle(app).getPropertyValue('--r')) || 40;
        if (q.right - box.left > box.width - rr * 3.1) lift = Math.max(0, Math.ceil(box.bottom - q.top + 6 - rr * 0.5));
      }
      const v = [nav ? Math.ceil(nav.r - box.left) : 0, nav ? Math.ceil(nav.b - box.top) : 0, Math.floor(me.left - box.left), foot, lift];
      const key = v.join();
      if (key === varsKey) return;
      varsKey = key;
      app.style.setProperty('--nav-r', v[0] + 'px'); app.style.setProperty('--nav-b', v[1] + 'px'); app.style.setProperty('--frame-l', v[2] + 'px');
      app.style.setProperty('--foot', v[3] + 'px');                    // (with a mouse: the ability bar's height from the foot)
      app.style.setProperty('--lift', v[4] + 'px');
      if (touchEl.classList.contains('idle')) placeStickHint();
    }
    // 3. on a touch screen the things that come and go in the middle (the G button, what you picked up, the message
    //    ribbon) each go where nothing else is: as near as they can to their own place (over the ability buttons, in the
    //    middle), searching up the screen (and then down) for a band clear of every fixed piece, each other and an open card.
    const FLOAT_OBSTACLES = ['#nav .minimap', '#map-btn', '#mm-place', '.rail-btn', '#me-frame .me-text', '#me-face', '#me-frame .belt', '#quest-tracker',
      '#target-frame', '#boss-bar', '#arena-banner', '#vitals', '#t-abil', '#touch .tbtn.jump', '#touch .tbtn.dash', '#touch .tbtn.target', '#t-pots',
      '#stick-base', '#settings', '#wardrobe', '#talents', '#bag', '#shop', '#dialog', '#buildbar', '#quest-banner', '#zone-banner .zb-plate', '#levelup',
      '#actionbar'];
    const floatShown = (el) => {
      if (!el || !el.getClientRects().length) return false;
      for (let e = el; e && e !== app; e = e.parentElement) {
        if (e.hidden) return false;
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      }
      return true;
    };
    function obstacleRects(box) {
      const out = [];
      for (const sel of FLOAT_OBSTACLES) for (const el of document.querySelectorAll(sel)) {
        if (!floatShown(el)) continue;
        const q = el.getBoundingClientRect();
        if (q.width < 2 || q.height < 2) continue;
        out.push({ l: q.left - box.left, t: q.top - box.top, r: q.right - box.left, b: q.bottom - box.top });
      }
      return out;
    }
    // free stretches of the row [top, bottom] across the screen, `pad` px from everything
    function freeSpans(obs, top, bottom, W, pad) {
      const cut = obs.filter((o) => o.b + pad > top && o.t - pad < bottom).map((o) => [o.l - pad, o.r + pad]).sort((a, b) => a[0] - b[0]);
      const spans = [];
      let x = pad;
      for (const [a, b] of cut) { if (a > x) spans.push([x, a]); x = Math.max(x, b); }
      if (W - pad > x) spans.push([x, W - pad]);
      return spans;
    }
    // put `el` (shown, position absolute) in a free place: a band `h` tall of its width `w` (it is narrowed down to `least`
    // if it must, which makes it taller), starting from the row ending at `y0` and searching up, then down
    function placeFree(el, obs, box, y0, cx, least) {
      const W = box.width, H = box.height, pad = 6;
      el.style.left = '0px'; el.style.top = '0px'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
      el.style.maxWidth = Math.round(Math.min(W - 2 * pad, el.dataset.maxw ? +el.dataset.maxw : W)) + 'px';
      const natural = el.getBoundingClientRect().width;
      const widths = [natural];
      for (let w = Math.floor(natural * 0.8); w >= least; w = Math.floor(w * 0.8)) widths.push(w);
      if (widths[widths.length - 1] > least) widths.push(least);
      let best = null;
      const ys = [];
      for (let y = y0; y > 0; y -= 6) ys.push(y);
      for (let y = y0 + 6; y < H; y += 6) ys.push(y);
      for (const w of widths) {
        el.style.maxWidth = Math.round(w) + 'px';
        const r = el.getBoundingClientRect(), ww = r.width, h = r.height;
        for (const y of ys) {
          const top = y - h;
          if (top < pad || y > H - pad) continue;
          const span = freeSpans(obs, top, y, W, pad).filter(([a, b]) => b - a >= ww)
            .map(([a, b]) => [a, b, Math.min(Math.max(cx - ww / 2, a), b - ww)]).sort((p, q) => Math.abs(p[2] + ww / 2 - cx) - Math.abs(q[2] + ww / 2 - cx))[0];
          if (span) { best = { x: span[2], top, w: ww, h, mw: el.style.maxWidth }; break; }
        }
        if (best) break;
      }
      if (!best) { el.style.cssText = ''; return null; }
      el.style.left = Math.round(best.x) + 'px'; el.style.top = Math.round(best.top) + 'px'; el.style.maxWidth = best.mw;
      const placed = { l: best.x, t: best.top, r: best.x + best.w, b: best.top + best.h };
      obs.push(placed);
      return placed;
    }
    const FLOATERS = [$('finish-btn'), $('interact'), $('interact-heroic'), $('loot-pop'), $('toast')];
    $('toast').dataset.maxw = 480;
    // Each one first where the page's rules put it; only if it would overlap something (or leave the screen) does it move,
    // to the nearest free place from there. (A mouse too: a card open over the middle.)
    function placeFloaters() {
      const box = app.getBoundingClientRect(), obs = obstacleRects(box), pad = 4;
      const hits = (q) => q.left - box.left < pad || q.top - box.top < pad || q.right - box.left > box.width - pad || q.bottom - box.top > box.height - pad ||
        obs.some((o) => Math.min(o.r, q.right - box.left) - Math.max(o.l, q.left - box.left) > -pad && Math.min(o.b, q.bottom - box.top) - Math.max(o.t, q.top - box.top) > -pad);
      for (const el of FLOATERS) {
        const shown = floatShown(el) && (el.id !== 'toast' || el.classList.contains('show')) && (el.id !== 'loot-pop' || el.childElementCount > 0);
        if (!shown || (el.id === 'finish-btn' && !touchMode)) continue;          // (with a mouse its pulse moves it: it keeps its place)
        el.style.cssText = '';
        if (touchMode && el.id === 'toast') el.style.maxWidth = Math.min(box.width - 12, +el.dataset.maxw) + 'px';
        const q = el.getBoundingClientRect();
        if (!hits(q)) { obs.push({ l: q.left - box.left, t: q.top - box.top, r: q.right - box.left, b: q.bottom - box.top }); continue; }
        placeFree(el, obs, box, q.bottom - box.top, (q.left + q.right) / 2 - box.left, el.id === 'toast' ? 200 : 120);
      }
    }
    let floatClock = 0;
    function updateFloaters(dt) { if ((floatClock -= dt) > 0) return; floatClock = 0.25; layoutVars(); placeFloaters(); }

    function updateHud(dt) {
      fpsFrames++; fpsTime += dt;
      if (fpsTime >= 0.5) { fps = Math.round(fpsFrames / fpsTime); fpsFrames = 0; fpsTime = 0; }
      hudTimer -= dt;
      if (hudTimer > 0) return;
      hudTimer = 0.1;
      stateText.textContent = player.state;
      stateDot.style.background = `var(--s-${player.state})`;
      speedText.textContent = player.getHorizontalSpeed().toFixed(1) + ' m/s';
      if (openName === 'settings' && PANELS.settings.tab === 'tune') {
        if (!fateShown || fateShown !== story.meter + ':' + gameLog.length) syncFateLab();
        const p = player.position;
        statRows.state.textContent = player.state;
        statRows.speed.textContent = player.getHorizontalSpeed().toFixed(1) + ' m/s';
        statRows.floor.textContent = player.onFloor ? 'yes' : 'no';
        statRows.dash.textContent = player.getDashCooldownLeft().toFixed(2) + ' s';
        statRows.pos.textContent = `${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`;
        statRows.fps.textContent = fps + ' fps';
        statRows.res.textContent = Math.round(PIXEL_STEPS[pixelLevel] / PIXEL_BASE * 100) + '% (adjusts itself)';
        statRows.draws.textContent = drawInfo.calls;
        statRows.tris.textContent = Math.round(drawInfo.triangles / 1000) + 'k';
      }
    }

    let perfTime = 0, perfFrames = 0, smoothFor = 0, holdUntil = 0;
    function adaptResolution(dt, t) {
      perfTime += dt; perfFrames++;
      if (perfTime < 2) return;
      const rate = perfFrames / perfTime;
      perfTime = 0; perfFrames = 0;
      if (document.hidden) return;
      const want = POWER[power].fps || 60;                  // (round 25: against the frame rate asked for)
      if (rate < want * 0.7 && pixelLevel < PIXEL_STEPS.length - 1) {
        pixelLevel++; smoothFor = 0; holdUntil = t + 20;
      } else if (rate > want * 0.93) {
        smoothFor += 2;
        if (smoothFor < 8 || pixelLevel === 0 || t < holdUntil) return;
        pixelLevel--; smoothFor = 0;
      } else { smoothFor = 0; return; }
      renderer.setPixelRatio(PIXEL_STEPS[pixelLevel]);
      resize();
    }
    const drawInfo = { calls: 0, triangles: 0 };

    // Round 14 (owner: "The Shardmother event in the sealed rift crashed for me"): an error in one frame
    // no longer stops the game: the frame is still drawn, and the error is shown once (so it can be
    // reported) and kept in the browser's console.
    const frameErrors = new Set();
    function questTick(dt) { questLog.tick(dt); }                 // (round 19: bounties come back)
    // Round 28: the item level a piece gets where you are: your level, kept inside the region's (or the dungeon's) levels;
    // `loot` adds a Heroic dungeon's bonus.
    function levelHere(loot = false) {
      const L = progress.level;
      if (den.active) {
        const D = DUNGEONS[den.id], [lo, hi] = (D && D.levels) || [L, L];
        return INV.clampIl(Math.max(lo, Math.min(hi, L)) + (loot && den.heroic ? INV.IL.heroic_bonus : 0));
      }
      const a = WD.areaAt(player.position.x, player.position.z);
      return INV.clampIl(a && a.levels ? Math.max(a.levels[0], Math.min(a.levels[1], L)) : Math.min(L, 6));
    }
    let gearFight = false, wornShown = -1;
    function updateGear() {
      if (mode !== 'play') return;
      inventory.stampIl = levelHere();
      // a fight over: everything you wear wears a little (a smith mends it)
      const fighting = playerCombat.inCombat();
      if (gearFight && !fighting && !playerCombat.dead) {
        const broke = inventory.wear(INV.DUR.fight);
        if (broke.length) { inventory.events.length = 0; afterInventory(); toast(`${broke.map((sl) => itemName(inventory.worn(sl))).join(' and ')} broke: a smith can mend it.`); }
      }
      gearFight = fighting;
      // the anvil by your portrait while something is badly worn
      const w = Math.floor(inventory.worst());
      if (w !== wornShown) {
        wornShown = w;
        const el = $('me-worn');
        el.hidden = w > INV.DUR.warn;
        el.classList.toggle('broken', w <= 0);
        el.title = w <= 0 ? 'Something you wear is broken: a smith mends it (Upgrade tab, Mend).' : `Your gear is worn (${w}%): a smith mends it.`;
      }
    }
    // ---------------------------------------------------------------- mounts (round 28)
    const MOUNT_ICON = '<svg class="mount-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20l2-6-3-2 3-5 4-3 2 2 4 1 3 3-2 2-3-1-1 3 2 6h-2l-2-5-3 1-1 4z"/></svg>';
    // Owner, 2026-12-01: "mounts use a few different ones, we need to think how to make it auto mount after running for a
    // few pases out of combat so yhat its not annoying". Bought at the toolseller's stables in any town (CD.mounts): run
    // for CD.mounts.auto_after seconds out of a fight and you are up on the one you chose; a fight, a dungeon, gathering,
    // building or talking puts you down again. Z gets on or off by hand (after getting off by hand it waits a few seconds
    // before it puts you up again). The mount is the creature's own model, at its scale, running under you.
    const MOUNT_DATA = CD.mounts || { auto_after: 2, kinds: [] };
    const ride = { on: false, k: 0, runFor: 0, hold: 0, vis: null };
    // the top of its back over the middle of its body (most of the body's own points there: spikes and a mane stick up past it)
    function saddleOf(v, scale) {
      const g = v.mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex;
      const bi = v.sp.joints.findIndex((j) => j.n === 'body'), body = v.sp.joints[bi];
      const bz = body ? body.p[2] : 0, ys = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (Math.abs(x) < 0.2 && Math.abs(z - bz) < 0.3 && (bi < 0 || si.getX(i) === bi)) ys.push(y);
      }
      ys.sort((a, b) => a - b);
      return (ys.length ? ys[Math.floor(ys.length * 0.75)] : (body ? body.p[1] + 0.3 : 0.9)) * scale;
    }
    // how far forward of its middle you sit (a little behind the shoulders)
    function seatOf(v, scale) { const f = v.sp.joints.find((j) => j.n === 'leg_fl'); return f ? -0.2 * f.p[2] * scale : 0; }
    function mountVis(id) {
      if (ride.vis && ride.vis.id === id) return ride.vis;
      if (ride.vis) scene.remove(ride.vis.v.root);
      const M = INV.mountOf(id);
      if (!M || !CREATURES.species[M.creature]) return (ride.vis = null);
      const v = buildCreature(M.creature);
      v.root.scale.setScalar(M.scale);
      v.mesh.castShadow = true;
      scene.add(v.root);
      return (ride.vis = { id, v, M, saddle: saddleOf(v, M.scale), seat: seatOf(v, M.scale), scale: M.scale, speed: M.speed || 1.5 });
    }
    function rideBlocked() {
      return mode !== 'play' || den.active || !!trial || playerCombat.dead || playerCombat.inCombat() || travelling || !!building || !!gathering || !playerActor.vis;
    }
    function mountUp() {
      if (ride.on || !inventory.mount || rideBlocked()) return false;
      if (!mountVis(inventory.mount)) return false;
      ride.on = true; ride.runFor = 0;
      ride.vis.v.root.visible = true;
      sound.equip('leather');
      return true;
    }
    function dismount(hold = 0) {
      ride.runFor = 0;
      if (hold) ride.hold = hold;
      if (!ride.on) return;
      ride.on = false;
      sound.equip('leather');
    }
    function toggleRide() {
      if (ride.on) { dismount(8); return; }
      if (!inventory.mount) { toast('You have no mount yet: the toolseller\'s stables in any town sell them, from level 20.'); return; }
      if (rideBlocked()) { toast(playerCombat.inCombat() ? 'Not in a fight.' : den.active ? 'Not in here.' : 'Not now.'); return; }
      ride.hold = 0; mountUp();
    }
    function updateRide(dt) {
      if (ride.on && (rideBlocked() || !inventory.mount || inventory.mount !== (ride.vis && ride.vis.id))) dismount();
      ride.hold = Math.max(0, ride.hold - dt);
      if (!ride.on) {
        const speed = player.getHorizontalSpeed(), running = speed > 3.2 && player.state !== S.STATE.AIR;
        ride.runFor = settings.autoRide !== false && inventory.mount && running && !ride.hold && !rideBlocked() ? ride.runFor + dt : 0;
        if (ride.runFor >= MOUNT_DATA.auto_after) mountUp();
      }
      ride.k += ((ride.on ? 1 : 0) - ride.k) * (1 - Math.exp(-12 * dt));
      if (!ride.on && ride.k < 0.02) { ride.k = 0; if (ride.vis) ride.vis.v.root.visible = false; }
      if (playerActor.anim) playerActor.anim.riding = ride.k;
    }
    // each frame, with you: the mount under you, running at your speed; you up in the saddle
    function placeRide(a, dt) {
      const R = ride.vis;
      if (!R) return;
      const r = a.vis.root.position, speed = player.getHorizontalSpeed();
      const fy = a.ch.facingYaw;
      R.v.root.position.set(r.x - Math.sin(fy) * R.seat, r.y, r.z - Math.cos(fy) * R.seat);     // (you sit a little behind its shoulders)
      R.v.visual.rotation.y = fy;
      R.v.root.visible = ride.k > 0.02;
      const state = speed > 4 ? 'run' : speed > 0.4 ? 'walk' : 'idle';
      poseCreature(R.v, state, cw.time, { speed: speed / R.scale, act: 0, hit: 0, seed: 3, deadFor: 0 });
      const lift = Math.max(0, R.saddle - (a.anim.hipsRestY || 0.95) + 0.06);
      const bob = speed > 0.5 ? 0.035 * Math.sin(cw.time * (5 + speed * 0.9)) : 0;
      r.y += ride.k * (lift + bob);
      a.anim.rideBob = bob;
      R.v.root.scale.setScalar(R.scale * (0.6 + 0.4 * ride.k));     // (it grows in under you as you get up)
    }

    // ================================================================ Round 33 (round 28's plan, the owner's yes; owner
    // 2026-12-05: "continue"): each region's chapter, a notice board in every town, events on the roads.

    // ---- region chapters: a short list a region (events.js), checked now and then; done, it pays once
    const chapterCtx = { stage: (q) => questLog.stage(q), flag: (f) => story.flags.has(f), stone: (id) => atlas.knowsStone(id) };
    const chapterOf = (area) => EVT.chapterOf(area);
    const chapterStatus = (c) => EVT.status(c, chapterCtx);
    let chapterClock = 0;
    function updateChapters(dt) {
      if ((chapterClock -= dt) > 0 || mode !== 'play') return;
      chapterClock = 2;
      for (const c of EVT.CHAPTERS) {
        if (story.flags.has('chapter:' + c.area) || !atlas.areas.has(c.area)) continue;
        if (chapterStatus(c).done) finishChapter(c);
      }
    }
    function finishChapter(c) {
      story.flags.add('chapter:' + c.area);
      const R = c.reward, got = [];
      const Cl = (CD.talents.classes || {})[inventory.cls] || null;
      const sets = Cl ? Cl.armour : ['leather'], weapons = Cl ? Cl.weapons.filter((w) => CD.items[w]) : ['sword'];
      const id = cw.random() < 0.4 && weapons.length ? weapons[Math.floor(cw.random() * weapons.length)] : sets[sets.length - 1] + '_' + CD.armour_slots[Math.floor(cw.random() * CD.armour_slots.length)];
      got.push(INV.carry(INV.gateRarity(INV.rollMod(id, R.gear, cw.random), R.level), { id, il: R.level }));
      inventory.stampIl = INV.clampIl(R.level);
      const kept = got.filter((x) => inventory.add(x, 1));
      inventory.coins += R.coins;
      if (!progress.atCap()) progress.gain(R.xp);
      inventory.events.length = 0;
      const el = $('quest-banner'), kick = el.querySelector('.qb-kicker');
      kick.textContent = 'Chapter complete';
      questBanner({ name: c.name });
      setTimeout(() => { kick.textContent = 'Quest complete'; }, 3600);
      sound.quest(true);
      lootPop({ items: kept, coins: R.coins }, `${c.name}: chapter complete`);
      toast(`${c.name}: chapter complete. +${R.coins} coins, +${R.xp} experience, and a piece of gear.`);
      logEvent('chapter', `${c.area}: done (+${R.coins} coins, +${R.xp} xp)`);
      afterInventory(); afterProgress(); saveGame();
    }
    // the chapters in the map's list: the region you are in, the one that fits your level, then how many are done
    function chapterRows() {
      const out = [], here = WD.areaAt(player.position.x, player.position.z), L = progress.level;
      const fit = EVT.CHAPTERS.filter((c) => L >= c.levels[0] && L <= c.levels[1]).sort((a, b) => b.levels[0] - a.levels[0])[0];
      for (const c of [here && chapterOf(here.id), fit].filter(Boolean)) if (!out.includes(c)) out.push(c);
      return out;
    }
    function renderChapters(list) {
      const rows = chapterRows();
      const doneN = EVT.CHAPTERS.filter((c) => story.flags.has('chapter:' + c.area)).length;
      const h = document.createElement('h3'); h.textContent = `Chapters · ${doneN} of ${EVT.CHAPTERS.length} done`; list.appendChild(h);
      for (const c of rows) {
        const st = chapterStatus(c), done = story.flags.has('chapter:' + c.area);
        const d = document.createElement('details'); d.className = 'wm-chapter' + (done ? ' done' : '');
        d.open = !done;
        d.innerHTML = `<summary><b>${c.name}</b><small>${done ? 'Chapter complete' : `${st.have} of ${st.of} done`} · levels ${c.levels.join('–')}</small></summary>` +
          `<ul>${st.rows.map((r) => `<li class="${r.done ? 'ok' : ''}"><span>${r.label}</span><em>${Math.min(r.have, r.need)} / ${r.need}${r.total > r.need ? ` <small>of ${r.total}</small>` : ''}</em></li>`).join('')}</ul>` +
          `<p class="wm-reward">${done ? 'Paid' : 'Pays'}: <span class="coin">${c.reward.coins}</span>, ${c.reward.xp} experience and a ${{ green: 'green', blue: 'blue', purple: 'Epic' }[c.reward.gear]} piece of gear, level ${c.reward.level}.</p>`;
        list.appendChild(d);
      }
    }

    // ---- notice boards: one in every town; G reads what its people ask
    const BOARDS = WD.W.boards || [];
    const boardBlocks = [];
    let boardGeo = null;
    if (frontier) for (const b of BOARDS) {
      if (!boardGeo) boardGeo = shapeGeo(BU.boardShape(7));
      const mesh = new THREE.Mesh(boardGeo, envMaterial);
      mesh.position.set(b.pos[0], world.groundY(b.pos[0], b.pos[2]), b.pos[2]);
      mesh.rotation.y = b.yaw;
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.name = 'board';
      scene.add(mesh);
      boardBlocks.push(world.addBlock({ pos: [b.pos[0], mesh.position.y + 1.2, b.pos[2]], size: [2.3, 2.4, 0.3], rot: [0, b.yaw * 180 / Math.PI, 0] }));
    }
    function boardNear(pos, reach = 2.7) {
      let best = null, bd = reach;
      for (const b of BOARDS) {
        const d = Math.hypot(b.pos[0] - pos.x, b.pos[2] - pos.z);
        if (d < bd) { best = b; bd = d; }
      }
      return best ? { board: best, d: bd } : null;
    }
    // what is posted: the town's people's quests, what you can take now first
    function boardRows(b) {
      const order = { ready: 0, offered: 1, active: 2, done: 4 };
      const out = [];
      let later = 0;
      for (const n of (WD.W.npcs || []).filter((x) => x.place === b.place && QUEST_GIVERS[x.id])) {
        for (const [qid, q] of Object.entries(CD.quests)) {
          if (q.giver !== n.id || q.repeat) continue;
          const st = questLog.stage(qid);
          if (st === 'offered' && !questLog.open(qid)) { if (!q.path || q.path === inventory.cls) later++; continue; }
          out.push({ qid, name: q.name, level: q.level || null, who: QUEST_GIVERS[n.id].name, gid: n.id, st, persuade: q.goal.kind === 'persuade' });
        }
      }
      out.sort((a, b2) => order[a.st] - order[b2.st] || (a.level || 0) - (b2.level || 0));
      return { rows: out, later };
    }
    function openBoard(b) {
      const { rows, later } = boardRows(b);
      dialogGiver = null;
      $('dialog-face').src = BOARD_FACE;
      $('dialog-name').textContent = `${b.name} notice board`;
      $('dialog-title').textContent = 'What the town’s people ask';
      voice.stop();
      const open = rows.filter((r) => r.st === 'offered').length;
      $('dialog-text').textContent = rows.length ? `${open ? `${open} notice${open === 1 ? '' : 's'} you can take on.` : 'Nothing new for you just now.'} Pick one to mark who posted it on your map.` +
        (later ? ` ${later} more go up later.` : '') : 'The board is bare for now.';
      dialogQuest.innerHTML = '';
      const ST = { offered: 'New', active: 'On it', ready: 'Done: go back', done: 'Done' };
      for (const r of rows) {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'board-row ' + r.st; btn.dataset.q = r.qid;
        btn.innerHTML = `<b>${r.name}</b><small>${r.who}${r.level ? ` · level ${r.level}` : ''}${r.persuade ? ' · talk someone round' : ''}</small><em>${ST[r.st]}</em>`;
        btn.disabled = r.st === 'done';
        btn.addEventListener('click', () => {
          track(r.st === 'offered' ? 'giver:' + r.gid : 'quest:' + r.qid);
          closeDialog();
          toast(`${r.st === 'offered' ? r.who : r.name}: marked on your map and the compass.`);
        });
        dialogQuest.appendChild(btn);
      }
      dialogActions.textContent = '';
      const close = document.createElement('button');
      close.type = 'button'; close.className = 'btn primary'; close.textContent = 'Close';
      close.addEventListener('click', closeDialog);
      dialogActions.appendChild(close);
      dialogEl.hidden = false;
      freeMouse();
      if (!touchMode) close.focus({ preventScroll: true });
    }
    // the board's face in the dialog: a little drawing of it
    const BOARD_FACE = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const g = c.getContext('2d');
      g.fillStyle = '#2a3a3a'; g.fillRect(0, 0, 96, 96);
      g.fillStyle = '#5a3a22'; g.fillRect(14, 20, 6, 70); g.fillRect(76, 20, 6, 70);
      g.fillStyle = '#9a6a3e'; g.fillRect(10, 22, 76, 46);
      g.fillStyle = '#7a4c2c'; g.beginPath(); g.moveTo(4, 24); g.lineTo(48, 6); g.lineTo(92, 24); g.closePath(); g.fill();
      for (const [x, y, w, h] of [[16, 28, 18, 16], [38, 26, 20, 22], [62, 30, 18, 14], [20, 48, 22, 14], [50, 50, 24, 14]]) {
        g.fillStyle = '#efe4c8'; g.fillRect(x, y, w, h); g.fillStyle = '#b02a22'; g.fillRect(x + w / 2 - 2, y + 1, 4, 4);
      }
      return c.toDataURL();
    })();

    // ---- road events: now and then on a road ahead of you
    const RE = EVT.RE;
    const roadEvents = new EVT.RoadEvents(() => cw.random());
    const BEAM_GEO = new THREE.CylinderGeometry(1.1, 1.6, 70, 12, 1, true);
    function roadCtx() {
      return {
        x: player.position.x, z: player.position.z, fx: Math.sin(player.facingYaw), fz: Math.cos(player.facingYaw),
        busy: mode !== 'play' || den.active || !!building || travelling || playerCombat.dead || playerCombat.inCombat() || !!roadEvent || !frontier || !!trial || !!(task && task.state !== 'wait'),
        area: (x, z) => { const a = WD.areaAt(x, z); return a && a.levels && EVT.chapterOf(a.id) ? a.id : null; },
        townNear: (x, z) => WD.PLACES.some((p) => (CITY(p) || p.kind === 'camp') && Math.hypot(p.pos[0] - x, p.pos[1] - z) < (p.r || 20) + RE.town_gap),
        ok: (x, z) => frontier.waterAt(x, z) === null && !frontier.deepSea(x, z) && !(WD.W.camps || []).some((c) => Math.hypot(c.pos[0] - x, c.pos[2] - z) < (c.r || 12) + 30),
      };
    }
    function updateRoadEvents(dt) {
      if (!RE) return;
      if (!roadEvent) { const ev = roadEvents.tick(dt, roadCtx()); if (ev) startRoadEvent(ev); return; }
      tickRoadEvent(dt);
    }
    function startRoadEvent(ev) {
      const K = RE.kinds[ev.kind], a = WD.AREAS.find((x) => x.id === ev.area);
      const L = INV.clampIl(a && a.levels ? Math.max(a.levels[0], Math.min(a.levels[1], progress.level)) : progress.level);
      const y = world.groundY(ev.x, ev.z), yaw = Math.atan2(ev.dx, ev.dz);
      const E = roadEvent = { kind: ev.kind, K, x: ev.x, z: ev.z, y, yaw, area: ev.area, level: L, foes: [], props: [], people: [], wave: 0, t: 0, engaged: false, state: 'live', endT: 0 };
      // a beam of light over it, seen from afar
      const beam = new THREE.Mesh(BEAM_GEO, new THREE.MeshBasicMaterial({ color: new THREE.Color(...K.beam), transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      beam.position.set(ev.x, y + 35, ev.z); beam.name = 'event-beam'; scene.add(beam); E.props.push(beam); E.beam = beam;
      const side = (k, r) => { const a2 = yaw + Math.PI / 2 + k; return [ev.x + Math.sin(a2) * r, ev.z + Math.cos(a2) * r]; };
      if (ev.kind === 'caravan') {
        const wagon = new THREE.Mesh(roadGeo('wagon'), envMaterial);
        wagon.position.set(ev.x, y, ev.z); wagon.rotation.y = yaw + 0.25; wagon.castShadow = true; wagon.name = 'event-wagon';
        scene.add(wagon); E.props.push(wagon);
        E.block = world.addBlock({ pos: [ev.x, y + 0.9, ev.z], size: [1.6, 1.8, 2.9], rot: [0, (yaw + 0.25) * 180 / Math.PI, 0] });
        const [mx, mz] = side(0, 2.2);
        E.people.push(eventPerson('event_merchant', 'human_male', [mx, world.groundY(mx, mz), mz], yaw + Math.PI / 2, { chest: 'cloth', boots: 'leather' }));
        const B = RE.bandits[ev.area], n = K.foes[0] + Math.floor(cw.random() * (K.foes[1] - K.foes[0] + 1));
        for (let k = 0; k < n; k++) {
          const [fx, fz] = side(k * 1.6 + 0.6, 4.2 + cw.random() * 1.5);
          const c = cw.spawn(B.ids[k % B.ids.length], [fx, world.groundY(fx, fz) + 0.05, fz], { yaw: Math.atan2(ev.x - fx, ev.z - fz), leash: 34, despawn: true, level: L });
          if (k === 0) C.makeElite(c);
          c.roadEvent = true; E.foes.push(c);
        }
      } else if (ev.kind === 'runner') {
        E.people.push(eventPerson('event_runner', cw.random() < 0.5 ? 'keth_female' : 'human_male', [ev.x, y, ev.z], yaw + Math.PI, { chest: 'leather', boots: 'leather' }));
        const runner = areaPeople.get('event_runner');
        if (runner) runner.ch.controller = runnerController(E);
        const kinds = RE.beasts[ev.area], pocket = E.pocket = { level: L, members: [], species: kinds[0], pos: [ev.x, y, ev.z], r: 8, packState: { alert: true, dart: null, dartUntil: 0 } };
        for (let k = 0; k < K.foes[0]; k++) {
          const sp = kinds[Math.floor(cw.random() * kinds.length)], back = 9 + k * 2.2;
          const bx = ev.x + Math.sin(yaw) * back + (k - 1) * 1.8, bz = ev.z + Math.cos(yaw) * back;
          const c = wilds.summon(pocket, sp, [bx, 0, bz], playerCombat);
          c.roadEvent = true; c.struck = true; E.foes.push(c);         // (they hunt you: no turning back at a leash, combat.js stays())
        }
        E.engaged = true;
      } else {
        const rift = makeRiftProp();
        rift.position.set(ev.x, y + 2.0, ev.z); rift.rotation.y = yaw;
        scene.add(rift); E.props.push(rift); E.rift = rift;
      }
      E.prevTrack = atlas.tracked;
      atlas.track('event:road');
      handleCombatEvents();
      renderTracker();
      toast(K.alert);
      sound.quest(false);
      logEvent('event', `${ev.kind} at ${Math.round(ev.x)}, ${Math.round(ev.z)} (${ev.area}, level ${L})`);
    }
    const roadGeos = {};
    const roadGeo = (k) => roadGeos[k] || (roadGeos[k] = shapeGeo(k === 'wagon' ? BU.wagonShape() : k === 'wagon_broken' ? BU.wagonShape(true) : k === 'wagon_bits' ? BU.wagonBits() : BU.boardShape(3)));
    function eventPerson(id, base, pos, yaw, wear) {
      if (areaPeople.has(id)) removePerson(id);
      addPerson({ id, role: 'event', place: null, base, skin: Math.floor(cw.random() * 3), wear, pos, yaw });
      return id;
    }
    // the runner: down the road towards you as fast as they can, then stops near you and waits
    function runnerController(E) {
      return {
        updateIntent: (ch) => {
          const p = player.position, dx = p.x - ch.position.x, dz = p.z - ch.position.z, d = Math.hypot(dx, dz);
          if (E.state !== 'live' || d < 5) { ch.setMoveInput(V.make(), false); if (d < 8) ch.setFaceDirection(V.make(dx, 0, dz)); return; }
          ch.setMoveInput(V.make(dx / d, 0, dz / d), true);
        },
      };
    }
    // what they say as you come by
    const EVENT_LINES = {
      o44_lissa: { always: ['He says it doesn\'t hurt. It hurts.', 'What were they? Did you see their eyes?', 'I hit one. I really hit one.', 'I keep listening for that humming.'] },     // (round 44)
      event_merchant: { live: ['Help! They\u2019re taking everything!', 'Bandits! Please, drive them off!', 'My wagon! Somebody help!'],
        won: ['Thank you, friend. Take what\u2019s in the chest.', 'I\u2019d have lost it all without you.', 'Safe roads to you. Safer than mine, I hope.'] },
      event_runner: { live: ['Beasts! Right behind me!', 'Help! I can\u2019t outrun them!', 'Run! No, wait, help me!'],
        won: ['I owe you my life.', 'I thought that was the end of me.', 'Gods, I need to sit down.'] },
    };
    function eventLine(id) {
      const E = roadEvent, L = EVENT_LINES[id];
      const set = E && L && (E.state === 'won' ? L.won : E.state === 'live' ? L.live : null) || (L && L.always);
      return set ? set[Math.floor(cw.random() * set.length)] : null;
    }
    // Round 38 (owner, 2026-12-08: "rift portals look bad glitchy"): the rift, drawn anew. The old one was three flat
    // circles in one plane (a dark disc, a glow, a ring): the disc and the glow fought over the same depth (the stripes)
    // and from the side it was a sliver. Now a tear in the air that always faces you (sprites: a dark heart, two violet
    // swirls turning against each other in it, a bright jagged edge, a soft glow), shards of dark crystal turning round it
    // (real 3D, so it reads from any side) and motes drawn into it. Nothing in it writes depth, so nothing flickers; with
    // the camera right at it, it fades (it would fill the screen). rift.userData.tick(dt) each frame.
    let riftTex = null;
    function riftTextures() {
      if (riftTex) return riftTex;
      // the tear's outline: a tall lens with jagged sides (the same points for the heart and its edge)
      const W = 128, H = 256, pts = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24, y = 8 + t * (H - 16), w = Math.sin(t * Math.PI) ** 0.8 * (W / 2 - 14);
        const j = k % 2 ? 1 : 0.72 + 0.16 * ((k * 7) % 3);
        pts.push([W / 2 + w * j, y]);
      }
      for (let k = 24; k >= 0; k--) {
        const t = k / 24, y = 8 + t * (H - 16), w = Math.sin(t * Math.PI) ** 0.8 * (W / 2 - 14);
        const j = k % 2 ? 0.74 + 0.14 * ((k * 5) % 3) : 1;
        pts.push([W / 2 - w * j, y]);
      }
      const lens = (g) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
      const canvas = (draw) => { const c = document.createElement('canvas'); c.width = W; c.height = H; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
      const heart = canvas((g) => {               // the dark inside: near black-violet in the middle, lighter at the edge
        const gr = g.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, H / 2);
        gr.addColorStop(0, 'rgba(10,2,22,1)'); gr.addColorStop(0.55, 'rgba(34,8,64,0.96)'); gr.addColorStop(1, 'rgba(70,24,120,0.9)');
        g.fillStyle = gr; lens(g); g.fill();
      });
      const edge = canvas((g) => {                // the bright rim: a wide soft glow, then a thin white-hot line
        g.lineJoin = 'round';
        g.shadowColor = 'rgba(255,255,255,1)'; g.shadowBlur = 14;
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 9; lens(g); g.stroke();
        g.shadowBlur = 4; g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 3; lens(g); g.stroke();
      });
      riftTex = { heart, edge };
      return riftTex;
    }
    const riftMat = (map, color, add, opacity) => new THREE.SpriteMaterial({ map, color: srgb(color), transparent: true, opacity, depthWrite: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false });
    function makeRiftProp() {
      const g = new THREE.Group(); g.name = 'event-rift';
      const T = riftTextures(), TW = 1.9, TH = 3.6;           // the tear, 1.9 m by 3.6 m
      const glow = glowSprite([0.62, 0.32, 1.0], 6.2);
      glow.material.opacity = 0.42; glow.renderOrder = 1;
      const heart = new THREE.Sprite(riftMat(T.heart, [1, 1, 1], false, 0.97));
      heart.scale.set(TW, TH, 1); heart.renderOrder = 2;
      const swirlA = new THREE.Sprite(riftMat(swirlTexture(), [0.72, 0.42, 1.0], true, 0.75));
      swirlA.scale.set(TW * 0.86, TW * 0.86, 1); swirlA.renderOrder = 3;
      const swirlB = new THREE.Sprite(riftMat(swirlTexture(), [0.95, 0.7, 1.0], true, 0.45));
      swirlB.scale.set(TW * 0.5, TW * 0.5, 1); swirlB.renderOrder = 3;
      const edge = new THREE.Sprite(riftMat(T.edge, [0.86, 0.66, 1.0], true, 0.95));
      edge.scale.set(TW * 1.06, TH * 1.03, 1); edge.renderOrder = 4;
      // shards of dark crystal on a tilted ring round it
      const shardMat = new THREE.MeshLambertMaterial({ color: srgb([0.18, 0.08, 0.3]), emissive: srgb([0.3, 0.1, 0.5]) });
      const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
      const shards = [];
      for (let k = 0; k < 7; k++) {
        const m = new THREE.Mesh(shardGeo, shardMat);
        m.scale.set(0.7, 1.9 + (k % 3) * 0.5, 0.7);
        m.userData = { a: (k / 7) * Math.PI * 2, r: 1.35 + (k % 2) * 0.35, y: (k % 3 - 1) * 0.9, sp: 0.35 + (k % 3) * 0.12 };
        shards.push(m); g.add(m);
      }
      // motes drawn into the heart from all round
      const n = 26, seeds = [];
      for (let i = 0; i < n; i++) seeds.push({ th: Math.random() * 6.283, ph: Math.acos(2 * Math.random() - 1), r: 0.4 + Math.random() * 1.6, sp: 0.5 + Math.random() * 0.6 });
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const motes = new THREE.Points(pg, new THREE.PointsMaterial({ map: dotTexture(), color: srgb([0.85, 0.66, 1.0]), size: 0.16, transparent: true,
        opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      motes.frustumCulled = false; motes.renderOrder = 5;
      g.add(glow, heart, swirlA, swirlB, edge, motes);
      const looks = [[glow, 0.42], [heart, 0.97], [swirlA, 0.75], [swirlB, 0.45], [edge, 0.95], [motes, 0.9]];
      const wp = new THREE.Vector3(), ws = new THREE.Vector3();
      let t = Math.random() * 10;
      g.userData.tick = (dt) => {
        if (!g.visible || !g.parent) return;
        t += dt;
        swirlA.material.rotation -= dt * 1.1;
        swirlB.material.rotation += dt * 1.7;
        const pulse = 1 + 0.05 * Math.sin(t * 2.6);
        edge.scale.set(TW * 1.06 * pulse, TH * 1.03 * (1 + 0.02 * Math.sin(t * 3.4)), 1);
        glow.scale.setScalar(6.2 * (1 + 0.08 * Math.sin(t * 1.7)));
        for (const m of shards) {
          const u = m.userData, a = u.a + t * u.sp;
          m.position.set(Math.cos(a) * u.r, u.y + 0.25 * Math.sin(t * 1.3 + u.a), Math.sin(a) * u.r * 0.55);
          m.rotation.set(0.3 * Math.sin(t + u.a), a * 2, 0.25);
        }
        const arr = pg.attributes.position.array;
        seeds.forEach((s, i) => {
          s.r -= dt * s.sp;
          if (s.r < 0.12) { s.r = 1.6 + Math.random() * 0.5; s.th = Math.random() * 6.283; s.ph = Math.acos(2 * Math.random() - 1); }
          s.th += dt * (0.8 + 0.6 / (s.r + 0.3));
          arr[i * 3] = Math.sin(s.ph) * Math.cos(s.th) * s.r * 0.7; arr[i * 3 + 1] = Math.cos(s.ph) * s.r * 1.2; arr[i * 3 + 2] = Math.sin(s.ph) * Math.sin(s.th) * s.r * 0.7;
        });
        pg.attributes.position.needsUpdate = true;
        // the camera close by: fade (the tear would fill the screen)
        g.getWorldPosition(wp); g.getWorldScale(ws);
        const k = Math.max(0, Math.min(1, (camera.position.distanceTo(wp) - 1.6 * ws.x) / (2.4 * ws.x)));
        for (const [o, op] of looks) o.material.opacity = op * k;
        for (const m of shards) m.visible = k > 0.05;
      };
      g.userData.tick(0);
      return g;
    }
    function tickRoadEvent(dt) {
      const E = roadEvent, p = player.position, d = Math.hypot(p.x - E.x, p.z - E.z);
      E.t += dt;
      if (E.rift) E.rift.userData.tick(dt);                  // (round 38: the new rift)
      // the beam: seen from afar, faint close by (it would fill the screen)
      if (E.beam) E.beam.material.opacity = E.state === 'live' ? (0.16 + 0.08 * Math.sin(E.t * 2)) * Math.min(1, Math.max(0.12, (d - 12) / 45)) : Math.max(0, E.beam.material.opacity - dt * 0.05);
      if (E.rift && E.riftClose) {                      // won: the rift shrinks shut
        const k = Math.max(0, E.rift.scale.x - dt * 0.6);
        E.rift.scale.setScalar(k); E.rift.visible = k > 0.02;
      }
      if (E.state !== 'live') {
        // gone once you have walked on (or a good while after)
        if (((E.endT -= dt) <= 0 && d > 45) || E.endT < -120 || d > 120) endRoadEvent();
        return;
      }
      // the beasts' home is where the pack is (wildlife.js turns a beast back past its leash from home): they hunt you down
      if (E.pocket) {
        let n = 0, sx = 0, sz = 0;
        for (const c of E.foes) if (c.wild && !c.dead && cw.combatants.indexOf(c) >= 0) { sx += c.ch.position.x; sz += c.ch.position.z; n++; }
        if (n) { E.pocket.pos[0] = sx / n; E.pocket.pos[2] = sz / n; }
      }
      // the tracker's count
      const downN = E.foes.filter((c) => c.dead || cw.combatants.indexOf(c) < 0).length;
      if (downN !== E.downN) { E.downN = downN; renderTracker(); }
      // the foes wake when you come near (a caravan's bandits), or when you hit one
      if (d < 30 || E.foes.some((c) => c.health < c.maxHealth)) E.engaged = true;
      if (E.kind === 'caravan' && E.engaged) for (const c of E.foes) if (!c.dead && c.state !== 'hostile') cw.becomeHostile(c, playerCombat);
      // the rift: two waves when you come near
      if (E.kind === 'rift' && E.wave === 0 && d < 32) riftWave(E, 1);
      const alive = E.foes.filter((c) => !c.dead && cw.combatants.indexOf(c) >= 0);
      if (E.kind === 'rift' && E.wave === 1 && !alive.length) { riftWave(E, 2); return; }
      if ((E.kind !== 'rift' || E.wave >= (E.K.waves || 1)) && E.foes.length && !alive.length) { winRoadEvent(); return; }
      if (d > RE.away || (!E.engaged && E.t > RE.last)) loseRoadEvent();
    }
    function riftWave(E, n) {
      E.wave = n; E.engaged = true;
      const K = E.K, L = E.level;
      if (n === 1) {
        const pocket = E.pocket = { level: L, members: [], species: K.beast, pos: [E.x, E.y, E.z], r: 8, packState: { alert: true, dart: null, dartUntil: 0 } };
        for (let k = 0; k < K.foes[0]; k++) {
          const a = E.yaw + (k / K.foes[0]) * Math.PI * 2, x = E.x + Math.sin(a) * 2.5, z = E.z + Math.cos(a) * 2.5;
          const c = wilds.summon(pocket, K.beast, [x, 0, z], playerCombat);
          c.roadEvent = true; c.struck = true; E.foes.push(c);
        }
        toast('Void hounds pour out of the rift!');
      } else {
        K.wave2.forEach((id, k) => {
          const a = E.yaw + (k / K.wave2.length) * Math.PI * 2 + 0.5, x = E.x + Math.sin(a) * 2.2, z = E.z + Math.cos(a) * 2.2;
          const c = cw.spawn(id, [x, world.groundY(x, z) + 0.05, z], { yaw: a, leash: 40, despawn: true, level: E.level, hostileTo: playerCombat });
          if (k === K.wave2.length - 1) C.makeElite(c);
          c.roadEvent = true; c.struck = true; E.foes.push(c);
        });
        toast('Riftsworn step through the rift!');
      }
      handleCombatEvents();
    }
    function winRoadEvent() {
      const E = roadEvent, P = RE.pay, L = E.level;
      E.state = 'won'; E.endT = 40;
      const coins = P.coins_base + P.coins_per_level * L, xp = Math.max(5, Math.round(PG.xp_to_next[Math.min(59, L) - 1] * P.xp / 5) * 5);
      inventory.coins += coins;
      if (!progress.atCap()) { progress.gain(xp); floatText(player.position, `+${xp} XP`, 'xp', 2.5); }
      const at = V.make(E.x + Math.sin(E.yaw + Math.PI / 2) * -2.6, E.y, E.z + Math.cos(E.yaw + Math.PI / 2) * -2.6);
      pickups.addChest(at, E.yaw + Math.PI, INV.rollLoot('road_event', cw.random, { cls: inventory.cls, il: L, level: L }));
      sound.coin(); sound.quest(true);
      toast(`${E.K.done} (+${coins} coins, +${xp} experience)`);
      lootPop({ items: [], coins }, E.K.name);
      if (E.rift) E.riftClose = true;
      story.flags.add('road_events_won');
      roadEvents.won = (roadEvents.won || 0) + 1;
      if (atlas.tracked === 'event:road') { atlas.track(E.prevTrack || null); renderTracker(); }
      logEvent('event', `${E.kind}: won (+${coins} coins, +${xp} xp)`);
      afterInventory(); afterProgress(); saveGame();
    }
    function loseRoadEvent() {
      const E = roadEvent;
      E.state = 'lost'; E.endT = 2;
      if (Math.hypot(player.position.x - E.x, player.position.z - E.z) < 150) toast(E.K.failed);
      for (const c of E.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0 && c.state !== 'hostile') cw.remove(c);
      if (atlas.tracked === 'event:road') { atlas.track(E.prevTrack || null); renderTracker(); }
      logEvent('event', `${E.kind}: lost`);
    }
    function endRoadEvent() {
      const E = roadEvent;
      if (!E) return;
      for (const o of E.props) { scene.remove(o); o.traverse((x) => { if (x.isMesh && x.geometry !== BEAM_GEO && x.geometry !== roadGeos.wagon) x.geometry.dispose(); }); }
      if (E.beam) E.beam.material.dispose();
      if (E.block) world.removeBlock(E.block);
      for (const id of E.people) removePerson(id);
      for (const c of E.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0 && c.state !== 'hostile') cw.remove(c);
      if (atlas.tracked === 'event:road') atlas.track(E.prevTrack || null);
      roadEvent = null;
      renderTracker();
    }


    // ---- Round 36 (round 28's plan; owner 2026-12-06: "continue"): Rift Trials and the new kinds of quest (trials.js)
    // A rift gate stands by the notice board in Millford, Tidemark and Brightwater: a stone arch with the rift inside. G:
    // a ticket (coins, by your level) takes you to the trial's stone floor out in the rift (far off the land, like the
    // dungeons): five waves, then the Gatebreaker, against the clock; then a chest, and the arch's twin takes you back.
    const RTD = TR.RT, TKD = TR.TK;
    const GATES = (WD.W.rift_gates || []);
    // (trial: {run, level, gate, foes, t, endT}; trialStats: kept in the save)
    let trialGround = null;               // {group, blocks, exit, rift}
    const trialAt = (x, z, y = 0) => V.make(RTD.origin[0] + x, RTD.origin[1] + y, RTD.origin[2] + z);
    const trialLevel = () => INV.clampIl(progress.level);
    // the gates in the towns
    const gateParts = [];
    if (frontier && RTD) for (const g of GATES) {
      const grp = new THREE.Group(); grp.name = 'rift-gate';
      const arch = shapeOf('arch');
      const m = new THREE.Mesh(arch.geo, envMaterial);
      m.castShadow = true; grp.add(m);
      const rift = makeRiftProp();
      rift.position.set(0, Math.max(1.5, arch.top * 0.42), 0); rift.scale.setScalar(Math.min(1, arch.top * 0.26));
      grp.add(rift);
      grp.userData.rift = rift;
      grp.position.set(g.pos[0], world.groundY(g.pos[0], g.pos[2]), g.pos[2]);
      grp.rotation.y = g.yaw;
      scene.add(grp);
      gateParts.push(grp);
      // the arch's two feet (you walk up to the rift between them)
      const sx = Math.cos(g.yaw), sz = -Math.sin(g.yaw), half = Math.max(1.4, arch.reach * 0.55);
      for (const k of [-1, 1]) world.addBlock({ pos: [g.pos[0] + sx * half * k, grp.position.y + 1.5, g.pos[2] + sz * half * k], size: [0.7, 3, 0.7], rot: [0, g.yaw * 180 / Math.PI, 0] });
    }
    // (round 38) the gates' rifts turn while you are near
    function updateGateRifts(dt) {
      for (const g of gateParts) g.userData.rift.visible = !intro;          // (round 41: no rift in a town before the intro shows one)
      if (trialLook) return;
      for (const g of gateParts) if (Math.hypot(g.position.x - player.position.x, g.position.z - player.position.z) < 90) g.userData.rift.userData.tick(dt);
    }
    function gateNear(pos, reach = 3.4) {
      let best = null, bd = reach;
      for (const g of GATES) {
        const d = Math.hypot(g.pos[0] - pos.x, g.pos[2] - pos.z);
        if (d < bd) { best = g; bd = d; }
      }
      return best ? { gate: best, d: bd } : null;
    }
    const RIFT_FACE = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const g = c.getContext('2d');
      g.fillStyle = '#1a0e2a'; g.fillRect(0, 0, 96, 96);
      const rg = g.createRadialGradient(48, 50, 4, 48, 50, 40);
      rg.addColorStop(0, '#f0e2ff'); rg.addColorStop(0.35, '#9a5cff'); rg.addColorStop(0.75, '#3a1460'); rg.addColorStop(1, 'rgba(26,14,42,0)');
      g.fillStyle = rg; g.beginPath(); g.ellipse(48, 50, 30, 38, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#c89cff'; g.lineWidth = 3; g.beginPath(); g.ellipse(48, 50, 30, 38, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#6a6258'; g.fillRect(8, 10, 12, 82); g.fillRect(76, 10, 12, 82); g.fillRect(6, 6, 84, 10);
      return c.toDataURL();
    })();
    function openGate(g) {
      if (!unlocked('trial')) { notYet('trial'); return; }          // (round 39)
      const L = trialLevel(), price = TR.ticket(L), pay = TR.payOf(L, RTD.time), fast = TR.payOf(L, 0);
      dialogGiver = null;
      $('dialog-face').src = RIFT_FACE;
      $('dialog-name').textContent = 'Rift Trial';
      $('dialog-title').textContent = `${g.name}'s rift gate`;
      voice.stop();
      $('dialog-text').textContent = `Five waves out of the rift, then the Gatebreaker, at your level (${L}), within ${TR.clock(RTD.time)}. ` +
        `Win and it pays ${pay.coins} coins, experience and a chest with ${pay.pieces} pieces of gear; under ${TR.clock(RTD.par)}, ${fast.coins} coins, more experience and ${fast.pieces} pieces, blue at the least. ` +
        'Fall, run out of time or step out, and the ticket is spent.';
      dialogQuest.innerHTML = trialStats.tried ? `<small>Your trials: ${trialStats.won} won of ${trialStats.tried}${trialStats.best ? ` · best ${TR.clock(trialStats.best)}` : ''}</small>` : '';
      dialogActions.textContent = '';
      const go = document.createElement('button');
      go.type = 'button'; go.className = 'btn primary'; go.id = 'gate-go';
      const can = inventory.coins >= price;
      go.innerHTML = can ? `Buy a ticket and step through <span class="coin">${price}</span>` : `Not enough coins <span class="coin">${price}</span>`;
      go.disabled = !can;
      go.addEventListener('click', () => { closeDialog(); startTrial(g); });
      const no = document.createElement('button');
      no.type = 'button'; no.className = 'btn'; no.textContent = 'Not now';
      no.addEventListener('click', closeDialog);
      dialogActions.append(go, no);
      dialogEl.hidden = false;
      freeMouse();
      if (!touchMode) (can ? go : no).focus({ preventScroll: true });
    }
    // the trial's floor: a round of dark stone over the void, a ring of pillars and braziers, the rift at the far side,
    // and the way back (a portal) behind where you arrive
    function buildTrialGround() {
      if (trialGround) return trialGround;
      const group = new THREE.Group(), R = RTD.r, N = 40;
      group.position.set(RTD.origin[0], RTD.origin[1], RTD.origin[2]);
      const pos = [], cols = [];
      const tri = (a, b, c, col) => { pos.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) cols.push(...col); };
      const shade = (k, base) => base.map((v) => Math.round(Math.min(1, v * k) * 255));
      // the floor: rings of flagstones, a vein of violet towards the rift
      const rings = [0, 6, 11.5, 16.5, R, R + 1.2];
      for (let r = 0; r + 1 < rings.length; r++) {
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, r0 = rings[r], r1 = rings[r + 1];
          const p = (rr, a) => [Math.sin(a) * rr, r === rings.length - 2 ? -0.05 : 0, Math.cos(a) * rr];
          const vein = Math.abs(((a0 + 0.08) % (Math.PI * 2)) - Math.PI) < 0.18 && r < 4;
          const base = r === rings.length - 2 ? [0.24, 0.22, 0.27] : vein ? [0.34, 0.24, 0.44] : [0.29, 0.27, 0.32];
          const k = 0.82 + 0.3 * cellNoise(i * 3 + r, r * 7 + i);
          if (r0 === 0) tri([0, 0, 0], p(r1, a0), p(r1, a1), shade(k, base));
          else { tri(p(r0, a0), p(r1, a0), p(r1, a1), shade(k, base)); tri(p(r0, a0), p(r1, a1), p(r0, a1), shade(k * 0.96, base)); }
        }
      }
      // the island's rock under it, narrowing into the void
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, r0 = R + 1.2, r1 = R * 0.45;
        const top = (a) => [Math.sin(a) * r0, -0.05, Math.cos(a) * r0], bot = (a) => [Math.sin(a) * r1, -14, Math.cos(a) * r1];
        const k = 0.7 + 0.3 * cellNoise(i, 99);
        tri(top(a0), bot(a1), bot(a0), shade(k, [0.22, 0.18, 0.26])); tri(top(a0), top(a1), bot(a1), shade(k, [0.24, 0.2, 0.28]));
      }
      const floor = new THREE.Mesh(facetGeometry(new Float32Array(pos), Uint8Array.from(cols), new Uint8Array(pos.length / 9)), envMaterial);
      floor.receiveShadow = true;
      group.add(floor);
      // pillars, braziers and glyph stones on the rim (and a few fallen)
      const place = (id, a, r, s = 1, yaw = null, mat = null) => {
        const sh = shapeOf(id), m = new THREE.Mesh(sh.geo, mat || materialOf(id, sh.tpl));
        m.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); m.rotation.y = yaw === null ? a + Math.PI : yaw; m.scale.setScalar(s);
        m.castShadow = true; group.add(m); return m;
      };
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
        if (Math.abs(a - Math.PI) < 0.3) continue;                        // (the rift's side is open)
        place(k % 4 === 1 ? 'column_broken' : 'column', a, R - 0.6, 1.15);
      }
      for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.2, -Math.PI * 0.2]) {
        place('brazier', a, R - 3.2, 1.1);
        const f = place('flame', a, R - 3.2, 1.4, 0, fireMaterial); f.position.y = 1.1;
        const glow = glowSprite([1.0, 0.55, 0.9], 3.2); glow.position.set(Math.sin(a) * (R - 3.2), 1.9, Math.cos(a) * (R - 3.2)); group.add(glow);
      }
      for (const a of [0.75, -0.75, 2.4, -2.4]) place('glyph', a, R - 1.8, 1.2, null, glyphMaterial);
      // the rift: big, at the far side, turning
      const rift = makeRiftProp();
      rift.scale.setScalar(2.6); rift.position.set(RTD.rift[0], 5.2, RTD.rift[1]);
      group.add(rift);
      const riftGlow = glowSprite([0.72, 0.42, 1.0], 16); riftGlow.position.set(RTD.rift[0], 5.2, RTD.rift[1] + 0.4); riftGlow.material.opacity = 0.5; group.add(riftGlow);
      // the way back: a warm portal behind where you arrive
      const ex = RTD.exit;
      makePortal(PORTAL_COLORS.out, 1.15, [ex[0], 1.5, ex[1]], 0, group, [RTD.origin[0] + ex[0], RTD.origin[1] + 1.5, RTD.origin[2] + ex[1]], 0.6);
      // the stone underfoot (off the land there is no ground: a slab whose top is the floor) and a wall round the rim (you,
      // and what comes out of the rift, stay on the stone)
      const blocks = [world.addBlock({ pos: [RTD.origin[0], RTD.origin[1] - 0.5, RTD.origin[2]], size: [2 * R + 4, 1, 2 * R + 4], rot: [0, 0, 0] })];
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, w = 2 * (R + 0.6) * Math.tan(Math.PI / 24) + 0.4;
        blocks.push(world.addBlock({ pos: [RTD.origin[0] + Math.sin(a) * (R + 1.1), 3, RTD.origin[2] + Math.cos(a) * (R + 1.1)], size: [w, 6, 1], rot: [0, a * 180 / Math.PI, 0] }));
      }
      trialGround = { group, blocks, rift };
      return trialGround;
    }
    let trialLook = false;
    function setTrialLook(on) {
      if (on === trialLook) return;
      trialLook = on;
      sky.visible = !on;
      if (backdropMesh) backdropMesh.visible = !on;
      for (const w of waterMeshes) w.visible = !on;
      flies.visible = !on;
      landPortals.visible = !on;
      for (const g of gateParts) g.visible = !on;
      if (on) {
        const G = buildTrialGround();
        scene.fog.color.setRGB(0.1, 0.05, 0.16); scene.fog.near = 34; scene.fog.far = 110;
        scene.background = new THREE.Color(0.08, 0.04, 0.13);
        hemi.color.copy(srgb([0.62, 0.5, 0.86])); hemi.groundColor.copy(srgb([0.2, 0.12, 0.3])); hemi.intensity = 0.8;
        scene.add(G.group, torch, fireLight);
        torch.intensity = 1.5; fireLight.intensity = 2.2;
        torch.color.copy(srgb([0.9, 0.78, 1.0])); fireLight.color.copy(srgb([0.82, 0.46, 1.0]));
        fireLight.position.set(RTD.origin[0] + RTD.rift[0], 5, RTD.origin[2] + RTD.rift[1] + 2);
        motes.material.color.copy(srgb([0.85, 0.7, 1.0])); motes.material.opacity = 0.4;
        camera.far = 130;
      } else {
        if (trialGround) scene.remove(trialGround.group);
        scene.fog.color.copy(FOG_LAND.color); scene.fog.near = FOG_LAND.near; scene.fog.far = FOG_LAND.far;
        scene.background = null;
        hemi.color.copy(HEMI_LAND.sky); hemi.groundColor.copy(HEMI_LAND.ground); hemi.intensity = HEMI_LAND.intensity;
        scene.remove(torch, fireLight);
        motes.material.color.copy(srgb([1.0, 0.93, 0.72])); motes.material.opacity = 0.6;
        camera.far = 1600;
      }
      camera.updateProjectionMatrix();
    }
    function gateFront(g) { return { x: g.pos[0] + Math.sin(g.yaw) * 3.2, z: g.pos[2] + Math.cos(g.yaw) * 3.2, yaw: g.yaw + Math.PI }; }
    function startTrial(g, free = false) {
      if (!RTD || trial || den.active || travelling) return false;
      const L = trialLevel(), price = free ? 0 : TR.ticket(L);
      if (inventory.coins < price) { toast(`A ticket costs ${price} coins: you have ${inventory.coins}.`); return false; }
      inventory.coins -= price;
      if (ride.on) dismount();
      if (roadEvent) endRoadEvent();
      if (task) endTask(false);
      trialStats.tried++;
      const lines = RTD.lines;
      return travel('The Rift Trial', lines[trialStats.tried % lines.length], () => {
        buildTrialGround();
        setTrialLook(true);
        trial = { run: new TR.TrialRun(L), level: L, gate: g, foes: [], t: 0, endT: 0, seen: -1 };
        const a = trialAt(RTD.arrive[0], RTD.arrive[1], 0.1);
        cw.respawnPoint = V.copy(a);
        teleport([a.x, a.y, a.z], RTD.arrive_yaw);
        handleCombatEvents();
        logEvent('trial', `start at ${g.name}, level ${L}${free ? ' (Lab: free)' : `, ticket ${price}`}`);
        setTimeout(() => toast(`The Rift Trial, level ${L}: five waves and the Gatebreaker in ${TR.clock(RTD.time)}. The rift opens in ${RTD.countdown} seconds.`), 1300);
        afterInventory();
      }, PORTAL_COLORS.raid);
    }
    // the foes of a wave, out of the rift and round the rim on its side
    function spawnTrialWave(i) {
      const E = trial, L = E.level, list = TR.waveFoes(i);
      const pockets = {};
      list.forEach((f, k) => {
        const spread = (k - (list.length - 1) / 2) * 0.32, a = Math.PI + spread;            // (the rift's side)
        const r = 12 + (k % 2) * 3.5, x = RTD.origin[0] + Math.sin(a) * r, z = RTD.origin[2] + Math.cos(a) * r;
        let c;
        if (f.beast) {
          const pk = pockets[f.beast] || (pockets[f.beast] = { level: L, members: [], species: f.beast, pos: [RTD.origin[0], 0, RTD.origin[2]], r: RTD.r + 4, packState: { alert: true, dart: null, dartUntil: 0 } });
          c = wilds.summon(pk, f.beast, [x, 0, z], playerCombat);
        } else c = cw.spawn(f.enemy, [x, 0.05, z], { yaw: 0, leash: 60, despawn: true, level: L, hostileTo: playerCombat });
        if (f.boss) C.makeChief(c, RTD.boss);
        else if (f.elite) C.makeElite(c);
        c.struck = true; c.trial = true;
        E.foes.push(c);
      });
      handleCombatEvents();
    }
    function trialAlive() { return trial ? trial.foes.filter((c) => !c.dead && cw.combatants.indexOf(c) >= 0).length : 0; }
    function updateTrial(dt) {
      if (!trial) return;
      const E = trial;
      E.t += dt;
      if (trialGround) trialGround.rift.userData.tick(dt);
      torch.position.set(player.position.x, player.position.y + 2.7, player.position.z);
      if (travelling) return;
      E.run.tick(dt, trialAlive(), playerCombat.dead);
      for (const ev of E.run.events) {
        if (ev.what === 'wave') {
          spawnTrialWave(ev.wave);
          if (ev.boss) { toast(`${RTD.boss.name} steps out of the rift!`); sound.shout(player.position); }
          else toast(`Wave ${ev.wave + 1} of ${E.run.waves}: ${ev.name}.`);
          sound.portal(true);
        } else if (ev.what === 'break') {
          const heal = Math.round(playerCombat.maxHealth * (ev.heal || 0));
          if (heal > 0 && !playerCombat.dead) { playerCombat.health = Math.min(playerCombat.maxHealth, playerCombat.health + heal); floatText(player.position, `+${heal}`, 'heal', 2.2); }
          toast(`Wave ${ev.wave} cleared. The rift stirs again in ${RTD.break} seconds.`);
          E.foes = E.foes.filter((c) => !c.dead && cw.combatants.indexOf(c) >= 0);
        } else if (ev.what === 'won') winTrial(ev.used);
        else if (ev.what === 'failed') {
          for (const c of E.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0) cw.remove(c);
          E.foes = [];
          if (ev.why === 'time') { toast('The rift closes: out of time. The arch behind you leads back.'); E.endT = 6; }
          logEvent('trial', `failed (${ev.why}) at wave ${E.run.wave + 1}`);
          saveGame();
        }
      }
      E.run.events.length = 0;
      // out of time: back after a moment; won: walk into the portal (or G there)
      if (E.run.state === 'failed' && E.run.why === 'time' && (E.endT -= dt) <= 0) { leaveTrial(); return; }
      const ex = trialAt(RTD.exit[0], RTD.exit[1]);
      if (E.run.over && !playerCombat.dead && Math.hypot(player.position.x - ex.x, player.position.z - ex.z) < 1.3) leaveTrial();
    }
    function winTrial(used) {
      const E = trial, L = E.level, P = TR.payOf(L, used);
      const xp = Math.max(5, Math.round(PG.xp_to_next[Math.min(59, L) - 1] * P.xp / 5) * 5);
      inventory.coins += P.coins;
      if (!progress.atCap()) { progress.gain(xp); floatText(player.position, `+${xp} XP`, 'xp', 2.5); }
      const opts = { cls: inventory.cls, il: INV.clampIl(L + 1), level: L, floor: P.floor };
      const got = INV.rollLoot(RTD.table, cw.random, opts);
      if (P.fast) got.items.push(...INV.rollLoot(RTD.table, cw.random, opts).items.filter((x) => { const it = CD.items[INV.idOf(x)]; return it && (it.kind === 'armour' || it.kind === 'weapon'); }).slice(0, 1));
      const chest = pickups.addChest(trialAt(0, 0), Math.PI, got);
      chest.trial = true;
      trialStats.won++;
      if (!trialStats.best || used < trialStats.best) trialStats.best = Math.round(used);
      story.flags.add('trial_won');
      sound.coin(); sound.quest(true);
      toast(`Trial won in ${TR.clock(used)}${P.fast ? `, under ${TR.clock(RTD.par)}!` : '!'} +${P.coins} coins, +${xp} experience. A chest stands in the middle; the portal behind you leads back.`);
      lootPop({ items: [], coins: P.coins }, 'The Rift Trial');
      logEvent('trial', `won in ${Math.round(used)} s (+${P.coins} coins, +${xp} xp, ${got.items.length} things${P.fast ? ', fast' : ''})`);
      afterInventory(); afterProgress(); saveGame();
    }
    // back through the arch: to the gate you came from (`instant`: no loading screen; `stay`: leave the player where they are)
    function leaveTrial(instant = false, stay = false) {
      const E = trial;
      if (!E) return;
      const swap = () => {
        for (const c of E.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0) cw.remove(c);
        pickups.removeWhere((p) => p.trial);
        trial = null;
        setTrialLook(false);
        handleCombatEvents();
        if (!stay) {
          const f = gateFront(E.gate);
          teleport([f.x, world.groundY(f.x, f.z) + 0.1, f.z], f.yaw);
        }
        cw.respawnPoint = landRespawn(player.position);
        if (!E.run.over) { E.run.fail('left'); logEvent('trial', 'left before the end'); }
        saveGame();
      };
      if (instant) swap();
      else travel(E.gate.name, E.run.state === 'won' ? 'The arch lets you out into daylight, the rift humming shut behind you.' : 'The arch lets you out. The rift keeps your ticket.', swap, PORTAL_COLORS.out);
    }
    function trialBanner() {
      const s = trial.run.status();
      if (s.state === 'countdown') return `<b>Rift Trial · level ${trial.level}</b> The rift opens in ${Math.ceil(s.timer)}…`;
      if (s.state === 'wave') return `<b>${s.boss ? RTD.boss.name : `Wave ${s.wave}/${s.waves}`}</b> ${s.boss ? '' : s.name + ' · '}${trialAlive()} left · ${TR.clock(s.left)}`;
      if (s.state === 'break') return `<b>Wave ${s.wave} done</b> Next in ${Math.ceil(s.timer)}… · ${TR.clock(s.left)}`;
      if (s.state === 'won') return `<b>Won</b> in ${TR.clock(s.used)} · the portal behind you leads back`;
      return `<b>${s.state === 'failed' && trial.run.why === 'time' ? 'Out of time' : 'Over'}</b> the arch leads back`;
    }

    // ---- the new kinds of quest: defend, hold, chase, rescue, at the quest's spot while you are on it
    // (task: {qid, q, kind, sp, x, z, y, level, foes, people, props, state, t, wave, held, ...})
    let taskLook = 0;
    const TASK_SHOW = 100;                 // m: what is there (people, props, guards) is put out
    const taskFoeIds = (foes) => (foes.faction ? ['cutthroat', 'archer', 'brute'].map((r) => foes.faction + '_' + r).filter((id) => CD.enemies[id]) : null);
    const okGround = (x, z) => !frontier || (frontier.inside(x, z) && frontier.waterAt(x, z) === null && !frontier.deepSea(x, z));
    function updateTasks(dt) {
      if (task) { tickTask(dt); return; }
      if ((taskLook -= dt) > 0) return;
      taskLook = 0.5;
      if (mode !== 'play' || den.active || trial || travelling || playerCombat.dead || !frontier || !TKD) return;
      const p = player.position;
      for (const [qid, q] of Object.entries(CD.quests)) {
        if (!TR.TASK_KINDS.includes(q.goal.kind) || questLog.stage(qid) !== 'active') continue;
        const sp = WD.questSpot(q.goal.spot);
        if (!sp) continue;
        const d = Math.hypot(sp.pos[0] - p.x, sp.pos[2] - p.z), show = q.goal.kind === 'rescue' ? TKD.rescue.start : TASK_SHOW;
        if (d > show) continue;
        if ((taskRest.get(qid) || 0) > cw.time) continue;            // (a thief who got away, a captive moved: back in a while)
        startTask(qid);
        return;
      }
    }
    const taskRest = new Map();           // qid -> when it may start again
    function taskPerson(id, who, x, z, yaw) {
      if (areaPeople.has(id)) removePerson(id);
      addPerson({ id, role: 'task', place: null, base: who.base, skin: who.skin || 0, wear: who.wear || {}, pos: [x, world.groundY(x, z) + 0.05, z], yaw });
      return areaPeople.get(id);
    }
    function startTask(qid) {
      const q = CD.quests[qid], g = q.goal, sp = WD.questSpot(g.spot), a = WD.AREAS.find((x) => x.id === g.area);
      const L = INV.clampIl(a && a.levels ? Math.max(a.levels[0], Math.min(a.levels[1], progress.level)) : progress.level);
      const x = sp.pos[0], z = sp.pos[2], y = world.groundY(x, z), yaw = sp.yaw || 0;
      const T = task = { qid, q, kind: g.kind, sp, x, z, y, yaw, level: L, foes: [], people: [], props: [], state: 'wait', t: 0, wave: 0, held: 0, clock: 0, due: 0, tracked: atlas.tracked };
      // what stands there
      for (const [id, dx, dz, deg] of g.props || []) {
        const c = Math.cos(yaw), s = Math.sin(yaw), px = x + dx * c + dz * s, pz = z - dx * s + dz * c;
        const m = id === 'wagon' ? new THREE.Mesh(roadGeo('wagon'), envMaterial) : new THREE.Mesh(shapeOf(id).geo, materialOf(id, shapeOf(id).tpl));
        m.position.set(px, world.groundY(px, pz), pz); m.rotation.y = yaw + (deg || 0) * Math.PI / 180; m.castShadow = true;
        scene.add(m); T.props.push(m);
        if (g.fire && id === 'brazier') {
          const f = new THREE.Mesh(shapeOf('flame').geo, fireMaterial); f.position.set(px, m.position.y + 1.05, pz); f.scale.setScalar(1.3); scene.add(f); T.props.push(f);
          const glow = glowSprite([1.0, 0.6, 0.25], 3.6); glow.position.set(px, m.position.y + 1.8, pz); scene.add(glow); T.props.push(glow);
        }
      }
      if (g.kind === 'hold') {                // the ring you stand in
        const ring = new THREE.Mesh(new THREE.RingGeometry(TKD.hold.r - 0.35, TKD.hold.r, 48), new THREE.MeshBasicMaterial({ color: srgb([1.0, 0.78, 0.3]), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.12, z); ring.name = 'task-ring';
        scene.add(ring); T.props.push(ring); T.ring = ring;
      }
      if (g.person) {
        const id = 'event_task_' + g.kind, off = g.kind === 'defend' ? 1.6 : 0;
        const actor = taskPerson(id, g.person, x + Math.sin(yaw) * off, z + Math.cos(yaw) * off, yaw);
        T.people.push(id);
        if (g.kind === 'chase' && actor) { actor.ch.def = Object.assign({}, actor.ch.def, { sprint_speed: TKD.chase.speed, acceleration: 30 }); actor.ch.controller = thiefController(T); }
        if (g.kind === 'rescue' && actor) actor.ch.controller = { updateIntent: (ch) => { ch.setMoveInput(V.make(), false); } };
      }
      if (g.kind === 'rescue') {                // the clock from now (the guards come out as you come near)
        T.state = 'clock'; T.clock = TKD.rescue.time;
        toast(`${g.label}: you have ${TR.clock(TKD.rescue.time)}.`);
      }
      atlas.track('quest:' + qid);
      renderTracker();
      logEvent('task', `${g.kind}: ${qid} (level ${L})`);
    }
    // `n` foes of the quest's kind round the spot, `r0`-`r1` m out; `hunt`: straight at you (else they wait, a rescue's guards)
    function taskFoes(n, r0, r1, hunt = true) {
      const T = task, g = T.q.goal, ids = taskFoeIds(g.foes), L = T.level;
      let pocket = null;
      for (let k = 0; k < n; k++) {
        let x = T.x, z = T.z;
        for (let tries = 0; tries < 8; tries++) {
          const a = cw.random() * Math.PI * 2, r = r0 + cw.random() * (r1 - r0);
          x = T.x + Math.sin(a) * r; z = T.z + Math.cos(a) * r;
          if (okGround(x, z)) break;
        }
        let c;
        if (ids) {
          c = cw.spawn(ids[k % ids.length], [x, world.groundY(x, z) + 0.05, z], { yaw: Math.atan2(T.x - x, T.z - z), leash: hunt ? 60 : 30, despawn: true, level: L, hostileTo: hunt ? playerCombat : undefined });
        } else {
          pocket = pocket || { level: L, members: [], species: g.foes.species, pos: [T.x, T.y, T.z], r: 12, packState: { alert: hunt, dart: null, dartUntil: 0 } };
          c = wilds.summon(pocket, g.foes.species, [x, 0, z], playerCombat);
        }
        if (hunt) c.struck = true;
        if (k === 0 && T.kind === 'rescue') C.makeElite(c);
        c.task = true; T.foes.push(c);
      }
      handleCombatEvents();
    }
    const taskAlive = () => (task ? task.foes.filter((c) => !c.dead && cw.combatants.indexOf(c) >= 0) : []);
    // the thief: off and away from you, round water and walls, tiring; stands still before and after
    function thiefController(T) {
      return {
        updateIntent: (ch) => {
          if (T.state !== 'run') { ch.setMoveInput(V.make(), false); return; }
          const p = player.position;
          const ok = (dx, dz) => {
            if (!okGround(ch.position.x + dx * 5, ch.position.z + dz * 5)) return false;
            const px = ch.position.x + dx * 1.6, pz = ch.position.z + dz * 1.6, c = V.make(px, world.groundY(px, pz) + 0.9, pz);
            return !world.nearbyBlocks(px, pz, 1.2).some((b) => b.sphereHit(c, 0.55));
          };
          const dir = TR.fleeDir(ch.position.x, ch.position.z, p.x, p.z, ok);
          ch.speedScale = TR.thiefSpeed(T.t) / TKD.chase.speed;
          ch.setMoveInput(dir ? V.make(dir[0], 0, dir[1]) : V.make(), true);
        },
      };
    }
    function tickTask(dt) {
      const T = task, g = T.q.goal, p = player.position, d = Math.hypot(p.x - T.x, p.z - T.z);
      T.t += dt;
      if (questLog.stage(T.qid) !== 'active' && T.state !== 'done') { endTask(false); return; }        // (handed in, given up)
      if (T.state === 'done') { if ((T.endT -= dt) <= 0 || d > TASK_SHOW + 40) endTask(false); return; }
      if (playerCombat.dead) { failTask('fell'); return; }
      if (den.active || trial) { endTask(false); return; }
      const far = T.kind === 'chase' ? null : T.kind === 'rescue' ? TKD.rescue.start + 30 : T.state === 'wait' ? TASK_SHOW + 30 : TKD.away;
      if (far && d > far) { if (T.state === 'wait') endTask(false); else failTask('away'); return; }
      if (T.kind === 'defend') {
        if (T.state === 'wait' && d < TKD.start) { T.state = 'wave'; taskFoes(TR.defendWave(0), TKD.defend.from - 4, TKD.defend.from + 4); toast(`${g.label}: here they come! Wave 1 of ${g.count}.`); taskSay('come'); }
        else if (T.state === 'wave' && !taskAlive().length) {
          T.wave++;
          questLog.progressTo(T.qid, T.wave);
          if (T.wave >= g.count) { winTask(); return; }
          T.state = 'break'; T.due = TKD.defend.break;
          afterQuest();
        } else if (T.state === 'break' && (T.due -= dt) <= 0) {
          T.state = 'wave'; taskFoes(TR.defendWave(T.wave), TKD.defend.from - 4, TKD.defend.from + 4);
          toast(`Wave ${T.wave + 1} of ${g.count}!`); taskSay('come');
        }
      } else if (T.kind === 'hold') {
        if (T.state === 'wait' && d < TKD.start) { T.state = 'hold'; T.t = 0; toast(`${g.label}: stand in the ring. ${g.count} seconds.`); }
        if (T.state === 'hold') {
          const inside = d < TKD.hold.r;
          T.held = TR.holdStep(T.held, dt, inside, g.count);
          if (T.ring) T.ring.material.opacity = inside ? 0.55 + 0.25 * Math.sin(T.t * 6) : 0.3;
          const due = TR.holdDue(T.t);
          if (due > T.due) { T.due = due; const [a, b] = TKD.hold.group; taskFoes(a + Math.floor(cw.random() * (b - a + 1)), TKD.hold.from - 4, TKD.hold.from + 4); }
          const s = Math.floor(T.held);
          if (s !== questLog.count(T.qid)) { questLog.progressTo(T.qid, s, true); renderTracker(); }
          if (s >= g.count) { winTask(); return; }
          if (!inside && (T.warnAt || 0) < cw.time) { T.warnAt = cw.time + 6; note('Back into the ring!'); }
        }
      } else if (T.kind === 'chase') {
        const a = areaPeople.get('event_task_chase');
        if (!a) { endTask(false); return; }
        const tp = a.ch.position, dt2 = Math.hypot(p.x - tp.x, p.z - tp.z);
        if (T.state === 'wait') {
          if (dt2 < TKD.chase.bolt) { T.state = 'run'; T.t = 0; toast(`${g.label}: after them!`); bubble(a, ['Not today!', 'Catch me if you can!', 'You’ll never get it back!'][Math.floor(cw.random() * 3)]); }
          else if (d > TASK_SHOW + 30) { endTask(false); return; }
        } else if (T.state === 'run') {
          if (dt2 < TKD.chase.catch) {
            T.state = 'caught';
            questLog.progressTo(T.qid, 1);
            if (T.q.talk.caught) bubble(a, T.q.talk.caught);
            toast(`You caught them: ${g.item}. Take it back to ${QUEST_GIVERS[T.q.giver].name}.`);
            sound.coin();
            T.state = 'done'; T.endT = 6;
            afterQuest();
            return;
          }
          if (dt2 > TKD.chase.escape) { failTask('escaped'); return; }
        }
      } else if (T.kind === 'rescue') {
        T.clock -= dt;
        if (!T.guarded && d < 60) {
          T.guarded = true;
          taskFoes(TKD.rescue.guards[0] + Math.floor(cw.random() * (TKD.rescue.guards[1] - TKD.rescue.guards[0] + 1)), 3.5, 5.5, false);
        }
        const alive = taskAlive();
        if (alive.length && (d < 30 || alive.some((c) => c.health < c.maxHealth))) for (const c of alive) if (c.state !== 'hostile') { cw.becomeHostile(c, playerCombat); c.struck = true; }
        if (T.clock <= 0) { failTask('late'); return; }
        if ((T.tick = (T.tick || 0) + dt) >= 1) { T.tick = 0; renderTracker(); }
      }
    }
    // say something (a defender as the foes come)
    function taskSay(what) {
      const a = task && areaPeople.get('event_task_' + task.kind);
      if (!a) return;
      const L = { come: ['Here they come!', 'Behind you!', 'More of them!', 'Hold them!'] }[what];
      if (L) bubble(a, L[Math.floor(cw.random() * L.length)]);
    }
    function freeCaptive() {
      const T = task;
      if (!T || T.kind !== 'rescue' || T.state !== 'clock' || !T.guarded || taskAlive().length) return;
      const a = areaPeople.get('event_task_rescue');
      questLog.progressTo(T.qid, 1);
      if (a && T.q.talk.freed) bubble(a, T.q.talk.freed);
      sound.quest(false);
      T.state = 'done'; T.endT = 5;
      afterQuest();
    }
    function winTask() {
      const T = task;
      T.state = 'done'; T.endT = 8;
      sound.quest(false);
      if (T.ring) T.ring.material.opacity = 0.15;
      afterQuest();
      logEvent('task', `${T.kind}: ${T.qid} done`);
    }
    function failTask(why) {
      const T = task, g = T.q.goal;
      questLog.restart(T.qid);
      const say = { fell: `${g.label}: you fell. Go back and try again.`, away: `${g.label}: you left. Go back to try again.`,
        escaped: `${g.label}: they got away. They will slink back to where they were in a while.`, late: T.q.talk.late || `${g.label}: too late. Go back and try again.` }[why];
      toast(say);
      if (why === 'escaped' || why === 'late') taskRest.set(T.qid, cw.time + (why === 'late' ? TKD.rescue.back_after : TKD.chase.back_after));
      logEvent('task', `${T.kind}: ${T.qid} failed (${why})`);
      endTask(true);
      renderTracker();
    }
    // take it all away (`foes`: their foes too, unless they are fighting you)
    function endTask(foes = true) {
      const T = task;
      if (!T) return;
      for (const o of T.props) { scene.remove(o); if (o.name === 'task-ring') { o.geometry.dispose(); o.material.dispose(); } }
      for (const id of T.people) removePerson(id);
      if (foes) for (const c of T.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0) cw.remove(c);
      task = null;
      renderTracker();
    }
    function taskBanner() {
      const T = task, g = T.q.goal;
      if (T.kind === 'defend' && T.state !== 'wait' && T.state !== 'done') return `<b>${g.label}</b> wave ${Math.min(g.count, T.wave + 1)}/${g.count}${T.state === 'break' ? ` · next in ${Math.ceil(T.due)}…` : ` · ${taskAlive().length} left`}`;
      if (T.kind === 'hold' && T.state === 'hold') return `<b>${g.label}</b> ${Math.floor(T.held)} / ${g.count} s${Math.hypot(player.position.x - T.x, player.position.z - T.z) < TKD.hold.r ? '' : ' · back into the ring!'}`;
      if (T.kind === 'chase' && T.state === 'run') { const a = areaPeople.get('event_task_chase'); return a ? `<b>${g.label}</b> ${Math.round(Math.hypot(player.position.x - a.ch.position.x, player.position.z - a.ch.position.z))} m ahead` : ''; }
      if (T.kind === 'rescue' && T.state === 'clock') return `<b>${g.label}</b> ${TR.clock(T.clock)} left${!T.guarded ? '' : taskAlive().length ? ` · ${taskAlive().length} guards` : ' · free them (G)'}`;
      return '';
    }

    const SAFE_UPDATES = [updateFood, updateMoraleRing, updateChapters, updateRoadEvents, updateTrial, updateTasks, updateGateRifts, updateFloaters, updateFinish, updateRide, updateGear, updateFlipbooks, updateQuestSpots, updateQuestFires, poseAncients, questTick, updatePortals, updatePeople, updateStory, updateBubbles, updateSealLook, updateFrontier, updateShopBlue];
    // Round 14d: a handle for automated checks (real_check.py and the soak scripts), only with #test in the
    // page's address: put the player somewhere, and read where things are.
    if (/(^|[#&])test\b/.test(location.hash)) {
      window.__rpgx = {
        teleport: (x, z, yaw = 0) => teleport([x, (den.active ? DUNGEONS[den.id].origin[1] : world.groundY(x, z)) + 0.1, z], yaw),
        // (round 23) put the player at a height too (on a stair, a tower top), the camera tipped by `pitch` radians
        put: (x, y, z, yaw = 0, pitch = null, dist = null) => { teleport([x, y, z], yaw); if (pitch !== null) rig.pitch = pitch; if (dist !== null) rig.distance = rig.armLength = dist; return { y: player.position.y }; },
        local: (x, z, yaw = 0) => { const D = DUNGEONS[den.id]; if (D) teleport([D.origin[0] + x, D.origin[1] + 0.1, D.origin[2] + z], yaw); },
        where: () => ({ x: player.position.x, z: player.position.z, den: den.active ? den.id : null, reach: inReach && inReach.kind }),
        // (round 18: a quest's state, the things and people out for quests, the hit effects playing, the held weapon)
        q18: (id) => {
          const e = id && escorts.get(id);
          return { stage: id ? questLog.stage(id) : null, following: id ? questLog.following(id) : false, count: id ? questLog.count(id) : 0,
            things: questThings.size, escorts: [...escorts.keys()], escortAt: e ? [+e.actor.ch.position.x.toFixed(1), +e.actor.ch.position.z.toFixed(1)] : null,
            flips: flip.live.length, flipMade: flip.made, fx: !!flip.mats, held: (inventory.legendary() || {}).name || null,
            y: +player.position.y.toFixed(2), ground: +world.groundY(player.position.x, player.position.z).toFixed(2), coins: inventory.coins };
        },
        acceptQuest: (id) => { const ok = questLog.accept(id, inventory); afterQuest(); return ok; },
        questDone: (id) => { questLog.state[id] = { stage: 'done', count: CD.quests[id].goal.count }; afterQuest(); },
        // play a hit effect 2.2 m in front of you (slowed down, `life` s) to look at it
        fxTest: (name, size = 1.6, life = 2.0, flat = false) => {
          const f = player.getFacingDirection(), at = { x: player.position.x + f.x * 2.2, y: player.position.y + 1.2, z: player.position.z + f.z * 2.2 };
          return !!flipbook(name, at, size, { life, flat, spin: flat ? -3 : 0, roll: 0.3 });
        },
        den, pickups,
        // round 16: what you carry, built and gathered, and the build ghost (for the playthrough scripts)
        crafts: () => ({ pieces: builds.pieces.map((p) => [p.type, p.x, +p.y.toFixed(2), p.z, p.rot, p.open, p.items ? p.items.length : null]),
          wood: inventory.count('wood'), stone: inventory.count('stone'), copper: inventory.count('copper_ore'), iron: inventory.count('iron_ore'),
          tools: BU.BD.tools.filter((t) => inventory.count(t)), taken: gather.left.size, gathering: gathering ? gathering.hits : null,
          building: building ? { type: building.type, remove: building.remove, why: building.why, spot: building.spot ? [building.spot.x, +building.spot.y.toFixed(2), building.spot.z, building.spot.rot] : null } : null,
          crate: !crateEl.hidden, coins: inventory.coins,
          fight: { on: playerCombat.inCombat(), since: +(cw.time - playerCombat.lastFight).toFixed(1), time: +cw.time.toFixed(1), target: playerCombat.target && playerCombat.target.id,
            foes: cw.combatants.filter((o) => !o.dead && o.state === 'hostile' && o.target === playerCombat).map((o) => o.id) } }),
        // round 17: the Frontier round you: pieces of ground built (and waiting), parts shown, the region, the ground
        // (round 32) what is under a point of the screen (u, v from 0 to 1): the first few things hit, nearest first
        pick: (u = 0.5, v = 0.5) => {
          const rc = new THREE.Raycaster();
          rc.setFromCamera(new THREE.Vector2(u * 2 - 1, 1 - v * 2), camera);
          const name = (o) => { const out = []; for (let q = o; q && q !== scene; q = q.parent) out.push(q.name || q.type); return out.join(' < '); };
          return rc.intersectObjects(scene.children, true).filter((h) => h.object.visible).slice(0, 5).map((h) => ({ d: Math.round(h.distance), what: name(h.object),
            geo: h.object.geometry && h.object.geometry.type, mat: h.object.material && (h.object.material.name || h.object.material.type),
            color: h.object.material && h.object.material.color ? h.object.material.color.getHexString() : null, inst: h.instanceId, p: [h.point.x, h.point.y, h.point.z].map(Math.round) }));
        },
        // (round 25) what is in the scene: objects, how many have their place worked out every frame, meshes, visible meshes
        // (round 32) the scene's top-level things, and showing or hiding one (finding what draws where)
        tops: () => scene.children.map((c, i) => ({ i, name: c.name || c.type, type: c.type, visible: c.visible, n: (() => { let k = 0; c.traverse(() => { k++; }); return k; })() })),
        showTop: (i, v) => { const c = scene.children[i]; if (c) c.visible = !!v; return !!c; },
        // (round 35) the music
        musicNow: () => Object.assign(sound.musicNow(), { state: musicState() }),
        forceMusic: (id) => sound.forceMusic(id),
        musicPick: (s) => MU.pickTheme(Object.assign({ mode: 'play' }, s)),
        // (round 34) the colour dice, materials from some foes, meals that add up
        dice: (L, n = 5000, floor = 'grey') => diceTable(L, n, floor),
        kills: (L, n = 200) => killsTest(L, n),
        bagOf: (id) => inventory.whichOf(id),
        countOf: (id) => inventory.count(id),
        eatOne: (id) => { if (!inventory.count(id)) inventory.add(id, 1); const ok = inventory.use(id, playerCombat); afterInventory(); return ok; },
        buffText: () => document.getElementById('buffs').textContent,
        // (round 33) road events, notice boards, chapters
        roadEvent: () => (roadEvent ? { kind: roadEvent.kind, state: roadEvent.state, area: roadEvent.area, level: roadEvent.level, x: roadEvent.x, z: roadEvent.z, wave: roadEvent.wave, engaged: roadEvent.engaged,
          foes: roadEvent.foes.map((c) => ({ id: c.id, dead: !!c.dead, gone: cw.combatants.indexOf(c) < 0, state: c.state, level: c.level || 0, x: c.ch.position.x, z: c.ch.position.z })),
          people: roadEvent.people.filter((id) => areaPeople.has(id)), props: roadEvent.props.map((o) => o.name), tracked: atlas.tracked, row: !!document.querySelector('#quest-tracker .q.event'),
          d: Math.hypot(player.position.x - roadEvent.x, player.position.z - roadEvent.z) } : null),
        roadEvents: () => ({ on: roadEvents.on, wait: roadEvents.wait, started: roadEvents.started, won: roadEvents.won || 0 }),
        labRoadEvent: (kind) => labRoadEvent(kind),
        roadWait: (s) => { roadEvents.on = true; roadEvents.wait = s; return roadCtx().busy; },
        roadCtxBusy: () => ({ busy: roadCtx().busy, mode, den: den.active, building: !!building, travelling, dead: playerCombat.dead, fight: playerCombat.inCombat(), event: !!roadEvent,
          foes: cw.combatants.filter((o) => !o.dead && o.state === 'hostile' && o.target === playerCombat).map((o) => o.id + ':' + Math.round(Math.hypot(o.ch.position.x - player.position.x, o.ch.position.z - player.position.z))) }),
        endRoadEvent: () => { endRoadEvent(); return !roadEvent; },
        // fell the event's foes (the rift: the wave there now)
        killEventFoes: () => {
          if (!roadEvent) return 0;
          let n = 0;
          for (const c of roadEvent.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0) { cw.dealDamage(playerCombat, c, c.health + 10, { roll: false }); n++; }
          handleCombatEvents();
          return n;
        },
        boards: () => BOARDS.map((b) => ({ id: b.id, place: b.place, pos: b.pos.slice(), yaw: b.yaw })),
        boardMeshes: () => scene.children.filter((o) => o.name === 'board').length,
        reach: () => (inReach ? { kind: inReach.kind, board: inReach.board ? inReach.board.id : null } : null),
        openBoard: (id) => { const b = BOARDS.find((x) => x.id === id); if (!b) return null; openBoard(b); return { rows: [...document.querySelectorAll('#dialog-quest .board-row')].map((r) => ({ q: r.dataset.q, cls: r.className, text: r.textContent })), text: $('dialog-text').textContent }; },
        boardPick: (qid) => { const r = document.querySelector(`#dialog-quest .board-row[data-q="${qid}"]`); if (r) r.click(); return { tracked: atlas.tracked, open: !$('dialog').hidden }; },
        chapter: (area) => { const c = chapterOf(area); return c ? Object.assign(chapterStatus(c), { done: story.flags.has('chapter:' + area), reward: c.reward }) : null; },
        chapterFlag: (f, on = true) => { if (on) story.flags.add(f); else story.flags.delete(f); return story.flags.has(f); },
        chapterTick: () => { chapterClock = 0; updateChapters(0.016); return EVT.CHAPTERS.filter((c) => story.flags.has('chapter:' + c.area)).map((c) => c.area); },
        visitArea: (area) => { atlas.areas.add(area); return atlas.areas.has(area); },
        problemsLog: () => problems.map((p) => `${p.part}: ${p.msg}`),
        // (round 37) the shop as it shows (your anvil: the smith's tab only), the storage panel
        shopInfo: () => ({ open: !shopEl.hidden, name: $('trader-name').textContent, tab: shopTab, buy: !$('tab-buy').hidden, sell: !$('tab-sell').hidden, rows: $('wares').children.length,
          first: ($('wares').firstElementChild || { textContent: '' }).textContent.slice(0, 60) }),
        crateInfo: () => ({ open: !crateEl.hidden, name: $('crate-name').textContent, count: $('crate-count').textContent }),
        nearFire: () => !!nearFire(player.position),
        labLayout: (list) => labLayout(list),
        // (round 36) Rift Trials and the new kinds of quest
        gates: () => ({ gates: GATES.map((g) => ({ id: g.id, place: g.place, x: g.pos[0], z: g.pos[2] })), meshes: gateParts.length, near: (gateNear(player.position) || {}).gate ? gateNear(player.position).gate.id : null }),
        // round 38: the rift nearest you, as drawn: every see-through part (none may write depth: that drew stripes),
        // flat discs (none now), how bright it is (it fades as the camera comes close)
        rift38: () => {
          let best = null, bd = Infinity;
          for (const g of gateParts) { const d = Math.hypot(g.position.x - player.position.x, g.position.z - player.position.z); if (d < bd) { bd = d; best = g; } }
          if (!best) return null;
          const r = best.userData.rift, parts = [];
          r.traverse((o) => { if (o.material) parts.push({ type: o.type, depthWrite: o.material.depthWrite, transparent: o.material.transparent, opacity: +o.material.opacity.toFixed(3), visible: o.visible }); });
          const wp = new THREE.Vector3(); r.getWorldPosition(wp);
          return { d: +bd.toFixed(1), cam: +camera.position.distanceTo(wp).toFixed(1), parts, see: parts.filter((x) => x.transparent), writes: parts.filter((x) => x.transparent && x.depthWrite).length,
            discs: parts.filter((x) => x.type === 'Mesh' && x.transparent).length, sprites: parts.filter((x) => x.type === 'Sprite').length };
        },
        gateFront: (i = 0) => gateFront(GATES[i]),
        reachKind: () => (inReach ? inReach.kind : null),
        startTrial: (free = true) => { const n = gateNear(player.position, 400); return startTrial(n ? n.gate : GATES[0], free); },
        trialState: () => (trial ? Object.assign(trial.run.status(), { level: trial.level, over: trial.run.over, why: trial.run.why, gate: trial.gate.id, alive: trialAlive(),
          foes: trial.foes.map((c) => ({ id: c.id, dead: !!c.dead, chief: !!c.chief, name: c.name, level: c.level || 0 })), look: trialLook,
          inside: Math.hypot(player.position.x - RTD.origin[0], player.position.z - RTD.origin[2]) < RTD.r + 2 }) : null),
        trialStats: () => Object.assign({}, trialStats),
        killTrialFoes: () => { let n = 0; if (trial) for (const c of trial.foes) if (!c.dead && cw.combatants.indexOf(c) >= 0) { cw.dealDamage(playerCombat, c, c.health + 10, { roll: false }); n++; } handleCombatEvents(); return n; },
        trialClock: (s) => { if (trial) trial.run.left = s; return !!trial; },
        toTrialExit: () => { if (!trial) return false; const ex = trialAt(RTD.exit[0], RTD.exit[1] - 0.2); teleport([ex.x, 0.1, ex.z], 0); return true; },
        trialChest: () => pickups.items.filter((p) => p.trial).map((p) => ({ open: p.open, n: p.items.length, items: p.items.map((x) => ({ id: INV.idOf(x), r: (INV.modOf(x) || {}).r || 'grey', il: x.il || 0 })) })),
        leaveTrial: () => { leaveTrial(true); return !trial; },
        takeTask: (qid) => labTakeTask(qid),
        taskState: () => {
          if (!task) return null;
          const T = task, p = player.position, a = areaPeople.get('event_task_' + T.kind);
          return { qid: T.qid, kind: T.kind, state: T.state, wave: T.wave, held: +T.held.toFixed(1), clock: +T.clock.toFixed(1), guarded: !!T.guarded, alive: taskAlive().length, foes: T.foes.length,
            people: T.people.filter((id) => areaPeople.has(id)), props: T.props.length, d: +Math.hypot(p.x - T.x, p.z - T.z).toFixed(1), x: T.x, z: T.z,
            person: a ? { x: +a.ch.position.x.toFixed(1), z: +a.ch.position.z.toFixed(1), d: +Math.hypot(p.x - a.ch.position.x, p.z - a.ch.position.z).toFixed(1) } : null };
        },
        killTaskFoes: () => { let n = 0; for (const c of taskAlive()) { cw.dealDamage(playerCombat, c, c.health + 10, { roll: false }); n++; } handleCombatEvents(); return n; },
        taskClock: (s) => { if (task) task.clock = s; return !!task; },
        taskHeld: (s) => { if (task) task.held = s; return !!task; },
        coins: (n = null) => { if (n !== null) { inventory.coins = n; afterInventory(); } return inventory.coins; },
        finishTask: () => labFinishTask(),
        questState: (qid) => ({ stage: questLog.stage(qid), count: questLog.count(qid), total: CD.quests[qid].goal.count }),
        topBanner: () => { const b = $('arena-banner'); return b.hidden ? '' : b.textContent; },
        bannerText: () => ({ kicker: document.querySelector('#quest-banner .qb-kicker').textContent, name: $('qb-name').textContent, shown: !$('quest-banner').hidden }),
        // (round 32) morale, persuasion, fields, the HUD, loot and balance
        morale: () => ({ value: story.meter, lean: story.leaning(), ring: $('morale-ring').getAttribute('class'), arc: $('morale-arc').getAttribute('d'), title: $('me-face').title }),
        setMorale: (v) => { story.meter = Math.max(-100, Math.min(100, v)); return story.leaning(); },
        persuadeStart: (qid) => {
          const q = CD.quests[qid]; if (!q) return null;
          delete questLog.state[qid]; delete story.chose[qid];
          questLog.accept(qid, inventory); afterQuest();
          const n = (WD.W.npcs || []).find((x) => x.id === q.goal.target);
          teleport([n.pos[0] + Math.sin(n.yaw) * 2.2, 0, n.pos[2] + Math.cos(n.yaw) * 2.2], n.yaw + Math.PI);
          return { target: q.goal.target, stage: questLog.stage(qid) };
        },
        persuadeTalk: (qid) => { const q = CD.quests[qid]; openDialog(q.goal.target); return !$('dialog').hidden; },
        persuadeAnswers: () => [...document.querySelectorAll('#dialog-actions .choice')].map((b) => ({ t: b.dataset.t, text: b.textContent })),
        persuadePick: (t) => { const b = [...document.querySelectorAll('#dialog-actions .choice')].find((x) => x.dataset.t === t); if (b) b.click(); return !!b; },
        persuadeState: (qid) => ({ stage: questLog.stage(qid), outcome: questLog.outcome(qid), marker: questLog.marker(CD.quests[qid].goal.target), text: $('dialog-text').textContent,
          quest: $('dialog-quest').textContent, coins: inventory.coins, bag: inventory.bag.map((e) => e.id) }),
        handIn: (qid) => { const q = CD.quests[qid]; openDialog(q.giver); const b = [...document.querySelectorAll('#dialog-actions .btn')].find((x) => x.textContent === q.buttons.hand_in); if (b) b.click(); return { stage: questLog.stage(qid), coins: inventory.coins }; },
        crops: () => { const L = BU.SPOTS.filter((n) => n.kind === 'crop'); const near = L.map((n) => ({ id: n.id, type: n.type, d: Math.hypot(n.pos[0] - player.position.x, n.pos[1] - player.position.z), up: gather.up(n.id) })).sort((a, b) => a.d - b.d); return { n: L.length, nearest: near[0] || null }; },
        cropPos: (id) => { const n = BU.spot(id); return n ? n.pos.slice() : null; },
        gatherNearest: () => { const n = gather.near(player.position, BU.BD.reach + 1.5); if (!n) return null; startGather(n); return n.type; },
        // (round 33, owner: "Check every time you would get overlaps. no overlaps of the mwnu anywhere"): every visible piece of
        // the screen's furniture, and the pairs that overlap (more than `slack` px each way); `skip` pairs that may
        overlaps: (slack = 2) => {
          const SEL = ['#nav .minimap', '#map-btn', '#mm-place', '#menu-btn', '#look-btn', '#talent-btn', '#build-btn', '#me-frame .me-text', '#me-face', '#morale-ring',
            '#pslot-0', '#pslot-1', '#me-coins', '#buffs', '#quest-tracker', '#target-frame', '#boss-bar', '#toast', '#loot-pop', '#interact', '#interact-heroic',
            '#finish-btn', '#vitals', '#abil-row', '#weapon-chip', '#touch .tbtn.jump', '#touch .tbtn.dash', '#touch .tbtn.target', '#t-abil', '#stick-base',
            '#zone-banner .zb-plate', '#quest-banner', '#levelup', '#arena-banner', '#buildbar', '#dialog', '#settings', '#bag', '#shop', '#wardrobe', '#talents',
            '#worldmap', '#opening .card', '#crosshair'];
          const shown = (el) => {
            for (let e = el; e && e !== document.body; e = e.parentElement) {
              if (e.hidden) return false;
              const cs = getComputedStyle(e);
              if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
            }
            return el.getClientRects().length > 0;
          };
          const boxes = [];
          for (const sel of SEL) {
            const el = document.querySelector(sel);
            if (!el || !shown(el)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) continue;
            boxes.push({ sel, el, l: r.left, t: r.top, r: r.right, b: r.bottom });
          }
          const W = innerWidth, H = innerHeight, out = [], offscreen = [];
          for (const x of boxes) if (x.l < -slack || x.t < -slack || x.r > W + slack || x.b > H + slack) offscreen.push(`${x.sel} [${Math.round(x.l)},${Math.round(x.t)},${Math.round(x.r)},${Math.round(x.b)}]`);
          // allowed: the ring round your portrait; the frame's own parts
          const ok = new Set(['#me-face|#morale-ring', '#nav .minimap|#map-btn']);
          const PANEL = new Set(['#dialog', '#settings', '#bag', '#shop', '#wardrobe', '#talents', '#worldmap', '#opening .card']);     // (the map button sits on the minimap's ring)
          for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i], c = boxes[j];
            if (a.el.contains(c.el) || c.el.contains(a.el) || ok.has(a.sel + '|' + c.sel) || ok.has(c.sel + '|' + a.sel)) continue;
            const w = Math.min(a.r, c.r) - Math.max(a.l, c.l), h = Math.min(a.b, c.b) - Math.max(a.t, c.t);
            // a card or sheet drawn over something wholly under it hides it: that is no overlap
            const covers = (P, x) => PANEL.has(P.sel) && x.l >= P.l - 1 && x.r <= P.r + 1 && x.t >= P.t - 1 && x.b <= P.b + 1 &&
              P.el.contains(document.elementFromPoint((x.l + x.r) / 2, (x.t + x.b) / 2));
            if (covers(a, c) || covers(c, a)) continue;
            if (w > slack && h > slack) out.push(`${a.sel} x ${c.sel} (${Math.round(w)}x${Math.round(h)})`);
          }
          return { n: boxes.length, overlaps: out, offscreen, shown: boxes.map((x) => x.sel) };
        },
        toastNow: (text) => { toast(text); return true; },
        hud: () => { const R = (sel) => { const el = document.querySelector(sel); if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
          return { vitals: R('#vitals'), hp: R('#vitals .bar.hp'), xp: R('#xp-bar'), abil: R('#abil-row'), tabil: R('#touch .t-abil'), face: R('#me-face'), ring: R('#morale-ring'), frame: R('#me-frame'), tracker: R('#quest-tracker'), toast: R('#toast') }; },
        balance: () => balanceTable(),
        lootTest: (L, n = 200) => lootTest(L, n),
        camInfo: () => ({ near: camera.near, far: camera.far, fov: camera.fov, pos: camera.position.toArray().map(Math.round), sky: sky.position.toArray().map(Math.round), skyR: SKY_R, skyCulled: sky.frustumCulled, bg: !!scene.background }),
        // (round 32) meshes whose points are not numbers or reach far up or down (a broken piece of land draws as a dome)
        oddGeometry: (limit = 400) => {
          const out = [];
          scene.traverse((o) => {
            if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
            const a = o.geometry.attributes.position.array; let nan = 0, far = 0, minY = Infinity, maxY = -Infinity;
            for (let i = 1; i < a.length; i += 3) { const y = a[i]; if (!Number.isFinite(y) || !Number.isFinite(a[i - 1]) || !Number.isFinite(a[i + 1])) nan++; else { if (y < minY) minY = y; if (y > maxY) maxY = y; if (Math.abs(y) > limit) far++; } }
            if (nan || far) { const names = []; for (let q = o; q && q !== scene; q = q.parent) names.push(q.name || q.type); out.push({ what: names.join(' < '), nan, far, minY, maxY, n: a.length / 3, pos: [o.position.x, o.position.y, o.position.z].map(Math.round), visible: o.visible }); }
          });
          return out;
        },
        scene: () => {
          let n = 0, auto = 0, meshes = 0, vis = 0; const tops = {};
          scene.traverse((o) => { n++; if (o.matrixAutoUpdate) auto++; if (o.isMesh || o.isSprite || o.isPoints) { meshes++; if (o.visible) vis++; } });
          for (const c of scene.children) { let k = 0; c.traverse(() => { k++; }); const key = (c.name || c.type) + (c.visible ? '' : ' (hidden)'); tops[key] = (tops[key] || 0) + k; }
          return { n, auto, meshes, vis, tops };
        },
        paint43: () => ({ u: [...window.RPGxPaint.u], setting: settings.painted }),
        time43: (n) => { const gl = renderer.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; },
        perf: () => ({ power, fps: POWER[power].fps, pixel: renderer.getPixelRatio(), shadow: sun.shadow.mapSize.x, level: pixelLevel }),
        frontier: () => (fr ? { chunks: fr.chunks.size, queue: fr.queue.length, look: fr.look, parts: fr.parts.filter((pp) => pp.group && pp.group.visible).length,
          region: (frontierRegion(player.position) || {}).name || null, y: +player.position.y.toFixed(2), ground: +world.groundY(player.position.x, player.position.z).toFixed(2),
          creatures: cw.combatants.filter((o) => !o.dead && !o.isPlayer && Math.hypot(o.ch.position.x - player.position.x, o.ch.position.z - player.position.z) < 60).map((o) => o.id + ':' + (o.level || 0)),
          signs: [...nodeVis.values()].filter((v) => v.sign && v.sign.visible).length, map: wmEl.hidden ? null : wmFrontier() ? 'frontier' : 'land',
          // (round 17c: how many creatures are in the world now (the packs near you), node meshes made and drawn, the sky)
          wild: wilds.present(), fighters: cw.combatants.filter((o) => !o.isPlayer && !o.dead).length,
          nodeMeshes: [...nodeVis.values()].filter((v) => v.up).length, nodesDrawn: [...nodeVis.values()].filter((v) => v.up && (v.up.visible || v.down.visible)).length,
          nodesCopied: [...nodeInst.values()].reduce((n, e) => n + e.mesh.count, 0),
          smash: [...nodeVis.values()].filter((v) => v.smash).length, smashed: [...nodeVis.values()].filter((v) => v.smash && !gather.up(v.n.id)).length,
          sky: skyIsPainted() ? 'painted' : 'plain', coins: inventory.coins } : null),
        // round 20: the barrier you are in or by, the pillars standing, the shops' blue offers near you, the tracker, the chiefs near
        r20: () => {
          const p = player.position, b = frontier ? frontier.barrierAt(p.x, p.z) : null;
          return { barrier: b ? { depth: +b.depth.toFixed(2), kind: frontier.barriers[b.b].kind } : null,
            pillars: [...fr.chunks.values()].reduce((n, c) => n + c.blocks.filter((x) => x.r !== undefined).length, 0),
            offers: [...shopBlue.entries()].map(([k, v]) => [k, v ? INV.idOf(v.x) + ':' + v.price : null]),
            shop: shopTrader ? shopTrader.id : null, folded: trackerFolded, tracker: trackerEl.hidden ? null : trackerEl.querySelectorAll('[data-q]').length,
            chiefs: cw.combatants.filter((o) => o.chief && !o.dead && Math.hypot(o.ch.position.x - p.x, o.ch.position.z - p.z) < 90).map((o) => o.name + ':' + o.maxHealth),
            pos: [+p.x.toFixed(1), +p.z.toFixed(1)] };
        },
        // round 21: the four buttons, the foes about (a headquarters' and the Mossbacks' and the ranged beasts' states), your health
        r21: () => {
          const p = player.position, near = cw.combatants.filter((o) => !o.isPlayer && !o.dead && Math.hypot(o.ch.position.x - p.x, o.ch.position.z - p.z) < 60);
          const by = {};
          for (const o of near) { const k = (o.wild ? o.wild.species : o.id) + (o.chief ? '*' : '') + (o.hq ? '@hq' : ''); by[k] = by[k] || {}; by[k][o.state] = (by[k][o.state] || 0) + 1; }
          return { buttons: [0, 1, 2, 3].map((k) => (playerCombat.ability(k) ? playerCombat.ability(k).name : null)), left: playerCombat.abilityLeft.map((v) => +v.toFixed(1)),
            foes: by, shots: cw.projectiles.filter((q) => q.owner && q.owner.wild).map((q) => q.kind), hp: Math.round(playerCombat.health), max: playerCombat.maxHealth,
            stunned: playerCombat.stunLeft > 0, guard: playerCombat.guardUntil > cw.time ? playerCombat.guardCut : 0, level: progress.level };
        },
        path: () => ({ cls: progress.talents.cls, inv: inventory.cls, weapon: inventory.equipped.weapon, held: playerCombat.weaponId, bag: inventory.bag.map((e) => e.id), mats: inventory.mats.map((e) => e.id), bagSize: inventory.bagSize(), bigBag: inventory.bigBag,
          picker: !$('path-pick').hidden, view: !!pathView }),
        // round 22: what is drawn this frame, by kind (for the art and speed pass): meshes in view and their triangles
        draws: () => {
          const fr = new THREE.Frustum(), M = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), out = {};
          fr.setFromProjectionMatrix(M);
          const seen = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
          const label = (o) => { for (let q = o; q; q = q.parent) if (q.name) return q.name; return (o.isInstancedMesh ? 'instanced' : o.isSkinnedMesh ? 'skinned' : 'mesh') + ' ' + o.geometry.type.replace('Geometry', '') + '/' + (o.material.type || '').replace('Material', '') + '/' + (o.parent === scene ? 'scene' : o.parent ? o.parent.type : '-'); };
          scene.traverse((o) => {
            if (!o.isMesh || !seen(o)) return;
            if (o.frustumCulled && o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const sp = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(sp)) return; }
            const k = label(o) + (o.isInstancedMesh ? ' (inst)' : '') + (o.castShadow ? ' +sh' : '');
            const n = o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0);
            out[k] = out[k] || [0, 0]; out[k][0]++; out[k][1] += Math.round(n * (o.isInstancedMesh ? o.count : 1));
          });
          return Object.entries(out).sort((a, b) => b[1][0] - a[1][0]).slice(0, 30);
        },
        // round 23: a quest's state and whether it is open to you; the quest bosses out in the world now
        q23: (id) => ({ stage: questLog.stage(id), open: questLog.open(id), path: questLog.path, level: questLog.level, marker: CD.quests[id] ? questLog.marker(CD.quests[id].giver) : null }),
        qbosses: () => worldBosses.spots.filter((s) => s.spec.quest).map((s) => [s.spec.id, !!s.fight, s.fight && s.fight.boss ? Math.round(s.fight.boss.maxHealth) : 0, s.fight && s.fight.boss ? s.fight.boss.name : null]),
        setLevel: (n) => { progress.level = n; afterInventory(); renderTracker(); },
        // round 25: what is in reach and its label, your target, the castle lords up on their keeps, the opening's state
        r25: () => {
          const lords = worldBosses.spots.filter((sp) => sp.spec.high).map((sp) => ({ id: sp.spec.id, up: !!(sp.fight && sp.fight.boss && !sp.fight.boss.dead),
            y: sp.fight && sp.fight.boss ? +sp.fight.boss.ch.position.y.toFixed(2) : null, state: sp.fight && sp.fight.boss ? sp.fight.boss.state : null }));
          return { reach: inReach ? inReach.kind : null, label: interactText.textContent, target: playerCombat.target ? (playerCombat.target.name || playerCombat.target.id) : null,
            toast: $('toast').textContent, lords, respawn: cw.respawnPoint ? [Math.round(cw.respawnPoint.x), Math.round(cw.respawnPoint.z)] : null, fires: questFires.size,
            opening: !$('opening').hidden, dialog: !dialogEl.hidden, dialogText: $('dialog-text').textContent, tip: (dialogQuest.querySelector('.tip') || {}).textContent || null,
            coins: inventory.coins, bag: inventory.bag.map((e) => e.id) };
        },
        // round 26: the story's state as the page shows it; jump to a step; finish the active one; open a giver's talk
        r26: () => ({ tracker: trackerEl.innerHTML, urgent: (trackerEl.querySelector('.urgent') || {}).textContent || null, dialog: !dialogEl.hidden,
          dialogText: $('dialog-text').textContent, chain: (dialogQuest.querySelector('small') || {}).textContent || null,
          buttons: [...dialogActions.querySelectorAll('button')].map((b) => ({ t: b.textContent, off: b.disabled, choice: b.classList.contains('choice') })),
          card: $('opening').hidden ? null : $('opening-title').textContent, meter: story.meter, lean: story.leaning(), chose: { ...story.chose },
          people: [...areaPeople.keys()].filter((k) => k.startsWith('st26_') || k.startsWith('anc26_') || k.startsWith('cap26_')), toast: $('toast').textContent,
          shake: +shake.toFixed(3), tremorLeft: +tremorLeft.toFixed(2), log: gameLog.slice(-6).map((e) => e.kind + ': ' + e.text),
          marks: [...document.querySelectorAll('.qmark.story')].length, stage: STY.stageOf(mainDone()), done: mainDone().size }),
        // round 27c: dress the player as any body in any armour (for a sheet of looks), seen from the front
        dress: (base, wear, skin = 0) => { setLook(playerActor, { base, skin, name: '', armour: wear || {} }); rig.yaw = player.facingYaw; return { body: playerActor.vis.bodyTris, gear: playerActor.vis.gearTris }; },
        savedLook: () => gameSnapshot().look,   // (27c: the save keeps your own body while the Lab shows another)
        mount: (id, up = true) => { if (!inventory.mounts.includes(id)) inventory.mounts.push(id); inventory.mount = id; ride.hold = 0; return up ? mountUp() : true; },   // (28: a mount, for a test)
        riding: () => ({ on: ride.on, k: +ride.k.toFixed(2), id: ride.vis && ride.vis.id, saddle: ride.vis && +ride.vis.saddle.toFixed(2), runFor: +ride.runFor.toFixed(2), speed: +player.getHorizontalSpeed().toFixed(2) }),
        foes: (n = 3, id = 'sandscar_cutthroat') => spawnFoes(n, id),
        res: () => ({ kind: playerCombat.resKind, res: Math.round(playerCombat.res), name: playerCombat.resSpec() && playerCombat.resSpec().name }),   // (29)
        setRes: (n) => { playerCombat.res = n; return playerCombat.res; },
        // round 31: badges, temper, building, cooking, homes
        badges: () => [...badges].filter(([, b]) => b.visible).map(([a, b]) => ({ role: b.userData.role, up: +(b.position.y - a.vis.root.position.y).toFixed(2), name: traderOf.get(a).name, screen: screenOf(b.position, 0) })),
        questOverBadge: () => { const q = $('quest-tag'); return q.hidden ? null : q.style.transform; },
        temper: () => creatureActors.filter((a) => a.combatant && !a.combatant.dead && a.vis && a.vis.root.visible).map((a) => ({ id: a.combatant.id, calm: a.combatant.calm(), state: a.combatant.state, d: Math.round(Math.hypot(a.ch.position.x - player.position.x, a.ch.position.z - player.position.z)) })).sort((a, b) => a.d - b.d).slice(0, 12),
        hitNearest: (id) => { const a = creatureActors.filter((x) => x.combatant && !x.combatant.dead && (!id || x.combatant.id === id)).sort((p, q) => Math.hypot(p.ch.position.x - player.position.x, p.ch.position.z - player.position.z) - Math.hypot(q.ch.position.x - player.position.x, q.ch.position.z - player.position.z))[0]; if (!a) return null; cw.dealDamage(playerCombat, a.combatant, 1, { roll: false }); return a.combatant.id; },
        homes: () => builds.homes().map((b) => ({ home: b.home, x: b.x, z: b.z })),
        pieces: () => builds.pieces.map((p) => ({ type: p.type, x: p.x, y: p.y, z: p.z, rot: p.rot })),
        buildTabs: () => ({ tabs: [...document.querySelectorAll('#build-tabs .btab')].map((b) => b.textContent), open: (tabOf() || {}).id, pieces: [...document.querySelectorAll('#build-pieces .bp .bp-name')].map((b) => b.textContent) }),
        tryBuild: (type, turn = 0) => { if (!building) setBuild(true); pickPiece(type); building.turn = turn; updateBuild(); return { why: building.why, spot: building.spot && { x: building.spot.x, y: +building.spot.y.toFixed(2), z: building.spot.z } }; },
        buildNow: () => { const n = builds.pieces.length; buildHere(); return builds.pieces.length - n; },
        fire: () => !!nearFire(player.position),
        eat: (id) => { const ok = inventory.use(id, playerCombat, { fire: !!nearFire(player.position) }); afterInventory(); return ok; },
        fed: () => { const m = inventory.meals(cw.time)[0]; return m ? { id: m.id, effect: m.effect, left: Math.round(m.left), n: m.n, value: m.value } : null; },     // (the latest eaten)
        meals: () => inventory.meals(cw.time).map((m) => ({ id: m.id, effect: m.effect, left: Math.round(m.left), n: m.n, value: m.value })),
        // round 38: the bosses' new kits (the fight you are in, or the world boss nearest you), go to one, make it do a
        // move next; Old Greyhorn and his herd; the boss bar's words; what shows on screen for the newer moves
        kit38: () => KIT38.slice(),
        goBoss38: (id) => goBoss38(id),
        boss38: () => {
          const f = fight38();
          if (!f || !f.boss) return null;
          const b = f.boss, L = looks38.get(f) || {}, st = f.status();
          return { id: f.id, phase: f.phase, mood: f.mood, stage: f.stage || null, move: f.move ? f.move.kind : null, state: b.state, vanish: !!b.vanish,
            visible: (() => { const a = actors.find((x) => x.combatant === b) || creatureActors.find((x) => x.combatant === b); return a ? a.vis.root.visible : null; })(),
            health: +(b.health / b.maxHealth).toFixed(3), label: st.label, mechanic: st.mechanic, traps: f.traps.length, trapsShown: traps38.filter((t) => t.fight === f).length,
            shield: !!(L.shield && L.shield.visible), beads: !!(L.beads && L.beads.visible), glow: !!(L.glow && L.glow.visible),
            bar: bossBar.hidden ? null : bossState.textContent, kinds: f.phaseSpec.moves.map((m) => m.kind) };
        },
        force38: (kind) => { const f = fight38(); if (!f) return false; const i = f.phaseSpec.moves.findIndex((m) => m.kind === kind); return i >= 0 && forceMove38(f, i); },
        phase38: (n) => { const f = fight38(); if (!f || !f.boss) return false; if (f.boss.state === 'neutral') cw.becomeHostile(f.boss, playerCombat); f.boss.health = Math.min(f.boss.health, Math.floor(f.boss.maxHealth * f.spec.phases[n - 1].at) - 1); return true; },
        held38: () => ({ held: playerCombat.snareUntil > cw.time, slow: playerCombat.snareSlow || null, speedScale: +player.speedScale.toFixed(3), net: !!net38 }),
        grey38: () => {
          const g = greyhorn38();
          if (!g) return null;
          const herd = (g.wild.summoned || []).filter((c) => !c.dead);
          return { state: g.state, health: +(g.health / g.maxHealth).toFixed(3), mood: g.wild.mood || null, herdCalled: !!g.wild.herdCalled,
            herd: herd.map((c) => ({ state: c.state, d: +Math.hypot(c.ch.position.x - player.position.x, c.ch.position.z - player.position.z).toFixed(1), target: c.target === playerCombat,
              x: +c.ch.position.x.toFixed(1), y: +c.ch.position.y.toFixed(1), z: +c.ch.position.z.toFixed(1) })),
            at: [+player.position.x.toFixed(1), +player.position.y.toFixed(1), +player.position.z.toFixed(1)], him: [+g.ch.position.x.toFixed(1), +g.ch.position.z.toFixed(1)],
            hollow: HOLLOW_AT ? [HOLLOW_AT.x, HOLLOW_AT.z] : null,
            d: +Math.hypot(g.ch.position.x - player.position.x, g.ch.position.z - player.position.z).toFixed(1) };
        },
        puffs38: () => puffs.length,
        // round 40: the disaster (on for a new game: `disaster40`), the world's mood, the rifts, the towns
        disaster40: (on) => { disasterOn = !!on; return disasterOn; },
        dis40: () => dis ? { stage: dis.stage, t: +dis.t.toFixed(1), rocks: dis.rocks.length, hounds: dis.hounds.filter((c) => !c.dead).length, houndsAll: dis.hounds.length,
          rift: !!dis.rift, wagon: !!(dis.wagon && dis.wagon.parent), people: dis.people.length, broken: dis.broken, wave: dis.wave, foes: dis.foes.filter((c) => !c.dead && cw.combatants.indexOf(c) >= 0).map((c) => ({ id: c.id, on: c.target === playerCombat ? 'you' : c.target && c.target.helper ? c.target.helper.id : null })),
          helpers: dis.helpers.map((h) => ({ id: h.helper.id, hp: h.health, max: h.maxHealth, down: h.dead, engaged: h.engaged, blow: +h.attack().damage.toFixed(1), at: [+h.ch.position.x.toFixed(1), +h.ch.position.z.toFixed(1)] })), row: dis.row, boss: (() => { const sp = worldBosses.at(DIS.boss); return sp && sp.fight ? { state: sp.fight.boss.state, dead: sp.fight.boss.dead, phase: sp.fight.phase } : null; })(),
          shake: +tremorLeft.toFixed(1), beacon: questLog.stage('o25_1'), flag: story.flags.has('disaster:done'), auras: auras.size,
          up: (() => { const r = landRespawn(player.position); return [Math.round(r.x), Math.round(r.z)]; })() } : null,
        killDis40: () => { if (!dis) return 0; let n = 0; for (const c of dis.hounds) if (!c.dead) { cw.kill(c, playerCombat); n++; } const sp = worldBosses.at(DIS.boss); if (dis.stage === 'boss' && sp && sp.fight && !sp.fight.boss.dead) { cw.kill(sp.fight.boss, playerCombat); n++; } handleCombatEvents(); return n; },
        // round 46
        menu46: () => { openMenu(); return mode; },
        skills46: () => { const b = [0, 1, 2].map((k) => playerCombat.ability(k)).find((a) => a && a.free); return { cls: inventory.cls, held: playerCombat.weaponId, first: b ? b.name : null }; },
        bodies46: () => (dis ? dis.foes : []).filter((c) => !c.dead).map((c) => { const a = creatureActors.find((x) => x.combatant === c); return { id: c.id, body: !!(a && a.vis && a.vis.root.visible && a.vis.root.parent) }; }),
        say46: (t) => { toast(t); return true; },
        quiet46: () => ({ quiet: quiet(), bubbles: bubbles.length, interact: !interactEl.hidden, toast: $('toast').classList.contains('show') ? $('toast').textContent : '' }),
        held46: () => { const w = inventory.worn('weapon'), m = INV.modOf(w); return { id: typeof w === 'string' ? w : w && w.id, r: m ? m.r : null }; },
        den46: (qid) => { const g = denGate(CD.quests[qid]), t = trackTarget(), row = document.querySelector(`#quest-tracker [data-q="${qid}"]`); return { locked: g.locked, low: g.low, tracker: row ? row.textContent : '', bar: !!(row && row.querySelector('.qbar')), target: t && t.label, tracked: atlas.tracked }; },
        track46: (id) => { atlas.track(id); renderTracker(); return atlas.tracked; }, enter46: (id) => { enterDen(id); return true; },
        inDen46: () => !!den.active,
        denClear46: () => { let n = 0; for (const r of den.rooms) for (const m of r.members) if (!m.dead) { cw.kill(m, playerCombat); n++; } if (den.chief && !den.chief.dead) cw.kill(den.chief, playerCombat); handleCombatEvents(); setTimeout(() => { const b = den.beastFight && den.beastFight.beast; if (b && !b.dead) { cw.kill(b, playerCombat); handleCombatEvents(); } }, 1500); return n; },
        bossHp44: () => { const sp = DIS && worldBosses.at(DIS.boss); return sp && sp.fight ? sp.fight.boss.health : null; },
        hurt44: (id, n) => { const h = dis && dis.helpers.find((x) => x.helper.id === id); if (h) { cw.dealDamage(dis.foes.find((c) => !c.dead) || playerCombat, h, n, { roll: false }); handleCombatEvents(); } return !!h; },
        wagon44: () => ({ broken: !!wagonLook, block: !!wagonBlock, people: ['o25_oswin', 'o44_lissa', 'event_o40_oswin', 'event_o40_lissa'].filter((id) => areaPeople.has(id)) }),
        mood40: (dread, hope) => { if (typeof dread === 'number') { moodOverride = { dread, hope: hope || 0 }; moodClock = 0; } else if (dread === null) { moodOverride = null; moodClock = 0; }
          return { dread: +moodShown.dread.toFixed(2), hope: +moodShown.hope.toFixed(2), target: moodNow, ash: ash.visible, fogFar: Math.round(scene.fog.far), sun: +sunMood.toFixed(2),
            fog: scene.fog.color.toArray().map((v) => +v.toFixed(2)), sky: sky.material.color.toArray().map((v) => +v.toFixed(2)) }; },
        scars40: () => SCARS.map((s) => ({ id: s.id, area: s.area, state: scarState(s), opens: s.opens_at, d: Math.round(Math.hypot(s.pos[0] - player.position.x, s.pos[2] - player.position.z)),
          look: scarLooks.has(s.id) ? scarLooks.get(s.id).userData.state : null, guards: (scarGuards.get(s.id) || []).filter((c) => !c.dead).length, x: s.pos[0], z: s.pos[2] })),
        scarOpen40: (id) => { scarForce.add(id); scarClock = 0; return true; },
        scarGuardsKill40: (id) => { const gs = scarGuards.get(id) || []; for (const c of gs) if (!c.dead) cw.kill(c, playerCombat); handleCombatEvents(); scarClock = 0; return gs.length; },
        // round 41: teach moments (on: `teach41`; what is up now; end it), the intro (on for a new game: `intro41`; play
        // it; where it is; jump to a beat, held for a picture), the narrator (on: `narr41`; a line now), the sound beds
        teach41: (on) => { teachOn = !!on; return teachOn; },
        teachNow41: () => teach ? { id: teach.id, wait: teach.wait, holes: teachHoles().map((h) => [Math.round(h.x), Math.round(h.y), Math.round(h.rx), Math.round(h.ry)]),
          card: teach.card ? teach.card.id : (teachCard.hidden ? null : 'teach-card'), title: teach.card ? $('unlock-title').textContent : $('teach-title').textContent,
          text: teach.card ? $('unlock-text').textContent : $('teach-text').textContent, how: $('teach-how').textContent, grey: !teachWrap.hidden, frozen: true, time: +cw.time.toFixed(2), queue: teachQueue.length } : null,
        teachEnd41: () => { endTeach(); return true; },
        teachForget41: () => { for (const f of [...story.flags]) if (f.startsWith('teach:') || f.startsWith('narr:')) story.flags.delete(f); return true; },
        intro41: (on) => { introOn = !!on; return introOn; },
        introPlay41: () => { playIntro(() => {}, true); return true; },
        introNow41: () => intro ? { i: intro.i, t: +intro.t.toFixed(2), dur: +intro.dur.toFixed(2), ready: intro.ready, title: intro.title, beats: INTRO.beats.length,
          line: $('intro-line').classList.contains('on') ? $('intro-line').textContent : '', black: +getComputedStyle($('intro-black')).opacity, filter: canvas.style.filter,
          clips: Object.values(intro.clips).filter(Boolean).length, logo: $('intro-title').classList.contains('on'), mode,
          warm: intro.warm ? { done: intro.warm.done, at: intro.warm.i, of: intro.warm.list.length } : null, settling: !!intro.settle,
          settled: intro.settled ? { t: +intro.settled.t.toFixed(2), still: +intro.settled.still.toFixed(2) } : null, fade: $('intro-black').style.transition } : { mode, on: introOn },
        introAt41: (i, k = 0.5, hold = true) => { if (!intro) return false; if (intro.warm) intro.warm.done = true; intro.ready = true; introBeat(i); intro.settle = null; intro.t = k * intro.dur; intro.spoke = true; intro.hold = hold;
          introBlack(0, 0.01); const b = INTRO.beats[i]; $('intro-line').textContent = b ? introText(b) : ''; $('intro-line').classList.add('on'); return true; },
        introSkip41: () => { skipIntro(); return mode; },
        blocksNear41: (x, z, r = 20) => world.nearbyBlocks(x, z, r).filter((b) => Math.hypot(b.center.x - x, b.center.z - z) < r).map((b) => ({ at: [b.center.x, b.center.y, b.center.z].map((v) => +v.toFixed(1)), size: b.spec.size.map((v) => +v.toFixed(1)), yaw: +((b.spec.rot || [0, 0, 0])[1]).toFixed(0), tag: b.spec.tag || b.spec.kind || b.spec.id || '' })),
        bossDbg41: () => { const sp = worldBosses.at(DIS.boss); if (!sp || !sp.fight) return null; const f = sp.fight, c = f.boss; return { mood: f.mood, move: f.move && f.move.kind, d: +Math.hypot(c.ch.position.x - player.position.x, c.ch.position.z - player.position.z).toFixed(1), state: c.state, target: c.target === playerCombat, incoming: incoming().length, bf: !!c.bossFight, same: f.boss === c }; },
        introPeople41: () => [...areaPeople].filter(([k]) => k.startsWith('event_o41_')).map(([k, a]) => ({ id: k, at: [a.ch.position.x, a.ch.position.y, a.ch.position.z].map((v) => +v.toFixed(1)), vis: !!a.vis, shown: !!(a.vis && a.vis.root.visible), root: a.vis ? [a.vis.root.position.x, a.vis.root.position.y, a.vis.root.position.z].map((v) => +v.toFixed(1)) : null })),
        narr41: (on) => { narrOn = !!on; return narrOn; },
        narrate41: (key) => { narrAt = -1e9; narrBusy = false; if (key && CD.narrator.keys[key]) story.flags.delete('narr:' + key); const ok = narrate(key || 'level_up'); return { ok, text: narrEl.textContent, shown: !narrEl.hidden }; },
        voice41: async (id) => { sound.start(); const b = await sound.clip(id || 'i1'); return b ? { secs: +b.duration.toFixed(2), rate: b.sampleRate } : null; },
        beds41: () => sound.bedLevels(),
        sounds41: () => { const n = []; for (const k of ['step', 'land', 'jump', 'swing', 'bowstring', 'cast', 'crunch', 'yelp', 'die', 'roar', 'loot', 'freeze', 'unfreeze', 'execute', 'boom']) { try { sound[k](k === 'loot' ? 4 : undefined); n.push(k); } catch (e) { n.push(k + ': ' + e.message); } } for (const u of ['open', 'close', 'tab', 'tick', 'deny', 'pick']) sound.ui(u); for (const g of ['grass', 'stone', 'wood', 'sand', 'water', 'snow', 'hoof']) sound.step(g); return n; },
        // round 42: strikes and the combo, a foe's guard, the grass, the clues, the leader, word by runner, the deals
        strike42: () => doStrike(), combo42: () => ({ step: playerCombat.comboStep, at: playerCombat.comboAt, n: +comboEl.dataset.n || 0, swings: playerCombat.swings }),
        guard42: () => { const t = playerCombat.target; return t ? { name: t.name, poise: Math.round(t.poise || 0), max: t.guardMax(), broken: t.broken(), staggered: t.staggered(), hp: Math.round(t.health), max_hp: t.maxHealth, bar: !guardBars[0].hidden } : null; },
        grass42: () => ({ tufts: grass.count, blooms: grass.blooms, cells: grass.cells.size, todo: grass.todo.length }),
        clues42: (id) => ({ things: (clueThings.get(id) || []).map((t) => [t.x, t.z, t.group.visible]), seen: questLog.clues(id), reach: inReach && inReach.kind }),
        leader42: (id) => { const c = leaders.get(id); return c ? { name: c.name, dead: c.dead, elite: !!c.elite, state: c.state, hp: c.health } : null; },
        kill42: (id) => { const c = leaders.get(id); if (c && !c.dead) cw.kill(c, playerCombat); handleCombatEvents(); return !!c; },
        fell42: (sp) => { const c = wilds.summon({ level: 1, members: [], species: sp, pos: [player.position.x, 0, player.position.z], r: 10, packState: { alert: true, dart: null, dartUntil: 0 } }, sp, [player.position.x + 3, 0, player.position.z], playerCombat); handleCombatEvents(); cw.kill(c, playerCombat); handleCombatEvents(); return true; },
        // (a studio: people side by side on a plain ground, for looking at them; o.pose: a function of the joints)
        lookOf42: (id) => lookOf(id),
        studio42: (looks, o = {}) => {
          looks = looks.map((L) => (L.foe ? Object.assign({}, lookOf(L.foe), L) : L));
          const sc = new THREE.Scene(); sc.background = new THREE.Color(0.32, 0.35, 0.38);
          sc.add(new THREE.HemisphereLight(0xcfe0ff, 0x6a5a48, 0.9)); const sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(3, 5, 5); sc.add(sun);
          const W = canvas.width, H = canvas.height, cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 100), gap = o.gap || 1.15, n = looks.length;
          let tris = 0;
          looks.forEach((L, i) => {
            const v = L.creature ? buildCreature(L.creature) : buildLook(L); v.root.position.set((i - (n - 1) / 2) * gap, 0, 0); v.root.rotation.y = L.yaw === undefined ? (o.yaw || 0) : L.yaw;
            if (L.weapon) setWeaponVisual(v, L.weapon);
            if (L.anim && v.joints) { const ch = Object.assign({ state: 'ground', facingYaw: 0, velocity: { x: 0, y: 0, z: 0 }, def: { sprint_speed: 7 }, getHorizontalSpeed: () => L.anim.speed || 0, getFacingDirection: () => ({ x: 0, z: 1 }) }, L.anim); if (L.anim.speed) ch.velocity = { x: 0, y: 0, z: L.anim.speed }; if (L.anim.style) ch.combat = { cw: { time: 1 }, weapon: () => ({ style: L.anim.style }), target: { dead: false }, engaged: true, state: 'hostile', action: L.anim.t === undefined ? null : { type: 'attack', style: L.anim.style, variant: L.anim.variant || 0, t: L.anim.t, hitAt: 0.3, duration: 0.7 } }; const an = new S.CharacterAnimator(ch, v.joints, v.hipsY); if (L.anim.idle !== undefined) an.idle = L.anim.idle; if (L.anim.phase !== undefined) an.phase = L.anim.phase; for (let k = 0; k < (L.frames || 40); k++) an.process(1 / 60); v.visual.position.z = an.lunge; }
            sc.add(v.root); tris += (v.bodyTris || 0) + (v.gearTris || 0); });
          const h = o.h || 1.95, dist = Math.max(h / 2 / Math.tan(12 * Math.PI / 180), n * gap / 2 / Math.tan(12 * Math.PI / 180) / cam.aspect) * 1.03;
          cam.position.set(0, (o.y || h / 2) + 0.25, dist); cam.lookAt(0, o.y || h / 2 - 0.03, 0);
          renderer.setRenderTarget(null); renderer.render(sc, cam); const url = canvas.toDataURL('image/jpeg', 0.92);
          return { url, tris };
        },
        // (a quest put on, whatever comes before it; `left` < 0: that many still to do)
        forceQuest42: (id, left) => { questLog.state[id] = { stage: 'active', count: left < 0 ? CD.quests[id].goal.count + left : 0 }; atlas.track('quest:' + id); questSpotsAt = 0; afterQuest(); return true; },
        send42: (id) => sendWord(id), canSend42: (id) => canSend(id), interact42: () => { interact(); return true; }, talk42: (g) => { openDialog(g); return [...dialogActions.querySelectorAll('button')].map((b) => b.textContent); },
        towns40: () => TOWNS40.map((t) => ({ id: t.id, area: t.area, state: townState(t), look: townLooks.has(t.id) ? townLooks.get(t.id).userData.state : null, parts: townLooks.has(t.id) ? townLooks.get(t.id).children.length : 0,
          d: Math.round(Math.hypot(t.pos[0] - player.position.x, t.pos[1] - player.position.z)), x: t.pos[0], z: t.pos[1] })).sort((a, b) => a.d - b.d).slice(0, 4),
        chapter40: (area, on = true) => { if (on) story.flags.add('chapter:' + area); else story.flags.delete('chapter:' + area); townClock = 0; return true; },
        // round 39: the parry (press it; what it has done; the stars over foes about to hit you), falls, the unlocks,
        // whether the Lab's tools show
        parry39: () => doParry(),
        parried39: () => ({ parries: playerCombat.parries || 0, parrying: cw.parrying(playerCombat), riposte: playerCombat.riposteUntil > cw.time, stars: cueStars.size,
          arc: !!parryArc, res: +playerCombat.res.toFixed(1) }),
        fallFrom39: (h) => { const p = player.position; teleport([p.x, world.groundY(p.x, p.z) + h, p.z]); return true; },
        fall39: () => lastFall,
        gate39: (on) => { unlockGate = !!on; return unlockGate; },
        unlocked39: () => Object.fromEntries(UNLOCKS.map((u) => [u.id, unlocked(u.id)])),
        unlocksAt39: (level) => { unlocksAt(level); if (unlockQueue.length) { clearTimeout(unlockTimer); showUnlock(true); } return { shown: !$('unlock').hidden, title: $('unlock-title').textContent, next: $('unlock-next').textContent }; },
        lab39: () => ({ lab: LAB, tabs: [...document.querySelectorAll('#settings .tabs .pick')].filter((b) => b.offsetParent !== null).map((b) => b.textContent) }),
        coins39: (n) => { if (typeof n === 'number') { inventory.coins = n; afterInventory(); } return inventory.coins; },
        // (a check's player: hit for next to nothing, so a level-55 lord's moves can be watched at level 1)
        sturdy38: () => { const base = playerCombat.takenMultiplier; if (!playerCombat.sturdy38) { playerCombat.sturdy38 = true; playerCombat.takenMultiplier = (a, b) => base(a, b) * 1e-4; } return true; },
        // the game written to a save and read back (what you ate keeps working)
        resave38: () => { applyGame(JSON.parse(JSON.stringify(gameSnapshot()))); afterInventory(); return inventory.meals(cw.time).map((m) => ({ id: m.id, effect: m.effect, left: Math.round(m.left), n: m.n })); },
        count: (id) => inventory.count(id),
        fallen: () => ({ shown: !fallenEl.hidden, rows: [...document.querySelectorAll('#fallen-list .fallen-row')].map((b) => b.textContent), dead: playerCombat.dead, hold: !!cw.holdRevive }),
        // round 30: the fog, where to go, the water
        fog: () => ({ share: +atlas.seenShare().toFixed(4), rev: atlas.fogRev, seen: (x, z) => atlas.seen(x, z) }),
        seen: (x, z) => atlas.seen(x, z),
        whereToGo: () => whereToGo().map((w) => ({ id: w.id, kind: w.kind, title: w.title, sub: w.sub, x: Math.round(w.x), z: Math.round(w.z) })),
        water: (x, z) => (frontier ? { depth: +frontier.depthAt(x, z).toFixed(2), deep: frontier.deepSea(x, z), level: frontier.waterAt(x, z) } : null),
        ruinShore: () => ruinShore(player.position),
        ruins: () => WORLD.frontier.parts.filter((P) => P.id.startsWith('ruin30_')).map((P) => ({ id: P.id, x: P.centre[0], z: P.centre[2], built: !!(fr && fr.parts.find((pp) => pp.P === P && pp.group)) })),
        mapMarks: () => wmHit.map((h) => h.id),
        tracked: () => atlas.tracked,
        mapAll: (on) => { wmAll = !!on; $('wm-all').setAttribute('aria-pressed', String(wmAll)); if (!wmEl.hidden) { drawWorldMap(); renderWorldList(); } },
        stagger: (secs = 3) => { const t = playerCombat.target || cw.nearestEnemy(playerCombat, { maxDist: 30 }); if (!t) return null; t.health = Math.max(1, t.maxHealth * 0.2); t.staggerUntil = cw.time + secs; cw.stun(t, secs); return t.name; },
        finish: () => { const t = playerCombat.finishable(); return t ? { r: playerCombat.finish(t), who: t.name } : null; },
        foe: () => { const t = playerCombat.target; return t ? { name: t.name, dead: t.dead, hp: Math.round(t.health), staggered: t.staggered() } : null; },
        hp: () => ({ hp: Math.round(playerCombat.health), max: playerCombat.maxHealth }),
        provoke: () => { playerCombat.lastFight = cw.time; playerCombat.engaged = true; return playerCombat.inCombat(); },   // (28: a fight starts, for a test)
        denInfo: () => ({ id: den.active ? den.id : null, heroic: !!den.heroic, levels: cw.combatants.filter((c) => c.den && !c.dead).map((c) => c.level) }),
        fare: (a, b) => fareOf(WD.stone(a), WD.stone(b)),
        stoneTravel: (a, b) => { atlas.touchStone(a); atlas.touchStone(b); wmFrom = WD.stone(a); const before = inventory.coins; const ok = travelTo(WD.stone(b)); return { ok, paid: before - inventory.coins }; },
        give: (x, n = 1) => { const ok = inventory.add(x, n); afterInventory(); return ok; },   // (28a: an item in the bag, for a test)
        hurt: (n) => { playerCombat.health = Math.max(1, playerCombat.health - n); return Math.round(playerCombat.health); },   // (27c: a potion to drink)
        view: (turn = 0) => { rig.yaw = player.facingYaw + turn; return true; },
        // round 27: the big titles, as the page shows them
        banner: (kind) => { if (kind === 'quest') questBanner(CD.quests.story_19); else { const A = WD.AREAS.find((a) => a.id === 'drowned_coast'); zoneBanner(A.name, `Levels ${A.levels[0]} to ${A.levels[1]}`, A.blurb); } return true; },
        storyStep: (id) => { $('story-pick').value = id; $('story-go').click(); return questLog.stage(id); },
        finishActive: () => { for (const [id, q] of Object.entries(CD.quests)) if (questLog.stage(id) === 'active') {
          const g = q.goal; for (let n = 0; n < (g.count || 1) && questLog.stage(id) === 'active'; n++) {
            if (g.clues) { for (let k = 0; k < g.clues.length; k++) questLog.onClue(id, k); } else if (g.kind === 'reach') questLog.onReach(g.place); else if (g.kind === 'clear') questLog.onClear(g.dungeon);
            else if (g.kind === 'defeat') questLog.onDefeat(Object.assign({ questLeader: id }, g.faction ? { profile: { group: g.faction } } : { wild: { species: g.species } }));
            else if (g.kind === 'find') questLog.onFind(id);
          } } afterQuest(); return questLog.tracked().map((t) => t.id + ':' + (t.ready ? 'ready' : 'active')); },
        talkTo: (gid) => { openDialog(gid); return !dialogEl.hidden; },
        setMeter: (v) => { story.meter = v; return story.leaning(); },
        tremor: () => { tremorNow(mainDone(), true); return tremorAmp; },
        interact: () => interact(),
        target: () => { nextTarget(); return playerCombat.target ? (playerCombat.target.name || playerCombat.target.id) : null; },
        killLord: (id) => { const sp = worldBosses.at(id); if (sp && sp.fight && sp.fight.boss && !sp.fight.boss.dead) { cw.kill(sp.fight.boss, playerCombat); return true; } return false; },
        // round 22: the world map's view
        wm: () => ({ open: !wmEl.hidden, zoom: +wmZoom.toFixed(2), cx: wmCx === null ? null : Math.round(wmCx), cz: wmCz === null ? null : Math.round(wmCz), w: wmCanvas.width, h: wmCanvas.height }),
        shopStock: (tid, id) => ({ left: shopStock.left(tid, id), next: shopStock.nextIn(tid, id), saved: shopStock.save() }),
        den: (id) => { enterDen(id); return !!DUNGEONS[id]; },
        traderPos: () => (traderActor ? [traderActor.ch.position.x, traderActor.ch.position.y, traderActor.ch.position.z] : null),
        openShopOf: (id) => { for (const [, T] of traderOf) if (T.id === id) { shopTrader = T; setShop(true); return true; } return false; },
      };
    }
    // Round 14b (owner: "text gets stuck on screen, no more actions can be taken"): each part of a frame
    // runs on its own, so a mistake in one (it was the loot glow) never stops the rest: you can still move,
    // the camera follows and the screen is drawn. The first error of each part is kept in the console
    // and said once on screen.
    function reportOnce(part, err) {
      const msg = (err && err.message) || String(err), key = part + ':' + msg;
      if (frameErrors.has(key)) return;
      frameErrors.add(key);
      console.error(part, err);
      noteProblem(part, msg, err && err.stack);
      if (frameErrors.size <= 3) try { toast(`A small problem in the game (${part}). It goes on; Settings → Game → Problems has the details.`); } catch (e) { /* no toast */ }
    }
    function guard(part, fn) { try { fn(); } catch (err) { reportOnce(part, err); } }
    // a loading screen never stays up for good (round 14b)
    let travelSince = 0;
    function travelWatch(now) {
      if (!travelling) { travelSince = 0; return; }
      if (!travelSince) travelSince = now;
      if (now - travelSince > 9000) {
        travelling = false; travelSince = 0;
        travelEl.classList.add('done'); setTimeout(() => { travelEl.hidden = true; }, 380);
        noteProblem('loading screen', 'it stayed up: taken down');
      }
    }
    let lastDrawn = -1e9;
    function frame(now) {
      requestAnimationFrame(frame);
      // (round 25) no more frames than the power setting asks for: a frame that comes too soon is skipped (3 ms of
      // slack, so 30 a second on a 60 Hz screen is every other one, not now and then two in a row)
      // (behind the menu, or with the world map over the view, 30 frames are plenty, whatever the setting)
      const cap = (mode !== 'play' && mode !== 'intro') || !wmEl.hidden ? Math.min(POWER[power].fps || 60, 30) : POWER[power].fps;
      if (cap && now - lastDrawn < 1000 / cap - 3) return;
      lastDrawn = now;
      travelWatch(now);
      questLog.path = inventory.cls; questLog.level = progress.level;          // (round 23: path and level quest lines)
      try { frameBody(now); } catch (err) {
        const msg = (err && err.message) || String(err);
        if (!frameErrors.has(msg)) {
          frameErrors.add(msg);
          console.error(err);
          noteProblem('frame', msg, err && err.stack);
          try { toast(`Something went wrong (${msg.slice(0, 90)}). The game goes on: Settings → Game → Problems has the details.`); } catch (e) { /* no toast */ }
        }
        try { renderer.render(scene, camera); } catch (e) { /* nothing more to do */ }
      }
    }
    function frameBody(now) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      pollGamepad(dt);

      // The world only moves while you play (the main menu and character creation pause it).
      const playing = mode === 'play' && !travelling;      // (a loading screen stops the world too)
      // (round 29: a hit's weight stops the world for a blink; a Ranger's finisher slows it)
      // (round 41: a teach moment stops it: no steps, nothing moves but the camera and the stars)
      const timeScale = teach ? 0 : hitStop > 0 ? 0.05 : slowMo > 0 ? 0.35 : 1;
      const fdt = teach ? 0 : dt;
      hitStop = Math.max(0, hitStop - dt); slowMo = Math.max(0, slowMo - dt);
      gameDt = dt * timeScale;
      accumulator = playing ? accumulator + dt * timeScale : 0;
      if (playing) {
        played += dt;
        autosaveIn -= dt;
        if (autosaveIn <= 0) { autosaveIn = 20; saveGame(); }
      } else if (mode === 'title') {
        rig.yaw += dt * 0.07;                        // a slow turn round your character behind the menu
      }
      let steps = 0;
      while (accumulator >= STEP && steps < 5) {
        for (const a of actors) a.prev = V.copy(a.ch.position);
        for (const a of creatureActors) if (a.ch) a.prev = V.copy(a.ch.position);
        cw.holdAggro = den.active;                   // (round 33: in a dungeon a foe after you never gives up)
        world.step(STEP);
        guard('pickups', () => pickups.update(cw.time, player.position));
        if (den.active) guard('dungeon', () => den.update(STEP));
        guard('events', handleEvents);
        guard('dungeon events', handleDenEvents);
        const fell = fellThrough();
        if (fell) {
          if (den.active) { const a = denArrival(); teleport([a.x, a.y, a.z], DUNGEONS[den.id].arrive.yaw, 'Back at the way in.'); }
          else if (fell === 'ground') { player.position.y = groundUnder() + 0.3; player.velocity = V.make(); }
          else respawn('You fell off the world. Back at the start.');
        }
        accumulator -= STEP;
        steps++;
      }
      if (steps === 5) accumulator = 0;
      const alpha = accumulator / STEP;

      const camAt = rig.pivot;
      for (const a of actors) guard('people', () => {
        const p = a.prev, c = a.ch.position;
        // (round 21: with foes almost everywhere, people far off are not drawn: 95 m, 75 on a phone)
        if (a !== playerActor) {
          const far = Math.hypot(c.x - camAt.x, c.z - camAt.z) > (coarse ? 75 : 95);
          a.vis.root.visible = !far && !(a.combatant && a.combatant.vanish);      // (round 38: a boss vanished, about to come out behind you)
          if (!a.vis.root.visible) return;
        }
        // (round 13: a person boss leaping, `lift` m up: bossfight.js)
        a.vis.root.position.set(p.x + (c.x - p.x) * alpha, p.y + (c.y - p.y) * alpha + ((a.combatant && a.combatant.lift) || 0), p.z + (c.z - p.z) * alpha);
        a.vis.visual.rotation.y = a.ch.facingYaw;
        if (a === playerActor && (ride.on || ride.k > 0.002)) placeRide(a, dt);            // (round 28: up on your mount)
        if (a.vis.dummy) {
          // Dummies wobble on their post when hit.
          const k = a.combatant ? a.combatant.hitFlash / 0.25 : 0;
          a.vis.joints.Hips.rotation.x = Math.sin(cw.time * 26) * 0.12 * k;
          return;
        }
        a.anim.process(gameDt);
        a.vis.model.rotation.y = a.anim.spin || 0;
        // Vesh Sandscar's Sand Whirl: one fast turn (dungeon.js sets c.spin when it lands)
        const spun = a.combatant && a.combatant.spin ? cw.time - a.combatant.spin : 9;
        if (spun < 0.5) a.vis.model.rotation.y += (spun / 0.5) * Math.PI * 2;
        a.vis.model.position.z = a.anim.lunge || 0;   // step-in of an attack (visual only)
      });
      guard('creatures', () => updateCreatures(alpha));
      guard('shots', updateProjectiles);
      guard('effects', () => updateEffects(fdt));
      guard('warnings', () => updateTelegraphs(fdt));
      guard('mood', () => updateMood(dt));                  // (round 40: the world's look, the rifts, the towns, the disaster)
      guard('scars', () => updateScars(fdt));
      guard('towns', () => updateTowns(fdt));
      guard('disaster', () => { updateDisaster(fdt); updateWagon(fdt); });
      guard('auras', () => updateAuras());
      guard('boss moves', () => updateLooks38(fdt));
      guard('parry', () => updateParry38(fdt));
      guard('sound 41', () => updateSound41(dt));          // (round 41: steps, the beds)
      guard('falls', () => updateFall());
      player.speedScale = inventory.speedMultiplier(cw.time) * statSpeed * (ride.on && ride.vis ? ride.vis.speed : 1) *     // Swiftwind Brew, Agility, a mount
        (playerCombat.snareUntil > cw.time ? playerCombat.snareSlow : 1);                                                   // (round 38: held by a boss's net)
      const rp = playerActor.vis.root.position;
      follow.position = V.make(rp.x, rp.y, rp.z);
      if (settings.follow && playing) followCamera(dt);
      const cam = rig.update(dt, world);
      camera.position.set(cam.x, cam.y, cam.z);
      camera.lookAt(rig.pivot.x, rig.pivot.y, rig.pivot.z);
      if (intro) guard('intro', () => updateIntro(dt));     // (round 41: the intro holds the camera)
      if (shake > 0 && !intro) {     // the ground shakes when Old Greyhorn stomps near you
        camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake;
        shake = Math.max(0, shake - dt * 0.9);
      }
      sky.position.copy(camera.position);
      const t = now / 1000;
      wind.time.value = t;
      guard('plants', () => updateLod(t));
      guard('grass', () => { waterTime.value = t; updateGrass(); });      // (round 42)
      guard('air', () => { updateMotes(fdt, t); updateFlies(t); updateClouds(t); });
      guard('loot', () => updatePickupVisuals(fdt, t));
      for (const f of SAFE_UPDATES) guard(f.name, () => f(fdt, t));
      if (mode === 'play' && !den.active) guard('map', () => updateAtlas(dt));
      guard('pick-up button', () => updateReach(dt));
      if (mode === 'play') guard('gathering and building', () => { updateGathering(dt); updateNodeVisuals(dt, t); updatePieceVisuals(dt); updateBuild(); });
      guard('wild sounds', handleWildEvents);
      guard('sound', () => sound.update(t));
      fireMaterial.color.setScalar(0.86 + 0.14 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1.3));
      glyphMaterial.color.setScalar(0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 1.6)));
      runeAwake.color.setRGB(...STONE_PORTAL.map((c) => c * (0.75 + 0.25 * Math.sin(t * 2.1))));      // (round 15c: waystones you touched)
      sun.target.position.copy(rp);
      sun.position.copy(rp).add(SUN_OFFSET);
      guard('lights', () => updateDenLights(t, rp));
      if (playing || mode === 'play') guard('minimap', () => updateMinimap(dt));

      if (pathView) guard('paths', () => drawPathView(dt, t)); else renderer.render(scene, camera);
      drawInfo.calls = renderer.info.render.calls; drawInfo.triangles = renderer.info.render.triangles;
      guard('resolution', () => adaptResolution(dt, t));
      guard('hud', () => updateHud(dt));
      guard('fight hud', updateCombatHud);
      guard('potions', updateBuffs);
      guard('name plates', updatePlates);
      guard('numbers', () => updateFloats(fdt));
      guard('teach', () => updateTeach(dt));                // (round 41: the holes follow what they show)
      guard('track mark', updateTrackMark);
      if (!wmEl.hidden && (wmTimer -= dt) < 0) { wmTimer = 0.5; guard('world map', drawWorldMap); }
      if (firstFrame) { firstFrame = false; $('loading').classList.add('gone'); setTimeout(() => { $('loading').hidden = true; }, 650); }
    }
    requestAnimationFrame(frame);
  }

  const hot = window.claude && window.claude.hot;
  // (round 20: the loading screen is drawn first, then the world is built behind it)
  const later = (fn) => requestAnimationFrame(() => setTimeout(fn, 30));
  if (hot && hot.ready) hot.ready((d) => later(() => start(d)));
  else later(() => start((hot && hot.data) || {}));
})();
