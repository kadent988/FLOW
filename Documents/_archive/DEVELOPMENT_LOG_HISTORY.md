# FLOW — Development Log

Use this file to record meaningful implementation progress and decisions. Keep entries concise.

## Current status

- Phase 0 (project foundation) complete: the project owner confirmed audio plays, the baseline Git commit exists (branch `master`), and the repo is in GitHub Desktop.
- Phase 1 (handling prototype): the owner playtested three rounds and set the final values as defaults (see round 3). The owner said they may revisit it later.
- Phase 2 (ORIGIN) milestone 1 (roadmap 2A–2D: cells, nutrients, division, hunger, reorganizing) is built and automatically tested but NOT playtested by a human beyond the owner's first look. Revision 1 (owner feedback) is in; see the entry below. Enemies (2E) and the cell-to-fish transition (2F) are not built.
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
- `.gitignore` and `.gitattributes` added. Claude's tools cannot write to `.git` on the owner's machine, so the owner makes all commits (the baseline commit is done; branch is `master`).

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

**Owner-verified:** the test sound plays on the owner's machine; baseline commit exists.

**Next:** Phase 1, the shared handling prototype (mouse tracking, handling model, reusable trail system).

### 2026-12-01 — Phase 1: handling prototype (built, not yet playtested)

**Implemented**
- `core/handling/HandlingModel.ts`: the one shared model. A point mass steers toward the pointer: desired speed eases down inside an "ease distance"; velocity can only change by a limited acceleration (momentum); direction of travel can only rotate at a limited turn rate (sharp changes carve arcs); gentle drag; hard top speed. Five tunable parameters: max speed, acceleration, ease distance, drag, turn rate.
- Parameters are in "screen units" (1/1000 of the shorter screen side, times `scale`) so the handling should feel the same on different screen sizes. Drag and turn rate are not scaled.
- Updates are sub-stepped (max 1/120 s), which keeps behaviour nearly independent of frame rate without needing render interpolation.
- `core/input/MouseInput.ts`: pointer position, held buttons, release callbacks, right-click menu suppressed on the canvas.
- `core/trails/Trail.ts`: reusable trail with a fading mode and a permanent mode (marks painted onto an offscreen layer), plus off. Intended to be the base for BREATHE/CIVILIZATION/EXPANSION/ALONE traces.
- `core/expression/Form.ts`: the expression interface. Placeholder forms in `stages/sandbox/forms/`: cell (membrane stretches with speed, nucleus lags), fish (chain-following spine bends with turns), star (flaring core, corona). All three are driven by the same handling.
- `stages/sandbox/HandlingSandbox.ts` and `ui/TuningPanel.ts`: test bed with live sliders (saved in browser localStorage), reset, copy-values, and key controls (see README). The panel is a developer tool, not game UI.
- `tests/handling.test.mjs` (run with `npm test`).
- `BootStage.ts` from Phase 0 is no longer used by `main.ts`; it can be deleted.

**Tested (by running it)**
- 9 automated tests pass: settles on a stationary target; never exceeds top speed; velocity builds gradually; fast motion cannot reverse direction in one frame; lower turn rate gives a wider arc; 60 vs 144 fps end within 12 px and 30 vs 144 within 30 px on a 3 s test path; identical inputs give identical results; scales correctly with screen size; ignores zero/negative time steps.
- Headless Chromium with scripted mouse paths: all three forms and all trail modes render without console errors; slider values persist across reload; `H` hides the panel; resize updates the screen scale. Screenshots checked by eye for rendering (trail beading found and fixed).

**Not tested**
- **Feel.** Nothing here shows whether the default numbers feel responsive, fluid or satisfying. Defaults are first guesses. This needs the owner's hands on a real mouse.
- Real-mouse behaviour at high polling rates, high-refresh monitors, and very small or very large windows.
- Performance on lower-end hardware.
- Whether the forms read well as stand-ins for their stages (they are placeholders).

**Decisions**
- Steering model (desired velocity, limited acceleration, limited turn rate) chosen as the simplest thing that gives momentum and arcs. Not a physics sim.
- Persistent trails keep pixel positions on window resize rather than rescaling.

**Open questions (for the owner after playtesting)**
- Which parameter values feel right? (Round 1 values adopted; see playtest notes. Still tuning.)
- Should the pointer marker be visible in the real game, or only the flow's own form?
- Should there be a maximum distance the flow can lag behind the pointer?

**Playtest round 1 (owner)**
- Owner tuned by hand and reported these "pretty good" values: max speed 1950, acceleration 12000, ease distance 170, drag 0, turn rate 20. These are now the defaults. Previous defaults felt "a little floaty".
- Owner's direction: high max speed, high acceleration and high turn rate; ease distance neither too low nor too high; drag hard to notice; very easy to control with little delay behind the cursor, but not exact, so some flow remains. Owner wants to try slightly more acceleration and turn rate.
- Acceleration and turn rate were at the slider maximums, so ranges were widened (acceleration to 30000, turn rate to 40, max speed to 3000).
- Measured (model only, 1000 px-tall screen): steady-state lag behind a cursor moving at constant speed is about 7.5% of cursor speed (75 px at 1000 px/s). It comes from ease distance divided by max speed, not from acceleration or turn rate. Raising acceleration or turn rate changes how snappy starts and turns feel, not this lag.
- One test (turn rate arc) assumed the old defaults and was re-timed to check mid-turn; all 9 tests pass.

**Playtest round 2 (owner)**
- Owner tuned again: max speed 2150, acceleration 16100, ease distance 215, drag 1.5, turn rate 30 ("a little better"). Now the HEAVY-movement defaults.
- Owner's direction: small movements almost pinpoint and very easy to control; the quicker the mouse moves and the further it goes, the more drag and heavier it should feel.
- Design change inside the handling model (not an architecture change): added a `weight` (0 light to 1 heavy) that depends on how far the pointer is from the flow and how fast the pointer is moving. It rises instantly and relaxes over about a third of a second, so a big movement stays heavy through its landing. At weight 0 the handling is tighter: response up to 4x quicker, acceleration up to 2.5x higher, no drag, turn limit doubled. Two new parameters: `precision` (0 to 1, default 0.75) sets how much tighter the light feel is; `heavyRange` (default 350 screen units) sets how big a movement must be to count as fully heavy. The original five sliders now describe the heavy feel. The panel shows a live "Weight now" bar.
- Measured on the model (1000 px screen): lag behind a pointer moving at 200 px/s fell from about 18 px to 4 px; a 30-unit jump settles in 0.15 s instead of 0.28 s; lag behind a 1500 px/s pointer is unchanged (about 134 px), so big movements keep the heavy feel.
- `HandlingState` gained `weight`, so forms can use it for expression later.
- Owner's saved slider values load as before; the two new parameters take their defaults.
- 15 tests pass (6 new: precision tightens small moves, heavy end unaffected by precision, weight rises instantly and relaxes, fast small sweeps count as heavy, no overshoot on small and medium jumps at full precision, no ringing in the aggressive-but-sane zone). One older test's setup was adjusted for the faster defaults.
- **Known limitation:** at extreme slider combinations (for example ease distance below about 100 together with very high speed or acceleration, or heavy range 1200 with precision 1 and a low turn rate) the flow can overshoot and circle the target for a second or two, because the turn limit stops it reversing in a straight line. Not seen near the defaults. A model change (turn limit applied only to the sideways part of steering) could remove it but would alter the feel the owner has been tuning, so it was not made.

**Not tested:** feel of the weight behaviour (needs the owner's hands); the default `precision` and `heavyRange` are first guesses.

**Next:** Owner playtest of the weighted handling; tune precision, heavy range and the heavy values; revise until the Phase 1 exit criteria are met, then Phase 2 (ORIGIN).

### 2026-12-01 — Phase 1 playtest round 3 (owner)
- Final values set as defaults: maxSpeed 2150, acceleration 16100, arriveRadius 215, drag 1.2, turnRate 30, precision 0.5, heavyRange 600. The owner said they liked them and may return to tune later.
- One older test pinned `heavyRange: 300` because it depended on the previous default.

### 2026-12-01 — Phase 2 milestone 1: ORIGIN cell loop (built, not playtested) — SUPERSEDED

> **Superseded** by "revision 1" directly below and by later entries (marked 2026-12-04). Kept as history only: its rules (automatic first reorganize, the ring cue, the goal of 45, the 16-cell cap, its keys) are no longer in the game.

**Scope:** roadmap 2A–2D. Enemies/threat ramp (2E) and the cell-to-fish transition (2F) are NOT built. The page now opens ORIGIN; `?stage=sandbox` opens the Phase 1 handling test bed.

**Implemented**
- `OriginSim` (pure, seedable, no DOM) holds the rules; `OriginStage` draws and plays effects; `CellRenderer` draws cells; all numbers live in `OriginConfig.ts`.
- Nutrients drift and respawn. Every cell eats nutrients it touches; a full cell divides (cost rises with level), up to 16 cells. Followers sit in formation slots behind the main cell and stretch with speed.
- Hunger affects extra cells only. At 55% hunger a cell drifts off to forage; below 25% it rejoins; at full hunger it starves. The main cell is never hungry.
- Click (with 2+ cells) reorganizes: extras converge, progress is banked permanently, the group collapses to the main cell, and the cell gains a complexity level (nucleus, mitochondria, vacuoles, ER, cilia). Banked value = count × (1 + 0.1 × (count − 1)).
- Teaching: first reorganization is automatic at 4 cells; a ready cue (synced pulse) at 6 cells; fallbacks auto-reorganize 40 s after ready, or 6 s at the cell cap.
- Stage completes at banked 45. Complete screen is a placeholder message. Keys: R restart, G debug text, M pointer marker, H tuning panel (hidden by default in ORIGIN).
- Synthesized placeholder sounds (eat, divide, starve, ready, reorganize). Audio starts after the first click.

**Tested**
- 35 automated tests pass (15 handling, 20 ORIGIN rules). A headless-browser smoke run loaded the stage with no errors.

**Not tested (needs the owner)**
- Feel of the loop, visuals, audio, and real pacing. Headless runs cannot judge these.

**Balance findings (bot, not a human)**
- A scripted nutrient-chasing bot, using the final defaults and a goal around 45, finishes in roughly 3–6 minutes depending on when it reorganizes. The design target is about 10 minutes for humans; humans are slower than the bot, so this is a first estimate.
- **Open problem:** in the bot runs, reorganizing early (4–5 cells) was as good or better than waiting. The "when to reorganize" decision is therefore weak so far. Options: a stronger reward for bigger groups, difficulty tied to group size, or leave it until enemies exist (waiting is meant to be risky and rewarded). Not decided.

**Proposals, not confirmed design:** all numbers in `OriginConfig.ts`; the visual/sound details above; the group-size bonus; the goal of 45.

**Known issues:** `src/stages/BootStage.ts` is no longer used and can be deleted by hand. Extreme handling slider combinations can still ring (see round 2).

**Next:** Owner playtest of ORIGIN milestone 1 (does the loop feel good; is the reorganize decision meaningful; is pacing right). Then enemies (2E) and the cell-to-fish transition (2F).

### 2026-12-01 — Phase 2 milestone 1, revision 1 (owner feedback after first look)

**Owner asked for:** smaller starting cell; an unlimited, procedural map in every direction; reorganizing only after duplicate cells have absorbed a certain amount of nutrients; both cells half size when a cell divides, larger after reorganizing; hungry cells wander randomly instead of locking onto food, eventually die, rejoin if they happen to eat, and reattach if the player comes close enough.

**Implemented**
- **Smaller start:** full-grown level-0 radius 18 (was 24 plus swell); the main cell starts at three-quarters of that (13.5).
- **Infinite world:** nutrients are generated per 600-unit chunk from a seed, so the same place has the same nutrients. Chunks near any living cell stay loaded (more around the main cell); far chunks are dropped and may regrow if revisited. The camera follows the main cell with a little lag; the pointer steers toward the world point under it. The background is an endless two-layer parallax of specks. Off-screen events stay silent.
- **Half size on dividing:** the parent and daughter both drop to half size and grow back to full as they eat. Full size now grows with level (+35% per level), so a reorganized cell is clearly bigger; it also starts at 60% growth so it never shrinks below an unreorganized full cell.
- **Gated reorganizing:** the meter counts nutrients absorbed by duplicate (non-main) cells since the last reorganization. Click only works once it reaches the need (25 at level 0, +5 per level) and at least one duplicate is alive. A ring around the main cell fills as the meter fills and pulses when ready. Banked value = nutrients absorbed by duplicates × (1 + 0.1 × (cells − 1)), so a bigger group at the moment of reorganizing is worth more.
- **Wandering:** hungry cells (55%) walk a random path at 120 units/s; they do not seek food and do not know where it is. If one eats, it rejoins the group. If the player's main cell gets within about 110 units (or 4 main radii) after it has wandered 2.5 s, it reattaches, then will not wander off again for 6 s. Otherwise it starves at full hunger.
- Removed: screen-edge clamping, the "6 cells ready" cue, the 4-cell first fusion, and the cap fallback.
- Formation spacing widened (1.5 → 2.5 radii) so duplicates sweep a wider band and actually reach nutrients the main cell misses. With the old spacing the main cell ate nearly everything and the meter hardly moved (bot: 3 nutrients by duplicates in 80 s).

**Tested**
- 47 automated tests pass (adds: half-size division, regrowth, wandering ignores food, wandering is random, reattach by proximity and the grace period, minimum wander time, meter gating, only duplicates fill the meter, no edges in any direction, bounded memory when travelling far, same seed same world, regrowth per chunk).
- Headless browser run (no errors): a bot travelled several thousand units in a few directions; screenshots show the small start cell, an endless background and half-size duplicates spread wide around the main cell.

**Balance (bot, not a human)**
- Defaults now: need 25 (+5 per level), goal 400, spacing 2.5. A nutrient-chasing bot finishes in about 4.5–5 minutes, reorganizing about 5 times; target for a human is about 10 minutes. The bot does not chase wandering cells and never lets any starve in these runs, so hunger is barely exercised.

**Not tested (needs the owner)**
- Feel, camera lag, how readable the world is while travelling fast, the ring cue, audio, real pacing, and whether wandering and reattaching feel good to manage.

**Proposals, not confirmed design (flagged):** the filling ring around the main cell; value formula; need and goal numbers; reattach distance and grace time; 60% growth after reorganizing; unloading far chunks (nutrients far away regrow when revisited); the first reorganization being automatic when first possible (an existing proposal, kept).

**Open question:** waiting to reorganize currently only changes how many nutrients are banked at once and how soon the level (and hunger) rises; it does not pay extra by itself. Decide after playtest, ideally together with the enemies.

**Next:** Owner playtest of this revision; then enemies (2E) and the cell-to-fish transition (2F).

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

### 2026-12-01 — ORIGIN: camera options, new handling defaults, lively duplicates

**Owner-confirmed:** new handling defaults (maxSpeed 1060, acceleration 10000, arriveRadius 75, drag 0.8, turnRate 32, precision 0.6, heavyRange 500); camera "still until near the edge", edge zone 0.45, catch-up 8, camera scroll DOES change steering; slightly smaller starting cell.

**Implemented**
- Camera settings (mode: still-until-edge / locked / always-drifting; edge zone; catch-up; optional "steering ignores camera scroll") in the tuning panel, saved in the browser. On-screen "Tune handling (H)" button.
- Starting cell smaller: `startGrowth` 0.5 → 0.3 (radius 13.5 → 11.7).
- Proposal: followers get a fixed personality (calm / shaky / circling either way / roaming) so the group is not a rigid formation; `wanderStrength` 0 restores the rigid formation. Derived from cell id (no extra randomness). Numbers in `OriginConfig.ts` (`orbitSpeedMax`, `roamMax`, `shakeMax`).
- Duplicates could already divide when fed enough (same rule as the main cell); added a test that pins this.

**Tested:** `npm test` 49 pass (two new tests; three ORIGIN tests updated for the smaller start; one handling test now pins the earlier handling values so it keeps testing precision behaviour). **Not tested:** feel of the camera options, the follower motion, and the new handling defaults in ORIGIN. Needs owner playtest.

### 2026-12-01 — ORIGIN: more follower variants, and first pass of 2E (enemies)

**Owner-requested:** more duplicate variants (sporadic/shifty), kept while moving so they do not all trail behind; "continue with the phase".

**Implemented (all PROPOSALS, not confirmed design)**
- Two new follower kinds: *sporadic* (darts to a new offset every ~0.5–1.6 s) and *flanker* (holds its place or leads the main cell when moving). Other non-calm kinds trail only 30–80 % as much. `wanderStrength` 0 still gives the rigid formation.
- 2E first pass, rules in `OriginSim.ts`, numbers in `OriginConfig.ts`, drawing in `EnemyRenderer.ts`:
  - Level 0 is peaceful. From level 1: **prey** (small, pale, flee from cells that can eat them; eating gives growth, and a duplicate eating one adds 4 to the reorganize meter). From level 2: **hunters** (large, dark, spiked; chase cells they can eat within 420 units, slower than the player).
  - "Bigger absorbs smaller" (radius ratio 1.15). A hunter eats duplicates; after 3 eaten it divides (max 6 hunters). A hunter touching the **main cell** never kills it: the reorganize meter (unbanked progress) is halved, the hunter backs off, 3 s of protection (dashed ring) follow.
  - Enemies spawn just outside the screen, are dropped when far behind, and counts rise with level. Sounds and a red edge flash on a bite.

**Tested:** `npm test` 59 pass (new tests for variants and for enemy spawning, eating, fleeing, biting, hunter division). Page loads with no console errors (level 0 only). **Not tested:** how enemies look and feel in play (needs a reorganization first), pacing, difficulty, audio.

**Open questions raised:** is halving the meter the right cost for a bite? Should hunters also threaten at level 1? Can the player outrun a hunter comfortably at the new (slower) handling speed?

### 2026-12-02 — ORIGIN: enemies from level 0, electrons replace the reorganize ring

**Owner-requested:** all enemies (prey and hunters) appear from level 0; remove the reorganize UI ring and replace it with little electrons.

**Implemented:** `enemyStartLevel` and `hunterStartLevel` are now 0 (level 0 targets: 3 prey, 1 hunter). The ring is gone: up to 8 small electrons orbit the main cell on tilted ellipses, one more appearing per eighth of the reorganize meter; when the group is ready they all spin faster and pulse (a proposal; the cue uses motion and brightness, not colour). Test setup now switches enemies off by default so older tests stay about their own rules.

**Tested:** `npm test` 58 pass. **Not tested:** how the electrons read on screen, and whether a level-0 hunter (radius about 2x the starting cell, slower than the player) is too punishing for the first minute. Needs owner playtest.

### 2026-12-02 — ORIGIN: zoom with growth, clustered nutrients, air and wakes, more enemy sizes

**Owner-requested:** electrons on duplicates too and subtler; more enemies of different sizes; camera zooms out slightly as the cell grows (bigger relative to enemies, only a little bigger on screen), with a larger size change; slightly fewer nutrients in clusters; more background; air particles and a visible trail as cells move through air.

**Implemented (numbers are proposals, in `OriginConfig.ts` unless noted)**
- Electrons: main cell's are smaller and fainter; each duplicate carries up to 4 even smaller ones driven by the same meter.
- Size: `levelGrowth` 0.35 → 0.8. Camera zoom = (start size / current size)^0.8, min 0.25, eased (constants at the top of `OriginStage.ts`). Zoom also scales the steering mapping, camera edge zone and what is loaded/spawned. Handling `scale` is divided by zoom so the cursor feel stays the same on screen; follower catch-up and wander speeds are scaled the same way.
- Enemies: sizes now relative to a base that grows only 0.2 per level (so you outgrow them); prey 0.25–0.85 and hunters 0.9–3.0 times the base, biased to the small end; big ones are slower; enemies are 30 % faster per level. More of them: level 0 targets 6 prey and 2 hunters (max 12 / 6).
- Nutrients: density 8 → 6, in clusters of about 6 (spread 55); regrowth happens inside the chunk's clusters; the first screen always has a cluster nearby (only when density > 0).
- Background: five parallax layers instead of two. New `AirField.ts`: 260 drifting air particles pushed and dragged by cells and enemies (disturbed ones brighten and streak), plus fading wake ribbons behind cells (`WakeTrails`).

**Tested:** `npm test` 66 pass (new tests for clusters, start cluster, regrowth, size growth, enemy size range, zoom-aware loading, air pushing, air recycling). Page loads without console errors and shows the denser background, nutrient clusters and air at level 0. **Not tested:** the zoom at higher levels (needs several reorganizations), enemy look at different sizes, wake and air feel and performance, whether the zoom/handling scaling feels right. Needs owner playtest.

**Known risk:** because handling scales with zoom, the player gets fast in world terms at high levels; enemy speed rises per level to compensate. Pacing is unverified.

### 2026-12-02 (2) — ORIGIN: scoring by duplicates squared, manual-only reorganize, zoom on reorganize, more duplicate kinds

**Owner-confirmed:** reorganizing never happens automatically; the electrons flash gently when it is possible; a reorganization is worth (duplicates alive)² points (1 → 1, 2 → 4, 3 → 9, 4 → 16, …); a very large total (about 1000) is needed to beat the stage, and the game should not show it (a small number at the bottom is allowed for now); the camera zoom changes only when you reorganize; more enemies.

**Implemented**
- `autoFirstFuse` off and `autoFuseDelay` infinite by default. Electrons flash together (cubed sine, bigger and brighter) while ready.
- Points = duplicates² (`finishFuse`); `goal` 1000; `fuseBonus` removed. A temporary `banked / goal` readout sits at the bottom of the screen (`drawPoints`), to be removed before release.
- Zoom now depends on the reorganization count only (not on growth), easing over a couple of seconds after each reorganize.
- Proposal: because 1000 points means many reorganizations, size, nutrient supply, reorganize need and enemy size/speed stop rising after `sizeLevelCap` (6) reorganizations (`tier`). Score and level keep counting. Without this the cell would grow without bound.
- Enemies: level 0 now targets 10 prey and 4 hunters (max 18 / 9; hunter cap 12), spawning every 1.5 s.
- Duplicate kinds: eight now (calm, shaky, circling, roaming, sporadic, flanker, plus **wobbler** that sways across the direction of travel and **laggard** with a softer, loosely damped spring that swings behind). Circlers hardly trail, so they keep circling at speed; their orbit speed cap rose to 1.8 rad/s.

**Tested:** `npm test` 71 pass (new tests for the squares, no automatic reorganize, the 1000 goal, the size cap and the new kinds; the old banking tests were updated). **Not tested:** how any of it plays: pacing of a 1000-point run (a typical reorganization with 4–8 duplicates is only 16–64 points, so the stage will take roughly 20–50 reorganizations; this may be far too long and needs the owner's feel), whether the zoom pull-back reads well, and the electron flash.

### 2026-12-02 (3) — ORIGIN: enemies stay around you, giants, clumps, self-dividing; quicker wandering and starving

**Owner-confirmed:** 1000 points is right (keep). Enemies must be constantly around the player, also far from the start; larger enemies; enemies divide fairly easily; enemies can spawn as clumps; the cursor circle is off by default; duplicates wander a little sooner and die a little sooner once wandering.

**Implemented (numbers are proposals)**
- Only enemies within 1.5 spawn distances of the main cell count toward the target, so travelling far no longer leaves an empty area; the emptier it is the faster it refills (down to 0.2 of the 1 s interval), and spawns favour the direction you are heading (60 % when moving).
- Giants: 12 % of hunter spawns are giants, 3.5–6 times the base size.
- Clumps: 45 % of spawns are clumps of 2–5 (hunters at most 3), starting within 70 units of each other.
- Dividing: every enemy divides on its own every 10–22 s while near the player (prey cap 30, hunter cap 16); hunters also divide after eating 2 cells. After dividing both are 75 % size and grow back to their home size over several seconds.
- Cursor circle off by default (`M` toggles it).
- Duplicates start wandering at hunger 0.4 (was 0.55), hunger rates are about 25 % faster, and hunger rises 1.6 times faster while wandering.

**Tested:** `npm test` 75 pass (new tests: enemies near the player after a 40-screen trip, self-dividing, clumps and giants, faster starving while wandering; two older tests updated for the new hunger numbers and caps). **Not tested:** how crowded it feels, performance with many enemies, whether giants and clumps are fair.

### 2026-12-02 (4) — ORIGIN: no pop-in when zoomed out, many more enemies, shooting divisions, bigger nutrients

**Owner-reported bug:** zoomed far out, enemies and nutrients clipped in and out at the screen edge.
**Cause:** the loaded nutrient area (capped at 7 chunks) and the enemy spawn distance (900 units times 1/zoom) were not sized from what is actually visible (screen half-diagonal divided by zoom, plus up to half a screen of camera offset).
**Fix:** the sim now knows the screen size (`viewHalfDiag`, set in `resize`). Nutrient chunks load out to 1.6 x the half-diagonal / zoom (cap raised to 13 chunks); enemies spawn at 1.15 x the half-diagonal / zoom, i.e. beyond the visible corners at every zoom; despawn is at 2.6 x; enemy "near the player" counting uses the same radius. Nutrients are culled with a margin that covers their halo.

**Owner-requested, implemented (numbers are proposals)**
- Many more enemies: targets 24 prey and 8 hunters at level 0 (max 40 / 16); spawn caps 70 prey / 30 hunters; each enemy divides every 5–11 s; spawn interval 0.6 s, and when the area is under half full up to 6 groups spawn per tick (so a long trip at top speed still meets plenty).
- A dividing enemy with a player cell about a screen away shoots its new half toward that cell (900 units/s, decaying in about a second, scaled up with level).
- Bigger nutrients: every 2nd reorganization newly spawned nutrients are larger by the same factor the camera zooms out, so they stay about the same size on screen (1x, then about 2.2x, 3.2x, 4.1x at 2, 4 and 6 reorganizations). Their eating reach grows with them; their value stays 1. Existing nutrients keep their size until eaten. `zoomExponent` is now in the config.

**Tested:** `npm test` 81 pass (new tests: nutrients loaded to the edges at zoom 0.25, enemies always spawn beyond the visible corner at zoom 1/0.5/0.25, shooting toward the player, no shooting when far, nutrient sizes and their link to the zoom, larger nutrients spawned and easier to reach). A headless benchmark of the sim alone at the worst case (6 reorganizations, zoom 0.25, 16 cells, about 80 enemies, about 2300 loaded nutrients) took about 0.7 ms per step. **Not tested:** rendering speed with many enemies on screen (the browser pane I used was throttled, so its frame rate reading is meaningless), and whether this many enemies feels right or is unfair.

### 2026-12-02 (5) — ORIGIN: fps counter, enemy size stages, nutrient values, prey are the best food

**Owner-requested, implemented (numbers are proposals)**
- Small frame-rate counter bottom-right (`F` hides it). Measured in `main.ts`.
- Prey no longer shoot toward you when they divide; only hunters do.
- Hunters vary in speed (each 0.7–1.4 times the base, children inherit about the same) and the base chase speed rose 300 → 360.
- Enemies now spawn in size stages like nutrients: every second reorganization a bigger stage becomes available (same factor as the camera zoom-out), and each spawn picks any stage from 0 up to the maximum, so small enemies keep coming. The old per-level enemy size growth is set to 0 (`enemyLevelGrowth`); enemy speed still rises 30 % per level.
- Nutrients also spawn in a mix of every stage up to the maximum (small ones never stop), and bigger ones are worth more: value = size^1.5 rounded (1, 3, 6, 8 at the four sizes). Value feeds growth, the reorganize meter and hunger relief.
- Prey are the most valuable food: eating an enemy gives `preyValue` (14) or `hunterValue` (6) nutrient units per base radius of its size, so a small prey is worth about 4, a big one 14–49, a hunter far less. This replaces the old flat amounts.
- Because nutrient and prey values are larger at high levels, the per-level costs were raised: division cost +3 per level (was +1) and reorganize need +15 per level (was +5). Level 0 is unchanged.

**Tested:** `npm test` 87 pass (new tests for mixed nutrient sizes and values, bigger nutrients feeding more, enemy stages alongside small ones, prey not shooting, hunter speed spread, prey worth most; two older tests rewritten). **Not tested:** the actual balance at higher levels (the cost increase is a guess so that bigger food does not make later levels trivial), and the fps counter on screen.

### 2026-12-02 (6) — ORIGIN: enemies fill a large area ahead of you, more of them, sparser nutrients

**Owner-reported:** at later levels you can simply move away from the enemies.

**Implemented (numbers are proposals)**
- The populated area around the player is now 2.2 times as big as the old spawn ring (`enemyActiveRange`). New enemies appear anywhere in the ring between the screen corners and that outer edge (uniform by area), 60 % of the time in the direction of travel when moving, so they are already waiting before you arrive. Enemies beyond 1.25 times the populated area are dropped.
- When the area is under-filled it refills much faster: up to 12 groups per tick when under half full (8 under 90 %), and the tick interval shrinks with the square of how full it is (down to 0.06 s).
- More enemies: targets 100 prey and 32 hunters at level 0 (max 130 / 44), caps 220 / 80. Off-screen enemies are no longer drawn.
- Nutrients: density 6 → 5, and 35 % of chunks now hold just 1–2 lone nutrients instead of a cluster (they also regrow to 1–2). Nutrient chunks far from the player were already dropped.

**Tested:** `npm test` 90 pass (new/changed tests: travelling 40 screens at top speed leaves at least 60 % of the target near the player and at least 15 enemies waiting ahead; enemies spread over the whole ring and none far beyond it; far-away enemies are removed; about a fifth or more of chunks are sparse; clusters still exist). Headless sim benchmark: about 170 enemies at level 0 (0.05 ms/step) and about 300 at zoom 0.25 after six reorganizations (0.22 ms/step). **Not tested:** rendering cost and how it feels with this many enemies; the fps counter will show it.

### 2026-12-02 (7) — ORIGIN: giants always use the largest size stage

Owner: make sure giants still spawn at later levels and are giant relative to the camera zoom. Giants (12 % of hunter spawns) previously took a random size stage like other enemies, so at later levels most were small on screen. They now always use the largest stage available, so on screen they stay 3.5–6 base radii whatever the zoom. New test checks this at level 6. `npm test` 91 pass. Not playtested.

### 2026-12-02 (8) — ORIGIN: duplicate cap 21

Owner: cap on duplicates changed to 21. `maxCells` is 22 (it includes the main cell), so the biggest group is the main cell plus 21 duplicates, and one reorganization can now score up to 21² = 441 points. `npm test` 91 pass. Not playtested (more cells also means more work per frame; the fps counter will show it).

### 2026-12-02 (9) — ORIGIN: no nutrients appear on screen; 2F cell-to-fish ending (first pass)

**Owner-requested:** nutrients must not spawn on screen; they appear only at the start and in the chunks next to the visible area. Then continue with the phase.

**Nutrients.** Regrowth is now skipped for any chunk within the visible distance of the main cell (1.6 x the screen half-diagonal / zoom, which covers the camera sitting half a screen off the cell). Chunks that load as you travel are always beyond that distance (the load radius gained one more chunk, cap 14), so nothing appears on screen; the start screen is still filled in when the world is first created. Far chunks still regrow. Tests: nothing regrows on screen over a minute; far chunks still refill, inside their clusters; nutrients that appear while travelling at speed are always beyond the camera's reach.

**2F cell-to-fish transition (PROPOSAL from the design notes, first pass).** After the final reorganization (the score reaches the goal): the last cell bursts into about 180 small cells, they flow (curving, with random delays) into a fish silhouette (rounded body, forked tail, dorsal fin, eye) while the camera pulls out to 8 % of its zoom, the old world dims, and the cell is held in place and centred. About 10 s later a placeholder "HUNT" line fades in. Nothing carries over. Sounds: a rising sweep plus a soft chord as the fish forms (placeholder synth). The animation lives in `FishTransition.ts` (timing and shapes, tested) and is drawn in screen space by the stage; `R` restarts ORIGIN.

**Tested:** `npm test` 98 pass (5 new fish tests: shape, burst, formation, camera/dim/text timing, repeatability; new nutrient tests). Checked in the browser by forcing the ending from the console (goal 1): the fish forms and reads clearly at the end, the page showed no errors. **Not tested:** how the whole ending feels in real play (timing, sound), only the final frame and a mid-burst frame were looked at; whether the fish should be a different shape or the transition should include more of the world; there is still no HUNT stage to move into.

### 2026-12-02 (10) — Phase 3: HUNT milestone 1

**Owner request:** continue with the next phase. ORIGIN's exit criteria (owner playtest of the whole loop) are not formally signed off; the owner chose to move on.

**Implemented (rules and numbers are PROPOSALS unless the design already confirmed them)**
- New stage `src/stages/hunt/`: `HuntConfig.ts` (numbers), `HuntSim.ts` (rules, DOM-free, seedable), `HuntStage.ts` (camera, drawing, sounds), `FishRenderer.ts` (spine-following fish seen from above).
- The fish is driven by the shared handling, unchanged; the camera uses the same shared camera settings as ORIGIN (one settings object for all stages now), and pulls back a little as the fish grows.
- Prey: schools of small silver fish that cruise together, scatter and dart away when the fish (or a predator) comes close, and regroup. Eaten by swimming the mouth (just in front of the head) into them, so the fish has to aim.
- Evolution: 5 steps (food 10, 14, 18, 24). Each step: longer fish, side fins from step 1, bigger tail, spots from step 2, glowing spots at the top step. A sound and a soft flash on evolving.
- Predators (confirmed direction: HUNT owns predators and survival): dark long fish that patrol, stalk when you are within 650 units, then **wind up** (0.45 s: they stop, aim, the eyes flare and a red glow gathers; a low growl) and **lunge in a straight line** (1350 units/s for 0.5 s, aimed slightly ahead of you), then rest. Turning is slow, so swerving once the lunge has started is the counter. 1 predator at step 0, up to 4 at the top.
- Health = vibrancy (confirmed): the fish fades from coral to grey and its fins fray as health drops; a bite costs 0.4; health returns slowly after 3 s without a bite; eating heals a little.
- Regression (confirmed): at zero health the fish loses **one** step (never more), keeps a quarter of that step's food, returns to full health, and gets a 4 s recovery window (it blinks; nothing can bite; predators back off). At step 0 only progress is lost.
- Endless ocean seen from above: deep-blue gradient, seabed shapes and floating specks in parallax, drifting patches of light, plankton that swirls in the wake of fish (reuses `AirField`). Prey and predators spawn just beyond the screen and are dropped far behind.
- Stage switching: stages can set `nextStage` and have `dispose()`; `main.ts` swaps stages and points the tuning panel at the new one. ORIGIN's ending now says "Click to dive in": a click after the fish has formed moves into HUNT (the player-chosen moment). `?stage=hunt` starts in HUNT. Each stage asks for its music slot.

**Tested:** `npm test` 111 pass (13 new HUNT tests: evolving, aiming the mouth, prey fleeing, schools holding together, stalk → wind-up → straight lunge, a still fish is bitten while a fish that swerves after the lunge starts escapes, health loss and slow return, one-step regression with a recovery window that blocks bites, regression at step 0, the top step, spawning beyond the screen while travelling, more predators per step, repeatable seeds). In the browser: `?stage=hunt` runs without console errors; a forced ORIGIN ending followed by a click moved into HUNT. Looked at screenshots of the fish, prey and a predator mid wind-up.
**Not tested:** how swimming, hunting and dodging feel; pacing (no bot run yet); whether the wind-up tell is readable enough; the ORIGIN → HUNT cut (it is a hard switch after the fish forms, no blended zoom yet).

**Open (next):** abilities and how they are activated (the design says mouse buttons, preserving momentum, and the handling must stay unchanged); what the top step leads to; the HUNT ending moment and the zoom out to the planet.

### 2026-12-02 (11) — HUNT: burst ability

**Owner-confirmed:** a HUNT ability may push the fish faster than the shared handling allows. Recorded in `GAME_DESIGN.md` (HUNT ability direction) and `CLAUDE.md`: the push is added on top of normal swimming; the handling model itself is unchanged.

**Implemented (numbers and unlock are proposals):** left click = burst. Learned at the first evolution (a double shimmer marks it) and lost again if the fish regresses below it. A burst adds 1100 units/s along the fish's heading, fading at 5/s (most of it gone in half a second), on top of the handling's own movement (the stage adds the push to the fish's position; the handling's momentum carries on underneath). It recharges in 2.4 s at step 1, down to 1.3 s at the top step, and gets 15 % stronger per step. No HUD: the fish's outline brightens while the burst is ready, a small shimmer and tick play when it recharges; a burst sheds bubbles from the tail, leaves streaks and plays a whoosh. The tail beats faster while bursting and the plankton wake responds to the extra speed.

**Tested:** `npm test` 116 pass (5 new: learned at step 1 and announced once; pushes along the heading, fades, recharges with one "ready" event; stronger and faster to recharge when evolved; lost on regressing below step 1; a burst sideways during a lunge escapes it). In the browser a forced burst moved the fish about 74 px further in 7 frames with no console errors. **Not tested:** how it feels (strength, length, recharge), whether the brightened outline reads as "ready".

### 2026-12-02 (12) — HUNT seen from the side: surface, seabed, leaps, idle swimming; stage keys; HUNT ending proposal

**Owner requests:** better-looking water with bubbles, coral, kelp; an idle animation with variation when the mouse is left alone; a top and bottom to the ocean, and a little leap out of the water when swimming past the top; a fish that cannot fold in on itself; a key to switch between ORIGIN and HUNT that starts HUNT at the end of ORIGIN; continue the phase.

**Design consequence (recorded in GAME_DESIGN.md):** a surface you can leap out of and a seabed mean HUNT is now **seen from the side** (it was top-down). Prey and predators stay in the water band; spawning happens beyond the left and right edges of the screen.

**Implemented**
- Ocean: sky and sun above the surface, a moving waterline with a pale band under it, water that darkens with depth, slanting light shafts from the surface (stronger at the top step), a distant reef silhouette and far kelp in parallax, a sandy seabed with pebbles, swaying kelp with leaves, coral (branching, sea fans, brain coral, anemones), bubbles rising from fixed seabed vents and from the fish, plankton that swirls in wakes (above-water parts are clipped). The camera shows at most about a third of a screen of sky and a little ground.
- Fish drawn side-on (`FishRenderer.ts` rewritten): back on top whichever way it swims, dorsal and lower fins, a side fin behind the gills, a vertical forked tail, lighter belly, gill line, one eye; predators are grey with a pointed snout and red eyes when hunting; prey are silver with a dark back stripe.
- No folding: each spine joint may bend at most 0.32 rad from the one in front, so even a 180-degree turn becomes a curl. Tested.
- Leaping: crossing the surface starts a leap (always at least a small hop) that follows gravity until the fish falls back in; splash droplets, a ring, bubbles and a splash sound on exit and entry; some speed is lost on entry. Nothing can eat or bite while leaping. The seabed stops the fish.
- Idle (proposal: after 1.5 s without mouse movement): the fish swims lazy loops, sways from side to side, or hangs nearly still, changing pattern every 7 s; any mouse movement takes back control. The handling model is unchanged; idle only moves its steering target.
- Keys `1` ORIGIN, `2` ORIGIN's ending (click after the fish forms to dive into HUNT), `3` HUNT. Every stage switch cross-fades from the previous stage's last frame over 1.5 s.
- HUNT ending (PROPOSAL; design only fixed "a player-chosen moment and an outward zoom to the planet"): at the top step, the sun and light shafts brighten; leap out of the water and click in mid-air. The fish hangs glowing at the top of its leap while the camera pulls out; the sea's horizon curves into a planet (blue ocean, bare brown land for BREATHE to green) against stars; placeholder "BREATHE" text.

**Tested:** `npm test` 125 pass (9 new in `hunt-motion.test.mjs`: prey/predators stay in the water; new ones appear beyond the left/right edges; no eating or biting while leaping; idle patterns start at the fish, stay close and differ; a leap rises, peaks and falls back; no folding in a hairpin turn; the body keeps its length; the ending zooms out only and shows the planet before the text; older HUNT tests moved the fish below the surface). In the browser: looked at the seabed with coral and kelp, a leap above the surface with the sun, the ending mid pull-out (horizon curve) and at the end (planet + text), and key `2` → ORIGIN ending → click → HUNT; no console errors.
**Not tested:** feel of leaping, idle patterns and the new view; whether coral/kelp drawing is too slow (the fps counter read 16–17 in my throttled browser pane, which is not a reliable measure; please check the fps counter on your machine); idle was only tested as maths, not watched.

### 2026-12-02 (13) — HUNT: prettier ocean, waves, deeper and varied seabed, more creatures, no evolve zoom, key 4

**Owner requests:** a key for the end of HUNT; make HUNT as pretty as possible with water details and effects; waves at the surface; a deeper ocean so the surface is further away; no camera zoom-out on evolving (only the fish changes); more fish, crabs and kinds of schools; more variation in the seabed's depth.

**Implemented (numbers are proposals)**
- Key `4`: HUNT at the top step, launched into a leap; the ending starts at the top of the leap (cross-fades in like the other keys).
- New `OceanRenderer.ts` holds all ocean drawing: sky with sun and drifting clouds; a moving wavy surface (three travelling waves, up to 27 units high) with a bright waterline, foam on crests and sun glints; water darkening with depth; wide light shafts from the surface (additive, brighter at the top step); drifting broken lines of focused light under the surface; a pale band under the waves; marine snow in three parallax depths; distant shoals swirling in the open water; glowing jellyfish drifting and pulsing; distant manta rays; two layers of distant ridges with far kelp; a sandy seabed with depth shading and moving caustic light, rocks with weed, starfish and shells; taller kelp with leaves, a lit edge and floats; coral bunched into reefs (branching, fans, brain coral, tube sponges, anemones); a vignette that darkens with depth.
- Waves count for leaping: the fish leaps when it rises above the wave at its position and splashes back in at the wave line; droplets and bubbles respect the waves.
- Deeper ocean: 3000 units at its deepest (was 2200); the fish starts at 42 % depth (was 30 %). The seabed now rises and falls (smooth noise, up to 700 units of relief) in ridges and mounds; fish, prey, predators and crabs all follow it.
- No zoom-out when evolving: the camera stays at 1 (only the ending zooms); the fish still grows and changes.
- Three kinds of schooling prey: sardines (small, silver, big schools, 1 food), striped fish (yellow with dark bands, small groups, 2 food, a little quicker), tangs (blue with a yellow tail, 2 food). Crabs walk along the seabed, pause, and scuttle away when the fish comes close; 3 food each; 8 kept around the player.

**Tested:** `npm test` 132 pass (new: seabed varies by more than 300 units and has no cliffs; the ocean is deep enough; several school kinds with their own food; crabs stay on the seabed, flee sideways and give crab food; crabs keep appearing while travelling; waves stay within their height and move; prey and predators stay between surface and seabed everywhere). In the browser (800x600): near the surface (waves, light lines, a jellyfish), mid-water, the seabed (reef, kelp, crabs), and key 4 into the ending; no console errors. The fps counter showed 31–62 in my throttled pane, not a reliable figure.
**Not tested:** how it looks and feels in real play, and the frame rate on your machine (the seabed with reefs is the heaviest view). Crab and prey sizes are guesses.

### 2026-12-02 (14) — HUNT visual upgrade: interactive surroundings, better fish, reflections, light, performance

**Owner request:** a massive visual upgrade of HUNT: background, fish, reflections, light, physics, more interaction with the surroundings, and good performance.

**Implemented**
- Interactive water surface (`Ripples.ts`, `SurfaceWater`): a strip of water columns following the camera carries ripples on top of the regular waves. Anything swimming close under the surface lifts it and drags a bulge along; leaving the water and splashing back in send out ripples. Leaps and splashes use the real (rippled) surface.
- Plants that react (`SwayField`): kelp stalks bend away from the fish and predators and swing back; jellyfish are nudged aside (their tentacles trail behind); new sea-grass meadows lean away from anything passing low over them.
- Sand kicked up from the seabed when something swims fast close to it; bubbles are pushed around by swimmers.
- Fish: shaded across the body (darker back, body colour, pale belly), a lateral line, a highlight along the back and a glint that travels down the scales, translucent fins with fin rays, a highlight in the eye, a thinner outline. The player's fish is larger (90 units at the first step, +25 % per step). Predators get the same shading. Soft shadows on the seabed under fish and predators (darker and tighter the closer they are). A faint, squashed, wobbling reflection in the water under a leaping fish. Near the surface the fish catches extra light.
- Water and light: soft drifting patches of lighter and darker water in the distance (open water now has depth), a slightly brighter water palette, depth haze over the scenery (not over the fish), glare on the water under the sun, a softer glow along the waterline, softer clouds.
- Seabed: grainy sand texture, a pale crest along the top of the sand, weighted coral kinds (fewer fans, more branching coral and tubes), lusher kelp (wider blades, warmer greens).
- Performance: coral, rocks, clouds and all soft glows are drawn once into cached sprites and stamped afterwards; kelp blades are one path per stalk instead of one transform per blade; the splash ring was removed; the detail level (light lines, shafts, snow layers, shoals, caustics, sand puffs) drops automatically when the frame rate falls below about 50 fps (shown as "detail" in the `G` debug line).

**Tested:** `npm test` 137 pass (5 new in `ripples.test.mjs`: a push makes a ripple that spreads and dies down; ripples stay bounded; the strip follows the camera without moving ripples in the world; a passing fish bends kelp which swings back; nothing far away pushes it, and rested springs are forgotten). In the browser at 1280x800: screenshots of the reef with crabs and sea grass, a leap with its reflection and ripple, a predator and three kinds of schools in mid-water. Measured the time to update and draw one frame in the page: about 0.5 to 2 ms of script time (the graphics card's own work is not included in that number). No console errors.
**Not tested:** real frame rate on your machine (my browser pane is throttled), how the interactions feel in play.

### 2026-12-02 (15) — Procedural painter, fish designer, painted fish in HUNT (branch `painter`)

**Owner decisions:** HUNT's art direction is an abstract, painterly underwater scene (loose hand-painted shapes like the first reference painting, the saturated palette of the second: deep navy, bright reds, pinks, yellows, turquoise, greens). All art is generated procedurally, no imported artwork. **Hybrid generation:** each species has a fixed design from a locked seed; individuals vary slightly. Approach: a painter module, swapping things in one at a time (fish first, ocean later), plus a fish-designer test mode. Whether every stage gets a painted look is deferred until the painter has been seen working.

**Implemented**
- `src/core/painting/`: `Random.ts` (seeded generator, seed mixing, smooth noise), `Palette.ts` (the curated paint box; predators use darks, prey and the player brights), `FishDesign.ts` (pure: species designs from a seed per role, individual variation, body/tail/fin outlines, no drawing), `Painter.ts` (canvas: shapes smoothed into curves through midpoints, layered translucent offset fills, loose brush strokes, broken dry edges, patterns clipped to the body (split, stripes, chevrons, dots, blotches, band), eye, worn/flaking paint, grain; painted kelp with oversized leaves, branching spotted coral, a painted navy backdrop; `drawBent` draws a baked fish along a bent spine in slices, smoothed with Catmull-Rom so curves show no gaps).
- Everything is painted once into offscreen canvases and reused; nothing is repainted per frame.
- `src/stages/hunt/PaintedFish.ts`: locked seeds (`DEFAULT_SEEDS`), browser-saved overrides from the designer, and a texture cache: the player's fish per evolution step (healthy + worn), 6 individuals per prey kind and for predators.
- **Fish designer, `?stage=painter`** (`src/stages/painter/FishDesigner.ts`): a painted fish of the selected species swims after the mouse with the shared handling; the bottom row shows individuals (or the player's 5 steps plus worn paint); painted kelp and coral. Keys: ←/→ species, R new design, U undo, V new individuals, [ ] player step, W worn, L lock (saves in the browser so HUNT uses it at once, and copies the seeds as JSON to paste into `DEFAULT_SEEDS`), X forget saved seeds. Stage keys 1–4 are off in this mode.
- **HUNT uses painted fish** for the player, predators and all three prey kinds. Health: the worn version shows through as vibrancy drops (proposal, matching "paint wears thin"). Evolution: each step adds paint (second colour, pattern, accent marks, bright rim and fin tips) (proposal). `P` switches between painted and the old fish for comparison. The ocean, plants and crabs are unchanged for now.
- `FishBody.swimSpine()` returns the swimming spine plus a tail extension so a texture's tail fin fits; the old `draw` is untouched.

**Tested:** `npm test` 143 pass (6 new in `painting.test.mjs`: seeds are deterministic; noise smooth and bounded; a species seed always gives the same design; predators slender and pointed, prey deep; individuals vary within about 8 % in depth and slightly in colour, keep pattern and tail; outlines finite and inside the fish box). Headless Chromium at 1280x800: screenshots of the designer (player curling, striped prey and its individuals, predator, worn paint, rerolled coral and kelp) and HUNT with painted fish; pressed R, U, V, W, [ ], arrows and P; no console errors.
**Not tested:** how it looks and feels on your screen; the frame rate with many painted fish on your machine (each big fish is drawn in about 33 slices); whether the player's evolution layers are different enough; the first paint of a new species costs a short moment (warm-up covers the player's healthy steps only).
**Known issues / next:** the ocean is still the old smooth style, so painted fish sit in a non-painted world; the player's glow and burst streaks are still smooth effects; colour harmony between species is not curated beyond the palette. Next: owner looks at the designer and locks seeds, then paint the ocean (backdrop, kelp, coral) in HUNT.

### 2026-12-02 (16) — Painter revised from owner feedback: eyes, shapes, gloss, paint trails (branch `painter`)

**Owner feedback:** tiny black dot eyes for all fish except predators (white and red), with danger still readable without colour; much looser, hand-drawn bodies, tails and fins, nothing perfect or regular; shiny, saturated and poppy instead of matte and gritty, with a very slight colour grade; a short paint trail behind swimming fish; keep the evolution layering. New species (eels, groupers, sharks, seahorses) are wanted, but roles and behaviour are to be agreed first, so none are built yet.

**Implemented**
- **Eyes:** player and prey have a small, uneven black dot. On dark paint it sits on a touch of lighter paint so it can be seen (proposal). Predators keep the white eye with a red pupil.
- **Danger without colour (the cues are proposals):** every predator has a sharp snout, a long toothed jaw, a sickle or forked tail and one tall blade of a fin that no prey or player fish can have (tested). Winding up, it stops, coils, bunches up, shakes, opens its mouth wide and raises its fins, while pale brush flicks close in on its head; lunging, it stretches out. This replaces the soft red glow for painted predators. `S` in the designer shows the striking pose.
- **Shapes:** back and belly are separate wandering lines with humps, dips and paunches from the species seed; small bumps and knife slips from the individual; the body can arch or sag. The two tail lobes are made separately, with ragged trailing edges and a new "rag" tail. Fins are now a list of uneven shapes (long sail, small flag, two dabs, ragged crest, bare back; none to two below). Prey range from ribbons to discs. Every fish has a mouth. Stripes wander and stop short, dots are flicks, patches have torn edges, and many prey have a loose belly patch.
- **Finish:** solid clean colour instead of layered translucent passes; raised edges (light above, rich shade below) and wet white highlights; grain almost gone; a more saturated paint box; light leans warm and shade leans ultramarine (the slight grade). Kelp, coral and the designer's backdrop follow. Worn paint (low health) is the opposite: matt, grainy and flaking (proposal).
- **Paint trail** (`PaintTrail.ts`): solid paint from the tail that stays opaque, thins unevenly and pulls apart into strands and drops, at most about two body lengths and under a second. Faster swimming lays thicker paint; drifting or leaping lays none. The player's trail gains a colour at step 1 and another at step 3 (proposal). Prey have small, plain trails, dropped first when the frame rate falls.
- The painted player no longer has the soft orange glow, except in the ending (proposal). Prey textures are painted near their on-screen size so they shimmer less. Bent fish no longer open up on the outside of sharp turns.
- The colours and patterns chosen by each seed are drawn separately from its shape, so later shape work will not recolour a locked species. This revision itself changes what existing seeds look like.

**Tested:** `npm test` 150 pass (painting tests now cover: predator silhouette, striking pose changes the outline and not the colours, eye sizes, no mirrored halves, spread of shapes, trails short / pulling apart / gone, no trail when drifting or jumping). Headless Chrome at 1280x800: a sheet of 24 species, the designer (player and predator swimming with trails), HUNT with schools, and predators held in stalk, wind-up and lunge; no page errors; the counter read 100 fps in both.
**Not tested:** how trails, gloss and the wind-up feel in play; the frame rate on your screen.
**Known issues / next:** HUNT's prey are only about 20–40 pixels long, so most of their painted detail (and the dot eye) is barely visible in play; the ocean is still the old smooth style. The reference images are not in the repository (`Documents/references/` does not exist on this branch). Next: agree the roles and behaviour of the new species, one question at a time.

### 2026-12-02 (17) — Fish grainy again, only the trails glossy; new species decisions (branch `painter`)

**Owner decisions:** fish should be grainy, not glossy; the paint trail may be a little glossy (this replaces the glossy fish of entry 16). Sharks and eels are predators alongside the existing one: sharks actively hunt, eels make quick jab attacks from **hiding spots**. There should also be other creatures that live only on the seabed (which ones, and whether they can be eaten, is open).

**Implemented:** removed the white highlights and raised shiny edges from the fish; kept the solid, saturated colours and loose shapes; added visible pigment grain and thin dry-brush streaks along the body. Kelp and coral were given the same grainy finish to match (proposal). The trail keeps a softer wet highlight. Worn paint stays greyer, grainier and flaking.

**Tested:** `npm test` 150 pass; headless Chrome screenshots of 24 species, the designer and HUNT, no page errors. **Not tested:** the look on the owner's screen.
**Next:** agree the seabed creatures, then grouper and seahorse behaviour, then build the new species.

### 2026-12-02 (18) — Painted ocean, sharks, eels, groupers, seahorses, life on the seabed, leap fix (branch `painter`)

**Owner decisions:** go on with the new fish and the rest of the ocean; water much darker, matching the first reference, but not too dark; seabed creatures are a mix of food and scenery, and some attack too. The owner also reported the fish getting stuck above the water.

**Leap bug (fixed):** with the mouse held above the surface the fish leapt again the instant it landed, so it stayed in the air 94–97 % of the time (measured). Now it dives after landing, steering below the surface until it has been under for a moment and reached some depth, before it can leap again. The handling model is unchanged; only its target is. Measured after: 0–7 % of the time at or above the surface.

**Painted ocean** (`src/stages/hunt/PaintedOcean.ts`; `P` still switches to the old ocean and fish)
- Deep teal at the surface to navy at the bottom, with broad brush washes in slow parallax. Ragged patches of cream, pink and green reflection ride on the waves, under an uneven line of pale paint.
- The seabed is big overlapping painted mounds with bands, spots and holes (painted once in chunks, the next one ahead of time). Wide ribbon kelp, finger coral, leaf fans, grass tufts, jellyfish, ring bubbles.
- My own choices, as proposals: the painted sky (blue to peach, pink and cream clouds, lopsided sun), the sun and light blades growing at the top step, the far ridges, light grain over the whole picture.

**New creatures** (roles marked "owner" were decided by the owner; everything else here, including all numbers, is a proposal)
- **Shark (owner: actively hunts).** From step 2, at most two. Sees far, chases, uses the same wind-up and lunge, and tires after about 9 s.
- **Eel (owner: jabs from hiding spots).** Lives in rock dens that are always in the same places. Watches you, whips back with its mouth open (0.4 s), jabs once in a straight line, then rests.
- **Grouper:** big slow food, edible from step 2. **Seahorse:** rare, slow, near the bottom, gives health back.
- **Seabed food:** shrimp (flick away backwards), flatfish (hidden until disturbed), crabs as before. **Scenery:** snails, starfish. **Attackers:** urchins prick on touch; stargazers lie buried with only eyes and teeth showing, tremble, and snap upward.
- Warnings work without colour: outline, pulling back, shaking, opening the mouth, pale strokes. Prey are drawn about 30 % larger so their painting can be seen.
- All are in the designer (`?stage=painter`); `S` also shows the curled shrimp and open stargazer. New files: `Creatures.ts` (painting), `HuntSeabed.ts` (rules, no drawing).

**Tested:** `npm test` 162 pass (12 new in `seabed.test.mjs`: diving after a leap, fixed dens, eel warning / jab / dodge / reach / rest, food and scenery, shrimp, urchin, stargazer, sharks appear and give up, grouper step, seahorse healing, outlines of the new species). Headless Chrome at 1280x800: surface, mid-water and seabed, all creatures staged in their states, the old look, the designer; no page errors. Swimming along the seabed for 6 s: slowest frame 10.3 ms. The ending's zoom-out stayed at 94 fps or more (the old ocean drops to about 22 for a moment there).
**Not tested:** how the new predators feel to avoid, whether the mounds are too loud behind the fish, sounds, and the frame rate on the owner's screen.

**Known issues / open**
- **HUNT is far too fast.** A simple bot that swims straight at the nearest prey reaches the top step in 8–13 s, with or without the new dangers (the target for the stage is about 15 min). A person will be slower, but the food needed per step is clearly too low, and sharks and groupers hardly get time to matter. Not changed; needs a decision.
- The designer still shows the older leafy kelp; HUNT's ribbon kelp does not use the kelp seed. The coral seed is used.
- The painted planet in the ending is still the old smooth one.

### 2026-12-02 (19) — HUNT: speed, darker and simpler ocean, spacing on the seabed, smoother splash, slower evolution (branch `painter`)

**Owner requests:** slow evolution down; the game runs at about 17 fps on the owner's machine, aim for 100+; background slightly darker and simpler; creatures on the seabed easier to see, with everything else pushed into the background; no enemies on top of each other or on decorations; a small glitch right after falling back into the water.

**Speed (implemented, measured headless only)**
- Measured with Chrome's software renderer, which is the closest stand-in for a machine where drawing is slow. One HUNT frame took about 17 ms to draw at 1x before (the water's brush texture ~8 ms, surface reflections ~5 ms, screen-wide grain ~2.4 ms, vignette ~2 ms). Now about 7 ms for the ocean and 10 ms with a busy scene.
- Removed the brush-wash texture over the water, the screen-wide grain, and the painted mode's vignette. Merged the two reflection layers into one, drawn in wider strips. Bent fish use fewer slices when they are small on screen.
- **Automatic resolution (proposal):** when frames are being dropped, the canvas resolution drops in steps (85 %, 72 %, 60 %, 50 %) and climbs back when there is room. The fps label shows e.g. "60 fps · 72% res". Sharpness on very high-DPI screens is now capped at 2x. Files: `src/core/rendering/ResolutionGovernor.ts` (pure, tested), `Renderer.setResolutionScale`.
- Not known: the owner's real frame rate. If it is still low, Chrome may be drawing without the graphics card (check chrome://gpu, or Settings → System → use graphics acceleration).

**Look (my choices, proposals):** the water is darker. The painted mounds, kelp, grass and coral are darkened and less saturated so they sit behind the creatures, which keep their full colour. Coral is less dense.

**Spacing (implemented):** coral placement is now part of the rules (`Seabed.coralIn`), so the drawing and the rules agree. Creatures and crabs appear only where there is room, never on coral or a den. When they meet they are pushed apart; a walker turns round. Urchins and stargazers never move. Predators in open water are eased apart (a lunge is never pushed). Fewer things on the bottom: shrimp 6, snails 3, starfish 3, urchins 4, crabs 6.

**Splash glitch (implemented):** measured cause: on entering the water the fish lost 40 % of its speed at once, then sped up again within 0.1 s. It was also dragged along by the dip of its own splash ripple, and its paint trail restarted while the tail was still in the air. Now it keeps 85 % of its speed, only the regular waves keep it under (gently), and the trail starts 0.35 s after entry. The speed now changes smoothly (logged frame by frame).

**Evolution (implemented, numbers are proposals):** food per step 10/14/18/24 → 150/250/350/450; prey around the fish 70 → 45. The bot (swims straight at the nearest prey) now reaches the top step in 3.2–4.3 min (was 8–13 s); a person should take noticeably longer. Target for the stage is about 15 min.

**Tested:** `npm test` 170 pass (new: spacing rules, nothing on the seabed overlapping after 20 s of play, predators kept apart, the resolution steps, evolution takes a while). Headless screenshots of surface, mid-water and seabed; ending zoom-out at 100 fps; no page errors.
**Not tested:** the frame rate and feel on the owner's machine; whether the splash now looks smooth; real pacing with a person playing.

### 2026-12-02 (20) — HUNT darker, greyer and grittier; test of a painted ORIGIN (branch `painter`)

**Owner requests:** 70–90 fps now. Make HUNT's background a little darker, a little less saturated, more matte and gritty. Make a test of ORIGIN looking like HUNT, from the same references but leaning more on the second one (shiny, saturated blue enamel pours).

**HUNT (implemented; exact amounts are my choices)**
- Water darker and greyer. It is now a tall painted strip, baked once and repeated sideways, with uneven patches of darker and paler wash and coarse grit. It replaces the plain gradient, so it costs about the same to draw.
- New `grit` pass on every baked texture (sky, reflections, seabed chunks, coral): stronger grain plus loose dark and pale specks.
- Reflections, mounds, kelp, grass, coral and the far ridges are less saturated and a little darker. The kelp lost its glossy rib (now a faint matte one). Creatures and fish are unchanged, so they stand out more.
- Software-renderer timing about the same as before (busy seabed frame ~7.6 ms at 1x, vignette included in that figure). Headless Chrome with a GPU: 100 fps (the cap).

**ORIGIN painted test look (proposal, on by default; `P` switches back to the old look)** — new file `src/stages/origin/PaintedOrigin.ts`; rules untouched.
- Background: two baked tiles of poured enamel in saturated blues (cobalt, ultramarine, navy, sky) with glossy streaks and the round "cells" real paint pours make; a far layer pushed back into deep blue, and a sparse near layer with stronger parallax. Tiles are painted at exactly the pixel size they are shown, so drawing them is a plain copy.
- Player cells: cream skin on a thin dark rim, turquoise body slightly out of register, painted insides by level (lemon granules, orange mitochondria, pale blue vacuoles with gloss, cobalt folds, cream cilia), a plum nucleus with a cobalt (later pink) heart, and a wet highlight. Hungry cells turn grey as well as dimming, shrinking and shaking.
- Wakes: short tapering ribbons of poured paint behind each cell.
- Prey: soft pink blobs with a yellow yolk. Hunters: dark spiky paint with a hot streak that glows as they pulse, and a white eye with a red pupil looking where they go (like HUNT's predators, so danger reads from shape and the eye, not colour).
- Nutrients: glossy yellow or orange drops on a dark rim.
- Speed (software renderer, 1280x800, 11 cells, ~140 enemies): 3.8 ms per frame painted vs 5.0 ms for the old look. Re-painting the background tiles takes ~20 ms once, when the window size or automatic resolution changes.

**Tested:** `npm test` 170 pass. Headless screenshots: HUNT surface, mid-water and seabed; ORIGIN at the start, with a group of cells and enemies, at level 4, close-up at 2x, the old look, and the ending; no page errors.
**Not tested:** how either look feels to the owner; whether ORIGIN's background is too busy behind small cells while playing; ORIGIN on a high-DPI screen.

**Known issues / open**
- ORIGIN's ending (cells bursting into the fish) and the electrons, rings and tethers are still in the old style.
- The background does not zoom with the camera (same as the old look), so it does not take part in the ending's pull-out.

### 2026-12-02 (21) — ORIGIN test look made matte, like HUNT (branch `painter`)

**Owner decision:** ORIGIN should use the same procedural painter style as HUNT, so less glossy.

**Implemented**
- Removed every wet highlight (cells, vacuoles, nucleus, prey, hunters), the white streak in the cell wakes and the white dot on food (food now has a paler lemon dab).
- Cells, prey and hunters get the painter's grain laid over them, pinned to each shape so it moves with it. Shapes too small on screen to show grain skip it. Hungry cells get a little more grain.
- Background pours: the shiny streak is now a pale, dry, half-transparent one; colours a little less saturated; both tiles get the same grit as HUNT's baked textures.
- `grit` moved from `PaintedOcean.ts` to `Painter.ts` so both stages share it (HUNT unchanged).
- Speed fix: the background is now drawn in raw screen pixels. Before, it lost its fast copy whenever the automatic resolution dropped below 100 % (measured ~10 ms instead of ~0.4 ms in software mode).

**Tested:** `npm test` 170 pass. Headless screenshots of ORIGIN (group, level 4, close-up at 2x) and HUNT; no page errors; 100 fps (the cap) with a GPU. Software-mode timings were noisy this time (the old look alone measured 4.7–14 ms); the grain adds roughly 1–3 ms there.
**Not tested:** the look and frame rate on the owner's machine.

### 2026-12-02 (22) — Cell designer; ORIGIN's cells made by procedural generation as liquid blobs (branch `painter`)

**Owner requests:** a cell editor like the fish designer, with every cell designed by procedural generation; cells more blobby, not keeping one shape for the whole type, morphing like a blob of liquid.

**Implemented**
- `src/core/painting/CellDesign.ts` (pure, tested): a seed makes a species for each role (player, prey, hunter, food): colours (each layer forced to differ from the one under it), spots, skin thickness, how far the body sits out of register, nucleus size, number of parts and granules, hunters' spikes. Individuals vary colours slightly and each has its own moment in the liquid.
- **Liquid outlines:** the rim is a sum of 3–5 slow waves (mostly 2–3 bulges, one that lets the mass drip to one side). Each wave's size rises and falls and its position drifts, so a cell never settles into one shape. The body inside lags the skin by a fraction of a second (it sloshes); moving cells pull into a teardrop. The nucleus is its own small blob; parts drift around inside and change shape. Food drops and enemies are liquid too.
- The background's blues are a design as well (four colour families; number, width and lace of the pours).
- `src/stages/origin/CellSeeds.ts`: locked seeds (`player, prey, hunter, food, pours`), browser overrides, and a small library of species and individuals. ORIGIN draws from it.
- **Cell designer, `?stage=cells`** (`src/stages/painter/CellDesigner.ts`): the selected kind follows the mouse over the background; a row shows the player at levels 0–4 plus a hungry duplicate, or eight individuals of prey, hunters or food. Keys as in the fish designer: ←/→ kind, R new design, U undo, V new individuals, [ ] player level, L lock (save in the browser + copy the seeds to paste into `CellSeeds.ts`), X forget saved seeds.
- Level-4 cilia are now fine, curved, soft hairs, so they no longer look like a hunter's spikes.
- All of this is proposal except what the owner asked for (designer, procedural, blobby, morphing). The locked default seeds are placeholders for the owner to choose.

**Tested:** `npm test` 177 pass (7 new in `tests/cells.test.mjs`: same seed same design, layers differ, only hunters have spikes, individuals vary, the outline keeps changing over 30 s yet stays a sane blob and moves smoothly frame to frame, stretch along the heading, parts stay inside). Headless screenshots: designer for each kind, a rerolled player and background, the same cell 2.5 s apart (clearly different shape), ORIGIN in play; no page errors. Software-mode frame cost in ORIGIN with 11 cells at level 3 and ~60 enemies on screen: about 8 ms painted vs 5 ms for the old look (HUNT's busy scene is about 10 ms in the same test).
**Not tested:** how the liquid motion feels (speed and size of the morphing), and the frame rate on the owner's machine.

### 2026-12-02 (23) — Cells far more blobby; ORIGIN camera slightly closer (branch `painter`)

**Owner requests:** way more blobby; the camera very slightly closer.

**Implemented**
- Bigger, broader rim waves (most have 2–3 bulges; total swell 0.55–0.75 of the radius for the player and prey, 0.4–0.55 for hunters and food), and each wave stays at least half its size. Deep pinches flatten softly instead of cutting into the middle.
- **Pseudopods (my addition, proposal):** 1–3 per player or prey species (0–2 for hunters, 0–1 for food): bulges that push out of the rim, slide round it and pull back in, out about half the time.
- Spots, parts, granules and folds now follow the rim, so they move with the liquid and never poke out of a pinch.
- Camera: new `cameraCloser: 1.12` in `OriginConfig.ts` multiplies ORIGIN's zoom at every level (start, after reorganizing, after `R`). Handling feel on screen is unchanged (it is already scaled by the zoom).

**Tested:** `npm test` 177 pass (cell tests' bounds widened for the bigger swell: rim 0.42–2.4 of the radius). Headless time-lapse of one cell over 4.5 s (pear, bean, rounded shapes), the prey lineup, ORIGIN in play; zoom measured at 1.12 at the start and after `R`; no page errors.
**Not tested:** whether this much movement is pleasant or distracting in play; whether 1.12 is the closeness the owner meant.

### 2026-12-02 (24) — ORIGIN: third background layer, painted effects, camera effects, painted ending (branch `painter`)

**Owner requests:** a third background layer; more effects; camera effects; then continue with the phase.

**Implemented**
- **Third background layer:** a middle parallax layer (1600-unit tile, about 20 pours mixed toward the base colour, lacy edges, grit) between the far and near layers. Parallax 0.12 / 0.24 / 0.4.
- **Painted effects (proposals):** splashes are now painted teardrops in the colour of what made them (food, the cell's body, prey, red when hurt); rings are uneven painted strokes that thin and break up as they fade. The tethers to wandering cells, the ready ring and the orbiting "electrons" are painted too, so nothing in painted ORIGIN uses the old glow style.
- **Camera effects (proposals):** small zoom kick on dividing and a bigger one on reorganizing; shake (noise-based, fades out) when hurt, when a cell is eaten and on reorganizing; slight pull-out at full speed (up to 4.5 %); a slow "breathing" zoom while the group is ready to reorganize. These change only the view; handling feel is unchanged.
- **Painted ending (continuing Phase 2F):** the burst cells are painted blobs in the player's colours; the three background layers shrink toward the centre at different rates during the pull-out; the cells crossfade into HUNT's painted player fish (the same one HUNT uses) before the "HUNT" text.

**Tested:** `npm test` 177 pass. Headless screenshots: reorganize ring and splashes, hurt splash and shake, ending at 2.5 s, 6 s and 9 s (cells → painted fish); no page errors. Software rendering (no GPU), busy level-3 scene: about 11 ms painted vs about 5 ms old look on the quietest run; timings were very noisy.
**Not tested:** how the shake, kick and speed pull-out feel (strength may be too much or too little); whether the middle layer makes the background too busy; real-GPU frame rate; the ending's look and timing in motion. The ending's background tiles visibly repeat once they shrink far.

### 2026-12-02 (25) — ORIGIN fat-blob middle layer, lag-spike fix; HUNT sun and leap fixes (branch `painter`)

**Owner requests:** a middle background layer of fat blobs; fix small lag spikes in ORIGIN when attacked by predators; in HUNT, the sun in the background, and no black showing behind the waves when leaping out.

**Implemented**
- ORIGIN middle layer: 13 fat liquid blobs (lighter colours of the family, see-through, a soft shadow edge) instead of thin pours.
- **Lag spikes (cause found by measurement):** a slow frame (e.g. the red hurt flash, about 2 ms in software) made the automatic resolution step down, and every step repainted all three background tiles (40–70 ms in software). Tiles are now kept for the last 4 sizes per layer, so stepping down and back up is free after the first time.
- HUNT: the sun is drawn before the clouds (it was in front of them).
- HUNT: a leap's splash can pull the surface below the deepest normal wave. Two things then showed as a dark band above the water: the plain wave fill folded over its flat bottom edge, and the painted water strip's top edge. The fill now stops at the surface, and the strip is clipped to the water.

**Tested:** `npm test` 177 pass. Headless: tile repaint timing before and after (sizes already seen now cost a normal frame); ORIGIN screenshot of the new layer; HUNT with a forced deep dip in the surface (sky shows inside it, no band); no page errors.
**Not tested:** that these were the owner's exact spikes (first-time steps to a new size still repaint once); the sun's new order was not checked in a screenshot; real leaps by hand.

### 2026-12-02 (26) — HUNT sun visible again; ORIGIN middle layer more detailed; merged into main

**Owner requests:** the sun disappeared after entry 25; the middle background layer slightly more detailed, like the far one; then merge to `main`.

**Implemented**
- HUNT sky split into two baked tiles (bands, then clouds on a clear tile), so the order is sky → sun → clouds. Entry 25 had drawn the sun under the opaque sky tile.
- ORIGIN middle-layer blobs get the far layer's details: a pale patch toward the light, a darker fold, and on about half, a lace of round holes. Also fixed a missing `beginPath` that merged each blob's shadow and body shapes.
- `painter` merged into `main` (fast-forward, not pushed).

**Tested:** `npm test` 177 pass. Headless screenshots: HUNT sky with the camera held high (sun visible, clouds in front), ORIGIN in play; no page errors.
**Not tested:** by the owner in play.

### 2026-12-02 (27) — ORIGIN: balance bot check; CLAUDE.md brought up to date

**Owner request:** continue with the phase.

**Where Phase 2 stands:** every build step (2A–2F) is in, and ORIGIN is fully painted. The exit criteria need the owner's playtest of the whole loop; that is the remaining step.

**Bot check (scratchpad script, not kept in the repo):** a simple bot steers to the nearest food or edible prey, swerves away from hunters bigger than the main cell, and reorganizes once the group has N duplicates (N = 2, 4, 7, 10, 15; seeds 1–3; up to 30 minutes each). Result: hunters ate about 15 duplicates a minute; in 2 of 3 seeds the bot never filled the first meter (25 nutrients eaten by duplicates) in 30 minutes; seed 3 finished at N = 2 and 4 in about 12–13 minutes (8 and 12 reorganizations). With N ≥ 7 it never reorganized. The bot does nothing to protect its group, so this says level 0 *may* be very hard, not that it is. **No numbers were changed** (the enemy density was set by the owner).

**Docs:** CLAUDE.md section 6 rewritten to the current, owner-confirmed rules (it still described the old automatic first reorganize, ring cue and goal 400); next steps and the header updated; branch is now `main`.

**Tested:** `npm test` 177 pass (no code changes).

### 2026-12-02 (28) — HUNT: attribute upgrades (eat to choose) and nippers

**Owner playtest:** ORIGIN is good; Phase 2 signed off. Continue Phase 3 (attribute upgrades and enemy mechanics).

**Owner-confirmed rule:** eating gives points; once there are enough for an upgrade, the **next thing eaten decides what is upgraded**: schooling prey → speed, crab → defence, a small hostile fish → a stab attack that can hurt larger fish.

**Implemented (details and numbers are proposals)**
- Points = food value of whatever is eaten. First upgrade 30 points, each further one +15; at most 3 levels per attribute. If the thing eaten points at a maxed attribute, the upgrade keeps waiting. Upgrades are kept through a regression.
- **Speed** (sardine, striped, tang): +10 % per level as an extra push along the way the fish is already swimming, on top of the handling (the handling itself is unchanged).
- **Armour** (crab): every bite, jab, sting and nip does 20 % less per level.
- **Stab** (nipper): ramming a predator (hunter or shark) nose-first at over 55 % of top speed wounds it (wounds = stab level, a predator takes 3). A wounded predator flees for 4 s; one out of wounds dies and gives 12 food. A lunging predator cannot be stabbed (meeting its jaws head-on is still a bite).
- **Vitality (my addition):** grouper, seahorse and seabed creatures (shrimp, flatfish). Health returns 60 % faster per level and eating heals 60 % more.
- **Nippers (new enemy, owner's "hostile small fish"):** small, mean-faced fish in groups of 2–4 (painted with a predator's design, seed slot `nipper` in `?stage=painter`). They dart at the fish's body, nip (0.06 health), back off for 1.8 s, then come again. Facing them lets you eat them, which is what gives the stab upgrade.
- **No HUD:** marks on the fish: pale streaks off the tail when swimming (speed), dark plates along the back (armour), a pale nose spike that grows (stab), pulsing green dots on the flank (vitality). When an upgrade is ready, a ring of cream dabs circles the fish, with a soft two-note chime. Each upgrade gives a flash in its colour and a chord with its own pitch. Stabs give a sharp sound and red specks.

**Tested:** `npm test` 188 pass (11 new in `tests/upgrades.test.mjs`: points and readiness, eat-to-choose for each source, rising cost and cap, upgrades kept through regression, speed, armour, vitality, stab wounds/flee/kill, stab needs speed and fails against a lunge, nippers nip and back off). Headless screenshots at 1x and 2x with all upgrades and a nipper group; no page errors.
**Not tested:** feel and balance in play: whether 30/+15 points pace the upgrades well across a run, whether nippers are too annoying or too weak, whether the stab is easy enough to land, and whether the marks read at normal zoom (they are small; the ready ring was made bigger after the first screenshot).
**Open:** should the burst count toward a stab (it does, as long as the speed is high enough)? Should upgrades show their level more strongly? Do other seabed creatures (snail, starfish) deserve their own upgrade?

### 2026-12-02 (29) — HUNT: abilities from what you eat, kill abilities, swimming eel and stingray

**Owner requests:** a long thin eel that swims around and a stingray, both hostile. Upgrade sources: schooling prey = speed **and** the left-click burst; crab = a right-click **curl** that blocks incoming attacks; nipper = the nose ram, which should **kill anything** (in play it "didn't seem to do much"); seahorse = a passive **vitality** heal; grouper, flatfish, shrimp = plain **percentage** boosts, not abilities. With the nipper spike, killing a shark, predator, eel or stingray gives a **separate ability** for each.

**Implemented (which boost/ability is which, and all numbers, are proposals)**
- **Burst** is now learned with the first speed upgrade (no longer at evolution step 1); speed levels 2–3 make it stronger (+25 % each, was +15 % per step) and recharge faster. Kept through regression like every upgrade.
- **Curl (crab, right click):** curls into a C for 0.7 s (+0.25 s per level); every bite, jab, sting and nip is blocked (a predator that bites glances off and turns away). Recharges in 5 s (−0.8 s per level). Drawn as the fish bending into a C with its back plates outward and a pale shell glint; a click sound on blocking.
- **Spike (nipper):** ramming any hostile fish (hunter, shark, swimming eel, stingray) with the spike at over 30 % of top speed (−7 % per level) **kills it in one hit**, in any state, even mid-lunge. The spike reaches further each level. A kill gives 12 food.
- **Vitality (seahorse):** heals 0.025 health/s per level, always, plus faster normal recovery and eating heals more.
- **Plain boosts (up to 5 levels, no mark on the fish):** shrimp = swift (+4 % push each), grouper = tough (−8 % damage each), flatfish = growth (+10 % food toward evolving each).
- **Kill abilities** (spike kills only, up to 3 levels, one more per kill): shark → **jaws** (the mouth reaches and bites 35 % further per level; teeth at the mouth); predator → **menace** (all enemies notice the fish 20 % later per level; dark band along the back); eel → **shock** (anything that bites is stunned and flees for 4 s, bites 25 % weaker per level; little sparks); stingray → **barb** (anything whose jaws reach the back half of the fish is stung to death, and nippers die when they nip; a barb on the tail). A kill ability gets a longer, darker chord and a wider ring.
- **Swimming eel (new enemy, from step 1, one at a time):** 2.4–3× the fish's length, snakes along, stalks, coils briefly (0.35 s) and strikes fast and short (0.3 damage). Painted with the den eel's design.
- **Stingray (new enemy, from step 0, one at a time):** glides and flaps near the seabed (within 380 units), stalks, rears (0.5 s, with the predators' strike marks) and swoops (0.35 damage). New painted ray (`paintRay` in `Creatures.ts`): a dark spotted disc seen a little from above, raised eyes, a whip tail with a pale barb.
- Seabed food now tells the sim what was eaten (for shrimp/flatfish boosts).

**Tested:** `npm test` 197 pass. Burst tests rewritten for the speed unlock (and that the burst is kept through regression). New tests: every food source picks its upgrade, caps (abilities 3, boosts 5), swift/tough/growth/vitality effects, curl blocks and recharges, a predator glances off a curled fish, the spike kills all four enemy kinds and each teaches a different ability, it kills mid-lunge but needs speed, jaws and menace, shock, barb, eels and rays bite, rays stay near the seabed. Older HUNT tests switch the new enemies off. Headless screenshots at 2x: the curled fish, the ray, the swimming eel, a spike kill (rings and specks); no page errors.
**Not tested:** everything about feel and balance: whether the spike is now too strong, whether the curl window is long enough to use on reaction, whether eels and rays are fair, whether the kill abilities are noticeable in play, and whether the marks read at normal zoom.
**Open:** are these the right kill abilities (they are my picks)? Should kill abilities also be bought or levelled another way? The den eels and seabed attackers (stargazer, urchin) cannot be speared yet.

### 2026-12-02 (30) — HUNT spike hits per enemy, shark strikes back, more fish, colour variants; ORIGIN hurt hitch

**Owner requests:** the spike is too strong; hits should depend on the creature: predator 3, shark about 5. Sharks should be hard to kill without the curl or the burst, because a shark attacks right after you hit it. Eels slightly skinnier. Is there a 100 fps cap? The frame drop when ORIGIN hunters hurt you is still there. Double the fish population. Small creatures (shrimp, seahorses, crabs and so on) should come in several colour variations, not only the one chosen in the painter.

**Implemented**
- **Spike hits (owner: predator 3, shark 5; eel 2 and ray 2 are proposals):** each ram wounds once (an enemy cannot be hit again for 0.6 s). The last hit kills and teaches the kill ability as before. A wounded predator, eel or ray flees for 2.5 s (proposal). A wounded **shark** turns to face the fish and winds up a bite at once (0.15 s), so the player has to curl or burst away. A wound shows a small ring and specks; a kill shows the big ring and plays a thud. Numbers are in `HuntConfig.ts` (`stabHits`, `stabFlee`, `sharkCounterWindup`, `stabHitGap`).
- **Swimming eels are thinner:** drawn at 72 % thickness, with a thinner hit body.
- **Population doubled:** schooling prey 45 → 90, crabs 6 → 12, and seabed life doubled (shrimp 12, flatfish 6, snails 6, starfish 6, urchins 8, stargazers 4). Seahorses and groupers come from the prey count, so they double too.
- **Colour variants:** for seahorses and every seabed creature (crab, shrimp, flatfish, snail, starfish, urchin, stargazer), individual 0 and about a third of the others wear the painter's colours. The rest draw their own colours from the same colour lists. Shapes and the painter's choice do not change.
- **ORIGIN hurt hitch (three likely causes, all addressed):**
  - The screen shake is now a slow, small sway (it was a fast jitter, which can read as stutter).
  - The red hurt edge is painted once at quarter size and stretched (it was a full-screen gradient every frame).
  - When the automatic resolution changes, a background tile at the new size is painted between frames while the old tile is shown stretched (it was painted inside the frame).
- **100 fps:** there is no cap in the game. Frames come from the browser's `requestAnimationFrame`. A bare frame counter with no game code also counts 100 a second on this machine, even in headless Chrome. So the limit comes from the browser or the display refresh rate (check the monitor's Hz in Windows display settings and the browser's settings).

**Tested:** `npm test` 199 pass. New tests check the hits per kind (3/5/2/2), that one ram counts once, that a wounded predator flees, and that a wounded shark winds up and bites a fish that stays put. Kill-ability tests use one-hit settings. Headless at 2x:
- HUNT starts with about 100 prey, 12 crabs and 37 seabed creatures, at 100 fps.
- In ORIGIN, the worst frame render through a hunter hit was 6.9 ms, and the screenshot of the hurt edge looks right.
- No page errors.

**Not tested:** whether the hitch the owner sees is gone (it never showed in headless, so this needs the owner's machine). Also untested: shark fight feel and balance, whether doubled fish costs fps on the owner's machine, and how the colour variants look in play (no close-up screenshot of them yet).
**Open:** eel and ray hit counts; whether wounded enemies should show their wounds.

### 2026-12-02 (33) — FLOW: ORIGIN, a shareable endless test build (.exe)

**Owner request:** BREATHE gives very low fps on the owner's machine; leave it for now (branch `breathe-globe-spike`, entries 31–32). Make a version of the game that is only ORIGIN, endless (no transition into HUNT), as an .exe test build to share, without HUNT, BREATHE, the painter or the test modes.

**Implemented (on `main`)**
- **`src/editions/origin.ts`:** a second entry point with only ORIGIN.
  - **Endless:** `OriginStage.makeEndless()` sets the goal to infinity, so the ending never starts. The score at the bottom shows just the banked number.
  - **No developer tools:** no tuning panel, no stage keys, no test modes. G, M and P are off (`devKeys = false`); R still restarts.
  - Always uses the owner-tuned handling. F shows an fps counter, hidden at first.
- **ORIGIN loads HUNT's fish painter only when its ending starts** (a dynamic `import()`), so ORIGIN no longer needs any HUNT file to run. The full game's ending still forms the fish (checked).
- **`npm run build:origin`** (`scripts/build-origin.mjs`):
  - Compiles the game, then follows the edition's static imports and copies only those files (23) into `build/origin/`.
  - Fails if a HUNT, BREATHE, painter or sandbox file would be included.
  - Packs them into **`build/FLOW-ORIGIN.exe`** (about 100 MB, mostly the Node runtime) using Node's built-in single-executable support (`node --build-sea`, Node 25.5+). **No new dependency.**
  - `build/` is git-ignored.
- **The exe** (`scripts/origin-launcher.cjs`):
  - Serves the embedded files to this computer only (127.0.0.1, port 47613 or any free port).
  - Opens the game in a Microsoft Edge app window (no browser bars) when Edge is installed, else in the default browser.
  - Shows a small console window with instructions.
  - Quits by itself about a minute after the game window closes. The page checks in every 5 s and says goodbye when closed; if no page ever opens, it quits after 3 minutes.

**Tested:**
- `npm test` 200 pass, with a new test that an infinite goal never completes however much is banked.
- The exe built and ran (with `FLOW_NO_OPEN=1` so it did not open a window here). It serves the page, 404s HUNT files and paths outside the game, and headless Chrome played it with no page errors, no tuning panel and no debug handle.
- The full game's ORIGIN ending (key 2) still loads the painted fish.

**Not tested:**
- Double-clicking the exe on a normal desktop: the Edge app window, the console window, and quitting after the window closes. The self-quit timer was only partly observed.
- Running on another PC. Windows SmartScreen will probably warn because the exe is unsigned ("More info" → "Run anyway").
- Antivirus reactions.

**Proposal flagged:** the Edge app window, the console window and the auto-quit timings are my choices. An alternative with a real game window and no console is Electron, a large dependency that would need the owner's approval.

### 2026-12-02 (34) — The owner's chosen designs locked into the code

**Owner report:** the ORIGIN .exe showed the default cell and enemy designs, not the ones the owner had chosen.
**Cause:** the designers' Lock saved the chosen seeds only in the owner's browser storage (on `localhost:5173`). They had never been pasted into the code, and the exe runs at another address.
**Fix:** the owner's saved values are now the defaults in code:
- ORIGIN (`CellSeeds.ts`): player 790666917, hunter 203320781, food 284322732; prey and pours unchanged.
- HUNT (`PaintedFish.ts`): grouper 384871639.

The saved camera and handling settings already matched the code defaults. The exe was rebuilt.
**Tested:** `npm test` 200 pass. The built files contain the new seeds, and a headless screenshot of the exe shows the new player cell and food.
**Note:** after locking a design in a designer, its seeds should be pasted into the code (the designer copies them to the clipboard), or builds for other computers will not have them.

### 2026-12-02 (35) — ORIGIN: cursor lock, balance after reorganizing, mutations (branch `origin-mutations`)

**Owner requests:** stay on ORIGIN. Keep the cursor inside the window while playing. Fix the balance: good at the start, but after a reorganization duplicates come far too easily; grow less on reorganizing, add more enemies after reorganizing, slightly less food. And a new mechanic, mutations (owner brief; the confirmed rules are now in GAME_DESIGN.md, ORIGIN → Mutations).

**Implemented**
- **Cursor lock** (`MouseInput.lockPointer`, on for the game and the ORIGIN edition, off in the designers and sandbox). A click captures the mouse with the browser's pointer lock; the game keeps its own pointer inside the window; Esc releases it.
- **Balance** (all numbers are proposals):
  - **Cause found:** enemy targets were fixed counts while the camera zooms out after each reorganization (about 2.6x more area at level 1). Enemies only grow every second level, and the cell grew 1.8x at level 1.
  - `levelGrowth` 0.8 → 0.55.
  - Enemy targets are now scaled by the area shown: hunters ^0.85 and prey ^0.55 (`hunterAreaExponent`, `preyAreaExponent`). `hunterPerLevel` 1 → 4, and the caps were raised.
  - Food: `nutrientDensity` 5 → 4.3, `nutrientsPerLevel` 2 → 1.5, `preyBase` 100 → 88.
- **Mutations** (rules in `OriginSim`, numbers in `OriginConfig`, drawing in `PaintedOrigin`):
  - **Carriers** (enemy kind `carrier`, from level 1, only while the group has 4 or more duplicates, 1 at first and up to 3 later). Large (2.6x the largest enemy size), slow, never divide, never hunt. Each holds one random **healthy** gene.
    - Duplicates touching it take 1 hp a second each off its 14 hp, so more attackers kill it faster.
    - It wears down each attacker at 0.18 a second, healing 0.05 a second. One duplicate alone dies before the carrier does; six kill it in about 2.3 s.
    - The main cell only pushes it.
    - Killing it gives its gene to the duplicates still on it and unlocks the gene: a newly divided duplicate is born with an unlocked gene 35% of the time. Healthy genes also pass from parent to daughter; toxin does not.
  - **Toxic cells** (enemy kind `toxic`, from level 1, 3 + 1 a level, scaled by area like prey). They drift toward a healthy duplicate within 320 units, infect the first one they touch and are used up. The main cell just pops them.
  - **Traps:** still toxic puddles, from level 1, 2 + 1 a level. A duplicate that touches one is infected; the main cell is not affected.
  - **Infection** gives a random toxic gene and kills the duplicate after 45 s. It comes **only** from traps and toxic cells; hunters, giants and prey never infect.
  - **Genes:**
    - Healthy, per stack: swift +25% speed; hardy −30% hunger; spiked eats enemies closer to its own size (eat ratio −0.12) and a hunter that eats it shrinks to 65% and backs off; sticky starts wandering at +0.2 hunger and reattaches from 40% further.
    - Toxic, per stack (weaker): sluggish −12% speed; ravenous +18% hunger; restless wanders 0.1 hunger sooner; frail starves at 0.92 hunger.
    - Genes act on duplicates only, never the main cell.
    - **Reorganizing fixes every gene the group carried into the cell for good**: +1 stack per gene (not per cell), up to 3. Fixed genes act on every later duplicate.
    - Toxic genes cannot end the stage. Even fully stacked (3 fixed plus the one a duplicate carries), hunger is at most about 1.7x, speed at least about 0.5x, and a duplicate starves no earlier than 0.68 hunger. There are hard floors too. The main cell is never affected.
  - **Look** (proposals):
    - Carriers have a ring of slate armour plates that break off as their health drops, and a body in their gene's colour with the gene's mark in the middle.
    - Toxic cells, traps and infected duplicates share one sick look: murky moss-green, dark blotches, a ragged skin and a pulse that stutters. An infected duplicate gets murkier as the toxin runs out.
    - Gene marks are shape first, colour second: swift a whipping tail (sky), hardy a band (yellow), spiked short cream spines, sticky pink suckers. Duplicates show their own gene; the main cell shows its fixed genes.
  - **Sounds** (placeholders): infection, toxin death, popping a toxic cell, carrier killed.

**Tested**
- `npm test`: 213 pass, including 12 new mutation tests:
  - carrier damage scales with attackers;
  - a carrier wears down a lone attacker;
  - a carrier kill gives its gene and later duplicates can be born with it;
  - carriers only hold healthy genes;
  - carriers neither divide nor hunt;
  - infection only from traps and toxic cells, never from hunters, giants or prey;
  - the toxin kills over time;
  - genes persist through reorganization and cap at 3;
  - healthy genes are stronger than toxic ones;
  - toxic genes fully stacked never end the stage;
  - spiked;
  - carriers, toxic cells and traps appear only from the mutation level, and carriers only for a big enough group.
- Also a balance test: more hunters after reorganizing.
- **Headless Chrome:** a level-2 scene with every gene, two carriers, a toxic cell and a trap, then 4.5 s of play. No page errors, and things spawned by themselves (2 carriers, 7 toxic cells, 5 traps). Screenshots checked: the marks, sick look, trap and plates read at 2x pixel density. A carrier's mark was invisible on its own colour, so it is now drawn darker.

**Not tested / cannot be judged headless**
- Feel, pacing and balance: whether carriers are worth the fight, whether toxins are too punishing, and whether the balance change fixed "too easy after reorganizing".
- Readability at normal play size: the marks are small on small cells. Spiked cells' cream spines might be confused with hunters' black spikes.
- The cursor lock on a real desktop.
- Sounds.
- The ORIGIN .exe has not been rebuilt with these changes.

**Proposals flagged:** every number above; how toxic cells behave (drift toward duplicates, used up on infecting); traps as still puddles; the main cell popping toxic cells; carriers' look and spawn rules; gene marks; stacking (+1 per gene per reorganization, cap 3); mutant birth chance 35%; healthy genes passing to daughters.

**Open questions for the owner (one at a time):** the final mutation list and strengths; what traps should be and how toxic enemies behave; how carriers are introduced across cycles and how many.

**Change (owner, same day):** "change it so everything appears immediately". `mutationStartLevel` is now 0 and `carrierMinGroup` 0, so carriers, toxic cells and traps appear from the very start, even for a lone cell. Tests updated: 214 pass. Not playtested; a lone cell cannot hurt a carrier, since only duplicates damage it.

### 2026-12-02 (36) — ORIGIN: slower enemies, less dividing, traps lure duplicates, soft sounds, background music

**Owner request:** lower enemy top speed; enemies divide slightly less often; toxic traps draw duplicates toward them if you get too close; make every sound effect very soft, quieter and subtler; add background music you can switch on and off (simple, soft, microtonal).

**Implemented** (all numbers are proposals)
- **Enemy speed:**
  - New hard cap: `enemyMaxSpeed` 420 units/s.
  - `hunterChaseSpeed` 360 → 310, `preyFleeSpeed` 260 → 230.
  - `hunterSpeedRange` [0.7, 1.4] → [0.7, 1.25].
  - `enemySpeedPerLevel` 0.3 → 0.15.
- **Dividing:** `enemyDivideInterval` [5, 11] s → [6.5, 13.5] s.
- **Traps lure** (`trapLure` 200 units from the edge, `trapLean` 0.25, `trapLureRate` 1.2/s):
  - A healthy duplicate near a trap leans toward it, more the closer it is.
  - It may also break off and wander straight into the trap; the chance rises toward the edge, up to 1.2 times a second.
  - A lured duplicate is not brought back by being fed. The main cell coming close after 2.5 s still reattaches it.
  - Infected duplicates and the main cell are not lured.
- **Sound effects** (`AudioManager`, applies to every stage):
  - Every synthesized effect now goes through one bus at 30% volume with a soft low-pass at 1.6 kHz.
  - Square and sawtooth tones play as triangles.
  - Attacks are softer (45 ms instead of 20 ms).
- **Background music** (`src/core/audio/SoftMusic.ts`, a placeholder until the owner's music):
  - Made live in Web Audio. A slow drone of two or three soft sines that beat gently, plus sparse plucked notes wandering a quarter-tone scale (0, 150, 350, 500, 700, 850 and 1050 cents), through a low-pass and a soft echo.
  - Starts on the first click. **M** switches it on or off, and the choice is remembered; this works in the full game and in the ORIGIN edition.
  - The pointer marker (dev) moved from M to **K**.

**Tested**
- `npm test`: 217 pass. New tests cover the enemy top-speed cap at level 6, the slower division, and traps luring nearby duplicates (but not far-away ones, infected ones or the main cell) until infected. The test that pinned "hunters chase faster" (an earlier owner request) now pins the lower speed.
- **Headless Chrome:** audio unlocked on a click, music started, M switched it off and on again, a former sawtooth effect played. No page errors.

**Not tested:** how anything sounds (headless cannot hear): the music's mood, volume against the effects, and whether the effects are now soft enough. The feel of the slower enemies and the lure strength. The ORIGIN .exe has not been rebuilt.

### 2026-12-02 (37) — ORIGIN: procedural mutations, feeding on carriers, matching models, Y panel

**Owner request:**
- When you get close to a carrier, all your duplicates surround it and feed on it; moving quickly away calls them back.
- A carrier's health depends on its size.
- Mutations are procedural, with random bonuses and no fixed list. Carriers are made with the procedural cell generator, and the duplicates born with a carrier's mutation match it.
- A toxic version of the main cell's model. Carriers have a large model, a duplicate model and a toxic model, all in one colour style.
- A dev panel on **Y** listing the mutations you have and what they do, and the toxic genes and their debuffs.

**Implemented**
- **Mutations are procedural** (`src/stages/origin/Mutations.ts`, pure). A mutation is made from a seed, and the same seed always gives the same mutation.
  - **Healthy** (carriers only): 1–2 random bonuses from swim speed, less hunger, wanders later, reattach reach, growth from food, spikes, and less wear from carriers.
  - **Toxic** (traps and toxic cells only): 1 random debuff from slower, hungrier, wanders sooner, less growth, and starves sooner.
  - Healthy ranges are larger (owner rule); a test checks this.
  - The ranges are in `OriginConfig.mutationRanges` and are proposals.
  - The fixed four-and-four gene list is gone.
- **Looks** (`CellDesign`):
  - A new 'mutant' species role with a wide palette; each mutation seed is its own species.
  - `toxicCell(design)` makes the toxic version of any design: murky moss and grey paints, dark blotches and a ragged rim.
  - **Carrier:** a large cell of its species, fully complex inside, in a ring of armour plates that break away as it loses health.
  - **Mutant duplicates:** individuals of the same species.
  - **Infected duplicates:** the toxic version of what they looked like (the player's cell, or their mutation), with a stuttering pulse. Each cell remembers its look (`lookSeed`).
  - **Toxic enemy cells:** toxic versions of the player's own cell.
  - **The main cell:** small dabs in each fixed mutation's colour circle inside its rim.
  - The old fixed gene marks (tails, bands, spines, suckers) are removed.
- **Feeding on carriers:**
  - When the main cell comes within 140 units of a carrier's edge, every following duplicate spreads evenly round its rim, feeding on it (hunger −0.08/s) and wearing it down.
  - Moving away faster than 380 units/s, or further than 650 units, calls them back to the main cell.
  - Killing a carrier also adds its health to the reorganize meter.
  - Sounds for engaging and releasing (soft placeholders).
- **Carrier health from size:** 2.1 × (radius / base radius of its stage)², with sizes from 1.8 to 3.4: about 7 to 24 hp.
- **Y:** a developer panel on the left listing:
  - mutations fixed into the cell (with stacks and combined effects);
  - mutations won from carriers, with how many duplicates carry each;
  - toxic genes fixed into the cell;
  - infected duplicates and their time left;
  - the carrier being fed on (health and attackers).

  Y also works in the ORIGIN edition.

**Tested**
- `npm test`: 221 pass. The mutation tests were rewritten for procedural mutations:
  - damage scales with attackers;
  - a lone attacker dies;
  - health from size;
  - the kill gives that exact mutation, attackers then look like it, and new and daughter duplicates are born as it;
  - mutations are procedural (more than 150 different ones from 200 seeds; same seed, same mutation; at least 6 kinds of bonus);
  - carriers hold only healthy mutations, and those only help;
  - carriers neither divide nor hunt;
  - surround and feed on approach, a slow drift keeps them on it, fleeing fast releases them back to the main cell;
  - infection only from traps and toxic cells;
  - an infected mutant keeps its look;
  - the toxin kills;
  - mutations persist through reorganizing and stack to 3;
  - healthy stronger than toxic;
  - 12 fully stacked toxic mutations still never end the stage (floors);
  - spikes;
  - appear from the start;
  - gating still works when configured.
- **Headless Chrome** (2x pixel density):
  - two carriers of different mutations, mutant, infected and infected-mutant duplicates, a toxic cell, fixed genes, and the Y panel;
  - then steering to the big carrier: 9 duplicates surrounded it and fed (31.8 → 7.8 hp in about 3 s);
  - no page errors.

  In the screenshots, carriers, mutant duplicates and toxic versions share colours.

**Not tested / cannot be judged headless:** feel and balance of feeding (engage distance, flee speed), how readable mutant duplicates are at normal play size (small cells show mostly their body colour), whether the armour plates read (big lobed carriers hide much of the shell), and the sounds.

**Proposals flagged:** the stat list and ranges, 1–2 bonuses versus 1 debuff, the engage, flee and leash numbers, feeding hunger relief and the meter reward, the health formula, toxic enemies drawn as sick player cells, and the fixed-gene dabs on the main cell.

### 2026-12-02 (38) — ORIGIN: mutation bonuses per duplicate, permanent weaker buffs, owner's bonus list, size variety

**Owner request:**
- Killing a carrier changes none of your duplicates; it only gives a chance for future duplicates to be born as that mutation.
- A mutation's bonuses apply only to the duplicates carrying it.
- The bonus list: speed, less hunger, wanders later, longer reattach reach, more growth from food, spikes, takes less damage, avoids toxicity, an extra life on a cooldown.
- Duplicates vary a little more in size.
- Reorganizing with mutants gives every future duplicate a lesser version of their bonuses. More of the same mutation adds a little more, by less with each one.

**Implemented** (numbers are proposals)
- **Carrier kill:** it unlocks its mutation only. 35% of new duplicates (`mutantChance`) are born as one of the unlocked mutations. Attackers are unchanged.
- **Own bonuses act only on that duplicate.** This was already the case; a test now pins it.
- **New bonuses:**
  - **Avoids toxicity** (`immunity` 35–75%): a chance to resist each infection, then 3 s safe, and traps pull it less.
  - **Extra life** (recharging every 25–50 s): the next death is survived. Being eaten makes it slip out while the hunter backs off; carrier wear resets; starving resets hunger; the toxin cures it back to its old mutation.
  - **Takes less damage** now also slows the toxin, not just carrier wear.
- **Permanent buffs:** every mutant fused counts. A mutation's permanent strength is 0.35 × (1 + 0.5 + 0.25 + ...) over the copies fused: 35%, 53%, 61% and so on, never above 70% (`fixedStrength`, `fixedDecay`). It applies to every later duplicate, whatever it looks like. Toxic mutations fixed the same way are weaker debuffs. The old stack cap is gone.
- **Size variety:** duplicates are 0.8–1.2x the normal size (`duplicateSizeVariety` 0.2, from the cell's id).
- **Y panel:** shows each permanent buff with how many were fused and its strength, the mutant birth chance, and the new bonus descriptions.
- New soft effects for a saved life and a resisted infection.

**Tested**
- `npm test`: 225 pass. New or changed tests:
  - a kill changes no duplicate;
  - a bonus acts only on its carrier and is lost when it dies;
  - permanent buffs are weaker than the mutant's and diminish with copies, never reaching full strength;
  - healthy ranges are stronger than toxic ones, stat by stat;
  - immunity resists infections (about 60% over 200 seeded runs) and weakens the trap pull;
  - an extra life saves once and then must recharge;
  - duplicates vary in size.
- **Headless Chrome:** the Y panel with permanent and unlocked mutations, size variety visible, feeding on a carrier. No page errors.

**Not tested:** feel and balance (birth chance, permanent strength, extra-life timing) and readability at play size.

### 2026-12-02 (39) — ORIGIN: more bonuses and debuffs, toxin spreads, caps, no stacking, 50 duplicates

**Owner request:**
- New bonuses: slowly removes toxic duplicates; slows down oncoming enemies.
- Toxic duplicates slowly spread toxicity to healthy ones.
- Duplicate cap 50.
- Caps on all bonuses.
- Genes don't stack: reorganizing with one copy or two gives the same permanent buff.
- New toxic debuffs: quicker spread to healthy duplicates; pulls toward toxicity and enemies; a freeze that rarely stops the duplicate in place for a couple of seconds.

**Implemented** (all numbers are proposals)
- **Cleanse** (healthy, cures one in about 10–25 s): infected duplicates within 200 units are cured back to what they were. I read "slowly removes toxic duplicates" as curing them, not killing them; the owner should confirm.
- **Slow** (healthy, 15–35%): enemies within 220 units move that much slower (the strongest nearby slower counts).
- **Toxin spreads:** an infected duplicate touching a healthy one (within 1.4x their radii) passes its own toxin at 12% a second. Immunity can resist it. This changes an earlier rule ("infection only from traps and toxic enemies") at the owner's request.
- **Toxic debuffs:**
  - **contagion** (+50–150% spread rate);
  - **attraction** (15–35%): its place in the group is pulled toward the nearest trap, toxic cell or hunter within 280 units;
  - **freeze** (about every 20–50 s): frozen completely for 2.5 s.
- **Caps** on the total of every effect on a duplicate (`EFFECT_LIMITS` in Mutations.ts), for example speed −40% to +60%, less damage up to 70%, resist infections up to 85%, slow up to 50%. The older floors (hunger, speed, growth, starving point) also still hold.
- **No stacking:** a mutation fixed by reorganizing gives 35% of its strength to every later duplicate, the same however many copies were fused or how often. Different mutations still add up, within the caps.
- **maxCells** 22 → 51 (50 duplicates).
- The Y panel and descriptions cover the new effects. Soft effects for a cure and a freeze.

**Tested**
- `npm test`: 233 pass. New tests:
  - spreading (within a minute when touching, not instantly, the same toxin, nothing at a distance);
  - contagion speeds spreading;
  - cleanse cures back to the old mutation;
  - slow holds a chasing hunter back;
  - freeze stops movement and happens now and then;
  - attraction pulls toward a hunter;
  - every effect stays within its cap however many mutations add up;
  - no stacking;
  - the 50-duplicate cap.
- **Headless Chrome** with 40 duplicates (cleansers, slowers, toxic ones with freeze, contagion and attraction): about 88 fps, no page errors; spreading and curing happened in play.

**Not tested:** feel and balance (spread rate against cure rate, freeze annoyance), performance with 50 duplicates on the owner's machine, readability.

**Follow-up (owner, same day):**
- **Confirmed:** cleanse **cures** toxic duplicates (as built).
- **Carriers spawn slightly more:** `carrierSpawnInterval` 12 → 9 s, and `carrierPerLevel` 0.5 → 0.75, so up to 3 at once comes sooner. Proposals.
- `npm test` passes.

## 40. ORIGIN: carriers by density, two kinds of hunter (2026-12-02)

**Owner requests:** carriers shouldn't wait on a timer, just be common around the map so you find them by moving; split predators into small chasers that rarely duplicate and large very slow ones that duplicate much more, same look.

**Implemented**
- **Carriers:** spawn timer removed (`carrierSpawnInterval` gone). The area around the player is kept at the target count straight away and refills as you travel. `carrierBase` 1 → 3, `carrierMax` 3 → 6 (+0.75 per level). Numbers are proposals.
- **Hunters** get a `breeder` flag (35% of new hunters; `breederChance`). They look the same.
  - **Chasers:** size ×0.75. They chase as before, but their timer divides ×4 less often, and they divide after 5 meals instead of 2.
  - **Breeders:** size ×1.6, speed ×0.4, and their timer divides ×0.4 as long (much more often). They still divide after 2 meals.
  - A divided half keeps its parent's kind.
  - Giants are always breeders (proposal).
  - All multipliers are in `OriginConfig` and are proposals.

**Tested:** `npm test`, 235 pass. That includes 2 new tests (two hunter kinds; carriers fill without a timer), plus the eat-and-divide test now using a breeder. **Not tested:** feel, density and balance in play. Owner playtest needed.

## 41. ORIGIN: carrier kill gives a mutant, unlock by reorganizing, growth and erosion (2026-12-02)

**Owner rules (confirmed):**
- Killing a carrier gives **one mutant duplicate**. Only that duplicate and its daughters can pass the mutation on; if they all die, it's lost.
- The main cell can birth that mutant (the 35% chance) only after a reorganize fuses it.
- Toxin spreads slightly slower.
- New toxic debuff: very slowly removes a permanent buff.
- New healthy buff: future duplicates are slightly bigger.

**Implemented (numbers are proposals):**
- The carrier kill spawns the mutant at the carrier's spot, if there's room under the cap. `unlocked` is now filled in `finishFuse` from the healthy mutations it fuses. Plain duplicates never birth unlocked mutants.
- `spreadRate` 0.12 → 0.08.
- **`erosion`** (toxic, 1/90–1/45 a second, cap 1/30): an infected duplicate now and then removes one fused copy of a random healthy gene. When a gene's copies reach 0, the gene and its unlock are gone. It shows a shrinking dull ring.
- **`growth`** (healthy, +5–12%, cap 25%): newborn duplicates' size × (1 + growth). The growth comes from fixed genes (weaker) plus a mutant parent's own.
- Y panel: "Fused by reorganizing (the main cell may birth them)".

**Tested:** `npm test`, 237 pass. One test was rewritten for the new kill rule and 2 were added (only the main cell births unlocked mutants; growth and erosion). **Not tested:** play feel.

## 42. ORIGIN: Y panel, purify buff, lag fix (2026-12-02)

**Owner requests:**
- Show current mutant duplicates in Y even before reorganizing.
- The Y panel looked fuzzy.
- Add a buff that slowly removes permanent toxic debuffs.
- It lagged with many duplicates.

**Implemented:**
- **Y panel:**
  - It now has a "Mutant duplicates alive now" section, grouped by mutation with counts.
  - The panel is an HTML overlay, not canvas text, and refreshes every 10 frames. The fuzziness came from the automatic resolution governor lowering the canvas resolution.
- **`purify`** (healthy, 1/90–1/45 a second, cap 1/30; proposal): a mutant duplicate with it now and then removes one fused copy of a toxic permanent gene. It shows a pale ring.
- **Lag:** `effects()` rebuilt and capped every total on each call, and enemy contacts asked for it per enemy × duplicate pair. It is now cached per cell per step and invalidated when mutations or genes change.
  - Measured in Node (rules only, 51 cells): 3.9 ms → 0.43 ms a step with ~250 enemies.
  - Measured in the browser pane: 50 duplicates, 126 enemies, about 2.6 ms render and 0.6 ms update.

**Tested:**
- `npm test`: 237 pass.
- The Y panel was checked in the browser and is crisp, with mutants listed.

**Not tested:**
- Whether the lag the owner saw is fully gone on their machine.
- Rendering cost is likely now the larger part.

## 43. ORIGIN: antidote carriers, boss, smaller duplicates, carrier health look, mutation icons (2026-12-02)

**Owner requests (confirmed):**
- Shorter purify cooldown.
- An antidote mutant that, when killed, splits into hostile smaller cells. Killing them all removes all toxic duplicates and one permanent toxic debuff.
- Duplicates smaller than you.
- Carrier health visibly going down.
- A boss at 5000 points that hunts you, kills everything in its way (gaining small health), then orbits you and duplicates; the duplicates attack you.
- A key to skip to the boss.
- An icon for every buff and debuff on the left, transparent. Y cycles: nothing → icons → icons + panel.

**Implemented (numbers and looks are proposals):**
- **Purify:** 1/40–1/20 a second (was 1/90–1/45), cap 1/15.
- **Antidote carriers:**
  - 20% of carriers (`antidoteChance`), with pale gold plates and a fixed species look.
  - Killed, one bursts into 5 shards at 0.8× your size. They chase your nearest cell, hurt the main cell on touch, eat small duplicates, and never divide.
  - Eating all of them cures every toxic duplicate and removes one copy of a fused toxic gene.
  - A shard the boss kills loses the cure.
  - An antidote kill gives no mutant.
- **Smaller duplicates:** `duplicateScale` 0.75. This is a real size change, not just drawing, so duplicates also eat and get eaten as smaller cells.
- **Carrier health:**
  - The body shrinks to 65% and fades grey as it's worn down, and plates break off.
  - A bright band around it shortens with the health left.
- **Boss (`bossPoints` 5000):**
  - Size 9× the base enemy size, at the largest stage.
  - Hunts the main cell at 230.
  - Kills every enemy and duplicate it touches (not its minions) for +1 hp each, growing 1% each, up to 1.5×. Touching the main cell hurts like a hunter.
  - Within reach it orbits 260 units from your edge. If you get far away (2.2× the orbit distance), it hunts again.
  - While orbiting it buds a minion every 2.5 s, up to 10. Minions are your size, chase the main cell, hurt on touch, eat duplicates, and never divide.
  - It appears once per run. It has hp (100+) but **nothing can damage it yet**.
- **B** spawns the boss now and banks up to 5000 (works in the ORIGIN edition too).
- **Icons:**
  - An HTML column on the left at 55% opacity: one placeholder symbol per active effect (fused genes, living mutants, infected), with a count of sources.
  - Debuffs are murky with a dashed rim, so they don't rely on colour alone. Hovering is not possible (pointer lock), so the stat name is only a tooltip.

**Tested:**
- `npm test`: 240 pass, with 3 new tests (antidote burst and cure, boss spawn/kill/orbit/minions, smaller duplicates).
- The browser pane showed icons, the antidote carrier with its health band, and the boss. It found the player, orbited, and budded 5 minions in 8 s.

**Not tested:**
- Feel, difficulty or how the boss looks in play.

**Open questions:**
- Can the boss be beaten, and how?
- What happens after it?

## 44. ORIGIN: boss revised (shrinks when it buds, stomps, follows you), carrier band removed (2026-12-02)

**Owner requests (confirmed):**
- Every time the boss duplicates it gets smaller, so eventually you can absorb or kill it.
- It starts a little bigger.
- It stomps as it gets closer and moves somewhat slowly.
- Once it finds you it orbits some distance away but follows your movement, so you can't run away.
- It duplicates when it eats and every time you kill all of its duplicates (no timer).
- Remove the HUD when killing things and just show the withering. I read this as the health band around carriers from entry 43.

**Implemented (numbers are proposals):**
- **Size and speed:** `bossSize` 9 → 11, `bossSpeed` 230 → 170.
- **Stomping:** while hunting it moves in lurches, 0.8 a second, with speed dipping to 15% between them. Each lurch sends a `stomp` event, and its screen shake and thud grow louder as it nears you.
- **Orbit:** it adds your velocity to its orbit, with a tighter blend. It goes back to hunting only beyond 3× the orbit distance. Node check: you run at 900 units/s for 6 s, and it stays orbiting 385–489 units away.
- **Budding:**
  - The timer is gone. It buds when it eats something, and when all its minions are dead.
  - At most one bud per 1.2 s, up to 10 minions.
  - Each bud shrinks it to 92%. Eating still grows it 1% per kill, up to 1.5×.
- **Minions:** 0.85× your size (was 1×), so you can eat them.
- **Defeat:** once you're big enough to eat it (the usual eat ratio) and touch it, you absorb it (`bossDefeated`: flash, burst, chord). Its remaining minions become ordinary hunters. Nothing happens after that yet (open).
- **Carrier health band removed.** Carriers still shrink, grey out and lose plates as they're worn down.

**Tested:**
- `npm test`: 240 pass. The boss test was rewritten: bud on eat and shrink, bud after minions cleared, orbit, absorb.
- The browser pane showed the boss stomping in from 900 units, orbiting, and budding.

**Not tested:**
- Stomp feel, sound and difficulty, and how long the fight takes.

## 45. ORIGIN: Tab labels the mutation icons (2026-12-02)

**Owner request:** holding Tab shows each effect beside its icon, but only while the icons are open.

**Implemented:**
- While Tab is held (and the Y icons are shown), each icon gets a line of text beside it. It describes the strongest source of that effect (fused genes at their weaker strength), plus "(n sources)".
- Tab's default focus-switching is suppressed.
- Leaving the window releases the hold.
- The full panel moves right while the labels show.

**Tested:**
- `npm test`: 240 pass.
- Browser pane: Tab held with the icons open shows the labels.

**Not tested:**
- Tab together with pointer lock in the exe.

## 46. ORIGIN: boss circles at the screen edge and keeps up; danger-ahead cue (2026-12-02)

**Owner requests (confirmed):**
- The boss is even bigger.
- It finds you as soon as it is on your screen.
- It orbits at the edge of the screen, fully circling you slowly.
- If you move slowly it drifts after you; if you go fast it speeds up. It is never fixed on screen and always trying to keep up, faster the faster you go. It should look natural.
- An effect when moving at full speed, in case danger is coming that you can't see well.

**Implemented (numbers and look are proposals):**
- **Size:** `bossSize` 11 → 16.
- **Finding you:** it switches to orbiting as soon as any of it is on screen. The sim now knows the screen's half width and height (`viewHalfW/H`). It loses you beyond 3.2× the orbit, then hunts again.
- **Orbit:**
  - The radius is the screen's shorter half side (its centre on the edge), breathing ±11%.
  - Its target point runs round you at about 70 units/s, from wherever it is now, with a varying lead.
  - It's steered toward that point (gain 1.4/s) plus 85% of your velocity fed forward (`bossFollowCarry`), so it trails you.
  - Its speed is capped at 90 + 1.15× your speed, with a soft turning blend (2.2/s).
- **Node check** (1600×900 screen):

  | You | Result |
  |---|---|
  | Standing | Circles slowly, about 90° in 20 s |
  | 150/s | Stays 412–466 away |
  | 900/s for 8 s | Still orbiting, trailing 477–699 away, at 890/s |
  | Stop again | Settles back to 318–480 and circles |

  Before the velocity feed-forward it lost you at 900/s.
- **Danger ahead:**
  - When your speed is above about 45% of the top, a dark red throbbing glow appears on the screen edge toward threats just off screen and ahead of you: within 2.2 screen half-diagonals and roughly in your heading.
  - Threats are the boss, minions, shards, toxic cells, and hunters big enough to eat a duplicate.
  - It's stronger the faster you go, the nearer the threat is, and for the boss and anything that can eat you. Strength shows in size, opacity and pulse, not colour alone.
  - At most 5 glows.

**Tested:**
- `npm test`: 240 pass.
- The Node orbit runs above.
- Browser pane: the glow showed on the right edge with full speed faked toward an off-screen boss. Faking it by swapping the handling object crashed the page once; that was the test hack, not the game.

**Not tested:**
- Whether the orbit looks natural in play, and whether the glow reads well or feels too much.

## 47. ORIGIN: boss circles fully, no spinning; subtler danger cue (2026-12-02)

**Owner feedback:**
- The danger cue should be much more subtle, and appear only at full speed near the screen's edge.
- The boss doesn't fully circle you and randomly spins in circles on the spot.

**Fixes:**
- **Orbit:** the boss's movement is now an explicit steady sideways speed round you (120, varying ±15%), plus a pull toward the circle and 85% of your velocity.
  - Before, it chased a point just ahead of its own angle, which stalled and never completed circles.
  - Node check: standing still it turns 238° in 20 s (a full circle in about 30 s). At 900/s it still keeps up (338–545 away).
- **Spinning:** the boss was drawn facing its raw velocity, which flickers when it is slow. It now turns its body slowly toward its motion, and barely at all when slow.
- **Danger cue:**
  - Only at 90%+ of top speed.
  - Only for threats within 0.6 of a half-screen beyond the edge.
  - Peak opacity 0.28 (was 0.85), 0.32 of the screen size (was 0.55), slower and softer throb.

**Tested:** `npm test`, 240 pass, and the Node orbit runs. **Not tested:** the look in play (owner).

## 48. ORIGIN: boss drawn in front; collision warnings replace the edge glow (2026-12-02)

**Owner feedback:**
- The boss should be in the foreground.
- The danger glow didn't work well. It's meant for racing at full speed, when you can't see what you're running into, so it should give quick warnings when you're about to hit something.

**Implemented:**
- **Boss in front:** it is drawn last in the world, over cells, effects and everything else. Minions and shards are drawn with the other enemies, through the new `drawSpecial`.
- **Collision warnings** (proposal) replace the edge glow:
  - Above 85% of top speed, any threat on a collision course within the next 0.9 s gives a quick flash. A collision course means the closest approach of the two current courses comes within its radius + 2.5× yours.
  - Threats are the boss, minions, shards, toxic cells, and hunters that can eat a duplicate.
  - The flash is a short bright flickering arc on the side of your cell facing the threat, plus a small red arrow-mark at the threat, kept just inside the screen.
  - It's brighter the sooner the hit, and fades in about 0.3 s once the danger passes.

**Tested:**
- `npm test`: 240 pass.
- Browser pane with full speed faked: the boss covers the cells; warnings fired for a hunter ahead (arc visible on your cell).

**Not tested:**
- Whether the warning reads in time in real play.

## 49. ORIGIN: varied, larger boss minions; earlier, wider warnings (2026-12-02)

**Owner request:** minions of different sizes and larger in general; warnings earlier and slightly wider.

**Implemented (proposals):**
- `bossMinionSize` is now a range, 0.7–1.6× your size per minion (was 0.85), slightly biased large.
  - **Catch:** you can only eat minions below about 0.87× your size. Bigger ones can't be killed yet, and "kill all its minions" is one of the boss's bud triggers, so they can stall that route (eating still makes it bud).
- Warnings look 1.6 s ahead (was 0.9) and count anything passing within its radius + 4× yours (was 2.5×).

**Tested:** `npm test`, 240 pass. **Not tested:** play.

## 50. ORIGIN: duplicates swarm boss minions (2026-12-02)

**Owner (confirmed):**
- Duplicates swarm boss minions to kill them, and minions can kill duplicates.
- This applies to boss minions only; normal hunters keep the plain size rule (agreed in conversation).

**Implemented (numbers are proposals):**
- Following duplicates within 320 units of a minion take places round its rim (`swarmSlot`).
- **Minion health:** 2.5 × (its radius / yours)².
- **Duplicates on a minion:** each takes `carrierDamage` (1) a second off it.
- **The minion:** it wears down the duplicates on it at 0.3 a second (armour reduces this; an extra life can save one), and still eats small ones by size.
- Killed minions count toward "all minions killed" (the boss buds).

**Tested:** `npm test`, 241 pass. The new test: a 1.5× minion is swarmed to death and wears down the duplicates; the swarm slot sits on its rim. **Not tested:** play.

## 51. Visual spike: GPU post-processing over ORIGIN (2026-12-03, branch `pixi-origin`)

**Owner request:** a major visual upgrade; the game looks like a Flash game. Agreed direction (discussion 2026-12-03): PixiJS is the renderer to aim for (2D WebGL, shaders, filters, meshes; a sphere shader can likely cover the Earth globe, so one renderer for the whole game). Step 1 = keep the Canvas 2D drawing and add a post-processing stack on top, on ORIGIN; step 2 (later) = move drawing natively into Pixi with real brush/paper textures. **Owner approved:** adding `pixi.js` and using real texture files (CC0 or self-made) as raw materials. Branch made from `main`.

**Deviation (by necessity):** this session could not download packages, so step 1 uses a small plain-WebGL layer of its own instead of Pixi. No dependency was added. The shaders are ordinary GLSL and move into Pixi filters in step 2 unchanged. `pixi.js` is still the plan for step 2 (install it on the owner's machine).

**Implemented (all looks and numbers are proposals)**
- `src/core/rendering/PostFX.ts`: every frame the finished 2D canvas is uploaded to a WebGL canvas laid over it (the 2D canvas stays in the page, invisible, so mouse input is unchanged) and processed: water wobble (slow refraction), lens colour fringe toward the rim, bloom (bright pass at quarter size, two blur rounds), ink / wet edges (pigment pools darker and richer where shapes meet; fine grain is ignored), colour grade (lift, gain, gamma, saturation, contrast around a low pivot so dark scenes are not darkened, split toning), paper texture (a tiling 512² texture made once, shifting a few times a second like a hand-drawn boil), eyepiece vignette and fine grain. Falls back to the old look if WebGL is missing.
- `src/core/rendering/LookConfig.ts`: every number, three presets to compare: **Ink & wash** (watercolour and ink under a microscope), **Lit specimen** (warm back-lit slide, strong eyepiece), **Deep gloss** (saturated, shiny, poppy). `PAPER_FILE` lets a real scanned paper (512×512 greyscale) replace the generated one.
- `src/ui/LookPanel.ts`: **L** opens the look panel (preset buttons, a switch and a strength slider per effect, Copy values); settings are saved in the browser. **V** switches between the new and the old look. Applies to ORIGIN only; HUNT and the test modes are untouched. The ORIGIN `.exe` edition is not changed yet.

**Tested:** `npm test`, 244 pass (3 new in `look.test.mjs`: presets stay inside slider ranges; a switched-off effect gets strength 0; tuning never changes a preset). Headless Chromium (1280×800, software WebGL): screenshots of the old look, each preset and each effect alone; L panel, preset click (saved), V on/off, switching to HUNT (look off there) and back; no console errors. First pass made everything darker (ink effect caught the art's grain; contrast darkened the dark scene; Lit specimen's vignette was a tunnel): fixed with an edge threshold, a low contrast pivot and gentler vignettes.
**Not tested / known:** how it looks on your screen and whether it is the right direction; **performance on a real GPU**: in my software-GPU browser the frame rate fell from 60 to about 25 and the automatic resolution dropped to 72–85 %, and the processing measured about 4 ms a frame. A real graphics card should be far faster, but uploading the full canvas every frame is the main cost on sharp (DPR 2) screens; please check the fps counter. Chromatic fringe on bubbles near the rim may be distracting. The paper is generated, not a real scan.
**Next:** owner picks a preset (or tunes one) and reports fps; then step 2: install `pixi.js`, move ORIGIN's drawing into Pixi one element at a time (background layers first), with real brush/paper textures.

---

## 52. ORIGIN drawn on the GPU, build step 1: liquid cells (2026-12-03, branch `pixi-origin`)

**Owner request:** visual upgrade step 2: move ORIGIN's drawing onto the GPU so cells look like liquid, painted droplets; the rules, numbers, handling, audio and existing tests stay as they are. Five build steps, with screenshots to the owner after each: (1) metaball cells, (2) cell surface, (3) living background, (4) brush stamping, (5) settings in the cell designer. This entry is step 1 only.
**Owner decision:** duplicates that touch join by **short sticky bridges**: a small wet neck that stretches and snaps. Each cell keeps its own body, rim and nucleus, so the group stays countable. Only a reorganization melts them into one.

**Implemented (every look and number is a proposal)**
- `pixi.js` ^8.23 is the project's first runtime dependency (owner-approved). No bundler: `index.html` has an import map to its ready-made module, which `scripts/serve.mjs` serves and the `.exe` packs.
- `src/stages/origin/liquid/`: `LiquidConfig.ts` (all numbers), `LiquidMotion.ts` (bridges, births, melting; pure), `LiquidPack.ts` (bodies to a table for the shaders; pure), `LiquidShaders.ts`, `LiquidLayer.ts`. Every cell adds a soft field into a float buffer, one channel per group (player, prey with carriers and toxic cells, hunters, boss with minions and shards); the surface is where the sum is 1. Different groups never flow together.
- Dividing is a pinch. Enemies slide out of their parent and hang on by a neck. In a reorganization the group melts together, the main cell drinks it in, swells and settles. The rules' positions are only read, never changed.
- Hunters' thorns grow out of the skin instead of being stuck on; dark paint pools round each cell.
- `OriginView.ts` draws the frame (2D canvas below, liquid cells, 2D canvas on top, filters). Step 1's post-processing moved into Pixi filters (`LookFilters.ts` replaces `PostFX.ts`); the L panel, V and presets are unchanged.
- **P** cycles liquid (default) -> painted Canvas -> old. Without WebGL 2 or float buffers the painted look is used. The ORIGIN `.exe` now has the liquid cells and the post-processing too.

**Tested**
- `npm test`: 253 pass (9 new in `liquid.test.mjs`: field and threshold, neck width, join / stretch / snap, bridge limit, births, melting, the table, overfull screens).
- Headless Chrome on the owner's graphics card (RTX 5060 Ti): no page or GL errors; P, V, L, R, Y, keys 1–3, ORIGIN <-> HUNT fades, the start of the ending, window resize.
- Speed, 51 cells + boss + about 150 enemies at 1920×1080, rules paused to keep the crowd, frame limit off: liquid about 730 fps, with post-processing 690, against about 200 for the painted Canvas cells with post-processing. At DPR 2 (3840×2160): 367 / 324 / 191. With the rules running and the limit on: steady 100 fps (the screen's rate).
- Automatic resolution: 25 ms of extra work per frame lowered it to 60 %; it climbed back once that stopped, and the GPU picture followed the canvas size.
- `npm run build:origin` works; the packaged game loads Pixi and draws with it.

**Not tested:** feel, motion and the final look (owner playtest); any other graphics card; sound; the packaged window itself (its page was checked in headless Chrome).

**Honest comparison:** the gain is in contact and motion (necks, pinching, melting). Cells standing apart look much like the painted Canvas ones, only softer and less sticker-like; the boss is still flat and a little blurry inside. That is step 2's job. `Documents/references/` **does not exist** in the repository, so the comparison with the references could not be made.

**Known:** food, traps, carrier plates, wakes, tethers, rings and the ending are still Canvas 2D. The lens colour fringe (step 1's setting) splits small food near the screen rim into red and green; the L panel can turn it down.
**Next:** owner looks at step 1; then step 2, the cell surface.

### 52a. Fix: the picture zoomed in by itself (2026-12-03, owner report)

**Cause:** not the camera. When the automatic resolution changed (or the window was resized), Pixi kept drawing the finished picture at its old size, so it appeared enlarged from the top left corner until the resolution returned to full. It happened with post-processing on or off. Entry 52's resolution check compared canvas sizes only and missed it.
**Fixed:** the picture's texture in `OriginView.ts` is marked `dynamic`, so the sprites showing it follow its size.
**Tested:** headless screenshots at 100, 85, 72, 60 and 50 % and back to 100 %, plus 60 % without post-processing: wrong before, same framing after. `npm test` passes.
**Not tested:** on the owner's screen; why the frame rate there dips enough to lower the resolution.

---

## 53. ORIGIN 0.2: controls and group behaviour (2026-12-03, branch `origin-0.2-controls`)

**Owner request:** start ORIGIN_ROADMAP.md (v1.1) with its first milestone, and decide whether to finish the GPU visual upgrade now or at milestone 6 (0.7).
**Decision (mine, owner may overrule):** wait. The roadmap already places the visual upgrade after mutations and zones so their looks are only built once, and this milestone barely touches drawing. `pixi-origin` is paused as it is; the roadmap (v1.2) records what is there and the plan.
**Branch:** `origin-0.2-controls`, made from `origin-roadmap` (= `main` + the roadmap).

**Implemented (rules owner-decided; every number a proposal, in `OriginConfig.ts`)**
- **Hold to reorganize:** holding left click for `holdTime` 0.6 s fuses a ready group. As it charges, the group draws in (`holdDrawIn` 45%) and the electrons tighten and spin faster. Before the group is ready, a hold only charges to `holdTease` 0.35 and relaxes when released. A hold that fused must be released before the next counts. The old instant click no longer reorganizes.
- **Click to gather:** pressing the button turns every wandering duplicate back to the main cell, lured ones included, with a soft ring and tone. `gatherCooldown` 4 s, only spent when someone was called back.
- **Hunters ignore groups of fewer than 3 duplicates** (`hunterIgnoreBelow` 3; the main cell does not count): no chase, no bite, no eating duplicates. Boss minions and antidote shards are not affected. You can still eat hunters.
- **Idle foraging:** once the main cell has been nearly still (`idleSpeed` 40) for `idleDelay` 0.6 s, each following duplicate fetches the nearest free nutrient within `idleForageRange` 320, at `idleForageSpeed` 260, then returns to formation. Nutrients only, not prey.
- Help panel, README and GAME_DESIGN wording updated.

**Tested**
- `npm test`: 253 pass. 12 new in `controls.test.mjs`.
- 6 existing tests set `hunterIgnoreBelow: 0` (they test hunting with 1–2 duplicates, which the new rule switches off).
- 1 existing test sets `idleForageRange: 0`: its still main cell would send the duplicate to eat and grow.
- Headless Chrome with real mouse events: a held press charged, did not fuse before the group was ready, and relaxed on release. Once ready, a tap did not fuse but a 0.6 s hold did, and the group banked. A press gathered two hungry wanderers and started the cooldown. No page errors.

**Not tested:** feel (is 0.6 s right? does the draw-in read as "keep holding"? is gathering too strong?); balance with hunters ignoring small groups (the start is now much safer, which may answer the earlier "level 0 too hard" finding, or make it too easy); whether idle foraging looks natural; sounds.
**Next:** owner playtest; then milestone 2, the opening ("the haze").

### 54. ORIGIN 0.2, revised after the owner's playtest (2026-12-03)

**Owner feedback:** a click made the duplicates and electrons glitch; a click should only do something when duplicates are wandering. The hold did not make clear you should keep holding: the duplicates should all come inward, about 1 s in all, and audio could help. Later (after the WebGL upgrade) they should meld, sticky blobs gooing into one larger main cell.
**Cause of the glitch:** every press started a small hold charge straight away (the not-ready draw-in and tightening electrons), so a plain click twitched the group.
**Changed (numbers are proposals):**
- A press must last `holdDelay` 0.15 s before holding shows at all, so a click only gathers wanderers, and does nothing when there are none.
- Holding pulls the whole group to the main cell: `holdDrawIn` 0.92, on a slow-then-fast curve over `holdTime` 0.6 s. Then the fuse finishes in `fuseDuration` **0.35 s** (was 0.9). That is about 1.1 s in all.
- Before the group is ready, the hold only draws in a little (`holdTease` 0.25).
- Sound: while a ready group charges, eight soft notes climb a scale; letting go stops them.
- The meld look is recorded for milestone 6 in the roadmap (v1.3).
**Tested:** `npm test` 255 pass. 2 new tests: a quick click never charges; a full hold brings the group in to under half its spread before it fuses, about 1 s in all. Headless Chrome with real mouse events: a click left the charge at 0; a hold drew 12 duplicates in and fused (screenshots).
**Not tested:** how it feels and sounds; whether the shorter fuse makes the old reorganize ring and sound feel rushed.

### 55. ORIGIN 0.2: electrons no longer jump on a half hold (2026-12-03)

**Owner feedback:** holding halfway (starting a hold but unable to reorganize) made the electrons glitch.
**Cause:** each electron's position was time × speed, and the speed changes with the hold charge and readiness, so every change of speed teleported them round their orbit. Holding a group that was not ready also gave a small charge that could never finish.
**Fixed:** electrons now move by a running angle (`orbitPhase`), so their speed changes smoothly. Holding before the group is ready does nothing (`holdTease` 0).
**Tested:** `npm test` 256 pass. The not-ready test is replaced: no charge, no draw-in. New test: a half hold that is let go falls smoothly. **Not tested:** by eye in the browser (the jump was a drawing issue).

---

## 56. ORIGIN 0.3: the opening, "the haze" (2026-12-03, branch `origin-0.3-opening`)

**Owner request:** continue with the roadmap after the 0.2 fixes. Milestone 2 is the opening.
**Branch:** `origin-0.3-opening`, made from `origin-0.2-controls` (the opening teaches the hold).

**Implemented. The steps are owner-decided. Every number (`OPENING` in `OriginConfig.ts`) and every cue is a proposal.**
- `Opening.ts` (pure) runs these steps, each placed on screen about half a screen from you: food → one prey → the first duplicate → hold → one weak enemy → a white look-alike cell.
  - Food: eat it.
  - Prey: absorbing it fills your cell, which divides into the first duplicate.
  - Hold: the group is kept ready. Both cells pulse together every 1.1 s with a soft low note; holding reorganizes (level 1).
  - Enemy: small and slow; you eat it. With fewer than 3 duplicates it cannot hurt you anyway.
  - Look-alike: absorbing it turns your cells from blank white to the usual colours over 1.6 s, with a flash, splash and chord, the haze clears and the map opens.
- Until the map opens:
  - **The world is calm** (`sim.calm`): no nutrients, enemies, carriers, toxic cells, traps or boss spawn, and enemies do not divide by themselves.
  - **The camera is still.** Your steering is kept inside the screen, and placed things cannot leave it.
- **The haze:** the frame shrunk twice and stretched back (a cheap blur) with a pale veil. It eases from 1 down to 0.18 step by step, then clears. Soft rising notes play as each step lifts it.
- **Blank white cells:** `blankCell` and `mixDesign` (in `CellDesign.ts`) give the painted look a white version that blends into the usual colours. The old look (P) is not whitened.
- The opening plays on every fresh start and after **R**. **N** skips it (in the `.exe` too). Key 2 (the ending) skips it.

**Tested**
- `npm test`: 263 pass. 7 new in `opening.test.mjs`: a scripted player goes through every step in order; nothing spawns while calm; the haze falls step by step to 0; exactly one duplicate from the prey; the hold step waits for a hold (about 1 s); placed things stay on screen; skipping.
- Headless Chrome: a scripted mouse played the whole opening with no page errors. Screenshots of each step: haze, white cells, colours arriving, map opening.

**Not tested:** whether it teaches without text (it needs a fresh player); the feel of the haze (it may be too light at the start, since the background still reads); how readable the small start cell and food are under it; the sounds. **Not built:** "skippable only after the first playthrough" (N skips any time for now). Toxic fog and toxic cells are left out, as decided.
**Open (roadmap):** should the full game also bring its systems in gradually after the opening? Not decided yet.

### 57. ORIGIN 0.3: the opening redone after the owner's first look (2026-12-03)

**Owner feedback:**
- A fog of war, not a haze.
- The enemy comes before the reorganization: a hunter that kills your duplicate, then stops hunting. Hunters should only hunt you while you have duplicates, in the whole game too.
- You then kill it, and after a noticeable delay a new duplicate pops up.
- Then a real carrier (not an enemy): your duplicate attaches and strips its armour, then you go blue.
- R should not replay the opening.

**Implemented (steps owner-decided; numbers in `OPENING` and cues proposals)**
- **Game rule:** `hunterIgnoreBelow` 1 (was 3). Hunters only hunt you while you have duplicates; boss minions still do.
- **Steps:** food → prey (first duplicate) → hunter eats it → you eat the hunter → after 1.1 s a new duplicate pops out (ring, splash, bright plop) → a real white carrier (your duplicate strips its armour in about 4 s) → you turn blue (flash, chord) → hold to reorganize → the fog clears and the map opens.
- **Order (my choice, flagged in the roadmap):** the reorganize comes last. A reorganize would fuse away the duplicate the carrier step needs, and coming last it also fixes the carrier's gene.
- **Opening-only aids:**
  - The hunter is slowed and kept just outside your cell, so it takes the duplicate before you can eat it.
  - The duplicate is shrunk a little so the hunter can eat it.
  - The carrier cannot wear your duplicate down.
- **Fog of war** (quarter-size canvas, in screen space while the camera is still): dark everywhere except a soft circle round your cell and a smaller one round each duplicate. The circle widens a little with each step. Places you have been stay partly clear (55%). Things appear out in the fog. It fades over 1.8 s at the end.
- **R** restarts the normal game without the opening. A fresh start (page load, key 1) plays it. **N** skips it.
- The haze code is gone.

**Tested**
- `npm test`: 264 pass.
- `opening.test.mjs` rewritten, 8 tests: every step in order for 5 seeds; the hunter eats the duplicate, stops, and can be eaten; the duplicate pops after the delay; a real carrier is stripped and the cells turn from white; calm world and widening sight; things appear beyond sight; skip.
- `controls.test.mjs`: the hunter tests now cover 0 and 1 duplicates.
- Headless Chrome: a scripted mouse played the whole opening, with no page errors (screenshots).

**Not tested:** whether it teaches without text; how the fog feels (it may be too dark, or the sight too small); whether losing the first duplicate reads as "hunters hunt duplicates"; the sounds; balance of the new hunter rule in the full game (very safe until your first division).

### 58. ORIGIN 0.3: opening vision, hunter and carrier look (2026-12-03)

**Owner feedback:** the circle of vision is right, but nothing should stay revealed; it should grow with every step and be the whole screen at the end. You must not be able to kill the hunter until it has killed your duplicate. The carrier should look like the normal blue main cell.
**Changed (numbers proposals):**
- **Vision:** no revealed areas. Sight starts at 0.28 of the half-screen and grows 0.13 per step, eased (`sightRate` 2.2). At the end it opens past the screen edges, then the fog goes.
- **Hunter:** spawns at 0.95 of your size, too big for you to eat and too small to hurt you. When it has taken your duplicate it shrinks at once to 0.8, and you can eat it.
- **Carrier:** drawn with the normal (blue) player design.
**Tested:** `npm test` 266 pass. 2 new tests: ramming the hunter before it takes the duplicate does not kill it, and afterwards it is small enough to eat; the sight ends past the screen and the fog reaches 0. Headless Chrome played the whole opening (screenshots). **Not tested:** feel.

### 59. ORIGIN 0.3: quicker carrier, normal duplicate from it (2026-12-03)

**Owner:** the carrier should die a little quicker, and the duplicate it gives should be a normal blue one. Otherwise the opening is approved ("mostly good"); carry on to the next milestone.
**Changed:** `carrierSeconds` 2 (was 4). When the opening's carrier dies, every cell's mutation is cleared, so the duplicate it gives is an ordinary one and the reorganize fixes no gene.
**Tested:** `npm test` 266 pass (the carrier test now also checks that no cell carries a mutation afterwards).

## 60. ORIGIN 0.4: zones and currents (2026-12-03, branch `origin-0.4-zones`)

**Owner (roadmap milestone 3):** three kinds of zone (light, dark, toxic), each with its own background and spawn rules (the roadmap table), and currents: slow streams that push everything along.

**Implemented**
- `src/stages/origin/World.ts` (new, pure, seeded): `zoneAt(x, y)` gives the mix of zones at a point. Zones are regions around jittered points on a 4000-unit grid (a Voronoi map) with soft borders; each region's kind comes from the seed (odds light 0.3, dark 0.45, toxic 0.25). The start is always in the middle of a light zone. `currentAt(x, y)` gives a stream's velocity: streams wind along the zero-lines of a smooth noise (about 1800 units apart), strongest in the middle, fading at their banks; a second noise switches about half of them off so currents come and go.
- Zone rules (`OriginConfig`, all multipliers): food per chunk (light 2.2, dark 0.5, toxic 1), prey (0.1 / 1.6 / 0.8) and hunters (0.12 / 1.5 / 1.3) around you, carriers (0.1 / 0.6 / 1.6), toxic cells and traps (0 / 0.15 / 2). Enemy targets use the zone you are in; each spawn tries 3 points and favours the one whose zone suits it.
- Currents carry food, enemies (not the boss) and wandering duplicates in the sim (`applyCurrents`), and the main cell in the stage (80% of the current's speed added to the handling state's position each frame: an environmental push on top of the handling; the model is unchanged). Following duplicates keep their formation around the main cell. No currents during the opening (`calm`).
- Looks (until the GPU look in 0.7): a coarse picture of the zones on screen is stretched over the background (multiply: dark = deep blue, toxic = murky green; screen: light = pale glow). Currents show as faint streaks drifting along them.
- `zonesOn` / `currentsOn` switch them off. The debug panel shows the zone mix at the main cell.

**Tested**
- `npm test`: 276 pass. New `tests/zones.test.mjs` (10): mixes add up to 1, start is light, odds, soft borders (no jumps), seeded map, streams (still water in most places, capped speed, no sharp turns along a stream), dark busier than light, light has over twice the food, toxic zones have the toxic things and light zones none, currents move food and stop when calm, flags off. The older balance tests in `origin.test.mjs` and `controls.test.mjs` run with zones and currents off (they test the base rules; the start's light zone changed their counts).
- Headless Chrome (opening skipped, cell moved into each kind of zone, 4 s each): light 0 carriers/toxic/traps, about 10 prey; dark about 150 prey, 58 hunters, 3 carriers; toxic 5 carriers, 6 toxic cells, 4 traps; streaks visible on a current; no page errors; about 90–100 fps.

**Not tested:** how it plays and feels (zone size, how strong the tints are, whether the current push on the main cell feels good or annoying, whether streaks read as currents), and balance across a whole run. Owner playtest needed.

**Proposals (flagged):** every number above; the Voronoi layout; the tint colours; streaks as the only current visual; currents push the main cell (the roadmap's assumption); currents leave following duplicates alone.
**Open:** zone size and how common each kind is (roadmap open question); whether light zones should feel calmer in sound too (music comes in 0.8).

### 61. ORIGIN 0.4: stronger currents that sweep duplicates away (2026-12-03)

**Owner (first look):** "pretty good"; currents should be more powerful (they barely moved the main cell) and should definitely push your duplicates away. Then carry on to the next milestone.
**Changed:** `currentSpeed` 320 (was 150), streams a little wider (`currentWidth` 0.09), the main cell gets the full current (`currentPushMain` 1). Duplicates in formation are pushed 1.4x (`currentPushFollow`), and in a strong current each may be swept loose to wander (`currentSweepRate` 0.5 per second at full strength). A swept duplicate is like a lured one: food does not bring it back, the main cell coming close or a gather click does. While you hold a ready group (and while it fuses) the current only nudges it and sweeps nobody away.
**Tested:** `npm test` 277 pass (new: a current sweeps duplicates away, but not during a hold). Headless Chrome: with the pointer still, the main cell drifted about 640 units in 3 s on a strong stream and 2 of 8 duplicates were swept off; no page errors.
**Not tested:** feel. All numbers are proposals; the sweep itself is a proposal for "push your duplicates away".


## 62. ORIGIN 0.5: named mutations (2026-12-03, branch `origin-0.5-mutations`)

**Owner (roadmap milestone 4, decided in this session, one question at a time):** Leech = its kills feed every duplicate. Healthy list completed with shell, tendrils and a cleanser (anti-toxic, details left to me); toxic list completed with parasite and drifter. The proposed behaviour of all 15 (roadmap section 4 table) approved: build them, hybrids after.

**Implemented**
- `Mutations.ts`: a mutation is now one of 15 named kinds (`HEALTHY_KINDS`, `TOXIC_KINDS`) with fixed effects (`KIND_EFFECTS`). Each kind has one seed (`kindSeed`), so every carrier, duplicate and infected cell of a kind shares one look. The old random rolls are kept as `makeProceduralMutation` (reference only). The Y panel shows kind names.
- New behaviours in `OriginSim` (numbers in `OriginConfig`, proposals): spikes (50% of hunter bites fail, the hunter recoils), flagella (+30% speed, fetches from twice as far, resists 60% of currents), glow (prey within 340 drift toward it), spores (a spore on death hatches a new duplicate after 5 s unless an enemy touches it), magnet (food within 320 pulled in), camouflage (hunters notice it from 35% as far), leech (its kills take 0.2 hunger off every duplicate), shell (takes one hit, regrows in 20 s; uses the spare-life rule), tendrils (resists 80% of currents, sweeping and trap lures), cleanser (never infected, cures neighbours in about 8 s). Toxic: frenzy (+25% speed, +70% hunger), bloat (50% bigger, drawn; 35% slower), rot (more hunger, starves sooner, spreads 3x), parasite (takes half of a neighbour's meal), drifter (wanders sooner and keeps slipping out of formation; food alone does not bring it back).
- Toxic drawbacks scale with the share of the group infected: 0.5x with none, 1.5x with all (roadmap proposal).
- Looks (proposals): each kind's species look plus a small body part (spikes, a waving tail, a warm halo, orbiting spores, magnet rings, a mouth, a shell rim that shows its regrowth, threads to neighbours, a white sparkle; toxic: red jitter ticks, swelling, dark spots, a clinging blob, a dashed drifting rim). Camouflaged cells are drawn faint. Rings and tones for thorns, leech feeding, spores and hatching.

**Tested**
- `npm test`: 293 pass. New `tests/mutations.test.mjs` (16): one test per behaviour plus toxic scaling. Older mutation tests updated where they pinned the procedural rules (random bonuses per seed, seed numbers, healthy-vs-toxic ranges now compared on `KIND_EFFECTS`; the spread test uses the parasite toxin because a drifter wanders out of contact).
- Headless Chrome: all 15 kinds drawn side by side (each recognisable; small at level 0); 8 s in a toxic zone with the Y panel open: no page errors, carriers carry named kinds.

**Not tested:** feel and balance of every mutation, whether the body parts read at real zoom, whether the toxic scaling is noticeable. Owner playtest needed.
**Changed rules (owner decided the rework):** the procedural mutations (entries 35–43: random bonus sets, purify, erosion, growth, slow, freeze, attraction) no longer appear; their code stays in place but nothing creates them.
**Open:** hybrid recipes (3 healthy genes; 1 healthy + 1 toxic), whether toxic hybrids are temporary, a limit on carried mutations, and a random subset per run.


### 63. ORIGIN 0.5: the mutation lab (2026-12-03)

**Owner:** a playtest mode to see what each mutation does.
**Implemented:** `?stage=lab` (`MutationLab.ts`): ORIGIN with the opening skipped, nothing spawning by itself, zones off and hunger off (toggle), four plain duplicates, and a side panel. Pick any of the 15 mutations to read its effects and a "Try:" hint, then: +3 duplicates with it, give it to the whole group, infect 2 plain ones, kill one (for spores and shell), clear, make the group ready. Spawn a hunter, 5 prey, 8 food, a trap, a toxic cell, a carrier of the picked kind, or clear enemies. A current everywhere (on/off). Sim additions: `setMutation(cell, m)` and `forcedCurrent`. No pointer lock in the lab.
**Tested:** `npm test` 293 pass. Headless Chrome: spikes + hunter (the hunter got 2 of 7), spores (killed one, the spore hatched a new duplicate 5 s later), tendrils with the current on (streaks everywhere); panel shown; no page errors.
**Not tested:** by the owner.

### 64. Quick menu (2026-12-03)

**Owner:** a quick menu at launch and on Escape to pick ORIGIN or the lab.
**Implemented:** an HTML overlay in `main.ts` (FLOW title, ORIGIN, Mutation lab). It shows at launch when there is no `?stage`, on Escape (toggles), and when the captured cursor is released (the browser swallows that first Escape). Picking switches stage (lab without pointer lock). The game keeps running under it (no pause).
**Tested:** headless Chrome: menu at launch, lab opens and the menu closes, Escape shows it, ORIGIN removes the lab panel; no page errors; `npm test` 293 pass.


### 65. ORIGIN 0.5: mutation changes from the owner's lab session (2026-12-03)

**Owner decisions:**
- Frenzy attacks everything in a huge range (closest first), has no hunger, and can be called back.
- Bloat also gets less hungry.
- Rot is renamed contagion.
- Plague is new: very high hunger, and it divides into three.
- Parasites are reworked (tiny, cling to a healthy host, 1.5x hunger per parasite, stacking; breed onto any host; no toxicity spread; alone they wander, starve and die fast).
- Drifter is removed.
- Tendrils: everything linked ignores temptation, and the more are linked the less hungry each is.
- Antidotes are still in the game (answered: 20% of carriers).

**Implemented (numbers are proposals):**
- Frenzy: `frenzyRange` 900, rush speed 480. It eats enemies up to about 1.4x its size (`frenzyEatRatio` 0.7). Bigger things are bitten 15% smaller every 0.8 s and cannot eat it while reeling. A gather click calls it back, then it stays calm for 6 s. Tethered frenzy cells stay put. The boss is not a target.
- Bloat: hunger −0.4.
- Plague: hunger +1, divides into 3, all plague.
- Parasite: 0.45x size; clings around a host; host hunger x(1 + 0.5 per parasite); breeds every 18 s onto a random healthy host. With no host it wanders, takes 5x hunger and dies within 10 s. It never spreads toxin.
- Tendrils: duplicates within 140 units of a following tendril cell are linked (`sim.tethered`). Linked cells:
  - have no trap lure, no toxic attraction, and no frenzy leaving;
  - get the tendril's current hold;
  - get 6% less hunger per other linked duplicate (up to 60%).
- Drawing: plague pustules, parasite hooks toward the host, threads to every linked cell; contagion uses rot's spots.
- Lab: new hints and an Antidote carrier button.

**Tested:** `npm test` 295 pass. `mutations.test.mjs` rewritten for the new rules: tendrils, frenzy (hunt, eat, bite, recall, calm), plague (three daughters), parasite (host, stacking, breeding, no spread; alone: wander and die), contagion scaling. Headless lab:
- frenzy cleared 6 enemies in about 4 s;
- parasites clung to the healthy duplicate;
- the antidote carrier spawned;
- no page errors.

**Not tested:** feel and balance, by the owner.



### 66. ORIGIN 0.5: DNA and the six hybrids (2026-12-03)

**Owner decisions:**
- No weak copies: reorganizing only lets the main cell birth a fused mutation.
- The DNA holds 6 mutations. Infected (toxic) mutations are written the same way and take a slot.
- Hybrids act on every duplicate. Recipes: Purifier, Predator, Lantern swarm, Berserker, spores + bloat, contagion + cleanser.
- "Come up with names": the two unnamed hybrids are now **Bloom** (spores + bloat) and **Symbiote** (contagion + cleanser). These names are proposals.

**Implemented** (numbers in `OriginConfig` are proposals):
- **DNA:** `sim.genes`, max `dnaMax` 6. `addToDNA`, `clearDNA` and `refreshDNA` keep `unlocked` and `hybrids` in step.
  - A fuse writes every kind the group carried. A kind already in the DNA just counts again. When the DNA is full, new kinds are lost (proposal).
  - The weak-copy loop in `effects()` and `growthFor()` is gone.
  - The main cell births DNA entries at `mutantChance` 35%. A toxic entry is born infected. Under Purifier it is born plain instead (proposal: Purifier means nothing can be infected).
- **Hybrids** (`HYBRIDS` and `hybridsFor` in `Mutations.ts`; `sim.hybrids`, `hasHybrid`):
  - **Purifier:** every following duplicate within 140 units of another is linked. That gives the tendril rules: no temptation, current hold, and less hunger the more are linked. `infect()` always fails. Threads are drawn between neighbours.
  - **Predator:** killable prey or hunters within 500 units of the main cell draw the nearest free duplicates out, up to 3 at a time. A duplicate comes back the moment its target is gone. Each dash kill feeds every duplicate (−0.2 hunger).
  - **Lantern swarm:** hunters never target duplicates (the main cell can still be hunted). Every duplicate glows and lures prey from 2.5x the range.
  - **Berserker:** every duplicate gets frenzy and its speed, so it has no hunger.
  - **Bloom:** a dying duplicate bursts into 3 infected spores. Each spore lasts 20 s and pulls enemies within 300 units toward it at 140 u/s. An enemy that touches a spore dies, and each kill hatches a new plain duplicate. Each spore kills at most 2 (proposal, to stop runaway growth).
  - **Symbiote:** after 18 s, one tiny symbiote buds onto a duplicate. Each symbiote then breeds every 18 s; a new one picks its own host.
    - Cap: half of the other duplicates.
    - Symbiotes are never hungry and cannot be infected.
    - Each one on a host multiplies its hunger by 0.7, stacking down to a floor of 0.3.
    - Symbiotes count as duplicates for the score (proposal).
- **Antidote:** no longer removes DNA, since a toxic entry is now a choice. It still cures infected duplicates. This is a proposal.
- **Y panel:** shows DNA n/6 (toxic entries marked "born infected"), every hybrid with its recipe and what is missing, and the active ones in full. The icons no longer show weak copies.
- **Fuse:** a fuse that completes a hybrid adds a golden ring and a higher chord.
- **Lab:** a "DNA and hybrids" section with Add to DNA (the selected mutation), Clear DNA, one button per hybrid (sets the DNA to its recipe), and a line saying what is active.

**Tested:**
- `npm test`: 303 pass.
- New `tests/hybrids.test.mjs` (8 tests): the recipes; DNA with 6 slots, toxic entries counting as slots, toxic births infected; one test per hybrid. The Lantern test includes a control in which the same hunter does chase.
- Four old tests that pinned weak copies, or the antidote removing a gene, were rewritten for the new rules.
- Headless lab, each hybrid button:
  - every hybrid became active;
  - Purifier linked 10 of 10;
  - Predator had 2 dashing;
  - Bloom left 3 spores;
  - Symbiote budded after about 19 s;
  - the panel listed DNA and hybrids;
  - no page errors.

**Not tested:** feel, balance and how legible each hybrid is in play. That needs the owner. In particular: whether Bloom and Symbiote snowball too fast, and whether Lantern makes duplicates too safe.


### 67. ORIGIN 0.5: glow reworked; most hybrids live in their own duplicates (2026-12-03)

**Owner:**
- The glow lure (and Lantern's) didn't work well.
- Only Purifier and Symbiote should act on the whole group. Bloom, Berserker and Lantern swarm act only on their own duplicates. Predator was not named; it was given its own duplicates too (proposal).

**Cause of the weak glow:** prey flee at 230 u/s from any cell within 230 units, while the glow only pulled them at 120 u/s, and more weakly with distance. Prey near the group ran away faster than the light could pull them in.

**Implemented:**
- **Glow:** prey within the light (`lureRange` 340 × the lure strength) are entranced. They stop fleeing and swim to the nearest glowing duplicate at `lureSpeed`, slowing as they arrive. The lure cap was raised to 3 so Lantern's 2.5x range fits.
- **Hybrid reach:** `Hybrid.reach` is 'group' (Purifier, Symbiote) or 'cell' (Predator, Lantern swarm, Berserker, Bloom), listed in `CELL_HYBRIDS`. `Cell.hybrid` marks a hybrid duplicate, and only that duplicate acts:
  - Predator: only predator duplicates dash.
  - Lantern: hunters ignore only lantern duplicates, which glow at 2.5x range.
  - Berserker: only berserker duplicates are frenzied.
  - Bloom: only a bloom duplicate leaves spores when it dies.
- **Births (proposal):** when the main cell births a mutant, it picks evenly from the DNA entries and the active per-duplicate hybrids. A hybrid duplicate's daughters carry the hybrid.
- **Looks:** a hybrid duplicate wears every recipe part plus a gold rim. Lantern duplicates also glow.
- **Panel and lab:** the panel counts alive hybrid duplicates and marks the group-wide hybrids. A per-duplicate hybrid button in the lab also adds 3 duplicates of it.

**Tested:**
- `npm test`: 305 pass. Hybrid tests were rewritten so only the hybrid duplicate acts, with plain cells as controls.
- New test: births give hybrid duplicates (never Purifier) and the line passes the hybrid on.
- New test: glow brings in prey right beside the group, while the same prey flees without a glow.
- Headless lab: 3 glow duplicates drew in and ate all 5 prey within 3 s. The hybrid buttons gave hybrid duplicates. No page errors.

**Not tested:** feel, by the owner.


## 68. ORIGIN 0.6: reorganize payoff and kill feedback (2026-12-03, branch `origin-0.6-payoff`)

**Owner (roadmap milestone 5):** the reorganize effect grows more prominent the more duplicates are fused. A killed carrier or enemy bursts, and your cells visibly soak up what is left.

**Implemented** (all numbers and looks are proposals):
- **New `Payoff.ts`** (pure):
  - `fusePower(duplicates)` = sqrt(n/40), capped at 1.
  - `fuseFx(n)` gives flash, shake, zoom kick, waves of light (1 to 5, reaching 160 to 1060 units, 0.12 s apart), a centre glow, paint drops, and a rising chord: 2 to 7 notes, a deeper root for big fusions, longer and louder.
  - `stepMote` handles the kill motes.
- **Fusion (OriginStage):** uses `fuseFx`.
  - Above half power it adds a deep thump.
  - The pull-in tone while holding also starts lower and louder for a big group.
  - The hybrid ring and chord stay on top.
- **Kills:** the enemy bursts into motes in its colour that fly out briefly, then home in on the nearest of your cells (up to 4 within 260 units).
  - On arrival each mote gives a small swell ring and a soft "drink" tick.
  - Counts: an eaten enemy gives 4 + its value (up to 14), a carrier 30, a Bloom kill 6.
  - A mote whose cell dies or fuses goes to the main cell.
  - Every mote lands within 1.2 s, even on a moving cell.
  - The old splash was halved.
- **Rings** can now start after a delay (used for the staggered waves).
- **Lab:** its goal is now 1e9, so a big test fusion no longer ends ORIGIN.

**Tested:**
- `npm test`: 308 pass. New `tests/payoff.test.mjs`: power grows with every duplicate and tops out; a big fusion beats a small one on every value; motes burst out, then reach a fleeing cell within 1.2 s (50 directions).
- Headless lab screenshots: a 3-duplicate fusion shows one thin ring; a 42-duplicate fusion shows several thick waves and a centre glow; a carrier kill sends red motes into the duplicates around it. No page errors.

**Not tested:** sound, shake and the feel of the scale, by the owner.


### 69. Plan: mass and endless growth (2026-12-03, docs only)

The owner described a later redo of sizing, to go with the liquid cells:
- Everything has mass that adds up: divisions split it, and reorganizing sums it.
- There is no zoom cap, so growth is endless.
- Enemies and food grow alongside you.
- Things you outgrow conglomerate.

Recorded in `ORIGIN_ROADMAP.md` 2.6 as a new unscheduled section, with proposals and open questions. Nothing was built.

### 70. No points ending (2026-12-03)

**Owner:** the 1000-point ending is long gone; the boss replaced it.

**Changed:**
- The default `goal` is now Infinity. The browser build still ended ORIGIN at 1000 points; only the exe had it off.
- The score at the bottom shows just the number, with no "/ 1000".
- The ending into HUNT is now reached only through dev key `2`. What triggers it in play (for example absorbing the boss) is open.

**Tested:** `npm test` 308 pass; the goal test was rewritten.


## 71. ORIGIN 0.7 started: `pixi-origin` merged, presets removed (2026-12-03, branch `origin-0.7-gpu`)

**Plan (roadmap milestone 6):** bring the paused GPU work up to date, remove the presets, then continue the build steps, showing the owner screenshots after each. The owner also decided that the mass and endless-growth redo is built in this milestone.

**Done:**
- **Merge:** new branch `origin-0.7-gpu` from `origin-0.6-payoff`, with `pixi-origin` (entries 51, 52 and its resize fix) merged in.
- **`OriginStage` drawing:** the paused branch had split it into layers (`drawUnder`, `drawBodies`, `drawWorldEffects`, `drawScreen`, plus `renderLiquid` for the GPU). Everything added since went into those layers:
  - zone streaks go under the cells;
  - fusion glows, motes, spores, blooms and purifier threads are world effects;
  - the opening's fog is drawn in screen space, so it covers the GPU cells too;
  - the opening's carrier uses your own cell design in both looks.
- **Mutation parts:** they are now drawn by one shared function (`drawCellExtras`), which also covers symbiote feelers and a hybrid's parts and gold rim. So they show in the liquid look as well, on the canvas over the cells. Glows go under the cells, and bloat swells the liquid body. Camouflage's faintness is 2D only for now.
- **Presets removed** (owner decision): `LookFilters`, `LookConfig`, `LookPanel`, the V and L keys, and `look.test.mjs`.
- **`OriginView`** still draws the scene into a texture and then shows that texture.
  - First tried drawing straight to the screen. The liquid shading then came out mirrored top to bottom (black copies of cells flipped around the screen's middle), because the shaders assume a texture's coordinates.
  - The texture is resize-safe, as in entry 52.
- **P** cycles liquid, painted and old.

**Tested:**
- `npm test`: 317 pass (the liquid tests came with the merge).
- Headless Chrome (WebGL 2 available):
  - ORIGIN's opening and the lab run in the liquid look with no page errors;
  - mutation parts, tendril threads, infected and berserker cells, and a fusion's glow all draw over the liquid cells.

**Not tested:** on the owner's GPU, and performance with everything added since entry 52.


### 72. ORIGIN 0.7: more liquid, and build step 2 started (wet surface) (2026-12-03)

**Owner:** the liquidness is very subtle; make it more prominent; otherwise continue the visual upgrade.

**Implemented** (all numbers in `LiquidConfig` are proposals):
- **More liquid:**
  - softer fields: `soft` 0.14 → 0.22, `meltSoft` 0.4 → 0.5;
  - more of each design's wobble kept in the rim: `shape` 0.6 → 0.9;
  - cells reach for each other from further away and hold on longer: `joinGap` 0.04 → 0.3, `snapGap` 0.75 → 1.3;
  - thicker necks: `neck` 0.34 → 0.44, `waist` 0.35 → 0.3;
  - slower snap-back: `retract` 0.22 → 0.35;
  - up to 3 bridges per cell (was 2).
- **New `slosh` 0.06:** two waves run round every rim, stronger at speed.
- **New `drop` 0.22:** a moving cell pulls into a drop (was a fixed 0.12). Stretch along the heading is 0.7 (was 0.5).
- **Wet surface (step 2):** in `SHADE_FRAG`'s `surface()`, each cell is a low dome lit from the upper left.
  - soft shading;
  - a layered highlight (`gloss` 0.8);
  - the rim darkens (`rimDark` 0.28);
  - near the rim the membrane shows the background bent outward (`lens` 0.35). It samples the canvas under the cells, which `OriginView` now passes to `LiquidLayer.prepare`.
- **Not done yet from step 2:** drifting organelles, glowing mutants, murky toxic cells.

**Tested:**
- `npm test`: 317 pass. The bridge test now takes its distances from the settings instead of the old gaps.
- Headless screenshots, zoomed in for checking only:
  - glossy, glassy rims;
  - cells stretch into drops while moving;
  - a neck joins two touching cells.
- At normal zoom the cells are only a few pixels across, so the surface shows little there. The necks, slosh and drops carry the liquid feel at that size.

**Not tested:** on the owner's GPU, the feel in motion, and performance (the lens adds one texture read per cell pixel).

### 73. ORIGIN 0.7: solid core, liquid outer layer (wet surface removed) (2026-12-04)

**Owner feedback:** the wet surface read as a white border. The surface should just continue the cell. The core (nucleus, organelles) should be solid, and the outer blue part should be the liquid that wobbles and sloshes.

**Implemented** (numbers are proposals, in `LiquidConfig.ts`):
- **Wet surface removed:** `surface()`, `gloss`, `rimDark`, `lens` and the background texture passed to `LiquidLayer` are gone.
- **Solid core:** a round body (`core` 0.52 of the radius) that never stretches or warps, a shade denser than the liquid. The nucleus and organelles sit in it.
- **Liquid outer layer:** the cell's body colour (the player's teal). `outer` (0 now) can tint it toward the spot colour. The thin skin blends 80% into it (`skinBlend` 0.8), so there is no pale edge. The spots float in the liquid and move with the slosh.
- **More slosh:** `slosh` 0.06 → 0.09 and `drop` 0.22 → 0.26.
- **Drifters:** up to 5 small particles circling in the liquid layer (`drifters`).
- **Rest of step 2:**
  - toxic enemies and infected cells have a murky, mottled liquid (`murk` 0.55);
  - healthy mutant duplicates glow faintly in their mutation colour (`drawMutantGlow`).
- An early attempt tinted the outer layer with the spot colour. The player's spot is orange, so it came out tan. Fixed by using the body colour.
- **Note:** texel 11 packs `outer` and `skinBlend` together as `outer + 10·skinBlend`. Keep `outer` below 1 and `skinBlend` a multiple of 0.1.

**Tested:**
- `npm test`: 317 pass.
- Headless screenshots, zoomed in for checking only: teal liquid cells with no pale border, a darker solid core, and drops and slosh while moving.

**Not tested:** on the owner's GPU, the feel in motion, and how much of it shows at normal zoom.

**Next:** build step 3 (living shader background), then 4 (brush stamping) and 5 (designer settings). After that, the mass and endless-growth redo.

### 74. ORIGIN 0.7: sloshing physics and a pouring reorganize (2026-12-04)

**Owner feedback:**
- Sloshing should be physics: move fast, stop suddenly, and the outer layer surges forward.
- In a reorganize, all the liquid should conglomerate. The cells should not keep their form, since liquid is coming in from different places and sloshing around.

**Implemented** (`LiquidMotion.ts`, `LiquidPack.ts`; numbers are proposals in `LiquidConfig.ts`):
- **Inertia:** each cell's liquid layer is a damped spring (offset in radii, world direction). Every change in the cell's velocity throws it the opposite way.
  - Setting off leaves the liquid behind; a sudden stop throws it forward. It then sways back and forth and settles.
  - Settings: `inertia` 0.09, `sloshHz` 1.5, `sloshDamp` 0.22, `sloshMax` 0.4 of the radius.
  - A jump (respawn) is ignored.
  - The rim piles up on the thrown side and thins on the other. The spots move with it, the rim waves grow, and the core stays put.
  - This applies to every cell, so duplicates and enemies slosh too.
- **Reorganize pour:**
  - **Dissolving:** during a fusion, duplicates lose their nucleus, core and organelles (`dissolve`).
  - **Streams:** each duplicate is drawn out into a drop pointing at the main cell (`pour` 0.9), and joins it by a stream (melt bridges that ignore the 3-bridges limit).
  - **Push and churn:** what each duplicate brings pushes the main cell's liquid in the direction it came (`pourPush` 1.6) and churns its rim with fast waves (`churn` 0.2). Duplicates arriving from one side throw the liquid across; arrivals from all sides mostly churn.

**Tested:**
- `npm test`: 320 pass. 3 new tests:
  - a sudden stop surges forward, swings back and settles;
  - setting off lags, and a jump is not movement;
  - a reorganize dissolves the cells, makes a stream per cell, and churns and throws the main cell. The packed table hides a dissolved cell's nucleus and core.
- Headless screenshots, zoomed in for checking only:
  - after a dash and a stop, the main cell is lopsided, with its core at one end, then swings the other way;
  - mid-fusion, the group is one star-shaped pool with streams and no separate nuclei.

**Not tested:** the feel in motion on the owner's machine; whether the numbers are too strong or too weak at normal zoom.

### 75. ORIGIN 0.7: soft-body rims with collisions, and the living background (build step 3) (2026-12-04)

**Owner feedback:** better, but not fully real. There is no proper collision, and after shaking the cell it reassembles the same form. Keep going with the phase.

**Implemented** (numbers are proposals in `LiquidConfig.ts`):
- **Soft-body rim** (`LiquidMotion.stepRing`): every cell's rim is now a ring of 48 springs, stored by world angle so turning does not spin the shape.
  - Each point is pulled to a resting shape (`ringStiff` 28) and pulled level by its neighbours, so a push runs round as a wave (`ringTension` 260, `ringDamp` 5).
  - Changes of speed throw the points (`ringKick` 0.05), on top of the bulk slosh spring (`inertia` now 0.07).
  - The ring keeps its area, so a dent on one side bulges the other. No dent passes the soft core (`ringFloor` 0.62).
  - **Never the same form:** the resting shape keeps only 45% of the design's outline (`ringDesign`), plus slow waves whose sizes and phases drift (`wander` 0.16, `wanderRate` 0.35).
- **Collisions** (`LiquidMotion.collide`): your cells and enemies are soft bodies that flatten against each other. Rim points that would reach into the other body stop at its edge, and the squeezed liquid pushes out on the far side. Your own cells still merge through their bridges. Enemies do not dent each other (cost).
- **Living background (build step 3, `liquid/Background.ts`):** a GPU shader replaces the baked pour tiles in the liquid look.
  - Three parallax layers (0.12 / 0.24 / 0.4, as before) of poured paint that slowly flows and folds over itself, in the background design's blues, with lace veins on the near layer and grain.
  - Zones tint it from a small light/dark/toxic map the stage draws (`zoneMap`), with the same tints as the 2D look.
  - It shrinks with the ending's pull-out.
  - The 2D under canvas is now cleared to transparent in the liquid look. The painted and old looks (P) still use the baked tiles.
- **Not done from step 3:** the depth-of-field blur.

**Tested:**
- `npm test`: 323 pass. 3 new tests:
  - a rim flattens against an enemy, bulges on the far side, keeps its area and stays outside the core;
  - at rest, the shape keeps changing;
  - a sudden stop throws the front of the rim out.
- Headless screenshots:
  - after shaking, the cell's shape differs over time;
  - the background flows, with no seams, at normal zoom and while travelling. No page errors.

**Not tested:**
- performance on the owner's GPU (the background is a full-screen shader with about 30 noise lookups per pixel);
- how collisions look in play;
- the zone tints in the GPU background (the lab run sat outside the zones).

**Next:** build step 4 (brush stamping), then 5 (designer settings), then the mass and endless-growth redo.

### 76. ORIGIN 0.7: microscopic background, a look per zone (2026-12-04)

**Owner feedback:** the animation and quality are good, but the poured-paint look is not right. It should look cellular and microscopic, and the zones should look different from each other.

**Implemented** (`liquid/Background.ts`; every number and colour is a proposal):
- **Layers, back to front:**
  - out-of-focus tissue (parallax 0.1): cells packed together with soft insides, membranes, faint nuclei in some, and granules;
  - fibres winding between them (0.18);
  - a nearer, smaller tissue layer (0.26);
  - fine drifting specks (0.4);
  - large soft discs of light (0.6).
  - Cell centres wander and the tissue warps slowly, so it is alive but calm.
- **Microscope field:** a little brighter in the middle, darker toward the edges, with grain.
- **A look per zone,** blended at the borders:
  - **Light:** clear, dark teal tissue, pale glassy walls, bright specks.
  - **Dark:** deep navy-violet, big shadowy cells, tangled violet fibres, few lights.
  - **Toxic:** murky green, small crowded cells, sickly yellow walls, bubbles (hollow rings).
  - **No zones** (the opening, zones off): the background design's own blues.
- The zone map now holds the zone mix itself (light, dark, toxic). The shader picks the look from it instead of the old multiply/screen tints.
- Contrast was kept low so your cells read clearly on top.

**Tested:**
- `npm test`: 323 pass.
- Headless screenshots with the cell moved into deep light, dark and toxic zones: all three looks are distinct, and the near discs are no longer clipped into squares. No page errors.

**Not tested:** performance on the owner's GPU (about 25 noise lookups and 2 cell-pattern passes per pixel), and how it feels in motion.

### 77. ORIGIN 0.7: back to the original pours, drifting and calmer (2026-12-04)

**Owner feedback** on entry 76:
- too much, not enough in the background, takes away from the game, too vibrant;
- the original backgrounds were stylistically better;
- the shader backgrounds caused big frame-rate drops.

**Decision (owner):** keep the original painted pours. Build step 3's shader background (entries 75–76) is dropped. `liquid/Background.ts` and the stage's zone map for it are removed.

**Implemented** (proposals, in `PaintedOrigin.ts`):
- The three baked pour layers drift slowly, each its own way (`DRIFT`, 4–10 screen units/s), so the background is alive at almost no cost.
- A veil of the base colour (`CALM` 0.3) makes them quieter and less vivid, so cells and food stand out.
- The zone tints are the original ones (the `drawZones` multiply and screen layers).
- The cell designer's preview uses the same function. It gets no drift (it already scrolls) and does get the veil.

**Tested:**
- `npm test`: 323 pass.
- Headless screenshots in light and toxic zones: original style, calmer, zone tints visible. No page errors.

**Not tested:** frame rate on the owner's machine (expected back to before entry 75: the shader is gone and the drift costs nothing), and whether the drift speed feels right.

**Open:**
- If the zones should look more different from each other, that can be done within the pour style: each zone gets its own pour colours or layer of shapes, baked like the others.
- The depth-of-field blur from step 3 is dropped with the shader.

### 78. ORIGIN 0.7: brush stamping (build step 4), and a lag check (2026-12-04)

**Owner:** the pours are OK for now, still a little laggy; continue the phase.

**Lag check:** headless Chrome on this machine, at 2560×1600 (DPR 2), with 20 duplicates and about 60 enemies, while moving:
- median frame 10 ms (the 100 fps cap), worst 12 ms, none over 25 ms;
- main thread about 4–5 ms a frame (sim plus motion about 1.2, under-canvas drawing 0.75, liquid frame 1.8, GPU submit 0.9).

The lag did not reproduce, so nothing was changed for it. Open: ask the owner whether it is steady or hitches, what the fps readout says, and whether it is the browser or the exe (the exe needs `npm run build:origin` to pick up changes).

**Implemented (build step 4, proposals):**
- `src/core/painting/Brush.ts`: brush stamps made in code, so there are no image assets and nothing needs listing in `SOURCES.md`.
  - 4 dab shapes: an uneven lozenge with dry bristle gaps toward the ends, and light and dark bristle streaks.
  - Each is tinted per colour once (colours rounded to steps of 8) and cached (up to 160).
  - `dab()` lays one; `stroke()` lays overlapping dabs along a line, following its direction. A width of 0 breaks the stroke.
- **Stamped now** (`PaintedOrigin.ts`):
  - trails behind cells (`paintedWake`);
  - rings for eating, dividing, fusing and hurt (`paintedRing`), which still break into arcs as they thin;
  - splash drops (`paintedDrop`), a dab drawn out along its flight;
  - tethers to foraging cells (`paintedTether`): dabs along the waving line.
  - Drawing a cached image per dab replaces building a vector path per blob, so this should cost the same or less.

**Tested:**
- `npm test`: 323 pass. The brush needs a canvas, so it has no unit test.
- Headless screenshots, zoomed in: streaky splash dabs, dabbed tethers, the stamped trail. No page errors.

**Not tested:** the owner's view of the look; rings were not caught in a screenshot.

**Next:** build step 5 (liquid settings in the cell designer), then the mass and endless-growth redo.

### 79. ORIGIN 0.7: lag spikes, DNA bubbles with physics, liquid settings panel (build step 5) (2026-12-04)

**Owner feedback:**
- At launch: about 80 fps at 50% resolution, with spikes down to 40.
- The little bubbles that mutations add should be bubbles with physics inside the outer blue layer, never escaping the main cell.
- Continue with step 5.

**Performance:**
- **Measured here** (headless, GPU synced every frame, 2560×1600, 20 duplicates, 40 enemies): 2.3 ms of GPU work a frame.
  - The two canvas uploads cost 0.8 ms, the liquid field 0.5, the shade pass 0.5.
  - No spikes, because headless never lowers the resolution.
- **Likely cause on the owner's machine:**
  - The automatic resolution chases the screen's refresh rate (on a 144 Hz screen it wants 7 ms frames), so it steps down from 100% to 50%.
  - Every step re-painted the three background tiles at the new size, 40–70 ms each: the spikes at launch.
- **Fixes (proposals):**
  - The tiles are painted once, at full resolution, and scaled for lower ones, so a resolution change no longer re-paints anything.
  - The governor counts 70+ fps as smooth on any screen (`SMOOTH_FPS`), so it keeps full resolution at 80 fps on a fast screen.
- New test: at 80 fps on a 144 Hz screen it keeps full resolution; at 50 fps it still steps down.
- **Not verified on the owner's machine.**

**DNA bubbles (`liquid/GeneBubbles.ts`, pure, numbers proposals):**
- The gene dabs that orbited the main cell on a fixed circle (drawn over the liquid, so they poked out of a deformed rim) are replaced in the liquid look by one bubble per DNA entry.
- The bubbles float in the outer liquid layer:
  - thrown by changes of the cell's speed (`kick`), slowed by the liquid (`drag`);
  - a gentle swirl and random drift;
  - they bump into each other and bounce off the solid core and the rim.
- The rim is the soft-body ring (with a margin for skin and drop, `rimUse` 0.86). Where the rim is squeezed thinner than a bubble, the rim wins, so a bubble never leaves the cell.
- Look: a see-through tint of the mutation's colour, a darker rim and a highlight. Toxic genes are murky green and stutter.
- The painted and old looks (P) keep the old dabs.
- 3 tests:
  - they stay inside while the cell is shaken hard for 20 s and do not overlap much;
  - a sudden stop throws them forward, and at rest they keep drifting;
  - drawing follows the stretch.

**Build step 5, liquid settings (`liquid/LiquidPanel.ts`, key L):**
- Live sliders for 33 of the liquid settings in five groups: shape, slosh, soft-body rim, bridges and reorganize, paint.
- Saved in this browser (`flow.liquid`, only values that differ from the defaults) and loaded when ORIGIN starts. Copy values (to paste into `LiquidConfig.ts`) and Reset.
- Works in ORIGIN, the lab and the ORIGIN edition.
- **Change of plan (flagged):** the roadmap put this in the cell designer (`?stage=cells`). The designer draws the old 2D painted cells, not the GPU liquid, so the panel lives in ORIGIN, where the liquid can be seen.

**Tested:**
- `npm test`: 327 pass.
- Headless screenshots, zoomed in:
  - five DNA bubbles inside the liquid layer at rest;
  - after shaking, they slosh to one side and stay inside.
- The panel opens on L, a slider changes the live setting and saves it. No page errors.

**Not tested:** the frame rate and spikes on the owner's machine, how the bubbles feel in play, and the ORIGIN .exe (it needs `npm run build:origin` to pick up any of this).

**0.7 build steps 1–5 are done** (step 3 changed to drifting baked pours). **Next:** the mass and endless-growth redo.

### 80. ORIGIN 0.7: less haze, more pop (2026-12-04)

**Owner feedback:** the game feels a little hazy, as if everything were slightly out of focus. Make it pop more.

**Changes (all proposals):**
- **Liquid cell edges are sharper:**
  - the anti-aliased edge is 0.7 px instead of 1.6 (`edge`);
  - the ragged edge is 0.12 instead of 0.22 (`rag`);
  - the shade pass's softening and blur are about half as wide (`LiquidShaders`).
- **Colour:** saturation is up 15% and contrast slightly up before the grey look is applied (`LiquidShaders`).
- **Veil:** the calming veil over the background is a darkened copy of the zone colour instead of a lighter one, so it no longer washes the scene out (`PaintedOrigin`).

**Tested:**
- `npm test` passes.
- Before and after headless screenshots, zoomed in: edges and colours are visibly crisper, and the background stays behind the cells.

**Not tested:** how it looks on the owner's screen.

### 81. ORIGIN 0.7: mass and endless growth, first slice (2026-12-04)

**Owner:** continue to the next step, the "Mass and endless growth" plan (`ORIGIN_ROADMAP.md`), built in 0.7.

**Built (behind `massGrowth` in `OriginConfig`, on by default; numbers are proposals):**
- **Mass adds up.**
  - A reorganize sums the mass (area, radius²) of every living cell.
  - The new main cell is normal size again. The world shrinks around it by `f = your radius / sqrt(group mass)`.
  - Shrinking means positions move toward you, and sizes of enemies, traps, food, spores, blooms and the boss scale by f.
  - Speeds stay as they are (they are relative), so the handling never changes (owner rule).
  - New event `rescale`; the stage rescales the camera, rings, specks, glows, motes, streaks, particles and wakes the same way.
- **No size steps any more.**
  - `sizeTier` is 0, so the main cell, food and enemy spawns no longer grow per level. New things spawn at the usual sizes around you, so endless growth needs no cap.
  - A fresh daughter is half its parent's mass (`minFrac` = 1/√2).
- **The zoom lags behind growth (owner):**
  - right after a reorganize the camera is as close as the growth was large, so you fill much more of the screen;
  - it eases back to normal (`GROW_ZOOM_RATE` 0.25 per second, about 10 s for a big group).
- **What you outgrew (owner):**
  - Prey and hunters smaller than `outgrownBelow` (0.3 of a base cell) count as outgrown. They no longer count toward the enemies around you, so fresh ones spawn.
  - They drift toward each other (`clumpRange`, `clumpPull`) and merge into one clump of their summed mass. A clump is harmless prey.
  - Below `fadeBelow` (0.08) enemies fade, and food below `foodFadeBelow` (0.3 of its size) is removed.

**Opening test (fix in the test only):**
- The test bot drove straight into the carrier and pushed it across the map at full speed, so the duplicate never caught it.
- With the bigger main cell under mass growth this happened every time. The bot now stops beside the carrier, as a player would.

**Tests:**
- The 12 tests that pin the old size steps per level run with `massGrowth: false`. That mode is kept behind the switch.
- New `tests/mass.test.mjs` (5 tests):
  - the main cell keeps its size from one reorganize to the next;
  - the world shrinks by the mass gained;
  - enemies and food move in and get smaller;
  - outgrown enemies merge into one harmless clump of their mass;
  - tiny ones fade.
- `npm test`: 332 pass.
- Headless lab run with 17 duplicates (screenshots):
  - zoom 1.12 before, 2.65 just after the fuse, 1.36 seven seconds later;
  - the prey and food became small specks around a normal-sized main cell;
  - no page errors.

**Not built yet (proposals from the plan):**
- the parallax slowing as you grow;
- hunger and eating scaling with mass;
- a floating origin for very long runs.

**Open (owner):**
- Duplicates are 0.75× size (owner-confirmed earlier), while a strict half of the mass would be 0.71×. Keep 0.75?
- The boss is rescaled with the world, and zones are not (they stay their size around you). Is that right?
- What ends ORIGIN now that the 1000-point goal is gone.

**Not tested:** how growing feels in play (the zoom lag, the specks), and balance over several reorganizes.

### 82. A real desktop .exe (Electron) (2026-12-04)

**Owner:** TypeScript, Canvas and WebGL are web tools; FLOW should be a real desktop .exe game. After talking through options: "make an exe".

**Decision:**
- Keep the engine (TypeScript, Canvas 2D, PixiJS/WebGL). Wrap it in Electron, the usual way web-tech games ship on desktop (for example CrossCode and RPG Maker games).
- New dev dependencies, requested by the owner: `electron` (45.6) and `@electron/packager` (20.3). They are dev-only; the game code does not change.

**Built:**
- `desktop/main.cjs`, the shell:
  - It serves the game's files through an `app://` protocol, because the page uses absolute paths (`/dist/main.js`) that `file://` cannot resolve.
  - One window, maximized, no menu bar; F11 toggles fullscreen.
  - Browser storage (saved settings) works.
- `npm run desktop` runs the shell from the repository.
- `npm run build:desktop` (`scripts/build-desktop.mjs`):
  - compiles;
  - copies only the page, `dist/`, `assets/` and PixiJS;
  - packs everything into `build/FLOW-win32-x64/FLOW.exe` (about 360 MB on disk, mostly Electron's own files; zip the whole folder to share).
- The full game is included (menu, ORIGIN, HUNT, developer keys). `npm run build:origin` (the old ORIGIN-only test exe) is unchanged.

**Tested:**
- Built the exe and launched it with a remote debugging port:
  - the page loads from `app://flow/index.html`;
  - key 1 starts ORIGIN (`OriginStage`), and the opening's fog of war is drawn;
  - localStorage works;
  - no page errors or fatal overlay.

**Not tested:**
- playing it by hand (feel, audio, pointer lock, fullscreen);
- other Windows machines;
- Mac and Linux builds (only Windows x64 is built).

**Proposals, not done:** an app icon; an installer or single-file build; leaving out developer tools in a release build; Steam integration later (`steamworks.js`).

### 83. ORIGIN 0.7: growing feels bigger; 25% fewer enemies (2026-12-04)

**Owner:**
- It must definitely feel like you get larger.
- Smaller things should conglomerate only once they are even smaller.
- There are slightly too many enemies in the dark zones; lower the spawn rates of everything by about 25%.

**Changes:**
- **25% fewer enemies (owner):**
  - The zone multipliers for prey, hunters, carriers and toxic cells and traps are cut by 25% in every zone.
  - Food is unchanged. "Everything" was read as every kind of enemy; say if food should drop too.
- **Clumping only for much smaller things (owner; numbers are proposals):**
  - `outgrownBelow` goes from 0.3 to 0.12 of a base cell, and `fadeBelow` from 0.08 to 0.035.
  - Things you outgrew stay real, edible prey and small hunters for about one more reorganize before they clump.
- **Feeling bigger (proposals; parallax and lagging zoom are owner-decided):**
  - **Slower pull-back:** the zoom eases out after a reorganize at 0.15/s instead of 0.25 (about 15 s).
  - **The background takes part:** while the zoom lags it is drawn bigger by the same amount (near layers more than far ones), then recedes as the camera pulls out. Before, the cells grew on screen against a background that stayed the same.
  - **Parallax slows as you grow:** the background scrolls at 0.88× per reorganize, down to 0.35×.
  - The background keeps its own scroll position, so it no longer jumps when the world rescales.

**Tested:**
- `npm test`: 333 pass. There is one new mass test: things at 0.2 of a base cell do not clump, and at 0.1 they do.
- Headless lab reorganize with 19 duplicates (screenshots):
  - zoom 2.9 just after, 1.7 seven seconds later;
  - the background is drawn large and then recedes;
  - no page errors.
- The desktop exe was rebuilt.

**Not tested:** the feel in play, and whether 25% fewer enemies is the right amount (dark zones especially).

### 84. ORIGIN 0.7: enemies divide less and only so often, nothing spawns on screen, less food, ink plumes (2026-12-04)

**Owner:**
- Reduce the rate of enemies duplicating, and cap enemy duplications.
- No enemies should spawn on your screen.
- Reduce food spawns by 25% too.
- Continue the update.

**Changes (owner-asked; numbers are proposals):**
- **Slower dividing:** enemies divide every 10–20 s (was 6.5–13.5).
- **A cap on divisions:**
  - Each enemy has a `generation`. A spawned one is 0, and both halves of a division go one up.
  - Generation `enemyMaxGenerations` (2) no longer divides, so one spawn makes at most 4.
  - This also covers hunters dividing after meals.
- **Nothing spawns on screen.** Before, spawns were placed outside the view measured around the main cell, which missed three cases:
  - the camera is not always centred on the cell;
  - clumps spread past the spawn edge;
  - after a reorganize (mass growth) the camera is zoomed in, so things spawned "just off screen" came into view as it pulled back out.

  Now the stage tells the sim where the camera looks and which zoom it is heading for. Spawn distances use the more zoomed-out of the two, and any spawn point inside the view (plus the clump spread) is pushed out past its edge. This covers prey, hunters, giants, carriers, toxic cells and traps. Divisions and the boss's buds are not spawns.
- **25% less food:** `zoneFood` is now 1.65 / 0.375 / 0.75 (was 2.2 / 0.5 / 1).
- **Ink plumes (milestone 6 "decided: subtle ink plumes"):**
  - Toxic cells on screen leak a puff of murky green every ~0.45 s. It drifts a little, spreads to about 3× the cell's size and fades over ~3 s.
  - It is drawn under the cells, very faint (alpha at most 0.16), and rescaled with the world when you grow.
  - Numbers are in `OriginStage` (`PLUME_*`).
- **Not built, and why:** depth-of-field blur and the microscope glass (also decided for 0.7) would add blur and softness right after the owner asked for less haze. They are held for an owner decision.

**Tested:**
- `npm test`: 335 pass. New tests:
  - one prey dividing fast makes at most 4;
  - over 5 s of heavy spawning with the camera zoomed in and off-centre, no new enemy appears inside the view the camera will pull back to.
- Headless lab screenshot: toxic cells with faint plumes, no page errors.
- Desktop exe rebuilt.

**Not tested:** feel and balance in play (fewer enemies, divisions and food together may make the early game emptier or harder to fill the meter), and whether the plumes are visible enough.

### 85. ORIGIN 0.7: microscope optics, subtle (depth of field, glass) (2026-12-04)

**Owner:** try the depth of field and the microscope glass, subtly. They are decided for 0.7 and had been held because of the haze feedback.

**Built (all numbers proposals; O switches both off and on to compare):**
- **Depth of field by layer:**
  - The far background layer is baked 1.8 px out of focus and the middle one 0.8 px. The near layer and everything in the game stay sharp.
  - The blur is baked into the repeating tiles once (a 3×3 copy is blurred and the middle kept, so there is no seam), so it costs nothing per frame.
  - It mostly softens the far layer's grain and edges, which separates it from the sharp cells instead of adding haze over them. (`PaintedOrigin` `LAYER_BLUR`, `setOptics`.)
- **Microscope glass** (`OriginStage.glass`), painted once per screen size at a third of the resolution and stretched (it is all soft):
  - the eyepiece: corners darken gently in deep blue, up to 0.32 at the very corner, nothing in the middle;
  - a faint curved reflection across the upper left (alpha 0.035);
  - nine out-of-focus dust specks and rings on the glass that stay put on screen (alpha 0.025–0.055).
  - It is drawn over the game, not during the ending.

**Tested:**
- `npm test`: 335 pass.
- Headless screenshots with O on and off, full screen and close up: corners slightly darker, far layer softer, cells unchanged; no page errors.
- 383 fps headless (uncapped), the same range as before.
- Desktop exe rebuilt.

**Not tested:** whether it reads as "a microscope" or as haze on the owner's screen; whether the dust specks are visible or distracting.

### 86. ORIGIN 0.7: optics stronger, game things pop more (2026-12-04)

**Owner:** the optics were very, very subtle. It should be almost a vignette on the screen: more prominent without making anything hazy, and the game's own things should pop more.

**Changes (proposals; all part of the optics, O switches them off):**
- **Eyepiece vignette, much stronger:**
  - clear in the middle (inside about a third of the short side);
  - deep blue-black falling off to 0.16, 0.48, then 0.78 at the corners (was at most 0.32, starting far out).
- **Background pushed down:** the calming veil is 0.42 with optics on (0.3 off), so cells, food and enemies stand out against it. It is darker, not greyer, so it adds no haze.
- **Contact shadows:**
  - a soft dark disc under every cell, enemy and bit of food, a little down and to the right (1.5× its radius), so things sit on top of the background;
  - one baked sprite stamped per thing.
- Depth of field and the faint reflection and dust from entry 85 are unchanged.

**Tested:**
- `npm test`: 335 pass.
- Headless screenshots with O on and off: a round, darker field of view, the cells clearly lifted off a quieter background, nothing blurred.
- 505 fps headless (uncapped) with the optics on.
- Desktop exe rebuilt.

**Not tested:** how it looks on the owner's screen; whether the corners are now too dark. The glass is drawn under the danger glow at the screen edge and the hurt flash, so the warnings for threats coming in are not dimmed.

### 87. ORIGIN 0.7: the optics as a scope (2026-12-04)

**Owner:**
- Still very subtle; it should almost look like a scope.
- The random circles and lines in the effect (dust and reflection) are not wanted.

**Changes (numbers proposals; O switches it off):**
- The dust specks and the reflection are removed.
- The vignette is replaced by a **scope field of view**:
  - a round circle, `SCOPE_RADIUS` 0.84 of half the screen diagonal, so the corners are dark and the sides just clipped;
  - clear inside, darkening gently near the lens edge (0.22 to 0.45), then a quick soft falloff into near black (0.9 to 0.96) outside.
- The danger glow and hurt flash are still drawn above it. The darker background veil and the contact shadows from entry 86 stay.

**Tested:**
- `npm test` passes.
- Headless screenshot: a clear round scope view; cells and food sharp inside; no page errors.

**Not tested:** on the owner's screen. Corner danger: things in the dark corners are hard to see, but nothing spawns on screen and the danger glow warns about threats coming in.

**0.7 status:** every item decided for 0.7 is built. Next is milestone 7 (0.8, music by group size), on its own branch `origin-0.8-music`.

### 88. ORIGIN 0.8: music driven by group size (2026-12-04)

**Owner:** continue the update. Every item decided for 0.7 is built (entry 87), so this starts roadmap milestone 7 (ORIGIN 0.8) on a new branch, `origin-0.8-music`, made from `origin-0.7-gpu`.

**Decided (owner, roadmap):** the number of duplicates you have changes the music, in stages.

**Built (layers, thresholds and sounds are proposals from the roadmap):**
- **`src/core/audio/MusicLayers.ts` (pure):**
  - layers come in at 1, 5, 15, 30 and 50 duplicates (`layersFor`);
  - `LayerGate` smooths them: a layer comes in at once, but goes only after the group has stayed below it for 3 s, then one layer at a time, so cells dying and rejoining do not make the music flicker.
- **The placeholder music (`SoftMusic`) is now in layers,** each with its own volume that fades over 2.5 s. A layer's notes are only scheduled while it is on.
  - 0: the drone alone (no duplicates);
  - 1: the wandering quarter-tone notes (the music as it was);
  - 2: a soft low pulse on the root every other beat;
  - 3: a quiet high shimmer from the drone's chord;
  - 4: a warm held pad chord, and denser notes;
  - 5: a slow bell melody.
- **A reorganize resolves the music into one full chord** that swells and dies away. More of the chord sounds the bigger the group fused (`musicResolve`).
- **The owner's own music:**
  - `MUSIC_LAYERS` in `AudioManager.ts` takes one file per layer (layer 0 plus five), all the same length so they loop together.
  - When set for a stage, the files replace the placeholder, and each layer's volume follows the group.
  - Not tried with real files: none exist yet.
- Other stages (HUNT) hear layer 1, as before.

**Tested:**
- `npm test`: 338 pass. New `tests/music.test.mjs` (3 tests): the thresholds; a layer comes in at once; a short dip changes nothing; a real loss thins the music one layer at a time.
- Headless browser with audio running:
  - 4 duplicates → 1 layer, 10 → 2, 22 → 3;
  - a reorganize plays the chord, then the music thins to the drone over about 6 s;
  - no page errors.

**Not tested:** how any of it sounds (headless cannot judge audio); the owner's layer files.

**Open (owner):** after a reorganize you have no duplicates, so the music drops back to the drone and rebuilds as the new group grows. Is that right, or should a reorganize keep some of the music (for example by level)?

### 89. No scope, deeper depth of field, 100 duplicates, faster liquid (2026-12-04)

**Owner:**
- Remove the scope, but keep the slightly darker look.
- The background should be more out of focus, with real depth of field: far things very out of focus, the front of the background just a little.
- Liked the music.
- Raise the duplicate cap to 100 (101 with the main cell).
- Continue the update.

**Changes:**
- **Scope removed** (and its code). The darker background veil goes from 0.42 to 0.48 with the optics on, to keep the darker look now the dark edge is gone. Contact shadows stay. O still switches the optics.
- **Depth of field:**
  - the far, middle and near background layers are blurred 6, 3 and 1.2 px (were 1.8, 0.8, 0); the game itself stays sharp;
  - still baked once into the tiles;
  - fixed a dark seam where a blurred tile repeated: each of the 3×3 copies was blurred on its own, and now the whole block is blurred at once.
- **Duplicate cap 100** (`maxCells` 101, owner). The liquid table holds 512 bodies (was 256), so 100 duplicates plus enemies and bridges all draw.
- **Speed work for 100 duplicates.** A CPU profile with 104 duplicates and about 30 enemies showed:
  - the liquid rim shape (`rimProfile`) was computed twice per cell per frame, once wasted when the soft-body rim exists; it is now skipped;
  - the soft-body ring used tens of thousands of sines and cosines a frame; it now uses angle tables and angle addition (the same numbers);
  - electrons (4 per duplicate) were two painted blob paths each; they are now baked once per colour and shape and stamped.

  Measured headless: the liquid motion went from 4.3 to 3.4 ms and electrons from 2.0 to 1.5 ms a frame, and the whole frame from 81 to 104 fps. Headless draws WebGL in software, so the GPU side is much slower there than on a real card.

**Music:** the layer thresholds stay at 1, 5, 15, 30 and 50 (owner liked the music), so the full music arrives at half the new cap.

**Tested:**
- `npm test`: 338 pass (the cap pin updated to 101).
- Headless screenshots: no scope, far layer very soft, near slightly soft, cells crisp, no seam (checked close up at the screen edges).
- 104 duplicates run without errors.
- Desktop exe rebuilt.

**Not tested:** the frame rate with 100 duplicates on the owner's machine; whether 100 duplicates changes balance (hunger, the squared score: 100 duplicates = 10,000 points in one reorganize).

**Next in the update:**
- 0.8 (music) is built.
- Milestone 8 (0.9, the boss as an event) says the design needs discussion before any work starts, so it waits for the owner's answers (asked one question at a time).

### 90. ORIGIN 0.9: the boss as an event, three boss types (2026-12-04)

**Owner (decided one question at a time; roadmap 3.5–3.9):**
- The screen darkens when the boss arrives.
- It always sees you.
- One of three types per run: **toxic** (infection is its weapon), **shielded** (a shield and lots of minions), **shadow** (makes the level dark, sneaks, lures, separates your duplicates).
- All are defeated the same way: it shrinks each time it buds; absorb it when small.
- "Yes, build them" to the details I proposed.

**Built** (branch `origin-0.9-boss`, made from `origin-0.8-music`; numbers in `OriginConfig` are proposals):
- **All types:** random type each run (`bossTypes`); on arrival the screen dims hard and settles to a lighter gloom while it lives (OriginStage `gloom`, `arrival`).
- **Toxic:**
  - its touch and its minions' touch (`venom`) infect instead of killing; each infection counts as a meal, so it buds and shrinks;
  - it leaves a trail of toxic clouds that infect duplicates inside (`toxicCloud*`);
  - toxic look and murk.
- **Shielded:**
  - a glowing shield ring that reaches 1.3× its body (`shieldReach`), kills on touch and blocks budding and absorbing;
  - every 14 s the shield drops after a free wave of 6 minions (these do not shrink it); it stays down 6 s;
  - the ring flickers for the last 2 s before it drops;
  - up to 18 minions (`shieldMinionMax`); tones when the shield drops and comes back.
- **Shadow:**
  - the level goes dark (the opening's fog, made generic: you see a circle round the main cell and a small one round each duplicate);
  - it waits out of sight beyond the screen corners and drops up to 4 baits (drawn as food) beyond your duplicates;
  - a duplicate that reaches a bait is left out there, wandering (the bait vanishes, no infection);
  - after a rest it darts at a duplicate more than `shadowStray` from the main cell, then backs off; each lunge buds a minion;
  - it can only take strays: the group itself is safe from its touch; the dart breaks off before it reaches your cell;
  - grey look.
- **Testing:**
  - mutation lab buttons "Boss: toxic / shielded / shadow" (`sim.swapBoss`);
  - **B** spawns a random type, and pressed again it swaps to the next type.

**Found and fixed while testing (my changes to my own proposal):**
- The first shadow version wiped a 25-duplicate group in 2 s: a forager near the group counted as a stray, and the huge boss (radius 230, wider than the stray distance) charged through the whole group. Hence the rules above: only strays can be taken, and the dart breaks off near your cell.
- The toxic boss never budded (an infection was not a meal), so it could not be beaten; now it is.
- The baits first infected like traps (25 infections in 40 s); they now only strand.
- The toxic clouds were born under the boss's body and too faint to see; now they are born at its edge and are brighter.

**Tested:**
- `npm test`: 349 pass. `tests/boss.test.mjs` has 11 tests:
  - random types;
  - toxic infection and clouds; venom minions;
  - the shield blocks budding and absorbing and reaches further; its wave and cycle;
  - shadow dark, hiding and baits; the dart snatch; the group is safe; baits strand;
  - the toxic boss buds when it infects;
  - light returns on defeat;
  - swapBoss.
- Headless screenshots of each type (lab): shield ring, toxic cloud trail, shadow darkness with duplicate lights. No page errors.

**Not tested:** feel, sound and difficulty. Each type needs an owner playtest.

**Risk seen in a passive test (the player standing still):** the minions (shielded wave, shadow lunges) eat a whole still group of 25 in about 10–15 s. A player fights back and moves, so this is a warning, not a verdict. Minion strength is shared with the old boss.

**Open:**
- boss names;
- what ends ORIGIN (absorbing the boss?);
- tuning.

### 91. ORIGIN 0.9: boss sizes and toxic slowness (2026-12-04)

**Owner:**
- The shadow boss should be slightly smaller, the toxic boss the biggest, the shielded boss in the middle.
- The toxic boss should be really slow, and its minions too.
- Idea: boss events should almost put you into a boss stage, with a time limit to kill the boss or you lose. This is a design question and not built yet; what "lose" means is being asked.

**Built** (numbers are proposals):
- `bossTypeSize`: toxic 1.3, shielded 1, shadow 0.8 times `bossSize` (16).
- `bossTypeSpeed`: toxic 0.4 of every boss movement speed (stomping, orbit, following you); the others 1. The shadow boss's own dart and hiding speeds are unchanged.
- `bossTypeMinionSpeed`: toxic minions 0.4 of `bossMinionSpeed`.
- At 0.4 speed the toxic boss cannot keep up with you while orbiting; when it falls too far behind it goes back to stomping toward you. It still always heads for you.

**Tested:** `npm test`: 351 pass. Two new tests:
- the size order by type;
- the toxic boss's top speed is under half the shielded boss's. The minion test only checks the config numbers; the code path is a single multiply.

**Not tested:** feel. A bigger toxic boss needs more buds before it can be absorbed, so it is also the longest fight.

### 92. ORIGIN 0.9: the boss fight as a stage with a time limit (2026-12-04)

**Owner:**
- Boss events should almost put you into a boss stage: kill the boss within a time limit or you lose.
- Asked what losing means, the owner chose: **lose your unbanked progress and a level**.

**Built** (numbers and the details below are proposals):
- **Clock:** `bossTimeLimit`, 150 s for the toxic boss (biggest and slowest), 120 s for the others. It starts when the boss appears; beating it stops it (`sim.bossClock`, `sim.bossFight`).
- **A stage, not just an enemy:** while the fight is on, no ordinary prey, hunters, carriers, toxic cells or traps spawn (food still does). Those already around stay.
- **No HUD:** the dark at the screen's edge closes in as time runs out. A heartbeat (two low thumps) starts 20 s before the end and speeds up. The first version was too faint on the dark background and was strengthened after a screenshot.
- **Out of time** (`failBoss`, event `bossFailed`):
  - the meter empties and the whole group dissolves. **My reading:** "unbanked progress" includes the group, since the group is what the next reorganize would bank. `bossFailLoseGroup` switches that off.
  - you drop one level, and the world grows back by your last growth step, so you are visibly smaller again. Each reorganize's growth is now remembered for this.
  - banked points stay;
  - the boss and its minions sink away (a collapsing ring and falling notes);
  - it comes back once you bank 2000 more points (`bossReturnPoints`), as a new random type.

**Tested:**
- `npm test`: 354 pass. New tests:
  - the clock runs and nothing ordinary spawns during the fight;
  - running out costs the meter, the group and a level, grows the world back, keeps banked points, removes the boss and minions, and the boss returns at the new point total;
  - beating it in time ends the clock.
- Headless lab screenshots: the edge dark early and near the end, and the state after failing. No page errors.

**Not tested:**
- whether the time limits are fair (no bot can fight the bosses yet), the feel, and the heartbeat sound;
- how harsh losing the whole group feels;
- how the camera handles shrinking back (it uses the same rescale path as growing, with the factor inverted).

**Open:**
- the time limits per type;
- whether losing should keep the group;
- the boss names;
- what ends ORIGIN.

### 93. ORIGIN 0.9: boss round 2 (arena, inescapable bosses, new trigger, names) (2026-12-04)

**Owner:**
- **Toxic boss:** you are trapped in a large circle (arena) where it spawns and searches for you. The outer circle is a toxic zone: duplicates that enter turn toxic, then wither, even with a cleanser.
- **Shadow boss:** it knows where you are immediately, and you cannot outrun it.
- **Brute (the shielded one):** it hunts you down, and once it finds you, you cannot escape it.
- Claude names all three.
- Once a boss spawns, only food spawns: no normal enemies, prey or traps.
- The boss gives you 5 random duplicates.
- The boss spawns after 30 minutes or once you have your final mutation DNA, whichever comes first.
- If you lose to a boss, you lose your mutations and shrink.

**Built** (numbers are proposals):
- **Names:** the Mire (toxic), the Bulwark (brute, shielded), the Umbra (shadow), in `BOSS_NAMES`. They show on the lab buttons only; the game shows no text.
- **Trigger:** `bossAfter` 1800 s of play (`sim.playTime`, not counting the calm opening) or a full DNA (`dnaMax` entries), whichever is first. This replaces the 5000-point trigger. B and the lab no longer bank points. After a loss, the same rule runs again from that moment (your DNA is empty by then).
- **Gift:** `bossGift` 5 duplicates, each with a random healthy mutation, round you as it arrives, up to the cap. **My reading:** "random" means random healthy mutations.
- **Only food:** as built in entry 92 (no prey, hunters, carriers, toxic cells or traps). Enemies that are already there also stop dividing now. The shadow boss's baits stay, since they are its own weapon.
- **The Mire's arena:**
  - a circle round where you were when it came, radius 2.2× the screen's half diagonal;
  - the wall holds you (the stage clamps the handling), your duplicates and the boss;
  - the outer 18% is a toxic ring, drawn as a breathing, churning green haze; outside the wall is dimmed;
  - a duplicate in the ring is infected and withers 4 s later (`arenaWither`, `Cell.doom`), and a cure does not stop it;
  - it starts on the far side and lurches toward spots it picks in the arena until you are within 0.9× the screen's half diagonal, then hunts you (still at 0.4 speed);
  - a ring sweeps in to the wall when it closes, with a low tone.
- **The Bulwark:** once it has found you it never loses you (no `bossLoseAt`) and carries all of your speed (`bruteCarry` 1).
- **The Umbra:** starts out of sight already round you and already knows where you are. Its hiding movement now carries all of your speed, and its dart is 1400 (your top speed is 1060).
- **Losing** (out of time):
  - the DNA, unlocks and hybrids are cleared, and every duplicate loses its healthy mutation (toxic infections stay);
  - the meter empties, and you shrink a level (the world grows back by your last growth step);
  - **the group now stays** (`bossFailLoseGroup` false), since the owner's rule names mutations and shrinking.

**Tested:**
- `npm test`: 358 pass. New or changed tests:
  - the loss rule;
  - 30 minutes or full DNA;
  - the 5 gifts;
  - the arena: wall, doom despite a cure, searching then finding you;
  - the Bulwark and the Umbra still with you after 10 s fleeing at top speed.
- Headless lab check: the arena edge with the ring haze and wall; 9 duplicates that followed into the ring withered within 5 s. No page errors.

**Not tested:**
- feel;
- whether 30 minutes is right, given ORIGIN's ~10-minute target (the full DNA will often come first);
- whether an inescapable Bulwark plus the clock is fair;
- the arena on very large screens.

**Open:**
- time limits;
- arena size;
- whether names should ever show in the game.

### 94. ORIGIN 0.9: boss round 3 (Mire without a wall, Umbra's cycle) (2026-12-04)

**Owner:**
- **The Mire's arena:** no map limit. Once you leave the arena it is all toxic zone, which withers your duplicates. You can leave if you want, but you only waste time.
- **The Mire's clock:** it does not start until the Mire finds you.
- **The Umbra:** a repeating cycle: it sends out a small wave, lures in some of your duplicates, then makes a sneak lunge attack, and again.
- **Losing:** toxic infections are removed too.

**Built:**
- **The Mire's arena:**
  - no wall (the clamp code is gone): you, your duplicates and the boss move freely;
  - the outer ring and everything beyond it is toxic (`inArenaRing`): a duplicate there is infected and withers after 4 s, cure or not;
  - drawn as a toxic ring that deepens into a flat murky green haze over the whole world outside, with a faint dashed line where the toxic water begins.
- **The Mire's clock:**
  - it waits (`sim.bossFound`) until the Mire has you in sight, then runs;
  - from then on it always knows where you are, even if you leave the arena;
  - the edge darkening shows only once the clock runs;
  - a lurch and a low groan when it finds you.
- **The Umbra's cycle** (`umbraPhase`; numbers are proposals):
  - **wave:** 3 free minions (`shadowWave`; they don't shrink it), 6 s;
  - **lure:** fake food drops by your duplicates (as before) for 8 s;
  - **lunge:** a sneak lunge at a duplicate that strayed. It waits up to 4 s for one; if none strays, the cycle starts again;
  - after the lunge, the remaining lures are cleared and it starts again with a wave;
  - only the lunge shrinks it (a bud);
  - quiet sound cues for each part: a breath, a sweet note, a hiss.
- **Losing:** every duplicate loses every mutation, toxic infections included, plus any arena doom.

**Tested:**
- `npm test`: 360 pass. New or changed tests:
  - the Mire's arena with no wall (outside dooms too);
  - the Mire's clock waits, then keeps running when you are far away;
  - the Umbra's wave → lure → lunge → wave order, with no lures outside the lure part;
  - losing clears an infection.
- Headless lab check: leaving the arena well past its edge, the world outside is murky green, and all 9 duplicates turned toxic and withered. No page errors.

**Not tested:**
- feel;
- whether the Umbra's cycle lengths read well;
- whether the Umbra ever gets a lunge in against a careful player. If no duplicate strays, it never lunges and so never shrinks; only killing its wave minions (which buds it) makes progress. Owner playtest.

### 95. ORIGIN 0.9: the boss's gift is your own duplicates (2026-12-04)

**Owner:**
- If nobody strays, the Umbra should not lunge at the group (kept as built).
- The 5 duplicates a boss brings should be 5 of yours, not random ones.

**Built:** the main cell's birth rule is now one function (`bornOfMain`), used both by divisions and by the gift. Each of the 5 gift duplicates is born as the main cell births: from your DNA or an active hybrid, at the usual `mutantChance`; otherwise plain. With no DNA they are all plain. The random-mutation gift is gone.

**Tested:** `npm test`: 360 pass. The gift test now checks both cases: with a DNA entry and `mutantChance` 1, all 5 carry it; with no DNA, all 5 are plain.

**Not tested:** feel.

**Still open:** whether a careful player can beat the Umbra in time without it ever lunging (only killing its wave minions shrinks it then).

### 96. ORIGIN: visual polish (2026-12-04, branch `origin-visual-polish`)

The owner asked for another visual upgrade: the game should feel polished, play smoothly and look good. The direction and every number are **proposals** (`LookConfig.ts`, `LiquidConfig.ts`). No rules and no handling changed.

**Implemented**
- **Background on the GPU** (`Backdrop.ts`): the same poured-paint tiles as before, but moved by fractions of a pixel (they moved in whole pixels, which judders), lit from the top left, darker toward the lower right, with soft shadows between the three layers. Zone colours are now proper light: clear lit blue, deep violet-blue, murky green. The old light zones got a pale wash, which was the greyish look. The zone map is pinned to the world, so borders no longer lag behind the camera.
- **Finish** (`Finish.ts`): a tight glow round bright things only (the background is too dark to glow, so no haze), contrast, a little more colour, darker edges, dither against banding. `O` switches it off with the rest of the optics.
- **Cells have volume**: matte light from the top left, shade on the far side, a soft lit edge. New `volume` and `rimLight` settings (L panel).
- **Effects**: currents and disturbed water are soft tapered streaks; wakes are smooth ribbons; electrons are small glowing beads; rings and drops are smooth shapes instead of stamped bristles; threads are round beads; food has a lit side. Necks between cells are in the cells' own paint.
- **Fixed (older bugs)**: dark cracks through hunters between their thorns; black dotted hairlines where a neck between cells was very thin or had snapped.
- **Menu** (`src/ui/Menu.ts`): a proper title screen with cells swimming behind it. Escape now **pauses** the game (it ran on before) and offers Continue.
- **Developer UI out of the way**: the "Tune handling" button only shows in the test modes (H still works), the frame rate is hidden until F (remembered), the points number is hidden at 0.
- **Even time steps** (`FrameClock.ts`): small jitter in the browser's frame times is averaged out without game time drifting; real hitches pass through.

**Tested:** `npm test`: 363 pass (3 new for the frame clock). Headless Chromium screenshots of the title, opening, light/dark/toxic zones, a current, giants, 125 duplicates, all three bosses, the ending, and the painted look; no page errors. Menu: pick, pause, Continue checked by script. Frame rate in the same headless scene with about 125 duplicates and 35 enemies: 72 fps before, 91–100 after (the headless screen runs at 100). Light scene: unchanged (median about 10 ms).

**Not tested:** how it feels and looks in motion on the owner's screen, sound, the desktop window beyond building it.

**Known:** the painted 2D look (P, or no WebGL) keeps its old background colours. HUNT is untouched, so the two stages now differ more in finish.

### 97. ORIGIN: optimization, and developer tools only in the lab (2026-12-04, branch `origin-optimize`)

The owner asked for 100% resolution at consistently more than 100 fps, all developer commands only in the lab, and the developer panels (Y, debug text) brought together. No game rules and no handling changed.

**Implemented: speed**
- **Effects on the GPU** (`FxBatch.ts`, `FxLayer.ts`, `FxShapes.ts`, `Pen.ts`): body parts, glows, spores, links, plumes, clouds, electrons, food, streaks, wakes, traps and carrier armour were painted on two full-screen 2D canvases that were uploaded every frame. They are now short lists of shapes drawn in a few GPU calls. The painted 2D look still uses the canvas through the same `Pen`.
- The remaining 2D canvases are only cleared, uploaded and shown when something was drawn on them.
- **Cell outlines cost less** (`LiquidMotion.ts`, `LiquidPack.ts`): sine tables, resting shapes refreshed about 30 times a second, one spring step per frame at high frame rates.
- **Always full resolution**: the automatic lowering (`ResolutionGovernor`) is deleted, in every stage.

**Implemented: developer tools**
- The lab panel has three tabs: Play, Info, Tools. Info replaces the Y icons and panel, the G text, the F counter and the score number. Tools holds look, optics, pointer mark, both slider panels and the stage jumps.
- The normal game and the ORIGIN edition only react to Escape and M.

**Proposals (the owner did not ask for these exactly):** Restart and Skip the intro are menu items, since their keys (R, N) are gone; the small score number is no longer shown during play; the ORIGIN edition has the same pause menu.

**Tested (2560x1440, 100% resolution, the owner's PC: RTX 5060 Ti, i7-14700F)**
- Packaged `FLOW.exe`: steady 100 fps with 30 and with 100 duplicates, no missed frames in 7 s (longest wait 13.2 ms). **The monitor runs at 100 Hz, so the screen cannot show more than 100.**
- Same program with the limit lifted: 30 duplicates 322 → 1579 fps, 100 duplicates 165 → 889 fps (1 in 100 frames slower than 1.9 ms, slowest 3.9 ms).
- Headless with 100 duplicates, before → after: all mutants 222 → 822, the Mire 230 → 590, the Bulwark 285 → 808, the Umbra 226 → 755. HUNT, whose drawing is unchanged: 1514 → 1294.
- `npm test`: 363 pass (5 new for the effects, the resolution tests removed with their feature). By script: every old key does nothing in ORIGIN; menus, lab tabs, sliders, jumps, painted look, ending and the ORIGIN edition work; no page errors. Screenshots compared side by side with the old build.

**Not tested:** feel, sound, the look in motion by the owner's eye, any slower PC. With the automatic lowering gone, a slow PC drops frames instead of getting blurry; a resolution option in the menu would be the answer if testers report it.

### 98. Housekeeping and the quiet run log (2026-12-04, branch `origin-runlog` off `main`)

The owner asked for housekeeping first, then a quiet per-run log so playtests give numbers. No handling, ORIGIN rules or numbers changed; no dependency added; nothing new on screen in the normal game.

**Housekeeping (commit `f90377c`)**
- Deleted `src/stages/BootStage.ts` (nothing else used it; its only import, `Stage`, is shared).
- README: the stack line (PixiJS, Electron), what the page opens and the test modes, the Layout (hunt, painter, painting, editions, desktop) were out of date; fixed. Keys were already current after entry 97.
- The first ORIGIN entry ("Phase 2 milestone 1") is marked **superseded** at its top (kept as history).
- CLAUDE.md section 6: the 1000-point goal (gone since entry 70), the 5000-point boss (entry 93), Y/B/N/R keys and the Y panel (entry 97) now say what is current. Section 2 had no stale rule. No game rule changed.

**Run log: implemented**
- `OriginSim` emits a `lost` event with a cause whenever a duplicate dies (`hunter`, `toxic`, `boss` = its body, minions, the Mire's arena or a lost fight, `hunger`, `carrier`, `other`), and `carrierKilled` now carries the mutation's kind. Events only; nothing in play reads them.
- `RunLog.ts` (pure, no DOM): events and a small state snapshot in, one record out: start time, version and commit, edition, resolution, average fps and share of frames slower than 30 fps, play time (pauses not counted), each reorganization (time, duplicates fused, level, growth = how many times the start size, banked, losses so far), losses by cause, gains (mutant from a carrier, each DNA entry with toxic flag, each hybrid, with times), boss type and name, each attempt (arrived, found you, win / out of time, seconds), and the end (`quit` from the menu, `restart`, `ending` into HUNT, `closed`). `runSummary()` gives plain text.
- `RunStore.ts`: `RunWatch` starts a run when ORIGIN is picked from the menu (or `?stage=origin`) and ends it on Restart, leaving, the ending or closing the window; never the title showcase, the lab or a lab jump. It saves at the start, on each reorganization, gain or boss event, every 30 s and at the end, to localStorage (last 10 runs) and, in FLOW's own programs, as `runs/<id>.json` through a PUT the program answers.
- **Where the files go (my pick, the simplest that is easy to find):** `FLOW.exe` → `build/FLOW-win32-x64/runs/` (next to the exe; if that folder cannot be written, Electron's user data folder under `%APPDATA%`, in a `runs` folder); `npm run desktop` → the repo's `runs/` (gitignored); `FLOW-ORIGIN.exe` → `runs/` next to it (fallback `%APPDATA%/FLOW-ORIGIN/runs`). A plain browser (`npm run dev`) writes no file.
- Closing FLOW.exe: the window asks the page to save first (at most 1.5 s), so the file gets `end: closed`. The ORIGIN edition saves on page hide.
- Lab → Tools → Runs: **Last run** shows the summary, **Copy last run** copies it.
- `scripts/build-info.mjs` writes `dist/build-info.json` (version, short commit, "+changes" if there were uncommitted changes) from `build`, `dev`, `desktop` and both exe builds.

**Tested**
- `npm test`: 375 pass (12 new in `tests/runlog.test.mjs`: losses by cause and sampled at reorganizations, gains, boss attempts, end, frame rate, when to save, summary; with the real sim: hunger, hunter, boss-body and toxin deaths each reported once with the right cause, and a logged sim plays identically).
- Headless Chrome on the dev server: nothing logged on the title screen; picking ORIGIN starts a run; a real held click reorganized (logged with growth 1.88); a carrier kill (mutant), a boss arriving and running out of time (attempt `outOfTime`), hunter losses; Restart ended it as `restart` and started a new one; Lab ended that as `quit` and logged nothing itself; Lab → Tools → Last run showed the summary; no page errors.
- The packaged `FLOW.exe` on the owner's PC: a file appeared in `runs/` next to it when ORIGIN was picked and was updated on a carrier kill (2560x1353, 100 fps); closing the window the normal way (a close request, as the X button sends) wrote `end: closed` and the program exited.
- `FLOW-ORIGIN.exe`: the run file appeared in `runs/` next to it on load; leaving the page wrote `end: closed`.

**Not tested:** a full real run by a person (long runs, many reorganizations, all three bosses won); the Copy button (the script only checked that Last run shows the text); the fallback folders (only the first choice was exercised); a crash or force-close (by design the file then has `end: null` and up to 30 s missing). A page-initiated `window.close()` in FLOW.exe skipped the final save in one test; the X button does not.

**Proposals:** the file format and every field name (`flow-origin-run/1`); `growth` as "times the start size"; the loss causes and that the Mire's arena counts as `boss`; saving every 30 s; keeping 10 runs in the browser; lab runs never logged.

**Next:** owner playtests a whole run in `FLOW.exe` and sends the run file (or Lab → Tools → Copy last run).

### 99. First logged playtest: zones in the log, enemy nerfs, easier dividing (2026-12-04, branch `origin-runlog`)

**The owner's run** (FLOW.exe, build `2a84fd8`, 2560x1353 at 1.25x, 100 fps throughout): quit after 11:35 at level 4 with 0 duplicates, 10x the start size; 4 reorganizations (0:27, 2:30, 3:46, 7:45; 3 to 8 duplicates fused); 44 duplicates lost: 37 to hunters, 2 hunger, 2 carrier, 3 "other"; two Flagella and one Glow mutant, Flagella and Glow in the DNA; the boss never came. Owner: too hard; kept getting stuck at 0 duplicates.

**Owner asked for (decided; the numbers are mine, proposals):**
- The log should show zones, to tell the harder zones apart.
- Very large enemies rarer: `giantChance` 0.12 → 0.04, `hunterSize` [0.9, 3.0] → [0.9, 2.5] (breeders stay 1.6x).
- Enemy divisions: about 90% ordinary, only rarely shot at you: new `divideShootChance` 0.1 (it was every hunter division within about a screen of you).
- Hunters slightly less range: `hunterSight` 420 → 360.
- A little easier to duplicate yourself: `divisionCostBase` 6 → 5, `divisionCostPerLevel` 3 → 2.5.
- **Parked (owner: "leave that for now"):** each duplicate could block a few hits before dying (ORIGIN_ROADMAP parking lot).

**Implemented:** the four balance changes above (OriginConfig, one line in OriginSim's division). Run log format `flow-origin-run/2`: `zones` (seconds and duplicates lost while the main cell was in each zone, by its strongest zone), `zone` on each reorganization, a "Zones:" line in the summary; a new loss cause `prey`. Older run files still show in the lab.

**Finding:** the three "other" losses in the owner's run were almost certainly prey: any enemy at least `eatRatio` times a duplicate's size eats it, prey included (an old rule, not changed). They are now logged as `prey`. The bot below lost about 15 duplicates per 10 minutes to prey.

**Tested**
- `npm test`: 378 pass. New: about one in ten divisions near the player shoots (300 seeded divisions), zones in the log, prey as a cause. Three old tests pinned the old division cost of 6 (growth per nutrient, growing back, eating prey without dividing); they now follow the config or pin 6 where a division would spoil what they test.
- **Balance bot** (food-chasing, hunter-dodging, reorganizes at 6 duplicates; 4 seeds x 10 minutes; not a human, it defends its group badly). Old balance vs new: reorganizations 3/5/5/3 vs 3/5/4/4; average duplicates alive 3.5/6.5/2.1/4.1 vs 4.6/5.1/2.4/5.9; lost to hunters 507 vs 609 in total, to hunger 85 vs 71, to prey 64 vs 57. It divides more, so it also loses more; hunters remain by far the biggest cause. The change is modest for the bot; the owner's playtest decides.

**Not tested:** how it feels; whether it is now easy enough to keep a group; zones in a real run file.

**Open (next playtest):** if hunters still take most duplicates, the next levers are fewer hunters near you, slower chasing, or the parked duplicate shields; whether prey should be able to eat duplicates at all.
- **Fix (same session):** `npm run build:desktop` replaces the whole `build/FLOW-win32-x64` folder, which deleted its `runs/` folder. The build now keeps `runs/` across rebuilds. The owner's run above was played in the browser (dev server), so it was only ever in the browser's storage, and nothing was lost. Note: zipping `FLOW-win32-x64` for sharing would include `runs/`; empty it first.

### 100. Second logged playtest: zones by the owner's rules, three boss songs (2026-12-04, branch `origin-runlog`)

**Owner asked for (rules decided; every number, pattern and sound is mine, a proposal):**
- Light zones: abundant food and prey, very few enemies or carriers, but more antidote carriers. Dark zones: slightly fewer enemies (hunters most), more carriers, lots of prey. Toxic zones: the most carriers, slightly fewer enemies than dark, no food, very little prey, no antidotes.
- Three songs like the current one but in the style of a pocket operator (drum sample machine), one per boss: the Mire (toxic) heavy bass and thumpy, the Bulwark (brute) high energy, the Umbra (stealth) slightly ominous. Selectable in the lab.

**Implemented**
- **Run log fix:** zone times always read 0:00 because each frame's time was rounded before it was added. Now summed exactly and rounded once.
- **Zones** (`OriginConfig`; old → new, light/dark/toxic): food 1.65/0.375/0.75 → 2.2/0.375/0; prey 0.075/1.2/0.6 → 1.4/1.6/0.15; hunters 0.09/1.125/0.975 → 0.06/0.85/0.7; carriers 0.075/0.45/1.2 → 0.35/0.8/1.5; new `zoneAntidote` 3.5/1/0 on `antidoteChance` 0.2, so 70% / 20% / no antidote carriers. Fix: lone nutrients ignored the zone's food (toxic zones still had some); they now follow it. The start area keeps its first food cluster.
- **The boss is picked when the run starts** (`sim.upcomingBoss`, from the seed and the run count, so a restart can bring another boss), so its song can play the whole run. The lab's boss buttons still swap it.
- **Three songs** (`src/core/audio/PocketSongs.ts`, pure patterns; `PocketMusic.ts`, a Web Audio drum machine: synthesized kick, snare, clap, rim, hats, toms, crash, bass, lead and drone through a bit crusher, kick-ducked bass and echo; no samples or files):
  - the Mire: 84 bpm, low E, half-time snare, fuzzy sawtooth sub bass, crunchiest bits;
  - the Bulwark: 138 bpm, four-on-the-floor, claps, rolling octave bass, square arpeggio, crash every 4 bars;
  - the Umbra: 96 bpm with heavy swing, sparse kick, rimshots, a creeping minor-second bass and drone, a thin echoing sine lead.
  - Like the old music they grow with the group (same thresholds): kick and drone alone, then bass, hats, snare/clap/rim, lead, extras; reorganizing still resolves with a crash and chord. The title screen and other stages keep the old soft music. M still toggles music.
- **Lab → Tools → Music:** By boss (default), the three songs, and "Layers: by group / all".

**Bug found and fixed while testing:** once a layer had faded out the "highest layer still heard" became NaN (a list with gaps), and the song went silent for good. It would have happened the first time your group shrank. Now a pure function with a test.

**Tested**
- `npm test`: 389 pass. New: `tests/songs.test.mjs` (8: each boss its song, the three characters, layers add voices, fixed patterns, the fading-layer bug, swing, the boss known at the start and the one that arrives, restarts vary); zones by the owner's rules, antidotes per zone, no food in toxic zones; the zone-time fix.
- Rendered each song in headless Chrome at layers 0 to 5 (3 s each, no page errors): all layers sound, peak 0.46–0.72, nothing clipping. Previews in `build/song-previews/{mire,bulwark,umbra}.wav` (not in Git).

**Not tested:** whether the songs sound like what the owner has in mind (I can only measure levels, not taste); how the new zones play; the lab Music buttons in a real window (built, not clicked).

**Open:** whether prey should be able to eat duplicates (asked in entry 99, unanswered).

### 101. The boss songs, round 2: calmer, melodic, "tonic" style (2026-12-04, branch `origin-runlog`)

**Owner (after listening to entry 100's songs):** they start too strong and should be calmer; they need to sound better; add melodies with synthesizers; sound more like the pocket operator "tonic"; no loud scratchy layers that ruin the song.

**Implemented (all patterns, notes and sounds are proposals):**
- **Sound engine rewritten** (`PocketMusic.ts`): the bit crusher and the bass distortion are gone. Drums are tonic-style: a pitched sine body with a pitch drop plus a little filtered noise (snare, clap) or none at all (kick click, rim, toms). Hats are much quieter and filtered. Tonal percussion is a two-operator FM blip (woody in the Bulwark, hollow in the Mire, metallic in the Umbra). Synths: a detuned saw pad, a clean bass with a round sub, a soft triangle melody with delayed vibrato (the Umbra's is an FM bell), and a plucked saw arpeggio. A soft generated room, an echo on melody and arpeggio, a gentle compressor and a top cut on the whole mix.
- **Songs rewritten** (`PocketSongs.ts`) with chords and an 8-bar melody each: the Mire E minor (Em C G D), 84 bpm, half-time, the heaviest sub and kick pump; the Bulwark A major (A E F#m D), 124 bpm (was 138), four-on-the-floor, offbeat bass, busy arpeggio; the Umbra D phrygian (Dm Eb Bb A), 92 bpm, swung, rimshots, bell melody with long echoes.
- **Calmer start:** layer 0 is only a soft kick and the pad; the whole song is quieter with few layers (`layerVolume`: 55% at none, full at 50 duplicates) and fades in over 2.5 s. Layers: 0 kick and pad, 1 bass, 2 melody and hats, 3 snare/clap/rim and percussion, 4 arpeggio, 5 open hats and tom fills. A reorganize resolves with a soft boom and a bell chord (no crash).

**Tested:** `npm test` 391 pass (`songs.test.mjs` now 10: also the calm start and that each song has a melody of at least 5 notes by layer 2; notes between 25 Hz and 2 kHz). Rendered in headless Chrome at 44.1 kHz, about 5.5 s per layer: no page errors; layer 0 peaks 0.26 (was 0.46–0.59), full song peaks 0.35–0.42 (was 0.63–0.70). Previews in `build/song-previews/`.

**Not tested:** whether it now sounds good and like "tonic" to the owner (I can measure levels, not taste).

### 102. Boss songs round 3: the old Mire becomes the Bulwark, a new kick-and-bass Mire (2026-12-04, branch `origin-runlog`)

**Owner:** the current Mire song should become the Bulwark's; make a new Mire, less melodic, more kick and bass.

**Implemented (patterns and sounds proposals):** the round-2 Mire (E minor, 84 bpm, half-time, warm melody) is now the Bulwark, unchanged; round 2's A-major Bulwark is gone. New Mire: 100 bpm, one E chord for three bars and C for one, a syncopated kick (5–6 per bar), a sawtooth sub bass hitting with the kick through a low filter and pumping hard (`pump` 0.6), the heaviest sub and longest kick (new `kickWeight` per song), hardly any melody (a low two-note call every 4 bars), a low root-and-fifth stab instead of an arpeggio. The Umbra is unchanged.

**Tested:** `npm test` 391 pass (the character test now checks the Mire kicks the most, has the most bass notes and less than half the melody notes of the others). Rendered all three in headless Chrome: no errors, peaks 0.26–0.43, layer 0 quiet. Previews in `build/song-previews/`.

**Not tested:** how they sound to the owner. Note the Bulwark was meant to be "high energy"; it is now the calm, melodic song by the owner's choice.

### 103. The Mire, round 4: slower and industrial (2026-12-04, branch `origin-runlog`)

**Owner:** make the Mire a little slower and more industrial, with mechanical sounds.

**Implemented (proposals):** 100 → 88 bpm, swing removed (machines keep straight time). A machine kit for the Mire only (`Song.metal`): hats become clockwork ticks (two short high pitched clicks, no noise) on every 16th; the clap becomes a metal slam (an inharmonic FM plate over a dull thud); the percussion becomes short metallic clanks (FM ratio 3.73) in a press-like rhythm, an octave higher; the open hat becomes a quiet low piston hiss. Kick, bass, pad and the rest are as in entry 102. The Bulwark and the Umbra are unchanged.

**Tested:** `npm test` 391 pass; rendered in headless Chrome, no errors, peaks 0.27–0.43 (as before). Preview `build/song-previews/mire.wav`.

**Not tested:** whether it sounds industrial enough to the owner.

### 104. Third logged playtest: prey never kill, big prey are surrounded, safe light zones, infectious toxic zones (2026-12-04, branch `origin-runlog`)

**The owner's run** (FLOW.exe `d5c8bbd`, 100 fps): quit after 8:23 at level 5, 11.9x the start size, 0 duplicates; 5 reorganizations; 53 lost (22 hunter, 22 prey, 9 hunger); light 6:57 (39 lost), dark 1:21 (13), toxic 0:04. Owner: "definitely easier", still could not get far.

**Owner decided:**
- Prey can't kill you, even if they're bigger than you. If a prey is bigger than you, your duplicates surround it the way they surround a carrier.
- In a light zone it should be very hard for any duplicate to die. The exceptions are a loose predator, or surrounding a prey with too few duplicates so they wither before killing it.
- Dark zones are fine: they are where you get mutations once the light zone has built up your group.
- Toxic zones are almost a choice: very easy to grow in (lots of prey, lots of smaller enemies), but almost impossible to enter without catching a toxin.
- The menu revamp (auto fullscreen, settings, handling cursor) is running in its own session on its own branch.

**Implemented (rules as decided; numbers proposals):**
- **Prey never eat a duplicate or hurt the main cell.**
- **Big prey** (prey the main cell can't eat) are engaged like a carrier when the main cell comes near: the duplicates surround it.
  - Health: `bigPreyHpPerSize` 1.2 x size².
  - It wears the duplicates down at the carrier rate, so too few of them wither. That loss is logged as `prey`.
  - While surrounded it can barely move (`bigPreyHeld` 0.2).
  - When it dies, the duplicates on it eat it: the meter fills, their hunger resets, and they grow toward dividing.
- **Light zones:** hunger runs at 15% (`zoneHunger` 0.15/1/1, by where the main cell is).
- **Toxic zones:**
  - Prey 0.15 → 1.8 (more than dark).
  - Hunters 0.7 → 0.95, but at 55% of the size (`zoneHunterSize`), so many are food.
  - Toxic water: each healthy duplicate catches a toxin at `toxicWaterInfect` 0.07/s times the zone's weight (immunity and Purifier still protect).
  - Still no food and no antidotes. Antidote carriers are now ruled out wherever the water is mostly toxic, not just scaled down.

**Tested**
- `npm test` 394 pass. New tests:
  - Prey never eat a duplicate.
  - Withering on a surrounded big prey is logged as prey.
  - Eight duplicates surround and eat a big prey without losing one.
  - After 30 s in toxic water over 70% of duplicates are infected, and none in light.
- Two zone tests now follow the new toxic rules.
- **Balance bot** (4 seeds x 10 min, same bot as entry 99), before vs after:
  - Losses per 10 min: 126 → 86.
  - Losses by cause: prey 56 → 0, hunger 108 → 75, hunters 331 → 246, toxic 1 → 17 (it wanders into toxic water).
  - Reorganizations 22 → 25.

**Not tested:** how surrounding big prey feels and reads on screen (it has no special look; the prey pulses while worn down); whether toxic zones now feel like a real choice.

### 105. Menu revamp: canvas menu, handling cursor, settings, auto fullscreen (2026-12-04, branch `origin-menu` off `origin-runlog`)

**Owner:** "i want the game to auto full screen, i want a polished settings, i want the menu to be simple with a little cursor that moves with the same handling as the cell. make the menu simple but look good, i dont want gameplay in the background, or any simple text boxes. it should be cool to look at."

**Implemented:**
- **Menu on the canvas** (`src/ui/Menu.ts`, replaces the HTML menu): no page buttons, no gameplay behind it (the title showcase of ORIGIN is gone; the game waits unseen while paused). Words in thin, widely spaced capitals; the item the cursor reaches opens up inside a wobbling liquid membrane with two orbiting electrons, and a click chooses it. Opening the pause menu dissolves the game's last frame into it (0.45 s); leaving dissolves back. **Proposal:** the look and timings.
- **Items (proposal):** title: Play, Settings, Lab, Quit (desktop only). Pause: Continue, Skip the intro (during the opening), Restart, Settings, Main menu, Quit (desktop only). The old "ORIGIN" item became Play; Lab is now only on the title (reach it from the pause menu through Main menu). The ORIGIN edition: title Play, Settings; pause Continue, Skip the intro, Restart, Settings; it now opens on the title and starts its run log on Play.
- **Cursor:** a small cell (membrane that stretches with speed, lagging nucleus, droplet trail) driven by `HandlingModel` with `DEFAULT_HANDLING`, used unchanged, same unit scale as the stages. Items react to the cell's position, not the raw pointer.
- **Backdrop** (`src/ui/MenuBackdrop.ts`, proposal): two layers of slow blobs in ORIGIN's deep blues and teals, melted together (blurred and sharpened on a small canvas, drawn large), a lit rim on their upper-left edges, rising motes, vignette and moving grain; the layers lean slightly with the cursor.
- **Settings screen**, drawn the same way: Volume, Music, Sounds (0–100%, step 5), Resolution (50–100%), Mouse speed (0.5–2×), Fullscreen (on/off pill), Back. Sliders are a line of light with a liquid bead: press on a row and move the cell; Left/Right arrows step the row the cell is on. Escape goes back. Everything applies live and is saved (`src/ui/Settings.ts`, localStorage `flow.settings`; pure rules plus `SettingsStore`). **Proposals:** the list, ranges and defaults (all 100%, fullscreen on).
- **Audio:** `AudioManager.setVolumes`: master on the master gain (100% = the old 0.8 level), a new music bus that all generated music and layer files go through, the sound-effect bus. At 100% nothing sounds different from before.
- **Resolution:** `Renderer.resolutionScale` multiplies the pixel ratio; the GPU view follows the canvas size as before.
- **Mouse speed:** `MouseInput.sensitivity` scales mouse movement while the mouse is captured (during play). With an uncaptured cursor (the menu, the lab) the system cursor's own speed applies; the handling itself is untouched.
- **Fullscreen** (`src/ui/Fullscreen.ts`, `desktop/main.cjs`): FLOW.exe opens fullscreen; the page switches it through `app://flow/__window/fullscreen` and Quit closes through `/__window/quit` (so the run log is still saved on close). F11 is now handled by the page and flips the setting; leaving fullscreen maximizes the window. In a browser, fullscreen starts on the first click (browsers need a gesture) and again on a later click if it was left; in Chromium the Escape key is kept for the game while fullscreen (holding Escape leaves).
- While the menu is open it takes every click (capture listeners), so nothing reaches the stage or captures the mouse; a choice runs on the next frame, so the click never reaches a stage it creates.

**Tested:** `npm test` 403 pass (new `tests/settings.test.mjs`, 9 tests: defaults, broken saves, clamping and snapping, slider round trips, formatting, the store saving and notifying, storage that throws, menu and settings layouts fitting several screen sizes, hit testing). In the app's browser pane (Chromium, 1024×768 and 800×600): title, hover, Settings, a slider dragged with the cell (resolution 50% → 100%, canvas resized live, saved), Play into ORIGIN's opening, Escape into the pause list, the ORIGIN edition's title, Play and pause; no page errors (only the known 404 for `build-info.json` when `npm test` built `dist/`). Fixed while looking: a bright band and a dark seam where blobs met the screen edge.

**Not tested:** the feel and look in motion on the owner's screen, sound levels by ear, fullscreen in FLOW.exe (switching, F11, Quit saving the run), fullscreen and Escape in a real browser tab, mouse speed in play, a slow PC at 50% resolution, the ORIGIN `.exe` edition. FLOW.exe rebuilt (see below) but not run by me.

**Known issues / notes:** OriginStage's `showcase()` is now unused (left in place; OriginStage is the other branch's area). If a browser refuses fullscreen, the game just stays windowed.


### 106. Mutation looks and movement: shaped carriers, ooze, darker plague, jerky frenzy, heavy bloat (2026-12-04, branch `origin-mutation-looks` off `main`)

**Owner asked for (looks and movements decided; every size, colour and number is mine, a proposal):** carriers with unique shapes to tell them apart; cleanser a plus; glow glowing; spikes spiky; magnet carrier with a magnet ring; shell shaded as a shield, carrier too; tendrils with visible little tentacles (what latches onto cells); contagion oozing and leaving a trail of ooze; plague much darker; frenzy very sporadic movement; bloat heavy drag and little idle movement.

**Implemented**
- **Body shapes in the liquid layer** (`LiquidPack.ts` `FORM`, `formRim`; `LiquidBody.form`/`spin`): the cleanser's body is a slowly turning plus (two crossed bars), spikes' body has nine points. Both duplicates and carriers.
- **Carriers wear their mutation's parts** (they wore none before): spikes, magnet rings, shell, tendrils and the rest, scaled to the carrier. Glow carriers glow like glow duplicates. Antidote carriers and the opening's carrier are unchanged.
- **Parts redrawn:** shell is a thick pale shield with a dark lower-right and a lit upper-left arc; tendrils are six waving tentacles from the rim (the old threads to latched cells stay); cleanser has a small white plus at its heart that turns with the body (the orbiting crosses are gone); contagion has drops swelling on its rim and running off, and drops a trail of green-brown ooze that lingers 2–3 s (stage only, `ooze()`).
- **Plague** duplicates are drawn in a much darker version of their design with a dark red heart.
- **Movement (sim):** frenzy duplicates get random kicks (`frenzyTwitchRate` 5/s, `frenzyTwitch` 260 units/s) and shiver; bloat duplicates follow on a weaker, overdamped spring (`bloatSpring` 0.35), sway a fifth as much (`bloatSway` 0.2), have drag (`bloatDrag` 2.5/s), and their liquid wobbles at 30% speed.

**Tested:** `npm test` 405 pass. New: frenzy is far jerkier and travels more than a plain duplicate, bloat travels less than 60% as far; the plus has four long arms and narrow diagonals, spikes have nine points. Headless Chrome in the lab: one carrier of each shaped kind and a duplicate of each changed kind, no page errors; screenshots checked (plus, spikes, glow, magnet ring, shaded shell, tentacles, ooze, dark plague all show).

**Not tested:** how they read at real play size and in motion; whether plague is now too dark against dark zones; the old 2D look (lab P) does not show the carrier parts or shapes.

### 107. Mutation looks round 2, and the pause pop-up (2026-12-04, branch `origin-mutation-looks`)

**Owner (after entry 106):** plague should keep some of the dark green toxic look, only a little darker, and keep the red; tendrils' tentacles should come from the liquid itself, reaching out as long tendrils toward other cells, not a set shape; leech and camouflage must be easier to tell apart; the cleanser's plus less obvious, more of a blobby plus; the pause menu should be a pop-up, not the full-screen menu.

**Implemented (proposals for every number and look):**
- **Plague:** its toxic design darkened (red x0.42, green x0.55, blue x0.38), so it stays a dark toxic green, with a red nucleus and heart.
- **Tendrils:** the drawn tentacles are gone. The liquid rim itself reaches out (`reachRim`, `LiquidBody.reach`): up to 3 tendrils for a duplicate, 4 for a carrier, toward the nearest duplicates within reach, as long as the gap (up to 2.4 radii), swaying. With nobody near, three short tendrils probe the water. The latch threads stay.
- **Leech:** a sucker mouth at the front (dark red, red rim, six teeth, throbbing).
- **Camouflage:** the body is blended 60–95% toward the water's blue, flickering, with no colour halo, a few dappled blotches and a broken, shimmering outline.
- **Cleanser:** the plus goes only 55% of the way from round (`formRim`) and keeps the liquid wobble; the white plus at its centre is gone.
- **Pause pop-up** (`Menu` `popup`, `pauseLayout`): Escape in a game shows a small panel ("PAUSED" and the items) over the frozen game, blurred and dimmed; the full title screen is only for the title and Main menu. Settings from the pause menu still use the full settings screen over the paused game.

**Tested:** `npm test` 406 pass (new: a tendril reaches toward its target and nowhere else; the plus test follows the softer shape). Headless Chrome: lab screenshots of each changed duplicate and carrier, and the pause pop-up over a running ORIGIN, no page errors.

**Not tested:** how tendrils look in motion when many cells move (they retarget each frame); whether camouflage is now too hard to see.

### 108. Title, leech redone, and the microscope opening (2026-12-04, branch `origin-mutation-looks`)

**Owner asked for:**
- Remove the "the progression of life" text from the main menu.
- Make FLOW big, in a simple thick font.
- Redo the leech design entirely.
- New start to the opening: an animation that looks like zooming in on a microscope, until it is fully black, then pop! your white cell appears and the intro starts.

**Implemented (looks and timings are proposals):**
- **Title:** the subtitle is gone. FLOW is 190 units tall, weight 900 (Segoe UI Black, then Arial Black), widely spaced, with a soft teal glow and a gentle breathing.
- **Leech** (the mouth with teeth is gone):
  - A long worm-like body along its heading (`FORM.leech`: an ellipse 1.5 x 0.66, the tail end a little fuller).
  - Six segment rings that ripple back along it, and blood drops travelling from front to back.
  - A round sucker at the tail.
  - Its colours are drawn halfway toward a dark blood red, on duplicates and carriers.
- **Microscope** (`Microscope.ts`, OriginStage `microscope`):
  - On a fresh ORIGIN start, before the opening, a small bright eyepiece circle full of pond-water cells and diatoms swells to fill the screen.
  - The view magnifies and hunts for focus. The light fades over the second half of the 5.5 s zoom, then 1 s of black.
  - Pop: a two-tone pop sound and a white ring, and the white cell is there in the opening's fog.
  - A click hurries it into the black.
  - The lab, Skip the intro, Restart and the showcase skip it.

**Tested:**
- `npm test` 408 pass. New `tests/microscope.test.mjs`: the light only fades, it is black before the pop, the pop happens exactly once, and a click hurries it without skipping the pop.
- Headless Chrome: title screen, five frames of the microscope (bright field, dimming blur, black, the white cell after the pop), and moving leech duplicates and a leech carrier in the lab. No page errors.

**Not tested:**
- How the zoom feels at full speed, and the pop sound by ear.
- The microscope plays on every fresh ORIGIN start, including Play from the title. Owner to confirm.

### 109. The microscope intro, redone (2026-12-04, branch `origin-mutation-looks`)

Owner asked: "really up this intro, it should go super quick as if its zooming in and in on more and more smaller layers of atoms and cells... eventually it zooms into one cell and goes completely black for like 2 seconds. and then pop!"

**Implemented** (`src/stages/origin/Microscope.ts`, rewritten; looks and timings are proposals):
- One continuous zoom through seven painted layers, each hidden inside a small part of the one before: the slide (pond cells and diatoms through the eyepiece) → one cell (membrane, mitochondria, vesicles, reticulum folds, nucleus with pores) → its nucleus (chromatin threads, a bright DNA coil) → a DNA double helix with coloured rungs → an atom (electron orbits, nucleon cluster) → the atom's nucleus (big shaded nucleons) → one dark cell with a teal rim that the zoom flies into.
- Each layer fades in inside its container as it grows on screen; layers whose container already covers the screen are skipped (cheap at any depth).
- Timing: 4.6 s zoom that starts gently and rushes (speed streaks grow with it, the eyepiece rim falls away early), then black: the screen is inside the dark cell from about 3.7 s, plus `black` 1.2 s after the zoom, so about 2 s of black, then the existing pop (white ring, two tones) and the opening. A click still hurries it to just before the pop.

**Tested:**
- `npm test` 408 pass (the two microscope tests still hold with the new timing).
- Headless Chrome: frames at 0.3–4.5 s showing every layer (slide, cell, nucleus, DNA, atom, atom's nucleus, the dark cell, black). No page errors.

**Not tested:** how the rush feels at full frame rate, whether 4.6 s is the right speed, the length of the black, and the pop by ear. Owner to playtest.

### 110. The intro through glass, longer and on the GPU; the hold sign (2026-12-04, branch `origin-mutation-looks`)

Owner asked: "add like a glassy filter, where nothings really in focus for the whole intro, before the white cell pops up. also extend the intro and upgrade it, make it look visually much better. also add a left click hold prompt (no text just a icon to make it clearer) in the intro when you need to reorganize."

**Implemented** (looks, timings and sizes are proposals):
- **The zoom is drawn by shaders now** (`MicroscopeShaders.ts`, replaces entry 109's 2D drawing): ten layers instead of seven: slide, cell, nucleus, a thread of beads, DNA, molecules, an atom, its burning heart, a last swirl of light, one pale cell that is black inside. Specks rush past at many depths.
- **Glass:** the whole zoom is seen through uneven glass and never comes into focus (a round lens blur that drifts in and out, colours splitting toward the edges, bending, a soft sheen, outward smear with speed). Your white cell is the first sharp thing on screen.
- **Length:** 9 s of zoom (was 4.6), in lunges, one per layer, then about 2 s of black, then the pop. A fresh click still hurries it; a button still held from pressing Play no longer does.
- **Hold sign** (`HoldPrompt.ts`): at the opening's last step a small mouse icon shows under your cell, its left button lit and going down while a ring fills, over and over. While you really hold, the ring is your own hold. It goes when the group fuses. This is a small exception to "no HUD", asked for by the owner, only in the opening.
- One shader program per layer, prepared in the background from the title screen on. As one program it left about 4 s of black before the intro.
- Without WebGL 2 the intro is only a fading light.

**Tested:**
- `npm test` 411 pass (new: only a fresh press hurries, the zoom only goes in and ends in black even on a 21:9 screen, the hold gesture).
- Headless Chrome on the owner's graphics card at 1280x800: every layer in stills, the pop, the sign on its own and during a real hold (which then reorganized). The whole intro in real time: median frame 10 ms, 95% under 15 ms, longest 25 ms. No page errors. The hold step was reached by jumping there, not by playing the opening through.

**Not tested:** how the rush and the glass feel in motion, whether 9 s is the right length, full-screen frame rate on the owner's monitor, and slower graphics cards.

### 111. Movement update, restart fix, mouse sensitivity (2026-12-04, branch `movement`, off `origin-mutation-looks`)

Owner asked: restarting during the intro spawned nothing, "restart should always just put you into a game right after the intro"; "a big movement update... less clunky... polished, smooth, and adaptive"; a mouse sensitivity setting.

**Restart:** the intro keeps the world calm (nothing spawns) and Restart threw the intro away without ending that. It now always starts the open game, also from inside the zoom or the opening. The cell also starts at rest.

**Movement** (the owner asked for this change to the shared handling; numbers are proposals, earlier owner-tuned values in brackets):
- `HandlingModel` reworked, same inputs, outputs and sliders, so every stage and the menu cursor get it. The hard limits (speed cap, acceleration cap, turn limit) became soft ones, light and heavy blend instead of switching, the pointer moves through a frame instead of jumping, and the flow takes 25% of the pointer's own motion along. A reversal brakes straight through instead of swinging round.
- Defaults: acceleration 18000 (10000), ease distance 90 (75), drag 0 (0.8). Top speed 1060, turn rate 32, precision 0.6 and heavy range 500 are unchanged. Saved developer sliders start afresh (`flow.handling.v2`, `flow.camera.v3`).
- The response time is a fixed share of the approach time, so the old known limitation (ringing round the pointer at extreme sliders) is gone in the settings tested.
- Camera (`core/camera/FollowCamera.ts`, ORIGIN and HUNT): still rests near the middle, then is drawn along smoothly in every direction alike, with a little mass. Catch-up 5 (8).
- Pointer leash (ORIGIN, mouse captured): the pointer stays within 340 units of your cell, so turning round answers at once and full speed is possible in every direction. The divide/reorganize camera kick no longer tugs at the steering.
- Duplicates in formation take along 55% of your velocity (`followCarry`).

**Mouse sensitivity:** the old "Mouse speed" setting, renamed and widened to 0.2–3×. It only works while the mouse is captured, and that only happened on the first click inside the game; now Play, Continue and Restart capture it at once (with one retry, since browsers refuse just after Esc).

**Tested:**
- `npm test` 415 pass. Two handling tests were loosened on purpose (weight no longer switches in one frame; a first frame may reach half of top speed instead of a fifth). New: no ringing at 32 extreme slider combinations, a flick without jolts, the camera, the leash and sensitivity.
- Model, old against new, scripted hand flicks of 20–600 units: same time to get there (0.09–0.55 s; old 0.10–0.56), full speed the other way after a flip 0.17 s (0.25). Largest camera jolt on a reversal about a sixth of the old one. Trails a little more when the pointer circles faster than top speed (54 units, was 38).
- Simple bot, 6 seeds of 10 minutes: 25 duplicates lost per 10 min (old 26), 3.2 reorganizations (2.7), group a third closer at speed.
- Headless Chrome: restart from the zoom and from the opening both fill the world; settings screen; steering with a simulated captured mouse; median frame 10 ms.

**Not tested:** how it feels in the hand (the whole point), HUNT played with the new handling and camera.

### 112. Movement from scratch, lab room and pause, normal menu cursor (2026-12-04, branch `movement`)

Owner, on entry 111: "its not good enough, i need you to do a full movement revamp. do it from scratch." Also: the lab's play area must not overlap the settings, right click in the lab pauses and frees the mouse for its menus, the old, the current and the new movement as choices in the lab, and a normal cursor in the menu.

**What was wrong with both older ones (my reading):** the pointer was an invisible spot on the screen while the camera sometimes rested and sometimes scrolled. The same hand position meant "stop there" one moment and "keep going" the next, and the scrolling itself changed the steering.

**New movement** (`FlowMotion.ts`; the idea and all numbers are proposals):
- The captured mouse moves an aim that lives in the world around you, up to 320 units away; the camera cannot change it.
- Within 130 units the aim stays put: a small hand movement is an exact step. From there to 256 units it is carried along more and more: a flick throws you onward. Beyond that it travels with you: a steady cruise until the hand brings it back.
- Pulling back counts up to 60% more, and when you glide past the aim it comes with you, so you slide to a stop and never spring back.
- Turning is quicker than speeding up (it carves and keeps its speed), braking is quickest. Small moves answer quicker than big ones.
- Camera (`GlideCamera.ts`): always gliding with you, looks a little ahead at speed, no edge where it starts or stops. The opening keeps its still camera.
- A small soft light shows the aim while the mouse is captured; it fades out as you stop. **Proposal, an addition to the world: easy to remove.**
- Duplicates in formation take along 75% of your speed.
- HUNT uses all of it too; a fish travelling on a held aim is not "idle".
- Without a captured mouse (a browser that refuses) it steers to the cursor with the same motion.

**Structure:** `HandlingModel` is still the one shared model and reads the same for every stage; how it moves is one of three styles in `Movement.ts` (`classic` = the owner-tuned one from before entry 111, `smooth` = entry 111, `flow` = new), each with its own numbers, sliders, camera and group feel. `Pilot.ts` joins mouse, handling and camera for ORIGIN and HUNT. Camera settings moved to `core/camera/CameraSettings.ts`, with "The movement's own" as default. Saved sliders start afresh, per style.

**Lab:** Play → Movement: Old / Previous / New; the choice is remembered **and used in the real game too**. The ORIGIN-only edition always plays New. The game's picture now keeps clear of the panel on the right and of the slider panels on the left while one is open; `Tab` gives the space back. The mouse is captured in the lab as in the game. Right click pauses, shows a note and frees the mouse; right click again or a click on the game plays on (that click does nothing else). Opened by its address, the lab waits paused. The lab's panel is hidden behind the title screen.

**Menu:** the normal mouse cursor (a hand over a choice); the cell cursor is gone.

**Tested:**
- `npm test` 438 pass (new: the general handling tests run on all three movements; exact steps, throws, cruise, braking without springing back, carving, frame rates, slider extremes, the aim waiting during a dive, the gliding camera).
- Model with scripted hand movements: 10–100 units land within 1 unit; 250 lands at 335; a held push cruises at 99% of top speed; pulling back 200 units stops in about 0.26 s; a right-angle turn never drops under 73% speed. A full reversal swings you at most about 245 units from the middle.
- Simple bot, 6 seeds of 10 minutes: 19 duplicates lost per 10 min (classic 27, smooth 25), 2.2 reorganizations (2.5, 3.2).
- Headless Chrome with a simulated captured mouse: lab pause, resume, all three movements, both slider panels, Tab; title cursor; the opening, a run, braking; HUNT cruising, leaping and diving. No page errors.

**Not tested:** how it feels in the hand (the owner's call), and long play with it.

### 113. Main movement chosen, white dot cursor (2026-12-04, branch `movement`)

Owner: "make the last improved movement the main one, but still leave the 'old' one and the 'experimental' one in the lab. also make a cursor for the menus just dont give it handling, it should still look like a little white dot."

**Implemented:**
- The game plays entry 111's movement (`smooth`, "Main" in the lab) with its own camera and group feel. "Old" (`classic`) and "Experimental" (`flow`, entry 112) are lab choices, remembered for the lab **only**: the game, HUNT and lab jumps always play Main (proposal; before, the lab's choice counted everywhere).
- Menu cursor: a little white dot with a faint glow, slightly bigger over a choice. It is the system's own cursor image, so it sits exactly on the mouse.

**Tested:** `npm test` 438 pass; headless Chrome: the dot loads and changes over a choice, the lab remembers Experimental while the game and HUNT stay on Main, no page errors. **Not tested:** the dot's size and look on the owner's screen.

### 114. Version 0.10.0 and a critical review (2026-12-04, `main`)

Owner: "merge it into main and give it an official version number", and a critical, creative look over the whole game.

- `movement` merged into `main` (entries 106–113); it and `origin-mutation-looks` deleted.
- **Version 0.10.0** (was the placeholder 0.0.2; the number is a proposal: the roadmap milestones ran to 0.9). It shows small in the title screen's corner and is in every run log. Tag `v0.10.0`.
- `Documents/REVIEW_0.10.md`: critique and ideas, from the run logs, the rules and screenshots. **Nothing in it is decided.**

### 115. The mutation tree (2026-12-04, branch `mutation-tree`)

Owner asked for a large upgrade to mutations, and called it "all just ideas for right now":
- A cap of about 4 starting mutations.
- Mutations bond in pairs into complex ones, and the complex ones bond into a final hybrid that affects the main cell.
- Passives on every mutation.
- The same kind can be taken more than once.
- 5 healthy kinds (spikes taking in flagella, shell taking in camouflage, glow taking in magnet, cleanser, tendrils) and 3 toxic (plague, parasite, frenzy).
- A better way to see the DNA, with icons if needed.

The full design is in `Documents/MUTATION_TREE.md`. **Everything below is a proposal** except the direction above.

**Implemented**
- `Mutations.ts`:
  - `ALL_KINDS` keeps the old order, so seeds and looks don't move.
  - `HEALTHY_KINDS`/`TOXIC_KINDS` are now the 5 + 3 active kinds; `RETIRED_KINDS` lists the 7 that no longer appear in the world.
  - Spikes, shell and glow carry the merged effects.
  - The tree: `DNATree`, `treeStep`, `complexOf` (both parents; one kind twice ×1.5; healthy + toxic is tamed, so not infected but keeps the drawback), `COMPLEX_NAMES` (all 36 pairs), `PASSIVES`, `MAIN_POWERS`/`GROUP_POWERS`, `finalPowers` (share of the leaves; four of a kind ×1.5), and `birthPool`.
- `OriginSim`:
  - `dna` tree. `genes` is now the leaves listed by kind.
  - A reorganize bonds what was waiting, then writes one leaf: the kind most of the group carried.
  - Every duplicate gets the leaves' passive plus the final hybrid's group part.
  - `effects(main)` is the final hybrid's power:
    - eats nearer its size, or bigger with frenzy
    - bites can fail (thorns)
    - armour softens the meter loss
    - the main cell lures prey and pulls food
    - it cleanses duplicates near it
    - reattach reach
    - extra births with plague
    - more meter with parasite
  - The final hybrid calls the boss; full DNA no longer does.
  - The old hybrids no longer form.
  - Purify and erosion remove a leaf that has not bonded yet.
  - Plague division also works for tamed complexes.
  - The `fuse` event's `hybrids` now lists the new bonds' names, and `finalHybrid` names the final.
- Fix found on the way: cached effects did not refresh when `toxicScale` changed. A plague cell could divide by the old strength for a step.
- `DnaTree.ts` (new): the faint icon tree in the bottom-left corner.
  - It brightens for 4 s on a change and while holding, and is hidden until the first leaf.
  - A gold link pulses where a bond is waiting.
  - Each glyph has its own shape.
- `OriginStage`:
  - Complex duplicates wear both kinds' parts.
  - A bond plays the gold ring and chord; the final hybrid gets a bigger ring and a longer chord.
- Lab: the "DNA tree" group (Add leaf, Bond, Random full tree, 4× picked full, +3 of the top, Clear DNA); the Info tab shows the leaves, complexes and the final hybrid's powers. The old hybrid buttons are gone.
- Tests: `tests/hybrids.test.mjs` was rewritten for the tree (10 tests). The DNA tests in boss, mutations and origin were updated for the tree.

**Tested**
- `npm test`: 438 pass, 0 fail.
- In the lab, in a browser: a random full tree and births of the top of each branch work; the corner tree draws with its glyphs; no console errors.

**Not tested**
- How it feels in a real run: pacing (about six reorganizes to a full tree), whether the passives and powers are noticeable or too strong, whether the corner tree reads at a glance, and what calling the boss on the final hybrid does to the run.
- The tree's look at real screen sizes beyond one check.

**Known issues**
- Dead code remains for the old hybrids (`HYBRIDS`, `cell.hybrid`, `giveHybrid`) and the retired kinds' behaviours. It is harmless, and can be removed once the owner approves the tree.
- `dnaMax` in OriginConfig is now unused.

**Next**
- Owner playtest in the lab and in a run.
- Open questions are in `MUTATION_TREE.md`.
- **Same day, planning only (owner):** wants only 4–8 final hybrids, each changing how the group is controlled and giving an ability. A proposal was added to `MUTATION_TREE.md`, "A small, fixed set of final hybrids": the final hybrid is the family the four leaves lean toward. There are six families: Spear, Bastion, Lantern, Serpent, Garden and Blight. Each has a formation and a right-click ability, and two toxic leaves give a feral twist. Not built; the current build still makes a "{A} {B}" final.
- **Planning round 2 (owner, same day):**
  - **Owner's rules:** plague locks the DNA (only plague after it), and its final is Pandemic (all births plague). Any parasite or frenzy gives Blight. One final is a single massive blob that never duplicates, is swarmed and slowly loses mass. The other finals should come from combinations, not base kinds. Hyper-mutations (the two-kind complexes) should each give a new duplicate ability.
  - **Proposal in `MUTATION_TREE.md`, "The plan, round 2":** four healthy finals chosen by the tree's shape. Leviathan is the blob (AAAA). Mirror is AB+AB. Chimera is four different kinds. Conductor is everything else.
  - Each final gets a right-click ability, and each of the 36 hyper-mutations gets its own duplicate ability.
  - Nothing is built yet.
- **Planning round 3 (owner, same day):**
  - **Decided:** keep Pandemic, Blight, Mirror and Leviathan (one per kind); remove Chimera and Conductor.
  - **Proposed in `MUTATION_TREE.md` "Round 3":** one main per run (spikes, shell, cleanser; plague as the toxic main) with supports (glow, tendrils; parasite and frenzy as toxic supports that lead to Blight). Each main has its own default final (Spear, Bastion, Garden), which fills the gap left by removing Chimera and Conductor. About 15 hyper-mutations instead of 36.
  - Not built.
- **Planning round 4 (owner, same day):**
  - **Decided:** main and support mutations (mains: spikes, shell, cleanser, plague). Only main carriers spawn until you have a main. Leviathan has 3 versions. Plague means only plague can change the DNA after it. The leaf is the kind most of the group carried. Repeats of the main are allowed. The ordinary finals are by category (attack, defence, support). Add a couple of supports.
  - **Proposed in `MUTATION_TREE.md` "Round 4":** bring back leech (attack) and spores (defence) as supports. The gate opens when a main is written into the DNA. Finals: Pandemic, Blight, Leviathan, Mirror, then by category (Spear, Bastion, Garden). 15 hyper-mutation abilities.
  - Not built.
- **Round 4 confirmed (owner):**
  - One main per run. The other main carriers wither and stop spawning once a main is chosen.
  - Plague can be caught but never written into the DNA after a healthy main.
  - Support pairs only add their effects together.
  - Leech and spores return as supports.
  - The rest of the round 4 plan is approved.
  - Next: rebuild the mutation tree on `mutation-tree` to match (not started).

### 116. The mutation tree, round 4 (2026-12-04, branch `mutation-tree`)

Owner asked to build the round 4 plan ("i want you to build it"). **Owner-confirmed:**
- **Mains:** spikes, shell, cleanser and plague, one per run.
- **Gating:** only main carriers spawn until a main is written into the DNA. Once you choose a main, the other main carriers wither and stop spawning.
- **Plague with a healthy main:** plague can still be caught but never enters the DNA.
- **Plague as the main:** only plague can be written after it, and its final is Pandemic (every birth is plague).
- **Blight:** any parasite or frenzy leaf.
- **Leviathan:** all four leaves are the main (3 versions). It has no duplicates, it is swarmed, and it slowly loses mass.
- **Mirror:** A B + A B.
- **Otherwise the category decides:** attack makes Spear, defence Bastion, support Garden, and a tie goes to the main's category.
- **Supports:** leech and spores return as supports.
- **Hyper-mutations:** main + main and main + support pairs get a new ability; support pairs only add their effects together.
- **Removed:** Chimera and Conductor.

**Proposals (all abilities, names and numbers):**
- The 16 hyper-mutation abilities and their names.
- The names of the support pairs.
- Each final's formation and right-click ability.
- Every new number in `OriginConfig` (the entry 116 block).
- The boss still comes when the final forms (`bossOnFinal`).

**Implemented**
- `Mutations.ts`:
  - `HEALTHY_KINDS` is now spikes, shell, cleanser, glow, tendrils, leech and spores.
  - New: `MAIN_KINDS`, `SUPPORT_KINDS`, `CATEGORY`, `mainOf`, `canWriteLeaf` and `pickLeaf` (the most carried kind among the kinds allowed).
  - `HYPERS` holds the 16 named abilities, listed in the table below.

    | Pair | Name | Ability |
    |---|---|---|
    | spikes + spikes | Thornback | quills |
    | shell + shell | Fortress | wall |
    | cleanser + cleanser | Panacea | sanctuary |
    | plague + plague | Outbreak | outbreak |
    | spikes + glow | Angler | decoy |
    | spikes + tendrils | Harpoon | tow |
    | spikes + leech | Bloodletter | bleed |
    | spikes + spores | Burr | burrs |
    | shell + glow | Pearl | hoard |
    | shell + tendrils | Coral | reef |
    | shell + leech | Clam | clamp |
    | shell + spores | Cocoon | shelter |
    | cleanser + glow | Halo | dawn |
    | cleanser + tendrils | Mender | mend |
    | cleanser + leech | Purger | purge |
    | cleanser + spores | Seedbed | rebirth |

  - Support pairs have names only. A healthy + toxic pair is "Blighted X".
  - `finalKindOf` checks the finals in the owner's order. `FINALS` holds each final's name, group behaviour and ability.
  - Under Pandemic, `birthPool` births plague only.
  - Passives were added for leech and spores.
- `OriginSim` gates carriers:
  - `carrierPool` limits which carriers spawn.
  - `witherOtherMains` makes the other main carriers wither when the main is chosen.
  - The opening's carrier is always a healthy main (`healthyMainSeed`).
- `OriginSim` gives each final a formation (`finalSlot`) and a right-click ability (`setAbility`, `stepFinal`):

  | Final | Formation | Right click |
  |---|---|---|
  | Spear | wedge ahead of you | lunges to the pointer |
  | Bastion | ring around you | hold to close into a shell that pushes hunters out and slows you |
  | Garden | — | plants the group at the pointer, where it feeds and cures; click again to call it home |
  | Leviathan | — | engulfs everything smaller in a wide mouth |
  | Mirror | half the group mirrors you through a pivot | swaps you to your mirror image |
  | Pandemic | — | bursts every plague duplicate; what it infects becomes yours |
  | Blight | duplicates ride enemies and steer them toward you | bursts every ridden enemy into duplicates |

  - Leviathan has no right-click; in more detail:
    - All duplicates fuse into mass when it forms, and anything born or gained later does too.
    - Its mass is capped at 5. Its size grows with sqrt(mass).
    - Every enemy hunts it, and hits take mass (`hurtMain`).
    - It drains slowly and gains mass from eating.
    - The spikes version gets thorns, the shell version armour.
- `stepHypers` runs the 16 abilities. On death, Thornback fires quills and Seedbed's rebirth brings a duplicate back.
- `OriginStage`:
  - Right click (E in the lab) triggers the ability.
  - New marks are drawn for:
    - the finals: plant, pivot, ring, lunge target, mouth;
    - decoys and burrs;
    - lines to towed prey;
    - plagued, held, bleeding and ridden enemies;
    - walled duplicates.
- `DnaTree.ts`:
  - New glyphs: one per final kind, a fang for leech, a ring of circles for spores.
  - When a final is ready, a mouse icon appears with its right button lit.
  - The tree stays bright for 10 s after the final forms.
- Lab:
  - The pickers are now "Mains (one per run)" and "Supports".
  - Buttons build each final (Spear, Bastion, Garden, Leviathan with the picked main, Mirror, Pandemic, Blight). Each fills the group to 16.
  - E is the right-click ability, and the Info line shows the final and its ability.
  - The boss does not come on a final in the lab.
- Tests:
  - `tests/hybrids.test.mjs` was rewritten with 16 round 4 tests: leaf rules, final order, withering, births, each final and the hyper abilities.
  - Carrier, mutation and boss tests were updated.

**Tested**
- `npm test`: 444 pass, 0 fail.
- In the lab, in a browser:
  - Spear lunges.
  - Leviathan becomes one blob with 0 duplicates.
  - Mirror forms its mirrored half, and E swaps.
  - No console errors.

**Not tested**
- Bastion, Garden, Pandemic and Blight were not watched live (only unit tests).
- None of the 16 hyper abilities was watched live.
- How any of it feels or balances in a real run:
  - whether gating makes the start too narrow;
  - whether the Leviathan's drain is fair;
  - whether right click is discovered without text.
- Audio for the abilities is the existing placeholder.

**Known issues**
- The old hybrid code, the retired kinds' behaviours and `dnaMax` are still unused. Clean up once the owner approves.
- The open questions in `MUTATION_TREE.md` (round 4, Open) still stand.

**Next**
- Owner playtests each final in the lab, then in a run.
- Merge into `main` only after that.
- **Same day (owner):** the lab now pauses on a middle click instead of a right click, so the game's right-click abilities work in the lab (E still works too). `main.ts` stops the middle click's autoscroll. `npm test` 444 pass; the click itself not tested in a browser.

### 117. Mutation tree follow-ups: bigger main cell, final looks, no reorganizing after the final (2026-12-05, branch `mutation-tree`)

**Owner asked for**
- hyper-mutations in the lab
- no DNA bubbles in the main cell (the corner tree shows the DNA)
- a different main-cell look for each final hybrid
- no reorganizing after the final; the left click may be used for the ability
- a table document of all mutations, hyper-mutations and hybrids
- no E key, mouse controls only
- a main cell that grows visibly and is much more prominent after each reorganize
- a much, much larger Leviathan

The looks, colours, growth amounts and the left click also triggering the ability are proposals.

**Implemented**
- **Removed:**
  - The DNA bubbles are no longer drawn: `OriginStage` no longer uses `GeneBubbles` or `paintedFixedGenes`. Both modules and their tests stay.
  - The E key is gone from the lab.
- **No reorganizing after the final:** `noFuseAfterFinal` means the group is never ready and a hold no longer teases.
- **Ability controls:** after the final, the left button also uses the final's ability. The right button always does. A short left click still gathers. The corner mouse icon lights both buttons.
- **Main cell growth:** `mainGrowPerLevel` 0.2 per level, up to `mainGrowMax` 2.6×, with mass growth on (`sim.mainScale`). The world still shrinks by the rest of the fused mass. A bigger main cell also eats bigger things (its reach follows its radius).
- **Leviathan size:** `leviathanScale` 3.5 × sqrt(mass) × `mainScale`.
- **Final looks:** each final gives the main cell a body shape (new forms in `LiquidPack`) and a tint (`finalLook`, `finalTint`):

  | Final | Colour | Shape |
  |---|---|---|
  | Spear | orange | point and fins |
  | Bastion | steel | battlements |
  | Garden | green | petals |
  | Leviathan | red, steel or pale by its main | lumpy with a mouth |
  | Mirror | violet | two lobes |
  | Pandemic | green | boils |
  | Blight | crimson | hooked thorns |

- **Lab:** a "Hyper-mutations (+3 each)" group with one button per hyper-mutation that has an ability (`HYPER_PAIRS`).
- **New document:** `Documents/MUTATION_TABLE.md`.
- **Tests:** the mass test now expects the main cell to grow. A new hybrids test checks that the group is never ready after the final and the Leviathan is over 4× a plain main cell.

**Tested**
- `npm test`: 445 pass, 0 fail, with the final numbers (Leviathan scale 3.5, tint 0.65).
- In the lab in a browser:
  - The Spear and the Leviathan forms appear. At scale 2.5 the Leviathan was about 4× a plain cell; it was then raised to 3.5.
  - The hyper-mutation buttons are present.
  - No console errors.

**Not tested**
- The Bastion, Garden, Mirror, Pandemic and Blight looks were not looked at live.
- How a big main cell plays through a run: balance and eating bigger things.
- The left-click ability in a run.

### 118. Menus revamped, hold to skip the intro, the gene lineage (2026-12-05, branch `menus`, off `mutation-tree`)

**Owner asked for**
- Blight and Pandemic swap main-cell looks (done on `mutation-tree`, commit caefaf8).
- A title screen in six equal columns, one per stage from left to right (ORIGIN, HUNT, BLOOM, …), very minimal and pretty:
  - each column grey until the cursor is over it;
  - only ORIGIN can be picked, and a click on it starts the intro;
  - FLOW written on it, a settings gear and the version.
- A little white circle as the cursor.
- During the intro, holding the left button brings up a small prompt in a bottom corner; holding long enough skips the whole intro.
- Escape pauses ORIGIN with a menu at the side of the screen (not a bubble in the middle): minimal, interactive.
- In the pause menu: Settings, a Lineage page about past runs and their genes, the Lab, Restart and Main menu.

**Decided by me, flagged as proposals**
- **Naming:** the third column is called **BLOOM**, as the owner wrote. The design documents call that stage BREATHE. Open question: is it renamed?
- **Each column's picture:**
  - ORIGIN: a cell with circling duplicates.
  - HUNT: a fish under falling light.
  - BLOOM: sun over a greening planet.
  - CIVILIZATION: town lights with a rocket.
  - EXPANSION: a constellation with a travelling star.
  - ALONE: a white void with drifting shapes.
- **Greyed-out stages:** they only brighten and show "NOT YET"; a click makes their name shiver.
- **ORIGIN's launch:** a click opens its column across the screen before the intro starts.
- **The skip:** after 0.35 s held, the ring fills over 1.8 s.
- **The pause menu:**
  - The edge line leans toward the cursor, and a small white cell slides to the item under it.
  - Settings and Lineage open beside the menu.
  - Resume and Quit (FLOW.exe) are also items.
- **Quit on the title:** a power mark beside the gear, in FLOW.exe only.
- **Lineage:**
  - Kept in browser storage (`flow.lineage`, 60 runs).
  - A run counts after 20 s or once it has written a gene.
  - The page shows a codex line (how many mutations, hyper-mutations and finals were ever found). Each generation lists its final, hyper-mutations and mutations, each with what it does.

**Implemented**
- **The menu** (`src/ui/Menu.ts`, rewritten):
  - The title columns and their art (`src/ui/StageArt.ts`: grey to colour through one `tone` function).
  - The side pause menu, the lineage page and white settings.
  - The cursor: a white ring that grows over anything clickable.
  - The ORIGIN-only edition keeps its list title.
- **`MenuLayout.ts`:**
  - New: `titleLayout`, `sideLayout`, `lineageLayout`.
  - `settingsLayout` can sit in a region.
- **Intro skip** (`src/stages/origin/IntroSkip.ts`): `OriginStage` runs it during the microscope and the opening (not in the lab or the title showcase).
- **Lineage:**
  - `src/stages/origin/Lineage.ts` is the record, the codex and the store.
  - `KIND_INFO` in `Mutations.ts` holds a line per kind.
  - `finalGlyph` is exported.
  - `main.ts` saves the generation:
    - when a run starts, stops or restarts;
    - every 10 s;
    - on page hide;
    - when the page is opened.
- **`main.ts` wiring:**
  - The six stages.
  - Pause items: Resume, Settings, Lineage, Lab, Restart, Main menu, Quit.
  - "Play", "Skip the intro" and the title's "Lab" are gone; the lab is reached from the pause menu.
- **Fix:** the menu stopped pointer events before `MouseInput` saw them. A click right after the mouse moved could therefore act at the old position: a gear click once started ORIGIN, and Back missed. `MouseInput.follow(e)` now takes the click's own position.
- **Tests:** `tests/menu.test.mjs` (4) covers the column and side layouts, the lineage record and codex, and the skip timer.

**Tested**
- `npm test`: 449 pass, 0 fail.
- In a browser:
  - The title draws six grey columns; ORIGIN turns to colour on hover; BLOOM shows "NOT YET".
  - The gear opens settings.
  - ORIGIN launches the intro.
  - Holding shows "HOLD TO SKIP" with its ring bottom-right and skips the intro.
  - Escape opens the side menu, and the cell marker follows the cursor.
  - Lineage shows "no generations yet". With two sample generations put in storage (removed afterwards), it shows the list, the codex and the gene descriptions.
  - No console errors.
- The browser pane was hidden for part of this, so animation timing there was throttled.

**Not tested**
- Feel and look at full speed and full screen.
- Settings in the side menu (it shares the title's code).
- Lab, Restart and Main menu from the side menu.
- Lineage after real runs, and in FLOW.exe.
- Quit.
- The edition's (FLOW-ORIGIN.exe) menu.

**Known issues**
- The lineage shows only as many generations as fit on screen (newest first). There is no scrolling yet.
- **Same day (owner):** the third stage keeps the name BREATHE; the title column now says Breathe (BLOOM was not a rename).

### 119. What's new, the lineage tree, all genes in the game (2026-12-05, branch `menus`; version 0.13.0)

**Owner asked for**
- Clicking the version number shows what is new in that version.
- A standing reminder to update the version and the what's-new notes with every update.
- The Lineage page as an actual drawn tree, stylistically connected and pretty, rather than text.
- The mutation table inside the game for now, reachable from Lineage. This is temporary.

**Owner rule (new):** every update raises the version and adds its notes. It is written in CLAUDE.md, and a test enforces the match. This replaces "raise it at each merge into `main`".

**Implemented**
- **Version numbers:** the unmerged work is numbered from `main`'s 0.10.0:
  - 0.11.0 is the mutation tree (entries 115–117).
  - 0.12.0 is the menus (entry 118).
  - 0.13.0 is this entry, and `package.json` is now 0.13.0.
- **What's new:**
  - `src/ui/WhatsNew.ts` holds notes for 0.10–0.13.
  - Clicking the version (title bottom-right, or the pause menu's bottom-left) opens a quiet card with that version's title and lines. Any click or Escape closes it.
  - The version brightens on hover.
- **Lineage** (`src/ui/LineageView.ts`, new; all of this is a proposal):
  - **Generations page:** a softly swaying stem of generations, newest at the top. The wheel scrolls it.
    - Each bud shows its final's glyph, or its first gene's.
    - Clicking a bud grows that generation's DNA as a tree. Four leaf nodes sit at the roots, branches curl up to the two hyper-mutation nodes (both parent glyphs inside), and gold branches rise to the final as a glowing crown.
    - Empty slots show as dashed rings.
    - Pointing at a node shows a card with what it does.
  - **All genes page (temporary):** every mutation, final hybrid and hyper-mutation, plus the support pairs, as nodes in the same style, each explained on hover.
- **Fix:** the lab's DOM panels stayed over the pause menu. They now hide while any menu is open.
- **Tests:** `menu.test.mjs` +1: the newest what's-new entry equals `package.json`'s version.

**Tested**
- `npm test`: 450 pass, 0 fail.
- In a browser:
  - The version card shows the 0.13.0 notes.
  - In the lab's pause menu, with three sample generations put in storage (removed afterwards):
    - Lineage draws the stem and the Spear tree.
    - Hovering Angler shows its card.
    - All genes shows every node.
  - The lab panel hides under the menu.
  - No console errors.

**Not tested**
- How it looks with many generations, and scrolling.
- The version card from the pause menu (only from the title).
- FLOW.exe.

### 120. The lab's dev view (2026-12-05, branch `menus`; version 0.14.0)

**Owner asked for**
- A dev view button in the lab.
- Mass shown for everything on screen: the main cell, duplicates, enemies, prey, and food too.
- Middle-click pausing the lab, then hovering anything, should show its information (hunger, mass, etc.).

**Decided by me, flagged as a proposal:** mass is radius squared (`massOf` in `OriginSim.ts`) — the same measure a reorganize already sums when it fuses the group's mass, so it is not a new idea, just exposed. Food (nutrients) had no radius field at all before this; `OriginSim.nutrientRadius(n)` gives it one, in the same scaled units as every cell and enemy's `radius`, so its mass is directly comparable.

**Implemented**
- `src/stages/origin/DevView.ts` (new, pure and tested): per-kind info text (`cellInfo`, `enemyInfo`, `nutrientInfo`, `trapInfo`) and `nearestTarget`, the hit test for what the cursor points at. Two drawing functions, `drawMassTag` (a small number under a body) and `drawInfoCard` (the hover card), are the only parts that touch a canvas.
- `OriginStage.devView` (a lab-only flag, like `showMarker`): when on, every frame draws a mass tag under the main cell, every duplicate, every enemy (prey, hunters, carriers, toxic cells, the boss and its minions), every bit of food, and every trap.
- While the lab is paused (`!this.input.locked`, true once a middle click frees the mouse — see entry 112), whatever the cursor points at also gets a full card: kind, mass, radius, and more by kind (hunger, growth, state and mutation for a duplicate; breeder/chaser, divides-in and generation for a hunter; health and attackers for a carrier; orbiting/minion/venomous for the boss; held, bleeding, plagued, ridden where any apply).
- Lab: a "Dev view" group in the Tools tab (key `V`) with a note explaining it.
- Tests: `tests/devview.test.mjs` (2): mass is radius squared, and `nearestTarget`'s hit test (including a minimum touch radius for small bodies like food).

**Tested**
- `npm test`: 452 pass, 0 fail.
- In the lab, in a browser: turned Dev view on; mass tags appeared on the main cell, duplicates, spawned food and a spawned hunter. Middle click paused the lab; hovering the hunter and the main cell each showed the right card, with the ring round the hovered body. No console errors.
- Unpausing hid the card in the running game; in this browser pane, pointer lock did not re-engage after an automated click (`document.pointerLockElement` stayed null), so I could not confirm here that it also hides on a real play click — this is a known limit of driving the browser by script, not a change to the logic (`if (this.input.locked) return;`), which only depends on the pointer actually being captured.

**Not tested**
- The carrier, toxic cell, prey and boss cards (the hunter and main cell were checked; the others use the same code path).
- FLOW.exe.
- Real pointer lock behaviour on unpausing (see above).

### 121. A Mass and Growth design doc, and a Show FPS setting (2026-12-05, branch `menus`; version 0.15.0)

**Owner asked for**
- A document explaining how mass, growth, duplicates and eating actually work.
- An option to display FPS in the settings menu.

**Implemented**
- `Documents/MASS_AND_GROWTH.md` (new): a reference doc tracing mass (`radius²`), per-cell growth and division, the reorganize meter and fuse, the mass-growth world-shrink mechanic (`rescaleWorld`, `mainScale`), and what a duplicate is worth — written from the current `OriginSim.ts`/`OriginConfig.ts` code, not from memory.
- `Settings.ts`: a new `showFps` boolean setting (default off), alongside `fullscreen` as the second boolean setting; `BooleanSettingKey` added so both are handled generically in `clampSetting`'s complement, `formatSetting`, `parseSettings` and `SettingsStore.set`.
- `Menu.ts`: a "Show FPS" row in the settings list (toggle, same style as Fullscreen); the fullscreen-only drawing/click branches were generalized to cover any boolean setting key.
- `main.ts`: a small `drawFps()` draws `${stats.fps} fps` in the top-right corner (the same `stats.fps` the lab's Info tab already computes twice a second) whenever `settings.values.showFps` is on; called after both the menu render and the in-game render, so it shows on the title screen and during play alike.

**Tested**
- `npx tsc -p .`: clean. `npm test`: 452 pass, 0 fail (no new tests needed; nothing here is a deterministic rule worth a unit test — it is a settings toggle and a draw call).
- In a browser: opened Settings, saw the new "Show FPS" row (toggle, off by default); turned it on and a "30 fps" counter appeared in the top-right corner immediately. No console errors.

**Not tested**
- FLOW.exe (rebuilt for this version but not opened).
- The counter during actual gameplay (only checked on the settings screen itself, where the number still reflects the real frame rate via the same `stats` object the game uses).

### 122. Hyper-mutations round 5: full lab visibility, several reworked, five new pairs, plague's special status (2026-12-05, on `main`; version 0.16.0)

**Owner asked for**
- Every hyper-mutation readable in the lab, the same little text-box-on-click the plain kinds already have — not just the ones with an ability.
- Panacea (Cleanser+Cleanser) to make its carrier fully immune.
- Thornback renamed Quils: instead of a burst on death, an automatic, always-on ranged attack while enemies are near, shrinking what it hits and killing it outright once small enough.
- Halo (Cleanser+Glow) to draw nearby toxic enemies in and convert what it catches into a duplicate (on top of its existing toxic-water immunity).
- Mender (Cleanser+Tendrils) to continuously share nutrients (hunger) between nearby duplicates instead of a single periodic full feed.
- New hyper-mutations for frenzy and parasite: "Happy Parasite" (any healthy main + parasite, a buff), "Happy Frenzy" (any healthy main + frenzy, a buff), parasite+parasite and frenzy+frenzy (same-kind debuffs), and frenzy+parasite (a third debuff).
- Plague is not really a main: shown in its own colour and last in the Lineage kinds list, labelled "special"; catching it at any point turns every leaf already written to plague.

**Implemented**
- `Mutations.ts`: `ALL_HYPER_PAIRS` (every pair, for the lab) alongside the existing `HYPER_PAIRS` (ability-bearing pairs only, for Lineage). A `COMPLEX_OVERRIDES` mechanism lets specific named pairs tweak their summed effects beyond the generic add — used for Happy Parasite (removes the parasite drawback, adds a little group feeding) and Happy Frenzy (adds armour instead of a drawback), and for the three new debuff pairs (frailty for the two parasite pairs, more drift for Rabid).
- `canWriteLeaf` and a new `applyLeaf(t, k)`: plague can now be written as a leaf at any point, even with a different main already established. When it lands that way, it converts every leaf already in the tree to plague in place (wiping any bonded complexes and final) rather than consuming a leaf slot; `treeStep` (real reorganizes) and `addToDNA` (the lab, tests) both go through `applyLeaf` so the rule is one piece of code, not two.
- `OriginConfig.ts`: `quillRange`/`quillCooldown`/`quillShrink`/`quillKillBelow` replace the old `quillReach`; `mendRate` and `haloPull` are new.
- `OriginSim.ts`: `stepHypers` gained `case 'quills'` (automatic nearest-enemy shot, shrink-then-kill) and `case 'dawn'` (Halo: pulls toxic enemies in, converts on contact, spawning a duplicate); `case 'mend'` now equalizes hunger across every nearby duplicate each frame instead of topping up one target periodically. `hyperDeath` lost its old on-death quills burst. `toxicContacts` now defers to a nearby Halo (checked before either of its own branches, including the main cell's own pop-on-touch) so Halo gets first claim on a toxic enemy in its aura.
- `LineageView.ts`: `colourOf(kind)` — plague gets its own grey (`SPECIAL`), the rest of the toxic kinds stay red, healthy kinds stay teal; the `KINDS` list moved plague to the end. `KIND_INFO.plague.role` is now `'special'` (was `'main · toxic'` via the generic toxic role), with updated description text.
- `MutationLab.ts`: the hyper-mutation button group now reads `ALL_HYPER_PAIRS`; clicking one selects it and shows a text card (name, pairing, its effects as they are actually capped on a duplicate, and its ability/also text) the same way the plain-kind card already works.

**Tested**
- `npx tsc -p .`: clean. `npm test`: 456 pass, 0 fail (two new, both initially failing for reasons worth recording):
  - A Halo-conversion test first failed because the toxic enemy's path passed close enough to the *main* cell to be popped by the old `toxicContacts` main-cell branch before it ever reached Halo's own aura; the fix was moving the Halo-defers-to-nothing-else check above both branches, not just the duplicate one.
  - A Mender-sharing test first failed because setting a duplicate's `hunger` to exactly `1` kills it outright (the existing starvation rule) before Mender ever gets a frame to act; the test now uses `0.9`.
  - `canWriteLeaf`/`pickLeaf` test expectations for plague, and the `complexName('spikes','parasite')` name, were updated to the new intended behaviour, not treated as bugs.
- In a browser (`npm run dev`, `?stage=lab`): every hyper-mutation button now shows a card on click, confirmed for Quils, Fortress, Panacea (now reads "resists 100% of infections" with the full-immunity ability text), Halo, and a Happy Parasite pair (parasite's drawback gone, group-feeding effect shown instead). In the pause menu's Lineage → All genes page: Plague is drawn last among the mutation icons, in a distinct grey (not the red used for Parasite/Frenzy), and hovering it shows "Plague · special" with the new description.

**Not tested**
- The automatic Quils ranged attack, Halo's pull-and-convert, and Mender's hunger-sharing in actual live gameplay (only confirmed via the sim's own tests and by reading the lab's static info cards, not by watching them play out on screen).
- The plague-infection conversion (turning an established tree to all-plague) outside of the unit test — not tried from the lab's "Add leaf" button in a browser.
- FLOW.exe.

### 123. ALONE, playable (2026-12-05, branch `alone`; version 0.17.0)

**Owner asked for** a playable version of ALONE.

**Built from the design (GAME_DESIGN.md, stage 6; confirmed):** a white void; the trail left by movement creates colourful abstract shapes; no enemies, objectives, timers, score or forced progression; endless, left through the menu; the shared handling unchanged (`smooth`, top speed 1060).

**Proposals I made (not owner-decided, all to playtest):**
- Movement picks the shape: slow = circles, steady = squares, sharp turns = triangles, fast = bars (`kindFor`). Shapes get bigger and further apart with speed.
- The colour drifts slowly with distance through the title column's five pastels (rose, sky, sun, mint, lilac; 1600 units each, blending).
- Lingering (under 60 units/s for 0.7 s) grows a faint grey ring where you are; moving on keeps it as a coloured ring if it grew past 24 units (up to 170).
- A left click scatters eight shapes that fly out around you.
- You are a thin grey outline of the shape you are laying now (not a glowing orb).
- No music (the placeholder music goes quiet in ALONE and comes back at the title). Faint sine tones from a minor pentatonic as shapes form (at most one every 0.17 s), a low tone when a ring is kept, a three-note chord on a click, all through a long echo (0.62 s delay, 0.6 feedback) that lingers.
- A faint grey vignette at the edges that breathes very slowly, so the void is not quite flat.

**Implemented**
- `src/stages/alone/AloneSim.ts` (pure, seedable): shapes laid evenly along the path (even across a long frame), stored per 480-unit chunk, never removed; ring growth; click scatter; numbers in `ALONE`.
- `src/stages/alone/AloneStage.ts`: world in screen units (`handling.scale` 1, view zoom = screen size / 1000) through `Pilot`; settled shapes are baked into one picture per chunk (a whole number of device pixels per chunk, so neighbours meet without seams; the 48 most recently seen are kept, others re-baked from the shapes when seen again), so an endless trail costs no more to draw than what is on screen; new shapes pop in (and a click's fly out) over 0.9 s before they are baked.
- `AudioManager`: `setQuiet` (no music while set, whatever M says) and an `echo` option on `playTone`.
- `main.ts`: `?stage=alone`; the title's ALONE column is open; Restart in the pause menu clears the void.
- `tests/alone.test.mjs` (10 tests).

**Tested**
- `npx tsc -p .` clean; `npm test`: 466 pass, 0 fail (one new test first failed on a wrong threshold in the test itself, fixed there).
- In the browser pane: picked ALONE from the title; steered to see circles, squares, triangles and bars; a click scattered eight shapes (the first version polled the button and missed quick clicks; now it uses the click event); lingering grew the ring and moving away kept it; a 12 s scripted loop back over old trail redrew it with no seams; Escape → Restart cleared the void. No console errors.

**Not tested**
- Sound (headless pane): the tones, the echo, and whether the music really stays silent in ALONE and returns at the title.
- Feel, and whether the void reads as eerie as well as open (SB-129). Frame rate on a real PC (the pane ran at 30 fps, throttled), and memory over a long session.
- FLOW.exe before this build.

**Open**
- Whether ALONE should be reachable from the title at all before the other stages exist (it is, so the owner can play it).
- Total silence vs. the faint tones (the design says to test both).

### 124. ALONE, drawn: hand-drawn look, words, hold to fold away, its own song (2026-12-05, branch `alone`; version 0.18.0)

**Owner asked for:** a more drawn, grainy style, less clean and modern, reminiscent of the SB-129 "alone" art; really pretty; text allowed (letters, numbers, symbols, shapes); the cursor unchanged; holding the left button does a small effect, then zooms out and out until everything drawn is a single pixel in the middle, which becomes the new cursor (a reset); and a new pocket-operator-style song made for ALONE.

**Proposals I made (to playtest):**
- Look (`AloneInk.ts`): warm off-white paper (mottling, fibres, a soft vignette) instead of pure white; every shape has a wobbly ink outline (with a fainter second pass), an off-register fill, a cel shadow, a few crayon strokes and a small shine; a multiply grain over everything that "boils" at 8 fps, and the shapes still forming boil too, like hand-drawn animation. Lettering in a handwriting font (Ink Free / Segoe Print, falling back to Comic Sans and cursive).
- Text: now and then (every 1800–4200 units of travel) the trail writes a phrase letter by letter instead of shapes ("hello?", "is anyone there", "still here", "echo echo echo", "1 2 3 4", "∞" ...); 3% stray symbols or numbers in the normal trail; about half of a click's scatter are symbols (★ ♪ ? ! ♥ ∞ # ...).
- Hold to fold away (`AloneReset.ts`): after 0.3 s of holding the pen lifts and a 1.1 s charge builds (the drawing trembles, ink ticks gather and orbit the pen, rising lydian notes); then the view zooms out in log space (about 2.4 s plus a bit more for big drawings), easing the drawing to the centre, with speed lines, until it is one device pixel; that dot sits for 0.7 s inside a small ink ring; then a fresh page, and the dot grows (with an overshoot) into a 26-unit picture of the whole drawing, which is your pen from then on. The pen's grey outline is otherwise unchanged (owner: do not change the cursor). A short click still scatters. A hold with nothing drawn only puffs.
- Song "Nowhere" (`PocketSongs.ts` `ALONE_SONG`): F lydian (the raised fourth gives a floaty, wondering, slightly uncanny colour, fitting a void that is eerie but open), 74 bpm with a lazy swing; Fmaj7 → G/F → Em7 → Dm9 over a pedal F; a sparse new "toy" lead (bell plus a slightly detuned octave bell, like a music box) that ends on the raised fourth; soft kick, a rim on three, drip percussion, arpeggio, toms climbing in the last bar; a long echo. The layers grow with the drawing (shapes 40 / 150 / 400 / 900 / 1800, `layersFor`), starting with only the kick and pad. This replaces 0.17's "no music" (`setQuiet` removed); the faint echoing tones stay, now in F lydian.

**Implemented:** `src/stages/alone/AloneInk.ts` (new, the drawing), `AloneReset.ts` (new, pure timing), `AloneSim.ts` (glyph shapes, phrases, symbols, `lift`, `bounds`, `all()`, `layersFor`), `AloneStage.ts` (paper, grain, boil, the hold, a single snapshot canvas of the whole drawing baked over the charge, the zoom and dot, the cursor picture), `PocketSongs.ts` / `PocketMusic.ts` (the song, the toy lead, the alone song's echo send), `AudioManager.ts` (`setQuiet` removed).

**Tested**
- `npm test`: 474 pass, 0 fail. New: `tests/alone.test.mjs` (phrases, symbols and strays, a lifted pen, bounds and song layers) and `tests/alone-reset.test.mjs` (charge, zoom to one pixel, cursor growth, the song is F lydian with the raised fourth, layer 0 is kick and pad, under 80 bpm).
- In the browser pane (`?stage=alone`): a scripted 14 s loop wrote phrases and symbols ("is anyone there", "echo echo echo", ♫, ?); screenshots show the paper, the grain and the ink outlines; a scripted hold showed the speed lines during the zoom, then a fresh page with the old drawing as a tiny picture in the pen. No console errors.

**Not tested**
- The song and all sound (the pane is headless): whether "Nowhere" sounds right, its mix and its layers.
- Feel and prettiness at full size on a real screen, the boil rate, how the handwriting font looks on the owner's PC; the frame rate with thousands of shapes during the fold (the snapshot is capped at 4096 px); the fold with a very large drawing.

**Open**
- Whether the reset should also change something lasting (colour, song) or stay a clean page.


# Entries 125-169 (moved from the live log 2026-12-09)

## Entries
### 2026-12-07: documentation compaction (docs only)
- Split design into `design/`, added `CODEMAP.md`, slimmed `CLAUDE.md`, log and roadmap; originals in `_archive/`.
- `MUTATION_TABLE.md` brought up to entry 122. No source changes, no version bump, tests not run.
- Added `.claude/settings.json` read rules (deny `node_modules`, `dist`, `assets/audio`; ask `build`, `_archive`).

### 2026-12-07: entry 125, ORIGIN roadmap milestone 1: birthing and acquisition (0.19.0, branch `origin-birthing`)
- Births (owner): each written leaf is 25% of the main cell's births, a hyper 50% (its leaves no longer birthed), the rest plain; one weighted roll per birth (proposal). `mutantChance` replaced by `leafBirthShare` / `hyperBirthShare` in `OriginConfig.ts`. Pandemic still births only plague.
- Acquisition (owner): `pickLeaf` writes the most common not-yet-written allowed kind; a written kind repeats only if it is the only mutated kind present (strict reading: an unwritable kind like a second main also blocks it). Other rules (main first, one main, plague hijack) unchanged.
- Proposals implemented, flagged: the repeat rule covers supports too; plague special keeps the shares (4 plague leaves = 100% plague); after a final both hypers keep 50% each.
- Owner decided: a mutant duplicate's daughters keep inheriting its mutation (unchanged). Dull leaves left for milestone 4.
- Tests: 476 pass, 0 fail (2 new). Not playtested; feel of fewer mutants early (25% vs old 35%) needs the owner.

### 2026-12-07: entry 126, ORIGIN roadmap milestone 2: hyper abilities from the owner's worksheet (0.20.0, same branch)
- Built `design/HYPER_PAIRS.md` as filled in (blank = suggestion): Harpoon clings and shrinks; Bloodletter's bleeding feeds the group; Burr bursts into spikes spores on death; Pearl lures hunters who bounce off; Coral shares a spare-life charge; Clam feeds on its held hunter; Cocoon / Seedbed launch lure spores (kill / convert).
- Owner: Happy Parasite / Happy Frenzy are one mutation each for any healthy kind (kind, look and effects of the toxic support); Blighted X removed. Happy Parasite latches onto enemies; Happy Frenzy only attacks smaller ones.
- Toxic pairs: Hive drains its host's hunger; Rabid now and then kills a nearby healthy mutant (spare life saves it); Ravager is parasite-sized, sits on the main cell's rim, and every other main-cell birth withers.
- Support pairs keep no ability (owner). New numbers in `OriginConfig.ts` (all proposals); lure spores drawn with a ring (poison) or halo (convert).
- Fixed in passing: a Pearl could be eaten on a second bite while the hunter recoiled.
- Tests: 485 pass, 0 fail (9 new). Not playtested; models still to fix (milestone 2 open item); Ravager's "frenzied look" is just its two parts.

### 2026-12-07: entry 127, fixes (0.20.1, same branch)
- Pause menu (owner: needed ~3 Esc presses): one Esc while the mouse is captured both releases it (opening the menu) and may arrive as a key press that closed it again. Now an Esc within 350 ms of the menu opening, and held-key repeats, are ignored (`main.ts`, `editions/origin.ts`). Likely cause, not reproduced: headless runs cannot capture the mouse.
- Lab hyper card: `describeMutation` leaves out effects that round to 0%.
- Tests: 485 pass, 0 fail.
- 0.20.2 (owner: still glitched from Settings / Lineage): Esc there only stepped back to the pause list, needing a second press. In the pause menu Esc now resumes from any page; on the title it still steps back.
- 0.20.3 (owner: Esc starts to close, then it reopens): closing recaptures the mouse at once and the same Esc can release it, which opened the menu. A release less than 600 ms after capture no longer opens the menu (the mouse just stays free until the next click). Likely cause, not reproducible headless.

### 2026-12-07: entry 128, ORIGIN roadmap milestone 3: growth from eaten mass (0.21.0, branch `origin-mass`)
- 0.19.0–0.20.3 committed and merged into `main` at the owner's request; merged branches `origin-birthing`, `alone`, `menus`, `mutation-tree` deleted. Unmerged `breathe-globe-spike`, `origin-styles` kept.
- Owner: growth goes to the cell that ate. `mealValue(units)` = (radius / nutrientRadius)², so a standard nutrient is 1 and prey/hunters/carriers grow you by mass (no prey/hunter bonus). Small prey give less than before, a base-size enemy about the same, big ones far more.
- Leftover growth (`fed`, at most `fedMax` 3 divisions) carries into the next divisions; a big meal swells the eater (`mealSwellMax`). Reorganize meter values unchanged (proposal). Numbers in `OriginConfig.ts`.
- Opening: the hunter now shrinks relative to your smallest size and `hunterShrink` 0.8 → 0.7, since small prey grow you less (otherwise it could stay uneatable).
- Fixed in passing: a meal that triggered a division lost its swell.
- Tests: 486 pass, 0 fail (1 new, 2 updated to the mass rule). Not playtested: early pacing will be a little slower (small prey worth less).
- Same day, still 0.21.0 (owner): mass ranges and shedding replace the carry-over. Every cell has a range (`massRange`: duplicates ½–1 full duplicate, main cell × `mainScale`²). Over the maximum it sheds duplicates out of its own mass: each rolled in the duplicate range, capped so the parent stays at its minimum, until under its maximum. Mass conserved; the split is no longer an even half (usually close to it). Daughters appear at their own size. `fedMax` removed. Tests rewritten to mass: 486 pass.

### 2026-12-07: entry 129, ORIGIN roadmap milestone 4, rules pass: scale tiers and dull leaves (0.22.0, branch `origin-tiers`)
- 0.21.0 committed and merged into `main` (owner); `origin-mass` deleted.
- Tiers (`tiers`, on with `massGrowth`): tier = reorganizes up to 6. Cells grow by `levelGrowth`, the camera pulls out, `maxStage` = tier so one bigger food/enemy class opens per reorganize; no world rescale. Tests that pin the old relative rescale run with `tiers: false`.
- Dull kind (owner): written when a reorganize has nothing writable; lone dull births plain; dull + X = X at 50% (no hyper); dull + dull = dull duplicates (grey, skip carrier/minion fights, not tallied). No Mirror with dull; all-dull falls to Spear (proposal).
- Headless check, tier 0/3/6: ~0.1–0.17 ms/step; main cell on screen 11 → 34 px (reorganize growth plus tiers): owner to judge.
- Tests: 490 pass, 0 fail (4 new). Not playtested. Next: the tier art pass (backgrounds, next-tier creatures blurred behind).

### 2026-12-07: entry 130, literal mass (0.22.1, branch `origin-tiers`)
- Owner: the shown masses did not add up (swell counted, division cost conversion, a fuse that did not sum). Mass is now literal: a cell's size² in world units, without swell; shown as true mass (÷ world scale²).
- Eating adds exactly the meal's mass (`mealValue` = size²). Shedding conserves mass. A reorganize sums every cell's mass into the main cell's new minimum (`fuseGrowth` 0) and rescales the world so you keep your size on screen; `mainGrowPerLevel` 0.2 → 0.04 for a very slight zoom-in, `GROW_ZOOM_RATE` 0.15 → 0.6 so the camera settles first.
- So the 0.22.0 tier sizing is reverted: tiers now only open size classes (`maxStage`); the world rescales again. `sizeMul` no longer changes size (variety comes from rolled masses); the opening shrinks its duplicate by mass instead.
- Headless: food 204.8 + 25.0 = 229.8; shedding 2226.7 before and after; fuse sum equals the new main mass.
- Tests: 490 pass, 0 fail (9 updated to literal units). Not playtested: feel of the camera and growth pace.

### 2026-12-07: entry 131, tier backgrounds (0.23.0, branch `origin-tiers`)
- Owner asked for the background changes (roadmap milestone 4 art pass). Proposal look, flagged in the roadmap.
- Each tier: its own pour pattern (`tierPour`), still blues, deeper and darker per tier (up to 45% toward near-black). Pre-painted while the group is ready to reorganize, so the switch does not hitch. Cells, wakes and shade keep the run's own pour colour.
- `TierGhosts.ts`: 3 creatures of the next size class (prey and hunter) drift behind with parallax 0.3, painted on a 1/5-size canvas, blurred and sunk into the water colour, fading over 1.5 s when the class changes. GPU: their own sprite above the backdrop (small upload); 2D canvas: drawn after the background.
- `enemyBaseUnits` made public for the ghosts' size.
- Checked in the browser lab at tier 0 and tier 3 (screenshots): the background changes, the ghosts read as blurred and far behind; no console errors. Tests: 490 pass. Not playtested: how strong the ghosts should be, the darkening per tier, the moment of the switch.

### 2026-12-07: entry 132, title screen redo and new stage art (0.24.0, branch `main-menu` off `main`)
- `origin-tiers` (0.22.0–0.23.0) committed on its branch at the owner's request, not merged; `main-menu` starts from `main` (0.21.0). Version 0.24.0 so it does not clash with `origin-tiers`.
- Owner asked for ~10 polished title screens, keep the best ~5 to choose from. `src/ui/titles/`: `TitleKit.ts` (shared light, grain, vignette, wordmark, gear/quit, stage colours and one-line taglines, proposals) and one file per look; `Menu.ts` keeps the clicks, settings and launch, and asks the chosen look for its layout and drawing.
- Ten built and screenshotted: Strata, Abyss, Orbits, Monolith, River, Cards, Lens, Bloom, Cinematic, Ink. Kept five: Strata (columns that widen), Abyss (minimal), Monolith (full-bleed world, list at the left), River (a current with stage beads), Lens (microscope dial). Dropped: Orbits (busy), Cards (generic), Bloom and Cinematic (text over the art), Ink (light paper hid the controls).
- Temporary LOOK picker at the foot (‹ ›), remembered in storage; `?title=N` too. Remove the rest once the owner picks.
- Launch: the stage's colour floods in, then black. Fixed in passing: the cross-fade into a stage started from a stale GPU frame of the title (the title flashed back); it now copies the title's own canvas.
- Tests: 486 pass. Checked each look in the browser (hover, settings, picker, launch into ORIGIN; no console errors). Not playtested: feel, the exe at other screen sizes, how each look reads with music.
- Same day, owner: keep Strata, but the point was the art, not the layout. The other looks and the picker are removed (`Menu.ts` uses `titles/Strata.ts`). `StageArt.ts` repainted: ORIGIN (caustics, light shafts, a translucent cell with nucleus and organelles, daughters), HUNT (surface from below, god rays, a shoal, a predator, kelp on a lit floor), BREATHE (dawn sky, sun bloom, misty hills, glittering sea, ferns, a creature crawling out), CIVILIZATION (dusk, moon, searchlights, skylines with lit windows, a rocket on its tower, river reflections), EXPANSION (nebulae, star flares, a world with atmosphere, a probe's trail), ALONE (paper, a pen line drawing itself, soft ink shapes). Still grey until pointed at; locked stages stay grey. Long names shrink to fit a narrow column. Checked in the browser (a full-colour test canvas and the title). Tests: 486 pass.

### 2026-12-07: entry 133, bosses (0.25.0, branch `origin-tiers`; entry 132 is the title screen on `main-menu`)
- Title work (Strata, repainted stage art, 0.24.0) committed on `main-menu` with the owner's OK; not merged. This branch goes to 0.25.0 so the numbers do not clash.
- Owner: beating the boss ends ORIGIN. Roadmap milestone 5.
- Spawn (proposal): with tiers on, the boss comes at `bossTier` 6 and is sized from that tier's enemy class (`bossStage`), not from you or a timer; with tiers off the 30-minute / final-hybrid trigger stays.
- Health: `bossHealth` (0..1, from its size at arrival down to absorbable); drawn as a ring of 16 notches around the boss, screen space so both renderers show it. Moved out to 1.55 × radius so it clears the shielded boss's bubble.
- Ending: absorbing the boss sets `bossBeaten`: the group is ready even alone, no auto-reorganize, hold prompt after 3 s; that reorganize is final, then the fish pull-out.
- Tests: 494 pass (4 new; the old boss tests run with `tiers: false`). Browser: ring checked at 66% and 48%; beaten → ready → nothing for 30 s → player reorganize → complete with the ending. Not playtested: boss size at a real tier 6, ring look, the hold-prompt moment.

### 2026-12-07: entry 134, giants, tier places, toxic water, boss size (0.26.0, branch `origin-tiers`)
- Owner: the boss is the same size relative to you every time (`bossRelSize` 8 × your radius with tiers, proposal); boss fights parked until the owner decides them. 0.25.0 is not committed yet.
- Giants (owner: big enemies are their own type, worn down like carriers): `EnemyKind` 'giant', spawned by the giant roll (`giantChance` 0.04 → 0.12, `giantSize` [2.4, 5], proposals). They drift, never hunt; the group surrounds them like a carrier (`isSiege`), they harm touching duplicates the same way, shrink to `giantShrink` 0.45 as worn down, and wither into the reorganize meter; no mutant duplicate. Hunters capped (`hunterSize` up to 1.8, `breederSizeMul` 1.6 → 1.25) so no hunter is giant-sized. Lab: Spawn → Giant.
- Toxic water no longer infects (`toxicWaterInfect` 0.07 → 0); traps, toxic cells and the spread between duplicates stay.
- Tier art (owner: completely different art, ghosts out, creatures drawn into the background): `TierBackdrop.ts`, six themed places (proposal themes); the next size's creatures painted into the middle tile, each on its own canvas then sunk into the water colour. `TierGhosts.ts`, the GPU ghost sprite and `tierPour` removed.
- Tests: 495 pass (giant test new; boss size, giant spawn, breeder, run log and toxic-water tests updated). Browser: all six tiers rendered side by side and in play at tiers 1–5; a worn giant greys and shrinks; no console errors. Not playtested: giant numbers and toughness (6 duplicates wither a fresh one in about 3 s), tier 4 reads a little like a brick wall, tier 6 is very dark.

### 2026-12-07: entry 135, spawn mass ranges and the tier art redone (0.27.0, branch `origin-tiers`)
- Owner: too many large things. Every spawn now draws its mass from a range (`spawnMass`, screen units², leaning small): food 15–25, prey 20–50, hunters 50–200 (breeders the top half, chasers the bottom), carriers 400–600 (owner); giants 450–900, toxic cells 30–70 (proposals). Because the main cell keeps its size on screen as the world rescales, the ranges stay the same relative to you; in true mass everything grows with you. Spawns no longer use a bigger size class per tier (with tiers off, the old sizing stays).
- The player's cells shrink by `cellSize` 0.855: the main cell is ~150 at the start (was ~205), duplicates 67–133 (was 91–182). Carrier and giant health by mass (`carrierHpPerMass` 0.024, `giantHpPerMass` 0.02, proposals).
- Owner: the 0.26 tier art was basic and ugly. `TierBackdrop.ts` rewritten: every tier uses the run's own pours (tier 0 the simplest); from tier 1 larger and larger organisms painted in the pour style (proposal: cells, colonies, ciliates, worms, water fleas, larval fish), plus the next size's creatures greyed into the middle layer. Greyer colours (`BACKGROUND_DESAT` 0.45; backdrop saturation 0.92), more depth blur, dust motes in all layers.
- Tests: 496 pass (1 new for the ranges; tier and giant tests updated). Browser: start masses checked live (main 150, prey 20–49, hunter 120, carrier 437); tiers 0, 1, 3, 5, 6 seen in play. Not playtested: pacing with smaller cells, how much the organisms should show through, motes' strength.

### 2026-12-07: entry 136, two size ranges per tier, food withers, no DNA from the opening (0.28.0, branch `origin-tiers`)
- Owner: ranges change every reorganize and grow against you (asked: chose "bigger against you"): `spawnRange` low end × (1 + `tierRangeLo` 0.5 × tier), high end × `tierRangeHi` 1.3^tier, capped at tier 6; prey 20–50, 30–65, 40–84.5, as the owner gave. Applies to food, prey, hunters, carriers, giants and toxic cells.
- Two ranges: after the first tier every spawn takes the previous tier's range with `olderRangeShare` 0.5 (proposal); food uses its own chunk roll for the same split.
- After a reorganize, food below the older range's low end withers (`witherTime` 1.2 s, proposal); it can still be eaten while it shrinks. Old prey and hunters were not asked about: the existing rule still clumps outgrown ones.
- The opening's reorganize writes no DNA (`introFuse`, set by the opening's hold step, cleared if the opening is skipped).
- Dev view masses are now in the frame where you are ~150 (`shownMass`), not true mass, so the numbers stay low (instead of bringing them down every two tiers).
- Tests: 498 pass (3 new, 2 rewritten). Browser: tier 2 after two scripted reorganizes: food 26–49 (tier 1 and 2 ranges × your slight growth), dev view main 138, no console errors. Not playtested: difficulty by tier 6 (prey up to ~240 against your ~150, duplicates can no longer eat the bigger prey), carrier health at the larger sizes.

### 2026-12-07: entry 137, growth per kind, the world grows into view, no boss for now, What's New fits (0.29.0, branch `origin-tiers`)
- Owner: ranges grow per tier by kind: `tierGrowth` food 1.1, prey 1.2, hunters 1.3; carriers, giants and toxic cells 1.3 (proposal). Both ends of each range scale; `tierRangeLo`/`tierRangeHi` removed.
- Owner: at a reorganize the food appeared to grow and then shrink as the camera pulled out; they want to see it grow. The camera now pulls back while you charge (and while fusing) toward `fuseScale` (how far the world will rescale) × `REORGANIZE_PULL` 0.8, and after the rescale never lands closer than 0.8 of its resting zoom, so it then zooms in and the world grows on screen. Checked in the browser: zoom 0.81 → 1 over about 3 s after a quick reorganize (a jump at the fuse if the pull had no time; hidden by the flash). Proposal numbers.
- Owner: no boss at the last reorganize: `bossTier` 6 → 99 (off); the boss tests set it back to 6.
- What's New card: the header and title now wrap to the card, and the whole card's text scales down until it fits the screen. Checked at 800×600 and 480×420.
- Old prey and hunters clumping after a reorganize stays (owner: fine).
- Tests: 500 pass (2 new). Not playtested: the pull-back feel while holding, the late-tier sizes.

### 2026-12-07: entry 138, the zoom reversal undone, the world around you grows instead (0.30.0, branch `origin-tiers`)
- Owner: undo the zoom reversal (entry 137) and keep the camera exactly as it was, but food, prey and enemies should grow, not shrink. The charge pull-back, `REORGANIZE_PULL` and `fuseScale` are removed; the camera is the committed original again (`zoom /= f`, then eases out at `GROW_ZOOM_RATE` 0.6).
- At a reorganize every food, prey, hunter, carrier and giant draws a new size from its kind's ranges and ends at least as big as it looked when you reorganized (`regrowAfterFuse`). While the camera pulls out, `stepRegrow` sizes each one against the settled camera (`seen`, eased at `regrowRate` 1.2/s, proposal) and divides by how far the camera still has to go, so its size on screen only rises. Carrier and giant health scale with the growth.
- This replaces small food withering (`witherTime` removed). Bosses, minions and shards are left alone.
- Side effect to watch (proposal): old things stay their on-screen size while you shrink back, so leftovers from earlier tiers end bigger against you than fresh spawns.
- Tests: 499 pass. Browser, two scripted reorganizes: food 3.72 → 4.18 and prey 4.8 → 5.9 on screen while the zoom eased 2.5 → 1.3; nothing shrank. Not playtested: the feel, and late-tier difficulty with grown leftovers.

### 2026-12-07: entry 139, the world visibly swells after a reorganize (0.30.1, branch `origin-tiers`)
- Owner: 0.30.0 still read as shrinking under the pull-back. Keep the camera; make food and enemies look like they grow.
- What was around now ends up to `regrowSwell` 1.6 times bigger on screen (proposal), capped at 1.6 times the top of its kind's current range. Food and enemies that appear during the pull-back start small and grow in (before, they appeared large and shrank). With tiers on, small things no longer fade away at the rescale.
- Carrier and giant health now scales by the growth against their old size (0.30.0 over-scaled it).
- Tests: 499 pass. Browser: first reorganize, food 3.8 → 5.9 and enemies 5.1 → 8.1 on screen; no shrinking apart from under 1% on one frame at the fuse. Watch: grown leftovers are bigger than fresh spawns until eaten, so later tiers may be harder. Not playtested.

### 2026-12-07: entry 140, first-find cards and a Discovered page that fills in (0.31.0, branch `origin-tiers`)
- Owner (milestone 6): words are allowed; only the first time you ever find a mutation, the game pauses; the Lineage list starts empty and updates as you find more.
- `Discovery.ts` keeps what was found (`flow.discovered`); `DiscoveryCard.ts` draws the card. Finding = a duplicate of yours carries it or your DNA writes it: mutations, hyper-mutations (support pairs too) and finals. The ALL GENES tab is now DISCOVERED.
- Proposals: card 1.2 s after the find, waits while you hold the button, closes on a fresh click; not in the lab, opening or ending; the discovered record starts empty (past generations do not fill it); lab → Discoveries → Forget all.
- Not done from the roadmap proposal: the pulsing duplicate and the lit DNA slot.
- Tests: 502 pass (3 new). Browser: card shows, game frozen, click resumes, Shell appears in Discovered. Not playtested: how often cards interrupt in a first run.

### 2026-12-07: entry 141, growth removed, specks clump, nothing appears on screen, the card shows the model (0.32.0, branch `origin-tiers`)
- Owner: undo the growing; what is on screen at a reorganize keeps its size, so it is small beside you. Too small ones may clump. Nothing may spawn on screen. The card should show the mutation's model and look better.
- Entries 138-139 growth removed. Food below the smallest size that now spawns merges into clumps (`stepFoodClumps`); prey, hunters and giants likewise (merged ones become prey). Carriers and toxic cells stay as they are (proposal: a carrier keeps its mutation).
- The reloading food grid leaves the screen as it was alone (`keepClear`); nothing divides or clumps for 5 s after a reorganize (`SETTLE_AFTER_FUSE`, proposal).
- Card redone (look is a proposal): the model under a round lens, drawn with the 2D painter (the in-game liquid look differs slightly), red for toxic, gold for finals. A final shows your main cell with a gold rim (proposal).
- Tests: 502 pass. Browser: three reorganizes, no new food on screen; divisions are held for 5 s; re-measured, no new enemies on screen in that time either. Cards checked for mutation, toxic, hyper and final. Not playtested.

### 2026-12-07: entry 142, the Mutations page and its cards (0.33.0, branch `origin-tiers`)
- Owner: rename Discovered to Mutations; hybrids at the bottom; no overlapping text; remove "not really a main" from Plague; clicking a mutation opens the popup.
- The page scales down as a whole until it fits, and long names shrink to their slot. A click on any node (also in a generation's tree) opens the find card; it replaces the hover card at the foot of the page (proposal), so how each final is reached is no longer shown anywhere in game.
- The card's model uses the true colours even while the opening is still white. Pausing from ALONE or HUNT shows the sign in place of the model.
- Tests: 502 pass. Browser at 800×600 with everything found: no overlaps, card opens. Not playtested.

### 2026-12-07: entry 143, carrier and trap sizes (0.33.1, branch `origin-tiers`)
- Owner: carriers are too small after a reorganize; toxic traps are too big.
- Traps still used the pre-mass-system sizes. They now spawn by mass like everything else: `spawnMass.trap` 250-500, growing 1.1x a tier (proposal).
- Carriers shrunk by a reorganize stayed and counted toward the limit, so no full-sized one came. They now wither 5 s after the reorganize (proposal; the other choice was leaving them small) and do not count.
- Tests: 504 pass (2 new). Browser, four reorganizes: carriers 2.2-3.3 times your size, new traps 1.7-2.5. Not playtested.

### 2026-12-07: entry 144, a mutation is needed to reorganize, dull removed, new finds pointed out (0.34.0, branch `origin-tiers`)
- Owner: no reorganizing without a mutation, so remove dull; a new mutant pulses and its DNA slot lights.
- `mutationReady`: a duplicate must carry a kind the tree can take. Not asked of the opening's reorganize or once four leaves are written. Dull is removed (old generations drop their dull leaves on load).
- Proposal: when `pickLeaf`'s repeat rule would write nothing (only written kinds beside unusable ones), the most common usable kind is written again, so you are never stuck holding a mutation.
- After a first-find card closes, rings spread from the new mutant and the tree lights its slot for 5 s (look and time are proposals).
- Tests: 502 pass. Browser: plain group not ready, ready with a mutation, ring and lit slot seen. Not playtested: whether the first mutation comes soon enough to keep the start moving.

### 2026-12-07: entry 145, clearer opening, toxic lesson, new antidote model (0.35.0, branch `origin-tiers`)
- Merged `main-menu` (Strata title, entry 132) after committing 0.25.0-0.34.0.
- Owner: more on-screen help, a line to the prey, maybe freeze you for the hunter, a toxic lesson and antidote after it, a more obvious antidote.
- Opening order is now food, prey, first, hunter, kill, second, toxic, antidote, carrier, hold. You are held still during the hunter and toxic attacks.
- Proposals: all the wording, marching guide lines and "!" marks (`OpeningGuide.ts`), the lesson numbers (`OPENING`), the lesson cannot be failed, the capsule-and-cross antidote (`AntidoteArt.ts`).
- The opening is no longer text-free (replaces the earlier no-text rule for it).
- Tests: 505 pass. Browser: hunter, toxic, antidote and hold steps seen. Not playtested: pacing and whether the words are enough.

### 2026-12-07: entry 146, big-enemy time limit, quieter opening, antidote back to a cell (0.36.0, branch `origin-tiers`)
- Owner: no title-screen sub-text; shorter intro words, subtler arrows, no circles; antidote still a cell, a bit more antidote-like.
- Owner: big enemies get a time limit; on failure they push duplicates away, wither a couple, grow slightly, progress resets.
- Read as: giants and prey too big to eat (not carriers); "progress" = your damage on that enemy.
- Proposals: 5 s from first touch (keeps running if you leave), grows 1.12x, kept off 2.5 s, ring that drains; mint tint and cross.
- Tests: 507 pass (2 new). Browser: menu, intro, antidote, ring seen. Not playtested: whether 5 s is fair, mainly at later tiers.

### 2026-12-07: entry 147, menu covers phases 1-3 (no game change)
- Owner: menu art below their bar; wants hand-drawn covers per stage; chose flat vintage print; asked Claude to begin the workflow.
- `Documents/design/MENU_COVERS.md`: workflow, style sheet (inks, line, frame, lettering), six briefs. All proposals except the style family.
- Concepts corrected against the stage designs (BREATHE, CIVILIZATION, EXPANSION had not matched).
- `Documents/design/covers/`: `make-thumbs.mjs` draws six SVG thumbnails and `board.html`; `serve.mjs` (port 5180, also in `.claude/launch.json` as `covers`).
- Checked in the browser; HUNT, BREATHE and ALONE redrawn after review. These guide the artist; they are not final art.
- Open: who makes the finals; covers replace the menu columns or sit inside them.

### 2026-12-07: entry 148, stage covers on the title screen (0.37.0)
- Owner generated six covers elsewhere from the MENU_COVERS.md prompts (one sheet) and asked for them in the game.
- `assets/art/covers.webp` (the sheet as given); `src/ui/titles/CoverArt.ts` cuts each art panel (inside the ink rule, rects measured from the pixels), caches colour and grey copies, crops to fill a column keeping a focal point in view.
- Strata draws the cover in place of the drawn stage art; the drawn art stays as the fallback while loading or if the file is missing.
- The sheet is 1024x1536, so each panel is about 293x640: soft when a column opens on a large screen. Per-stage high-res files can replace the sheet later (one rect each).
- Image-generated art: Steam needs an AI content disclosure on the store page if it ships.
- Tests: 507 pass. Browser: grey columns, ORIGIN and ALONE in colour on hover, no console errors. Not checked on the exe in fullscreen.

### 2026-12-07: entry 149, cyanotype covers and a switch (0.38.0)
- Owner: a button to switch between the print covers and new, simplified covers (1-2 colours, very patchy and grainy, after a cyanotype of birds they sent); smaller title.
- `src/ui/titles/CyanCovers.ts` paints each cover once in code (640x1400): silhouettes as ink density, paper cut back out, printed through a patchy density field with grain, pinholes, splatters, brush edges. One Prussian-blue ink; rust only on ORIGIN's cell, HUNT's mouth, BREATHE's sun and the rocket flame. All proposals.
- Painted one cover a frame so the title never stalls. `CoverArt.ts` now holds two sets; choice kept in localStorage (`flow.coverSet`), cyanotype first (proposal).
- Switch: stacked-cards mark plus the set name (PRINT / CYANOTYPE), bottom-left beside the gear. A comparison tool in the player menu: decide later whether it stays, moves to settings or goes.
- Title wordmark 58 to 44 units, moved up a little.
- Tests: 507 pass. Browser: both sets, the switch both ways, no console errors. Asleep columns are quite dark for the paper covers (not tuned).

### 2026-12-07: entry 150, new cyanotype designs, no hover zoom (0.39.0)
- Owner likes the ORIGIN and ALONE cyanotypes; asked for new designs for the other four, a red triangle on ALONE, no zoom on hover, a little blur on hover.
- What the two liked covers share, applied to the rest: mostly bare paper, faint overlapping exposures, one solid shape, one rust focal point.
- HUNT: a shoal fleeing up-left with a huge faint shark shadow below, one rust fish. BREATHE: a pressed-fern print, grass, rust sun, birds. CIVILIZATION: a city exposed three times over, a small rocket with a long faint trail and rust flame. EXPANSION: a star chart (orbits, rays), ghost spiral, the relit constellation, a rust eight-point star. All proposals.
- Cover scale is now fixed by screen height and the widest a column gets, so opening a column reveals more instead of zooming. Woken covers are drawn with a 1.1 px blur (proposal).
- Tests: 507 pass. Browser: all six, hover on ORIGIN, BREATHE, ALONE, no console errors.

### 2026-12-07: entry 151, cyanotype only, depth of field, title bar (0.40.0)
- Owner: remove the switch, keep only the cyanotypes; keep the hover blur but not over the red; a "funky" depth of field; a black bar at the top behind the title.
- `CoverArt.ts` is cyanotype only (sets, localStorage key and the switch in `TitleKit`/`Menu` removed). The old print sheet moved to `Documents/design/covers/print-sheet.webp`.
- `paintCyanCover` now also returns the rust plate and its weighted middle. A woken cover is a tilt-shift: focal plane through the rust, tilted ±0.22 rad alternating per cover, sharp band, 1.6 px then 5 px blur, a 3 px red/blue split in the far blur, the rust laid back sharp on top. All values in `DOF` (proposals).
- Strata: a 132-unit black bar (proposal) with a faint rule at its foot holds FLOW; columns start below it.
- Tests: 507 pass. Browser: bar, ALONE and HUNT hover checked, no console errors. Locked stages stay grey, so their depth of field is barely seen.

### 2026-12-08: entry 152, ALONE: the grid (0.41.0)
- Owner: continue to the ALONE update in ORIGIN_ROADMAP.md section 8. Built it here on `origin-tiers` (the roadmap allowed its own branch; nothing could be committed to start one).
- `AloneSim` rewritten: moving fills each cell crossed (every cell, even on a long frame), never two squares in a cell; speed picks the colour band, direction shifts it ±0.35 step; re-entering a square deepens it (6 steps max).
- Echoes: a 4–9-cell block round a recent square copied 9–24 cells away, pale, with 20% missing and 4% shifted, both growing with each echo; only into empty cells; crossing one makes it yours. Silent.
- `AloneStage` rewritten: warm-white page, hairline grid only within ~5 cells of the pen, squares with a 1.5-unit white gap, pop-in 0 → over → 1, faint grain (0.14), pen ring plus the current cell outline.
- Fold: the drawing is painted into one square picture during the hold, shrinks to a cell-sized square tinted with its average colour, then stays as the new page's first cell (`plant`). Music: `layersFor(count, seconds)` thins after 5 min.
- Removed: shapes, phrases, symbols, rings, click scatter; `AloneInk` trimmed to grain and `rnd`. All numbers proposals.
- Tests: 505 pass (12 new grid tests replace the 14 shape tests). Browser: drawing, colour shift, an echo, the full fold and the planted square; no console errors. Feel, colours and audio need the owner's playtest.

### 2026-12-08: entry 153, studio logo, title tidy, ALONE again (0.42.0)
- Owner: remove the title bar, smaller FLOW, a "Ticky Studios" logo at launch (small white writing on black, right side), grey out the unplayable covers, remove the grid and echoes from ALONE and make it "more shapes, randomly trailed around the cursor", random sizes and kinds, random colour at the start, clicking to control it.
- Logo: pure HTML/CSS in `index.html` so it shows before the game loads; fades in at 0.5 s, out at 2.9-3.8 s; a click skips it; not shown on `?stage=` links. Timing is a proposal.
- Title: bar removed, wordmark 44 to 36 units. Playable covers show the plain print in colour at rest (0.75) and the depth of field on hover; locked ones stay grey under a 45% veil and no longer wake (proposal for the at-rest colour).
- ALONE: `AloneSim` drops 1-3 shapes every 16 units travelled (more when faster), 9 kinds, radius 3-30 skewed small, landing within 46-86 units of the pen, colour = current hue +-16 deg with random saturation/lightness. Click: `recolour()` moves the hue 70-220 deg, with a ring of the new colour and a chord. Pen ring has a dot of the current colour.
- Fold back to the confirmed version: the drawing zooms to one pixel that becomes the cursor. The grid version is in commit 686d016.
- Tests: 502 pass (9 ALONE tests replace the 12 grid ones). Browser: logo, title, drawing, click recolour and the full fold; no console errors. Feel and audio need the owner's playtest.

### 2026-12-08: entry 154, ORIGIN spread out and polish (0.43.0, branch `origin-spread`)
- Owner: everything too compact; spread things out so each is a choice and play is more relaxing; more focus on the main cell. Plus caustic light, tiny particles, eating feel, giants trembling and darkening, an eased background change, emptier starting backgrounds.
- Counts (proposals): prey 88 to 34 (max 230 to 120), hunters 32 to 12 (+2 a tier, max 50), carriers 3/6 to 2/4, toxic 3/16 to 2/8, traps 2/9 to 1/5, clumps 0.45 to 0.3; food density 4.3 to 2.6 in clusters of 9 (was 6), sparse chunks 0.35 to 0.55.
- Spacing: `roomy()` tries 7 spawn spots and takes the one farthest from hunters, giants, carriers, toxic cells and traps (prey also keep off prey), weighted by zone so zones still decide where things gather. A lone hunter guards a food patch 35% of the time (scaled by the zone's food), with a 140-unit leash (`Enemy.post`).
- Backdrop shader: tileable water caustic (amount 0.09, 700 px cells), specks at three depths riding the layers, a pool of light round the main cell (rest dimmed 22%), and a 3.5 s crossfade to the new tier's layers. Starting tier paints half the pours and fewer dust motes.
- Eating: cells gulp (1.08 to 1 over 0.18 s); bites within 0.7 s climb a pentatonic scale. Giants under siege darken toward red-black and tremble, growing to the end of `siegeTime`.
- Tests: 502 pass; five tests measured the old crowding and were updated (ahead-of-you count scaled to the new target, toxic cells >= 2, zone food measured beyond the starting patch, regrow test without guard food). Browser: background, caustics and focus checked; eating, giants and tier fade not seen live yet.

### 2026-12-08: entry 155, cyanotype mode (0.44.0, branch `cyanotype-mode` off `origin-spread`)
- Owner: a cyanotype mode for ORIGIN and ALONE that completely redoes the visuals, like the menu covers.
- `src/core/rendering/Cyanotype.ts`: a WebGL 2 overlay that reprints the finished frame each frame (from the ORIGIN GPU canvas or the 2D canvas, whichever is shown): luminance to ink (ORIGIN as a photogram, dark = paper; ALONE light = paper), warm saturated colours to rust, the covers' density field at three scales, boiling grain, pinholes, paper stain, a ragged brushed border. Colours are the covers'.
- Settings: `cyanotype` (off by default), a Cyanotype toggle on the settings page. Hidden while a menu is open. No stage code changed, so rules and input are untouched.
- Tests: 503 pass (one new settings test). Browser: ORIGIN and ALONE printed, settings row shown; no console errors. Not checked: a busy ORIGIN scene with hunters and giants, the ending, performance on a slow PC (one full-screen texture upload per frame).

### 2026-12-08: entry 156, three styles (0.45.0, branch `cyanotype-mode`)
- Owner: a selection instead of a toggle with a third option: Normal, cyanotype only in the background (much more subtle), and full Cyanotype; in full mode show more of the mutation colours, change the dark and toxic backgrounds, much thinner border.
- Settings: `cyanotype: boolean` became `style: 'normal' | 'background' | 'cyanotype'` (0.44.0's saved `cyanotype: true` reads as 'cyanotype'). The settings row shows the three names, the chosen one lit and underlined; a click cycles. `src/core/rendering/Style.ts` shares the choice with the stages.
- Background (proposal numbers): ORIGIN's Backdrop shader retints the water as a dark cyanotype (deep blue ramp keeping brightness, patchy density, grain; toxic tea-brown, dark deeper, light paler) mixed in at 0.6. ALONE draws a baked cyanotype sheet (cream, stain, soft pale-blue patches) instead of flat paper.
- Full print: saturated bright colours keep a muted version of their hue (0.85 ORIGIN, 0.3 ALONE); water wash lighter (ink from lum 0.1 to 0.42); zones passed from Backdrop (`zoneShot`) as a texture: dark = heavy deep-ink wash, toxic = tea paper and brown ink wash, light = paler. Border band about a third as wide.
- Tests: 503 pass (settings test rewritten for the three values). Browser: all three styles in ORIGIN (light, toxic, dark zones) and ALONE, and the settings row cycling, checked. Not checked: busy scenes, the ending, slow-PC performance.

### 2026-12-08: entry 157, reorganize burst, DNA card, Cyanotype by kind (0.46.0, branch `cyanotype-mode`)
- Owner: longer studio splash with smaller "Studios" and a texture; bigger reorganize; a first-reorganize DNA popup; better opening text; Cyanotype recoloured (your cells red, prey and food blue or black, dark zone slightly darker blue, toxic slightly green, background pictures visible, everything recognizable); no whole-screen copy each frame.
- Splash (`index.html`): TICKY with STUDIOS smaller, fades in from a blur, a rule draws in, SVG film grain, warm light, vignette; out at 5 s, removed at 6.4 s.
- Reorganize: `drawBursts` (screen space, added as light): core flare, 14-28 rays, two shockwaves to past the screen edge; a little more kick and shake. DNA card `info:dna` (Discovery.ts, helix in the lens), once per save, at the first reorganize outside the opening.
- Opening: `Guide.hint` added; each step is a heading plus a why line (OpeningGuide.caption: spaced heading, rule, quieter line on a soft wash). Wording is a proposal.
- Cyanotype: `src/core/rendering/Cyanotype.ts` (the per-frame screen copy) removed. CellLibrary tones designs by kind (`CyanTone.ts`: red, blue, black, umber, violet with mutation marks, moss). Backdrop `uPrint`: photogram of the water on paper with light texture, zone paper tints. Finish pass: no bloom or contrast curve on paper. ALONE paints shapes in ink on the cyan sheet with a thin border, tiles repainted when the style changes. All colours proposals.
- Tests: 503 pass. Browser: splash, opening caption, burst (normal), DNA card, Cyanotype in light, dark and toxic water with every kind on screen, ALONE Cyanotype. Not checked: the burst's look on paper (light effects are faint there), boss and ending in Cyanotype, the microscope intro (stays normal colours).
- Fix (owner: no splash in the exe): the window shows at its first paint, after the start-up work, so the CSS-timed splash had already played. It now starts two frames after drawing begins (class `go`).
- Owner: the mouse could move onto another monitor; only completed generations in the lineage; the lineage tab should just say hyper-mutations. FLOW.exe now re-captures the pointer itself (page POSTs `/__window/capture` at most every 1.5 s while playing and not captured; main.cjs runs `window.flowCapture()` as a user gesture, also on window focus). `worthKeeping` = reached a final hybrid; older incomplete entries are dropped on load. Mutations page heading "HYPER-MUTATIONS WITH AN ABILITY" -> "HYPER-MUTATIONS". Untested on two monitors (needs the owner).
- Owner: make all models match the Cyanotype style, using the ORIGIN cover and the background; cells as little blobs of ink leaking ink. Liquid shaders `uInk`: no volume, rim light or brush; pooled dark rim, paler mottled middle (like the cover's cut-out cells), printed density, pinholes; edge 1.6x softer and 3x more ragged; the cut pass's shade becomes a fibrous ink bleed (red round your cells, blue round the rest). FxLayer `uInk`: food a ragged ink drop, every shape mottled and grainy, wakes blotchy and feathered. OriginStage `stains`: drops left behind moving cells and enemies at irregular spacing, soaking in and fading over 5-9 s (max 900). Red toned rustier, toward the cover's. Proposals throughout; checked in the browser up close; the boss, the ending and a busy late run not checked.
- Owner: not changed enough, totally redo every model as ink blobs (watercolour blot and lemon cyanotype references); also a document listing every model. SHADE `inkBody`: shape normalised to the rim, pale fbm wash of the body colour, off-centre pool of skin pigment with a feathered noisy fringe, optional inner water line, dark tide line, marks/nucleus/eye as blooms, granulation; bridges as half-dried ink. Ink kinds: red (you), blue (prey), black (food), umber (hunters, giants), violet (carriers), moss (toxic). Doc "Every model in FLOW" written (with an open question on boss inks). Tests pass; bosses and ending in ink not checked.
- Owner: models pop out too much in Cyanotype, it should always look like one smooth image; the models doc should have images. Ink cells now blend by multiply (shade mesh `blendMode` multiply, the cut pass no longer covers the print): the blot passes on what it lets through of the paper (`col / INK_PAPER`, strength `INK_STRENGTH` 0.8), its edge soaks (alpha 0.45 at the rim), tide line halved, bleed halo 0.22 -> 0.09. Fx meshes (food, drips, wakes, parts) multiply too; light fx colours go down as mid-tone ink; carrier plates in the carrier's own ink, no rivets. Doc: Normal/Cyanotype pictures of 13 models (bosses placed by hand, no arena or shield). Proposals; checked in the browser; a busy late run not checked.

- Gameplay update brainstorm (owner): the main sets the playstyle, supports add abilities, every main can beat every boss, enemy states (infected especially), support pairs get small abilities, abilities fire on their own (right click only if needed), fewer and slower enemies, mimic/spitter/thief. Shell keeps toxic enemies off but is weak to projectiles; a spikes hyper kills toxic fast. Notes in `design/GAMEPLAY_UPDATE.md`; full proposed ability list and combinations in the doc "FLOW mutation abilities and combinations". Nothing built.
- Owner: spikes and shell should not counter toxins on their own; it comes from a hyper-mutation with a new support, Antibody. The doc and the design note now have Antibody: Lancet (spikes + antibody, kills toxic fast), Mantle (shell + antibody, keeps toxic enemies off, weak to projectiles), Vaccine, and five support pairs. Quils and the shell leaf lost their toxin roles.
- Owner: Antibody pushes toxic enemies away (its leaf ability; passive a small push). Doc and design note updated.
- Owner: Infected is a plague-build state only; the cleanser leaf cures but does not convert, conversion comes from its hyper-mutations. Doc rows changed: cleanser leaf, Panacea, Halo, Purger, Lancet, Phage, the Purger + Halo combination.
- Owner: hyper-mutations level up to 3 (not duplicates, not leaves). Proposed: level from kills of enemies in the hyper's state; shown by shape in the DNA tree and on carriers. Added to the doc and design note.

### 158. 0.47.0 Gameplay update part one (branch gameplay-update)
- Owner: start the gameplay update on a new branch. Pacing (owner: fewer, slower enemies; numbers proposals): preyBase 34 -> 18, preyMax 120 -> 60, hunterBase 12 -> 6, hunterPerLevel 2 -> 1, hunterMax 50 -> 25, toxicMax 8 -> 5, prey and hunter speeds about 0.75x, enemyMaxSpeed 420 -> 320, enemySpeedPerLevel 0.15 -> 0.1.
- Antibody (owner): new support (defence), stat `repel` pushes toxic enemies and toxic minions away (`repelToxic`, repelRange 120, repelSpeed 120; passive 0.25). Carriers can hold it once a main is written.
- Hypers: Lancet (spikes + antibody, `lance`: kills toxic on touch, immunity 1), Mantle (shell + antibody, `mantle`: toxic enemies kept mantleRange 140 off its edge; projectile weakness waits for projectiles). Vaccine, Serum, Beacon, Filter, Phage, Inoculum named, no abilities yet (support-pair abilities are the next step).
- First state combination (proposal): Harpoon holds what it clings to (Held); Quils prefers Held enemies and shrinks them twice as much.
- DNA icon for antibody (a Y); lineage list. Tests 505 pass (antibody push, Mantle barrier, pairs). Checked in the browser: push and Lancet kill work. Not done: Antibody's own look (it reads as a plain duplicate), Vaccine's ability, support-pair abilities, Gathered and Wounded states, new enemies.
- Owner: a lab setting that spawns things naturally, as when playing. World > Spawning: natural restores the game's own start levels, zones, currents and hunger (saved before the lab quietens them); off brings the quiet lab back. Checked: prey, hunters, carriers and a giant spawn.
- Owner: reorganize clumps at once (`clumpNow`: food and duplicate clumps merged instantly, food at the mass-weighted midpoint, no pulse); plague replaces every leaf with plague and every hyper with Outbreak (DNA in `applyLeaf`, living group in `plagueTakeover`); lab Tools > Discoveries > Unlock all (`allFinds`, 58 finds). Unlock all stays in the lab, not the Lineage tab (developer tools are lab-only). Checked in the browser: Unlock all saves 58 finds. Instant clumping not watched in play yet.
- Owner: hypers bigger than plain duplicates. `hyperMassScale` 1.5 (proposal): plain duplicate 67-133 mass, hyper 100-200, main 118-237 at the start (checked in the browser). Range stays max = 2 x min. Quils reach 6 -> 10 radii (proposal). Open: a model of its own for each hyper, built from its two kinds (today: first kind's body and colours plus both kinds' parts).
- Owner: hypers hand-designed, support pairs generated from parents. `liquid/HyperForms.ts` (24 hand outlines, ids 20+; generated outlines 100+, dice from the pair), `HyperLooks.ts` (look table: outline, tint, faces-ahead; hand parts in `drawHyperParts`; support-pair colour mixed from both parents, both kinds' parts kept). Tint 0.75 (generated 0.65): weaker washed out under the blue liquid. Hive, Rabid, Ravager counted as hand-designed (proposal). Antibody's own parts: Y marks. Test `hyperlooks.test.mjs` (509 pass). Seen in the lab grid: all 38 distinct; looks are first-pass proposals for the owner's playtest. Cyanotype not checked.
- Owner: hypers slightly bigger (lab spawns them at the hyper range: radius 7.7 vs 6.3 plain at 1.5) -> hyperMassScale 1.8. Quils shots visible (hyper event carries target and shooter radius; view flies a needle 0.12 s, then a spray 0.18 s; rules still instant). Innards kept inside (Outbreak buds, Bloodletter blood, Coral polyps, Purger mouth, Rabid foam). Cyanotype trail: drip dots replaced by `inkTrails` drawn with `WakeBatch.addInk` (per-point width: thin when fast, pools, sideways wander, spreads and fades as it dries, tide line in the wake shader); wakes off in Cyanotype. Tendril threads sag, sway, fade. Liquid polish beyond these: waiting for the owner to point at specifics.
- Owner batch: lineage nodes draw the real model (`drawPortrait`, now with the whole hyper from `complexOf` and a shaped body from `formRim` via `portraitBody`; glyph fallback when no ORIGIN stage). Ink trail subtler (alpha 0.2, 55% toward paper, spreads 2.4x as it dries, feathered edge breaks up as it fades). Menu: covers monotone until hover for every stage (lit 0); column tops Cyanotype blue (CYAN_EDGE/WASH in Strata). Full-speed lines: stirred air motes stretched by speed x 0.16; capped at 2.5 sizes and fainter (assumed cause, check in play). Left click huddles the group (huddleSqueeze 0.35 for huddleTime 1.6 s, proposals). Hunger lines only for `hungry` wanderers, not lured, dashing or frenzy-kind. Vaccine sits under Support pairs in the lineage (it has no ability yet).
- Owner: ink trail more liquid, caustic, dissolving. Cause of the sucked-up look: a 140-point cap cut the tail at speed; now only age removes ink (cap 600, points every 0.5 r). Wake data carries dryness (stride 15, aDry); the shader gets world position and time (uCam) so the noise is pinned to the world and drifts; drying ink turns into caustic filaments and spreads to 4.2x. Seen in the browser at full speed only; feel needs the owner.
- Owner fixes: ink has no drying (no caustic, life 1.3 s, widens 2.2x as it disperses). Hunger line only while the duplicate is on screen. Births: the main cell already rolled 50/50 (checked: Quils 142 / Harpoon 158; Outbreak 150 / plague 150); the group drifted because a duplicate's daughters copied the parent, and Outbreak divides fast and in threes. Now a daughter of a parent carrying something the main births rolls from the main's shares (daughterMutation; proposal, the old rule was copy). Test added (510). Tutorial slower: pop-ups stay at least 3.5 s, fade 0.6 s; pause 0.8 -> 1.5, popDelay 1.1 -> 1.6, poisonedFor 1.8 -> 2.8, fogFade 1.8 -> 2.4. Not played through.

### 159. 0.48.0 Mass thresholds (branch mass-thresholds)
- Owner: a reorganize adds the duplicates' mass to the main cell, whose new mass is the top of its range; no rescale, background or enemy change. A group mass threshold brings the rescale, background, enemies and camera; the scale resets; each threshold 15% higher; one threshold per reorganize at most; duplicate cap 50 + 25 per threshold, max 250; reorganize without mutations again (`fuseNeedsMutation` false).
- Rules in `MassRules.ts` (pure, `massrules.test.mjs`): duplicate range [dMin, dMax0 * sqrt(top/top0)]; main range [top - max(dMin, w0 * g), top] (rule A); threshold top0 * 10 * 1.15^era (was 3.33; owner: much higher); crossing scales mass by top0/T, capped at half the next threshold (`thresholdCap` 0.5, proposal: 0.98 let the next reorganize cross at once). Maths in MASS_AND_GROWTH section 0.
- OriginSim: `era`, `mainTop`, `cellCap`, `threshold`, `groupMass`, `reorganizeCrosses`, `stepsUp`; tier, spawn ranges, boss, parallax and background preview follow the era. Hunger and the reorganize need still follow each reorganize (proposal, keeps the cycle pacing). After a reorganize the main cell sits just under full, so it sheds only on its next meal (else the gain split off at once).
- Tests 518 pass (legacy per-reorganize tier test runs with `thresholds: false`; new sim test for under/over the threshold). Lab: group mass / threshold / era row; cap uses `cellCap`.
- Checked in the lab: under the threshold top 237 -> 620, radius 9.4 -> 19.1, no rescale; crossing at 820 / 789 -> era 1, top 246, cap 76; a 5287 group crossed once. 251 cells: 2.8-4.5 ms work per frame. Not played through; pacing of thresholds (10, 1.15) and the main cell's size on screen before a crossing need the owner's playtest. Ink darkening fix still unchecked over a long run.

### 160. 0.49.0 Gameplay update part two: Antibody pairs (branch gameplay-update-2)
- Owner: continue the gameplay update. Next step from entry 158: abilities for Vaccine and the five Antibody support pairs, from the doc "FLOW mutation abilities and combinations" (all proposals, numbers too).
- Vaccine `vaccine`: a toxic enemy in its aura makes the duplicates there immune (resistTime 6 s, every 10 s). The doc had "each enemy it converts"; Vaccine converts nothing (the cleanser leaf does not convert), so it triggers on a toxic enemy coming near (proposal).
- Serum `serum`: cures one infected duplicate every 12 s. Beacon `beacon`: toxic enemies within 260 are pulled at 70/s to a point 160 beyond it, away from the main cell. Filter `filter`: no infection within its aura (in `infect`; aura stands in for "linked"). Phage `phage`: drains toxic enemies it touches (0.35/s, feeds 0.4). Inoculum `inoculum`: every 8 s, cures an infected duplicate in its aura and strips half a toxic enemy.
- Events use the plain hyper ring; no art of their own yet. Tests 522 pass (one per ability). Checked in the lab: all six take their abilities, Serum cured, Inoculum halved a toxic enemy. Not played.
- Left in the gameplay update: the other ten support-pair abilities (Lumen, Siren, Firefly, Wisp, Weaver, Strangler, Mycelium, Lamprey, Tick, Puffball), states Gathered, Wounded, Exposed, Infected, hyper levels to 3, new enemies (mimic, spitter, thief), Mantle projectile weakness (waits for the spitter), bosses.

### 161. 0.49.1 Faster start (branch gameplay-update-2)
- Owner: the game takes a little long to load. Measured: files arrive in 0.15 s; one 4.5 s freeze on the first title frame, all in `paintCyanCover` (0.3-1.9 s per cover).
- Cause 1: the cover canvases were `willReadFrequently`, which keeps them on the CPU, where every blur filter is very slow. Dropped it (CyanCovers `canvas`, CoverArt `layer`); each is read back only once or twice. Six covers: 4566 ms -> about 370 ms.
- Cause 2: the one-cover-a-frame guard used the clock, which moved on while a cover painted, so all six painted in the first frame. Now a flag cleared by a microtask (one per frame task).
- Checked in the browser: longest freeze at start 237 ms (was 4549), covers look the same grey and in colour with the focus on hover; starting ORIGIN has no freezes. Electron launch itself not measured.

### 162. 0.50.0 Start size, lab redesign (branch gameplay-update-2)
- Owner: start the game the same size as in the lab. Measured: the opening ended with main mass 727 (radius 22) against 154 at the start; its practice reorganize added the tutorial group under mass thresholds. Now the intro reorganize (introFuse) leaves the main cell at its starting mass and top. Test added.
- Owner: big lab update (cleaner, more usable, remove what is not needed). Rewrote MutationLab.ts: tabs Group, World, Info, Tools; one mutation picker (Leaves / Hyper-mutations by family) with one card and actions (Birth 1, Birth 3, Whole group, Add to DNA, Carrier); Group box (by DNA, plain, fill, infect, kill, clear, ready); DNA box with the final trees; status chips (fps, ms, duplicates / cap, mass / threshold, era); toggles shown filled.
- Owner: lab duplicates are born as in a division: `sim.labBirth` (pops out of the main cell with a kick, mass rolled in its own range, hyper range for hypers; costs the main cell nothing). Checked: plain 89-132 in 67-133, Quils about 175 in the hyper range.
- Removed (my picks, say if any is missed): the Look switch (old renderers, key P), help texts for retired kinds, "+3 of the top", the HUNT keys note, the long music note. Movement moved from the top of Play to Tools.
- 0.50.1, owner: Group tab simpler and clearer. Three numbered boxes: 1 Pick a mutation (card: name, one line, effects folded; Birth 1 <name>, Birth 3, Give to all or Infect 2 for toxic picks), 2 Group (Birth 3 by DNA, Fill, Ready to reorganize, Kill one, Clear all; plain births dropped), 3 DNA (slots for 4 leaves, 2 hypers, final; Add <leaf>, Bond, Clear; finals folded). Carrier of the picked leaf moved to World. Checked in the browser.

### 163. 0.51.0 Mutation cards: origin, MORE, live demo (branch gameplay-update-2)
- Owner: cards should say how you got a mutation (its two parents for a hyper), and a way to see more: a better description, its stats and percentages, a little video of the ability.
- `FindDetails.ts` (pure): `findOrigin` (hyper: Made from A + B; Happy: a toxic leaf tamed; toxic pairs; finals: how each forms, from finalKindOf; leaves by role), `findDetails` (fuller texts per leaf and per ability, capped stats from describeMutation, a leaf passive line), `demoFoe`, `FINAL_TREE`. Texts are proposals.
- `MutationDemo.ts`: the "video" is a live tiny OriginSim (quiet config) with 4 duplicates of the find (labBirth), 2 plain, food and the foe its ability is for (hunter, prey, toxic), your cell circling; restarts every 8 s; drawn in the lens with the real models via the portrait; decoys, baits, burrs and spores glow; toxic enemies dashed (not colour alone).
- DiscoveryCard: origin line (italic) on every card; MORE / BACK button (Lineage: clickable, hit areas in screen pixels); in a run right click toggles MORE (the mouse may be captured); the larger page shows the demo, What it does, Numbers (two columns only when every line fits), the passive.
- Tests 526 pass (every find has an origin, a description and numbers; every demo runs 10 s). Checked in the browser: in-game card and MORE (Angler), Lineage card, MORE button and BACK (Lancet). Right click in a captured run not tried by hand. In the dev browser I unlocked every find to test the Lineage page.
- Owner follow-up: a hyper-mutation card just says the combination (Glow + Spikes), no further explanation; live demos off for now (DEMOS false in DiscoveryCard; MutationDemo kept, still tested).
- Owner: the origin line only on hyper-mutation cards (not leaves or finals).

### 164. 0.52.0 Support-pair abilities (branch gameplay-update-2)
- Owner: commit, continue the gameplay update. Committed 0.49.0-0.51.0 first.
- The ten support pairs get small abilities, from the doc "FLOW mutation abilities and combinations" (all proposals, numbers in OriginConfig): Lumen lumen (shadow darkness capped at 0.45), Siren whirl (whirlpool among 2+ enemies, 3 s), Firefly lure (lure spores away from the group, eaten = gone), Wisp wisp (drains bleeding enemies in 300), Weaver net (strands to tethered duplicates hold crossing enemies 1.5 s), Strangler strangle (drains held enemies; holds what it touches 1 s, cooldown 5: an addition so it works alone), Mycelium sprout (2 spores where a linked duplicate dies near it), Lamprey ride (cling, bleeding enemies only), Tick tick (a kill near it makes the nearest other enemy bleed), Puffball puff (3+ enemies within 110 shrink 40%).
- States used as they exist now: Wounded = bleed, Held = held, Gathered = a clump check (no state field yet).
- Looks: whirl arcs, net strands, wisp lights, Lumen halo, Firefly lure without a ring (proposals).
- Tests 530 pass (abilities table; Siren, Puffball, Weaver, Strangler, Tick, Wisp, Mycelium). Seen in the lab: Weaver strands draw. Not checked: Lumen against the Umbra, Firefly and Lamprey in play, feel.
- Left: states as fields (Gathered, Exposed, Infected), hyper levels, new enemies, Mantle projectile weakness, bosses.

### 165. 0.53.0 Enemy states: Gathered, Exposed, cues (branch gameplay-update-2)
- Owner: commit, continue the gameplay update. Committed 0.52.0. Next piece chosen from the doc order (mutations, then enemies): enemy states.
- Gathered (proposal): an enemy with 2+ others within 40 of its rim (markGathered each step); moves at 0.7 speed; Puffball also bursts on a Gathered enemy.
- Exposed (proposal): Harpoon (while clinging) and Clam (clamp time + 4 s) crack the shell; drains and Quils take twice as much; Quils aim at Exposed first like Held.
- Cues, shape or motion not colour (proposals): Held ring + pinning strands, Wounded drop trail behind it, Exposed plates breaking off, Gathered chevrons pressing in.
- Tests 531 pass (Gathered clump, Harpoon exposes, Exposed drains faster). Seen in the lab: Gathered chevrons. Not checked: the other cues on screen, the 0.7 slow in play.
- Not done: Infected as an enemy state for plague builds (Pandemic plagued exists; spreading and Outbreak's faster spread wait for the owner on plague balance), hyper levels, new enemies, bosses.

### 166. 0.54.0 Infected, innards inside, lab carriers (branch gameplay-update-2)
- Owner: Infected only from Outbreak and Pandemic (not every plague duplicate). Built stepInfected: Outbreak duplicates infect enemies they touch; an infected enemy passes it to enemies touching it (infectSpread 0.6/s, doubled while an Outbreak lives; infectGap 15); when outbreakTime runs out it dies and returns as a plague duplicate (now with Outbreak too, not only Pandemic: proposal). Cue: boils rising and bursting.
- Owner: innards stay inside the cell. New InsidePen (Pen.ts) pulls lines and fits discs/circles inside the real body outline (formRim with the same turn as the liquid body, 0.84 of it, hunger shrink included). Used for leech, spores, antibody, plague parts (also on pairs and carriers) and the hand hypers Clam, Cocoon, Vaccine, Outbreak, Bloodletter, Burr, Seedbed, Hive, Fortress, Panacea, Coral, Purger, Lancet. Reaching parts (spikes, flagella, tendril threads, Halo, Mantle, Angler, Harpoon, parasite hooks) left as they are.
- Owner: lab carrier of any picked mutation (hyper and toxic too): the World tab button is always shown and sets the carriers mutation to the pick.
- Tests 533 pass (InsidePen; Outbreak infects, spreads, returns as plague). Measured in the browser: all 17 listed mutations draw inside their outline at radius 8 and 40. Seen: Carrier of Puffball. Not checked: killing a hyper carrier by hand, how parts look squeezed at the rim, the boils on screen.

### 167. 0.54.1 Innards follow the real edge, gentler stretch (branch gameplay-update-2)
- Owner: spores, tick and others still poked out; the stretch at speed looked poor. Cause of the first: 0.54.0 clamped to the resting outline, but the shader stretches the body (1 + 0.7 s along the heading, 1/sqrt sideways), adds waves and the soft-body rim.
- LiquidPack now keeps each bodys final rim, heading, stretch and radius by key (EDGES, edgeReach = the shaders local frame turned round); InsidePen uses it in play (0.8 of the edge), the resting outline in portraits.
- Stretch: 1 + 0.35 s (was 0.7); the 3- and 5-waves calm with speed (were growing with it); painted fallback 0.3 (was 0.5). Proposal for the owners playtest.
- Measured in the lab while moving (stretch 1.35): every innard of Clam, Firefly, Lamprey, Puffball, Tick, Vaccine, spores at 0.80 of the real edge. Seen: fast duplicates are rounded drops.

### 168. 0.54.2 Motion as pushed liquid, Cyanotype intro (branch gameplay-update-2)
- Owner: stretching should read as liquid pushed as you move quickly, not the model stretched; a little more noticeable than 0.54.1. Stretch now 1 + 0.12 s (painted fallback 0.15); the motion is in the rim (LiquidPack): front pressed flat (-0.12 s cos^2), sides swept back (+0.2 s sin^2 behind), a soft tail (+0.55 s back^3) with a ripple running down it; the drop term at 0.3 of before. The core stays round. Innards follow it (EDGES).
- Owner: the ORIGIN intro (Microscope) in the Cyanotype look: the glass pass prints it (light = Prussian-blue ink, dark = paper, grain and density like the waters print), and the black fill and the no-WebGL fallback use paper and ink. Normal look unchanged.
- Tests 533 pass. Seen in the lab: moving duplicates with a blunt front and a tail. Seen: the intro printed in blue on paper (two frames). Not checked: the end of the intro into the opening in Cyanotype, the motion in a real run.
- 0.54.3 (owner): the intro is printed in every look (uPrint always 1, paper fill); default look Background (DEFAULT_SETTINGS.style; a saved choice is kept, an unknown value now falls back to Background). Test updated, 533 pass.

### 169. 0.55.0 Growing big (branch gameplay-update-2)
- Owner: mass / main cell update. (1) Duplicates keep closer as you grow: slotPosition measures spacing, roam, sway, hops and the trail in u = (r / g) g^0.35 (g = main growth this era, growthOf(top)), from the main cells rim; same as before at g = 1. (2) A big main cell swims slower: handling.scale times bigSlowdown = max(0.75, 1 / (1 + 0.12 (g - 1))). (3) Mass cap 10,000 (MassPlan.massCap; reorganize never sets the main cell above it). (4) Big main liquid: the rims lumps scaled by 1 / (1 + 0.35 (g - 1)) and smoothed up to 3 passes (LiquidBody calm, smooth); the dents and corners at g 6 are gone. (5) Main cell look from its hyper-mutations before a final: tint toward their colours (0.35, two: 0.45 mixed), the newest ones outline at half strength (formMix), its hand parts at 0.8 size.
- All numbers and looks are proposals. Tests 535 pass (cap; closer and slower). Seen in the lab: a 9,400-mass main cell before and after the smoothing, the group closer, the main cell with Quils. Not checked: feel of the slowdown, every hyper on the main cell.
- Owner follow-up: the main cell's hyper look stronger: tint 0.7 (two: 0.8), the full outline (formMix 1, applied after the big-cell calming so it is not softened), parts at full size. Seen in the lab: Coral on the main cell.
- 0.55.1 (owner): Ticky Studios splash centred (mark, rule and glow); the ORIGIN intro fades to black (the eyepiece edge and the end fade multiply the printed colour; the fill after it is black). Main cell look: each hyper-mutation is half of it. One hyper: half its tint (k/2) and its outline at 0.5, the rest your own look; two: their colours averaged at their own full tint, both outlines at 0.5 (LiquidBody form2, formMix2, spin2), both hand parts drawn. Seen: centred splash, black after the intro, Coral alone and Coral + Quils on the main cell.

### 170. 2026-12-09 documentation consolidation (docs only)
- Entries 125-169 moved to the history; `ORIGIN_ROADMAP.md`, `design/MENU_COVERS.md` and the old long `MASS_AND_GROWTH.md` archived; `FUTURE_PLANS.md` (owner's plan merged with the open items) added; `MASS_AND_GROWTH.md` rewritten short.
- 0.55.0 / 0.55.1 (Growing big, centred studio mark, intro to black, each hyper half of the main look) were logged as entry 169; see the history.

### 171. 2026-12-09 update 1 audit (docs only)
- Started `FUTURE_PLANS.md` section 1 with a read-only audit: `design/UPDATE1_AUDIT.md`. No code, no version change.
- Found: 16 of 17 hyper ability events share one generic ring (only quills has its own effect); ten support-pair hypers have no hand-built parts; continuous abilities give no signal; Pandemic/Blight forms and colours look swapped in `OriginStage` (unverified on screen).
- Update 1 paused by the owner; plan reordered in `FUTURE_PLANS.md` section 1 (gameplay update 2, music, meta progress, animation/look/ability, gameplay update 3: bosses).

### 204. 2026-12-09 three.js demo: finer succulent, sculpted soil, sharper pots; canvas tree removed (0.75.0)
- Owner: remove the canvas tree; higher quality; soil not flat; pots pixelated. Brief: thinner, delicate, asymmetric leaves; less symmetrical silhouettes with negative space; distinct growth patterns; less plastic; organic soil with stones and moss; better terracotta.
- Removed `src/meta/TreeDemo.ts`, `Tree.ts`, `TreeFoliage.ts`, `tests/tree.test.mjs` (only the canvas tree used them); lab box is now "The plant" / "Open the plant".
- Rules (`Rosette.ts`): forms rosette / star / tower (`FORM_SHAPES`, proposals), `succulentStem` (tower stem lengthens and bends), per-leaf point, cup, wave, larger variation, lopsided lean. New test.
- Leaf mesh: thin lens section (thin margin, shallow top channel, keel below), narrower base; shader adds pointed tips, cupping, edge wave. Material: matte (roughness 0.62, low specular, almost no clearcoat), paler midrib, lengthwise streaks. Tower stem drawn as a tapered tube (tan base, green top).
- Soil: polar height field (mounds, crumbs, rise at the wall and the plant base), damp/dry shading, 1024 texture with soft grit, clods and bark, 27 lumpy half-buried stones, olive moss cushions, 700 crumbs and perlite. Textures cached.
- Pots: soft dots (`softDot`) replace hard per-pixel speckles; 1536x768 maps; painted once per pot and cached (first paint ~1.6 s in the pane, revisit instant). `wrapNoise` now 3D noise with a corrected height scale (fixed diagonal and dashed streaks; stems' bark changes a little). Softer terracotta colours, patchy bloom, damp foot band.
- Seen in the browser: rosette, star, tower, soil close up, terracotta close up, fig; no errors. Frame rate still not measured.

### 203. 2026-12-09 three.js demo: a miniature succulent, post-processing (0.74.0)
- Owner brief: small, delicate, stylised botanical plants like Viridi; start with one fully developed miniature succulent (geometry, materials, light), then growth, then post-processing; each effect adjustable to compare. Other archetypes (branching, fern, flowering) are NOT built yet: next.
- Rules (`Rosette.ts`, pure, tested): leaves one at a time at the golden angle; each lengthens with its opening (a small bud at the heart), widens, uncurls, leans out; later leaves bigger; oldest three dry. `settle` (spring, small overshoot) and `leanTowards` (plant leans to the window over ~14 s). Record: `plant: 'succulent'`, `rosette` settings, `succulentPalette`.
- Look (`SucculentLook3D.ts`): one closed fleshy leaf mesh (rounded tip, narrow base, flattish top, keel below) instanced; the shader sizes, bends, twists and skews each leaf. Colour gradient base to body, tip and edge blush, paler underside, mottling, roughness variation, powder (sheen), wrap light and backlight through thin parts, occlusion under newer leaves. Six palettes.
- Post (`PostFX3D.ts`, no new dependency): half-float scene target with depth; half-size blur for depth of field, quarter-size bloom of light above white; final pass with haze, tone mapping, grading, vignette, grain. Sliders per effect, a switch, Default look; saved under `flow.tree3d.fx`.
- Fixed a false ring on the floor (shadow camera depth 0.5..500 too coarse; now 1.5..8). Framing counts the pot's width. First visit opens on the succulent in the pale pan.
- Seen in the browser: Lola, Ruby, Elegans grown and half grown, post on/off. Frame rate not measured (pane throttled). The thin dark line at leaf edges is the crisp edge of the leaf section: owner to judge.

### 202. 2026-12-09 three.js demo: plants, pots, studio light (0.73.0)
- Owner (with a fiddle-leaf fig and a dieffenbachia picture): the bark looks hollow, see-through; add different plants; a simpler background; much better lighting; more detailed leaves; much better pots with depth, texture, different materials and variants.
- Bug: stem tubes were wound inside out (faces pointed in), so the far inner wall showed. Fixed in `TreeDemo3D` rebuild.
- Rules: `TreeSettings.plant` (`tree`, `fiddle`, `rubber`, `cane`; saves default to tree). `TreeBranches` forms per plant (cane: several stems from the soil, no branches; fig and rubber: one stem, a few late branches). `TreeLeaves` `LEAF_FORMS` per plant (spacing, size, tilt, life, where leaves start). New test in `tree3.test.mjs`.
- Look (`TreeLook3D`): a blade per kind (fiddle, oval, variegated, lance; stalk, wavy margin) and a 512x1024 leaf colour + relief map per kind (veins at three scales, quilting, variegation); stems bark / smooth / cane; tree crown lighting kept, big leaves lit leaf by leaf (`uCrown`, `uCurl` uniforms) with paler undersides. Studio: a cove room all round, soft window key light with floor shadows, contact shadow, environment with softboxes, Neutral tone mapping. Backdrop prints, fibres and edge removed.
- Pots (new `TreePots3D.ts`): 22 pots in 8 families (Terracotta, Concrete, Glazed, Painted, Stone, Metal, Woven, Wood), lathe with a rounded rim of real thickness, colour + relief + glaze/roughness/metal maps in one pass, inner wall darkening, unglazed feet. Panel: plant buttons, pot family then variant.
- Seen in the browser: each plant grown, fig seedling, five pot families; no errors. Frame rate not measured. Look needs the owner.

### 201. 2026-12-09 three.js tree: fuller crown, stylised lighting (0.72.0)
- Owner: the tree looks hollow; another big visual upgrade: proper lighting, a little more stylised like Viridi, a very subtly cyanotype background, prettier colours, more quality texture everywhere.
- Hollow because depths 0-2 shed every leaf and each leaf was lit by its own random facing. `TreeLeaves`: depth 2 keeps its leaves, closer nodes, bigger leaves, tufts of 5.
- `TreeLook3D`: crown lighting (per-leaf instance attribute with the crown's outward direction and depth; leaf normals bent 72% towards it, both faces lit alike), occlusion that darkens and cools the inside (leaves and wood), leaf-tinted rim, translucency; an environment from a painted sky (PMREM); Neutral tone mapping; sun, cool fill, rim. Textures: bark colour and relief (furrows, fibre, lichen), veined leaf, crumbly soil, pots 1024 wide with throwing rings, speckle and mottle, clearcoat glazes (Celadon, Cobalt, Ink), new pot details. Six palettes (Jade new). Backdrop painted per screen size: misty wash with faint brushed edge, exposure strokes, fibres, grain and very faint pressed plants (the 2D demo's print shapes exported). CSS vignette.
- Seen in the browser (grown Round, Weeping, sapling; Cream, Terracotta, Celadon; Spring, Summer, Willow); no errors. Frame rate and the look need the owner.

### 200. 2026-12-09 three.js tree rebuilt (0.71.0)
- Owner: the same visual update for the three.js tree, plus a brief (procedural trunk and branches from branches, growth from one progress value, buds that unfold into 3D leaves, wind, instancing, custom shaders, save and restore, controls for speed, branching, shape, leaf density) and two references (a cream Viridi-like pot with a band of crosses in teal mist; a willow sapling).
- Rules rewritten in `src/meta/tree/` (pure): `TreeGrowth` (runs to points to progress, and back), `TreeBranches` (the whole tree laid out once from seed, density and shape: curved limbs, children born after the parent's tip passes, extend with ease-out, thicken until the end; four shapes; cap 1100 limbs), `TreeLeaves` (nodes along limbs: bud, unfold, grow; leaves on depths 0-2 yellow and fall; growing tips always carry young leaves; tufts; catkins from finds), `TreeRecord` (save text with validation, localStorage `flow.tree3d.v1`). `tests/tree3.test.mjs` rewritten (9 tests).
- Look in new `TreeLook3D.ts`: wind and leaf unfold/flutter through `onBeforeCompile` on standard and depth materials, leaf translucency glow, bark and leaf textures, 9 lathe pots with painted (and bumped) patterns, soil with pebbles and moss, a misty fbm sky dome. `TreeDemo3D.ts` rebuilt: floating pot, soft shadows, mist and dust, falling leaves, auto-framing, the panel.
- Tuned in the browser: thinner saplings, framing, translucent leaves, a weeping shape that weeps. Proposals: all numbers, shapes, pots and colours.
- Seen in the browser (sapling, 40%, grown in three shapes, three pots, save/restore after reload); no errors. Frame rate not measured (pane throttled). Look needs the owner.

### 199. 2026-12-09 2D tree visual update (0.70.0)
- Owner: a massive visual update for the 2D canvas tree; leaf systems with leaves on the sapling; texture, polish, detail; a much better, slightly cyanotype background; better and more varied pots.
- `src/meta/TreeFoliage.ts` (pure): buds (a pair on every growing tip), shoots (nodes along young limbs as they pass, falling as the wood ages except on the outer depths), crown (twig clusters). Test in `tree.test.mjs`. `Tree.ts`: fuller crown (depth 7, wider spread, shorter trunk); saplings thinner.
- `TreeDemo.ts` redrawn: cached cyanotype backdrop (Prussian blue brushed on paper with a noisy soft edge, exposure streaks, light pool, faint fern, leaf and seed-head prints, fibres, grain; vignette). Bark lit across its width with grain lines; roots; leaves two-tone with midrib and side veins, flutter; pots as 72-sided lathes lit with shine and edge light, each with its own surface (mottled terracotta, speckled stone, crackled celadon, cobalt bands and wave, ink glaze with rust drips, woven basket, bronze with verdigris, mossy bowl); inner wall, soil, pebbles and moss; floor shadows; falling leaves that settle; dust motes. Five leaf colours; Print style maps everything to cyanotype.
- Seen in the browser (sapling, full, Print, three pots); no errors. Look needs the owner.

### 198. 2026-12-09 tree demo 2: three.js and three growth systems (0.69.0)
- Owner: another tree demo with three.js (new dependency, owner asked: `three` 0.187, `@types/three` dev); many more runs to grow fully; separate systems for tree growth, branches and leaves that work differently; leaves even on a sapling.
- `src/meta/tree/`: `TreeGrowth` (continuous: points per run, +finish, +boss; maturity = (points/300)^0.55, about 200 runs; trunk height and girth, girth lags; seeded S-bend kept as it grows). `TreeBranches` (discrete buds set at the bud line as the trunk rises, fixed at their height; a boss adds a strong bud; each branch grows by its own age to a cone-shaped length, twigs at fixed ages; low branches shed after 30% maturity). `TreeLeaves` (budget from runs and finds, base 14 so a seedling is in leaf, shared over the leader, the young stem and every tip by size up to each tip's hold; each leaf seeded by tip and number so it stays put). `TreeRecord` ties them (`addRun`, `treeAt`). Tests `tree3.test.mjs` (6).
- `TreeDemo3D` (three.js, lazy-loaded from the lab): lathe pots, tapered wood in one geometry, instanced leaves, sun with shadows, drag/wheel camera, simulated runs. Library served from `node_modules/three/build/three.module.js` + `three.core.js` (import map, serve allow-list, both exe builds).
- Seen in the browser at 0, 10, 60 and 200 runs, no errors. Open: the pot looks small under a grown tree; leaves are simple shapes.

### 197. 2026-12-09 meta progress update starts: tree demo (0.68.0)
- Owner: start the progress update with a demo of the tree; 3D with no library for now (maybe another demo later); open it from the lab.
- `src/meta/Tree.ts` (pure): `buildTree(seed)` gives a seeded 3D tree (two trunk segments and a side shoot, then a crown that forks in two or three, turned by the golden angle); every branch and leaf has a growth time so `grownBranch`/`leafOpen` show it at any growth 0..1, in even layers. `tests/tree.test.mjs` (3).
- `src/meta/TreeDemo.ts`: full-screen overlay, perspective projection on Canvas 2D, painter-sorted tapered limbs and leaves, faceted lit pot, floor shadow, sway. Drag turns (with momentum, then a slow idle turn), wheel zooms, Esc closes. Controls: growth slider, Grow from seed, One run, pots (Clay, Stone, Glaze), leaves (Spring, Autumn, Blossom), New tree. Lab Tools: "The tree" box.
- Seen in the browser (screenshots, no errors). Look and feel need the owner. Not decided: what grows it, the menu tab, saving.

### 196. 2026-12-09 song names, holos, warmer leads (0.67.0)
- Owner: Glowtide melody less sharp and warmer; Hush piano warmer; Glowtide to the Bulwark, the Rampart to the Mire; name all nine, three of them holos with a bracketed name.
- New `warm` lead (triangle through a 1300 Hz lowpass, eased attack, a sine an octave below) for Glowtide. Piano: FM index 1.2 to 0.55, third partial dropped, a filtered triangle body.
- `BOSS_SONGS`: toxic mire, bloom, rampart; shielded bulwark, glowtide, summit; shadow umbra, hush, lantern. `SONG_TITLES`: Sludgeworks, Acid Bloom, Iron Bog (March), Stronghold, Glowtide, Summit (Heights), Umbra, The Hush, Lantern (Wanderer). `HOLOS` = rampart, summit, lantern (one per boss). Names and the holo picks are proposals except Summit (Heights), the owner example. Tests 548. Not listened to.

### 195. 2026-12-09 music dissector, song tuning, holos removed (0.66.0)
- Owner: dissect songs in the lab; Glowtide softer melody, crunchier drums, fill with more impact; Lantern replace the spacey fill; Hush melody on piano, softer drums; remove the holos.
- Lab Music box: By group / Stage 0-5 (uses `layerOverride`), part toggles (`AudioManager.mutedParts`, checked in `PocketMusic.play`), Solo melody, Drums only, All parts.
- New song options `crunch` (tanh drive on the drum bus, noise grit on kick and clap) and `drumLevel`; new `piano` lead (FM struck string with octave and third harmonic). Glowtide: lead 0.5, crunch 0.6, fill with kick and clap under the toms and a crash on bar 1. Lantern: perc ratio 1 (woody), new block pattern, dry tom fill. Hush: piano, drums 0.55.
- Holos removed (songs, lab row, test). Tests 547; the three play in the lab with no errors. Not listened to.

### 194. 2026-12-09 music update, step 4: third songs and bolder holos (0.65.0)
- Owner: holos not different enough; three more songs, one per boss, super catchy like the Bulwark and the Umbra but adventurous. Holos now keep only the melody and pad (plus tempo, key, chords and every sound) and rewrite drums, bass and arpeggio (Mire holo: straight pulse, rolling off-beat bass, fast arpeggio; Bulwark holo: broken beat, syncopated bass, running 16ths; Umbra holo: steady ride, 8th-note bass). This loosens the round 2 rule (only drums) to fix "not different enough"; owner to confirm.
- New: Glowtide (toxic, A minor to C/G, 98 bpm), Summit (shielded, D mixolydian, 88 bpm, walking bass), Lantern (shadow, B dorian, swung 100 bpm, bell). Each has a two-bar hook that returns in bar 5. `BOSS_SONGS` now three per boss; `songVariant` rolls 0-2. Tests 547. Not listened to; names proposals.

### 193. 2026-12-09 holos redone (0.64.1)
- Owner: holos are variations of the same song: same core melody, different drums, same tempo, tonally the same, very close to the originals. `holo(original, name, drums)` takes the original and replaces only its drum voices (kick, snare, clap, rim, hat, open hat, tom, tonal perc). New drum patterns per holo (Mire: off-beat kick in odd bars, paired ticks, answering clanks, rising bubble threes; Bulwark: busier kick, snare with a ghost note instead of the clap, 8th hats; Umbra: late answering kick, rim on four with a ghost, paired hats, falling perc). The Umbra holo keeps the Umbra echo on perc. Test: every setting and every non-drum hit equal to the original, drums differ. Not listened to.

### 192. 2026-12-09 music update, step 3: holos (0.64.0)
- Owner: three more songs remixing the original three melodies, called holos. `PocketSongs`: `HOLO_SONGS`, `mireHolo` (118 bpm, metal kit, melody on a bell an octave up, rolling 16th bass), `bulwarkHolo` (108 bpm shuffle, toy piano), `umbraHolo` (124 bpm broken beat, soft synth lead). Each reuses its original's melody line and chords. Titles "The Mire (Holo)" etc. The lab Music box has a holo row.
- Open (owner): where holos play in a run. Now lab only; not boss songs, not boss-fight songs. Test: holos keep melody and chords, differ in tempo and lead sound, pass the layer and range rules. Not listened to.

### 191. 2026-12-09 music update, step 2: a second song per boss (0.63.0)
- Owner: make the three other songs, name them all, selectable in the lab. New in `PocketSongs`: Acid Bloom (toxic; 104 bpm, F# minor, 8th-note bass, nervous melody), The Rampart (shielded; 76 bpm march, C minor, walking bass, tom fills), The Hush (shadow; 70 bpm, heavy swing, A minor with a dark Bb, heartbeat kick, bell with long echo). `BOSS_SONGS` pairs them; `songForBoss(boss, variant)`; `OriginSim.songVariant` is rolled with the boss at each reset (same seeded roll, boss pick unchanged). The lab picker lists all six by name (it already listed `SONGS`). Names are proposals.
- Tests: 545 (both variants come up; every song named; the layer and range checks cover the new songs). All three play in the lab with no errors; not listened to. Next: three boss-fight songs.

### 190. 2026-12-09 the Mire, round 2 (0.62.1)
- Owner: more melody, slightly less murky, a little more industrial. Melody 15 to 34 notes over 8 bars, plus `MIRE_ANSWER` (a pluck answering in the gaps). Less murky: pad cutoff 450 to 750, bass cutoff 220 to 300, wobble Q 9 to 5 and depth 1.3 to 0.9, sick lead filter 1500 to 2200, the marsh hiss is a piston hiss again. Industrial: full hat hits are clockwork ticks with drips between, a `rim` clank pattern (metal FM), the clap is the metal slam with a little wet slap under it. Not listened to; owner listen needed.

### 189. 2026-12-09 music update, step 1: the Mire redone (0.62.0)
- Owner picked "murky and bubbling". `PocketSongs`: new MIRE (80 bpm, light swing, E phrygian with F, Dm and a sour Bb, an 8-bar melody), `swamp` kit flag and `sick` lead. `PocketMusic`: swamp voices (drip `blip` for hats, rising double bubble for perc, sinking bubble for toms, wet slap clap, dark marsh hiss), `wobble` bass (resonant saw, LFO 1.5x the beat on the cutoff) and `scoop` lead (two voices -16/+14 cents, sliding up 1.5 semitones into each note, slow wide vibrato). Layers unchanged (0 kick and pad .. 5 hiss and toms).
- Tests: the character test now checks the swamp kit, the sickly lead, a melody, and more bubbles. Checked it plays in the lab with no errors; not listened to. Every sound is a proposal; owner listen needed (lab song picker: Mire).
- Next in the music update: a second song per boss (3), then three boss-fight songs.

### 188. 2026-12-09 quick fix: the real cause of the menu flash (0.61.5)
- The 0.61.3 and 0.61.4 guesses were wrong. Found by driving the real Electron app over the debugging port (`--remote-debugging-port`, CDP: per-frame canvas brightness and menu state, plus a screencast). In `Menu.drawTitle` the launch overlay used `smooth((lt - 0.5) * 2)` with no clamp; for `lt < 0.5` that is negative and the cubic goes above 1 (5 at the start), so the first ~0.3 s of the 0.7 s launch was solid black, then the menu came back and darkened. Fix: clamp at 0. Now the launch fades smoothly menu to black, then the intro. Kept from earlier: the shader warm-up behind the title and no cross-fade from title to ORIGIN (both harmless, the warm-up removes a ~1 s first-frame stall seen in the preview).

### 187. 2026-12-09 quick fix: menu flash before the intro, splash unselectable (0.61.4)
- Owner: after 0.61.3 there was still black, then the menu again, then the intro. Cause: switching stages cross-fades the old stage's last picture (the menu) over the new one for 1.5 s. Fix: no cross-fade when ORIGIN is chosen from the title (`main.ts` switchTo). Probe in the preview: menu, then black, then intro, no menu frame between. #studio is `user-select: none`. Not seen in the exe.

### 186. 2026-12-09 quick fix: ORIGIN start hitch, shorter intro, rings (0.61.3)
- Owner: choosing ORIGIN in the menu hitched before the intro. Measured in the dev preview: 2 frames of 200 ms and 835 ms right after the click (stage creation itself is 1 ms), i.e. the GPU building shaders on the first ORIGIN frame (the intro shaders were also only created then, though the comment said "from the title screen on"). Fix: `warmMicroscope` (Microscope.ts) builds the intro shaders and draws a throwaway frame, and `main.ts` draws one silent throwaway ORIGIN frame (Proxy audio) behind the title once the GPU view exists. After: no frame over 60 ms after the click, intro running at once. Only checked in the dev preview, not in the exe.
- Intro: zoom 7 to 6 s, black 1 to 0.8 s. "Levels" are now "rings" in what the player sees (MORE page heading RINGS, notes); code names stay `hyperLevel`.

### 185. 2026-12-09 hyper levels on the MORE page (0.61.2)
- Owner: levels belong on the MORE page. Removed from the card text and lab card; `findDetails` returns `levels` (from `levelList`), `DiscoveryCard` draws a LEVELS section: gold badge with one ring per level, the boost, the kills needed. Checked by screenshot (Quils). Look is a proposal.

### 184. 2026-12-09 lab: enemy state buttons (0.61.1)
- Owner asked to see the states in the lab. Spawn row: Gathered (5 prey in a clump), Held, Wounded, Exposed, Infected (one prey each, state timer 60 s). Not looked at by eye yet.

### 183. 2026-12-09 hyper levels, round 2 (0.61.0)
- Owner: boosts for the rest, levels listed in the lineage, much slower. `hyperLevelKills` 8/24/60 to 40/120/300. Boosts added for Pearl (lure range), Coral (new `reefRate`, reach), Burr (spore count), Filter (aura; `near()` widens it for a levelled Filter or Halo), Hive (drain), Rabid (cooldown), Ravager (new `ravageEvery`: every 2nd birth withers, levels stretch it to 3/4/5; kills credited), Happy Frenzy (new `pickyRatio`). Note Hive and Rabid levels make a harmful hyper stronger. `levelText()` feeds the lineage detail text (`describeFind`) and the lab card.
- Prey "three white triangles": not a bug. It is the Gathered cue (three chevrons pressing in on an enemy that has enough other enemies close round it; `OriginStage` Gathered block). It appears when prey are in a clump, which looks like "when you get close". Left as is; owner to say if it should change.
- Not verified by eye: the lineage text wrapping. Owner playtest needed.

### 182. 2026-12-09 gameplay update 2, step 4: hyper levels (0.60.0)
- Owner: each level is a stat boost, different per hyper (strength, cooldown, range, size of effect), shown by a ring on the DNA tree. Built: `HyperLevels.ts` (data: three steps per hyper as config multipliers), `OriginSim.hyperKills` / `hyperLevel` / `hyperConfig(cell)` (the config seen through the level, live over the real one; used by `stepHypers` as a shadowed `c` and `auraR`, by Mantle and Outbreak), `creditKill`. Level from kills (my proposal, `hyperLevelKills` 8, 24, 60) by duplicates carrying the hyper: eating an enemy, Quils' kills, Lancet's kills. Levels are per hyper kind, shared by all its duplicates, and kept (no reset). DNA tree: one more gold ring per level; the node lights and a tone plays on a level-up.
- Covered: Quils, Fortress, Panacea, Halo, Lancet, Mantle, Vaccine, Serum, Beacon, Phage, Inoculum, Siren, Firefly, Wisp, Weaver, Strangler, Lamprey, Tick, Puffball, Angler, Harpoon, Happy Parasite, Bloodletter, Clam, Cocoon, Seedbed, Mender, Outbreak. Not yet (no hookable stat, or harmful for the player): Pearl, Coral, Burr, Filter, Hive, Rabid, Ravager, Happy Frenzy. Not credited as kills: poison, bleed, plague conversions, burrs. Not shown on carriers or in the lab cards. All numbers are proposals; owner playtest needed.

### 181. 2026-12-09 mimic, thief, spray round two (0.59.4)
- Mimic: spawn size x0.62 (lab 1.2 duplicate units); design black and yellow (yellow body, ink skin, big ink blotches); the bait food is flung backwards (`Nutrient.fling`, 650 units/s fading, in `moveNutrients`); hidden food pulses at normal food speed; hidden legs shorter, only their tips past the food.
- Thief: x1.25 size; black with red (skin, heart, spots, granules). Spray: fat round gobs with a wobble and clinging smaller gobs. Checked in the lab.

### 180. 2026-12-09 spray, mimic legs, black thief (0.59.3)
- Spitter: design now built on the toxic cell (acid tint, bright sac). The spit is a pour: `spitSprayTime` 0.55 s at `spitSprayRate` 75 drops/s in a +-`spitSpread` 0.2 cone, `spitSpeed` 520 with drag in the water; drawn as round short-tailed drops with a merging haze, flung droplets and threads between neighbours. Infection per drop unchanged (more drops: likely deadlier; tune with play).
- Mimic: about 0.6x the size (spawn and lab). Hidden it is drawn exactly as normal food (`baitSize` from `nutrientSize`) with 7 thin legs peeking out from under it (`drawMimicLegs`, under the food); sprung, 12 thin scuttling legs, a plain squat body, and the food it hid under is left as a real piece behind it (`burstFood`). The old streak and arms are gone.
- Thief: black design, two small claws ahead in `FORM.thief`. Checked in the lab.

### 179. 2026-12-09 own designs for the new enemies, liquid spray (0.59.2)
- Owner: 0.59.1 still looked like a toxic cell, a hunter and a prey. Each now has its own design (`creatureCell` in CellDesign.ts, `CellLibrary.creature`, toned for Cyanotype like the rest): spitter acid green in violet skin, big venom-sac nucleus; mimic food-yellow, ink skin and stripes, no hunter spikes or eye (paler while Glow lights it); thief turquoise, navy skin, cream heart. Forms made much stronger (long nozzle and sac; eight legs and a mouth notch; long hooked tail).
- The spray is drawn with the liquid layer's drops (`u.drop`) in the spitter's green, each with three trailing beads; the old ring beads are gone. Checked side by side with a toxic cell and a hunter in the lab.

### 178. 2026-12-09 new enemies in the liquid style (0.59.1)
- Owner: the 0.59.0 models (flat shapes drawn on top) did not match the game's style, and the P key (old painted look) is gone. They are now liquid bodies like every other cell: new rim forms `FORM.spitter` (nozzle ahead, sac behind), `FORM.mimic` (side legs, mouth notch), `FORM.thief` (lean, hooked tail) in `LiquidPack.formRim`, turned to the heading (the spitter to its aim). Designs: spitter = toxic cell; mimic = hunter design darkened (less while Glow lights it); thief = prey design darkened. The flat overlay bodies are removed; only the hidden mimic's faint streak and arms and the thief's thread stay. Checked in the lab; the shapes are fairly subtle at play zoom.

### 177. 2026-12-09 polish: own looks for the spitter, mimic and thief (0.59.0)
- Owner asked for own looks, a spray or an explosion for the spitter (I chose the spray, my call: it can be dodged and reads as liquid), a subtle mimic tell, food pushed behind a sprung mimic.
- Sim: the spit is `spitSpray` (5) droplets in a fan of +-`spitSpread`, each `spitDrop` of the glob size, living `spitSprayLife`; `Enemy.aim` faces the spitter's target. A mimic bursting out throws food within 2.2 radii aside (`burstFood`) and a sprung one shoves food it overlaps out and to its back (`plowFood`).
- Looks: `OriginStage.drawCreatures` (liquid look; the old painted look still draws the plain bodies for these): spitter = sac, shoulder spikes, nozzle; hidden mimic = food bit plus a faint streak and two twitching arms; sprung or lit mimic = dark crawler, six legs, fangs, lure on a stalk; thief = masked bandit, hooked tail (and the hooks from 0.58.0). Checked on screen in the lab at high zoom; the spray, the food push and the feel in motion are not yet seen. Not done: the toxic-explosion alternative.

### 176. 2026-12-09 intro in blue, enemies in the lab (0.58.2)
- Owner: 0.58.1 made the intro too quick; the whole should be only slightly shorter than before. `MICROSCOPE.zoom` 7 s, `black` 1 s (8 s in all; it was 10.6). The picture is now drawn grey and multiplied by a blue that fades toward black as the zoom goes on (`Microscope.draw`; canvas `filter` grayscale, so the shader scenes are untouched). The no-WebGL fallback is unchanged.
- Lab (`MutationLab.ts`, Spawn): Spitter, Mimic and Thief buttons, with a note on each counter. Look and pace need the owner's eye.

### 175. 2026-12-09 shorter intro (0.58.1)
- Owner: the intro should be shorter and simpler, less like a loading screen. `MICROSCOPE.zoom` 9 to 3.5 s and `black` 1.6 to 0.5 s (`Microscope.ts`); the layers, lunges and a click or held button to skip are unchanged, so the zoom is the same picture played faster. Not done: fewer layers (a simpler picture) if it still reads as a loading screen. Needs the owner's eye.

### 174. 2026-12-09 gameplay update 2, step 3: the thief (0.58.0), exe rebuilt
- A thief is a prey-kind enemy with `thief = true` (OriginSim), from reorganize `thiefTier` (3) up to `thiefMax` (2, one more per 3 reorganizes). It seeks the nearest healthy duplicate within `thiefSight`; on reaching it (`thiefGrab`, with the enemy contacts, so a duplicate cannot eat it first) it takes it (`stolenBy` / `loot`), runs from the main cell and drags it behind it. After `thiefHold` (7 s) the duplicate is lost.
- Answers: eating or killing the thief frees the duplicate; a Tendrils link (`tethered`) stops a theft and makes a thief let go. Glow does not lure it. Drawn with three spinning hooks and a thread to the loot; tones for steal and rescue. Not counted as prey for spawning; never divides.
- Intro: the only intro fix on record is the one that ends in black (0.55.1, already committed); it is in this build. Numbers and looks are proposals; owner playtest needed. Next: hyper levels.

### 173. 2026-12-09 gameplay update 2, step 2: the mimic (0.57.0)
- A mimic is a hunter with `mimic = true` (OriginSim), from reorganize `mimicTier` (1) up to `mimicMax` (3, one more per 2 reorganizes); the area keeps that many unsprung. Unsprung it sits still and the stage draws it as a food bit (both looks), hides it from mass tags and the danger warning. It springs (`mimicSpring` event) on the nearest cell it can eat within `mimicSpring` (90) of its edge, then is a plain hunter.
- Glow: a glowing duplicate whose light reaches it sets `lit` (0.6 s, refreshed): it is drawn as an enemy with a double ring, will not spring, and will not bite. The main cell and any big duplicate eat it as ordinary prey-value food. It is not counted as a hunter for spawning and never divides.
- Not done: duplicates still do not avoid food-looking bits; no sound for the reveal beyond the spring tone. All numbers and looks are proposals; owner playtest needed. Next: thief, hyper levels.

### 172. 2026-12-09 gameplay update 2, step 1: the spitter (0.56.0)
- A spitter is a toxic enemy with `spits = true` (OriginSim): from reorganize `spitterTier` (2) up to `spitterMax` (2, one more per 2 reorganizes) it keeps 0.55-0.9 of `spitRange` from the nearest healthy duplicate and fires a glob (`sim.globs`) every ~3.5 s. A glob flies straight and infects the first healthy duplicate it touches (immunity, Filter and Purifier still apply); the main cell shrugs it off.
- Because it is a toxic cell, every toxic counter (Antibody, Halo, Quils, cleanser) already works on it. Drawn as a ring that swells before a shot, a ringed bead glob, a tone on shooting. All numbers and looks are proposals.
- Not done: Mantle's projectile weakness, a Fortress wall or closed Bastion blocking globs, "met alone" (toxic cells still spawn beside it). Untested by eye and ear; owner playtest needed. Next: mimic, thief, hyper levels.

### 205. 2026-12-09 three.js demo: fern and flowering plant; pot shadows and pixelation fixed (0.76.0)
- Owner: build fern and flowering plants; dirt shadows show through the pot; pot sides look pixelated close up (succulent framing).
- Shadows: pot wall and soil now cast from both sides (`shadowSide` DoubleSide), smaller shadow bias. Pixelation: pot relief is a normal map (central differences) instead of a bump map; the pot texture's rows follow the profile smoothly (rounding banded it).
- New pure rules `src/meta/tree/SmallPlants.ts`: `fernAt` (fiddleheads unroll, leaflets open behind the unrolling, oldest fronds dry) and `flowerAt` (basal leaves, staggered stems, bud nods then lifts, petals fade and drop, seed head). Both give general leaf instances; the succulent now uses them too (`rosetteInstances`).
- Leaf mesh: per-material colours (leaves and petals differ), base shade per instance, cap 480. Demo: petal mesh, flower centres, frond and stem tubes, palette rows and slider names per plant. Palettes and all numbers are proposals.
- Tested: 2 new rule tests (563 pass), typecheck, build:desktop. Seen in the browser at full growth. Not seen: the unrolling in motion, wind on fronds, frame rate (the pane throttles).

### 206. 2026-12-09 plant view: chooser with unlocks, cyanotype room, metal pots fixed (0.77.0)
- Owner: fix clipping on metal pots, no green on copper, slight background blur, subtler dust, a style picker (this studio and a new cyanotype), a player UI to pick plant, colouring and pot; start with only the tree and basic terracotta, the rest unlockable later.
- Pots: the inner wall now keeps a wall's thickness inside the outer profile (`outerRadiusAt`); the urn's neck showed the inner wall and soil. Stones clamped inside the soil. Copper patina removed; zinc spangle finer and quieter.
- New pure `PlantChoices.ts`: item ids, starters (tree, Terracotta Classic; a plant brings its first colouring), `hasItem`, `unlock`, cleaning. Record: `colourings` per plant (replaces `palette` and `succulentPalette`; old saves migrate), `unlocked`, `backdrop`. First visit is now the tree in the Classic pot.
- Demo: chooser bar (Plant, Colouring, Pot, Room; locked = dimmed, dashed, lock icon, "Locked"), camera framed above it; lab buttons Unlock all / Back to the start and a room row. `POST.back` background blur; two dust layers; `BACKDROP_LOOKS` + `colourCove`.
- Open: how items unlock (runs, bosses, finds?); whether rooms are unlockable too (proposal: free).
- Tested: 1 new test (564 pass), typecheck, build:desktop. Seen in the browser: brass, copper, zinc, chooser locked and unlocked, cyanotype with fern. Not seen: the blur and dust on a full-size screen.

### 207. 2026-12-09 the player's plant room: saplings, menu mark, plant testing in the lab (0.78.0)
- Owner: a plant icon in the main menu to the plant room, without the left panel (that is the lab's "Plant testing"); saplings (type, colouring, seed) are the unlockables, start with a willow; every plant starts at 0%; the one on display gets the growth from runs; switch saplings and pots any time; less zoom; fix the floor; more depth of field; zoom on the plant.
- Record v2 (`TreeRecord.ts`): `saplings` (kind, settings, colouring, rosette, points), `current`, `pots`, `backdrop`; `addRun` grows the current sapling; v1 saves become one sapling. `PlantChoices.ts`: `SAPLING_KINDS` (29: plant x colouring; succulent forms mixed), `STARTER_SAPLING` tree-0, pots.
- Room (`TreeDemo3D({ testing })`): player mode has only the bottom bar (Sapling, Pot, Style), saves every choice; testing has the panel, its own save (`flow.tree3d.lab`), "Every sapling and pot", and buttons that fill or reset the player's save. A 0% sapling draws as 5% (sprout; proposal).
- Title: `plantMark` in TitleKit corners, `plant` option in Menu, opened from `main.ts`. Fixed a mismatch where Strata drew the corner marks with a different layout than the clicks used.
- Camera: closest zoom 0.72 (was 0.35); aim moves from the pot's middle to the plant's middle as you zoom in. Depth of field 0.8, background blur 1 starting nearer (FX key bumped to `flow.tree3d.fx2`, so saved looks reset). Floor: gradient per pixel (vertex colours showed the mesh's wedges) and no environment reflection (showed cube-map seams as diagonal lines).
- Open: real ORIGIN runs do not grow the plant yet (only the lab's simulated runs); how saplings and pots unlock.
- Tested: sapling test rewritten (564 pass), typecheck, build:desktop. Seen: menu mark opens the room and Esc returns, room at 0% with sprout, floor from above, testing view. Not seen: zoom limits by wheel in the pane, full-size screen.

### 208. 2026-12-09 plant room controls, mouse fix, pause menu (0.79.0)
- Owner: floor still had lines; subtler cyanotype; keep camera drag; Saplings/Pots/Style as icons bottom right that open the selections; the room's own pause menu (Settings, Main menu, Quit); the mouse vanished and nothing could be picked; the circle cursor in the room.
- Mouse: the title menu (open underneath) took every click in capture phase, and the game could capture the pointer. New `src/ui/Overlay.ts` (`markOverlay`, `overlayOpen`, `onOverlay`): Menu, MouseInput click handlers, the lab middle click and `wantsCapture` in `main.ts` all leave the mouse alone while the room is open. The circle cursor moved there (`CURSOR`, `CURSOR_OVER`) and the room uses it.
- Room (`TreeDemo3D`): chooser is three round icons bottom right, the selection opens above them (closed by default; click the icon again, the picture or Esc). Player Esc opens a pause veil (Resume, Settings, Main menu, Quit in the exe); testing still closes at once. `RoomHost` gives settings and quit; `Menu.openSettings(back)` runs `back` when settings close. The room skips rendering at zero size while set aside (it came back blank).
- Floor: the plaster texture streaked at grazing angles; the cove is plain matte now (grain gives texture). Cyanotype floor [130,146,164], wall [54,70,94].
- Tested: typecheck, tests, build:desktop. Seen in the browser: menu mark to room, icons and Style selection, Cyanotype, drag turns the camera, Esc pause, Settings and back to the room, no console errors. Not seen: Quit (exe only), the mouse in FLOW.exe with pointer capture.

### 209. 2026-12-10 plant room music and ten more pots (0.80.0)
- Owner: a music selection in the plant room; Stronghold, Umbra and Sludgeworks to start, the rest unlockable; ten more pots.
- `PlantChoices.ts`: `ROOM_SONGS` (the nine boss songs), `STARTER_SONGS` (bulwark, umbra, mire), `cleanSongs`. Record: `song` (null = silence) and `songs`; `giveSong`; old saves get the starting three. Lab "Every sapling and pot" also gives every song.
- Room: fourth icon, Music (Silence, then songs; locked ones dimmed with a lock and "Locked"). `RoomHost.music`/`leave`; `main.ts` plays the room song at every layer while the room is open and gives the title its soft music back on leaving. `AudioManager.setSilenced` stops the music without touching the on/off setting (song changes and unlock respect it). Plant testing (lab) has no Music tab.
- Pots: ten appended to `POTS3` (Rose clay, Dark fired, Moss trough, Ochre, Midnight, Blush, Clay and white, Slate, Verdigris, Rattan), so saved pot numbers stay valid. All locked by default.
- Tested: new music test (565 pass), typecheck, build:desktop. Seen in the browser: Music tab, Umbra playing at full layers, Silence holds after reopening, leaving restores the title music; all ten pots render without clipping. Not heard: the songs themselves in the room (the pane has no sound for me). Verdigris has only a few patina patches (may want more).
