# Session 2026-12-22 — Lab round 42: a better looking world and people, the fight in your hands, livelier quests, a new UI

Owner (2026-12-22): "Build a better looking world and characters. we still need to look low poly for models but improve the
look of the world, the characters. i want you to make the questlines more interactive and with a better player experience.
fix the combat loop too"; then, with screenshots of their Pinterest board "Wakelanders": "look for character models and here
and build the characters better more designed low poly. Animations are a bit naf ... fix the ui to look more fresh, more in
line with what I like".

Lab version 64, app 48.

## What the board says (the reference for looks from now on)
Heavy silhouettes; big fists, boots, shoulders; layers: cowls and hoods, plates, crossed straps, wide belts with large
buckles, pouches, torn cloth, tabards, bracers; few earthy colours and one accent; flat facets, lighter above, darker below.
Icons painted and chunky with a dark rim, on deep navy, gold and steel. The pins are stills: for movement only the stances
(wide, low, weighty) were taken. All shapes are our own.

## What changed
### People (`dress.js`, new; `armour.js`, `app.js` buildLook, bodyGeometry, armourGeometry)
- `dress(base, armour, sets)`: everything loose or thick, laid round the body's own outline (all ten bodies), for plain
  clothes, leather, cloth, iron, steel; `fists()`: closed hands in place of the open ones; `paint()`: the finish for people
  and beasts (facets up lighter, down darker, darker to the feet). `armour.accent`: a band's own colour (foes).
- Hands 1.42, heads 1.1; weapons broader and thicker (setWeaponVisual).
### Movement (`anim.js`)
- Wide low stances; a swing winds up past its pose and hangs, snaps, carries on, settles (`clipPose`); springs on spine,
  head, elbows (`SPRING`); heavier steps and landings; knees buckle before a fall; `IDLES`: how townspeople stand.
### World (`app.js`)
- Colour grade, haze by the sun's side, rim light; grass and flowers round you; water; dressed houses; quieter textures.
### The fight (`combat.js`, `content/r42.js`)
- Click / ATTACK / RT strikes, held goes on; three make a combo, the third sweeps; at most two of a crowd swing at once.
- Guard: a gold bar under a foe's health; broken, an ordinary foe reels (Execute), an elite or boss takes 35% more.
- Each path has a guard breaker from level 1, free (Shoulder Charge and its two sisters), until an ability takes its place.
- Characters still swing by themselves (an earlier decision, kept).
### Quests (`quests.js`, `app.js`)
- 9 places with three things to look at; 69 "defeat" quests end with a named leader; bargaining (a quarter more coins and
  less morale, or none and more morale); "Send word, get paid here"; small lights toward what you follow.
### UI (`page.html`, `icons.js`)
- Navy plates in thick gold, colour-coded thumb buttons (ATTACK the biggest), Grenze for titles (OFL, `fonts/`), one
  painted finish for every icon (`#paint`), painted menu icons (`uiIcon`).

## Tests
`tests/round42.js` (rules, gear on all bodies, the swing), `check_round42.py` (desk and phone), `studio42` (a hook: people
side by side). `tests/story26.js` told about leaders and clues. A real mouse lock in the test browser eats memory in every
version (seen in 41b too): the check only pretends it.
