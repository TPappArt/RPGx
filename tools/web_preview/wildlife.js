// RPGx Lab: wild creatures and critters out in the open land (browser Lab only so far).
//
// Lore and behaviour: docs/WILDLIFE_AND_MINOR_RACES.md (owner's concept, proposed lore). Numbers:
// combat_data.py WILDLIFE (in combat_data.json). Where they live: env_data.json "wildlife" pockets
// (tools/asset_gen/wildland.py). Models and rigs: creatures_data.json (tools/asset_gen/creatures.py).
//
// Fighters are combat characters (CombatWorld combatants with faction 'wild'):
//   grazer (Mossback)      grazes and wanders; startled it hides in its shell; hit, it turns and butts you
//                          (round 21), and badly hurt it hides in its shell once for a few seconds
//   spitter (round 21)     the ranged beasts (Thornspitter, Sporeback, Stonetosser, Shardling): keep their
//                          distance and throw thorns, spores, stones or shards (straight: they can be dodged)
//   territorial (Crag Horn) warns (head down, stamping) when you come near; stay and it charges
//   pack (Thornhound)      notices you, circles at a distance, one hound at a time darts in; badly
//                          hurt hounds (or a pack that lost half its number) break off and run
//   ambusher (Shardmantis) statue-still until you are close; does not come back once beaten
//   boss (Old Greyhorn)    the Lab's boss in his hollow: horn sweeps, a charge along a line and a
//                          stomp ring, both shown on the ground first ('telegraph' events); calls two
//                          Crag Horns at 60% health, enrages at 30%; leave the hollow and he resets
// Ambient critters are not fighters: Hollowbacks (slow walkers you bump into), hares, songbirds,
// butterflies, Bellkites gliding high up and Ribbonfins in the pond.
// No rendering here: run `node tools/web_preview/test_wildlife.js`.
(function (root) {
  'use strict';
  const S = root.RPGxSim || require('./sim.js');
  const C = root.RPGxCombat || require('./combat.js');
  const { V } = S;
  const DATA = C.DATA;
  const WILD = DATA.wildlife;
  const HEAL = DATA.wild_heal || { after: 30, seconds: 6 };   // wounds kept after a fight, then healed
  const FIGHTERS = Object.keys(WILD);
  const AWAKE = 110;           // creatures further than this from the player rest (no AI, no animation)
  const RESPAWN_AWAY = 40;     // a pocket only refills while the player is at least this far away
  // Round 17c (owner: "add some more enemies maybe 2 3 times"): with about 900 creatures out in the Frontier, a
  // lazy Wilds (app.js) only keeps the packs near you in the world: a pack comes in when you are nearer than
  // LAZY_NEAR m and goes out (the living ones; they keep their places, the fallen their wait) past LAZY_FAR m
  // when none of it is after you, the way bandit camps already did (world.js Camps).
  const LAZY_NEAR = 150, LAZY_FAR = 200;

  const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const flatTo = (a, b) => { const d = V.make(b.x - a.x, 0, b.z - a.z); const l = Math.hypot(d.x, d.z); return l > 1e-6 ? V.scale(d, 1 / l) : V.make(); };
  const yawOf = (d) => Math.atan2(d.x, d.z);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // ------------------------------------------------------------- fighting creatures

  class WildController {
    updateIntent(ch, dt) {
      const c = ch.combat;
      if (!c || c.dead || !c.wild) { ch.setMoveInput(V.make(), false); return; }
      const w = c.wild;
      w.t += dt;
      w.timer -= dt;
      const p = c.cw.player;
      // Calm again (fled, or went home): it keeps its wounds a while, then heals over a few seconds.
      if (c.state !== 'hostile' && w.healAt && c.cw.time >= w.healAt && c.health < c.maxHealth) {
        c.health = Math.min(c.maxHealth, c.health + c.maxHealth / Math.max(0.1, HEAL.seconds) * dt);
        if (c.health >= c.maxHealth) w.healAt = 0;
      }
      if (c.state === 'hostile') w.healAt = 0;
      if (!w.awake || w.broken) { ch.setMoveInput(V.make(), false); w.anim = w.rest; return; }
      // (2026-12-06, owner's phone: a rift's hounds froze the game: one creature's mistake now stops that creature,
      // not the world; the page lists it under Settings -> Game -> Problems)
      try {
        switch (c.behaviour) {
          case 'grazer': grazer(c, w, p, dt); break;
          case 'spitter': spitter(c, w, p, dt); break;
          case 'territorial': territorial(c, w, p, dt); break;
          case 'pack': pack(c, w, p, dt); break;
          case 'ambusher': ambusher(c, w, p, dt); break;
          case 'boss': boss(c, w, p, dt); break;
          default: ch.setMoveInput(V.make(), false);
        }
      } catch (err) {
        w.broken = true;
        ch.setMoveInput(V.make(), false);
        c.cw.events.push({ type: 'problem', part: 'wildlife ' + c.id, msg: (err && err.message) || String(err), stack: err && err.stack });
      }
    }
  }

  // Stand and graze, then amble to another spot in the pocket (all fighters when calm).
  function roam(c, w, dt, { grazeAnim = 'graze', pause = [4, 10], walk = 0.55 } = {}) {
    const ch = c.ch;
    if (w.mood !== 'roam') { w.mood = 'roam'; w.goal = null; w.timer = rnd(c, pause[0], pause[1]); }
    if (!w.goal) {
      ch.setMoveInput(V.make(), false);
      w.anim = grazeAnim;
      if (w.timer <= 0) {
        // (round 21: one standing in a headquarters' ring keeps near its own spot)
        const a = c.cw.random() * Math.PI * 2, r = Math.sqrt(c.cw.random()) * (w.spot ? 1.5 : w.pocket.r);
        const cx = w.spot ? w.spot[0] : w.pocket.pos[0], cz = w.spot ? w.spot[1] : w.pocket.pos[2];
        w.goal = V.make(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
        w.timer = 12;
      }
      return;
    }
    const d = flatDist(ch.position, w.goal);
    if (d < 0.8 || w.timer <= 0) { w.goal = null; w.timer = rnd(c, pause[0], pause[1]); ch.setMoveInput(V.make(), false); return; }
    ch.setMoveInput(V.scale(flatTo(ch.position, w.goal), walk), false);
    w.anim = 'walk';
  }

  // Go home and calm down, like enemies leaving a fight. Health comes back later (HEAL.after
  // seconds, or the creature's own heal_after: the boss heals at once).
  function goHome(c, w) {
    const ch = c.ch;
    const home = w.spot ? V.make(w.spot[0], 0, w.spot[1]) : V.make(w.pocket.pos[0], 0, w.pocket.pos[2]);
    if (flatDist(ch.position, home) < (w.spot ? 1.5 : w.pocket.r * 0.7 + 1)) {
      c.state = 'neutral'; c.target = null;
      const after = typeof c.profile.heal_after === 'number' ? c.profile.heal_after : HEAL.after;
      if (after <= 0) { c.health = c.maxHealth; w.healAt = 0; } else if (c.health < c.maxHealth && !w.healAt) w.healAt = c.cw.time + after;
      w.mood = null;
      return true;
    }
    ch.setMoveInput(flatTo(ch.position, home), true);
    w.anim = 'run';
    return false;
  }

  // Round 21 (owner, 2026-11-06: "mosbacks should attack you"): hit, it turns and butts you with its shell; badly
  // hurt (below hide_at of its health) it pulls into its shell once for hide_time seconds (taking a fifth of the
  // damage, wildlife _spawn), then fights on. Walk past one and it still hides a moment, startled.
  function grazer(c, w, p, dt) {
    const ch = c.ch, prof = c.profile;
    const home = w.spot ? V.make(w.spot[0], 0, w.spot[1]) : V.make(w.pocket.pos[0], 0, w.pocket.pos[2]);
    if (c.state === 'returning' || (c.state === 'hostile' && flatDist(ch.position, home) > prof.leash && !c.cw.stays(c))) {
      c.state = 'returning'; c.target = null; c.action = null;
      if (w.mood !== 'home') { w.mood = 'home'; w.shelled = false; }
      if (goHome(c, w)) w.mood = null;
      return;
    }
    if (c.state === 'hostile') {
      const t = c.target;
      if (!t || t.dead) { c.state = 'returning'; return; }
      if (!w.shelled && prof.hide_at && c.health < c.maxHealth * prof.hide_at && w.mood !== 'hide') {
        w.shelled = true; w.mood = 'hide'; w.timer = prof.hide_time || 4; c.action = null;
        c.cw.events.push({ type: 'wild', what: 'shell', who: c });
      }
      if (w.mood === 'hide') {
        ch.setMoveInput(V.make(), false);
        c.action = null; c.swingLeft = Math.max(c.swingLeft, 0.4);
        w.anim = 'hide';
        w.act = Math.min(1, (w.act || 0) + dt * 3);
        if (w.timer <= 0) { w.act = 0; w.mood = 'fight'; }
        return;
      }
      w.mood = 'fight';
      chase(c, t);
      w.anim = c.action ? 'attack' : (ch.getHorizontalSpeed() > 0.4 ? 'run' : 'warn');
      w.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0;
      return;
    }
    w.shelled = false;
    const near = p && !p.dead && flatDist(p.ch.position, ch.position) < prof.notice + ch.def.capsule_radius;
    if (near && w.mood === 'roam' && p.ch.getHorizontalSpeed() > 0.5) { w.mood = 'hide'; w.timer = 2.0; }   // startled: a short hide
    if (w.mood === 'hide') {
      ch.setMoveInput(V.make(), false);
      w.anim = 'hide';
      w.act = Math.min(1, (w.act || 0) + dt * 3);
      if (w.timer <= 0) { w.act = 0; w.mood = null; }
      return;
    }
    roam(c, w, dt, { grazeAnim: 'graze', pause: [5, 12], walk: 0.5 });
  }

  // Round 21: the ranged beasts. Calm, they graze near their spot; when you come near (notice) the whole group
  // turns on you; they keep between keep[0] and keep[1] m from you (backing off when you close in) and throw
  // (combat.js fires their shot: it flies straight, so you can step aside).
  function spitter(c, w, p, dt) {
    const ch = c.ch, prof = c.profile;
    const home = w.spot ? V.make(w.spot[0], 0, w.spot[1]) : V.make(w.pocket.pos[0], 0, w.pocket.pos[2]);
    const alive = p && !p.dead;
    if (c.state === 'returning' || (c.state === 'hostile' && flatDist(ch.position, home) > prof.leash && !c.cw.stays(c))) {
      c.state = 'returning'; c.target = null; c.action = null;
      if (goHome(c, w)) w.mood = null;
      return;
    }
    if (c.state !== 'hostile') {
      roam(c, w, dt, { grazeAnim: c.wild.model === 'shardmantis' ? 'still' : 'graze', pause: [4, 10], walk: 0.45 });
      if (alive && !c.calm() && flatDist(p.ch.position, ch.position) < prof.notice && flatDist(p.ch.position, home) < prof.leash) {
        c.cw.becomeHostile(c, p);
        c.cw.provoke(c, p);
      }
      return;
    }
    const t = c.target;
    if (!t || t.dead) { c.state = 'returning'; return; }
    const d = flatDist(ch.position, t.ch.position), to = flatTo(ch.position, t.ch.position);
    const keep = prof.keep || [6, 12];
    if (c.action) { ch.setMoveInput(V.make(), false); ch.setFaceDirection(to); }
    else if (d < keep[0]) { ch.setMoveInput(V.scale(to, -1), true); ch.setFaceDirection(to); }
    else if (d > keep[1] || !c.cw.lineOfSight(ch, t.ch)) ch.setMoveInput(to, true);
    else { ch.setMoveInput(V.make(), false); ch.setFaceDirection(to); }
    const mantis = c.wild.model === 'shardmantis';
    w.anim = c.action ? (mantis ? 'strike' : 'attack') : (ch.getHorizontalSpeed() > 0.4 ? (mantis ? 'run' : 'run') : (mantis ? 'still' : 'warn'));
    w.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0;
  }

  function territorial(c, w, p, dt) {
    const ch = c.ch, prof = c.profile;
    const alive = p && !p.dead;
    const d = alive ? flatDist(p.ch.position, ch.position) : Infinity;
    if (c.state === 'returning' || (c.state === 'hostile' && flatDist(ch.position, V.make(w.pocket.pos[0], 0, w.pocket.pos[2])) > prof.leash && !c.cw.stays(c))) {
      c.state = 'returning'; c.target = null; w.mood = 'home';
      if (goHome(c, w)) w.calm = 3;
      return;
    }
    w.calm = Math.max(0, (w.calm || 0) - dt);
    if (c.state === 'hostile' && w.mood !== 'charge' && w.mood !== 'fight') {
      startCharge(c, w, c.target || p);
    }
    if (w.mood === 'charge') { charge(c, w, dt); return; }
    if (w.mood === 'fight') {
      const t = c.target;
      if (!t || t.dead) { c.state = 'returning'; w.mood = 'home'; return; }
      chase(c, t);
      w.anim = c.action ? 'attack' : (ch.getHorizontalSpeed() > 0.4 ? 'run' : 'warn');
      w.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0;
      // after a while of plain fighting it tries another charge if you back off
      if (!c.action && d > 5 && w.timer <= 0) startCharge(c, w, t);
      return;
    }
    if (alive && d < prof.notice && !w.calm && !c.calm()) {         // (round 31: a passive one doesn't warn you off)
      // warning: face you, head down, stamp; staying close (or coming closer) starts a charge
      if (w.mood !== 'warn') { w.mood = 'warn'; w.warn = 0; }
      ch.setMoveInput(V.make(), false);
      ch.setFaceDirection(V.sub(p.ch.position, ch.position));
      w.anim = 'warn';
      w.warn += dt * (d < prof.close ? 1.6 : 0.6);
      w.act = Math.min(1, w.warn / prof.warn_time);
      if (w.warn >= prof.warn_time || d < prof.close * 0.6) {
        c.cw.becomeHostile(c, p);
        if (c.group) for (const ally of c.group) if (ally !== c && !ally.dead && ally.state !== 'hostile' && flatDist(ally.ch.position, ch.position) < prof.help_radius) c.cw.becomeHostile(ally, p);
        startCharge(c, w, p);
      }
      return;
    }
    if (w.mood === 'warn') { w.mood = null; w.calm = 2; }
    roam(c, w, dt, { grazeAnim: 'graze', pause: [5, 11], walk: 0.5 });
  }

  function startCharge(c, w, target) {
    w.mood = 'charge';
    w.chargeT = 0;
    w.chargeTarget = target;
    w.chargeDir = flatTo(c.ch.position, target.ch.position);
    w.hitDone = false;
    c.cw.events.push({ type: 'wild', what: 'charge', who: c });
  }

  function charge(c, w, dt) {
    const ch = c.ch, ch2 = c.profile.charge, t = w.chargeTarget;
    w.chargeT += dt;
    const windup = ch2.windup * c.cw.diff().enemy_windup;
    if (!t || t.dead) { w.mood = 'fight'; w.timer = 3; return; }
    if (w.chargeT < windup) {
      // gathering itself: head down, digging in (you see it coming)
      ch.setMoveInput(V.make(), false);
      w.chargeDir = flatTo(ch.position, t.ch.position);
      ch.setFaceDirection(w.chargeDir);
      w.anim = 'warn';
      w.act = 1;
      return;
    }
    // run straight; it can only turn a little once it has started
    const want = flatTo(ch.position, t.ch.position);
    const turn = wrap(yawOf(want) - yawOf(w.chargeDir));
    const yaw = yawOf(w.chargeDir) + Math.max(-1, Math.min(1, turn)) * 0.9 * dt;
    w.chargeDir = V.make(Math.sin(yaw), 0, Math.cos(yaw));
    ch.def.sprint_speed = ch2.speed;
    ch.setMoveInput(w.chargeDir, true);
    ch.setFaceDirection(w.chargeDir);
    w.anim = 'charge';
    if (!w.hitDone && C.edgeDist(ch, t.ch) < 0.45) {
      w.hitDone = true;
      c.cw.dealDamage(c, t, ch2.damage * c.cw.diff().enemy_damage, { kind: 'charge' });
      if (!t.dead) {
        t.ch.applyKnockback(w.chargeDir, ch2.knockback);
        c.cw.stun(t, ch2.stun);
      }
    }
    if (w.hitDone || w.chargeT > windup + 2.2) {
      ch.def.sprint_speed = c.profile.run_speed;
      w.mood = 'fight';
      w.timer = 6;
    }
  }

  // Move into reach of `t` (melee), like EnemyController.
  function chase(c, t) {
    const ch = c.ch;
    const atk = c.attack();
    const gap = C.edgeDist(ch, t.ch);
    const to = flatTo(ch.position, t.ch.position);
    if (c.action || gap <= atk.reach * 0.8) { ch.setMoveInput(V.make(), false); ch.setFaceDirection(to); return; }
    ch.setMoveInput(to, true);
  }

  function pack(c, w, p, dt) {
    const ch = c.ch, prof = c.profile;
    const mates = (c.group || [c]).filter((m) => !m.dead);
    // shared by the pocket (one called up on the spot, a road event's hounds, gets its own: round 34b)
    const lead = w.packState || (w.packState = w.pocket.packState || (w.pocket.packState = { alert: false, dart: null, dartUntil: 0 }));
    const home = V.make(w.pocket.pos[0], 0, w.pocket.pos[2]);
    const alive = p && !p.dead;
    const d = alive ? flatDist(p.ch.position, ch.position) : Infinity;
    // A hurt hound (flee_health), or a pack that lost half its number (pack_flee), may break off and run
    // home. Thornhounds don't since 2026-10-26 (owner: "they keep running away").
    const lost = (c.group ? c.group.length : 1) - mates.length;
    const hurt = (prof.flee_health || 0) > 0 && c.health < c.maxHealth * prof.flee_health && c.state === 'hostile';
    const broken = !!prof.pack_flee && lost * 2 >= (c.group ? c.group.length : 1) && lost > 0 && c.state === 'hostile';
    if (w.mood !== 'flee' && (hurt || broken)) {
      w.mood = 'flee'; w.timer = prof.flee_time || 8; w.wary = 0; c.target = null; c.state = 'returning';
      c.cw.events.push({ type: 'wild', what: 'flee', who: c });
    }
    if (w.mood === 'flee') {
      // Runs a short way (flee_distance), then stops and watches you warily; rush it and it bolts
      // again. After a while, or once you are well away, it slinks home.
      c.target = null;
      const far = prof.flee_distance || 24;
      if (alive && d < far && w.timer > 0) { ch.setMoveInput(flatTo(p.ch.position, ch.position), true); w.anim = 'flee'; return; }
      if (alive && d < far + 10 && w.wary < (prof.wary_time || 0)) {
        w.wary += dt;
        if (d < far * 0.55) w.timer = 1.2;                 // you rushed it: off again
        ch.setMoveInput(V.make(), false);
        ch.setFaceDirection(V.sub(p.ch.position, ch.position));
        w.anim = 'warn';
        return;
      }
      if (goHome(c, w)) { w.mood = null; lead.alert = false; }
      return;
    }
    if (c.state === 'returning' || (alive && flatDist(ch.position, home) > prof.leash && !c.cw.stays(c))) {
      c.state = 'returning'; c.target = null; lead.alert = false;
      if (!goHome(c, w)) return;
    }
    if (alive && !lead.alert && !c.calm() && d < prof.notice && flatDist(p.ch.position, home) < prof.leash) {
      lead.alert = true; lead.since = c.cw.time; lead.dart = null;
      for (const m of mates) if (m.state !== 'hostile') c.cw.becomeHostile(m, p);
      c.cw.events.push({ type: 'wild', what: 'howl', who: c });
    }
    if (lead.alert && (!alive || flatDist(p.ch.position, home) > prof.leash * 1.2)) {
      lead.alert = false;
      for (const m of mates) if (!m.cw.stays(m)) { m.state = 'returning'; m.target = null; }      // (round 33: not one you hit)
    }
    if (c.state !== 'hostile' || !c.target || c.target.dead) { roam(c, w, dt, { grazeAnim: 'idle', pause: [3, 8], walk: 0.4 }); return; }
    const t = c.target;
    // One at a time darts in: the hound that has waited longest.
    if (!lead.dart || lead.dart.dead || !mates.includes(lead.dart) || c.cw.time > lead.dartUntil) {
      let best = null;
      for (const m of mates) if (m.wild.mood !== 'flee' && (!best || m.wild.lastDart < best.wild.lastDart)) best = m;
      lead.dart = best; lead.dartUntil = c.cw.time + 3.2;
      if (best) best.wild.lastDart = c.cw.time;
      lead.landed = 0;
    }
    // The hound you are fighting turns and fights you (2026-10-26); one other darts in at a time.
    const fought = alive && p.engaged && p.target === c && t === p;
    if (lead.dart === c || fought) {
      w.mood = 'dart';
      chase(c, t);
      w.anim = c.action ? 'attack' : 'run';
      w.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0;
      if (c.action && c.action.fired) lead.dartUntil = Math.min(lead.dartUntil, c.cw.time + 0.5);
      return;
    }
    // The others circle at a distance, each from its own side.
    w.mood = 'circle';
    c.action = null;
    const i = mates.indexOf(c), n = mates.length;
    const base = yawOf(flatTo(t.ch.position, home)) + Math.PI;     // the side the pack came from
    const ang = base + (i - (n - 1) / 2) * 1.3 + Math.sin(c.cw.time * 0.35 + i) * 0.5;
    const r = prof.circle + Math.sin(c.cw.time * 0.6 + i * 2) * 1.2;
    const spot = V.make(t.ch.position.x + Math.sin(ang) * r, 0, t.ch.position.z + Math.cos(ang) * r);
    const gap = flatDist(ch.position, spot);
    if (gap > 0.8) { ch.setMoveInput(V.scale(flatTo(ch.position, spot), Math.min(1, 0.4 + gap / 6)), gap > 3); w.anim = gap > 3 ? 'run' : 'walk'; } else { ch.setMoveInput(V.make(), false); w.anim = 'idle'; }
    ch.setFaceDirection(V.sub(t.ch.position, ch.position));
  }

  function ambusher(c, w, p, dt) {
    const ch = c.ch, prof = c.profile;
    const home = V.make(w.pocket.pos[0], 0, w.pocket.pos[2]);
    const alive = p && !p.dead;
    if (c.state === 'returning' || (c.state === 'hostile' && flatDist(ch.position, home) > prof.leash && !c.cw.stays(c))) {
      c.state = 'returning'; c.target = null;
      if (goHome(c, w)) { ch.setFaceDirection(V.make(Math.sin(c.homeYaw), 0, Math.cos(c.homeYaw))); w.mood = 'still'; }
      return;
    }
    if (c.state !== 'hostile') {
      // statue-still: not even breathing
      ch.setMoveInput(V.make(), false);
      w.anim = 'still';
      if (alive && !c.calm() && flatDist(p.ch.position, ch.position) < prof.notice) {
        c.cw.becomeHostile(c, p);
        c.cw.events.push({ type: 'wild', what: 'wake', who: c });
      }
      return;
    }
    const t = c.target;
    if (!t || t.dead) { c.state = 'returning'; return; }
    chase(c, t);
    w.anim = c.action ? 'attack' : (ch.getHorizontalSpeed() > 0.4 ? 'run' : 'walk');
    w.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0;
  }

  // ------------------------------------------------------------- the boss
  function boss(c, w, p, dt) {
    const ch = c.ch, prof = c.profile, cw = c.cw;
    const home = V.make(w.pocket.pos[0], 0, w.pocket.pos[2]);
    const alive = p && !p.dead;
    const pd = alive ? flatDist(p.ch.position, home) : Infinity;
    // Reset: you left the hollow (or fell) and stayed away a few seconds. He walks back, heals, and
    // his herd goes home.
    w.awayFor = alive && pd > prof.leash ? (w.awayFor || 0) + dt : 0;
    if (c.state === 'hostile' && (!alive || w.awayFor > (prof.leash_grace || 0) || w.gaveUp)) {
      c.state = 'returning'; c.target = null; w.mood = 'home'; c.action = null;
      if (!w.gaveUp) {
        w.gaveUp = true; w.started = false;
        for (const m of w.summoned || []) if (!m.dead && cw.combatants.indexOf(m) >= 0) cw.remove(m);
        w.summoned = []; w.herdCalled = false;
        if (w.enraged) { w.enraged = false; c.profile = w.baseProfile; ch.def.move_speed = prof.move_speed; ch.def.sprint_speed = prof.run_speed; }
        cw.events.push({ type: 'boss', what: 'reset', who: c });
      }
    }
    // Walking home he ignores you (hitting him then does nothing lasting: he heals at home).
    if (c.state === 'returning') {
      if (goHome(c, w)) { w.mood = null; w.chargeAt = w.stompAt = 0; w.gaveUp = false; }
      return;
    }
    if (c.state !== 'hostile') {
      roam(c, w, dt, { grazeAnim: 'graze', pause: [5, 10], walk: 0.35 });
      // the fight starts below: you came into his hollow, or near him (round 38: near him too, not only his hollow's
      // middle; owner: "old grayhorn sometimes doesent attack you")
      if (alive && (pd < prof.notice || flatDist(p.ch.position, ch.position) < prof.notice)) cw.becomeHostile(c, p);
      return;
    }
    if (!w.started) {          // hostile without noticing you first: you shot him from afar
      w.started = true;
      w.chargeAt = cw.time + 2.5; w.stompAt = cw.time + 5;
      cw.events.push({ type: 'boss', what: 'start', who: c });
    }
    const t = c.target && !c.target.dead ? c.target : p;
    if (!t) return;
    c.target = t;
    const frac = c.health / c.maxHealth;
    // Phase changes: call the herd, then enrage.
    if (!w.herdCalled && frac < prof.herd_at && w.mood !== 'charge' && w.mood !== 'stomp') {
      w.herdCalled = true; w.mood = 'bellow'; w.moodT = 0;
      cw.events.push({ type: 'boss', what: 'herd', who: c });
    }
    if (!w.enraged && frac < prof.enrage_at) {
      w.enraged = true;
      w.baseProfile = c.profile;
      const a = c.profile.attack;
      c.profile = Object.assign({}, c.profile, { attack: Object.assign({}, a, { interval: a.interval / prof.enrage.rate, windup: a.windup * prof.enrage.windup }) });
      ch.def.move_speed = prof.move_speed * prof.enrage.speed; ch.def.sprint_speed = prof.run_speed * prof.enrage.speed;
      cw.events.push({ type: 'boss', what: 'enrage', who: c });
    }
    const quick = w.enraged ? prof.enrage.windup : 1;
    w.moodT = (w.moodT || 0) + dt;
    if (w.mood === 'bellow') {
      // rears up and bellows; two Crag Horns come running from the hollow's edge
      ch.setMoveInput(V.make(), false); c.action = null;
      w.anim = 'warn'; w.act = 1;
      if (w.moodT > 1.4) {
        w.summoned = w.summoned || [];
        for (let k = 0; k < prof.herd; k++) {
          const m = w.wilds.summon(w.pocket, 'craghorn', herdSpot(c, w, t, home, k), t);
          m.struck = true;          // (round 38: it keeps after you while he fights, past a Crag Horn's own leash of 22 m; his reset takes it away)
          w.summoned.push(m);
        }
        w.mood = 'fight';
      }
      return;
    }
    if (w.mood === 'charge') { bossCharge(c, w, t, dt, quick); return; }
    if (w.mood === 'stomp') { bossStomp(c, w, t, dt, quick); return; }
    // Fighting: horn sweeps in reach, a stomp when you stay close, a charge when you keep away.
    w.mood = 'fight';
    const d = flatDist(ch.position, t.ch.position);
    if (!c.action && cw.time >= w.stompAt && d < prof.stomp.radius * 0.8) {
      w.mood = 'stomp'; w.moodT = 0; w.hitDone = false;
      w.stompWind = prof.stomp.windup * cw.diff().enemy_windup * quick;
      cw.events.push({ type: 'telegraph', shape: 'ring', at: V.copy(ch.position), radius: prof.stomp.radius, time: w.stompWind, who: c });
      return;
    }
    // A charge stops at the edge of his ground (prof.arena around the hollow), so fights stay there.
    const dir = flatTo(ch.position, t.ch.position);
    const len = chargeRoom(ch.position, dir, home, prof.arena || 1e9, prof.charge.length);
    if (!c.action && cw.time >= w.chargeAt && len >= 6 && d > 4.5 && d < len + 1) {
      w.mood = 'charge'; w.moodT = 0; w.hitDone = false;
      w.chargeDir = dir;
      w.chargeLen = len;
      w.chargeFrom = V.copy(ch.position);
      w.chargeWind = prof.charge.windup * cw.diff().enemy_windup * quick;
      cw.events.push({ type: 'telegraph', shape: 'line', at: V.copy(ch.position), dir: V.copy(w.chargeDir), length: len,
        width: ch.def.capsule_radius * 2 + 0.6, time: w.chargeWind, who: c });
      return;
    }
    // Pulled (or knocked about) out of his hollow: he walks back in; you follow, or shoot. (Round 38: a charge ends at
    // the hollow's edge, and a step over it sent him walking home past you without a blow; now only well over it, and
    // with you in reach he fights you where he stands.)
    const fromHome = flatDist(ch.position, home);
    if (prof.arena && fromHome > prof.arena + 4) w.homing = true;
    if (w.homing && fromHome < prof.arena - 6) w.homing = false;     // well inside again
    if (w.homing && C.edgeDist(ch, t.ch) <= c.attack().reach + 0.6) w.homing = false;
    if (!c.action && w.homing) {
      ch.setMoveInput(flatTo(ch.position, home), false);
      ch.setFaceDirection(flatTo(ch.position, home));
      w.anim = 'walk';
      return;
    }
    chase(c, t);
    w.anim = c.action ? 'attack' : (ch.getHorizontalSpeed() > 0.4 ? 'run' : 'warn');
    w.act = c.action ? c.action.t / Math.max(0.01, c.action.duration) : 0.3;
  }

  // Round 38: where one of his herd comes in: beside you (on your left or right, 7 m off), inside his hollow, so the
  // fight is on at once (it came from 25 m off on his far side, and passive, it never joined in).
  function herdSpot(c, w, t, home, k) {
    const tp = t.ch.position, side = Math.atan2(tp.z - c.ch.position.z, tp.x - c.ch.position.x) + (k % 2 ? 1 : -1) * (1.75 + 0.25 * Math.floor(k / 2));
    let x = tp.x + Math.cos(side) * 7, z = tp.z + Math.sin(side) * 7;
    const arena = c.profile.arena || 1e9, d = Math.hypot(x - home.x, z - home.z);
    if (d > arena - 2) { const s = (arena - 2) / d; x = home.x + (x - home.x) * s; z = home.z + (z - home.z) * s; }
    return [x, 0, z];
  }

  // How far a charge from `pos` along `dir` can run before leaving the circle of radius r round
  // home (at most `most`; 0 when it would only lead further out).
  function chargeRoom(pos, dir, home, r, most) {
    const ox = pos.x - home.x, oz = pos.z - home.z;
    const b = ox * dir.x + oz * dir.z, cc = ox * ox + oz * oz - r * r;
    const disc = b * b - cc;
    return disc > 0 ? Math.max(0, Math.min(most, -b + Math.sqrt(disc))) : 0;
  }

  // Charge: dig in while the line shows on the ground, then run straight along it.
  function bossCharge(c, w, t, dt, quick) {
    const ch = c.ch, prof = c.profile, cw = c.cw, ch2 = prof.charge;
    c.action = null; c.swingLeft = Math.max(c.swingLeft, 0.3);
    if (w.moodT < w.chargeWind) {
      ch.setMoveInput(V.make(), false);
      ch.setFaceDirection(w.chargeDir);
      w.anim = 'warn'; w.act = 1;
      return;
    }
    ch.def.sprint_speed = ch2.speed * (w.enraged ? prof.enrage.speed : 1);
    ch.setMoveInput(w.chargeDir, true);
    ch.setFaceDirection(w.chargeDir);
    w.anim = 'charge';
    if (!w.hitDone && !t.dead && C.edgeDist(ch, t.ch) < 0.5) {
      w.hitDone = true;
      cw.dealDamage(c, t, ch2.damage * cw.diff().enemy_damage, { kind: 'charge' });
      if (!t.dead) { t.ch.applyKnockback(w.chargeDir, ch2.knockback); cw.stun(t, ch2.stun); }
    }
    const ran = flatDist(ch.position, w.chargeFrom), len = w.chargeLen || ch2.length;
    if (ran >= len || w.moodT > w.chargeWind + len / ch2.speed + 0.6) {
      ch.def.sprint_speed = prof.run_speed * (w.enraged ? prof.enrage.speed : 1);
      w.mood = 'fight';
      w.chargeAt = cw.time + ch2.every * (w.enraged ? 1 / prof.enrage.rate : 1) * (0.85 + 0.3 * cw.random());
    }
  }

  // Stomp: rear up while the ring shows, then slam: everyone inside is hit and thrown back.
  function bossStomp(c, w, t, dt, quick) {
    const ch = c.ch, prof = c.profile, cw = c.cw, st = prof.stomp;
    c.action = null; c.swingLeft = Math.max(c.swingLeft, 0.3);
    ch.setMoveInput(V.make(), false);
    w.anim = 'attack';
    w.act = Math.min(0.62, 0.6 * w.moodT / w.stompWind);
    if (w.moodT >= w.stompWind && !w.hitDone) {
      w.hitDone = true;
      for (const o of cw.enemiesOf(c)) {
        if (flatDist(o.ch.position, ch.position) - o.ch.def.capsule_radius > st.radius) continue;
        cw.dealDamage(c, o, st.damage * cw.diff().enemy_damage, { kind: 'stomp' });
        if (!o.dead) o.ch.applyKnockback(flatTo(ch.position, o.ch.position), st.knockback);
      }
      cw.events.push({ type: 'fx', fx: 'ring', at: V.copy(ch.position), radius: st.radius, color: 'stone' });
      cw.events.push({ type: 'boss', what: 'stomp', who: c });
    }
    if (w.hitDone) {
      w.act = 0.62 + 0.38 * Math.min(1, (w.moodT - w.stompWind) / 0.5);
      if (w.moodT > w.stompWind + 0.6) {
        w.mood = 'fight';
        w.stompAt = cw.time + st.every * (w.enraged ? 1 / prof.enrage.rate : 1) * (0.85 + 0.3 * cw.random());
      }
    }
  }

  function rnd(c, a, b) { return a + (b - a) * c.cw.random(); }

  // ------------------------------------------------------------- ambient critters (not fighters)

  class Critter {
    constructor(species, pocket, random, ground, index) {
      this.species = species;
      this.pocket = pocket;
      this.random = random;
      this.ground = ground;
      this.seed = random();
      this.index = index;
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * pocket.r;
      this.pos = V.make(pocket.pos[0] + Math.cos(a) * r, 0, pocket.pos[2] + Math.sin(a) * r);
      this.pos.y = ground(this.pos.x, this.pos.z);
      this.yaw = random() * Math.PI * 2;
      this.pitch = 0; this.roll = 0;
      this.speed = 0;
      this.state = 'idle';
      this.timer = random() * 3;
      this.goal = null;
      this.alt = 0;
      this.t = 0;
      if (species === 'bellkite') { this.alt = 20 + random() * 10; this.ang = random() * Math.PI * 2; this.state = 'glide'; }
      if (species === 'butterfly') { this.alt = 0.6 + random() * 0.8; this.state = 'fly'; }
      if (species === 'ribbonfin') { this.state = 'swim'; }
    }

    _hop(to, speed, dt) {
      const d = flatDist(this.pos, to);
      if (d < 0.3) return true;
      const dir = flatTo(this.pos, to);
      this.yaw = yawOf(dir);
      const step = Math.min(d, speed * dt);
      this.pos.x += dir.x * step; this.pos.z += dir.z * step;
      this.speed = speed;
      return false;
    }

    _goalNear(r) {
      const a = this.random() * Math.PI * 2, rr = r * (0.3 + 0.7 * this.random());
      const p = this.pocket.pos;
      let x = this.pos.x + Math.cos(a) * rr, z = this.pos.z + Math.sin(a) * rr;
      const dx = x - p[0], dz = z - p[2], out = Math.hypot(dx, dz);
      if (out > this.pocket.r * 1.4) { x = p[0] + dx / out * this.pocket.r; z = p[2] + dz / out * this.pocket.r; }
      return V.make(x, 0, z);
    }

    update(dt, player, events) {
      this.t += dt;
      this.timer -= dt;
      this.speed = 0;
      const pp = player ? player.position : null;
      const near = pp ? flatDist(pp, this.pos) : Infinity;
      switch (this.species) {
        case 'hare': {
          if (near < 7 && this.state !== 'flee') {
            this.state = 'flee'; this.timer = 2.5;
            const away = flatTo(pp, this.pos);
            this.goal = V.make(this.pos.x + away.x * 14, 0, this.pos.z + away.z * 14);
          }
          if (this.state === 'flee') {
            if (this._hop(this.goal, 7.5, dt) || this.timer <= 0) { this.state = 'idle'; this.timer = 2 + this.random() * 3; }
          } else if (this.state === 'hop') {
            if (this._hop(this.goal, 1.6, dt) || this.timer <= 0) { this.state = 'idle'; this.timer = 2 + this.random() * 5; }
          } else if (this.timer <= 0) {
            this.state = 'hop'; this.goal = this._goalNear(5); this.timer = 5;
          }
          this.pos.y = this.ground(this.pos.x, this.pos.z);
          this.anim = this.state === 'idle' ? 'idle' : 'hop';
          break;
        }
        case 'songbird': {
          const g = this.ground(this.pos.x, this.pos.z);
          if (this.state !== 'fly' && near < 5.5) {
            this.state = 'fly'; this.timer = 3 + this.random() * 2;
            const away = flatTo(pp, this.pos);
            const side = (this.random() - 0.5) * 1.4;
            const dir = V.make(away.x * Math.cos(side) - away.z * Math.sin(side), 0, away.x * Math.sin(side) + away.z * Math.cos(side));
            this.goal = V.make(this.pos.x + dir.x * 22, 0, this.pos.z + dir.z * 22);
            this.flightFrom = V.copy(this.pos);
            events.push({ type: 'critter', what: 'flutter', at: V.copy(this.pos) });
          }
          if (this.state === 'fly') {
            const total = Math.max(0.1, flatDist(this.flightFrom, this.goal));
            const done = this._hop(this.goal, 7, dt);
            const k = Math.min(1, flatDist(this.flightFrom, this.pos) / total);
            this.pos.y = this.ground(this.pos.x, this.pos.z) + Math.sin(k * Math.PI) * 3.5;
            if (done) { this.state = 'idle'; this.timer = 1 + this.random() * 2; this.pos.y = this.ground(this.pos.x, this.pos.z); }
            this.anim = 'fly';
          } else {
            if (this.timer <= 0) {
              const r = this.random();
              if (r < 0.45) { this.state = 'peck'; this.timer = 2 + this.random() * 3; } else if (r < 0.8) { this.state = 'hop'; this.goal = this._goalNear(1.5); this.timer = 1.5; } else { this.state = 'idle'; this.timer = 1 + this.random() * 2; }
            }
            if (this.state === 'hop' && this._hop(this.goal, 0.9, dt)) { this.state = 'idle'; this.timer = 0.5; }
            this.pos.y = g;
            this.anim = this.state;
          }
          break;
        }
        case 'butterfly': {
          const home = this.pocket.pos;
          if (this.state === 'rest') {
            if (this.timer <= 0 || near < 2.5) { this.state = 'fly'; this.timer = 4 + this.random() * 6; }
          } else {
            // wandering loops around the pocket, low over the flowers
            const t = this.t * 0.35 + this.seed * 20;
            const r = this.pocket.r * (0.35 + 0.35 * Math.sin(t * 0.7 + this.index));
            const target = V.make(home[0] + Math.cos(t + this.index * 1.7) * r, 0, home[2] + Math.sin(t * 1.3 + this.index) * r);
            this._hop(target, 1.4, dt);
            if (this.timer <= 0 && near > 4) { this.state = 'rest'; this.timer = 2 + this.random() * 4; }
          }
          const g = this.ground(this.pos.x, this.pos.z);
          const want = this.state === 'rest' ? g + 0.35 : g + this.alt + 0.25 * Math.sin(this.t * 3 + this.seed * 9);
          this.pos.y += (want - this.pos.y) * Math.min(1, dt * 4);
          this.anim = this.state === 'rest' ? 'rest' : 'fly';
          break;
        }
        case 'bellkite': {
          // big slow circles high over the land, a few wingbeats now and then, a bell-like call
          const radius = this.pocket.r;
          const w = 0.12 + 0.03 * this.seed;
          this.ang += w * dt;
          const p = this.pocket.pos;
          const x = p[0] + Math.cos(this.ang) * radius, z = p[2] + Math.sin(this.ang) * radius;
          const g = Math.max(this.ground(x, z), 0);
          this.yaw = this.ang + Math.PI;                 // tangent of the circle
          this.pos = V.make(x, g + this.alt + 2 * Math.sin(this.t * 0.2 + this.seed * 5), z);
          this.roll = -0.35;
          this.speed = radius * w;
          if (this.timer <= 0) {
            this.state = this.state === 'flap' ? 'glide' : (this.random() < 0.3 ? 'flap' : 'glide');
            this.timer = this.state === 'flap' ? 1.6 : 4 + this.random() * 6;
            if (this.random() < 0.35) events.push({ type: 'critter', what: 'bell', at: V.copy(this.pos) });
          }
          this.anim = this.state;
          break;
        }
        case 'ribbonfin': {
          // drift as a loose school round the pond
          const p = this.pocket.pos;
          const t = this.t * 0.18 + this.seed * 0.6;
          const r = this.pocket.r * (0.45 + 0.25 * Math.sin(t * 1.7 + this.index));
          const target = V.make(p[0] + Math.cos(t + this.index * 0.35) * r, 0, p[2] + Math.sin(t + this.index * 0.35) * r);
          const fast = near < 3 ? 2.2 : 0.6;
          this._hop(target, fast, dt);
          this.pos.y = this.waterY - 0.22 - 0.08 * Math.sin(this.t + this.index);
          this.anim = 'swim';
          break;
        }
        default: break;
      }
    }
  }

  // ------------------------------------------------------------- the open land's creatures

  class Wilds {
    // env: env_data.json (pockets in env.wildlife, water), creatures: creatures_data.json species
    constructor(cw, env, creatures, opts = {}) {
      this.cw = cw;
      this.lazy = !!opts.lazy;
      this.near = opts.near || LAZY_NEAR;                 // (round 20: the page may bring packs in nearer: a phone, a busier land)
      this.far = Math.max(this.near + 30, opts.far || LAZY_FAR);
      this.world = cw.world;
      this.sizes = creatures;
      this.pockets = [];
      this.critters = [];
      this.walkers = [];       // Hollowbacks: characters (you bump into them) without combat
      this.events = [];
      this.hq = {};            // round 21: headquarters id -> its fighters (all its pockets)
      const ground = (x, z) => this.world.groundY(x, z);
      const water = (env.water && env.water[0]) || null;
      env.wildlife.forEach((pk, i) => {
        // round 8: pockets out in the areas have a level (tougher, worth more) and their own pond
        // (round 13: `leader`, one more creature, an elite, leads the pack: C.makeElite)
        const pocket = { index: i, species: pk.species, pos: pk.pos, r: pk.r, n: pk.n + (pk.leader || 0), members: [], slots: [], level: pk.level || 0,
          area: pk.area || null, leader: pk.leader || 0, chief: pk.chief || null, spots: pk.spots || null, hq: pk.hq || null };
        // (round 21: the pockets of one headquarters share a list: hit one and the rest come)
        if (pk.hq) pocket.hqMembers = (this.hq[pk.hq] = this.hq[pk.hq] || []);
        this.pockets.push(pocket);
        if (FIGHTERS.includes(pk.species)) {
          pocket.packState = { alert: false, dart: null, dartUntil: 0 };
          for (let k = 0; k < pocket.n; k++) pocket.slots.push({ member: null, respawnAt: 0, gone: false, elite: k < pocket.leader });
          pocket.present = !this.lazy;
          if (!this.lazy) for (const slot of pocket.slots) this._spawn(pocket, slot);
        } else if (pk.species === 'hollowback') {
          for (let k = 0; k < pk.n; k++) this._walker(pocket, k);
        } else {
          for (let k = 0; k < pk.n; k++) {
            const cr = new Critter(pk.species, pocket, cw.random, ground, k);
            const wy = typeof pk.water_y === 'number' ? pk.water_y : (water ? water.y : null);
            if (pk.species === 'ribbonfin' && wy !== null) { cr.waterY = wy; cr.pos.y = wy - 0.25; }
            this.critters.push(cr);
          }
        }
      });
      cw.encounters.push(this);
    }

    _place(pocket, k, n) {
      if (pocket.spots && pocket.spots[k]) {             // (round 21: its own spot in a headquarters' ring)
        const [x, z] = pocket.spots[k];
        return [x, this.world.groundY(x, z) + 0.05, z];
      }
      const a = (k / Math.max(1, n)) * Math.PI * 2 + this.cw.random() * 0.8;
      const r = pocket.r * (n > 1 ? 0.35 + 0.4 * this.cw.random() : 0);
      const x = pocket.pos[0] + Math.cos(a) * r, z = pocket.pos[2] + Math.sin(a) * r;
      return [x, this.world.groundY(x, z) + 0.05, z];
    }

    _def(species) {
      const prof = WILD[species] || {};
      const k = prof.size || 1;                           // (round 21: a ranged beast on its kind's model, smaller)
      const s0 = this.sizes[prof.model || species], size = { radius: s0.radius * k, height: s0.height * k };
      return Object.assign({}, S.DEFINITION_DEFAULTS, {
        id: species, display_name: prof.name || species, move_speed: prof.move_speed || 0.5, sprint_speed: prof.run_speed || 1,
        acceleration: 14, deceleration: 18, turn_speed: 5, air_dash: false, jump_velocity: 0,
        capsule_radius: Math.max(0.2, prof.boss ? Math.min(1.1, size.radius * 0.85) : Math.min(0.6, size.radius * 0.75)), capsule_height: Math.max(0.6, size.height),
      });
    }

    _spawn(pocket, slot) {
      const species = pocket.species, prof = WILD[species];
      const k = pocket.slots.indexOf(slot);
      const ch = new S.GameCharacter(this._def(species), this._place(pocket, k, pocket.slots.length), new WildController());
      ch.facingYaw = this.cw.random() * Math.PI * 2;
      this.world.characters.push(ch);
      const c = this.cw.add(ch, Object.assign({ id: species }, prof));
      this._level(c, pocket);
      c.maxHealth = c.health = Math.round(prof.max_health * this.cw.diff().enemy_health * c.hpScale);
      if (prof.size) c.size = prof.size;                                // (round 21: a ranged beast is smaller)
      if (slot.elite) C.makeElite(c);
      if (pocket.chief) C.makeChief(c, pocket.chief);                  // (round 20: a territory's small boss)
      c.homeYaw = ch.facingYaw;
      c.despawn = true;
      c.group = pocket.members;
      if (pocket.hqMembers) {
        const list = pocket.hqMembers;
        for (let i = list.length - 1; i >= 0; i--) if (this.cw.combatants.indexOf(list[i]) < 0) list.splice(i, 1);    // (the fallen and the gone)
        c.hq = list; list.push(c);
      }
      c.encounter = this;
      const model = prof.model || species, still = model === 'shardmantis';
      c.wild = { species, model, pocket, packState: pocket.packState, mood: null, anim: still ? 'still' : 'graze',
        rest: still ? 'still' : 'idle', t: 0, timer: 0, act: 0, lastDart: -1e9, awake: true, seed: this.cw.random(),
        wilds: this, spot: pocket.spots ? pocket.spots[k] || null : null };
      if (prof.boss) { c.boss = true; pocket.boss = c; }
      if (species === 'mossback') c.takenMultiplier = () => (c.wild.mood === 'hide' ? prof.hidden_damage : 1);
      pocket.members.push(c);
      slot.member = c;
      this.cw.events.push({ type: 'spawn', ch, who: c, id: species });
      return c;
    }

    // A creature called into a fight (the boss's herd): hostile at once, never comes back.
    summon(pocket, species, pos, target) {
      const prof = WILD[species];
      const ch = new S.GameCharacter(this._def(species), [pos[0], this.world.groundY(pos[0], pos[2]) + 0.05, pos[2]], new WildController());
      this.world.characters.push(ch);
      const c = this.cw.add(ch, Object.assign({ id: species }, prof));
      this._level(c, pocket);
      c.maxHealth = c.health = Math.round(prof.max_health * this.cw.diff().enemy_health * c.hpScale);
      c.despawn = true;
      c.encounter = this;
      if (!pocket.packState) pocket.packState = { alert: false, dart: null, dartUntil: 0 };     // (round 34b: a pack's shared state)
      if (prof.size) c.size = prof.size;
      // (round 46: `model`: without it a beast that wears another's body, a Thornspitter, came with none: "an invisible mob")
      c.wild = { species, model: prof.model || species, pocket, packState: pocket.packState, mood: null, anim: 'run', rest: 'idle', t: 0, timer: 0, act: 0, lastDart: -1e9, awake: true,
        seed: this.cw.random(), wilds: this, summoned: true };
      this.cw.events.push({ type: 'spawn', ch, who: c, id: species });
      // (round 38, owner: "when he summons help ... should be in combat already": one called up to fight fights, even a
      // kind that is passive out in the land, like Old Greyhorn's Crag Horns, which never turned on you before)
      if (target) c.force = true;
      this.cw.becomeHostile(c, target);
      return c;
    }

    // A pocket's level above the creature's own (combat_data.json "levels"): health and damage up.
    _level(c, pocket) {
      const L = C.DATA.levels;
      if (!pocket.level || !L) return;
      c.level = pocket.level;
      c.power = C.levelPower((L.wild || {})[c.id] || 1, pocket.level);
      c.hpScale = C.levelHealth((L.wild || {})[c.id] || 1, pocket.level);       // (round 14: health at its own rate)
    }

    _walker(pocket, k) {
      const ch = new S.GameCharacter(this._def('hollowback'), this._place(pocket, k, pocket.n), null);
      ch.def.move_speed = 0.45;
      const walker = { species: 'hollowback', ch, pocket, ang: this.cw.random() * Math.PI * 2, pause: 0, seed: this.cw.random(), anim: 'walk' };
      ch.controller = {
        updateIntent: (c2, dt) => {
          // a slow loop round the pocket, with long pauses
          walker.pause -= dt;
          if (walker.pause > 0) { c2.setMoveInput(V.make(), false); walker.anim = 'idle'; return; }
          if (walker.pause < -14) walker.pause = 4 + this.cw.random() * 6;
          walker.ang += dt * 0.04;
          const p = pocket.pos;
          const goal = V.make(p[0] + Math.cos(walker.ang + k * Math.PI) * pocket.r, 0, p[2] + Math.sin(walker.ang + k * Math.PI) * pocket.r);
          c2.setMoveInput(V.scale(flatTo(c2.position, goal), flatDist(c2.position, goal) > 0.5 ? 1 : 0), false);
          walker.anim = 'walk';
        },
      };
      this.world.characters.push(ch);
      this.walkers.push(walker);
      this.cw.events.push({ type: 'wild_walker', walker });
    }

    // Every physics step (CombatWorld runs encounters).
    update(dt) {
      const p = this.cw.player;
      const pp = p ? p.ch.position : null;
      for (const pocket of this.pockets) {
        const far = pp ? flatDist(pp, V.make(pocket.pos[0], 0, pocket.pos[2])) : Infinity;
        if (this.lazy && pocket.slots.length && !this._present(pocket, far)) continue;
        for (const slot of pocket.slots) {
          const m = slot.member;
          if (m) {
            m.wild.awake = far < AWAKE;
            // far away and standing still: skip its physics too (wakes the moment you come near)
            m.ch.asleep = !m.wild.awake && !m.dead && m.ch.onFloor && m.ch.getHorizontalSpeed() < 0.05;
          }
          if (m && m.dead && !slot.respawnAt && !slot.gone) {
            const wait = WILD[pocket.species].respawn;
            if (wait > 0) slot.respawnAt = this.cw.time + wait; else slot.gone = true;
          }
          if (m && slot.respawnAt && this.cw.time >= slot.respawnAt && far > RESPAWN_AWAY && this.cw.combatants.indexOf(m) < 0) {
            pocket.members.splice(pocket.members.indexOf(m), 1);
            slot.respawnAt = 0;
            this._spawn(pocket, slot);
          }
        }
      }
      for (const w of this.walkers) {
        const far = pp ? flatDist(pp, w.ch.position) > AWAKE : false;
        w.ch.asleep = far && w.ch.onFloor;
      }
      for (const cr of this.critters) {
        if (pp && flatDist(pp, cr.pos) > AWAKE && cr.species !== 'bellkite') continue;
        cr.update(dt, pp ? p.ch : null, this.events);
      }
    }

    // (lazy) whether the pack is in the world now: it comes in when you are near, goes out when far and calm
    _present(pocket, far) {
      if (!pocket.present && far < this.near) {
        pocket.present = true;
        for (const slot of pocket.slots) if (!slot.gone && (!slot.member || (slot.respawnAt && this.cw.time >= slot.respawnAt))) this._fill(pocket, slot);
      } else if (pocket.present && far > this.far && pocket.members.every((m) => m.dead || m.state !== 'hostile')) {
        pocket.present = false;
        for (const slot of pocket.slots) {
          const m = slot.member;
          if (m && !m.dead) {
            if (this.cw.combatants.indexOf(m) >= 0) this.cw.remove(m);
            pocket.members.splice(pocket.members.indexOf(m), 1);
            slot.member = null;
          }
        }
      }
      return pocket.present;
    }
    _fill(pocket, slot) {
      const old = slot.member;
      if (old) {
        const i = pocket.members.indexOf(old);
        if (i >= 0) pocket.members.splice(i, 1);
        if (this.cw.combatants.indexOf(old) >= 0) this.cw.remove(old);
      }
      slot.respawnAt = 0;
      this._spawn(pocket, slot);
    }
    // how many creatures are in the world now (lazy: the packs near you)
    present() { return this.pockets.reduce((n, pk) => n + pk.members.filter((m) => !m.dead).length, 0); }

    fighters() { return this.cw.combatants.filter((c) => c.wild); }
  }

  const api = { Wilds, WildController, Critter, FIGHTERS, AWAKE, LAZY_NEAR, LAZY_FAR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxWildlife = api;
})(typeof window !== 'undefined' ? window : globalThis);
