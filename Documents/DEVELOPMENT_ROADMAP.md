# FLOW: development roadmap

Small testable prototypes. A phase that fails its exit criteria gets refined before more is built on it. Old text: `_archive/pre-compaction/`.

| Phase | Status |
|---|---|
| 0 Foundation | Done (`_archive/DEVELOPMENT_LOG_HISTORY.md`) |
| 1 Handling | Done, owner-tuned; movement later reworked (entries 111–113) |
| 2 ORIGIN (2A–2F, milestones 0.2–0.9) | Built and merged; round 2 archived (`_archive/ORIGIN_ROADMAP_round2.md`); open work in `FUTURE_PLANS.md` |
| 3 HUNT | In progress |
| 7 ALONE | Prototype built early at the owner's request |
| Globe spike, 4–6, 8 | Not in `main` (spike WIP on `breathe-globe-spike`) |

## Phase 2: ORIGIN (finish)
- [ ] Full-run owner playtest  - [ ] Ending and transition  - [ ] Outside testers, unaided
- **Exit:** the loop is understandable without text, enjoyable, legible, stable over several cycles.

## Globe technical spike
**Goal:** remove the biggest risk before the Earth chapter.
- [ ] Rotating globe showing vegetation, cities, lights  - [ ] Canvas 2D vs WebGL (any library needs approval)  - [ ] Shared handling on the surface
- **Exit:** approved rendering decision with a proof of concept.

## Phase 3: HUNT
**Goal:** survival gameplay as a fish.
- [x] Fish, environment, prey, predators, regression, vibrancy, abilities and upgrades (built, not owner-tested since entry 30)
- [ ] Playtest and tune  - [ ] Ending (built as a proposal)
- **Exit:** swim, hunt, evade, regress, evolve form a coherent readable loop distinct from ORIGIN.

## Phase 4: BREATHE
- [ ] Globe per the spike  - [ ] Sunlight on shared handling  - [ ] Permanent vegetation, stored for CIVILIZATION  - [ ] Completion without a HUD
- **Exit:** restore the planet intuitively in ~5 min; meditative.

## Phase 5: CIVILIZATION
- [ ] BREATHE's vegetation as map; glow  - [ ] Speed-based development on vegetation  - [ ] Terrain resources, vegetation strain  - [ ] Hold-to-restore sunlight  - [ ] Lit cities  - [ ] Rocket, glint, launch, zoom
- **Exit:** spread, trade-offs and rocket progress understood without a HUD; strategic, not a city-builder.

## Phase 6: EXPANSION
- [ ] Star, dying stars  - [ ] One restoration interaction  - [ ] Constellation, decay, connections, milestone floor  - [ ] Few hazards, gravity first  - [ ] Tune so it feels like tending
- **Exit:** clear objective, meaningful navigation, fair decay, difficulty from interacting systems.

## Phase 7: ALONE (finish)
- [x] Void, shapes, behaviours  - [ ] Owner playtest  - [ ] Silence vs sound
- **Exit:** satisfying and visually interesting with no goal; open, quietly strange. No objectives, enemies, score, timers.

## Phase 8: integration and polish
- [ ] Shared transition pattern  - [ ] Identical handling  - [ ] Consistent type, audio, feedback; no colour-only cues  - [ ] Final music  - [ ] Pacing (~10/15/5/15/15–20/endless)  - [ ] Performance on ordinary hardware  - [ ] Accessibility options  - [ ] Full playtest
