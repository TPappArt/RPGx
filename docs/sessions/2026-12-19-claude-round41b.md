# Session 2026-12-19 — Lab round 41b: the intro: nothing loading in sight, a calmer voice, close-ups

Owner (2026-12-19): "the trailer, load the assets faster and and fade from black slower so the loading is not visible. also
the voice is a biy forced. Use mostly closeups of the scenes".

Lab version 63, app 47.

## What changed
### Loading out of sight (`app.js` `playIntro`, `updateIntro`, `introBeat`, `introBlack`, `introCamera`)
- `intro.warm`: before the first beat, under black, each shot's beat in turn for 0.35 s: the player (hidden) put at
  its look point (so the land, towns and people near it are built), its props made, the camera at its middle; then
  `renderer.compile(scene, camera)`. The voices decode meanwhile; the first beat waits for both.
- `intro.settle`: each beat is set up under black with the camera at its first pose; it waits until the renderer's draw
  calls and triangles stay the same for 0.4 s (after at least 0.5 s; at most 3 s), then `introBlack(0, 2.2)`. The beat's
  time (the camera's move, the voice after `lead`, 1.1 s) starts then. Out: `introBlack(1, 1.0)` at the end. The title
  fades in over 0.9 s.
- `introNow41` shows `warm`, `settling`, `settled`, `fade`; `introAt41` (pictures) skips the visit and the wait.

### The voice (`art/make_voice41.py`, `data/voice41.json`)
- No pitch shift. Kokoro's `bm_fable` (65%) and `bm_lewis` (35%) styles mixed (a lower voice by nature, about 115 Hz
  against bm_george's 143), speed 0.95; each sentence spoken on its own, 0.36 s of quiet after it, 0.6 s after "..."
  (said as a full stop); a gentle compressor (2:1), a small room, -17 LUFS. `_meta` in the JSON holds the settings;
  the test rebuilds each line's key from them. Checked with faster-whisper: 285 of 288 words heard (the three misses:
  "frontier" heard as "front here", the British way of saying it).
- `n_low2` is now "You are bleeding. Mind the next swing." (alone, "Bleeding." came out as "Blading.").
- `i1` lost a comma ("empty when the first carts...").

### Close-ups (`content/r41.js` `intro.beats`)
- Low (0.5 to 1.75 m over the ground) and close (within 12 m of what they show, but the first): grass at dawn, the lake's
  edge by Millford (where the water stands over the ground), the well in Hollins, the tall pillar at the ruin hill from
  below, a street of the Hollow City, the Buried Stair's door, the watchman of Millford's face at night, the rift, Oswin
  and Lissa (half turned to the camera) by the wagon.

## Tests
- `tests/round41.js`: the shots over the frontier with the camera 0.4 m or more over the ground (0.3 m over water);
  mostly close-ups; the fades and the visit and the wait in the code; the voice's settings as the generator's, not
  deepened, at an easy pace, every line in step with its words.
- `check_round41.py`: as round 41, and: the visit to all nine shots done before the first; the first shot faded in
  over 2.2 s only once nothing more appeared in it.

## For the owner to test
- A new character: the intro should show no loading; listen to the narrator's voice.
