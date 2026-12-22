// RPGx web preview: character animation (procedural, on the rigid body parts).
//
// The browser Lab is ahead of the Godot game here: systems/characters/character_animator.gd
// still has the older animation and gets this version when the owner asks for a Godot update.
//
// Layers, bottom to top:
//   1. gait      walk / run / sprint cycle (stride grows with speed, knees fold in the swing,
//                feet stay flat on the ground and roll off the toes, hips and shoulders
//                counter-rotate, the body bobs, leans into speed and banks into turns)
//                or the idle stance (breathing, slow weight shift); air and dash poses
//   2. weapon    carrying pose while exploring; combat stance and guard while fighting
//   3. action    attack and special clips: wind-up -> fast arc through the hit -> follow-through
//                -> recover. Swings alternate (forehand / backhand ...) and sweep sideways with
//                the chest and hips twisting, a step in and a small lunge of the whole body.
//   4. reactions flinch away from where a hit came from, stun wobble, falling over
//   5. finish    head keeps looking ahead, feet are kept flat (or rolled for toe-off)
//
// Rotations are [x, y, z] in radians, applied in Y-X-Z order; the model faces +Z.
// Negative X swings an arm or leg forward, positive X bends a knee, negative X bends an elbow.
// Positive Y turns a joint to the character's left. Negative Z lifts the right arm outward,
// positive Z the left arm. Positive X on a foot points the toes down; on a hand it tips the
// weapon forward along the arm. Extra keys: _bob (hips up/down, m), _lunge (whole body
// forward, m), _footL/_footR (foot angle relative to the ground).
(function (root) {
  'use strict';

  const S = root.RPGxSim || require('./sim.js');
  const STATE = S.STATE;
  const TAU = Math.PI * 2;

  const JOINT_NAMES = ['Hips', 'Spine', 'Neck', 'Head', 'ShoulderL', 'ShoulderR', 'ElbowL', 'ElbowR',
    'HipL', 'HipR', 'KneeL', 'KneeR'];
  // Animated when the body has them; never required.
  const OPTIONAL_JOINTS = ['Cape', 'CapeLow', 'Tail', 'TailTip', 'FootL', 'FootR', 'HandL', 'HandR'];
  const UPPER = ['Spine', 'Neck', 'Head', 'ShoulderL', 'ShoulderR', 'ElbowL', 'ElbowR', 'HandL', 'HandR'];
  const LOWER = ['Hips', 'HipL', 'HipR', 'KneeL', 'KneeR', '_footL', '_footR', '_bob'];

  // ------------------------------------------------------------- small helpers

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const smoothstep = (a, b, x) => smooth((x - a) / (b - a));
  const easeIn = (t) => { t = clamp(t, 0, 1); return t * t; };
  const easeOut = (t) => { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Bell curve on a circle: 1 at `centre`, fading to ~0 two widths away.
  const bump = (x, centre, width) => { const d = wrap(x - centre) / width; return Math.exp(-d * d); };

  function mixValue(a, b, t) {
    if (typeof a === 'number' || typeof b === 'number') return lerp(a || 0, b || 0, t);
    const pa = a || [0, 0, 0], pb = b || [0, 0, 0];
    return [lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t), lerp(pa[2], pb[2], t)];
  }
  // Mix two poses; a joint missing from one counts as zero.
  function blendPose(a, b, t) {
    const out = {};
    for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) out[k] = mixValue(a[k], b[k], t);
    return out;
  }
  // Blend `top` over `base` for the listed joints only (all joints in `top` when keys is null).
  function overlay(base, top, weight, keys) {
    if (!top || weight <= 0) return base;
    for (const k of Object.keys(top)) {
      if (keys && keys.indexOf(k) < 0) continue;
      base[k] = mixValue(base[k], top[k], weight);
    }
    return base;
  }
  function addTo(pose, key, v) {
    const p = pose[key] || [0, 0, 0];
    pose[key] = [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
  }

  // ------------------------------------------------------------- 1. gait

  // Metres travelled per full step cycle (left foot down to left foot down). Grows with speed,
  // so legs don't blur at a sprint: about 2 m walking, 3.6 m running, 5 m sprinting.
  const cycleLength = (speed) => 1.2 + 0.4 * speed;

  // `phase` is the left leg's place in the cycle: sin(phase) > 0 means the left thigh is forward.
  // The left foot lands at phase pi/2 and pushes off at -pi/2; the right leg is half a cycle later.
  function gaitPose(phase, speed, sprintSpeed, time) {
    const move = smoothstep(0.05, 1.2, speed);             // 0 standing ... 1 moving
    const run = smoothstep(2.4, 4.6, speed);               // 0 walking ... 1 running
    const sprint = smoothstep(6.6, Math.max(6.7, sprintSpeed), speed);
    const thighAmp = (0.42 + 0.3 * run + 0.2 * sprint) * move;
    const swingKnee = (0.8 + 0.75 * run + 0.35 * sprint) * move;
    const stanceKnee = (0.1 + 0.3 * run) * move;
    const toeOff = (0.3 + 0.3 * run) * move;
    const leg = (p) => {
      const s = Math.sin(p);
      const thigh = thighAmp * (s >= 0 ? s : 0.8 * s);    // reaches forward a little more than back
      const knee = swingKnee * bump(p, lerp(-0.2, -0.7, run), lerp(0.8, 0.9, run))
        + stanceKnee * bump(p, lerp(Math.PI * 0.62, Math.PI * 0.86, run), 0.6) + 0.04;
      const foot = toeOff * bump(p, -Math.PI / 2 + 0.25, 0.55) - 0.2 * move * bump(p, 0.45, 0.7);
      return { hip: -thigh, knee, foot };
    };
    const L = leg(phase), R = leg(phase + Math.PI);
    const s = Math.sin(phase);
    const pelvisYaw = -(0.08 + 0.08 * run) * move * s;     // the hip of the leg going forward leads
    const chestYaw = -pelvisYaw * 1.7;                     // shoulders turn the other way
    const lean = (0.05 + 0.2 * run + 0.14 * sprint) * move;
    const breathe = Math.sin(time * 2.2) * 0.025 * (1 - move);
    const shift = Math.sin(time * 0.55) * (1 - move);      // slow weight shift while standing
    // Walking, the body is highest over the planted leg; running, it is lowest there (it
    // compresses) and highest in the air between steps.
    const bob = lerp(-0.055 * Math.abs(s), 0.075 * (Math.abs(s) - 0.5), run) * move - 0.05 * run * move - 0.022 * (1 - move) - 0.006 * (1 - move) * Math.sin(time * 2.2);
    const armAmp = (0.3 + 0.32 * run + 0.18 * sprint) * move;
    const elbow = lerp(-0.34, -(0.3 + 1.05 * run + 0.15 * sprint), move);
    return {
      Hips: [0, pelvisYaw, 0.065 * Math.cos(phase) * move * (1 - 0.45 * run) + 0.035 * shift],
      Spine: [lean + breathe + 0.05 * (1 - move), chestYaw * 1.15, -0.04 * shift - 0.055 * Math.cos(phase) * move * (1 - 0.4 * run)],
      Head: [0.04 * (1 - move), 0.07 * Math.sin(time * 0.37) * (1 - move), 0],
      HipL: [L.hip - 0.09 * (1 - move), 0.16 * (1 - move), 0.045 + 0.085 * (1 - move)], HipR: [R.hip - 0.03 * (1 - move), -0.2 * (1 - move), -0.045 - 0.085 * (1 - move)],
      KneeL: [L.knee + 0.12 * (1 - move), 0, 0], KneeR: [R.knee + 0.08 * (1 - move), 0, 0],
      ShoulderL: [armAmp * s + breathe, -0.26 * run * Math.max(0, -s), 0.2 + 0.05 * run - breathe * 0.6],
      ShoulderR: [-armAmp * s + breathe, 0.26 * run * Math.max(0, s), -0.2 - 0.05 * run + breathe * 0.6],
      ElbowL: [elbow - 0.3 * run * Math.max(0, -s), 0, 0], ElbowR: [elbow - 0.3 * run * Math.max(0, s), 0, 0],
      _bob: bob, _footL: L.foot, _footR: R.foot,
    };
  }

  // In the air: legs tucked (less while falling), arms out for balance, toes pointing down.
  function airPose(verticalSpeed) {
    const tuck = verticalSpeed > 0 ? 1.0 : 0.6;
    return {
      Hips: [0, 0, 0], HipL: [-0.8 * tuck, 0, 0.05], KneeL: [1.2 * tuck, 0, 0], HipR: [-0.1, 0, -0.05], KneeR: [0.5, 0, 0],
      ShoulderL: [-0.4, 0, 0.6], ShoulderR: [0.3, 0, -0.65], ElbowL: [-0.7, 0, 0], ElbowR: [-0.5, 0, 0],
      Spine: [0.1, 0, 0], _footL: 0.35, _footR: 0.45,
    };
  }

  // Dash: low forward lunge, arms swept back.
  function dashPose() {
    return {
      Spine: [0.5, 0, 0], ShoulderL: [0.95, 0, 0.3], ShoulderR: [0.95, 0, -0.3],
      ElbowL: [-0.35, 0, 0], ElbowR: [-0.35, 0, 0], HipL: [-0.7, 0, 0], KneeL: [1.0, 0, 0],
      HipR: [0.65, 0, 0], KneeR: [0.6, 0, 0], _footL: 0.1, _footR: 0.6, _bob: -0.08,
    };
  }

  // Cape and tail follow-through. Positive X swings a hanging cape or tail backward.
  function secondaryPose(state, ratio, verticalSpeed, time) {
    let lift = ratio * 0.7;
    if (state === STATE.DASH) lift = 1.0;
    else if (state === STATE.AIR) lift = verticalSpeed < 0 ? 0.55 : 0.15;
    const flutter = Math.sin(time * 7) * 0.06 * Math.max(ratio, 0.2);
    const sway = Math.sin(time * 1.8) * 0.18 * (1 - 0.5 * ratio);
    return {
      Cape: [lift * 0.6 + flutter, 0, 0],
      CapeLow: [lift * 0.45 + Math.sin(time * 7 - 0.8) * 0.09 * Math.max(ratio, 0.2), 0, 0],
      Tail: [0.2 * ratio, sway, 0],
      TailTip: [0.15 * ratio, Math.sin(time * 1.8 - 0.9) * 0.3, 0],
    };
  }

  // ------------------------------------------------------------- 2. weapon poses

  // Carrying the weapon while exploring: replaces the weapon arm's elbow and wrist and calms its swing.
  const HOLD_POSES = {
    slash: { ElbowR: [-0.6, 0, 0], HandR: [-0.65, 0, 0] },
    stab: { ElbowR: [-0.5, 0, 0], HandR: [0.2, 0, 0] },
    thrust: { ElbowR: [-1.2, 0, 0], HandR: [-0.1, 0, 0] },
    overhead: { ShoulderR: [-0.2, 0, -0.05], ElbowR: [-0.95, 0, 0], HandR: [0.1, 0, 0] },
    staff: { ElbowR: [-1.3, 0, 0], HandR: [-0.1, 0, 0] },
    cast: { ElbowR: [-0.35, 0, 0] },
    aim: { ElbowR: [-0.45, 0, 0], HandR: [0, 0, 0] },
    bow: { ElbowL: [-1.3, 0, 0], HandL: [-0.2, 0, 0] },
  };
  // Which arm(s) carry the weapon (their running swing is reduced).
  const WEAPON_ARMS = { slash: 'R', stab: 'R', cast: 'R', aim: 'R', bow: 'L', thrust: 'LR', overhead: 'LR', staff: 'R' };

  // Fighting stance: feet apart, left foot forward, knees soft, hips turned for a right-handed fighter.
  const STANCE_LEGS = {
    Hips: [0, -0.38, 0], HipL: [-0.5, 0.1, 0.2], KneeL: [0.62, 0, 0], HipR: [0.18, -0.25, -0.24], KneeR: [0.52, 0, 0],
    _bob: -0.115, _footL: 0, _footR: 0,
  };
  const ARCHER_LEGS = {
    Hips: [0, -0.75, 0], HipL: [-0.18, 0, 0.17], KneeL: [0.2, 0, 0], HipR: [0.12, 0, -0.17], KneeR: [0.22, 0, 0],
    _bob: -0.03,
  };
  // Guard: the weapon ready in front while a fight is on (upper body).
  const GUARD_POSES = {
    slash: { Spine: [0.1, 0.28, 0], ShoulderR: [-0.6, -0.15, -0.2], ElbowR: [-1.35, 0, 0], HandR: [-0.25, 0, 0],
      ShoulderL: [-0.5, 0.35, 0.22], ElbowL: [-1.25, 0, 0] },
    stab: { Spine: [0.18, 0.3, 0], ShoulderR: [-0.75, 0.05, -0.12], ElbowR: [-1.55, 0, 0], HandR: [0.6, 0, 0],
      ShoulderL: [-0.7, 0.1, 0.18], ElbowL: [-1.6, 0, 0] },
    thrust: { Spine: [0.08, 0.05, 0], ShoulderR: [-0.15, 0.3, -0.25], ElbowR: [-1.25, 0, 0], HandR: [1.0, 0, 0],
      ShoulderL: [-0.85, 0.55, 0.05], ElbowL: [-0.55, 0, 0], HandL: [0, 0, 0] },
    overhead: { Spine: [0.08, 0.25, 0], ShoulderR: [-0.55, 0.05, -0.15], ElbowR: [-1.45, 0, 0], HandR: [-0.3, 0, 0],
      ShoulderL: [-0.75, -0.25, 0.1], ElbowL: [-1.2, 0, 0] },
    cast: { Spine: [0.05, 0.25, 0], ShoulderR: [-0.65, 0.1, -0.15], ElbowR: [-1.2, 0, 0], HandR: [0.2, 0, 0],
      ShoulderL: [-0.35, 0.2, 0.25], ElbowL: [-0.9, 0, 0] },
    staff: { Spine: [0.05, 0.25, 0], ShoulderR: [-0.35, 0.05, -0.12], ElbowR: [-1.35, 0, 0], HandR: [-0.1, 0, 0],
      ShoulderL: [-0.55, -0.3, 0.1], ElbowL: [-1.15, 0, 0] },
    aim: { Spine: [0.04, 0.25, 0], ShoulderR: [-1.45, 0.08, 0], ElbowR: [-0.2, 0, 0], HandR: [0.05, 0, 0],
      ShoulderL: [-1.3, -0.45, 0], ElbowL: [-0.85, 0, 0] },
    bow: { Spine: [0.02, 0.2, 0], ShoulderL: [-1.3, 0.75, 0.05], ElbowL: [-0.15, 0, 0], HandL: [0, 0, 0],
      ShoulderR: [-1.15, 0.65, -0.1], ElbowR: [-1.5, 0, 0] },
  };

  // ------------------------------------------------------------- 3. attack clips
  // Each style has a few variants that alternate swing by swing. A variant is three key poses:
  // wind (held at the end of the wind-up), contact (the moment of the hit) and follow (the
  // follow-through). Legs in the keys step in when standing; while running the legs keep running.

  const LEGS_STEP = { HipL: [-0.82, 0.05, 0.16], KneeL: [0.82, 0, 0], HipR: [0.5, -0.2, -0.2], KneeR: [0.26, 0, 0], _footR: 0.5 };
  const LEGS_LOAD = { HipL: [-0.3, 0, 0.2], KneeL: [0.34, 0, 0], HipR: [-0.12, -0.2, -0.24], KneeR: [0.78, 0, 0], _footL: -0.12 };
  const withLegs = (pose, legs) => Object.assign({}, legs, pose);

  const CLIPS = {
    slash: [
      { // forehand: arm out to the right, sweeping level across to the left, chest and hips turning
        wind: withLegs({ Hips: [0, -0.45, 0], Spine: [0.05, -0.8, 0.05], ShoulderR: [-0.15, -0.5, -1.3], ElbowR: [-0.45, 0, 0],
          HandR: [1.3, 0, 0], ShoulderL: [-0.75, 0.55, 0.25], ElbowL: [-1.15, 0, 0], _bob: -0.05 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.05, 0], Spine: [0.15, 0.1, -0.04], ShoulderR: [-0.15, 1.2, -1.35], ElbowR: [-0.12, 0, 0],
          HandR: [1.4, 0, 0], ShoulderL: [-0.25, 0.25, 0.3], ElbowL: [-0.9, 0, 0], _bob: -0.08, _lunge: 0.2 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.4, 0], Spine: [0.22, 0.8, -0.08], ShoulderR: [-0.1, 2.15, -1.2], ElbowR: [-0.6, 0, 0],
          HandR: [1.2, 0, 0], ShoulderL: [0.35, 0.15, 0.3], ElbowL: [-0.6, 0, 0], _bob: -0.07, _lunge: 0.14 }, LEGS_STEP),
      },
      { // backhand: cocked by the left shoulder, sweeping level back out to the right
        wind: withLegs({ Hips: [0, 0.35, 0], Spine: [0.05, 0.8, -0.05], ShoulderR: [-0.15, 2.0, -1.25], ElbowR: [-1.5, 0, 0],
          HandR: [1.2, 0, 0], ShoulderL: [-0.3, 0.2, 0.35], ElbowL: [-0.9, 0, 0], _bob: -0.05 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, -0.05, 0], Spine: [0.15, -0.12, 0.04], ShoulderR: [-0.15, 1.15, -1.35], ElbowR: [-0.1, 0, 0],
          HandR: [1.4, 0, 0], ShoulderL: [-0.5, 0.35, 0.25], ElbowL: [-1.1, 0, 0], _bob: -0.08, _lunge: 0.18 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, -0.45, 0], Spine: [0.2, -0.8, 0.06], ShoulderR: [-0.1, -0.15, -1.3], ElbowR: [-0.25, 0, 0],
          HandR: [1.3, 0, 0], ShoulderL: [-0.7, 0.45, 0.2], ElbowL: [-1.2, 0, 0], _bob: -0.07, _lunge: 0.12 }, LEGS_STEP),
      },
      { // rising diagonal: low on the right, up and across to high on the left (every third swing)
        wind: withLegs({ Hips: [0, -0.4, 0], Spine: [0.28, -0.6, 0.12], ShoulderR: [0.25, -0.3, -0.75], ElbowR: [-0.3, 0, 0],
          HandR: [1.3, 0, 0], ShoulderL: [-0.7, 0.5, 0.2], ElbowL: [-1.2, 0, 0], _bob: -0.11 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.08, 0.2, -0.05], ShoulderR: [-0.9, 0.9, -0.95], ElbowR: [-0.12, 0, 0],
          HandR: [1.4, 0, 0], ShoulderL: [-0.2, 0.2, 0.3], ElbowL: [-0.8, 0, 0], _bob: -0.04, _lunge: 0.15 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.35, 0], Spine: [-0.05, 0.65, -0.1], ShoulderR: [-2.0, 1.4, -0.7], ElbowR: [-0.4, 0, 0],
          HandR: [1.2, 0, 0], ShoulderL: [0.2, 0.1, 0.3], ElbowL: [-0.7, 0, 0], _bob: 0.0, _lunge: 0.1 }, LEGS_STEP),
      },
    ],
    stab: [
      { // right jab
        wind: withLegs({ Hips: [0, -0.35, 0], Spine: [0.12, -0.5, 0], ShoulderR: [-0.35, -0.35, -0.3], ElbowR: [-2.0, 0, 0],
          HandR: [0.9, 0, 0], ShoulderL: [-0.85, 0.2, 0.15], ElbowL: [-1.5, 0, 0], _bob: -0.06 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.2, 0], Spine: [0.25, 0.4, -0.05], ShoulderR: [-1.5, 0.25, 0.0], ElbowR: [-0.05, 0, 0],
          HandR: [1.4, 0, 0], ShoulderL: [-0.3, 0.1, 0.2], ElbowL: [-1.6, 0, 0], _bob: -0.09, _lunge: 0.24 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.15, 0], Spine: [0.22, 0.3, 0], ShoulderR: [-1.25, 0.15, -0.05], ElbowR: [-0.6, 0, 0],
          HandR: [1.2, 0, 0], ShoulderL: [-0.45, 0.1, 0.2], ElbowL: [-1.6, 0, 0], _bob: -0.08, _lunge: 0.16 }, LEGS_STEP),
      },
      { // hooking slash from the outside in, level
        wind: withLegs({ Hips: [0, -0.4, 0], Spine: [0.15, -0.7, 0.05], ShoulderR: [-0.2, -0.35, -1.2], ElbowR: [-0.6, 0, 0],
          HandR: [1.3, 0, 0], ShoulderL: [-0.8, 0.4, 0.2], ElbowL: [-1.5, 0, 0], _bob: -0.07 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.25, 0.25, -0.05], ShoulderR: [-0.2, 1.1, -1.3], ElbowR: [-0.5, 0, 0],
          HandR: [1.4, 0, 0], ShoulderL: [-0.5, 0.1, 0.2], ElbowL: [-1.5, 0, 0], _bob: -0.09, _lunge: 0.2 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.35, 0], Spine: [0.25, 0.7, -0.08], ShoulderR: [-0.15, 1.9, -1.15], ElbowR: [-1.2, 0, 0],
          HandR: [1.2, 0, 0], ShoulderL: [-0.3, 0.0, 0.25], ElbowL: [-1.4, 0, 0], _bob: -0.08, _lunge: 0.14 }, LEGS_STEP),
      },
    ],
    thrust: [
      { // two-handed thrust from the hip, deep step
        wind: withLegs({ Hips: [0, -0.5, 0], Spine: [-0.05, -0.45, 0], ShoulderR: [0.35, 0.4, -0.3], ElbowR: [-1.3, 0, 0],
          HandR: [1.3, 0, 0], ShoulderL: [-0.6, 0.75, 0.05], ElbowL: [-0.75, 0, 0], _bob: -0.05 },
        { HipL: [-0.25, 0, 0.12], KneeL: [0.15, 0, 0], HipR: [0.05, 0, -0.13], KneeR: [0.6, 0, 0] }),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.32, 0.15, 0], ShoulderR: [-1.8, 0.0, -0.05], ElbowR: [-0.05, 0, 0],
          HandR: [1.45, 0, 0], ShoulderL: [-1.95, -0.1, 0.0], ElbowL: [-0.2, 0, 0], _bob: -0.12, _lunge: 0.35 },
        { HipL: [-0.85, 0, 0.1], KneeL: [0.75, 0, 0], HipR: [0.5, 0, -0.12], KneeR: [0.15, 0, 0], _footR: 0.4 }),
        follow: withLegs({ Hips: [0, 0.05, 0], Spine: [0.3, 0.1, 0], ShoulderR: [-1.65, 0.0, -0.05], ElbowR: [-0.25, 0, 0],
          HandR: [1.4, 0, 0], ShoulderL: [-1.8, -0.1, 0.0], ElbowL: [-0.35, 0, 0], _bob: -0.11, _lunge: 0.3 },
        { HipL: [-0.8, 0, 0.1], KneeL: [0.7, 0, 0], HipR: [0.45, 0, -0.12], KneeR: [0.18, 0, 0], _footR: 0.35 }),
      },
      { // sweeping cut with the spear head, right to left, level
        wind: withLegs({ Hips: [0, -0.5, 0], Spine: [0.05, -0.85, 0.05], ShoulderR: [-0.2, -0.4, -1.25], ElbowR: [-0.5, 0, 0],
          HandR: [1.3, 0, 0], ShoulderL: [-1.0, 0.1, 0.1], ElbowL: [-1.2, 0, 0], _bob: -0.05 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.18, 0.2, 0], ShoulderR: [-0.2, 1.15, -1.3], ElbowR: [-0.2, 0, 0],
          HandR: [1.45, 0, 0], ShoulderL: [-1.2, 0.6, 0.0], ElbowL: [-0.6, 0, 0], _bob: -0.08, _lunge: 0.2 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.4, 0], Spine: [0.2, 0.8, -0.05], ShoulderR: [-0.15, 2.0, -1.15], ElbowR: [-0.6, 0, 0],
          HandR: [1.3, 0, 0], ShoulderL: [-0.8, 1.0, 0.2], ElbowL: [-1.0, 0, 0], _bob: -0.07, _lunge: 0.14 }, LEGS_STEP),
      },
    ],
    overhead: [
      { // straight overhead smash
        wind: withLegs({ Hips: [0, -0.15, 0], Spine: [-0.32, -0.15, 0], ShoulderR: [-2.85, 0.1, -0.1], ElbowR: [-0.9, 0, 0],
          HandR: [-0.5, 0, 0], ShoulderL: [-2.7, -0.15, 0.1], ElbowL: [-0.95, 0, 0], HandL: [-0.3, 0, 0], _bob: 0.04 },
        { HipL: [-0.15, 0, 0.12], KneeL: [0.12, 0, 0], HipR: [0.1, 0, -0.12], KneeR: [0.15, 0, 0], _footR: 0.25 }),
        contact: withLegs({ Hips: [0, 0.05, 0], Spine: [0.6, 0.05, 0], ShoulderR: [-1.0, 0.1, 0.05], ElbowR: [-0.1, 0, 0],
          HandR: [0.6, 0, 0], ShoulderL: [-1.05, -0.15, -0.05], ElbowL: [-0.2, 0, 0], _bob: -0.16, _lunge: 0.2 },
        { HipL: [-0.75, 0, 0.12], KneeL: [0.95, 0, 0], HipR: [0.35, 0, -0.13], KneeR: [0.55, 0, 0], _footR: 0.3 }),
        follow: withLegs({ Hips: [0, 0.05, 0], Spine: [0.7, 0.05, 0], ShoulderR: [-0.6, 0.1, 0.05], ElbowR: [-0.15, 0, 0],
          HandR: [0.8, 0, 0], ShoulderL: [-0.65, -0.15, -0.05], ElbowL: [-0.25, 0, 0], _bob: -0.18, _lunge: 0.18 },
        { HipL: [-0.8, 0, 0.12], KneeL: [1.0, 0, 0], HipR: [0.35, 0, -0.13], KneeR: [0.6, 0, 0], _footR: 0.3 }),
      },
      { // diagonal swing from high right
        wind: withLegs({ Hips: [0, -0.5, 0], Spine: [-0.15, -0.75, 0.08], ShoulderR: [-2.45, -0.75, -0.4], ElbowR: [-1.0, 0, 0],
          HandR: [-0.4, 0, 0], ShoulderL: [-2.1, -0.4, 0.2], ElbowL: [-1.3, 0, 0], _bob: 0.02 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.4, 0.2, -0.06], ShoulderR: [-1.25, 0.15, 0.0], ElbowR: [-0.15, 0, 0],
          HandR: [0.9, 0, 0], ShoulderL: [-1.15, -0.1, 0.0], ElbowL: [-0.4, 0, 0], _bob: -0.12, _lunge: 0.2 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.45, 0], Spine: [0.5, 0.8, -0.1], ShoulderR: [-0.6, 0.95, 0.3], ElbowR: [-0.35, 0, 0],
          HandR: [0.9, 0, 0], ShoulderL: [-0.55, 0.6, 0.2], ElbowL: [-0.6, 0, 0], _bob: -0.12, _lunge: 0.16 }, LEGS_STEP),
      },
    ],
    cast: [
      { // flick the wand forward
        wind: withLegs({ Hips: [0, -0.3, 0], Spine: [0.0, -0.45, 0], ShoulderR: [-0.45, -0.55, -0.3], ElbowR: [-1.65, 0, 0],
          HandR: [-0.6, 0, 0], ShoulderL: [-0.5, 0.3, 0.3], ElbowL: [-0.8, 0, 0], _bob: -0.03 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.14, 0.25, 0], ShoulderR: [-1.6, 0.15, 0], ElbowR: [-0.05, 0, 0],
          HandR: [0.1, 0, 0], ShoulderL: [-0.2, 0.0, 0.35], ElbowL: [-0.7, 0, 0], _bob: -0.05, _lunge: 0.1 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.1, 0], Spine: [0.12, 0.3, 0], ShoulderR: [-1.4, 0.35, 0.05], ElbowR: [-0.3, 0, 0],
          HandR: [0.0, 0, 0], ShoulderL: [-0.2, 0.0, 0.35], ElbowL: [-0.7, 0, 0], _bob: -0.05, _lunge: 0.08 }, LEGS_STEP),
      },
      { // backhand flick from the left shoulder
        wind: withLegs({ Hips: [0, 0.2, 0], Spine: [0.0, 0.55, 0], ShoulderR: [-1.25, 0.95, 0.35], ElbowR: [-1.6, 0, 0],
          HandR: [-0.5, 0, 0], ShoulderL: [-0.3, 0.1, 0.3], ElbowL: [-0.9, 0, 0], _bob: -0.03 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, -0.05, 0], Spine: [0.12, -0.15, 0], ShoulderR: [-1.6, -0.05, -0.1], ElbowR: [-0.05, 0, 0],
          HandR: [0.1, 0, 0], ShoulderL: [-0.3, 0.1, 0.3], ElbowL: [-0.8, 0, 0], _bob: -0.05, _lunge: 0.1 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, -0.2, 0], Spine: [0.12, -0.4, 0], ShoulderR: [-1.4, -0.45, -0.2], ElbowR: [-0.2, 0, 0],
          HandR: [0.0, 0, 0], ShoulderL: [-0.3, 0.1, 0.3], ElbowL: [-0.8, 0, 0], _bob: -0.05, _lunge: 0.08 }, LEGS_STEP),
      },
    ],
    staff: [
      { // two-handed push from the chest
        wind: withLegs({ Hips: [0, -0.35, 0], Spine: [-0.12, -0.35, 0], ShoulderR: [-0.25, -0.1, -0.15], ElbowR: [-1.85, 0, 0],
          HandR: [-0.4, 0, 0], ShoulderL: [-0.45, -0.35, 0.1], ElbowL: [-1.6, 0, 0], _bob: -0.02 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.22, 0.15, 0], ShoulderR: [-1.35, 0.1, 0], ElbowR: [-0.3, 0, 0],
          HandR: [-0.9, 0, 0], ShoulderL: [-1.3, -0.15, 0], ElbowL: [-0.45, 0, 0], _bob: -0.07, _lunge: 0.16 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.1, 0], Spine: [0.2, 0.15, 0], ShoulderR: [-1.25, 0.1, 0], ElbowR: [-0.45, 0, 0],
          HandR: [-0.8, 0, 0], ShoulderL: [-1.2, -0.15, 0], ElbowL: [-0.6, 0, 0], _bob: -0.06, _lunge: 0.12 }, LEGS_STEP),
      },
      { // raise the staff and point it down at the target
        wind: withLegs({ Hips: [0, -0.2, 0], Spine: [-0.2, -0.2, 0], ShoulderR: [-2.6, 0.0, -0.2], ElbowR: [-0.6, 0, 0],
          HandR: [-0.6, 0, 0], ShoulderL: [-0.4, 0.2, 0.4], ElbowL: [-0.6, 0, 0], _bob: 0.03 }, LEGS_LOAD),
        contact: withLegs({ Hips: [0, 0.1, 0], Spine: [0.3, 0.15, 0], ShoulderR: [-1.5, 0.15, 0], ElbowR: [-0.1, 0, 0],
          HandR: [-1.3, 0, 0], ShoulderL: [-0.3, 0.2, 0.35], ElbowL: [-0.7, 0, 0], _bob: -0.07, _lunge: 0.14 }, LEGS_STEP),
        follow: withLegs({ Hips: [0, 0.1, 0], Spine: [0.28, 0.15, 0], ShoulderR: [-1.35, 0.15, 0], ElbowR: [-0.25, 0, 0],
          HandR: [-1.1, 0, 0], ShoulderL: [-0.3, 0.2, 0.35], ElbowL: [-0.7, 0, 0], _bob: -0.06, _lunge: 0.1 }, LEGS_STEP),
      },
    ],
    aim: [
      { // squeeze off a shot and ride the recoil
        wind: { Spine: [0.06, 0.25, 0], ShoulderR: [-1.5, 0.08, 0], ElbowR: [-0.12, 0, 0], HandR: [0.05, 0, 0],
          ShoulderL: [-1.35, -0.45, 0], ElbowL: [-0.8, 0, 0] },
        contact: { Spine: [-0.1, 0.3, 0], ShoulderR: [-1.75, 0.12, -0.05], ElbowR: [-0.45, 0, 0], HandR: [-0.2, 0, 0],
          ShoulderL: [-1.6, -0.42, 0], ElbowL: [-1.05, 0, 0], _lunge: -0.08 },
        follow: { Spine: [-0.06, 0.28, 0], ShoulderR: [-1.7, 0.1, 0], ElbowR: [-0.35, 0, 0], HandR: [-0.15, 0, 0],
          ShoulderL: [-1.5, -0.42, 0], ElbowL: [-0.95, 0, 0], _lunge: -0.04 },
      },
    ],
    bow: [
      { // draw to the cheek and release
        wind: { Spine: [0.02, 0.15, 0], ShoulderL: [-1.55, 0.8, 0.05], ElbowL: [-0.05, 0, 0], HandL: [0, 0, 0],
          ShoulderR: [-1.5, 0.95, -0.15], ElbowR: [-2.4, 0, 0], HandR: [0.3, 0, 0] },
        contact: { Spine: [0.0, 0.12, 0], ShoulderL: [-1.5, 0.82, 0.05], ElbowL: [-0.1, 0, 0], HandL: [0.1, 0, 0],
          ShoulderR: [-1.25, 0.15, -0.45], ElbowR: [-1.6, 0, 0], HandR: [0.6, 0, 0] },
        follow: { Spine: [0.02, 0.15, 0], ShoulderL: [-1.45, 0.8, 0.05], ElbowL: [-0.15, 0, 0], HandL: [0.05, 0, 0],
          ShoulderR: [-1.1, 0.1, -0.5], ElbowR: [-1.4, 0, 0], HandR: [0.5, 0, 0] },
      },
    ],
  };

  // Specials: which clip they use (and any special handling below).
  const SPECIAL_CLIPS = {
    flurry: { style: 'stab' }, rend: { style: 'slash', variant: 0 }, concuss: { style: 'overhead', variant: 0 },
    lunge: { style: 'thrust', variant: 0 }, earthshaker: { style: 'overhead', variant: 0, jump: true },
    chain_lightning: { style: 'cast', variant: 0 }, volley: { style: 'bow', variant: 0 },
    fireball: { style: 'staff', variant: 0 }, piercing_bolt: { style: 'aim', variant: 0, kick: 1.6 },
    scatter_blast: { style: 'aim', variant: 0, kick: 2.2 },
    // the talent abilities (2026-10-26)
    whirlwind: { spin: true }, fan_of_blades: { spin: true },
    shockwave: { style: 'overhead', variant: 0, jump: true }, cleave: { style: 'slash', variant: 1 },
    spear_sweep: { style: 'slash', variant: 0 }, execute: { style: 'overhead', variant: 0, jump: true },
    bolt_spray: { style: 'aim', variant: 0, kick: 1.4 }, aimed_shot: { kick: 1.8 },
    lightning_strike: { style: 'cast', variant: 0 }, meteor: { style: 'staff', variant: 0 },
  };

  // Round 29: the finishers (a Warrior's leaping blow, a Ranger's heavy shot, a Mage's shatter)
  const FINISH_CLIPS = { melee: { style: 'overhead', variant: 0, jump: true }, ranged: { kick: 2.4 }, magic: { style: 'cast', variant: 0 } };
  // ... and a staggered foe reeling: bent over, knees giving, swaying
  const REEL_POSE = { Spine: [0.42, 0, 0.08], Head: [0.25, 0, 0], ShoulderL: [-0.2, 0, 0.35], ShoulderR: [-0.25, 0, -0.4], ElbowL: [-0.5, 0, 0], ElbowR: [-0.6, 0, 0],
    HipL: [-0.35, 0, 0.12], HipR: [-0.2, 0, -0.1], KneeL: [0.65, 0, 0], KneeR: [0.5, 0, 0], _bob: -0.1 };

  const SPIN_POSE = { Spine: [0.12, 0, 0], ShoulderR: [-1.45, 0, -0.75], ShoulderL: [-1.3, 0, 0.75], ElbowR: [0, 0, 0],
    ElbowL: [-0.2, 0, 0], HandR: [1.3, 0, 0], HipL: [-0.3, 0, 0.15], KneeL: [0.5, 0, 0], HipR: [0.1, 0, -0.15],
    KneeR: [0.45, 0, 0], _bob: -0.1 };
  const BUCKLE_POSE = { Spine: [0.5, 0.15, 0.1], Head: [0.35, 0, 0.15], ShoulderL: [0.1, 0, 0.25], ShoulderR: [-0.1, 0, -0.3], ElbowL: [-0.7, 0, 0], ElbowR: [-0.5, 0, 0],
    HipL: [-0.95, 0, 0.18], HipR: [-0.65, 0, -0.2], KneeL: [1.75, 0, 0], KneeR: [1.55, 0, 0], _footL: 0.7, _footR: 0.8 };
  // Round 42: how people stand about: hands on the hips, arms folded, a thumb in the strap, hands behind the back.
  const IDLES = [
    { ShoulderL: [0.3, 0, 0.78], ShoulderR: [0.3, 0, -0.78], ElbowL: [-1.3, -1.45, 0], ElbowR: [-1.3, 1.45, 0], Spine: [-0.03, 0, 0] },
    { ShoulderL: [-0.42, 0, 0.12], ShoulderR: [-0.5, 0, -0.12], ElbowL: [-1.55, -1.2, 0], ElbowR: [-1.7, 1.2, 0], Spine: [-0.03, 0.04, 0] },
    { ShoulderR: [-0.1, 0, -0.35], ElbowR: [-2.0, 0.75, 0], Hips: [0, 0.12, 0.05], Spine: [0.02, -0.1, -0.06] },
    { ShoulderL: [0.6, 0, 0.3], ShoulderR: [0.6, 0, -0.3], ElbowL: [-0.75, -1.9, 0], ElbowR: [-0.75, 1.9, 0], Spine: [-0.06, 0, 0] },
    null,
  ];
  const DEATH_POSE = {
    Hips: [-1.45, 0, 0], Spine: [0.1, 0, 0], Head: [-0.3, 0.4, 0], ShoulderL: [-0.4, 0, 1.1], ShoulderR: [-0.3, 0, -1.2],
    ElbowL: [-0.3, 0, 0], ElbowR: [-0.5, 0, 0], HipL: [0.15, 0, 0.12], HipR: [-0.05, 0, -0.1], KneeL: [0.25, 0, 0],
    KneeR: [0.05, 0, 0], _footL: 0, _footR: 0,
  };

  // Where in the clip we are: neutral -> wind (wind-up) -> contact (fast, around the hit) ->
  // follow (easing out) -> neutral (recover).
  // Round 42: the wind-up goes a little past its pose and hangs there (you see the blow coming), the hit snaps, the weapon's
  // weight carries on past the follow-through and swings back, and the body settles with a small dip.
  const push = (v, k) => { const o = {}; for (const n of Object.keys(v)) o[n] = n === 'Spine' || n === 'Hips' ? v[n].map((x) => x * k) : v[n]; o._bob = (v._bob || 0) * 1.35; if (v._lunge) o._lunge = v._lunge * 1.2; return o; };
  const pushed = new Map(), strong = (v, k) => { let m = pushed.get(v); if (!m) pushed.set(v, m = {}); return m[k] || (m[k] = push(v, k)); };
  function clipPose(v, t, hitAt, duration, neutral) {
    const pre = Math.min(0.08, hitAt * 0.5);
    const windEnd = Math.max(0, hitAt - pre), windAt = windEnd * 0.72;
    const contactAt = hitAt + 0.025;
    const followAt = Math.min(Math.max(contactAt + 0.05, duration * 0.82), hitAt + 0.15), backAt = Math.min(followAt + 0.13, lerp(followAt, duration, 0.5));
    const W = strong(v.wind, 1.18), C = strong(v.contact, 1.12), F = strong(v.follow, 1.2);
    if (t < windAt) return blendPose(neutral, W, easeOut(t / windAt));
    if (t < windEnd) return blendPose(neutral, W, 1 + 0.07 * smooth((t - windAt) / Math.max(0.01, windEnd - windAt)));
    if (t < contactAt) return blendPose(W, C, easeIn((t - windEnd) / (contactAt - windEnd)));
    if (t < followAt) return blendPose(C, F, 1.12 * easeOut((t - contactAt) / (followAt - contactAt)));
    if (t < backAt) return blendPose(C, F, lerp(1.12, 0.92, smooth((t - followAt) / (backAt - followAt))));
    const k = smooth((t - backAt) / Math.max(0.05, duration - backAt)), out = blendPose(blendPose(C, F, 0.92), neutral, k);
    out._bob = (out._bob || 0) - 0.03 * Math.sin(k * Math.PI);
    return out;
  }

  function variantOf(style, index) {
    const list = CLIPS[style] || CLIPS.slash;
    return list[((index || 0) % list.length + list.length) % list.length];
  }

  // The action layer: {pose, spin, legs (0..1 how much the clip owns the legs)} or null.
  function actionPose(c, neutral) {
    const a = c.action;
    if (!a) return null;
    if (a.type === 'attack') {
      return { pose: clipPose(variantOf(a.style, a.variant), a.t, a.hitAt, a.duration, neutral), spin: 0 };
    }
    const v = a.values || {};
    const info = a.id === 'finisher' ? FINISH_CLIPS[a.finish] || FINISH_CLIPS.melee : SPECIAL_CLIPS[a.id] || { style: a.style };
    if (info.spin) {
      const k = smooth(Math.min(a.t, a.duration - a.t) / 0.12);
      return { pose: blendPose(neutral, SPIN_POSE, k), spin: TAU * smooth(a.t / a.duration) };
    }
    if (a.id === 'flurry') {
      // one quick jab per hit, alternating the two stab variants
      const gap = v.gap || 0.15;
      const k = Math.max(0, (a.t - 0.1) / gap);
      const i = Math.floor(k);
      const clip = variantOf('stab', i);
      const local = 0.1 + (k - i) * gap;
      return { pose: clipPose(clip, a.t < 0.1 ? a.t : local, 0.1, 0.1 + gap, neutral), spin: 0 };
    }
    const hitAt = v.hit_at !== undefined ? v.hit_at : (v.release_at !== undefined ? v.release_at : (v.cast_at !== undefined ? v.cast_at : 0.15));
    let clip = variantOf(info.style || a.style, info.variant || 0);
    if (info.kick) {
      // heavier recoil for the big guns: exaggerate the contact pose (a bow keeps its own draw)
      const base = variantOf(a.style === 'bow' ? 'bow' : 'aim', 0);
      clip = { wind: base.wind, contact: blendPose(base.wind, base.contact, info.kick), follow: blendPose(base.wind, base.follow, info.kick) };
    }
    const pose = clipPose(clip, a.t, hitAt, a.duration, neutral);
    if (info.jump) {
      // earthshaker: rise on the wind-up, crash down on the slam
      const up = smooth(a.t / Math.max(0.05, hitAt - 0.05)) * (a.t < hitAt ? 1 : 0);
      pose._bob = (pose._bob || 0) + 0.18 * up - (a.t >= hitAt ? 0.08 * (1 - smooth((a.t - hitAt) / 0.3)) : 0);
      if (a.t < hitAt) { pose.KneeL = [0.6 * up, 0, 0]; pose.KneeR = [0.7 * up, 0, 0]; pose.HipL = [-0.5 * up, 0, 0.1]; }
    }
    return { pose, spin: 0 };
  }

  // ------------------------------------------------------------- the animator

  // Keeps per-character animation state; `joints` maps name -> {rotation:{x,y,z}, position:{y}}.
  // After process(), `spin` (model turn, radians) and `lunge` (model forward offset, m) are set.
  // Round 28: up on a mount: thighs forward and out round its back, knees bent down its sides, a little lean forward
  const RIDE_POSE = { HipL: [-1.3, 0.06, 0.4], HipR: [-1.3, -0.06, -0.4], KneeL: [1.5, 0, 0], KneeR: [1.5, 0, 0], _footL: 0.3, _footR: 0.3, Hips: [0, 0, 0] };
  const RIDE_KEYS = ['HipL', 'HipR', 'KneeL', 'KneeR', '_footL', '_footR', 'Hips'];

  // how loosely a joint follows: [stiffness, damping] (1 = no overshoot)
  const SPRING = { Spine: [17, 0.62], Head: [15, 0.5], ElbowL: [19, 0.55], ElbowR: [21, 0.62], HandL: [17, 0.45], ShoulderL: [18, 0.62] };
  const AXES = [[0, 'x'], [1, 'y'], [2, 'z']];

  class CharacterAnimator {
    constructor(character, joints, hipsRestY) {
      this.character = character; this.joints = joints; this.hipsRestY = hipsRestY;
      this.blendSharpness = 14;
      this.phase = 0; this.time = 0; this.landDip = 0; this.drop = 0;
      this.spin = 0; this.lunge = 0; this.stance = 0;
      this.prevYaw = character.facingYaw; this.turnRate = 0;
      this.prevSpeed = 0; this.accel = 0; this.vel = {};
    }

    onLanded(fallSpeed) { this.landDip = clamp(fallSpeed * 0.02, 0, 0.22); }

    process(dt) {
      const ch = this.character, c = ch.combat;
      this.time += dt;
      const speed = ch.getHorizontalSpeed();
      const time = c ? c.cw.time : this.time;

      // how fast we turn and speed up (for banking into turns and leaning into speed)
      if (dt > 0) {
        this.turnRate = lerp(this.turnRate, wrap(ch.facingYaw - this.prevYaw) / dt, 1 - Math.exp(-10 * dt));
        this.accel = lerp(this.accel, (speed - this.prevSpeed) / dt, 1 - Math.exp(-6 * dt));
      }
      this.prevYaw = ch.facingYaw;
      this.prevSpeed = speed;

      // step cycle: backwards when moving away from where we face (backing off while attacking)
      const f = ch.getFacingDirection();
      const along = speed > 0.3 ? (ch.velocity.x * f.x + ch.velocity.z * f.z) / speed : 1;
      this.phase = (this.phase + (along < -0.35 ? -1 : 1) * dt * TAU * speed / cycleLength(speed) + TAU) % TAU;

      const move = smoothstep(0.05, 1.2, speed);
      const running = smoothstep(1.5, 4.0, speed);
      let pose, sharpness = this.blendSharpness;
      if (ch.state === STATE.AIR) pose = airPose(ch.velocity.y);
      else if (ch.state === STATE.DASH) { pose = dashPose(); sharpness = 30; }
      else pose = gaitPose(this.phase, speed, ch.def.sprint_speed, this.time);
      if (ch.state !== STATE.AIR && ch.state !== STATE.DASH) {
        addTo(pose, 'Hips', [0, 0, clamp(-this.turnRate * 0.06, -0.24, 0.24) * running]);
        addTo(pose, 'Spine', [clamp(this.accel * 0.015, -0.12, 0.2) * running, 0, 0]);
      }
      Object.assign(pose, secondaryPose(ch.state, clamp(speed / Math.max(ch.def.sprint_speed, 0.01), 0, 1), ch.velocity.y, this.time));

      if (!c && this.idle !== undefined && IDLES[this.idle]) overlay(pose, IDLES[this.idle], 1 - move, null);
      let drop = 0, spin = 0, lunge = 0;
      if (c && c.dead) {
        // (round 42: the knees go first, then the body follows them down)
        const since = time - c.deadTime, k0 = smooth(since / 0.2), k = smooth((since - 0.14) / 0.42);
        pose = Object.assign(secondaryPose(ch.state, 0, 0, this.time), blendPose(blendPose({}, BUCKLE_POSE, k0), DEATH_POSE, k));
        drop = k + 0.42 * k0 * (1 - k);
        this.stance = 0;
      } else if (c) {
        const w = c.weapon ? c.weapon() : null;
        const style = w ? w.style : null;
        const fighting = !!(c.target && !c.target.dead && (c.engaged || c.state === 'hostile'));
        this.stance = lerp(this.stance, fighting ? 1 : 0, 1 - Math.exp(-6 * dt));
        // 2. weapon: carrying pose, calmer swing on the weapon arm(s)
        if (style) {
          const arms = WEAPON_ARMS[style] || 'R';
          for (const side of ['L', 'R']) {
            if (arms.indexOf(side) < 0) continue;
            const sh = pose['Shoulder' + side];
            if (sh) pose['Shoulder' + side] = [sh[0] * 0.45, sh[1] * 0.45, sh[2]];
          }
          overlay(pose, HOLD_POSES[style], 1 - this.stance, null);
          overlay(pose, GUARD_POSES[style], this.stance, UPPER);
          const legs = style === 'bow' ? ARCHER_LEGS : STANCE_LEGS;
          overlay(pose, legs, this.stance * (1 - move), LOWER);
        }
        // 3. action
        if (!style && this.idle !== undefined && IDLES[this.idle]) overlay(pose, IDLES[this.idle], (1 - this.stance) * (1 - move), null);
        const neutral = Object.assign({}, pose);
        const act = actionPose(c, neutral);
        if (act) {
          overlay(pose, act.pose, 1, UPPER.concat(['_lunge']));
          overlay(pose, act.pose, 1 - move, LOWER);
          if (move > 0) addTo(pose, 'Hips', [0, (act.pose.Hips ? act.pose.Hips[1] : 0) * move * 0.6, 0]);
          spin = act.spin;
          sharpness = Math.max(sharpness, 28);
        }
        lunge = pose._lunge || 0;
        // 4. reactions
        if (c.stunLeft > 0) {
          pose.Head = [0.15 * Math.sin(time * 7), 0.35 * Math.sin(time * 9), 0];
          pose.Spine = [0.25, 0.1 * Math.sin(time * 5), 0.08 * Math.sin(time * 4)];
          pose.ShoulderL = mixValue(pose.ShoulderL, [0.1, 0, 0.15], 0.6);
          pose.ShoulderR = mixValue(pose.ShoulderR, [0.1, 0, -0.15], 0.6);
        }
        if (c.hitFlash > 0) {
          const k = c.hitFlash / 0.25;
          let front = 1, side = 0;
          if (c.hitFrom) {
            const fx = f.x, fz = f.z;                         // facing
            front = clamp(c.hitFrom.x * fx + c.hitFrom.z * fz, -1, 1);
            side = clamp(c.hitFrom.x * -fz + c.hitFrom.z * fx, -1, 1);   // + = hit from the right
          }
          addTo(pose, 'Spine', [-0.4 * k * front, -0.5 * k * side, 0.2 * k * side]);
          addTo(pose, 'Head', [-0.34 * k * front, -0.3 * k * side, 0]);
          addTo(pose, 'ShoulderL', [0.15 * k, 0, 0.1 * k]);
          addTo(pose, 'ShoulderR', [0.15 * k, 0, -0.1 * k]);
          pose._bob = (pose._bob || 0) - 0.07 * k;
        }
      }

      // (round 29) a staggered foe reels, swaying, until it is finished or gets its feet back
      if (c && c.staggerUntil > time && !c.dead) {
        const k = clamp((c.staggerUntil - time) / 0.25, 0, 1) * clamp((time - (c.staggerUntil - 3)) / 0.2, 0, 1);
        overlay(pose, REEL_POSE, k, null);
        addTo(pose, 'Spine', [0, 0.12 * Math.sin(time * 2.6) * k, 0.1 * Math.sin(time * 1.9) * k]);
      }
      // (round 28) riding: the legs round the mount's back, the body rocking with its stride (`rideBob`, set by the page)
      if (this.riding > 0.01) {
        overlay(pose, RIDE_POSE, this.riding, RIDE_KEYS);
        addTo(pose, 'Spine', [0.1 * this.riding + (this.rideBob || 0) * 0.6, 0, 0]);
        pose._bob = (pose._bob || 0) * (1 - this.riding);
      }
      // 5. finish: the head keeps looking ahead; feet stay flat (or roll off the toes)
      if (!(c && c.dead)) {
        const hipsY = pose.Hips ? pose.Hips[1] : 0, spineY = pose.Spine ? pose.Spine[1] : 0;
        const spineX = pose.Spine ? pose.Spine[0] : 0;
        addTo(pose, 'Head', [-0.55 * spineX, -0.8 * (hipsY + spineY), 0]);
      }
      const hipsX = pose.Hips ? pose.Hips[0] : 0;
      for (const side of ['L', 'R']) {
        const hip = pose['Hip' + side] || [0, 0, 0], knee = pose['Knee' + side] || [0, 0, 0];
        pose['Foot' + side] = [(pose['_foot' + side] || 0) - (hipsX + hip[0] + knee[0]), 0, 0];
      }

      const w = 1 - Math.exp(-sharpness * dt);
      for (const name of Object.keys(this.joints)) {
        if (name === 'Neck') continue;
        const r = this.joints[name].rotation, target = pose[name] || [0, 0, 0];
        const sp = SPRING[name];
        if (sp && !(c && c.dead) && dt > 0) {                 // (round 42: loose parts swing past and come back)
          const v = this.vel[name] || (this.vel[name] = [0, 0, 0]), n = Math.min(4, Math.ceil(dt / 0.017)), h = Math.min(0.02, dt / n), kk = sharpness > 20 ? sp[0] * 2.2 : sp[0], om = kk * kk, dp = 2 * sp[1] * kk;
          for (let q = 0; q < n; q++) for (const [i, ax] of AXES) { v[i] += ((target[i] - r[ax]) * om - dp * v[i]) * h; r[ax] += v[i] * h; }
          continue;
        }
        if (this.vel[name]) this.vel[name] = null;
        r.x = lerp(r.x, target[0], w); r.y = lerp(r.y, target[1], w); r.z = lerp(r.z, target[2], w);
      }
      this.landDip = lerp(this.landDip, 0, 1 - Math.exp(-8 * dt));
      this.drop = lerp(this.drop, drop * (this.hipsRestY - 0.16), w);
      this.lunge = lerp(this.lunge, lunge, 1 - Math.exp(-30 * dt));
      this.spin = spin;
      this.bob = lerp(this.bob || 0, pose._bob || 0, 1 - Math.exp(-20 * dt));
      if (this.joints.Hips) this.joints.Hips.position.y = this.hipsRestY + this.bob - this.landDip - this.drop;
    }
  }

  const api = {
    JOINT_NAMES, OPTIONAL_JOINTS, CharacterAnimator, gaitPose, airPose, dashPose, secondaryPose, actionPose, clipPose,
    blendPose, cycleLength, CLIPS, SPECIAL_CLIPS, HOLD_POSES, GUARD_POSES, STANCE_LEGS, DEATH_POSE,
    IDLES, ARCHER_LEGS, WEAPON_ARMS, SPIN_POSE, UPPER, LOWER,   // round 10: read by export_people.js for Godot
  };
  Object.assign(S, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxAnim = api;
})(typeof window !== 'undefined' ? window : globalThis);
