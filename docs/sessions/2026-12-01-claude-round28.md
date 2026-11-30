# Session 2026-12-01 — Round 28: the region plate, the phone layout, the waystones' stone, the bag's text, the dungeon portal (28a); the loop, gold and mounts (28, in progress)

## What changed
### 28a
Owner (2026-12-01, 00:47): "move regionname ad text to appear smaller and on a framed thing at the moment its hard to read
and distracting. on mobile sokeimes elements overlap in menu, quest over buttons in landscape. the item we use for travel
stones, let it be only for that purpose. remive everywhere else."
Owner (00:54): "the text box on the side of the 8nventory is hard to read with long text. maybe make it smallr text? move
the exit dungeon button onto the actual portal."

- **The region's name** comes up on a small gilt-framed plate at the top, in the strip between the minimap and your frame
  (19 px on a computer, 15 on a phone sideways), with its levels and one or two lines about it, for about five seconds. On
  an upright phone it sits on the left under the buttons, clear of the quest list. It used to be large gold letters in the
  middle of the view. "Quest complete" is unchanged.
- **A phone held sideways:**
  - The quest list stops above Target, Dash and Jump; a longer list scrolls inside it (a fade at its foot says there is
    more), the quest you follow first. The "story" tag and the line of what is at stake are left out there (no room).
  - The menu, the character sheet and the other side windows sit between the minimap's gilt ring and your frame (they were
    394 px wide, over the ring and over your life bar).
  - The bag has the whole height of the screen, from the minimap's edge to the right (it had the bottom two thirds).
  - The windows are solid now: the message ribbon no longer shows through them.
- **The waystones' stone** stood in 219 other places as decoration (rings at nine landmarks such as the Twin Ring and the
  Long Stone, ruins, the Ancients' sites, the hill east of the camp, the training yard's posts, rings and bone heaps in
  dungeons). Now a stone is always a waystone: by villages and lone camps the stone and its collision box went (10); the
  rest became ruined pillars of the same height in the same spot (209: a whole column if it stood 2.6 m or more, a broken
  one below), so the landmarks keep their shape and nothing became an invisible wall.
- **The bag's item details** come in parts: the name and its rarity and bonuses, the numbers (slot and armour; or damage,
  speed, per second, reach, upgrade and the stat it grows with), the weapon's abilities, what it is (smaller and softer),
  and the price and what a click does in a small line at the foot. 12.5 px (was 13, all in one run). The details column is
  a little wider on a computer (up to 240 px).
- **A dungeon's way out:** the Leave button comes up at the warm portal across the passage (it came up at the passage's
  mouth, 5 m before it), and walking into the portal takes you out.

### 28 (decided, being built)
Owner (00:54): "also add proposal 1,2,3,4 and 5. tax or no we need it. mounts use a few different ones, we need to think
how to make it auto mount after running for a few pases out of combat so yhat its not annoying." The proposal is
`claude/round-28-proposal.md` on the claude.ai project; the decisions are in `docs/decisions.md`.

## What to test
1. Walk into another region: a small framed plate at the top, not big letters in the middle.
2. On the phone sideways: take a few quests; the list stops above the buttons and scrolls. Open the menu, the character
   sheet and the bag: nothing overlaps the minimap or your life bar.
3. Look at a landmark ring (Lab → Travel, or the Twin Ring on the Drowned Coast): ruined pillars, not stones like a
   waystone.
4. Open the bag and point at a weapon and an armour piece: the details in parts.
5. In any dungeon, walk back to the entrance's portal: the Leave button at the portal, and walking into it takes you out.

## How it is made
- `page.html`: `.zone-banner .zb-plate` (it wears the windows' frame), the phone-sideways rules for `.card.side` and
  `#bag`, `#app.touch .quest-tracker`, the item detail parts (`.idetail .desc`, `.foot`, `.abil`); the windows' frame is
  opaque.
- `app.js`: `fitTracker` (the quest list's height on a touch screen, from the buttons under it), the followed quest first
  on a touch screen, `itemText` in parts, the exit at the portal (`den.exitNear`, walking in leaves); test hooks
  `__rpgx.give(item)`.
- `dungeon.js`: `Dungeon.portalOf(exit)`; `exitNear` measures from the portal (2.2 m).
- `content/stones28.js` (safe to run again; run it after the other content scripts).
- Tests: `tests/round28a.js` (the stone only at waystones, the landmark rings as pillars, the collision boxes, the exits at
  their portals); `check_round28.py` (the plate on a computer, a phone sideways and upright; the quest list above the
  buttons; the menu between the ring and your frame; the bag's height; the item details; a dungeon left through its
  portal). The other node tests, `check_page.py` ×3, `check_round25.py`, `check_round26.py`, `check_round27.py` and
  `sweep_check.py` still pass.
- Published as version 46 of the Lab page; the app is version 30 ("Lab round 28a").

## Known issues / not done yet
- Round 28's systems (item levels, gold, mounts, the forge, taxes) are next.
- The owner asked for combat ideas; they are listed in the conversation, waiting for the owner's pick.

## Files touched
`tools/web_preview/page.html`, `app.js`, `dungeon.js`, `data/world.json`, `data/env.json`, `content/stones28.js` (new),
`tests/round28a.js` (new), `check_round28.py` (new); `tools/android/app/apktool.yml`; `docs/STATUS.md`,
`docs/decisions.md`, `docs/board.md`, this note.
