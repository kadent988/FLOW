# FLOW

A 2D mouse-controlled game about the progression of life, civilization, and creation.
Design and plan live in `Documents/` (start with `CLAUDE.md`, `GAME_DESIGN.md`, `DEVELOPMENT_ROADMAP.md`).

Stack: TypeScript + HTML5 Canvas, no runtime dependencies. TypeScript is the only dev dependency.

## Run

Requires Node.js 18+.

```
npm install      # first time only
npm run dev      # compiles on save and serves http://localhost:5173
```

Open http://localhost:5173, then click the canvas to enable audio and hear the test sound.
After editing a file under `src/`, wait for the compiler line "Found 0 errors", then refresh the browser.

## Other commands

| Command | What it does |
|---|---|
| `npm run build` | One-off compile of `src/` to `dist/` |
| `npm run typecheck` | Type-check without writing files |
| `npm start` | Serve the existing build (run `npm run build` first) |

Use `PORT=3000 npm run dev` (macOS/Linux) or `$env:PORT=3000; npm run dev` (PowerShell) to change the port.

## Layout

```
index.html           page with the game canvas
src/main.ts          entry point and game loop
src/core/            shared systems (audio, rendering, errors; input/handling/trails come in Phase 1)
src/stages/          stage contract and stages
scripts/             dev and static-server scripts
assets/audio/        sfx/ and music/ (music slots per stage are set in AudioManager.ts)
Documents/           design, roadmap, log, Claude instructions
```

## Music slots

`src/core/audio/AudioManager.ts` has a `MUSIC_TRACKS` table with one slot per stage. To add a track,
put the file in `assets/audio/music/` and set its URL there, for example `'/assets/audio/music/origin.mp3'`.
No other code changes are needed.
