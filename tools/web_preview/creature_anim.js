// RPGx Lab: procedural animation for the wild creatures (tools/asset_gen/creatures.py rigs).
//
// pose(species, id, state, t, o) returns, for each joint, a rotation (rx, ry, rz: radians, applied
// in Y-X-Z order like everything else in the Lab), a position offset (dx, dy, dz, metres, in the
// parent joint's space) and a scale (sx, sy, sz). The Lab sets these on the creature's bones; the
// preview renderer (tools/asset_gen/preview_creatures.py) uses poseMatrices().
//
// States by body plan (see wildlife.js for when each is used):
//   quad (Mossback, Crag Horn, Thornhound): idle, graze, walk, run, flee, warn, charge, attack, hide, dead
//   mantis (Shardmantis): still, walk, run, strike (= attack), attack, dead
//   hexapod (Hollowback): idle, walk          flyer (Bellkite): glide, flap
//   2026-10-26, the dungeon beasts: roar and stunned on every fighting body plan; the hexapod (the
//   beetles) also run, charge, attack, warn and hide; a jaw (the Siltjaw) and mandibles (jaw_l, jaw_r)
//   open; o.sink (0..1) sinks the whole creature into the ground (burrowing, diving).
//   fish (Ribbonfin): swim                    hopper (hare): idle, hop
//   bird (songbird): idle, peck, hop, fly     butterfly: fly, rest
//   round 13, the raid: shade (the Shade Below): idle, walk, run, charge, warn, attack, roar, stunned, hide;
//   totem (pylons, anchors): it turns and bobs
// o: { speed (m/s), act (0..1 through an attack or warning), hit (0..1 flinch), deadFor (s), seed }
// Rotation signs (models face +Z, legs hang along -Y): rx > 0 tips a head down / swings a leg back;
// rz > 0 lifts a left (+X) wing or leg.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const pos = (v) => Math.max(0, v);

  function blank(sp) {
    const out = {};
    for (const j of sp.joints) out[j.n] = { rx: 0, ry: 0, rz: 0, dx: 0, dy: 0, dz: 0, sx: 1, sy: 1, sz: 1 };
    return out;
  }
  const has = (P, n) => Object.prototype.hasOwnProperty.call(P, n);

  // Falling over: roll onto the side and settle (all body plans).
  function dead(P, sp, o) {
    const e = smooth(0, 0.7, o.deadFor || 0);
    P.root.rz = 1.45 * e;
    P.root.dy = sp.radius * 0.55 * e;
    for (const n of Object.keys(P)) {
      if (n.startsWith('leg_')) P[n].rx += 0.35 * e * (n.endsWith('l') || n.endsWith('fl') || n.endsWith('bl') ? 1 : -1);
    }
    if (has(P, 'head')) P.head.rx += 0.3 * e;
  }

  function quad(P, sp, sid, state, t, o) {
    const h = sp.height;
    const seed = o.seed || 0;
    const speed = state === 'idle' || state === 'graze' || state === 'warn' || state === 'hide' || state === 'attack' ? 0 :
      Math.max(o.speed || 0, state === 'walk' ? 1.0 : 4.0);
    const freq = clamp(speed / (h * 1.15), 0.7, 3.4);
    const p = t * freq * TAU + seed * 7;
    const amp = clamp(0.16 + speed * 0.07, 0.16, 0.6);
    const gallop = speed > 4.5;
    const ph = gallop ? { fl: 0, fr: 0.35, bl: Math.PI, br: Math.PI + 0.35 } : { fl: 0, br: 0, fr: Math.PI, bl: Math.PI };
    if (speed > 0) {
      for (const k of ['fl', 'fr', 'bl', 'br']) {
        const leg = P['leg_' + k];
        if (!leg) continue;
        const s = Math.sin(p + ph[k]);
        leg.rx = -amp * s;
        const low = P['low_' + k];
        const lift = pos(Math.cos(p + ph[k]));
        if (low) low.rx = (k[0] === 'f' ? 0.9 : -0.7) * lift * amp * 1.6;
        else leg.dy = 0.04 * h * lift;
      }
      P.body.dy = -0.025 * h * Math.abs(Math.sin(p)) * (gallop ? 2 : 1);
      P.body.rx = gallop ? 0.06 * Math.sin(p * 2) : 0;
      if (P.head) P.head.rx = 0.07 * Math.sin(p * 2) + (state === 'charge' ? (P.jaw ? 0.08 : 0.55) : 0) + (state === 'flee' ? -0.12 : 0);
      if (P.tail) P.tail.ry = 0.25 * Math.sin(p);
    } else {
      const breath = Math.sin(t * 1.6 + seed * 3);
      P.body.dy = 0.006 * h * breath;
      if (P.tail) P.tail.ry = 0.18 * Math.sin(t * 1.1 + seed * 5);
    }
    switch (state) {
      case 'idle':
        if (P.head) { P.head.ry = 0.35 * Math.sin(t * 0.45 + seed * 9); P.head.rx = -0.06 + 0.04 * Math.sin(t * 0.7 + seed); }
        break;
      case 'graze': {
        // head down nibbling; now and then it lifts to look round
        const cycle = (t * 0.13 + seed) % 1;
        const up = smooth(0.78, 0.84, cycle) * (1 - smooth(0.94, 1.0, cycle));
        if (P.head) {
          P.head.rx = 0.8 * (1 - up) - 0.08 * up + 0.05 * Math.sin(t * 8.5) * (1 - up);
          P.head.ry = 0.3 * up * Math.sin(t * 0.9);
        }
        if (P.leg_fl) P.leg_fl.rx = -0.12 * (1 - up);
        if (P.leg_fr) P.leg_fr.rx = -0.08 * (1 - up);
        break;
      }
      case 'warn': {
        // head lowered toward you, horns forward, a front hoof stamping
        P.body.rx = -0.05;
        if (P.head) { P.head.rx = 0.48; P.head.ry = 0.06 * Math.sin(t * 2.3); }
        const stamp = pos(Math.sin(t * 5.5));
        if (P.leg_fl) P.leg_fl.rx = -0.45 * stamp;
        if (P.low_fl) P.low_fl.rx = 0.7 * stamp;
        P.body.dy += -0.02 * h;
        break;
      }
      case 'attack': {
        // rear back during the windup, then thrust the head forward
        const a = o.act || 0;
        const wind = smooth(0, 0.55, a) * (1 - smooth(0.55, 0.7, a));
        const hitp = smooth(0.55, 0.68, a) * (1 - smooth(0.75, 1.0, a));
        P.body.rx = -0.14 * wind + 0.12 * hitp;
        P.body.dz = -0.12 * wind + 0.3 * hitp;
        P.body.dy += 0.03 * h * wind;
        if (P.head) P.head.rx = -0.3 * wind + (sid === 'craghorn' || sid === 'greyhorn' ? 0.7 : 0.25) * hitp;
        if (P.leg_fl) P.leg_fl.rx = -0.3 * wind;
        if (P.leg_fr) P.leg_fr.rx = -0.3 * wind;
        break;
      }
      case 'roar': {
        // rears up, head high, mouth open (the beasts between their two phases)
        const k = smooth(0, 0.3, o.act === undefined ? 1 : o.act);
        P.body.rx = -0.16 * k;
        P.body.dy += 0.04 * h * k;
        if (P.head) { P.head.rx = -0.5 * k + 0.05 * Math.sin(t * 17) * k; }
        if (P.leg_fl) P.leg_fl.rx = -0.25 * k;
        if (P.leg_fr) P.leg_fr.rx = -0.25 * k;
        break;
      }
      case 'stunned': {
        // dazed: head down, swaying
        P.body.dy += -0.05 * h;
        P.body.rz = 0.06 * Math.sin(t * 3.1);
        if (P.head) { P.head.rx = 0.45; P.head.ry = 0.25 * Math.sin(t * 2.2); }
        break;
      }
      case 'hide': {
        // a Mossback pulls head, legs and tail into its shell and sinks to the ground
        const k = smooth(0, 0.35, o.act === undefined ? 1 : o.act);
        P.body.dy = -0.24 * h * k;
        for (const n of ['leg_fl', 'leg_fr', 'leg_bl', 'leg_br']) if (P[n]) P[n].sy = 1 - 0.7 * k;
        if (P.head) { P.head.dz = -0.32 * k; P.head.sx = P.head.sy = P.head.sz = 1 - 0.45 * k; }
        if (P.tail) P.tail.sx = P.tail.sy = P.tail.sz = 1 - 0.6 * k;
        P.body.rz = 0.03 * Math.sin(t * 9) * (o.hit || 0);
        break;
      }
      default:
        break;
    }
    // a jaw (the Siltjaw) opens to bite and to roar; a second tail joint follows the first
    if (P.jaw) {
      const a = o.act || 0;
      const bite = state === 'attack' ? smooth(0.2, 0.55, a) * (1 - smooth(0.62, 0.75, a)) : 0;
      P.jaw.rx = -0.55 * bite - (state === 'roar' ? 0.6 : state === 'warn' ? 0.35 : 0.03 + 0.03 * Math.sin(t * 0.9));
    }
    if (P.tail2 && P.tail) P.tail2.ry = P.tail.ry * 1.4 + 0.08 * Math.sin(t * 1.3 + seed);
  }

  function mantis(P, sp, state, t, o) {
    const speed = state === 'walk' ? Math.max(o.speed || 0, 1.5) : state === 'run' ? Math.max(o.speed || 0, 4.5) : 0;
    const freq = clamp(speed / 1.4, 0.9, 3.6);
    const p = t * freq * TAU;
    // at rest the forelimbs are held up, folded (the praying pose)
    for (const s of ['l', 'r']) { P['arm_' + s].rx = -0.15; P['blade_' + s].rx = 0.1; }
    if (speed > 0) {
      const groups = { fl: 0, br: 0, fr: Math.PI, bl: Math.PI };
      for (const k of Object.keys(groups)) {
        const sgn = k[1] === 'l' ? -1 : 1;
        const sw = Math.sin(p + groups[k]);
        P['leg_' + k].ry = sgn * 0.35 * sw;
        P['leg_' + k].rz = (k[1] === 'l' ? 1 : -1) * 0.25 * pos(Math.cos(p + groups[k]));
      }
      P.body.dy = -0.02 * Math.abs(Math.sin(p));
      P.abdomen.ry = 0.06 * Math.sin(p);
    }
    if (state === 'attack' || state === 'strike') {
      const a = o.act || 0;
      const wind = smooth(0, 0.6, a) * (1 - smooth(0.6, 0.72, a));
      const hitp = smooth(0.6, 0.72, a) * (1 - smooth(0.8, 1.0, a));
      P.neck.rx = -0.25 * wind + 0.3 * hitp;
      for (const s of ['l', 'r']) {
        P['arm_' + s].rx = -0.15 - 0.75 * wind + 0.9 * hitp;
        P['blade_' + s].rx = 0.1 - 1.0 * wind + 1.2 * hitp;
      }
      P.body.dz = 0.25 * hitp;
    }
    if (state === 'still') {
      // nothing moves at all: statue-still until prey comes close
    }
    if (state === 'warn' || state === 'roar') {
      // blades raised high, neck back
      const k = smooth(0, 0.3, o.act === undefined ? 1 : o.act);
      P.neck.rx = -0.35 * k;
      for (const s of ['l', 'r']) { P['arm_' + s].rx = -0.15 - 0.9 * k; P['blade_' + s].rx = 0.1 - 0.9 * k; P['arm_' + s].rz = (s === 'l' ? 0.25 : -0.25) * k; }
      if (state === 'roar') P.head.rx = -0.2 + 0.06 * Math.sin(t * 15);
    }
    if (state === 'stunned') {
      P.neck.rx = 0.35;
      P.body.rz = 0.07 * Math.sin(t * 3);
      for (const s of ['l', 'r']) { P['arm_' + s].rx = 0.3; P['blade_' + s].rx = 0.5; }
    }
  }

  function hexapod(P, sp, state, t, o) {
    const h = sp.height;
    const moving = state === 'walk' || state === 'run' || state === 'charge';
    const speed = moving ? Math.max(o.speed || 0, state === 'walk' ? 0.5 : 3.5) : 0;
    // legs step faster on a bigger beetle's longer stride only up to a point (tripod gait)
    const p = t * clamp(speed / (0.45 * Math.max(1, h)), 0.6, 3.2) * TAU;
    for (const j of sp.joints) {
      if (!j.n.startsWith('leg_')) continue;
      const left = j.n[4] === 'l', idx = +j.n[5];
      const groupA = (left && idx !== 1) || (!left && idx === 1);
      const ph = groupA ? 0 : Math.PI;
      if (speed > 0) {
        P[j.n].ry = (left ? -1 : 1) * 0.3 * Math.sin(p + ph);
        P[j.n].rz = (left ? 1 : -1) * 0.22 * pos(Math.cos(p + ph));
      }
    }
    P.body.dy = speed > 0 ? -0.015 * h * Math.abs(Math.sin(p)) : 0.008 * h * Math.sin(t * 1.2);
    P.head.ry = 0.12 * Math.sin(t * 0.6 + (o.seed || 0) * 4);
    P.head.rx = 0.05 * Math.sin(t * 1.7);
    let jaws = 0.08 + 0.05 * Math.sin(t * 1.1);          // mandibles: 0 shut, 1 wide open
    const a = o.act === undefined ? 1 : o.act;
    if (state === 'charge') { P.head.rx = 0.3; P.body.rx = 0.06; jaws = 0.2; }
    if (state === 'attack') {
      const wind = smooth(0, 0.55, a) * (1 - smooth(0.55, 0.7, a));
      const hitp = smooth(0.55, 0.68, a) * (1 - smooth(0.75, 1.0, a));
      P.body.dz = -0.08 * h * wind + 0.18 * h * hitp;
      P.body.rx = -0.08 * wind + 0.08 * hitp;
      P.head.rx = -0.25 * wind + 0.3 * hitp;
      jaws = 1.0 * wind + 0.1 * hitp;
    }
    if (state === 'warn' || state === 'roar') {
      // rears up on its back legs, mandibles wide
      const k = smooth(0, 0.3, a);
      P.body.rx = -0.22 * k;
      P.body.dy += 0.08 * h * k;
      P.head.rx = -0.3 * k + (state === 'roar' ? 0.05 * Math.sin(t * 16) : 0);
      jaws = 0.9 * k;
    }
    if (state === 'hide') {
      // legs drawn in, shell down on the ground
      const k = smooth(0, 0.35, a);
      P.body.dy = -0.3 * h * k;
      for (const j of sp.joints) if (j.n.startsWith('leg_')) P[j.n].sy = 1 - 0.6 * k;
      P.head.dz = -0.12 * h * k;
    }
    if (state === 'stunned') {
      P.body.dy = -0.06 * h;
      P.body.rz = 0.05 * Math.sin(t * 3.2);
      P.head.rx = 0.3;
      jaws = 0.5;
    }
    if (P.jaw_l) { P.jaw_l.ry = 0.65 * jaws; P.jaw_r.ry = -0.65 * jaws; }
  }

  function flyer(P, sp, state, t, o) {
    const seed = o.seed || 0;
    if (state === 'flap') {
      const p = t * 2.6 * TAU + seed * 5;
      P.wing_l.rz = 0.7 * Math.sin(p); P.wing_r.rz = -0.7 * Math.sin(p);
      P.tip_l.rz = 0.45 * Math.sin(p - 0.7); P.tip_r.rz = -0.45 * Math.sin(p - 0.7);
      P.body.dy = -0.05 * Math.sin(p);
    } else {
      const w = 0.04 * Math.sin(t * 1.3 + seed * 3);
      P.wing_l.rz = 0.12 + w; P.wing_r.rz = -0.12 - w;
      P.tip_l.rz = 0.08 + w; P.tip_r.rz = -0.08 - w;
    }
    P.tail.rx = 0.08 * Math.sin(t * 0.9 + seed);
    P.head.ry = 0.2 * Math.sin(t * 0.4 + seed * 2);
  }

  function fish(P, sp, state, t, o) {
    const p = t * clamp(1.4 + (o.speed || 0) * 2.5, 1.2, 5) * TAU + (o.seed || 0) * 6;
    P.body.ry = 0.14 * Math.sin(p);
    P.tail.ry = 0.65 * Math.sin(p - 0.9);
  }

  function hopper(P, sp, state, t, o) {
    if (state === 'hop') {
      const p = t * clamp(1.6 + (o.speed || 0) * 0.35, 1.6, 4) * TAU;
      const air = pos(Math.sin(p));
      P.body.dy = 0.14 * air;
      P.body.rx = -0.3 * Math.cos(p) * (Math.sin(p) > 0 ? 1 : 0.3);
      for (const s of ['l', 'r']) {
        P['hind_' + s].rx = 0.9 * pos(-Math.cos(p)) * (Math.sin(p) > 0 ? 1 : 0.2);
        P['fore_' + s].rx = -0.7 * air;
      }
      P.head.rx = 0.12 * Math.cos(p);
    } else {
      const sniff = pos(Math.sin(t * 0.8 + (o.seed || 0) * 7)) > 0.7 ? 0.06 * Math.sin(t * 22) : 0;
      P.head.rx = -0.1 + sniff;
      P.head.ry = 0.4 * Math.sin(t * 0.37 + (o.seed || 0) * 3);
      P.body.dy = 0.003 * Math.sin(t * 3);
    }
  }

  function bird(P, sp, state, t, o) {
    const seed = o.seed || 0;
    if (state === 'fly') {
      const p = t * 9 * TAU + seed * 4;
      P.wing_l.rz = 0.9 * Math.sin(p); P.wing_r.rz = -0.9 * Math.sin(p);
      P.body.rx = -0.25;
      return;
    }
    P.wing_l.rz = -1.25; P.wing_r.rz = 1.25;          // folded along the body
    P.wing_l.ry = 0.35; P.wing_r.ry = -0.35;
    if (state === 'peck') {
      const c = (t * 0.9 + seed) % 1;
      P.head.rx = 1.0 * smooth(0.6, 0.7, c) * (1 - smooth(0.75, 0.85, c));
      P.body.rx = 0.25 * smooth(0.55, 0.7, c) * (1 - smooth(0.75, 0.9, c));
    } else if (state === 'hop') {
      const p = t * 4 * TAU;
      P.body.dy = 0.03 * pos(Math.sin(p));
    } else {
      P.head.ry = 0.6 * Math.sin(t * 1.3 + seed * 5);
      P.head.rx = -0.15 * pos(Math.sin(t * 0.7 + seed));
    }
  }

  function butterfly(P, sp, state, t, o) {
    if (state === 'rest') {
      const w = 0.25 * pos(Math.sin(t * 0.8 + (o.seed || 0) * 6));
      P.wing_l.rz = 1.35 - w; P.wing_r.rz = -1.35 + w;
      return;
    }
    const p = t * 8.5 * TAU + (o.seed || 0) * 9;
    P.wing_l.rz = 0.35 + 0.95 * Math.sin(p); P.wing_r.rz = -0.35 - 0.95 * Math.sin(p);
    P.body.dy = 0.01 * Math.sin(p);
  }

  // Round 13 (the raid): the Shade, a shadow in a ragged shape that hangs just off the ground (joints
  // body, head, drape, arm_l/r, hand_l/r). idle: it breathes and sways; walk / run / charge: it leans
  // in and its cloak streams; warn: its arms rise (o.act); attack: a raking swipe; roar: arms flung
  // wide, head back; stunned: it sags; hide: it folds down into the floor.
  function shade(P, sp, state, t, o) {
    const seed = o.seed || 0, act = o.act || 0;
    const breathe = Math.sin(t * 1.3 + seed * 4);
    P.body.dy = 0.06 * breathe;
    P.drape.rz = 0.05 * Math.sin(t * 1.1 + seed);
    P.drape.rx = 0.06 * Math.sin(t * 0.9 + seed * 2);
    P.head.ry = 0.25 * Math.sin(t * 0.35 + seed * 3);
    P.arm_l.rz = 0.12 + 0.05 * breathe; P.arm_r.rz = -0.12 - 0.05 * breathe;
    P.hand_l.rx = 0.1 * Math.sin(t * 2.1); P.hand_r.rx = 0.1 * Math.sin(t * 2.3 + 1);
    if (state === 'walk' || state === 'run' || state === 'charge') {
      const k = state === 'walk' ? 0.5 : 1;
      P.body.rx = 0.22 * k;
      P.drape.rx -= 0.35 * k;
      P.arm_l.rx = -0.6 * k; P.arm_r.rx = -0.6 * k;
      P.arm_l.rz = 0.3 * k; P.arm_r.rz = -0.3 * k;
    }
    if (state === 'warn') {
      P.arm_l.rz = 0.12 + 1.5 * act; P.arm_r.rz = -0.12 - 1.5 * act;
      P.arm_l.rx = -0.4 * act; P.arm_r.rx = -0.4 * act;
      P.head.rx = -0.25 * act;
      P.body.dy += 0.25 * act;
    }
    if (state === 'attack') {
      const k = smooth(0.0, 0.5, act), back = 1 - smooth(0.6, 1.0, act);
      P.arm_l.rx = (-1.6 + 2.2 * k) * back; P.arm_r.rx = (-1.6 + 2.2 * k) * back;
      P.arm_l.rz = 0.5 * back; P.arm_r.rz = -0.5 * back;
      P.body.rx = 0.2 * k * back;
    }
    if (state === 'roar') {
      P.arm_l.rz = 1.7; P.arm_r.rz = -1.7;
      P.head.rx = -0.45;
      P.body.rx = -0.12;
      P.body.dy += 0.2 + 0.05 * Math.sin(t * 9);
    }
    if (state === 'stunned') {
      P.body.rx = 0.4; P.body.dy -= 0.3;
      P.head.rx = 0.5;
      P.arm_l.rz = -0.2; P.arm_r.rz = 0.2;
      P.body.rz = 0.08 * Math.sin(t * 2.6);
    }
    if (state === 'hide') {
      P.body.rx = 0.5; P.body.dy -= 0.6;
      P.arm_l.rz = -0.3; P.arm_r.rz = 0.3;
    }
  }

  // Round 13: a pylon or an anchor (the ward trick): it turns slowly and bobs.
  function totem(P, sp, state, t, o) {
    const seed = o.seed || 0;
    P.body.ry = t * 0.4 + seed * 6;
    P.body.dy = 0.04 * Math.sin(t * 1.7 + seed * 3);
  }

  // Round 26: the Ancients (the owner's models, rigid pieces: body, head, two arms with whatever they hold, two legs;
  // `robe`: one long skirt, so the legs do not stride). idle/graze/still, walk, run/charge/flee, warn/roar, attack (the
  // right arm strikes; a caster, `caster`, pushes both hands out), stunned, hide. They are tall and move slowly.
  function biped(P, sp, state, t, o) {
    const seed = o.seed || 0, act = o.act || 0, H = sp.height;
    const breathe = Math.sin(t * 1.25 + seed * 4);
    if (state === 'still') return;                            // (a sleeper: not even breathing, until it wakes)
    P.body.dy = 0.012 * H * breathe;
    P.head.ry = 0.22 * Math.sin(t * 0.31 + seed * 3);
    P.head.rx = 0.04 * Math.sin(t * 0.5 + seed);
    P.arm_l.rz = 0.03 + 0.02 * breathe; P.arm_r.rz = -0.03 - 0.02 * breathe;
    if (state === 'walk' || state === 'run' || state === 'charge' || state === 'flee') {
      const fast = state !== 'walk', f = (fast ? 1.5 : 0.95) * Math.max(0.7, Math.min(1.6, (o.speed || 2) / (fast ? 4.5 : 1.8)));
      const ph = t * f * TAU, s = Math.sin(ph), amp = fast ? 0.6 : 0.38;
      if (!sp.robe) { P.leg_l.rx = amp * s; P.leg_r.rx = -amp * s; }
      P.arm_l.rx = -0.55 * amp * s; P.arm_r.rx = 0.55 * amp * s;
      P.body.dy += 0.025 * H * Math.abs(Math.cos(ph));
      P.body.rx = fast ? 0.14 : 0.04;
      P.body.rz = (sp.robe ? 0.05 : 0.025) * s;
    }
    if (state === 'warn' || state === 'roar') {
      const k = state === 'roar' ? 1 : act;
      P.arm_r.rx = -1.9 * k; P.arm_r.rz = -0.25 * k;
      P.arm_l.rx = sp.caster ? -1.9 * k : -0.5 * k; P.arm_l.rz = sp.caster ? 0.25 * k : 0.15;
      P.head.rx = -0.18 * k; P.body.rx = -0.06 * k;
    }
    if (state === 'attack') {
      const k = smooth(0.0, 0.45, act), back = 1 - smooth(0.6, 1.0, act);
      if (sp.caster) {
        P.arm_l.rx = (-1.45 * k) * back - 0.1; P.arm_r.rx = (-1.45 * k) * back - 0.1;
        P.arm_l.rz = 0.15 * back; P.arm_r.rz = -0.15 * back;
        P.body.rx = -0.08 * k * back;
      } else {
        P.arm_r.rx = (-2.2 + 2.9 * k) * back; P.arm_r.rz = -0.3 * back;
        P.body.ry = (0.35 - 0.6 * k) * back; P.body.rx = 0.12 * k * back;
        P.arm_l.rx = 0.3 * k * back;
      }
    }
    if (state === 'stunned') { P.body.rx = 0.3; P.body.dy -= 0.04 * H; P.head.rx = 0.45; P.arm_l.rz = -0.1; P.arm_r.rz = 0.1; P.body.rz = 0.08 * Math.sin(t * 2.4); }
    if (state === 'hide') { P.body.rx = 0.4; P.body.dy -= 0.1 * H; if (!sp.robe) { P.leg_l.rx = -0.6; P.leg_r.rx = -0.6; } }
  }

  const PLANS = { quad, mantis, hexapod, flyer, fish, hopper, bird, butterfly, shade, totem, biped };

  function pose(sp, sid, state, t, o = {}) {
    const P = blank(sp);
    const plan = PLANS[sp.kind];
    if (state === 'dead') {
      if (plan === quad) quad(P, sp, sid, 'idle', 0, o); else if (plan) plan(P, sp, 'still', 0, o);
      dead(P, sp, o);
      return P;
    }
    if (plan === quad) quad(P, sp, sid, state, t, o);
    else if (plan) plan(P, sp, state, t, o);
    if (o.hit) { P.body.rz += 0.1 * o.hit; P.body.dz -= 0.06 * o.hit; }
    // burrowing or diving: the whole creature sinks into the floor, tipping forward as it goes
    if (o.sink) { P.root.dy -= sp.height * 1.15 * o.sink; P.root.rx += 0.25 * o.sink; }
    return P;
  }

  // ---- matrices (for the preview renderer and tests): each joint's world transform relative to bind
  function m4(rx, ry, rz, tx, ty, tz, sx, sy, sz) {
    const cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry), cz = Math.cos(rz), szn = Math.sin(rz);
    // R = Ry * Rx * Rz
    const r = [
      [cy * cz + syn * sxn * szn, -cy * szn + syn * sxn * cz, syn * cx],
      [cx * szn, cx * cz, -sxn],
      [-syn * cz + cy * sxn * szn, syn * szn + cy * sxn * cz, cy * cx],
    ];
    return [
      [r[0][0] * sx, r[0][1] * sy, r[0][2] * sz, tx],
      [r[1][0] * sx, r[1][1] * sy, r[1][2] * sz, ty],
      [r[2][0] * sx, r[2][1] * sy, r[2][2] * sz, tz],
      [0, 0, 0, 1],
    ];
  }
  function mul(a, b) {
    const out = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) out[i][j] += a[i][k] * b[k][j];
    return out;
  }
  function poseMatrices(sp, sid, state, t, o = {}) {
    const P = pose(sp, sid, state, t, o);
    const world = {}, out = {};
    for (const j of sp.joints) {
      const parent = j.parent ? sp.joints.find((x) => x.n === j.parent) : null;
      const local = parent ? [j.p[0] - parent.p[0], j.p[1] - parent.p[1], j.p[2] - parent.p[2]] : j.p.slice();
      const q = P[j.n];
      const L = m4(q.rx, q.ry, q.rz, local[0] + q.dx, local[1] + q.dy, local[2] + q.dz, q.sx, q.sy, q.sz);
      world[j.n] = parent ? mul(world[parent.n], L) : L;
      const W = world[j.n];
      // relative to bind: W * translate(-bindWorld)
      const B = [[1, 0, 0, -j.p[0]], [0, 1, 0, -j.p[1]], [0, 0, 1, -j.p[2]], [0, 0, 0, 1]];
      out[j.n] = [].concat(...mul(W, B));
    }
    return out;
  }

  const api = { pose, poseMatrices, PLANS: Object.keys(PLANS) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxCreatureAnim = api;
})(typeof window !== 'undefined' ? window : globalThis);
