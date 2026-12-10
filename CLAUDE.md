# FLOW

A 2D, mouse-controlled, stage-based game for Steam (Windows exe) about the flow of life, from a cell outward to nowhere (ORIGIN, HUNT, BREATHE, CIVILIZATION, EXPANSION, ALONE).

## Working with the owner
- Be a collaborator: give opinions, name risks. Ask **one important question at a time**.
- Keep **Confirmed / Proposed / Open** apart; never turn an idea into a requirement; flag proposals you implement.
- Focused edits; don't rewrite documents for small changes.

## Confirmed principles
- You are the flow of life; each stage is further out in scale.
- One shared handling model, unchanged in every stage; only expression and mechanics differ.
- No HUD by default; cues never rely on colour alone. No resets.
- Each stage ends on a player-chosen moment, then an outward zoom.
- Keep smooth mouse movement, organic motion, visible evolution, a mood change per stage. Controlled scope, not a simulator.

## Implementation
- Simplest thing that works. Keep rules (pure, testable) apart from drawing.
- **Verify before claiming done**; say what is implemented / tested / untested. Feel, look and audio need the owner's playtest.
- No new dependencies without a reason; ask first, also before broad architectural changes. No bulk deletes or `.git` edits unless asked.
- **The owner makes all git commits.** One short-lived branch per piece of work off `main` (playable, approved), merged after playtest.
- Every game update bumps the version (`package.json`) and adds notes (`src/ui/WhatsNew.ts`); second number features, third fixes; 1.0 = all six stages.
- Developer tools go only in the lab (`MutationLab.ts`), never as stage keys.
- After a session add a 5–10 line entry to `Documents/DEVELOPMENT_LOG.md`.

## Stack
TypeScript + Canvas 2D, `pixi.js` for ORIGIN's GPU drawing, `three` for the tree demo, no bundler, Electron for the exe, Node >= 20. **Imports use `.js` extensions.** Windows.

| Command | Does |
|---|---|
| `npm run dev` | watch + http://localhost:5173 |
| `npm test` | compile and run tests (must pass) |
| `npm run build` / `typecheck` / `start` | compile / check / serve |
| `npm run desktop` | Electron window |
| `npm run build:desktop` / `build:origin` | `FLOW.exe` / `FLOW-ORIGIN.exe` in `build/` |

## Where to look (read a doc only when the task needs it)
| Task | Read (in `Documents/`) |
|---|---|
| Status, current version | `DEVELOPMENT_LOG.md` |
| What is not built yet, open questions, next steps | `FUTURE_PLANS.md` |
| Phase exit criteria | `DEVELOPMENT_ROADMAP.md` |
| A stage's design | `design/stage-N-<name>.md` |
| Shared design, handling, transitions | `design/CORE.md` |
| Code layout, conventions, lab, URLs | `CODEMAP.md` |
| Mutations / mass and growth | `MUTATION_TABLE.md` / `MASS_AND_GROWTH.md` |
| History (only if asked) | `_archive/` |
