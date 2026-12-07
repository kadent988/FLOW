# FLOW

A 2D mouse-controlled game about the progression of life, civilization, and creation.
Design and plan live in `Documents/` (start with `CLAUDE.md`, `GAME_DESIGN.md`, `DEVELOPMENT_ROADMAP.md`).

Stack: TypeScript + HTML5 Canvas, with `pixi.js` (WebGL) as the one runtime dependency for ORIGIN. Dev dependencies: TypeScript, and Electron for the desktop program.

## Run

Requires Node.js 20+.

```
npm install      # first time only
npm run dev      # compiles on save and serves http://localhost:5173
```

Open http://localhost:5173. It opens the title menu (Play, Settings, Lab; Quit in the desktop program), drawn on the canvas; the browser goes fullscreen on the first click (Settings can turn that off). Test modes: `?stage=lab` the lab, `?stage=hunt` HUNT, `?stage=sandbox` the handling test bed, `?stage=painter` the fish designer, `?stage=cells` the cell designer. In a browser, graphics acceleration must be on or ORIGIN runs far slower. After editing a file under `src/`, wait for the compiler line
"Found 0 errors", then refresh the browser.

## ORIGIN prototype (Phase 2, in progress)

Move the mouse to steer your cell through an endless world. Cells eat nutrients and divide into two half-size cells. Extras get hungry and wander off at random; bring them back by getting close, or they may find food on their own. Once the duplicates have eaten enough (little electrons orbit your cell as they eat; all eight spinning fast means ready), **hold** left click to reorganize the group into one larger cell and bank progress. A short **click** calls wandering duplicates back. Hunters leave you alone while you have no duplicates, and when you keep still your duplicates fetch food close by. Audio starts after your first click.

| Key | Action |
|---|---|
| `Esc` | Pause menu: Continue, Skip the intro (during the opening), Restart, Settings, Main menu (Quit in the desktop program); in Settings, back |
| `M` | Background music on or off (remembered) |

### The Lab (all developer tools)

Choose **Lab** in the menu, or open `?stage=lab`. The panel on the right has three tabs; `Tab` hides it. A right click pauses the game and frees the mouse for the panels; right click again, or click on the game, to play on. **Play → Movement** switches between the main movement, the old one and an experimental one (in the lab only).

- **Play**: give duplicates any mutation, fill the group, DNA and hybrids, spawn anything, the bosses, world settings.
- **Info**: frame rate, the group, the world, DNA, living mutants, infections and hybrids.
- **Tools**: the cell look (`P`), optics (`O`), pointer mark (`K`), liquid sliders (`L`), movement and camera sliders (`H`), and jumps to ORIGIN (`1`), ORIGIN's ending (`2`), HUNT (`3`) and HUNT's ending (`4`).

**Run log:** every ORIGIN run (not the lab) is quietly saved as a JSON file in a `runs` folder next to `FLOW.exe` or `FLOW-ORIGIN.exe`; a browser keeps the last 10 in its storage. Lab → Tools → **Last run** / **Copy last run** shows a summary.

These keys do nothing in the normal game. HUNT's test keys (`G` debug, `K` pointer, `P` old fish) work when it is opened from the Lab or with `?stage=hunt`.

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
src/core/rendering/     canvas setup, frame clock
src/core/painting/      procedural painter (designs, brushes, painted textures)
src/core/errors/        error reporting
src/editions/           the ORIGIN-only edition (build:origin)
src/stages/             stage contract and stages
src/stages/origin/      ORIGIN: rules (OriginSim), config, GPU view and liquid cells, drawing, the lab (MutationLab)
src/stages/hunt/        HUNT: rules (HuntSim), config, painted ocean, stage
src/stages/painter/     fish and cell designers
src/stages/sandbox/     the Phase 1 handling test bed
src/ui/                 title and pause menu, developer sliders, camera sliders
tests/                  automated tests (node:test)
scripts/                dev, static-server and build scripts
desktop/                the Electron desktop program (main.cjs)
assets/audio/           sfx/ and music/ (music slots per stage are set in AudioManager.ts)
Documents/              design, roadmap, log, Claude instructions
```

## Music slots

`src/core/audio/AudioManager.ts` has a `MUSIC_TRACKS` table with one slot per stage. To add a track,
put the file in `assets/audio/music/` and set its URL there, for example `'/assets/audio/music/origin.mp3'`.
No other code changes are needed.

## Desktop program (Windows)

- `npm run desktop` runs the game in its own window, fullscreen (F11 or Settings → Fullscreen switches it; remembered).
- `npm run build:desktop` builds `build/FLOW-win32-x64/FLOW.exe`. Ship or zip the whole `FLOW-win32-x64` folder; the exe needs the files beside it.
