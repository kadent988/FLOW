# FLOW — Project Guide for Claude Code

FLOW is a 2D, mouse-controlled, stage-based browser game about the progression of life, civilization, and creation. You are the project's designer-collaborator and implementer. Read this file first, then `Documents/GAME_DESIGN.md` (design source of truth), `Documents/ORIGIN_ROADMAP.md` (the versioned plan for ORIGIN's next milestones; bump its version and changelog when it changes), `Documents/DEVELOPMENT_ROADMAP.md` (plan), and `Documents/DEVELOPMENT_LOG.md` (what was built, tested, decided, and what is open). `Documents/CLAUDE.md` is the older project-instruction document; this file supersedes it and contains the same rules.

Last updated: 2026-12-05. **Version 0.18.0** (entry 124: ALONE drawn, hold to fold away, its song "Nowhere"; entry 123: ALONE playable; branch `alone`; `main` is still 0.10.0, tag `v0.10.0`). **Versions (owner, 2026-12-05): every update raises the version and adds its what's-new notes, together.** The number lives in `package.json`; the notes in `src/ui/WhatsNew.ts` (newest first, short player-facing lines), shown when the version number is clicked on the title screen or in the pause menu. Second number for new features, third for fixes; 1.0 = all six stages. A test (`tests/menu.test.mjs`) fails if the newest notes do not match `package.json`. It also shows in run logs. `Documents/REVIEW_0.10.md` is a critical review with proposals, none decided. **All of ORIGIN's roadmap (milestones 0.2–0.9, then the visual polish and optimization passes, log entries 53–97) is merged into `main`**; the milestone branches are gone and work now happens on short-lived branches off `main` (one per piece of work, merged after the owner playtests it, then deleted). State: Phase 0 and 1 done; ORIGIN is feature-complete per `Documents/ORIGIN_ROADMAP.md` (controls, opening, zones and currents, 15 mutations with DNA and hybrids, payoff, GPU liquid cells, layered music, three boss types, mass-based endless growth, quick menu and lab) but **has not had a full playtest since the roadmap was built, and has no ending** (the 1000-point ending was removed; the proposal is that beating the third boss ends ORIGIN and starts the pull-out into HUNT, not yet confirmed by the owner); Phase 3 HUNT milestone 1 is built and painted but untouched since 2026-12-02.

---

## 1. How to work with the project owner

- **Be a collaborator, not a yes-man.** Give opinions and name risks. Discuss design conversationally; ask **one important question at a time**, never a big questionnaire.
- **Never silently turn an idea into a requirement.** Keep three categories apart: *confirmed decisions*, *proposals*, *open questions*. Flag every proposal you implement in `DEVELOPMENT_LOG.md`.
- **Honesty about verification (strict):** never claim code runs, a build succeeds, tests pass, or a feature works unless you actually ran it. Always separate **implemented / tested / untested**. Headless runs cannot judge game *feel*, visuals or audio; say so and ask the owner to playtest.
- **Focused doc updates.** Do not rewrite whole documents for a small change. Explain what changed.
- **Ask before broad architectural changes** or adding dependencies (explain the trade-offs first).
- **Preserve the game's identity:** smooth, expressive mouse movement; organic motion; clear visual evolution; a deliberate change in mood between stages.
- **Branches:** `main` is always the playable, owner-approved state. Do each piece of work on its own short-lived branch off `main`, merge it only after the owner has playtested it, then delete the branch (local and remote). No long chains of branches built on each branch.
- Keep a playable build available at all times. Use Git commits before risky changes and after each working milestone (the owner uses GitHub Desktop; commit yourself if asked, with the attribution lines your harness specifies).
- After each work session update `Documents/DEVELOPMENT_LOG.md` with: what was implemented, what was tested (and how), what was not tested, decisions, known issues, next steps.

## 2. The game in brief

**You are the flow of life**, not any single organism. Each stage is further out in scale; every transition is a pull-back so the previous world becomes a detail of the next.

| # | Stage | Scale | Visible self | Mode | Target |
|---|---|---|---|---|---|
| 1 | ORIGIN | Microscopic | Cell, then group of cells | Body | ~10 min |
| 2 | HUNT | Ocean | A fish | Body | ~15 min |
| 3 | BREATHE | Planet | Sunlight leaving vegetation | Trace | ~5 min |
| 4 | CIVILIZATION | Planet (same globe) | Warm glow leaving cities | Trace | ~15 min |
| 5 | EXPANSION | Galaxy | A star leaving a constellation | Body + trace | ~15–20 min |
| 6 | ALONE | Nowhere | Trail of abstract shapes | Trace | Endless |

BREATHE + CIVILIZATION form one "Earth chapter" (BREATHE is the prologue; its vegetation becomes CIVILIZATION's map). ALONE is inspired by SpongeBob's "SB-129": a white void, eerie but open.

### Confirmed design principles
- **One handling, many expressions.** One shared handling model, used unchanged in every stage. Only *expression* (visuals, secondary motion) and stage mechanics differ. Stage abilities may push the flow beyond the handling as an extra push on top (owner-confirmed for HUNT, 2026-12-02); the model itself is never altered.
- **The world is the HUD.** No HUD by default. Feedback comes from the world and the player's form. Add a very slight HUD element only if playtesting proves it necessary. Cues must not rely on colour alone (use brightness, size, motion too).
- **No resets.** The player is never sent back to an earlier stage or section.
- **Every stage ends with a player-chosen moment (usually a click) followed by an outward zoom.**
- **Controlled scope.** Not a biology, city-planning or astrophysics simulator. Prefer procedural movement, formations and lightweight approximations over full physics.
- **Failure escalates then releases:** ORIGIN can lose unbanked progress; HUNT regresses one evolution step at a time with a recovery window; BREATHE none; CIVILIZATION overdevelopment starves vegetation; EXPANSION constant decay; ALONE none.
- **Audio:** sound effects in scope now; music is placeholder (the owner will write it); one music slot per stage so final tracks drop in without code changes.
- **Stages never share one generic glowing orb** as the player character; each has a distinct, readable form.

### Other stages (design summary; none built yet)
- **HUNT:** upgrades (owner rules, entries 28–29): eating gives points; when enough, the next thing eaten picks the upgrade: schooling prey = speed + left-click burst, crab = right-click curl (blocks attacks), nipper = spike (wounds; predator 3 hits, shark 5 and it bites straight back, eel/ray 2: entry 30), seahorse = vitality heal, shrimp/grouper/flatfish = % boosts. Spike kills of shark/predator/eel/stingray each give their own ability (jaws/menace/shock/barb, proposals). Enemies: predators, sharks, den eels, swimming eels, stingrays, nippers, seabed attackers. Fish driven by the shared handling; hunt prey, avoid predators; regression instead of death; health shown as fish vibrancy; abilities on mouse buttons (not locked: burst, dodge, hunt action, awareness); must feel distinct from ORIGIN. Open: abilities, upgrades, ending moment.
- **BREATHE:** prominent rotating 3D globe, sunlight path grows permanent vegetation, calm, no threats, ~5 min. Open: completion threshold, how the ending rule applies (shared globe, no outward zoom).
- **CIVILIZATION:** warm glow (also shows limited sunlight supply). Development appears where the flow moves: fast = roads, slow/lingering = settlements → villages → towns → cities; only on vegetation; cities consume nearby vegetation (greying land = strain); holding a mouse button restores vegetation as sunlight (limited); a rocket is built in visible stages fuelled by connected healthy cities, flashes when done, red edge glint points to it, click to launch. Open: terrain features, sunlight limits, overdevelopment harshness, launch site, teaching the speed rule.
- **EXPANSION:** star; restore dying stars that stay lit as a permanent constellation; progress decays; connected constellations slow decay; milestones set a progress floor; choose a few interacting hazards (gravity first). Environmental forces may push the flow but never change handling (proposed). Open: restoration action, energy, decay rate, completion moment.
- **ALONE:** white void, trail creates colourful abstract shapes, no objectives/enemies/score/timers, likely no music (maybe faint movement sounds and a lingering echo, proposed). **Built (entry 123, proposals, not owner-tested):** `src/stages/alone/` (`AloneSim.ts` pure rules, `AloneStage.ts` drawing); shapes by movement (slow circles, steady squares, sharp turns triangles, fast bars), colour drifting with distance, lingering grows a ring, a click scatters shapes, a grey outline pen; settled shapes baked per 480-unit chunk; faint echoing tones (`playTone` `echo`). Picked from the title's ALONE column or `?stage=alone`. **Entry 124 (owner asked; details proposals):** hand-drawn grainy look (`AloneInk.ts`: paper, wobbly ink, crayon, boiling grain), phrases/numbers/symbols in the trail, hold the left button to fold the drawing to one pixel that becomes the pen on a fresh page (`AloneReset.ts`; the grey outline cursor itself is unchanged, owner), and its own pocket-operator song "Nowhere" (F lydian, 74 bpm, `ALONE_SONG`, layers grow with the drawing via `layersFor`; replaces "no music").
- **Technical risk:** the rotating 3D globe is much easier with WebGL than Canvas 2D. Run a technical spike and **get approval before adopting any library** (e.g. Three.js).

## 3. Tech stack

- **TypeScript + HTML5 Canvas 2D**, browser-based. No bundler or framework. One runtime dependency: `pixi.js` (^8, owner-approved, ORIGIN's GPU drawing), loaded as an ES module through the import map in `index.html`. Dev dependencies: `typescript` (^6), and `electron` + `@electron/packager` for the desktop build (owner asked for a real .exe, 2026-12-04; `desktop/main.cjs` serves the game through an `app://` protocol). Node >= 20.
- `tsc` compiles `src/` to plain ES modules in `dist/` (module NodeNext), so **TypeScript imports must use `.js` extensions** (e.g. `import { x } from './x.js'`).
- Tests use Node's built-in runner (`node:test`) against compiled `dist/` code.
- Windows machine; the repo is at `E:\My Games\FLOW`, default branch `main`.

### Commands
| Command | What it does |
|---|---|
| `npm install` | First time only |
| `npm run dev` | `tsc --watch` + static server at http://localhost:5173 (refresh manually after "Found 0 errors"). `PORT=3000` / `$env:PORT=3000` to change port |
| `npm run build` | One-off compile to `dist/` |
| `npm run typecheck` | Type-check only |
| `npm test` | Compile, then run all tests in `tests/` |
| `npm start` | Serve the existing build |
| `npm run desktop` | Compile, then run the full game in the Electron desktop window (F11 fullscreen) |
| `npm run build:desktop` | The full game as a Windows desktop program: `build/FLOW-win32-x64/FLOW.exe` (ship the whole folder; Electron, log entry 82) |
| `npm run build:origin` | Shareable ORIGIN-only, endless test build: `build/FLOW-ORIGIN.exe` (Node 25.5+ `--build-sea`, no dependencies; see log entry 33) |

The page opens the title screen (entry 118, owner): six equal columns, one per stage left to right (ORIGIN, HUNT, BREATHE, CIVILIZATION, EXPANSION, ALONE; art in `src/ui/StageArt.ts`), grey until hovered; only ORIGIN can be picked (a click starts the intro); FLOW at the top, a settings gear bottom-left (a quit mark beside it in FLOW.exe), the version bottom-right; the cursor is a small white circle. Escape pauses with a side menu at the left edge (Resume, Settings, Lineage, Lab, Restart, Main menu, Quit on desktop); Settings and Lineage open beside it. Lineage (`Lineage.ts`, browser storage `flow.lineage`) lists past runs with the genes they wrote and what they do. Holding the left button during the intro shows a prompt bottom-right and skips it (`IntroSkip.ts`). (`src/ui/Menu.ts`, `MenuLayout.ts`; the ORIGIN-only edition keeps the older list title with `MenuBackdrop.ts`; log entries 105, 118.) Settings (`src/ui/Settings.ts`, localStorage `flow.settings`): volume, music, sounds, resolution 50–100% (`Renderer.resolutionScale`), mouse sensitivity (scales movement only while the mouse is captured, `MouseInput.sensitivity`), fullscreen (`Fullscreen.ts`: FLOW.exe opens fullscreen and switches through `app://flow/__window/fullscreen`; a browser goes fullscreen on the first click; F11 in the desktop build flips the setting). `?stage=hunt` opens HUNT directly; `?stage=sandbox` opens the handling test bed; `?stage=painter` opens the fish designer and `?stage=cells` the cell designer (procedural painter test modes); `?stage=lab` opens the lab. ORIGIN's ending moves into HUNT on a click.

**Developer tools live only in the lab** (owner, 2026-12-04, entry 97): the game itself has only Escape and `M` (music, remembered). Never add a dev key to a stage; add a control to `MutationLab.ts`. The game's picture keeps clear of its panels (`Renderer.setSides`), and a **middle click pauses the lab** and frees the mouse for them (entry 112; was right click until entry 116, owner), so right click reaches the game. Its panel has three tabs (`Tab` hides it): **Play** (movement: Old / Main / Experimental, in the lab only; mutations, DNA and hybrids, spawning, each boss type, world), **Info** (frames, group, world, DNA, mutants, infected, hybrids; replaces the old Y panel, G text and F counter) and **Tools** (`P` liquid / painted / old cells, `O` optics, `K` pointer mark, `V` dev view (entry 120: a mass number over everything; middle-click pause and point at a body for its full card), `L` liquid sliders, `H` movement and camera sliders, jumps `1` ORIGIN, `2` its ending, `3` HUNT, `4` its ending). HUNT's G/K/P work only from the lab or `?stage=hunt`. Older notes below that mention Y, B, G, L, O, P or R keys predate this.

**Quiet run log** (owner, 2026-12-04, entry 98; format a proposal): every ORIGIN run picked from the menu (never the title showcase, the lab or a lab jump) is logged with no on-screen trace. `OriginSim` only emits events (`lost` with a cause: hunter, prey, toxic, boss, hunger, carrier, other; `carrierKilled` with its kind); `RunLog.ts` (pure) turns them into one JSON record (format `flow-origin-run/2`: also time and losses per zone, and the zone of each reorganization); `RunStore.ts` saves it on each event worth keeping, every 30 s and at the end. `FLOW.exe` writes `runs/<id>.json` next to itself (`npm run desktop`: the repo's `runs/`, gitignored; fallback: Electron's user data folder), `FLOW-ORIGIN.exe` writes `runs/` next to itself (fallback `%APPDATA%/FLOW-ORIGIN/runs`), a plain browser keeps the last 10 in localStorage only. Lab → Tools → Runs shows and copies the last run. A file whose `end` is null was force-closed or crashed. `dist/build-info.json` (version, commit, uncommitted changes) is written by `scripts/build-info.mjs` from `npm run build`, `dev`, `desktop` and both exe builds.

## 4. File structure (actual)

```
CLAUDE.md                       this file
README.md                       run instructions, keys
index.html                      page with #game canvas and #fatal error overlay
package.json, tsconfig.json, .gitignore, .gitattributes
scripts/dev.mjs, serve.mjs      dev command and small static server
Documents/                      MUTATION_TABLE.md (every mutation, hyper-mutation and final, entry 117), MUTATION_TREE.md (entry 115 design, proposals), MASS_AND_GROWTH.md (how mass, growth, the reorganize meter and the mass-growth world-shrink work, entry 121), GAME_DESIGN.md, DEVELOPMENT_ROADMAP.md, ORIGIN_ROADMAP.md, DEVELOPMENT_LOG.md, CLAUDE.md (older)
assets/audio/{sfx,music}/       empty (.gitkeep); music slots are set in AudioManager.ts MUSIC_TRACKS
src/editions/origin.ts          ORIGIN-only endless edition entry point (Esc menu and M only); scripts/build-origin.mjs + scripts/origin-launcher.cjs package it as an .exe
src/main.ts                     entry point, game loop (dt capped 0.1 s), stage selection, panel, audio unlock on first pointerdown
src/core/handling/HandlingModel.ts   THE shared handling model (see section 5); Movement.ts the three movement styles (classic, smooth = the game's, flow = experimental), Pilot.ts joins mouse, handling and camera for the stages
src/core/camera/                FollowCamera.ts (the game's), GlideCamera.ts (experimental movement), CameraSettings.ts
src/core/input/MouseInput.ts    pointer x/y, buttons, onClick, contextmenu suppressed
src/core/trails/Trail.ts        reusable trails: 'fade' | 'persist' | 'off' (offscreen persist layer)
src/core/expression/Form.ts     expression interface (how a form reacts to handling)
src/core/audio/MusicLayers.ts   ORIGIN 0.8: music layers by duplicates (1, 5, 15, 30, 50) and LayerGate smoothing (pure)
src/core/audio/AudioManager.ts  Web Audio: unlock, loadSfx/playSfx, playTone (synth placeholder SFX), per-stage music slots with crossfade; SoftMusic.ts placeholder generative music (M toggles); in ORIGIN runs one of three boss songs plays instead (entry 100): PocketSongs.ts (pure patterns) and PocketMusic.ts (Web Audio drum machine and synths, "tonic" style, entry 101)
src/core/rendering/Renderer.ts  canvas setup, resize; always the screen's own resolution (DPR capped at 2)
src/core/painting/              procedural painter: Random.ts (seeds, noise), Palette.ts (paint box), FishDesign.ts (pure species/individual designs + hand-drawn outlines, `striking` predator pose), Painter.ts (baked grainy painted textures, kelp, coral, backdrop, drawBent along a spine), PaintTrail.ts (ribbons of paint and the short trail behind a fish), CellDesign.ts (pure cell species/individuals, liquid morphing outlines, background pour designs)
src/core/painting/Brush.ts     brush stamping (0.7 build step 4): bristle dabs made in code, tinted and cached; dab() and stroke()
src/core/painting/Creatures.ts  painted seahorse and seabed creatures (crab, shrimp, flatfish, snail, starfish, urchin, stargazer)
src/stages/hunt/PaintedOcean.ts  the painted ocean (sky, water, reflections, mound seabed in baked chunks, ribbon kelp, coral, dens); P shows the old one
src/stages/hunt/HuntSeabed.ts   rules for eels in dens and seabed creatures (no DOM)
src/stages/origin/OriginView.ts  puts ORIGIN on screen with Pixi: 2D canvas, liquid cells, 2D canvas on top, look filters
src/stages/origin/liquid/        GPU liquid cells (entry 52): LiquidConfig.ts (all numbers), LiquidMotion.ts and LiquidPack.ts (pure), LiquidShaders.ts, LiquidLayer.ts
src/stages/painter/FishDesigner.ts  ?stage=painter: reroll/lock species seeds, view individuals, worn paint
src/stages/origin/MutationLab.ts  ?stage=lab: the one home of all developer tools (tabs Play, Info, Tools) over ORIGIN (quiet world, no hunger by default)
src/stages/painter/CellDesigner.ts  ?stage=cells: reroll/lock ORIGIN's cell, prey, hunter, food and background seeds
src/stages/origin/Opening.ts    ORIGIN opening (pure step controller; the stage draws the fog of war)
src/stages/origin/CellSeeds.ts  ORIGIN's locked cell seeds (DEFAULT_CELL_SEEDS), browser overrides, CellLibrary; mutant(seed), mutantIndividual, toxic() designs for mutations
src/stages/origin/World.ts      ORIGIN zones (light/dark/toxic, soft Voronoi map) and currents (pure, seeded)
src/stages/origin/OriginView.ts  PixiJS view: 2D canvas under, liquid cells (GPU), 2D canvas over, drawn into a texture then shown
src/stages/origin/liquid/       LiquidConfig, LiquidMotion (bridges, melt), LiquidPack (data table for shaders), LiquidShaders, LiquidLayer
src/stages/origin/LookConfig.ts  numbers of the finished look (zone colours, light, glow, contrast)
src/stages/origin/Backdrop.ts    the background on the GPU: PaintedOrigin's tiles, sub-pixel, lit, zone colours
src/stages/origin/Finish.ts      last pass: tight glow, contrast, darker edges, dither (O in the lab)
src/stages/origin/Pen.ts         small drawing interface (soft, disc, line, circle, spike) for a 2D canvas or the GPU batch
src/stages/origin/FxBatch.ts     pure per-frame lists of effect shapes; FxLayer.ts draws them as instanced GPU meshes; FxShapes.ts traps and carrier armour
src/core/rendering/FrameClock.ts even time steps for the game loop (pure)
src/ui/WhatsNew.ts              what's new per version (click the version number); update with every version bump
src/ui/LineageView.ts           the Lineage page: a stem of generations and each one's DNA drawn as a tree; All genes page (temporary)
src/ui/Menu.ts                  title screen (six stage columns) / side pause menu / settings / lineage page (Escape pauses); StageArt.ts the columns' pictures
src/stages/origin/IntroSkip.ts  hold the left button to skip the intro (entry 118)
src/stages/origin/DevView.ts    the lab's dev view: mass over everything, a hover card while paused (entry 120)
src/stages/origin/Lineage.ts    the gene lineage: one record per run, codex, browser storage (entry 118)
src/stages/origin/liquid/GeneBubbles.ts  DNA bubbles with physics in the main cell's liquid layer (pure)
src/stages/origin/liquid/LiquidPanel.ts  live liquid settings sliders, saved in the browser
src/stages/origin/RunLog.ts     the quiet run log, pure: sim events in, one JSON record per run out (entry 98); RunStore.ts saves it (browser storage, PUT /runs/ to FLOW.exe or the ORIGIN launcher), RunWatch starts and ends runs
src/stages/origin/DnaTree.ts     the faint DNA icon tree in the bottom-left corner (entry 115)
src/stages/origin/Payoff.ts     ORIGIN 0.6: fusion payoff scaled by duplicates fused (fuseFx), kill motes that home into your cells (stepMote)
src/stages/origin/Mutations.ts  procedural mutations (seed -> random bonuses/debuff), descriptions for the lab Info tab
src/stages/hunt/PaintedFish.ts  HUNT's locked seeds (DEFAULT_SEEDS), browser overrides, texture cache
src/core/errors/ErrorHandler.ts window error handlers, visible overlay
src/stages/Stage.ts             Stage and PlayableStage interfaces, STAGE_ORDER
src/stages/origin/              ORIGIN prototype: OriginConfig.ts (all numbers), OriginSim.ts (rules, no DOM), OriginStage.ts (camera, drawing, effects, SFX), CellRenderer.ts, EnemyRenderer.ts, PaintedOrigin.ts (painted test look, on by default; P shows the old one), AirField.ts (particles + wakes), FishTransition.ts (ending)
src/stages/hunt/                HUNT prototype: HuntConfig.ts (all numbers), HuntSim.ts (rules, no DOM), HuntStage.ts (camera, drawing, leaps, idle, ending, SFX), FishRenderer.ts (side-view fish), OceanRenderer.ts (sky, waves, water, light, seabed, coral, kelp, sea grass, jellyfish; cached sprites, detail scaling), Ripples.ts (surface ripples + swaying plants), Motion.ts (idle + leap maths), HuntEnding.ts (ending timing)
src/stages/alone/               ALONE prototype (entry 123): AloneSim.ts (rules, no DOM; numbers in ALONE), AloneStage.ts (paper, chunk pictures, pen, hold-to-fold, tones), AloneInk.ts (hand-drawn shapes, paper, grain), AloneReset.ts (fold timing, pure)
src/stages/sandbox/             Phase 1 handling test bed: HandlingSandbox.ts + forms/{CellForm,FishForm,StarForm}.ts
src/ui/TuningPanel.ts           developer slider panel (saved in localStorage), "Weight now" bar, Copy values, loadSavedParams()
tests/handling.test.mjs         15 tests
tests/origin.test.mjs           ORIGIN rules (incl. balance and mutations)
tests/opening.test.mjs          ORIGIN opening: steps in order, calm world, fog, hunter, new duplicate, carrier, skip
tests/zones.test.mjs            ORIGIN zones and currents: map, soft borders, streams, spawn rules per zone, pushing
tests/mutations.test.mjs        ORIGIN 0.5 named mutations: one test per behaviour, toxic scaling
tests/liquid.test.mjs           liquid cells: packing, bridges, melt
tests/music.test.mjs            ORIGIN 0.8 music layers by group size
tests/boss.test.mjs             ORIGIN 0.9 boss types: toxic, shielded, shadow
tests/payoff.test.mjs           ORIGIN 0.6 fusion payoff scaling and kill motes
tests/mass.test.mjs             ORIGIN 0.7 mass growth: world rescale, clumps, fading
tests/hybrids.test.mjs          the mutation tree, round 4 (entry 116): leaf rules, gating, finals, hyper-mutation abilities
tests/controls.test.mjs         ORIGIN controls: hold to reorganize, gather, hunters ignore small groups, idle foraging
tests/fish.test.mjs             ORIGIN ending (cell-to-fish) timing and shape
tests/songs.test.mjs           ORIGIN boss songs: patterns, layers, boss picked at run start
tests/clock.test.mjs            even frame steps without drift
tests/menu.test.mjs             title columns, side menu, lineage record, intro skip
tests/devview.test.mjs          the lab's dev view: mass is radius squared, the hover hit test
tests/alone.test.mjs            ALONE rules: shapes along the path, shape by movement, colour drift, rings, click scatter, chunks, phrases, symbols
tests/alone-reset.test.mjs      ALONE hold-to-fold timing, cursor growth, the "Nowhere" song
tests/hunt.test.mjs             HUNT rules
tests/hunt-motion.test.mjs      HUNT side view: water band, leaps, idle, fish body, ending timing, seabed, crabs, waves
tests/ripples.test.mjs          HUNT surface ripples and swaying plants
tests/seabed.test.mjs           leap dive, eels, sharks, seabed creatures, grouper and seahorse rules
tests/runlog.test.mjs           the quiet run log: losses by cause, reorganizations, gains, boss attempts, end, frames; every duplicate death reported once
tests/fx.test.mjs               ORIGIN GPU effects: batches of shapes, wakes
tests/upgrades.test.mjs         HUNT upgrades, abilities, kill abilities, nippers, swimming eels, stingrays
tests/painting.test.mjs         painter seeds, designs, variation, outlines, predator silhouette, paint trails
tests/cells.test.mjs            cell designs, liquid outlines that keep morphing
tests/look.test.mjs             post-processing presets and switches
tests/liquid.test.mjs           liquid cells: field maths, bridges, births, melting, shader table
```
Planned folders (create only when a phase needs them): `src/stages/{breathe,civilization,expansion,alone}/`, `src/core/transitions/`.

### Conventions
- Distances/speeds are in **"screen units"** = 1/1000 of the shorter screen side, times `scale = min(w,h)/1000`, so everything plays the same on any screen. Times are seconds.
- **Keep rules separate from drawing.** `OriginSim` is pure, seedable (mulberry32), DOM-free and unit-testable; the Stage draws and plays effects. Follow this pattern for new stages.
- All tuning numbers live in a per-stage config file, not scattered in code.
- Stages implement `PlayableStage` (`handling`, `update(dt)`, `render(ctx,w,h)`, `resize(w,h)`).
- Sub-step physics (max 1/120 s) for frame-rate independence.
- Don't use `rm`-style cleanups or edit `.git` unless the owner asks.

## 5. The shared handling model (Phase 1, owner-tuned)

**The game plays `smooth` (entry 111; owner's choice, entry 113).** The old and the experimental movement are lab-only choices. `HandlingModel` is the one shared model; every stage reads the same state (x, y, vx, vy, speed, speedNorm, heading, turn, ax, ay, **weight** 0 light to 1 heavy). How it moves is a style in `Movement.ts`, each with its own numbers, sliders, camera and group feel:
- **`flow` (experimental, entry 112):** the captured mouse moves an aim that lives in the world around you (`moveAim`, then `update(dt, x, y, true)`), never a point on the screen. Within 130 units the aim stays (exact steps), up to 256 it is carried along more and more (a flick throws you on), beyond that you cruise; reach 320. Pulling back brakes harder; no springing back; turns faster than it speeds up. Camera always glides along (`GlideCamera.ts`). A small soft light shows the aim.
- **`smooth` (the game's):** the pointer is a spot on the screen, kept within 340 units of you; the wanted speed grows with distance and bends softly into the top speed; two soft stages; light and heavy weight. `FollowCamera` rests near the middle. Acceleration 18000, ease distance 90, drag 0, turn rate 32, precision 0.6, heavy range 500.
- **`classic`** (old): owner-tuned 2026-12-01, before 111.

Top speed 1060 is the owner's. Stages use `Pilot.ts` (`target`, `follow`, `drawAim`); anything that steers for the player (dive, idling, ending) calls `update` without `ride`, and the aim waits.
Owner's goal: small movements almost pinpoint and easy; fast, far movements heavier, with a little flow, never too exact. Also: less clunky, polished, smooth, adaptive.

`MouseInput.capture()` takes the mouse on Play/Continue/Restart, so the Mouse sensitivity setting (0.2–3×) counts at once. Restart always starts the open game right after the intro.

## 6. ORIGIN — current rules (Phase 2, all build steps 2A–2F done)

Rules in `src/stages/origin/OriginSim.ts`, numbers in `OriginConfig.ts`. The development log (entries 1–9 and 20–26) has the history; this is the state as of 2026-12-02.

**Owner-confirmed:** small start cell; endless procedural map; enemies (prey and hunters) from level 0, constantly around the player (also ahead when travelling), of many sizes, dividing fairly easily, sometimes in clumps; giants always giant on screen; reorganizing is **never automatic**; duplicates gently flash ("electrons") when it is possible; a reorganization scores **(duplicates alive)²**; there is no points goal any more (the 1000-point ending was removed in entry 70; `goal` is Infinity) and the score is not shown (entry 97; the lab shows it); what ends ORIGIN is open (proposal: beating the boss); up to **100 duplicates** (`maxCells` 101, owner 2026-12-04; was 51, before that 21); the camera zoom changes only when you reorganize; nutrients never appear on screen; hungry duplicates wander, die, rejoin if they eat, reattach if the main cell comes close; painted look (procedural liquid cells from `?stage=cells`, three-layer pour background) replaces the old one (P shows the old one).

**Mechanics as built (numbers are proposals unless confirmed above)**
- Eating/dividing: cells absorb nutrients and smaller enemies (`eatRatio` 1.15); a full cell divides; followers sit in a formation behind the main cell.
- Hunger (duplicates only): rates by level `[0, 1/56, 1/40, 1/32, 1/28]`; wandering starts at 0.4 hunger; reattach within 110 units after 2.5 s of wandering.
- **Controls (roadmap milestone 1, entry 53; owner-decided, numbers proposals):** **hold** left click to reorganize: after 0.15 s the whole group is pulled in to the main cell over 0.6 s with rising notes, then fuses in 0.35 s (about 1.1 s in all, owner 2026-12-03; a click never stirs the group, and holding does nothing until the group is ready); a short **click** gathers wandering duplicates (4 s cooldown); **hunters only hunt you while you have duplicates** (`hunterIgnoreBelow` 1, owner 2026-12-03; minions do not); when the main cell is still, duplicates fetch nearby food and come back.
- **Microscope (entries 108–110, owner):** a fresh ORIGIN start first rushes down a microscope (`Microscope.ts` timing, `MicroscopeShaders.ts` pictures: one GPU program per layer) through ten layers, 9 s, all out of focus behind glass, then about 2 s of black, then pops the white cell in and the opening starts; a fresh click hurries it. At the opening's hold step `HoldPrompt.ts` shows a mouse icon with a filling ring (no text; owner-asked exception to no HUD).
- **Opening (roadmap milestone 2, entries 56–57; steps owner-decided, numbers in `OPENING` proposals):** `Opening.ts` runs in a fog of war (a circle of vision that grows each step, the whole screen at the end): food → prey (first duplicate) → a hunter eats it → you eat the hunter → a new duplicate pops out → a blue carrier (looks like the normal main cell) your duplicate strips (you turn blue) → hold to reorganize (fog clears, map opens). The camera is still and `sim.calm` stops all spawning until then. It plays on a fresh start only (not on Restart); **Skip the intro** in the pause menu skips it (entry 97; was N).
- **Zones and currents (roadmap milestone 3, entry 60; kinds owner-decided, numbers proposals):** `World.ts` lays out light (lots of food, few enemies), dark (many prey and hunters) and toxic (most carriers, toxic cells, traps) zones about 4000 units wide with soft borders; you start in a light zone. Multipliers `zoneFood/zonePrey/zoneHunters/zoneCarriers/zoneToxic` in `OriginConfig`. Currents (winding streams, 320 units/s, owner: powerful) carry food, enemies and the main cell (pushed by the stage on top of the handling), push duplicates out of formation and sweep some away to wander (gather brings them back; not during a hold; entry 61). Background tints and streaks show them. `zonesOn`/`currentsOn` switch them off (older balance tests do).
- Reorganize: possible once duplicates have eaten `25 + 15·level` (the meter); a hold fuses the group (0.9 s); level +1, size grows (cap `sizeLevelCap` 6), more complex cell visuals (0–4).
- Hunters chase within 420 units; reaching the main cell halves the meter (`hurtLoss` 0.5, 3 s grace); they eat duplicates and divide after 2 meals.
- Ending (2F; its trigger, the old points goal, is gone since entry 70, so it only plays from the lab jump): the final cell bursts into small cells that flow into HUNT's painted fish while the camera pulls far out; click continues into HUNT.
- Camera effects (proposals): kick on divide/reorganize, shake on hurt/cell eaten/reorganize, slight pull-out at speed.
- **Balance (entry 35, proposals):** `levelGrowth` 0.55; enemy targets scale with the area the camera shows (hunters ^0.85, prey ^0.55); slightly less food.
- **Cursor lock (entry 35):** a click captures the mouse (pointer lock) while playing; Esc releases it.
- **Entry 46 (owner):** boss size 16; finds you once on screen; circles at the screen edge, steered with part of your velocity fed forward so it trails but keeps up at any speed; dark throbbing edge glow toward off-screen threats ahead when moving fast.
- **Entry 44 (owner):** boss shrinks 8% per bud and can be absorbed once small enough; buds when it eats and when its minions are all killed (no timer); size 11, slow stomping hunt, orbit follows your movement; minions 0.85x (edible); carrier health band removed (withering only).
- **Entry 43 (owner):** antidote carriers (20%) burst into shards, eat them all to cure toxins; duplicates 0.75x size; carrier health shown (shrink, grey, band); boss (hunts, kills, orbits, buds minions; its trigger is now as in Boss below, the lab spawns it); mutation icons and panel (now the lab Info tab, entry 97).
- **Entry 42 (owner):** a list of living mutants (now in the lab Info tab, entry 97); healthy `purify` removes fused toxic genes; mutation effects cached per step (big sim speed-up).
- **Entry 41 (owner):** a carrier kill gives one mutant duplicate (its line alone passes the mutation on); the main cell births that mutation only after a reorganize fuses it; toxin spreads slower (0.08); toxic `erosion` wears away permanent buffs; healthy `growth` makes newborn duplicates bigger.
- **Entry 40 (owner):** carriers have no spawn timer, just a density around the player (base 3, max 6); hunters are small chasers (rarely divide) or large very slow breeders (divide often), same look; giants are breeders.
- **Entry 36 (proposals):** enemy top speed capped (`enemyMaxSpeed` 420) and lowered; enemies divide every 6.5–13.5 s; traps lure nearby duplicates (lean, then break off and wander in); all sound effects through a quiet, muffled bus; placeholder soft microtonal music (`src/core/audio/SoftMusic.ts`), M toggles it (remembered); pointer marker moved to K.
- **Boss (entries 43–50, owner-confirmed rules, numbers proposals):** arrives after 30 min of play or a full DNA (entry 93; was 5000 banked points); stomps in slowly; once on screen circles at the screen edge, trailing your movement (`bossFollowCarry`); kills what it touches; buds minions (0.7–1.6x your size) when it eats and when all minions are dead, shrinking 8% each; absorb it once small enough; duplicates swarm minions (`swarmSlot`, `minionSwarm`). Collision warnings at full speed (OriginStage `drawDangerAhead`).
- **Mutation tree round 4 (entry 116, branch `mutation-tree`, not yet playtested; rules owner-confirmed, abilities, names and numbers proposals):** mains spikes, shell, cleanser, plague (one per run); supports glow (support), tendrils and spores (defence), leech (attack); toxic supports parasite, frenzy. Only main carriers spawn until a main is written; then the other mains wither (`witherOtherMains`, `carrierPool`). A leaf is the most carried allowed kind (`pickLeaf`, `canWriteLeaf`); plague as main allows only plague; with a healthy main plague never enters. Finals (`finalKindOf`, `FINALS`): Pandemic, Blight, Leviathan (AAAA: no duplicates, mass), Mirror (AB+AB), else by category Spear / Bastion / Garden. Each has a formation (`finalSlot`) and a right-click ability (`setAbility`, `stepFinal`; E in the lab). Main+main and main+support pairs are 16 named hyper-mutations with abilities (`HYPERS`, `stepHypers`); support pairs just add effects. Numbers in the entry 116 block of `OriginConfig`. **Entry 117 (owner):** no reorganizing after the final (`noFuseAfterFinal`), and then the left button also uses the ability (no E key); the main cell grows on screen per reorganize (`mainScale`: `mainGrowPerLevel`, `mainGrowMax`) and takes a shape and tint per final (`finalLook`, forms in `LiquidPack`); Leviathan `leviathanScale` 3.5; no DNA bubbles in the main cell. This supersedes the entry 115 line below.
- **Hyper-mutations round 5 (entry 122, owner rules, numbers proposals):** the lab shows a text card for every hyper-mutation pair (`ALL_HYPER_PAIRS`), not just the 16 with an ability. Panacea (cleanser+cleanser) is fully immune (its doubled, capped `immunity` was already 1; only the description needed fixing). Quils (was Thornback, spikes+spikes) is automatic while any enemy is near instead of a death-burst: shoots the nearest, shrinking it (`quillShrink`), killing it outright once under `quillKillBelow` of its own radius. Halo (cleanser+glow) draws nearby toxic enemies in (`haloPull`) and converts what it catches into a duplicate, taking priority over the plain toxic-contact rules (including the main cell's own pop-on-touch) for anything in its aura. Mender (cleanser+tendrils) continuously evens hunger out across nearby duplicates (`mendRate`) instead of topping up one target periodically. New pairs via `COMPLEX_OVERRIDES`: Happy Parasite and Happy Frenzy (any healthy main + that toxic support: the drawback is removed, a small buff added instead), and three debuffs for carrying two toxic supports together: Hive (parasite+parasite), Rabid (frenzy+frenzy), Ravager (frenzy+parasite). Plague is not really a main: `canWriteLeaf`/`applyLeaf` let it be written as a leaf at any point regardless of an established different main, and when it lands that way it turns every leaf already in the tree to plague in place (wiping bonded complexes and the final) instead of consuming a slot. Lineage shows plague in its own grey (`SPECIAL`), last among the kinds, role `'special'` (not `'main · toxic'`).
- **Mutation tree (entry 115, branch `mutation-tree`, not yet playtested; owner direction "all just ideas", details proposals; see `Documents/MUTATION_TREE.md`):** active kinds 5 healthy (spikes = spikes+flagella, shell = shell+camouflage, glow = glow+magnet, cleanser, tendrils) and 3 toxic (plague, parasite, frenzy); the rest retired (`RETIRED_KINDS`, seeds kept via `ALL_KINDS`). `sim.dna`: each reorganize bonds what waits, then writes one leaf (the kind most fused duplicates carried; repeats allowed; 4 leaves); full pairs bond into complexes (`complexOf`, 36 named), complexes into the final hybrid (`finalPowers`, acts on the main cell via `effects(main)`), which calls the boss instead of full DNA. Leaves give every duplicate a weak passive; the main cell births the top of each branch. Old hybrids no longer form. This supersedes the DNA/hybrid lines below.
- **Named mutations (ORIGIN 0.5, entry 62; lists and behaviours owner-approved, numbers proposals):** a mutation is one of 10 healthy kinds (spikes, flagella, glow, spores, magnet, camouflage, leech, shell, tendrils, cleanser) or 5 toxic (frenzy, bloat, contagion, plague, parasite; revised entry 65), fixed effects in `KIND_EFFECTS`, one seed/look per kind, a small body part each (OriginStage `drawParts`). Toxic drawbacks scale with the infected share. This replaces the procedural stats below (their code is unused). **DNA and hybrids (entry 66, owner rules, numbers proposals):** a reorganize writes each mutation the group carried, healthy or toxic, into the DNA (`sim.genes`, max `dnaMax` 6; no weak copies any more); the main cell births DNA entries (toxic ones infected). Full recipes (`HYBRIDS` in `Mutations.ts`) make hybrids acting on every duplicate: Purifier, Predator, Lantern swarm, Berserker, Bloom (spores + bloat), Symbiote (contagion + cleanser). The lab has DNA/hybrid buttons and its Info tab shows DNA and hybrids. Reach (entry 67): Purifier and Symbiote act on the whole group; Predator, Lantern swarm, Berserker and Bloom act only through their own hybrid duplicates (`Cell.hybrid`), which the main cell births. Glow entrances prey (they stop fleeing and swim in).
- **Mass growth (ORIGIN 0.7, entry 81, owner plan, numbers proposals):** `massGrowth` (on): a reorganize sums the group's mass (radius²); the main cell stays normal size and the world shrinks around it by your radius / sqrt(mass) (`rescaleWorld`, event `rescale`); no size steps per level (`sizeTier` 0); the zoom lags and eases back (`GROW_ZOOM_RATE`); outgrown prey and hunters (below 0.12 of a base cell, owner 2026-12-04) clump into harmless prey and tiny ones fade (`stepClumps`); the background grows with the lagging zoom and its parallax slows per reorganize (entry 83). Enemies 25% fewer in every zone, food 25% less, enemies divide every 10–20 s at most twice per line (`enemyMaxGenerations`), nothing spawns inside the view or the view the camera is pulling back to (`offScreen`, owner 2026-12-04, entry 84). Toxic cells leak subtle ink plumes. Old size tests run with `massGrowth: false`; `tests/mass.test.mjs`.
- **Boss types (ORIGIN 0.9, entry 90; types and rules owner-decided, details and numbers proposals):** one of toxic / shielded / shadow per run (`sim.bossType`); the screen darkens on arrival. Toxic: infects by touch, venom minions, infecting cloud trail. Shielded: shield ring (kills, blocks budding/absorbing) that drops for `shieldDownTime` after a free minion wave. Shadow: dark level (`sim.darkness`, fog), hides out of view, baits strand duplicates, darts at strays (beyond `shadowStray`; the group is safe from it), each lunge buds. All shrink per bud and are absorbed when small. Sizes by type (owner): toxic biggest, shielded middle, shadow slightly smaller; toxic and its minions really slow (`bossTypeSize`, `bossTypeSpeed`, `bossTypeMinionSpeed`). **Boss round 2 (entry 93, owner):** names the Mire (toxic), the Bulwark (shielded brute), the Umbra (shadow) in `BOSS_NAMES`; comes after `bossAfter` 1800 s of play or a full DNA; brings `bossGift` 5 of your own duplicates (`bornOfMain`, from your DNA); the Mire makes an arena (`sim.arena`; no wall: its ring and everything beyond is toxic and dooms duplicates, `Cell.doom`; its clock waits until it finds you, `bossFound`); the Bulwark and Umbra cannot be escaped; the Umbra cycles wave → lures → sneak lunge (`umbraPhase`, entry 94); losing clears every mutation (infections too) and shrinks you (the group stays). **Boss stage (entry 92, owner: time limit, losing = unbanked progress + a level):** `bossTimeLimit` per type; no ordinary spawning during the fight; edge dark closes in plus heartbeat (no HUD); out of time = meter and group lost, level -1, world grows back by the last growth step, the boss returns after `bossReturnPoints`.
- **First logged playtest (entry 99, owner 2026-12-04; numbers proposals):** very large hunters rarer (`giantChance` 0.04, was 0.12; `hunterSize` up to 2.5, was 3.0); only `divideShootChance` 0.1 of hunter divisions near you shoot the new half at you (was all); `hunterSight` 360 (was 420); dividing yourself is easier (`divisionCostBase` 5, was 6; `divisionCostPerLevel` 2.5, was 3). Parked: duplicates that block a few hits. Found: prey big enough can eat duplicates (an old rule, now logged as `prey`).
- **Second logged playtest (entry 100, owner 2026-12-04; numbers proposals):** zones by new rules: light = abundant food and prey, very few enemies and carriers, 70% of its carriers antidotes (`zoneAntidote`); dark = fewer hunters, more carriers, lots of prey; toxic = most carriers, no food, very little prey, no antidotes. The boss is picked at run start (`sim.upcomingBoss`) and its song plays all run: the Mire kick and bass, slow and industrial (entry 103), the Bulwark warm and melodic, the Umbra ominous (round 2, entry 101: calmer start, synth melodies, no crunch; round 3, entry 102: melodic song moved to the Bulwark); Lab → Tools → Music picks one.
- **Third logged playtest (entry 104, owner 2026-12-04; numbers proposals):** prey never eat duplicates or hurt you; prey the main cell cannot eat are surrounded like carriers (`bigPreyHpPerSize`, `bigPreyHeld`); light zones hunger at 15% (`zoneHunger`); toxic zones lots of prey and smaller hunters (`zoneHunterSize`) and toxic water that infects duplicates (`toxicWaterInfect`).
- **Mutation looks (entry 106, owner 2026-12-04; numbers proposals):** cleanser body a plus, spikes spiky (`FORM` in LiquidPack); carriers wear their mutation's parts and glow carriers glow; shaded shell, tentacle tendrils, oozing contagion with a trail, darker toxic-green plague with red; round 2 (entry 107): tendrils are the liquid reaching toward cells (`reachRim`), leech is a segmented worm (`FORM.leech`, entry 108), camouflage blends into the water, softer cleanser plus; frenzy twitches (`frenzyTwitch*`), bloat heavy (`bloat*`).
- **Payoff (ORIGIN 0.6, entry 68, proposals):** the fusion effect scales with duplicates fused (`Payoff.ts` `fuseFx`); kills burst into motes that home into your cells.
- **Mutations (entry 35, merged from `origin-mutations`):** the rules are owner-confirmed (GAME_DESIGN.md, ORIGIN → Mutations); the numbers and looks are proposals.
  - **Procedural since entry 37** (`Mutations.ts`): a mutation is a seed, giving random bonuses (healthy) or a debuff (toxic), and a matching cell species (`CellDesign` role `mutant`). Carriers are large cells of their species; mutant duplicates are individuals of it; infected cells are `toxicCell()` versions of their look. Near a carrier (140 units) the duplicates surround and feed on it; fleeing fast (380 u/s) or far (650) calls them back. Carrier health 2.1 x size squared.
  - Carriers, toxic cells and traps appear from the very start (owner; `mutationStartLevel` 0, `carrierMinGroup` 0). Attacking duplicates wear them down together, and the carrier wears them down. A kill gives the gene and unlocks it for new duplicates (35%).
  - Toxic cells and traps are the only sources of infection: a random toxic gene, death after 45 s.
  - Entry 39: + cleanse (cures nearby toxic duplicates), slow (enemies near it); toxic duplicates spread their toxin by touch; toxic debuffs + contagion, attraction, freeze; every effect capped (`EFFECT_LIMITS`); genes do not stack (fixed = 35% flat); `maxCells` 51 (50 duplicates).
  - Since entry 38: own bonuses act only on the mutant duplicate; a carrier kill only unlocks a 35% birth chance; reorganizing gives every later duplicate a weaker permanent version (0.35 x (1 + 0.5 + 0.25 ...) per copy fused). Bonuses: speed, hunger, drift, reach, appetite, spikes, armour (less damage), immunity (avoids toxicity), extraLife (recharging). Duplicates vary 0.8-1.2x in size.
  - Healthy mutations are stronger than toxic ones (larger ranges).
  - Genes act on duplicates only.

### Open ORIGIN questions
- **Mutations (ask one at a time):** the final list and strengths; what traps are and how toxic enemies behave; how carriers are introduced across cycles and how many.
- Does the balance change (entry 35) fix "too easy after reorganizing"? Owner playtest.
- **Owner playtest of the whole loop** (exit criteria): understandable without text, enjoyable, legible, stable over several cycles.
- **Difficulty at level 0 (bot finding, 2026-12-02):** a simple food-chasing, hunter-dodging bot lost about 15 duplicates a minute to hunters and in 2 of 3 seeds never filled the first meter in 30 minutes (one seed finished in about 12–13 minutes). A human protects the group far better than this bot, so this is a warning, not a verdict.
- Whether the squared score makes "when to reorganize" a real decision (waiting = bigger square but more cells lost).

## 7. Status

| Phase | Status |
|---|---|
| 0 Foundation | Done; owner verified audio and Git baseline |
| 1 Handling | Done; owner tuned over 3 rounds and set final defaults |
| 2 ORIGIN (2A–2F plus roadmap 0.2–0.9) | Merged into `main`. Rules, controls, opening, zones, mutations, hybrids, payoff, GPU look, music and bosses built across log entries 1–97; 363 automated tests pass (owner's PC, entry 97); packaged `FLOW.exe` steady 100 fps with 100 duplicates. **Full-run feel, pacing, length (target ~10 min, likely far longer), teaching of the many systems, sound and the look in motion are not yet playtested; the stage has no ending yet** |
| 2F cell → fish transition | Built 2026-12-02, painted since; its trigger (the removed 1000-point ending) needs replacing with the boss ending |
| 3 HUNT milestone 1 | Built 2026-12-02: fish on shared handling, schooling prey, stalk/wind-up/lunge predators, evolution steps, vibrancy health, regression + recovery window. Side view, leaps, seabed, abilities (entries 28–30). Ending proposal: at the top step, leap and click mid-air → pull out to the planet → placeholder BREATHE. Not owner-tested since entry 30 |
| HUNT painted art | Started 2026-12-02 on branch `painter`: painter module, fish designer, painted fish in HUNT (P toggles old fish). Revised from owner feedback the same day (tiny dot eyes, loose shapes, saturated grainy finish, slightly glossy paint trails). Same day: ocean painted to match the reference; sharks (hunt), eels (jab from dens), groupers, seahorses and seabed creatures (food, scenery, attackers) built, behaviour details are proposals. Fish now dives after a leap. Then (entry 19): speed work and automatic resolution, darker and simpler ocean, spacing on the seabed, smoother splash, evolution slowed (bot 3–4 min). Entry 20: HUNT darker, greyer, grittier; ORIGIN painted test look (enamel-pour blues); entry 21: made matte and grainy like HUNT (owner); entry 22: cell designer (?stage=cells), cells procedurally designed as morphing liquid blobs. Entry 23: far more blobby (pseudopods), camera 1.12x closer. Entry 24: third background layer, painted effects (splashes, rings, tethers, electrons), camera kick/shake/speed pull-out, painted ending into HUNT's painted fish. Entry 25: fat-blob middle layer, background tiles kept per size (fixed lag spikes), HUNT sun behind clouds, no dark band in leap splashes. Entry 26: sun visible again (sky split into bands and clouds), detailed middle layer; `painter` merged into `main`. Not owner-tested |
| Visual upgrade (ORIGIN) | Done and merged: GPU liquid cells, living background, brush stamping, optics, effects batched on the GPU (entries 51–97). The post-processing presets were rejected by the owner and removed. HUNT still uses the Canvas 2D painter, so the two stages differ in finish |
| 7 ALONE | First playable prototype (entry 123, branch `alone`): void, permanent trail shapes, rings, click scatter, echoing tones. Not owner-tested |
| Globe technical spike, 4–6, 8 | Not started |

### Known issues / housekeeping
- Ordering of entries in `DEVELOPMENT_LOG.md` is not strictly chronological (design discussion entry is last).
- Section 6 keeps the rule history entry by entry; where lines disagree, the later entry wins (the stale goal, boss trigger, key and Y-panel lines were brought up to date on 2026-12-04, entry 98).
- With the automatic resolution lowering gone (entry 97), a slow PC drops frames; Settings → Resolution (entry 105, on `origin-menu`) is the answer.

## 8. Next steps (in order)

1. **Owner playtests a whole ORIGIN run** in the `.exe` (opening to the third boss) and notes where it drags, confuses or breaks. The run log (entry 98, on `origin-runlog` until merged) records the numbers: paste the file or Lab → Tools → Copy last run.
2. **Decide ORIGIN's ending** (open question, one at a time): proposal is that beating the third boss ends ORIGIN and starts the pull-out into HUNT.
3. ~~Basic settings menu~~ built on `origin-menu` (log entry 105); owner playtest of the menu and settings pending.
4. Outside testers (two or three people, watched without help) for the "understandable without text" exit criterion; consider staging the systems in after the opening.
5. Then HUNT playtest and its remaining questions (abilities, ending), and the Earth globe technical spike (ask before any library).
6. Later: Phase 3 HUNT → 4 BREATHE → 5 CIVILIZATION → 6 EXPANSION → 7 ALONE → 8 integration/polish (shared transition pattern, identical handling everywhere, consistent feedback language, final music, pacing to target lengths, performance, accessibility options, full playtest).

When a phase fails its exit criteria, refine the prototype rather than building more stages on top of it.

## 9. Testing and verification notes

- `npm test` must pass before you call anything done. Add node:test tests for important deterministic systems; keep sims DOM-free so they are testable.
- For visual/browser checks, a headless Chromium with scripted mouse input works (screenshots can be inspected), but it cannot judge feel or audio.
- If you change handling defaults or ORIGIN numbers, tests that pin specific values (for example banked values, radii, the `heavyRange: 300` pin in one handling test) may need updating; check why a test fails before editing it.
- Report exactly what you ran and what the result was.
