# AGENTS.md — rules for every AI working on RPGx

This is the single rulebook for all AI assistants (Claude, ChatGPT/Codex, Gemini, Copilot, Cursor, etc.).
Tool-specific files (`CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`) only point here.

## The project in 4 lines
- Story-driven 3D action RPG, working title **RPGx**. Godot 4, GDScript, Mobile renderer. Targets Windows + Android.
- Fast, impactful combat (DOOM: The Dark Ages feel) with WoW-style classes, talents, gear and inventory.
- Gear-gated dungeons that scale to the player; branching story; hidden world-end meter with 3 endings.
- The owner is **not a programmer**. They direct and playtest. Several AIs build the game, sometimes at the same time.

## 1. Start of every session
1. `git pull` on `main`.
2. Read **`docs/STATUS.md`** — what exists right now.
3. Read **`docs/board.md`** — who is working on what.
4. Read the design-bible doc(s) in `docs/design-bible/` for every system you will touch.
5. Read the newest note in `docs/sessions/`.
6. Before writing code, give the owner a 3–5 bullet summary of the current state and your plan, in plain language.

## 2. Working at the same time as other AIs
**Claim before you work.**
1. In `docs/board.md`, move a task to **In progress** with: your agent name, the task, your branch name, the folders/files you will touch, today's date.
2. Commit just that change to `main` with message `claim: <task>` and push immediately.
3. If the push is rejected, someone else pushed first: `git pull`, re-read the board, and if your task or files are now claimed, pick something else.

**Work on your own branch.** Name it `ai/<agent-name>/<short-task>`. Never commit feature work directly to `main`. The only direct-to-`main` commits allowed are board claims/releases.

**Stay in your lane.**
- Only edit files inside the area you claimed.
- Shared areas — `core/`, `project.godot`, autoload settings, `AGENTS.md`, `docs/design-bible/` — must be claimed explicitly, by one agent at a time.
- Godot scene files (`.tscn`) merge badly: never edit a scene another agent has claimed.
- If you need a change in someone else's area, write it under **Requests** in `docs/board.md` instead of making it.

**Keep it small and synced.** Pull `main` into your branch often. Aim for pull requests that do one thing.

**Never:** force-push `main`, rewrite shared history, delete other agents' branches, or silently "fix" another agent's in-progress work.

**Stale claims.** A claim with no commits for 48 hours may be released: move it back to **Available** with a note.

## 3. Finishing a task
1. Tests pass (`tests/`), and the tester dashboard has a control for anything new.
2. Add a session note from `docs/sessions/_template.md` (file name: `YYYY-MM-DD-<agent-name>-<task>.md`).
3. Update `docs/STATUS.md` in your branch.
4. Log any new decision in `docs/decisions.md`.
5. Open a pull request using the template. Move your board row to **In review**.
6. The owner (or an agent they assign) merges. After merge, move the row to **Done**.

## 4. Architecture rules
- **Content is data.** Items, classes, talents, quests, dungeons, NPCs live in `data/` as resource files. No content hard-coded in scripts.
- **Systems talk through the event bus** in `core/`. No system reaches into another system's internals.
- **World state has one home.** Flags, quest progress and the hidden ending meter only live in the world-state service.
- **Custom behaviour goes in `hooks/`.** A quest step, dungeon stage or item may reference one hook script; defaults run from data.
- **Log important events** (quest steps, item changes, flag/meter changes, errors) through the logging service.
- **Every new system** gets a test in `tests/` and a tester-dashboard control in `tools/debug/`.
- Small scripts, plain-language comments.

## 5. Talking to the owner
- Plain language, no jargon without a one-line explanation.
- Ask before changing anything in the design bible or a logged decision.
- Say clearly what they should test and how.

## Folder map
| Folder | Contents |
|---|---|
| `core/` | Event bus, world state, save/load, logging |
| `systems/` | combat, inventory, talents, quests, dungeons, world_state |
| `data/` | items, classes, talents, quests, dungeons, npcs |
| `hooks/` | Optional per-step custom behaviour scripts |
| `scenes/` | maps, ui, characters |
| `assets/` | models, textures, audio, vfx |
| `tests/` | Headless automated tests |
| `tools/debug/` | Tester dashboard |
| `docs/` | STATUS, board, design bible, decisions, roadmap, sessions |

## Targets
Windows + Android · Godot Mobile renderer · ~800-poly characters · low-poly environments · cheap particles/sprites · faked effects.
