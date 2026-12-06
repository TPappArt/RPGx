# Session 2026-12-06 — Lab round 35: new music for every region, in town, in danger, in a fight; dungeons and bosses

Owner (2026-12-06, 19:52): "can we update the audio. use different music for danger or normal areas dungeons. give big
areas individual audios. Think lotr meets pirates of the caraibean. download extra skills if you think it helps but no
extra costs. make epic audios :)"; (19:58) "in vombat mudic too" (combat music too).
No extra skill was needed (none on offer fits; nothing paid).

Lab version 56, app 40.

## What changed
### The player (`music.js`, rewritten)
- Pure parts (node-testable): `scaleNote`, `chordNotes`, `chordSteps`, `stepsOf` (6/8 = 12 steps a bar, 4/4 = 16),
  `melodyNotes` (written tunes: eighth-note tokens, a scale step, `-` hold, `.` rest), `tune` (a made-up tune on the
  chords where there is no written one), `barNotes` (every note of one bar, all layers; notes under MIDI 36 fold up),
  `pickTheme`, `themeFor`, `isFight`, `isDanger`, `Director` (holds: a fight 6 s after, danger 8 s, a change of place
  1.5 s).
- `Player` (browser): voices strings, choir (formant), ostinato, brass, horn, harp, whistle, fiddle, flute, bell, pad,
  drone, pluck, bass; drums taiko, timp, frame, shaker, snare, kick, tom, hat, swell, crash. A short delay reverb; light
  mode (phones) drops the costly voices and the panning. `stinger` (a fight's hit), `fade_in` per piece, `fill()` for an
  OfflineAudioContext (the checks render in the page).

### The pieces (`content/music35.js` writes `combat_data.json` `music`, version 2)
- 12 region specs (key, mode, meter, tempo, lead instrument, town lead, flavour, 16 chords, an 8-bar written tune);
  builders `explore()`, `town()`, `danger()`, `combat()`. Themes `<region>`, `<region>_town`, `<region>_danger`,
  `<region>_combat`; `menu`, `boss`, `boss_world`, `raid`, `shade`; `dungeon_den`, `dungeon_crypt`, `dungeon_forge`,
  `dungeon_grotto` (`music.dungeons` maps each dungeon to one); old names `home`, `town`, `danger`, `combat`, `dungeon`.
- `GAINS`: each piece's gain from a 10 s render (RMS evened; peaks at most about 0.8).
- `music.danger`: `above` 3, `heart` 0.55, `camp` 35, `event` 90, the hostile territory kinds.

### The page (`app.js`)
- `musicDanger(p, area)` (every 0.5 s) and `musicState()` give the director: menu, Shade, boss (and which), fighting,
  raid, dungeon, town, danger, region. `sound.forceMusic(id)`, `sound.musicNow()`.
- Lab → Travel → Music: the list of every piece, Play it, Back to where you are, What plays here. Hooks `musicNow`,
  `forceMusic`, `musicPick`.

## Tests
- `tests/music35.js`: every region's four pieces; the dungeons' kinds; no two regions alike; 6/8 and 4/4; the lead
  instruments; every written tune on its chords on the strong beats; patterns, drum lines and bar masks fit; every note in
  range; a made-up 6/8 tune on the chords; a fight's bar (ostinato, strings, taiko, snare, swell, the hit); the coast's
  town fiddle and hand drum; `pickTheme` in each place; the director's holds.
- `check_round35.py` (desk and phone): the Lab list, Play it, Millford's town piece, Greyspine danger (out of the
  waystone's town), a caravan fight, Sandscar Den, four pieces rendered in the page (sound, no clipping, no gaps), no
  problems, no page errors.

- `check_round26.py`: its ending check set the meter to 10 as "low"; since round 32 the meter is morale (-100 to +100,
  refusing needs -30 or more), so 10 was no longer low and the check failed. Now -40; the game was right.

## For the owner to test
Lab → Travel → Music: pick a few pieces and Play it (the Drowned Coast's fight, the Greening, a boss). Back to where you
are, then walk from Millford out into the land, start a fight, go into a dungeon. Lab → Travel → Waystones → Remember every
waystone → Greyspine, walk out of its town: its danger piece at level 1. A sampler MP3 of 20 pieces came with the builds.
