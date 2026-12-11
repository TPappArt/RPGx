// Round 38 (owner, 2026-12-08: "gibe bosses some different abilities" and "multiplet type of food can be used at the
// same time"): the data, in combat_data.json.
//
//   bosses   sixteen bosses fought with the same two blows (a sweep and a ring; then a call for help), and three
//            beasts that were copies of others, each get a kit of their own, with the new moves (bossfight.js):
//              blink   vanish and strike out of a ring behind you      guard   shield up: hit it from behind
//              snare   a net or a bola that holds you                  traps   snap traps round you
//              mend    it heals: hit it hard to break it               tether  a grip that drains you: get away
//              quake   a row of bursts runs at you                     cone `count`: a flurry; line `trail`: fire
//            and phase hints that say what to do. The castle lords fight on the top of a keep (6.5 m across), so
//            theirs fit in there.
//            Also: Grizzlemane, Old Ironhorn and the Ash-Mother said the words of the beasts they were copied from
//            (Bramblemaw, Redhorn, Mother Silt); now their own.
//   items    every meal's text: it works alongside the other meals
// Run after round23.js and castles24.js (they write these bosses afresh). Safe to run again.
//   node tools/web_preview/content/r38.js
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(path.resolve(__dirname, '..'), 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));

// ------------------------------------------------------------------ the moves, by kind
const cone = (name, o) => Object.assign({ kind: 'cone', name, range: 5, angle: 100, windup: 0.8, damage: 30, knockback: 2.5, every: 7, fx: 'stone' }, o);
const ring = (name, o) => Object.assign({ kind: 'ring', name, radius: 5, windup: 1.0, damage: 40, knockback: 4, every: 10, range: 6 }, o);
const line = (name, o) => Object.assign({ kind: 'line', name, length: 12, width: 2.4, windup: 0.85, damage: 32, knockback: 4, every: 8, speed: 15, min_range: 4, past: 3 }, o);
const leap = (name, o) => Object.assign({ kind: 'leap', name, range: 12, min_range: 4, radius: 3, windup: 1.1, height: 3, damage: 38, knockback: 4.5, every: 10, fx: 'stone' }, o);
const hazards = (name, o) => Object.assign({ kind: 'hazards', name, count: 4, spread: 5, radius: 2.2, windup: 1.2, damage: 30, every: 10, fx: 'rocks' }, o);
const pools = (name, o) => Object.assign({ kind: 'pools', name, count: 3, spread: 4, radius: 2.0, windup: 1.1, damage: 20, life: 7, dps: 12, every: 10, fx: 'fire' }, o);
const volley = (name, o) => Object.assign({ kind: 'volley', name, shot: 'arrow', count: 5, spread: 50, waves: 2, every_wave: 0.55, turn: 8, speed: 15, range: 20, windup: 0.8, damage: 18, every: 9 }, o);
const pull = (name, o) => Object.assign({ kind: 'pull', name, radius: 9, hit_radius: 3.6, time: 1.8, strength: 3.0, damage: 38, knockback: 4, every: 12, fx: 'silt' }, o);
const quake = (name, o) => Object.assign({ kind: 'quake', name, length: 13, step: 2, radius: 1.6, gap: 0.11, windup: 1.0, damage: 32, knockback: 3, every: 9, fx: 'stone' }, o);
const snare = (name, o) => Object.assign({ kind: 'snare', name, count: 1, spread: 3, radius: 1.8, windup: 0.95, damage: 16, hold: 2, slow: 0.15, every: 9, range: 15, fx: 'thorn' }, o);
const traps = (name, o) => Object.assign({ kind: 'traps', name, count: 3, spread: 5, radius: 1.0, arm: 1.0, life: 22, damage: 22, hold: 2, slow: 0.1, most: 5, every: 13, fx: 'steel' }, o);
const blink = (name, o) => Object.assign({ kind: 'blink', name, radius: 2.4, behind: 1.6, windup: 0.95, damage: 30, knockback: 2.5, every: 10, fx: 'shadow' }, o);
const guard = (name, o) => Object.assign({ kind: 'guard', name, time: 4, taken: 0.15, arc: 150, turn: 75, walk: 0.45, every: 13,
  bash: { name: 'Shield Bash', range: 4, angle: 90, windup: 0.6, damage: 34, knockback: 4.5, fx: 'steel' } }, o);
const mend = (name, o) => Object.assign({ kind: 'mend', name, time: 4.5, heal: 0.12, breaks: 0.04, dazed: 2.5, below: 0.8, every: 22 }, o);
const tether = (name, o) => Object.assign({ kind: 'tether', name, range: 9, time: 5, dps: 14, leech: 0.012, dazed: 1.6, every: 12, fx: 'shadow' }, o);
const call = (line) => ({ kind: 'call', roles: ['cutthroat', 'archer'], line });
const covered = { kind: 'bristle', taken: 0.6, label: 'Covered', icon: 'guard' };

// ------------------------------------------------------------------ the people
// Each: phases (three: the third at 30% with a roar), the words that change, and what each phase's hint says.
const KITS = {
  // Garrow, the hammer: he leaps on you, cracks the ground at you, and at the end swings three times running.
  r23_garrow: {
    lines: { hint: 'He leaps where you stand: move when the ring shows. When the crack runs at you, step to the side.' },
    phases: [
      { at: 1, moves: [leap('Hammerfall', { range: 13, radius: 3.2, damage: 40 }), cone('Sweeping Blow', { angle: 110, damage: 32, knockback: 3 }), ring('Ground Breaker', { radius: 5.5, damage: 44, every: 12, range: 7 })] },
      { at: 0.6, enter: [call('Garrow bellows: "Deserters! To me!"')], mechanic: covered,
        hint: 'His deserters cover him: put them down first. The crack in the ground runs at you: step to the side.',
        moves: [quake('Fault Line', { damage: 36 }), cone('Sweeping Blow', { angle: 110, damage: 32, knockback: 3 }), ring('Ground Breaker', { radius: 5.5, damage: 44, range: 7 })] },
      { at: 0.3, roar: 1.5, line: 'Garrow throws his helm aside and comes on faster.',
        hint: 'Three blows in a row now: step out between them. The cracks fan out: get round them.',
        moves: [cone('Oathbreaker\'s Fury', { count: 3, gap: 0.55, angle: 100, windup: 0.75, damage: 26, knockback: 2, every: 8 }), leap('Hammerfall', { range: 13, radius: 3.2, damage: 40, every: 9 }),
          quake('Fault Line', { rows: 3, fan: 22, damage: 34, every: 10 })] },
    ],
  },
  // Hask, the poacher: bolas, snap traps round you, arrows; at the end he drops the snares and comes in with the knife.
  r23_hask: {
    lines: { hint: 'A bola holds you where it lands: step out of its ring. Mind the snap traps on the ground.' },
    phases: [
      { at: 1, moves: [traps('Snap Traps', { count: 3 }), snare('Bola', { range: 16 }), cone('Skinning Cut', { range: 4.5, angle: 90, windup: 0.7, damage: 30, knockback: 2, every: 6, fx: 'steel' })] },
      { at: 0.6, enter: [call('Hask whistles: snares and bows answer from the rocks!')], mechanic: covered,
        hint: 'His poachers cover him: shoot them first. Step out of the arrows\' path, and the bolas\' rings.',
        moves: [volley('Arrow Fan', { count: 5, spread: 50, waves: 2, speed: 16 }), snare('Bola', { every: 8 }), traps('Snap Traps', { every: 12 })] },
      { at: 0.3, roar: 1.5, line: 'Hask Ravel drops his snares and comes for you himself.',
        hint: 'He rushes you, then cuts twice: step aside, then back out of the second cut.',
        moves: [line('Hunter\'s Rush', { length: 11, width: 2.2, windup: 0.75, damage: 30, knockback: 3.5, every: 7, min_range: 3.5 }),
          cone('Skinning Cuts', { count: 2, gap: 0.5, range: 4.5, angle: 90, windup: 0.65, damage: 28, knockback: 2, every: 6, fx: 'steel' }), snare('Bola', { count: 2, spread: 3, every: 8 })] },
    ],
  },
  // Morrow, the stolen lamp: she steps through its light to behind you, flares it, rains sparks; at the end it burns white.
  r23_morrow: {
    lines: { hint: 'She steps through the lamp\'s light and comes out behind you: when the ring shows at your back, move. Keep out of the rings she calls down.' },
    phases: [
      { at: 1, moves: [blink('Lamp Step', { fx: 'blast', every: 11 }), cone('Lamp Flare', { range: 6, angle: 60, windup: 0.9, damage: 28, burn: 12, knockback: 1.5, fx: 'fire' }),
        hazards('Falling Sparks', { count: 4, spread: 5, damage: 30, fx: 'fire' })] },
      { at: 0.6, enter: [call('Morrow lifts the lamp high: wreckers come to its light!')], mechanic: covered,
        hint: 'Her wreckers cover her: put them out first. The spilled oil burns: don\'t stand in it.',
        moves: [pools('Spilled Lamp Oil', { count: 3, spread: 5, radius: 2.2, every: 11 }), blink('Lamp Step', { fx: 'blast', every: 10 }), cone('Lamp Flare', { range: 6, angle: 60, windup: 0.9, damage: 28, burn: 12, knockback: 1.5, fx: 'fire' })] },
      { at: 0.3, roar: 1.5, line: 'The stolen lamp flares white in Morrow\'s hands.',
        hint: 'White light in three waves: step out of the fan. She steps behind you twice now.',
        moves: [volley('White Light', { shot: 'spark', count: 7, spread: 70, waves: 3, every_wave: 0.5, turn: 14, speed: 13, windup: 0.9, damage: 16 }), blink('Lamp Step', { fx: 'blast', count: 2, every: 9 }),
          hazards('Falling Sparks', { count: 5, spread: 5, damage: 30, fx: 'fire' })] },
    ],
  },
  // Corran, the knife: quick cuts, a step out of the reeds behind you, thrown knives.
  r23_corran: {
    lines: { hint: 'He cuts three times running: step back out of reach. When he vanishes, a ring shows behind you: move.' },
    phases: [
      { at: 1, moves: [blink('Reed Step', { radius: 2.2, behind: 1.5, windup: 0.85, damage: 28, knockback: 2 }), cone('Knife Flurry', { count: 3, gap: 0.45, range: 3.6, angle: 75, windup: 0.6, damage: 20, knockback: 1, every: 6.5, fx: 'steel' })] },
      { at: 0.6, enter: [call('Corran whistles: smugglers come out of the reeds!')], mechanic: covered,
        hint: 'His smugglers cover him: put them down first. Thrown knives fly straight: step out of their line.',
        moves: [volley('Thrown Knives', { shot: 'bolt', count: 3, spread: 24, waves: 3, every_wave: 0.45, turn: 0, speed: 17, windup: 0.7, damage: 16, every: 8 }),
          blink('Reed Step', { radius: 2.2, behind: 1.5, windup: 0.85, damage: 28, knockback: 2 }), cone('Knife Flurry', { count: 3, gap: 0.45, range: 3.6, angle: 75, windup: 0.6, damage: 20, knockback: 1, every: 6.5, fx: 'steel' })] },
      { at: 0.3, roar: 1.5, line: 'Corran Vell draws a second knife.',
        hint: 'Four cuts now, and he steps behind you twice. The black water is poisoned: keep out of it.',
        moves: [blink('Reed Step', { radius: 2.2, behind: 1.5, windup: 0.8, damage: 26, knockback: 2, count: 2, every: 9 }),
          cone('Knife Flurry', { count: 4, gap: 0.4, range: 3.6, angle: 75, windup: 0.55, damage: 18, knockback: 1, every: 6, fx: 'steel' }), pools('Poisoned Water', { count: 2, spread: 4, fx: 'silt', every: 11 })] },
    ],
  },
  // Merek, who sells water: sand in your eyes, a charge, sinking sand; at the end he drinks from his skin to mend.
  r23_merek: {
    lines: { hint: 'He charges along the line: step aside. Run out of the sinking sand before it closes.' },
    phases: [
      { at: 1, moves: [line('Salt Charge', { length: 12, width: 2.6, windup: 0.9, damage: 34, every: 9 }), cone('Sand Kick', { range: 5.5, angle: 70, windup: 0.75, damage: 26, every: 6.5, fx: 'sand' })] },
      { at: 0.6, enter: [call('Merek roars for his deserters!')], mechanic: covered,
        hint: 'His deserters cover him: put them down first. Sinking sand drags you in: run out of it, or dash.',
        moves: [pull('Sinking Sand', { strength: 3.2, damage: 40, fx: 'sand' }), hazards('Dust Rings', { count: 4, spread: 5, fx: 'sand' }), line('Salt Charge', { length: 12, width: 2.6, windup: 0.9, damage: 34, every: 9 })] },
      { at: 0.3, roar: 1.5, line: 'Merek Saltjaw swings wild.',
        hint: 'When he drinks from his water skin, hit him hard: enough and it bursts.',
        moves: [mend('Water Skin', { line: 'Merek drinks deep from his water skin: hit him hard to spill it!', broken_line: 'The water skin bursts: Merek chokes and reels!', every: 20 }),
          line('Salt Charge', { count: 2, gap: 0.7, length: 12, width: 2.6, windup: 0.85, damage: 32, every: 8 }), pull('Sinking Sand', { strength: 3.2, damage: 40, fx: 'sand', every: 11 }), cone('Sand Kick', { range: 5.5, angle: 70, windup: 0.75, damage: 26, every: 6.5, fx: 'sand' })] },
    ],
  },
  // Kell, the false light: the lantern swung round him, burning oil, a charge that leaves fire; then the dark.
  r23_kell: {
    lines: { hint: 'Step out of the lantern\'s swing. The oil burns where it lands: don\'t stand in it.' },
    phases: [
      { at: 1, moves: [ring('Lantern Swing', { spin: true, radius: 4.6, windup: 0.95, damage: 34, knockback: 3.5, every: 8, range: 5.5, fx: 'fire' }), pools('Lamp Oil', { count: 2, spread: 4, radius: 2.2, damage: 18 })] },
      { at: 0.6, enter: [call('Kell swings the lantern: wreckers answer!')], mechanic: covered,
        hint: 'His wreckers cover him: put them out first. His charge leaves a trail of fire.',
        moves: [line('Burning Wake', { length: 12, width: 2.4, windup: 0.9, damage: 32, trail: { every: 2, radius: 1.4, life: 6, dps: 12, fx: 'fire' } }),
          ring('Lantern Swing', { spin: true, radius: 4.6, windup: 0.95, damage: 34, knockback: 3.5, every: 8, range: 5.5, fx: 'fire' }), pools('Lamp Oil', { count: 2, spread: 4, radius: 2.2, damage: 18 })] },
      { at: 0.3, roar: 1.5, line: 'Kell Brine smashes the lantern and fights in the dark.',
        hint: 'He comes out of the dark behind you, twice: move when the ring shows. His gaff hook drags you in.',
        moves: [blink('Out of the Dark', { count: 2, windup: 0.9, damage: 28, knockback: 2, every: 9 }), pull('Gaff Hook', { radius: 10, hit_radius: 3.4, time: 1.6, strength: 3.6, damage: 34, knockback: 3.5, every: 11, fx: 'steel' }),
          line('Burning Wake', { length: 12, width: 2.4, windup: 0.85, damage: 32, every: 8, trail: { every: 2, radius: 1.4, life: 6, dps: 12, fx: 'fire' } })] },
    ],
  },

  // ---- the castle lords (on the top of a keep: 6.5 m across)
  // Mother Grieve, the Tombcutters' matron: a grave's grip that drains you; then the old lords' grave markers ward her.
  c24_thornwatch_lord: {
    lines: { start: 'Mother Grieve rises from the strongbox: "More diggers for the dark."', ward: 'Mother Grieve raises the old lords\' grave markers: while they stand, nothing touches her!',
      ward_down: 'The last grave marker cracks: Mother Grieve reels!', hint: 'When she grips you, get away from her: far enough and the grip snaps.' },
    phases: [
      { at: 1, moves: [tether('Grave Grip', { range: 5, time: 5, dps: 14, every: 12, line: 'Mother Grieve grips you with the grave: get away from her!' }), hazards('Tomb Dust', { count: 3, spread: 3.5, radius: 1.9, windup: 1.15, damage: 28, every: 8, fx: 'shadow' }),
        cone('Staff Sweep', { range: 4.5, angle: 120, damage: 26, knockback: 3, every: 6, fx: 'shadow' })] },
      { at: 0.6, roar: 1.5, line: 'Mother Grieve calls on the old lords\' graves!', enter: [{ kind: 'pylons', count: 3, health: 420, model: 'shadeanchor', name: 'Grave Marker', at: 0.62 }],
        mechanic: { kind: 'ward', stun: 3 },
        hint: 'Nothing touches her while the grave markers stand: break them. Get away when she grips you.',
        moves: [tether('Grave Grip', { range: 5, time: 5, dps: 14, every: 11, line: 'Mother Grieve grips you with the grave: get away from her!' }), hazards('Tomb Dust', { count: 3, spread: 3.5, radius: 1.9, windup: 1.15, damage: 28, every: 7, fx: 'shadow' }),
          cone('Staff Sweep', { range: 4.5, angle: 120, damage: 26, knockback: 3, every: 6, fx: 'shadow' })] },
      { at: 0.3, roar: 1.5, enter: [call('Mother Grieve calls her diggers up out of the dark!')], mechanic: covered,
        hint: 'Her diggers cover her: put them down first. The tomb dust falls thick now.',
        moves: [hazards('Tomb Dust', { count: 5, spread: 3.5, radius: 1.8, windup: 1.1, damage: 28, every: 7, fx: 'shadow' }), tether('Grave Grip', { range: 5, time: 5, dps: 16, every: 9, line: 'Mother Grieve grips you with the grave: get away from her!' }),
          cone('Staff Sweep', { range: 4.5, angle: 120, damage: 26, knockback: 3, every: 5.5, fx: 'shadow' })] },
    ],
  },
  // Corvin Snare, the poacher-lord: his yard is set with traps; nets, arrows, a hunter's pounce.
  c24_briarhold_lord: {
    lines: { start: 'Corvin Snare looks up from his pelts: "Mind your step. I set the yard myself."', hint: 'Snap traps lie round you: walk round them. A net holds you where it lands.' },
    phases: [
      { at: 1, moves: [traps('Snap Traps', { count: 3, spread: 4.5, radius: 0.95, every: 12 }), volley('Hunting Arrows', { count: 3, spread: 30, waves: 2, turn: 0, speed: 17, range: 16, windup: 0.75, damage: 20, every: 6.5 })] },
      { at: 0.6, enter: [call('Corvin Snare calls the garrison!')], mechanic: covered,
        hint: 'The garrison covers him: deal with them first. Step out of the nets\' rings.',
        moves: [snare('Weighted Net', { count: 3, spread: 2.5, radius: 1.7, windup: 1.0, damage: 14, range: 14 }), volley('Hunting Arrows', { count: 3, spread: 30, waves: 2, turn: 0, speed: 17, range: 16, windup: 0.75, damage: 20, every: 6.5 }),
          traps('Snap Traps', { count: 2, spread: 4.5, radius: 0.95, every: 12 })] },
      { at: 0.3, roar: 1.5, line: 'Corvin Snare roars and fights harder.',
        hint: 'He pounces where you stand: move when the ring shows. Mind the traps.',
        moves: [leap('Hunter\'s Pounce', { range: 10, min_range: 3, radius: 2.6, windup: 1.0, height: 2.8, damage: 32, knockback: 3.5, every: 8 }), snare('Weighted Net', { count: 2, spread: 2.5, radius: 1.7, windup: 1.0, damage: 14, range: 14 }),
          traps('Snap Traps', { count: 3, spread: 4.5, radius: 0.95, every: 10 }), volley('Hunting Arrows', { count: 3, spread: 30, waves: 2, turn: 0, speed: 17, range: 16, windup: 0.75, damage: 20, every: 6 })] },
    ],
  },
  // Vashka Redscar: "he fights like the sand: everywhere at once": rushes, a sandstorm, and at the end he's behind you.
  c24_redsand_lord: {
    lines: { start: 'Vashka Redscar spins his axe: "The sand takes everything. Today it takes you."', hint: 'He rushes twice: step aside each time. Step out of the axe\'s arc.' },
    phases: [
      { at: 1, moves: [line('Sand Rush', { count: 2, gap: 0.7, length: 9, width: 2.2, windup: 0.8, damage: 30, min_range: 3, past: 2 }), cone('Axe Arc', { range: 4.5, angle: 120, windup: 0.75, damage: 30, every: 6, fx: 'sand' })] },
      { at: 0.6, enter: [call('Vashka Redscar calls the garrison!')], mechanic: covered,
        hint: 'The garrison covers him: deal with them first. The sandstorm\'s rings fall all round you.',
        moves: [hazards('Sandstorm', { count: 5, spread: 4, radius: 1.9, damage: 28, every: 9, fx: 'sand' }), line('Sand Rush', { count: 2, gap: 0.7, length: 9, width: 2.2, windup: 0.8, damage: 30, min_range: 3, past: 2 }),
          cone('Axe Arc', { range: 4.5, angle: 120, windup: 0.75, damage: 30, every: 6, fx: 'sand' })] },
      { at: 0.3, roar: 1.5, line: 'Vashka Redscar roars, and the sand rises round him.',
        hint: 'Everywhere at once: he vanishes and comes out behind you, twice. Then he whirls: get out of the ring.',
        moves: [blink('Sand Step', { count: 2, radius: 2.3, windup: 0.85, damage: 28, every: 9, fx: 'sand' }), ring('Red Whirl', { spin: true, radius: 4.2, windup: 0.9, damage: 34, knockback: 3.5, every: 8, range: 5, fx: 'sand' }),
          hazards('Sandstorm', { count: 5, spread: 4, radius: 1.9, damage: 28, every: 9, fx: 'sand' })] },
    ],
  },
  // Ogrin Slagjaw: "he hits like a falling bell": slag cracks, a crushing maul, molten spit, a furnace leap.
  c24_highcrag_lord: {
    lines: { start: 'Ogrin Slagjaw lifts his hammer: "Another one for the forge!"', hint: 'The slag crack runs at you and burns: step to the side. Get out of the maul\'s ring.' },
    phases: [
      { at: 1, moves: [quake('Slag Crack', { length: 10, step: 1.8, radius: 1.5, gap: 0.1, damage: 34, fx: 'fire', pool: { life: 4, dps: 10 } }), ring('Crushing Maul', { radius: 4.2, windup: 1.1, damage: 44, knockback: 4.5, every: 10, range: 5 })] },
      { at: 0.6, enter: [call('Ogrin Slagjaw calls the garrison!')], mechanic: covered,
        hint: 'The garrison covers him: deal with them first. Molten slag burns where it lands.',
        moves: [pools('Molten Spit', { count: 3, spread: 3.5, radius: 1.8, damage: 20, every: 10 }), quake('Slag Crack', { length: 10, step: 1.8, radius: 1.5, gap: 0.1, damage: 34, fx: 'fire', pool: { life: 4, dps: 10 } }),
          ring('Crushing Maul', { radius: 4.2, windup: 1.1, damage: 44, knockback: 4.5, every: 10, range: 5 })] },
      { at: 0.3, roar: 1.5, line: 'Ogrin Slagjaw roars, and the slag in his beard glows.',
        hint: 'He leaps on you from the furnace: move when the ring shows. Three cracks fan out now.',
        moves: [leap('Furnace Leap', { range: 10, min_range: 3, radius: 3, windup: 1.1, damage: 40, every: 9, fx: 'fire' }), quake('Slag Crack', { rows: 3, fan: 25, length: 10, step: 1.8, radius: 1.5, gap: 0.1, damage: 32, fx: 'fire', every: 10, pool: { life: 4, dps: 10 } }),
          pools('Molten Spit', { count: 3, spread: 3.5, radius: 1.8, damage: 20, every: 10 })] },
    ],
  },
  // Black Esk, the wreckers' captain: a spear lunge, the undertow, nets; the wreckers' stones from the walls.
  c24_saltmarrow_lord: {
    lines: { start: 'Black Esk levels her spear: "The light is mine. So is everything it brings in."', hint: 'She lunges along the line: step aside. The undertow drags you in: get out before it strikes.' },
    phases: [
      { at: 1, moves: [line('Spear Lunge', { length: 8, width: 1.8, windup: 0.7, damage: 32, knockback: 3.5, every: 7, speed: 16, min_range: 2.5, past: 2 }), pull('Undertow', { radius: 8, hit_radius: 3.2, strength: 3.2, damage: 34, every: 11 })] },
      { at: 0.6, enter: [call('Black Esk calls the garrison!')], mechanic: covered,
        hint: 'The garrison covers her: deal with them first. A fishing net holds you where it lands.',
        moves: [snare('Fishing Net', { count: 2, spread: 2.5, radius: 1.8, windup: 1.0, damage: 14, range: 12, fx: 'silt' }), line('Spear Lunge', { length: 8, width: 1.8, windup: 0.7, damage: 32, knockback: 3.5, every: 7, speed: 16, min_range: 2.5, past: 2 }),
          pull('Undertow', { radius: 8, hit_radius: 3.2, strength: 3.2, damage: 34, every: 11 })] },
      { at: 0.3, roar: 1.5, line: 'Black Esk roars, and stones come over the wall.',
        hint: 'Three quick thrusts: step out of reach. Stones fall round you.',
        moves: [cone('Spear Flurry', { count: 3, gap: 0.45, range: 5, angle: 45, windup: 0.6, damage: 22, knockback: 1.5, every: 6.5, fx: 'steel' }), hazards('Wreckers\' Stones', { count: 4, spread: 3.5, radius: 2.0, damage: 30, every: 9, fx: 'rocks' }),
          pull('Undertow', { radius: 8, hit_radius: 3.2, strength: 3.2, damage: 34, every: 11 })] },
    ],
  },
  // The Rootwarden: roots run along the ground at you and hold you; at the end he drinks the heartwood's sap.
  c24_greenhallow_lord: {
    lines: { start: 'The Rootwarden plants his mace: "The roots remember. They will hold you."', hint: 'Roots run along the ground at you: step to the side. Grasping roots hold you where they come up.' },
    phases: [
      { at: 1, moves: [quake('Root Line', { length: 9, step: 1.6, radius: 1.4, gap: 0.1, windup: 0.95, damage: 32, knockback: 2.5, every: 8, fx: 'thorn' }), snare('Grasping Roots', { radius: 2.0, windup: 1.0, damage: 18, hold: 2.2, slow: 0.1, every: 10, range: 12 }),
        ring('Mace Slam', { radius: 4.0, windup: 1.0, damage: 40, every: 9, range: 4.8 })] },
      { at: 0.6, enter: [call('The Rootwarden calls the garrison!')], mechanic: covered,
        hint: 'The garrison covers him: deal with them first. Three lines of roots now.',
        moves: [quake('Root Line', { rows: 3, fan: 28, length: 9, step: 1.6, radius: 1.4, gap: 0.1, windup: 0.95, damage: 30, knockback: 2.5, every: 9, fx: 'thorn' }), snare('Grasping Roots', { count: 2, spread: 2.5, radius: 2.0, windup: 1.0, damage: 18, hold: 2.2, slow: 0.1, every: 10, range: 12 }),
          ring('Mace Slam', { radius: 4.0, windup: 1.0, damage: 40, every: 9, range: 4.8 })] },
      { at: 0.3, roar: 1.5, line: 'The Rootwarden roars, and sap runs from the old roots.',
        hint: 'When he drinks the heartwood\'s sap he mends: hit him hard to break it.',
        moves: [mend('Heartwood Sap', { line: 'The Rootwarden drinks the heartwood\'s sap: hit him hard to break it!', broken_line: 'The sap spills: the Rootwarden reels!' }),
          quake('Root Line', { length: 9, step: 1.6, radius: 1.4, gap: 0.1, windup: 0.9, damage: 32, knockback: 2.5, every: 8, fx: 'thorn' }), snare('Grasping Roots', { radius: 2.0, windup: 1.0, damage: 18, hold: 2.2, slow: 0.1, every: 9, range: 12 })] },
    ],
  },
  // Captain Roak, who ran first: a soldier's shield wall, a torch, fire pots; at the end the keep's roof burns down.
  c24_cinderfall_lord: {
    lines: { start: 'Captain Roak raises his shield: "I held a line once. Look where it got me."', hint: 'While his shield is up, blows from the front barely land: get round behind him. Step out of the torch\'s sweep.' },
    phases: [
      { at: 1, moves: [guard('Raised Shield', { time: 3.5, turn: 85, every: 12, bash: { name: 'Shield Bash', range: 3.8, angle: 90, windup: 0.55, damage: 32, knockback: 4.5, fx: 'steel' } }),
        cone('Torch Sweep', { range: 5, angle: 100, damage: 28, burn: 14, every: 7, fx: 'fire' })] },
      { at: 0.6, enter: [call('Captain Roak calls the garrison!')], mechanic: covered,
        hint: 'The garrison covers him: deal with them first. Fire pots burn where they land.',
        moves: [pools('Fire Pots', { count: 3, spread: 3.5, radius: 1.9, damage: 20, every: 10 }), guard('Raised Shield', { time: 3.5, turn: 85, every: 12, bash: { name: 'Shield Bash', range: 3.8, angle: 90, windup: 0.55, damage: 32, knockback: 4.5, fx: 'steel' } }),
          cone('Torch Sweep', { range: 5, angle: 100, damage: 28, burn: 14, every: 7, fx: 'fire' })] },
      { at: 0.3, roar: 1.5, line: 'Captain Roak roars, and the burning roof begins to fall.',
        hint: 'Burning roof falls round you: keep moving. His charge leaves fire behind it.',
        moves: [hazards('Cinderfall', { count: 6, spread: 4, radius: 1.7, windup: 1.25, damage: 30, every: 9, fx: 'fire' }),
          line('Burning Charge', { length: 9, width: 2.2, windup: 0.8, damage: 32, min_range: 3, past: 2, trail: { every: 1.8, radius: 1.3, life: 6, dps: 12, fx: 'fire' } }),
          guard('Raised Shield', { time: 3, turn: 90, every: 11, bash: { name: 'Shield Bash', range: 3.8, angle: 90, windup: 0.5, damage: 32, knockback: 4.5, fx: 'steel' } }),
          cone('Torch Sweeps', { count: 2, gap: 0.5, range: 5, angle: 100, damage: 26, burn: 12, every: 7, fx: 'fire' })] },
    ],
  },

  // ---- the beasts that were copies
  // Grizzlemane: a burst of thorns from its mane, brambles that hold you, pounces in a row; then its pups.
  r23_grizzlemane: {
    lines: { phase2: 'Grizzlemane howls, and the goat bells in its mane ring: its pups come running!', hint: 'Its mane throws thorns all round: stand in a gap between them. Brambles hold you where they come up.',
      reset: 'Grizzlemane slinks back into the thicket.' },
    phases: [
      { at: 1, moves: [line('Pounce', { length: 10, width: 2.6, windup: 0.85, damage: 30, every: 7, min_range: 4 }), volley('Mane Shake', { shot: 'thorn', count: 10, spread: 330, waves: 1, speed: 12, range: 14, windup: 1.0, damage: 14, every: 9 }),
        snare('Bramble Snare', { radius: 1.9, windup: 1.0, damage: 16, every: 11, range: 14 })] },
      { at: 0.6, roar: 2, line: 'Grizzlemane howls, and the goat bells in its mane ring: its pups come running!', mechanic: { kind: 'bristle', taken: 0.3 },
        hint: 'It bristles while its pups live: put the pups down first. It pounces three times in a row: step aside each time.',
        moves: [line('Bell-Rush', { count: 3, gap: 0.8, length: 10, width: 2.6, windup: 0.85, damage: 28, every: 9, min_range: 4 }), { kind: 'brood', name: 'Howl', species: 'thornhound', count: 2, every: 24, most: 2, line: 'Grizzlemane howls: its pups come running!' },
          volley('Mane Shake', { shot: 'thorn', count: 12, spread: 330, waves: 2, every_wave: 0.6, turn: 15, speed: 12, range: 14, windup: 1.0, damage: 13, every: 10 }), snare('Bramble Snare', { radius: 1.9, windup: 1.0, damage: 16, every: 11, range: 14 })] },
    ],
  },
  // Old Ironhorn: charges, a rockslide from the pass, a stomp that cracks the ground; then horns lowered like a wall.
  r23_ironhorn: {
    lines: { phase2: 'Old Ironhorn bellows down the pass: its herd answers, and it lowers its iron horns!', hint: 'It charges twice running: step aside each time. When it stamps, cracks run at you.',
      reset: 'Old Ironhorn trots back up the pass.' },
    phases: [
      { at: 1, moves: [line('Iron Charge', { count: 2, gap: 0.8, length: 13, width: 2.8, windup: 0.95, damage: 72, knockback: 5.5, every: 9, speed: 15, min_range: 5 }),
        quake('Stamp', { rows: 3, fan: 25, length: 11, step: 2, radius: 1.7, gap: 0.1, windup: 1.0, damage: 55, knockback: 3.5, every: 11, fx: 'stone' }), hazards('Rockslide', { count: 4, spread: 5, radius: 2.3, windup: 1.3, damage: 50, every: 12, fx: 'rocks' })] },
      { at: 0.5, roar: 2, line: 'Old Ironhorn bellows down the pass: its herd answers, and it lowers its iron horns!', enter: [{ kind: 'brood', species: 'craghorn', count: 2, most: 3, line: 'Old Ironhorn bellows: his herd comes down the pass!' }],
        hint: 'Horns lowered, it shrugs off blows from the front: get round to its flanks. Its herd comes running.',
        moves: [guard('Horn Wall', { label: 'Horns lowered: strike its flanks', time: 4, taken: 0.15, arc: 140, turn: 70, walk: 0.5, every: 13,
          bash: { name: 'Horn Toss', range: 4.5, angle: 80, windup: 0.6, damage: 70, knockback: 6, fx: 'stone' } }),
          line('Iron Charge', { count: 3, gap: 0.7, length: 13, width: 2.8, windup: 0.9, damage: 72, knockback: 5.5, every: 10, speed: 15, min_range: 4 }),
          quake('Stamp', { rows: 3, fan: 25, length: 11, step: 2, radius: 1.7, gap: 0.1, windup: 1.0, damage: 55, knockback: 3.5, every: 11, fx: 'stone' }), { kind: 'brood', name: 'Bellow', species: 'craghorn', count: 1, every: 20, most: 3, line: 'Old Ironhorn bellows: another of his herd comes!' }] },
    ],
  },
  // The Ash-Mother: ash breath, embers that burn, under the ash; her ashhounds; at the end she bathes in the ash.
  r23_ash_mother: {
    lines: { phase2: 'The Ash-Mother sinks into the ash, and the Ashhounds come back to her!', hint: 'Step out of her breath. When she sinks, keep moving: she comes up where you stand.',
      reset: 'The Ash-Mother settles back into the ash.' },
    brood_size: { ashhound: { height: 1.0, radius: 0.5 } },
    phases: [
      { at: 1, moves: [cone('Ash Breath', { range: 7, angle: 55, windup: 1.0, damage: 42, burn: 16, knockback: 2, every: 8, fx: 'ash' }), line('Lunge', { length: 9, width: 2.8, windup: 0.8, damage: 54, knockback: 4.5, every: 7, speed: 17, min_range: 4, past: 2 }),
        ring('Tail Sweep', { radius: 5, windup: 1.0, damage: 46, knockback: 5, every: 9, range: 6, fx: 'ash' })] },
      { at: 0.6, roar: 2, line: 'The Ash-Mother sinks into the ash, and the Ashhounds come back to her!', mechanic: { kind: 'bristle', taken: 0.4, label: 'Her hounds guard her' },
        enter: [{ kind: 'brood', species: 'ashhound', count: 2, most: 3, line: 'The Ashhounds come running back to the Ash-Mother!' }],
        hint: 'Her hounds guard her: put them down first. When she sinks, keep moving. Embers burn where they land.',
        moves: [{ kind: 'burrow', name: 'Under the Ash', track: 2.6, windup: 0.9, radius: 3.6, damage: 74, knockback: 5, every: 13, fx: 'ash' }, pools('Embers', { count: 3, spread: 5, radius: 2.2, damage: 34, life: 8, dps: 16, every: 10 }),
          cone('Ash Breath', { range: 7, angle: 55, windup: 1.0, damage: 42, burn: 16, knockback: 2, every: 9, fx: 'ash' }), { kind: 'brood', name: 'Call the Hounds', species: 'ashhound', count: 1, every: 22, most: 3, line: 'The Ash-Mother calls: another Ashhound comes!' }] },
      { at: 0.25, roar: 1.5, line: 'The Ash-Mother rolls in the hot ash, and her wounds close.',
        hint: 'When she bathes in the ash she mends: hit her hard to break it.',
        moves: [mend('Ash Bath', { time: 4.5, heal: 0.1, breaks: 0.04, line: 'The Ash-Mother bathes in the hot ash: hit her hard to drive her out!', broken_line: 'The Ash-Mother is driven out of the ash: she reels!' }),
          { kind: 'burrow', name: 'Under the Ash', track: 2.4, windup: 0.85, radius: 3.6, damage: 74, knockback: 5, every: 11, fx: 'ash' }, cone('Ash Breath', { range: 7, angle: 55, windup: 1.0, damage: 42, burn: 16, knockback: 2, every: 8, fx: 'ash' }),
          pools('Embers', { count: 3, spread: 5, radius: 2.2, damage: 34, life: 8, dps: 16, every: 10 })] },
    ],
  },
};

let n = 0;
for (const [id, kit] of Object.entries(KITS)) {
  const b = D.bosses[id];
  if (!b) { console.warn('r38: no boss ' + id + ' (run round23.js and castles24.js first)'); continue; }
  b.phases = kit.phases;
  b.lines = Object.assign({}, b.lines, kit.lines);
  if (kit.brood_size) b.brood_size = Object.assign({}, b.brood_size, kit.brood_size);
  b.kit38 = true;
  n++;
}

// ------------------------------------------------------------------ meals: one of each kind at once
for (const it of Object.values(D.items)) {
  if (!it.food || typeof it.text !== 'string') continue;
  it.text = it.text.replace(/ Works alongside your other meals\.$/, '') + ' Works alongside your other meals.';
}

fs.writeFileSync(FILE, JSON.stringify(D));
console.log(`r38: ${n} bosses with kits of their own; meals work side by side`);
