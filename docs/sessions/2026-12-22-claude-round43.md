# Session 2026-12-22 — Lab round 43: the painted look

Owner (2026-12-22), with a clip of a painted, brush-stroke shader: "can we use a shader like this in the whole game please.
Show me a localised example before implementing. make it light on the phone"; after trying the sample: "lets use soft".

Lab version 65, app 49.

## What changed
- `paint.js` (new): patches the shader every lit surface uses (`THREE.ShaderLib.physical`), before any material compiles.
  One 512 tile of strokes drawn at the start (about a quarter of a second here), read once per pixel. It tilts the light,
  varies the colour, breaks the light into a few tones, puts violet and sea green on the edges and violet in the shadows.
- The strokes on people and beasts are fixed to the body (bind position); on the land to the world.
- On the land the one read takes the place of the detail textures' three (`withDetail`), only when painted.
- Grass blades (`NOEDGE`) take the colour only. The far mountains get broad strokes (`far`). The sky was painted already.
- Settings → Game → Picture → "Painted look" (`settings.painted`, on by default), kept for every slot.
- Strength is `RPGxPaint.SOFT` (0.6); the sample also had 1 and 1.4.

## Cost
Drawn by the processor (no graphics card here), five places, on and off in turn: about 560 ms on, 572 off: no difference
beyond noise. Not measured on a real phone.

## Tests
`check_round43.py`: desk and phone: on at Soft, the land and a dungeon really change, the setting works and is kept, no errors.
