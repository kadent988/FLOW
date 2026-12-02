# FLOW — Development Log

Use this file to record meaningful implementation progress and decisions. Keep entries concise.

## Current status

- Phase 0 (project foundation) implemented except the Git baseline commit, which the project owner still needs to make. See the 2026-12-01 Phase 0 entry for what was and was not verified.
- Phase 1 (FLOW handling prototype) is next.
- Core concept, shared rules, ORIGIN, BREATHE, CIVILIZATION, and ALONE are substantially defined.
- HUNT and EXPANSION have the most open questions and are the next design topics.

## Confirmed design direction

- The game is called FLOW. The player is the flow of life, not any single organism.
- Six stages, each further out in scale: ORIGIN, HUNT, BREATHE, CIVILIZATION, EXPANSION, ALONE.
- One shared handling model for every stage; only expression and stage mechanics differ.
- No HUD by default; the world and the player's form carry all feedback.
- No resets; the player is never sent back to an earlier stage or section.
- Each stage ends with a player-chosen moment (usually a click) and an outward zoom.
- BREATHE and CIVILIZATION form one Earth chapter; BREATHE is the prologue.
- ALONE is "nowhere," inspired by SB-129: eerie but open.
- Sound effects are in scope; music is placeholder until the project owner writes it.

## Open questions

- ORIGIN: number of cycles; nutrient design; whether the player can absorb smaller enemies; what happens if a large enemy reaches the main cell.
- HUNT: abilities, activation, upgrades, prey/predator balance, ending moment, distinctness from ORIGIN.
- BREATHE: completion threshold; how the ending rule applies on a shared globe.
- CIVILIZATION: specific terrain resources; sunlight supply limits; harshness of overdevelopment; launch site placement; teaching the speed rule.
- EXPANSION: central restoration action, energy loop, essential hazards, decay rate, completion moment.
- ALONE: total silence versus faint movement sounds.
- Technical: how to render the 3D globe (spike recommended).

## Entries

### 2026-12-01 — Phase 0: project foundation

**Implemented**
- TypeScript + HTML5 Canvas project with no runtime dependencies. TypeScript is the only dev dependency; no bundler or framework (per CLAUDE.md, add one only with a reason).
- `npm run dev` runs `tsc --watch` and a small Node static server (http://localhost:5173); `npm run build`, `npm run typecheck`, `npm start` also provided. Refresh the browser after a rebuild (no hot reload).
- Output is plain ES modules in `dist/`, so source imports use `.js` extensions.
- Structure: `src/core/{audio,rendering,errors}`, `src/stages/` (stage contract plus a `BootStage` placeholder scene), `assets/audio/{sfx,music}`. `input/`, `handling/`, `trails/`, `transitions/` and `ui/` are deliberately not created yet; they arrive with the phases that need them.
- Audio layer: Web Audio unlocked on first click, synthesized test sound, `loadSfx`/`playSfx`, and a per-stage music slot table (`MUSIC_TRACKS` in `AudioManager.ts`) with crossfade playback. Slots are empty until tracks exist.
- Error handling: window error and unhandled-rejection handlers, a visible error overlay, and a game loop that stops on the first frame error.
- `.gitignore` and `.gitattributes` added. The Git repository and baseline commit are NOT done yet: Claude's tools are not allowed to write to `.git` on the project owner's machine, so the owner runs `git init -b main`, `git add -A`, `git commit -m "Phase 0: project foundation"` once. Update this entry when done.

**Tested (by running it)**
- `tsc --noEmit` and `tsc` build: 0 errors.
- `npm run dev` from a clean copy: compiler watch starts with 0 errors; `/`, `/dist/main.js` return 200; `package.json` and `../` path traversal return 404.
- Headless Chromium: page loads, canvas renders the boot scene (pixel and screenshot checked), no console or page errors, a click moves the AudioContext to "running" and runs the test-sound code path.

**Not tested**
- Actually hearing the test sound (headless browser has no audio output).
- Windows `npm install` / `npm run dev` on the project owner's machine, and any browser other than Chromium.
- Music playback (no tracks yet), `loadSfx`/`playSfx` with real files, window resize and high-DPI behaviour by eye.

**Decisions**
- Docs stay in `Documents/` rather than the repo root shown in the roadmap's suggested structure.
- No bundler yet. Revisit if the project needs asset imports, many modules, or production minification.

**Next:** Phase 1, the shared handling prototype (mouse tracking, handling model, reusable trail system).

### 2026-12-01 — Initial design discussion

**Decided**
- The player is the flow; each stage is further out in scale (microscope → ocean → planet → galaxy → nowhere).
- Handling is identical in every stage; expression differs.
- Stages split into body stages (ORIGIN, HUNT, EXPANSION) and trace stages (BREATHE, CIVILIZATION, ALONE). The player always sees a visible self.
- Target lengths: ~10 / 15 / 5 / 15 / 15–20 minutes / endless.
- Failure escalates across stages. ORIGIN can lose unbanked progress; HUNT regresses one step at a time with a recovery window; BREATHE has no challenge; CIVILIZATION allows overdevelopment and starved vegetation; EXPANSION decays constantly; ALONE has none.
- No HUD. Visual cues: fish vibrancy for health, glow for sunlight supply, greying land for strain, rocket construction for launch progress, dimming and steady stars for decay and milestones, music building with progress. Cues don't rely on colour alone.
- ORIGIN: automatic division; hungry cells drift to forage and return when fed; cells are lost only to starvation or larger enemies; clicking to reorganize banks progress permanently; threats ramp across cycles; enemies follow "bigger absorbs smaller" and can divide.
- ORIGIN: cells stay cellular all stage; the cell-to-fish change happens only in the final transition animation; nothing carries over into HUNT.
- BREATHE's vegetation carries into CIVILIZATION as the map civilization grows on.
- CIVILIZATION: visible self is a warm glow with development in its radius and buildings lighting up as it passes; development appears wherever the flow moves; speed decides roads versus settlements; development needs vegetation; cities consume vegetation; resources are vegetation plus one or two terrain features; holding a mouse button restores vegetation as sunlight (limited); the rocket is built in stages, fuelled by connected healthy cities, flashes when ready, has a pulsing red edge glint, and launches on click.
- EXPANSION: restored stars persist as a constellation; progress decays; connected constellations slow decay; milestones set a progress floor.
- ALONE: eerie but open; likely no music.
- Audio: per-stage music slots with placeholder tracks.

**Superseded or removed**
- "ORIGIN threats never undo progress" → unbanked progress can be lost; reorganized progress is permanent.
- Enemy cells pinching and dragging the player's cells away → removed.
- ORIGIN's final reorganization producing a tail-like form → the fish appears only in the final animation.
- Resetting CIVILIZATION back to BREATHE → replaced by the hold-to-restore sunlight mechanic.
- ORIGIN's shape carrying into HUNT → rejected.
- Depth-of-field focus effect in CIVILIZATION → rejected.

**Still proposed (not locked)**
- Environmental forces may push the flow but never change the handling.
- ORIGIN group stretching and bunching as expression; fixed complexity progression for reorganized cells.
- ORIGIN teaching: first reorganization automatic, readiness cue, slow fallback.
- Final cells assembling into a fish silhouette during the transition.
- Movement-reactive sound; ALONE's faint movement sounds and lingering echo.
- WebGL technical spike for the globe.

**Implementation:** None. **Tests:** None.

**Next:** Design HUNT.
