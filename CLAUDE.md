# FLOW — Project Guide for Claude Code

FLOW is a 2D, mouse-controlled, stage-based browser game about the progression of life, civilization, and creation. You are the project's designer-collaborator and implementer. Read this file first, then `Documents/GAME_DESIGN.md` (design source of truth), `Documents/DEVELOPMENT_ROADMAP.md` (plan), and `Documents/DEVELOPMENT_LOG.md` (what was built, tested, decided, and what is open). `Documents/CLAUDE.md` is the older project-instruction document; this file supersedes it and contains the same rules.

Last updated: 2026-12-01. State: Phase 0 and 1 done, Phase 2 (ORIGIN) milestone 1 built and revised once, not yet playtested by the owner in its latest form.

---

## 1. How to work with the project owner

- **Be a collaborator, not a yes-man.** Give opinions and name risks. Discuss design conversationally; ask **one important question at a time**, never a big questionnaire.
- **Never silently turn an idea into a requirement.** Keep three categories apart: *confirmed decisions*, *proposals*, *open questions*. Flag every proposal you implement in `DEVELOPMENT_LOG.md`.
- **Honesty about verification (strict):** never claim code runs, a build succeeds, tests pass, or a feature works unless you actually ran it. Always separate **implemented / tested / untested**. Headless runs cannot judge game *feel*, visuals or audio; say so and ask the owner to playtest.
- **Focused doc updates.** Do not rewrite whole documents for a small change. Explain what changed.
- **Ask before broad architectural changes** or adding dependencies (explain the trade-offs first).
- **Preserve the game's identity:** smooth, expressive mouse movement; organic motion; clear visual evolution; a deliberate change in mood between stages.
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
- **HUNT:** fish driven by the shared handling; hunt prey, avoid predators; regression instead of death; health shown as fish vibrancy; abilities on mouse buttons (not locked: burst, dodge, hunt action, awareness); must feel distinct from ORIGIN. Open: abilities, upgrades, ending moment.
- **BREATHE:** prominent rotating 3D globe, sunlight path grows permanent vegetation, calm, no threats, ~5 min. Open: completion threshold, how the ending rule applies (shared globe, no outward zoom).
- **CIVILIZATION:** warm glow (also shows limited sunlight supply). Development appears where the flow moves: fast = roads, slow/lingering = settlements → villages → towns → cities; only on vegetation; cities consume nearby vegetation (greying land = strain); holding a mouse button restores vegetation as sunlight (limited); a rocket is built in visible stages fuelled by connected healthy cities, flashes when done, red edge glint points to it, click to launch. Open: terrain features, sunlight limits, overdevelopment harshness, launch site, teaching the speed rule.
- **EXPANSION:** star; restore dying stars that stay lit as a permanent constellation; progress decays; connected constellations slow decay; milestones set a progress floor; choose a few interacting hazards (gravity first). Environmental forces may push the flow but never change handling (proposed). Open: restoration action, energy, decay rate, completion moment.
- **ALONE:** white void, trail creates colourful abstract shapes, no objectives/enemies/score/timers, likely no music (maybe faint movement sounds and a lingering echo, proposed).
- **Technical risk:** the rotating 3D globe is much easier with WebGL than Canvas 2D. Run a technical spike and **get approval before adopting any library** (e.g. Three.js).

## 3. Tech stack

- **TypeScript + HTML5 Canvas 2D**, browser-based. No bundler, framework, or runtime dependencies. The only dev dependency is `typescript` (^6). Node >= 20.
- `tsc` compiles `src/` to plain ES modules in `dist/` (module NodeNext), so **TypeScript imports must use `.js` extensions** (e.g. `import { x } from './x.js'`).
- Tests use Node's built-in runner (`node:test`) against compiled `dist/` code.
- Windows machine; the repo is at `E:\My Games\FLOW`, branch `master`.

### Commands
| Command | What it does |
|---|---|
| `npm install` | First time only |
| `npm run dev` | `tsc --watch` + static server at http://localhost:5173 (refresh manually after "Found 0 errors"). `PORT=3000` / `$env:PORT=3000` to change port |
| `npm run build` | One-off compile to `dist/` |
| `npm run typecheck` | Type-check only |
| `npm test` | Compile, then run all tests in `tests/` |
| `npm start` | Serve the existing build |

The page opens ORIGIN. `?stage=hunt` opens HUNT directly; `?stage=sandbox` opens the handling test bed; `?stage=painter` opens the fish designer and `?stage=cells` the cell designer (procedural painter test modes). ORIGIN's ending moves into HUNT on a click. Dev keys: `1` ORIGIN, `2` ORIGIN's ending, `3` HUNT, `4` HUNT's ending (stages cross-fade). `H` toggles the tuning panel (hidden by default in ORIGIN).

## 4. File structure (actual)

```
CLAUDE.md                       this file
README.md                       run instructions, keys
index.html                      page with #game canvas and #fatal error overlay
package.json, tsconfig.json, .gitignore, .gitattributes
scripts/dev.mjs, serve.mjs      dev command and small static server
Documents/                      GAME_DESIGN.md, DEVELOPMENT_ROADMAP.md, DEVELOPMENT_LOG.md, CLAUDE.md (older)
assets/audio/{sfx,music}/       empty (.gitkeep); music slots are set in AudioManager.ts MUSIC_TRACKS
src/main.ts                     entry point, game loop (dt capped 0.1 s), stage selection, panel, audio unlock on first pointerdown
src/core/handling/HandlingModel.ts   THE shared handling model (see section 5)
src/core/input/MouseInput.ts    pointer x/y, buttons, onClick, contextmenu suppressed
src/core/trails/Trail.ts        reusable trails: 'fade' | 'persist' | 'off' (offscreen persist layer)
src/core/expression/Form.ts     expression interface (how a form reacts to handling)
src/core/audio/AudioManager.ts  Web Audio: unlock, loadSfx/playSfx, playTone (synth placeholder SFX), per-stage music slots with crossfade
src/core/rendering/Renderer.ts  canvas setup, DPR (capped at 2), resize, resolution scale
src/core/rendering/ResolutionGovernor.ts  lowers the resolution when frames drop (all stages)
src/core/painting/              procedural painter: Random.ts (seeds, noise), Palette.ts (paint box), FishDesign.ts (pure species/individual designs + hand-drawn outlines, `striking` predator pose), Painter.ts (baked grainy painted textures, kelp, coral, backdrop, drawBent along a spine), PaintTrail.ts (ribbons of paint and the short trail behind a fish), CellDesign.ts (pure cell species/individuals, liquid morphing outlines, background pour designs)
src/core/painting/Creatures.ts  painted seahorse and seabed creatures (crab, shrimp, flatfish, snail, starfish, urchin, stargazer)
src/stages/hunt/PaintedOcean.ts  the painted ocean (sky, water, reflections, mound seabed in baked chunks, ribbon kelp, coral, dens); P shows the old one
src/stages/hunt/HuntSeabed.ts   rules for eels in dens and seabed creatures (no DOM)
src/stages/painter/FishDesigner.ts  ?stage=painter: reroll/lock species seeds, view individuals, worn paint
src/stages/painter/CellDesigner.ts  ?stage=cells: reroll/lock ORIGIN's cell, prey, hunter, food and background seeds
src/stages/origin/CellSeeds.ts  ORIGIN's locked cell seeds (DEFAULT_CELL_SEEDS), browser overrides, CellLibrary
src/stages/hunt/PaintedFish.ts  HUNT's locked seeds (DEFAULT_SEEDS), browser overrides, texture cache
src/core/errors/ErrorHandler.ts window error handlers, visible overlay
src/stages/Stage.ts             Stage and PlayableStage interfaces, STAGE_ORDER
src/stages/origin/              ORIGIN prototype: OriginConfig.ts (all numbers), OriginSim.ts (rules, no DOM), OriginStage.ts (camera, drawing, effects, SFX), CellRenderer.ts, EnemyRenderer.ts, PaintedOrigin.ts (painted test look, on by default; P shows the old one), AirField.ts (particles + wakes), FishTransition.ts (ending)
src/stages/hunt/                HUNT prototype: HuntConfig.ts (all numbers), HuntSim.ts (rules, no DOM), HuntStage.ts (camera, drawing, leaps, idle, ending, SFX), FishRenderer.ts (side-view fish), OceanRenderer.ts (sky, waves, water, light, seabed, coral, kelp, sea grass, jellyfish; cached sprites, detail scaling), Ripples.ts (surface ripples + swaying plants), Motion.ts (idle + leap maths), HuntEnding.ts (ending timing)
src/stages/sandbox/             Phase 1 handling test bed: HandlingSandbox.ts + forms/{CellForm,FishForm,StarForm}.ts
src/stages/BootStage.ts         UNUSED Phase 0 placeholder; safe to delete
src/ui/TuningPanel.ts           developer slider panel (saved in localStorage), "Weight now" bar, Copy values, loadSavedParams()
tests/handling.test.mjs         15 tests
tests/origin.test.mjs           ORIGIN rules
tests/fish.test.mjs             ORIGIN ending (cell-to-fish) timing and shape
tests/hunt.test.mjs             HUNT rules
tests/hunt-motion.test.mjs      HUNT side view: water band, leaps, idle, fish body, ending timing, seabed, crabs, waves
tests/ripples.test.mjs          HUNT surface ripples and swaying plants
tests/seabed.test.mjs           leap dive, eels, sharks, seabed creatures, grouper and seahorse rules
tests/resolution.test.mjs       automatic resolution steps
tests/painting.test.mjs         painter seeds, designs, variation, outlines, predator silhouette, paint trails
tests/cells.test.mjs            cell designs, liquid outlines that keep morphing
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

`HandlingModel.update(dt, targetX, targetY)` steers a point mass toward the pointer: desired speed = `min(maxSpeed, gain * distance)` easing inside `arriveRadius`; velocity changes only by limited acceleration; heading rotates only at a limited turn rate (above 5% of top speed); drag; hard speed cap. State exposes x, y, vx, vy, speed, speedNorm, heading, turn, ax, ay, **weight**.

**Weight (0 light → 1 heavy):** effort = max(distance/heavyRange, smoothedPointerSpeed/(heavyRange*4)) through a smoothstep; rises instantly, releases at 3/s. Light end (small, slow movements) is tighter: response ×(1+3·light), acceleration ×(1+1.5·light), drag ×(1−light), turn rate ×(1+light), scaled by `precision`. The five core sliders describe the **heavy** feel.

**Owner-tuned defaults (updated 2026-12-01 during ORIGIN playtest — do not change without being asked):** maxSpeed 1060, acceleration 10000, arriveRadius 75, drag 0.8, turnRate 32, precision 0.6, heavyRange 500. The owner may come back to retune.
Owner's goal: small movements almost pinpoint and easy; fast, far movements heavier, with a little flow, never too exact.
**Known limitation:** at extreme slider combinations the flow can ring/circle the target (turn limiter blocks straight-line reversal). Not seen near defaults; not changed to avoid altering the tuned feel.

## 6. ORIGIN — current implementation (Phase 2, milestone 1, revision 1)

Rules in `src/stages/origin/OriginSim.ts`, numbers in `OriginConfig.ts` (all of these are **proposals** unless the owner said otherwise below).

**Owner-confirmed behaviours (from playtest feedback):** small start cell; endless procedural map in every direction; reorganizing allowed only after duplicate cells have absorbed enough nutrients; on dividing both cells are half size, a reorganized cell is larger; hungry cells wander randomly (they do not lock onto food), eventually die, rejoin the group if they happen to eat, and reattach if the player gets close enough.

**Mechanics as built**
- **Endless world:** nutrients generated per 600-unit chunk from a seed (same seed → same world); chunks around every living cell stay loaded (radius 2 around the main cell, 1 around others); far chunks are dropped and regrow if revisited. Camera follows the main cell (lag rate 10/s); the pointer steers toward the world point under it. Background = endless two-layer parallax specks from a hashed grid.
- **Size:** full-grown level-0 radius 18; main starts at growth 0.5 (13.5). A fresh cell is `minSizeFrac` 0.5 of full size and grows to full as it eats; full size grows 35% per level. After reorganizing the main cell sets growth to 0.6 at the new level (so it is larger than any earlier cell).
- **Eating/dividing:** every cell absorbs nutrients it touches; a full cell divides (cost 6 + 1/level nutrients), both cells go to half size, up to 16 cells. Followers sit in golden-angle formation slots (spacing 2.5 radii so duplicates sweep a wide band), stretch along heading, trail at speed.
- **Hunger (duplicates only; main never hungry):** rate by level `[0, 1/70, 1/50, 1/40, 1/35]` per s. At 0.55 a follower starts **wandering** (random walk at 120 u/s, `wanderTurn` 2.5, ignores food). Eating relieves 0.6 hunger; if hunger ≤ 0.25 it rejoins. If the main cell comes within max(110 units, 4 main radii) after the cell has wandered ≥ 2.5 s it reattaches, then cannot wander again for 6 s. At hunger 1 it starves (dying fade).
- **Reorganize meter:** counts nutrients absorbed by non-main cells since the last reorganization. Click works only when `extraEaten ≥ 25 + 5·level` and at least one duplicate is alive. A thin ring around the main cell fills with the meter and pulses when ready (proposed cue). **First reorganization is automatic** the moment it becomes possible (teaching, proposed); slow fallback auto-reorganizes 45 s after ready.
- **Reorganizing:** extras converge on the main cell over 0.9 s, banked += round(extraEaten × (1 + 0.1 × (cells − 1))), level++, group collapses to one larger, more complex cell (visual complexity levels 0–4: nucleus; mitochondria; vacuoles; ER ribbons; cilia + nucleolus). Complete at banked ≥ 400 (placeholder end screen: "ORIGIN prototype complete…").
- **Expression:** membrane wobble/stretch, glow, hungry cells dim/shrink/wobble faster, dashed thinning tether lines to wandering cells, synced ready pulse, rings/flash effects, synthesized placeholder SFX (eat, divide, starve, ready, reattach, fuse start, fuse). Off-screen events are silent. Audio only starts after the first click (browser rule).
- **Keys:** `R` restart, `G` debug text, `M` pointer marker, `H` tuning panel. Click = reorganize.

**Balance so far (bot only, not a human):** a nutrient-chasing bot finishes in ~4.5–5 min (≈5 reorganizations); target is ~10 min for a human. Scripts used for this lived in `/tmp` and were not kept; recreate a simple bot against `HandlingModel` + `OriginSim` if you need to re-balance.

### Open ORIGIN questions
- **The central decision is not yet meaningful:** waiting to reorganize only banks more at once and delays level-up (hunger/need rise with level); it doesn't pay extra by itself. Decide after playtest and enemies (options: stronger group-size reward, difficulty tied to group size, risk from enemies making waiting dangerous).
- Number of cycles, nutrient types/density, whether the player can absorb smaller enemies, what happens when a larger enemy reaches the main cell, final visual cues, how easy it is to find/retrieve wandering cells off-screen.

## 7. Status

| Phase | Status |
|---|---|
| 0 Foundation | Done; owner verified audio and Git baseline |
| 1 Handling | Done; owner tuned over 3 rounds and set final defaults |
| 2A–2D ORIGIN single cell, division, hunger, reorganize | Built + revised once; 47 automated tests pass (15 handling + 32 ORIGIN); headless browser smoke test clean; **feel, camera, audio, visuals and pacing not yet playtested in the latest form** |
| 2E enemies + threat ramp | Built and iterated with the owner (prey, hunters, giants, size stages, enemies around the player) |
| 2F cell → fish transition | First pass built (2026-12-02): cells burst from the final cell, flow into a fish while the camera pulls far out, placeholder "HUNT" text; look and timing not owner-tested |
| 3 HUNT milestone 1 | Built 2026-12-02: fish on shared handling, schooling prey, stalk/wind-up/lunge predators, evolution steps, vibrancy health, one-step regression + recovery window, ORIGIN ending → HUNT. Side view since 2026-12-02 (surface leaps, seabed, coral, kelp, bubbles, idle swimming, fish cannot fold). Burst ability (left click, learned at step 1). Ending proposal: at the top step, leap and click mid-air → pull out to the planet → placeholder BREATHE. Not owner-tested |
| HUNT painted art | Started 2026-12-02 on branch `painter`: painter module, fish designer, painted fish in HUNT (P toggles old fish). Revised from owner feedback the same day (tiny dot eyes, loose shapes, saturated grainy finish, slightly glossy paint trails). Same day: ocean painted to match the reference; sharks (hunt), eels (jab from dens), groupers, seahorses and seabed creatures (food, scenery, attackers) built, behaviour details are proposals. Fish now dives after a leap. Then (entry 19): speed work and automatic resolution, darker and simpler ocean, spacing on the seabed, smoother splash, evolution slowed (bot 3–4 min). Entry 20: HUNT darker, greyer, grittier; ORIGIN painted test look (enamel-pour blues); entry 21: made matte and grainy like HUNT (owner); entry 22: cell designer (?stage=cells), cells procedurally designed as morphing liquid blobs. Entry 23: far more blobby (pseudopods), camera 1.12x closer. Entry 24: third background layer, painted effects (splashes, rings, tethers, electrons), camera kick/shake/speed pull-out, painted ending into HUNT's painted fish. Entry 25: fat-blob middle layer, background tiles kept per size (fixed lag spikes), HUNT sun behind clouds, no dark band in leap splashes. Entry 26: sun visible again (sky split into bands and clouds), detailed middle layer; `painter` merged into `main`. Not owner-tested |
| Globe technical spike, 4–8 | Not started |

### Known issues / housekeeping
- `src/stages/BootStage.ts` is unused; delete it.
- The first ORIGIN dev-log entry ("Phase 2 milestone 1") describes the pre-revision rules; the "revision 1" entry below it is current. Consider folding them together.
- Ordering of entries in `DEVELOPMENT_LOG.md` is not strictly chronological (design discussion entry is last).
- The README "Layout" and keys sections are current; re-check after future changes.

## 8. Next steps (in order)

1. **Owner playtest** of ORIGIN revision 1. Collect feedback on: feel of eating/dividing, camera lag while travelling fast, whether the ring cue reads without being a HUD, how easy it is to bring wandering cells back, pacing, and whether the reorganize timing decision matters.
2. Act on feedback; tune `OriginConfig.ts` (balance with a bot, then re-check by the owner).
3. **2E:** enemy cells ("bigger absorbs smaller", enemies can divide and may absorb the player's cells), with a gradual threat ramp across cycles (e.g. cycle 1 almost none → hunger → passive enemies → hunting/dividing enemies). Resolve the open "when to reorganize" tension alongside this.
4. **2F:** final click-triggered reorganization → cell-to-fish transition during an outward zoom (proposed: final cell divides rapidly, small cells flow into a fish silhouette while the camera pulls back; nothing carries over into HUNT).
5. Meet ORIGIN's exit criteria (loop understandable without text, enjoyable, legible, stable over several cycles) **before** extensive work on later stages.
6. Run the **Earth globe technical spike** (Canvas 2D vs WebGL); discuss and get approval before adopting any library. Can run alongside Phase 3.
7. Then Phase 3 HUNT → 4 BREATHE → 5 CIVILIZATION → 6 EXPANSION → 7 ALONE → 8 integration/polish (shared transition pattern, identical handling everywhere, consistent feedback language, final music, pacing to target lengths, performance, accessibility options such as sensitivity and effect controls, full playtest).

When a phase fails its exit criteria, refine the prototype rather than building more stages on top of it.

## 9. Testing and verification notes

- `npm test` must pass before you call anything done. Add node:test tests for important deterministic systems; keep sims DOM-free so they are testable.
- For visual/browser checks, a headless Chromium with scripted mouse input works (screenshots can be inspected), but it cannot judge feel or audio.
- If you change handling defaults or ORIGIN numbers, tests that pin specific values (for example banked values, radii, the `heavyRange: 300` pin in one handling test) may need updating; check why a test fails before editing it.
- Report exactly what you ran and what the result was.
