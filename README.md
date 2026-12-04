# FLOW

A 2D mouse-controlled game about the progression of life, civilization, and creation.
Design and plan live in `Documents/` (start with `CLAUDE.md`, `GAME_DESIGN.md`, `DEVELOPMENT_ROADMAP.md`).

Stack: TypeScript + HTML5 Canvas, no runtime dependencies. TypeScript is the only dev dependency.

## Run

Requires Node.js 20+.

```
npm install      # first time only
npm run dev      # compiles on save and serves http://localhost:5173
```

Open http://localhost:5173 (it opens the ORIGIN prototype; add `?stage=hunt` to start in HUNT, or `?stage=sandbox` for the handling test bed). After editing a file under `src/`, wait for the compiler line
"Found 0 errors", then refresh the browser.

## ORIGIN prototype (Phase 2, in progress)

Move the mouse to steer your cell through an endless world. Cells eat nutrients and divide into two half-size cells. Extras get hungry and wander off at random; bring them back by getting close, or they may find food on their own. Once the duplicates have eaten enough (little electrons orbit your cell as they eat; all eight spinning fast means ready), **hold** left click to reorganize the group into one larger cell and bank progress. A short **click** calls wandering duplicates back. Hunters leave you alone while you have no duplicates, and when you keep still your duplicates fetch food close by. Audio starts after your first click.

| Key | Action |
|---|---|
| `R` | Restart |
| `G` | Debug text |
| `K` | Show or hide the pointer marker |
| `M` | Background music on or off (remembered) |
| `H` | Show or hide the tuning panel (hidden by default here) |
| `F` | Show or hide the frame-rate counter |
| `Y` | Mutations: off → icons → icons and full panel |
| `Tab` (hold) | Label the mutation icons (while they are shown) |
| `N` | Skip the opening |
| `B` | Testing: spawn the boss now (a random one of the three types; pressed again: the next type) |
| `L` | Liquid settings panel: live sliders for the liquid look, saved in this browser (Copy values, Reset) |
| `O` | Optics on/off (depth of field on the background, darker veil, shadows under cells, glow and contrast) |
| `P` | Cells: liquid (GPU) → painted Canvas → old |
| `1` / `2` / `3` / `4` | Development: ORIGIN from the start / ORIGIN's ending (click to dive into HUNT) / HUNT / HUNT's ending |

Enemies, mutations (carriers, toxic cells, traps, antidotes) and a boss (after 30 minutes of play or a full DNA; three types: the Mire, the Bulwark, the Umbra) are in; see `Documents/GAME_DESIGN.md`.

## Handling sandbox (Phase 1)

Open `?stage=sandbox`. It is a handling test bed: move the mouse and the flow follows. The panel on the
right tunes the shared handling live (values are saved in your browser).

| Key | Action |
|---|---|
| `1` `2` `3` | Switch form: cell, fish, star (same handling, different expression) |
| `T` | Trail mode: fading, permanent, off |
| `C` | Clear the permanent trail |
| `K` | Show or hide the pointer marker |
| `M` | Background music on or off (remembered) |
| `H` | Show or hide the tuning panel |

Use **Copy values** in the panel to copy the current handling numbers.

Small, slow movements are tighter ("precision") and big or fast movements are heavier. The five
sliders marked "(heavy)" tune the heavy feel; **Precision** and **Heavy range** control the small-movement
feel and where the change happens. The **Weight now** bar shows how heavy it is at the moment.

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Build, then run the automated tests in `tests/` |
| `npm run build` | One-off compile of `src/` to `dist/` |
| `npm run typecheck` | Type-check without writing files |
| `npm start` | Serve the existing build (run `npm run build` first) |

Use `PORT=3000 npm run dev` (macOS/Linux) or `$env:PORT=3000; npm run dev` (PowerShell) to change the port.

## Layout

```
index.html              page with the game canvas
src/main.ts             entry point and game loop
src/core/handling/      the one shared handling model
src/core/input/         mouse tracking
src/core/trails/        reusable trail system (fading and permanent)
src/core/expression/    the Form interface (how a stage's visible self reacts to motion)
src/core/audio/         sound effects and per-stage music slots
src/core/rendering/     canvas setup
src/core/errors/        error reporting
src/stages/             stage contract and stages
src/stages/origin/      ORIGIN: rules (OriginSim), config, drawing, stage
src/stages/sandbox/     the Phase 1 handling test bed
src/ui/                 developer tuning panel
tests/                  automated tests (node:test)
scripts/                dev and static-server scripts
assets/audio/           sfx/ and music/ (music slots per stage are set in AudioManager.ts)
Documents/              design, roadmap, log, Claude instructions
```

## Music slots

`src/core/audio/AudioManager.ts` has a `MUSIC_TRACKS` table with one slot per stage. To add a track,
put the file in `assets/audio/music/` and set its URL there, for example `'/assets/audio/music/origin.mp3'`.
No other code changes are needed.

## Desktop program (Windows)

- `npm run desktop` runs the game in its own window (F11 toggles fullscreen).
- `npm run build:desktop` builds `build/FLOW-win32-x64/FLOW.exe`. Ship or zip the whole `FLOW-win32-x64` folder; the exe needs the files beside it.
