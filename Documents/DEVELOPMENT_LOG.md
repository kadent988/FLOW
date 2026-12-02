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

### 2026-12-01 — Phase 2 milestone 1: ORIGIN cell loop (built, not playtested)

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
