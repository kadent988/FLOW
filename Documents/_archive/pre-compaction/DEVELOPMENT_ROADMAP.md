# FLOW — Development Roadmap

This roadmap turns the current design into a sequence of practical prototypes. It is intentionally incremental: validate the movement and stage concepts before investing in complete content or visual polish.

## Phase 0 — Project foundation

**Goal:** Establish a reliable, minimal development environment.

- Create a TypeScript project with a browser-based run and build workflow.
- Start with HTML5 Canvas unless a clear need for a rendering framework emerges.
- Establish a clean source structure for core systems, stages, rendering, input, audio, and shared utilities.
- Add a basic audio layer: sound-effect playback and a music slot per stage that accepts placeholder tracks, so final music can be dropped in later without code changes.
- Add basic error handling and a repeatable local development command.
- Initialize Git and make a baseline commit.
- Add a concise development log.

**Exit criteria:** The project launches reliably in a browser, renders a canvas, plays a test sound, and has a documented run/build process.

## Phase 1 — FLOW handling prototype

**Goal:** Make mouse-controlled movement feel excellent before adding complex gameplay.

- Implement mouse position tracking.
- Build the handling as **one shared model** (acceleration, easing, momentum, drag, turning) that every stage will use unchanged.
- Keep stage-specific expression (visuals, secondary motion, trails) in a separate layer on top of the handling.
- Create a controllable placeholder object to tune against.
- Add a reusable trail system. Several stages leave permanent traces: BREATHE's vegetation, CIVILIZATION's cities, EXPANSION's constellation, and ALONE's shapes.
- Test different movement speeds and screen sizes.
- Keep handling parameters easy to tune.

**Exit criteria:** Movement is responsive, fluid, predictable, and satisfying, and the handling model can drive different visual forms without changing how it feels.

## Phase 2 — ORIGIN prototype

**Goal:** Validate ORIGIN's grow, divide, hold-together, and reorganize loop. This is the first major design risk and should be tested before building the rest of the game.

### 2A. Single cell
- Create a readable cell with a membrane and simple internal structure.
- Drive it with the shared handling.
- Add collectible nutrients and a visible growth response.

### 2B. Automatic division and the group
- Divide the cell automatically at a growth threshold.
- Steer the group as a whole with the shared handling.
- Add lightweight separation and collision so cells look organic, not rigid.
- Add group stretching and bunching as visual expression (proposed).

### 2C. Hunger and drift
- Give extra cells (not the main cell) hunger that slowly increases.
- Make hungry cells drift away to forage on their own and rejoin the group after eating.
- Make cells starve if they don't find food, losing progress since the last reorganization.
- Show hunger and drift visually, without a HUD.

### 2D. Reorganization
- Click to fuse the group into one larger, more complex cell, permanently banking progress.
- Test the teaching approach (proposed): first reorganization automatic, a visible readiness cue afterward, and a slow automatic fallback.
- Increase internal complexity with each reorganized cell.

### 2E. Enemy cells and the threat ramp
- Add enemy cells with the "bigger absorbs smaller" rule.
- Add enemy division, including accidental absorption of the player's cells.
- Introduce hunger and threats gradually across cycles.

### 2F. Transition
- After the final cycle, a final click-triggered reorganization starts the transition.
- Prototype the cell-to-fish animation during an outward camera zoom into the ocean.

**Exit criteria:** The grow → divide → hold the group together → choose when to reorganize loop is understandable without text, enjoyable, visually legible, and technically stable over several cycles. Do not proceed to extensive stage production until this loop works.

## Technical spike — Earth globe (recommended)

**Goal:** Remove the biggest technical risk before the Earth chapter.

- Test rendering a rotating 3D globe that can show painted vegetation, cities, and lights.
- Compare plain Canvas 2D approaches with WebGL. Any library (such as Three.js) must be discussed and approved before it is adopted.
- Test mapping the shared handling onto the globe's surface.
- This can run alongside Phase 3 once ORIGIN is validated.

**Exit criteria:** A clear, approved decision on how the globe will be rendered, with a working proof of concept.

## Phase 3 — HUNT prototype

**Goal:** Introduce survival gameplay with the fish.

**Status (2026-12-02):** milestone 1 built (fish, underwater environment, one prey and one predator behaviour, regression with a recovery window, vibrancy health, evolution steps). Not yet: abilities, upgrades, the ending. Not owner-tested.

- Drive the fish with the shared handling; only its expression differs.
- Add a small underwater test environment.
- Implement one prey behaviour and one predator behaviour.
- Test hunting and evasion.
- Implement regression: one evolution step at a time, with a recovery window afterward.
- Show health through the fish's vibrancy rather than a HUD.
- Prototype a small set of mouse-button abilities and upgrades that visibly change the fish.
- Prototype the ending: a player-chosen moment and an outward zoom to the planet.

**Exit criteria:** Swimming, hunting, evading, regressing, and evolving form a coherent, readable loop that feels distinct from ORIGIN.

## Phase 4 — BREATHE prototype (Earth chapter, part 1)

**Goal:** Build the short, calm visual prologue to CIVILIZATION.

- Use the globe approach chosen in the technical spike.
- Move sunlight over the surface with the shared handling.
- Grow permanent vegetation along the sunlight's path.
- Store vegetation data so CIVILIZATION can reuse it as its map.
- Test how completion is communicated without a HUD.

**Exit criteria:** The player can intuitively restore the planet in about five minutes, and the stage feels meditative.

## Phase 5 — CIVILIZATION prototype (Earth chapter, part 2)

**Goal:** Add a lightweight development and stability system to the same globe.

- Start from the vegetation the player created in BREATHE.
- Add the warm glow as the visible self, with development appearing in its radius.
- Develop wherever the flow moves: fast movement lays roads, slow movement or lingering grows settlements into villages, towns, and cities.
- Restrict development to vegetated land.
- Add one or two visible terrain resources besides vegetation.
- Make cities consume nearby vegetation; show strain as greying land.
- Add holding a mouse button to switch to sunlight and restore vegetation, with a limited supply shown by the glow.
- Light buildings as the flow passes, leaving lit cities on the night side.
- Build the rocket in visible stages, fuelled by connected, healthy cities.
- Add the flashing finished rocket, the pulsing red edge glint, the click to launch, and the outward zoom.

**Exit criteria:** The player understands how development spreads, what trade-offs it creates, and how close the rocket is, all without a HUD. The stage feels strategic without becoming a city-builder.

## Phase 6 — EXPANSION prototype

**Goal:** Create the most demanding stage around restoring and maintaining a galaxy.

- Drive the star with the shared handling.
- Build a small space environment with dying stars.
- Prototype one clear restoration interaction.
- Keep restored stars lit as a permanent constellation.
- Add visible decay (dimming stars), connected constellations slowing decay, and milestones that lock a progress floor.
- Add a limited set of hazards; test gravity first. Environmental forces may push the flow but should not change the handling (proposed).
- Tune decay and difficulty so maintenance feels like tending, not a treadmill.

**Exit criteria:** The stage has a clear objective, meaningful navigation decisions, fair decay, and difficulty that comes from interacting systems rather than clutter.

## Phase 7 — ALONE prototype

**Goal:** Create the endless, eerie, open movement space.

- Build a clean white void.
- Make the trail generate colourful abstract shapes.
- Explore a small set of shape behaviours and trail persistence options.
- Test audio: total silence versus faint movement sounds and a lingering echo.
- Do not add objectives, enemies, score, or timers.

**Exit criteria:** Moving is satisfying and produces visually interesting results without a goal, and the space feels open with a quiet strangeness.

**Status (2026-12-05, log entry 123):** first playable prototype built ahead of phases 3–6, at the owner's request: white void, permanent shapes picked by how you move, lingering rings, click scatter, faint echoing tones and no music. Not yet playtested by the owner; the silence-versus-tones test is still open.

## Phase 8 — Integration and polish

- Connect all stages with the shared transition pattern: a player-chosen moment followed by an outward zoom.
- Confirm that the handling feels identical in every stage.
- Establish consistent typography, audio direction, and feedback language, with no HUD by default.
- Make sure visual cues don't rely on colour alone.
- Replace placeholder music with final tracks.
- Tune pacing toward the target lengths (~10 / 15 / 5 / 15 / 15–20 minutes / endless).
- Optimize rendering and procedural effects, and test on ordinary desktop hardware.
- Add accessibility options where practical, including sensitivity and visual-effect controls.
- Playtest the full experience and revise confusing or repetitive sections.

## Development rules

- Work in small, testable increments.
- Keep a playable build available throughout development.
- Use Git commits before risky changes and after completed milestones.
- Record important design decisions and unresolved questions in `DEVELOPMENT_LOG.md`.
- Do not add a new system until its purpose is clear and it improves the player experience.
- When a phase fails its exit criteria, refine the prototype rather than building more stages on top of it.
- Report exactly what was implemented and what was actually tested. Never imply a feature or test succeeded without verification.

## Suggested project structure

```text
FLOW/
├── CLAUDE.md
├── GAME_DESIGN.md
├── DEVELOPMENT_ROADMAP.md
├── DEVELOPMENT_LOG.md
├── package.json
├── tsconfig.json
├── index.html
├── src/
│   ├── core/
│   │   ├── input/
│   │   ├── handling/
│   │   ├── trails/
│   │   ├── rendering/
│   │   ├── audio/
│   │   └── transitions/
│   ├── stages/
│   │   ├── origin/
│   │   ├── hunt/
│   │   ├── breathe/
│   │   ├── civilization/
│   │   ├── expansion/
│   │   └── alone/
│   ├── ui/
│   └── main.ts
├── tests/
└── assets/
    └── audio/
        ├── sfx/
        └── music/
```

This is a starting structure, not a rigid requirement. Keep it simpler if the implementation does not yet justify all of these folders.
