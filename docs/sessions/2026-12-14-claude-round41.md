# Session 2026-12-14 — Lab round 41: a narrated intro; time stops to teach; Execute; a sound pass

Owner (2026-12-14): "I want to make a video intro similar to darkest dungeon. also the starting event boss is hard to beat
for a complete new player without a tutorial. so first attack from the boss, freeze time and tel user to use parry because
damage. same way when a new thing unlocks freze time and show that. would be good everything to be grayscale except wht you
need to do. the finisher button looks a bit crap. write execute instead and use a nice icon. add some more sound design
throughout".

Lab version 62, app 46.

## What changed
### The narrator's voice (`art/make_voice41.py`, `data/voice41.json`)
- The lines (combat_data.json `intro.lines`, `narrator.keys.*.lines`) spoken by Kokoro (kokoro-onnx, model files
  kokoro-v1.0.onnx and voices-v1.0.bin from the kokoro-onnx GitHub release; Apache 2.0), voice `bm_george`, speed 0.84;
  then ffmpeg: pitch 0.89 with the formants kept (rubberband), more low end, a little presence, a compressor, a short
  two-tap echo, -16 LUFS; Opus 28 kbit/s mono. 26 lines, 578 KB, as base64 in `window.VOICE41` (page.html). A line made
  with the same words is kept (`_`: a hash of the voice, the chain and the words; `tests/round41.js` checks it).
- Every line was checked with a speech recogniser (faster-whisper base.en) for clarity: 286 of 286 words heard.

### The intro (`app.js` `playIntro`, `introBeat`, `updateIntro`, `endIntro`; `page.html` `#intro`)
- `mode = 'intro'`: the world takes no steps, the screen's pieces are hidden (`#app.in-intro`), your character too; the
  camera follows each beat's shot (`from` to `to`, eased; heights over the ground); each beat's look grades the view
  (a CSS filter on the canvas) and sets the fog, the sky and the sun (`INTRO_LOOK`: dawn, day, dusk, night, rift);
  props (the rift, the wagon, Oswin and Lissa) only for their shot. The voices are decoded first (at most 3 s), then:
  black, the shot fades in, the line (sound and subtitle) after `lead`, `pad` after it, to black, the next. The last
  line on black, then the logo and a boom; then `done` (a new game: the disaster). The music is hushed (`sound.hush`),
  a drone under it (`sound.drone`). Badges over traders and the towns' rift gates are hidden in it.
- Skip: `#intro-skip`, Esc, Enter, Space. The title menu: `#menu-intro` (back to the menu after).

### Teach moments (`app.js` `startTeach`, `endTeach`, `updateTeach`, `teachKey`, `teachParry`, `teachDodge`)
- `teach` set: frameBody's time scale is 0 and the effects, warnings, disaster, scars, towns, boss looks, parry stars,
  motes, loot, floating numbers and the SAFE_UPDATES get no time (`fdt`). `#teach-wrap` holds the grey (`#teach`: a
  backdrop filter, grey and dim, with a CSS mask: one radial gradient per hole, intersected), gilt rings over the holes
  and the card (`#teach-card`). Holes: a screen element (`el`), a foe (`at` and `r`, round the camera's right), a ring on
  the ground (`ground`: the box round four points of its edge). Recomputed each frame (the camera can still turn).
- Waits: `parry` (doParry: ends it, readies the parry and holds it over the blow's remaining time + 0.2 s), `move` (a
  fresh press of a way to go, Q, Space, the stick, the pad), `ok` (Got it, Enter, Space, Esc). Keys, clicks, touch
  buttons and the pad do nothing else meanwhile. One at a time (`teachQueue`). Flags `teach:<id>`.
- Where: `teachDodge` on the disaster's first rock (`rocks`) and a boss's ring near you (`dodge`); `teachParry` from
  `updateParry38` when a boss's blow at you gets its gold star (`parry`; the damage from the swing's numbers or the
  move's); `showUnlock` (`unlock_<id>`, the card is `#unlock` with its Got it, `spot` from the unlock's data).
- `teachOn`/`introOn`/`narrOn` are off with the Lab's tools (#test, #lab), as `disasterOn`; check_round39/40 turn them off
  for `#test&nolab` too.

### Execute (`page.html` `#finish-btn`, `app.js` finishMark)
- A plate with pointed ends (clip-path; the glow on the button), gilt edge, dark red; the axe (an SVG) in a dark seal;
  "Execute" in the display face, the foe's name under it; the F key cap with a keyboard; a glint runs along it.

### The narrator in play (`app.js` `narrate`, `#narr`)
- `narrate(key)`: `once` (flag `narr:<key>`) or `chance`; at least `gap` (25) s apart; one at a time; his line shown
  under the top of the screen while he speaks (or for its length with the sound off).

### Sound (`app.js` sound: `burst`, `makeBeds`, new calls; `updateSound41`, `sound41Event`)
- `burst`: noise through a filter with an envelope. `step(surface)` from your stride (surfaceUnder: water, built floor,
  sand and stone by the region, else grass; hooves riding), `jump`, `land(drop)`, `swing`, `bowstring`, `cast`,
  `crunch`, `yelp`, `die`, `roar`, `ui(open/close/tab/tick/deny/pick)`, `loot(tier)`, `freeze`, `unfreeze`, `execute`,
  `boom`, `drone`. Combat events heard in `sound41Event` (attack, shot, special, damage, death, finisher, parry, wild,
  boss). Beds (`setBeds`, every 0.5 s): water within 32 m, a town within its radius + 25 m (and a smith's clinks), an
  open rift within 70 m (and the disaster's). The music dips under the narrator (`duck`) and a teach moment.

### Content and hooks
- `content/r41.js` (after `r40.js`): `intro`, `narrator`, `teach`, the unlocks' `spot`, the Riftborn's spot `r` 18.
- Hooks: `teach41`, `teachNow41`, `teachEnd41`, `teachForget41`, `intro41`, `introPlay41`, `introNow41`,
  `introAt41(i, k, hold)`, `introSkip41`, `introPeople41`, `bossDbg41`, `narr41`, `narrate41`, `voice41`, `beds41`,
  `sounds41`. The Lab: Play the intro, Teach moments on/off, A narrator line, Show an unlock.
- Fixed (round 40): Oswin and Lissa were taken away by the people list half a second after a new game (their ids now
  start with `event_`, which it keeps).

## Tests
- `tests/round41.js`: the intro's beats and lines, every shot over the frontier, the light from dawn to the rift, the
  rift and the wagon with Oswin and Lissa, the last line on black, nothing past the canon's stage; a voice for every
  line, in step with its words, Ogg Opus, small; the narrator's keys and where they are called; the teach moments'
  words; the unlocks' spots on the page; the Riftborn's ground; Execute.
- `check_round41.py` (desk, phone): the title menu's Watch the intro and back; a new game: the intro (voices, bars,
  Skip, nothing of the screen over it), the title, the disaster's words; the first rocks: time stops (it does not move),
  grey, the holes (the ring; the stick and DASH on a phone), the narrator's quake line; moving goes on; the Riftborn's
  first blow: time stops, its damage of 500, the holes (and PARRY), E or PARRY parries it; Building opens: the card and
  the hammer button in colour, Enter or Got it; Execute (the axe, it kills); every new sound; the voice decodes; the beds
  in Millford, out in the land, by an open rift; the narrator at a rift; no problems, no page errors.

## For the owner to test
- Start a new character: the intro (Skip works); in the disaster, time stops twice: do what the card says.
- Reach level 2: time stops for Gathering; at 6, for Building (the hammer button lit).
- Fight: listen for swings, hits, creatures; the narrator now and then. A reeling foe: Execute.
