# FLOW: core design

All **Confirmed** unless marked.

## Concept
- **The player is the flow of life**, not any single organism (arc somewhat like *Spore*).
- Each stage is further out in scale; each transition pulls back so the previous world becomes a detail of the next.
- Experimental stage-based 2D game; mouse movement, buttons in some stages. About 60–65 min over five stages, then an endless sixth.

| # | Stage | Scale | Visible self | Mode | Target |
|---|---|---|---|---|---|
| 1 | ORIGIN | Microscopic | Cell, then group of cells | Body | ~10 min |
| 2 | HUNT | Ocean | A fish | Body | ~15 min |
| 3 | BREATHE | Planet | Sunlight leaving vegetation | Trace | ~5 min |
| 4 | CIVILIZATION | Planet (same globe) | Warm glow leaving cities | Trace | ~15 min |
| 5 | EXPANSION | Galaxy | Star leaving a constellation | Body + trace | ~15–20 min |
| 6 | ALONE | Nowhere | Trail of abstract shapes | Trace | Endless |

BREATHE + CIVILIZATION are one **Earth chapter** (BREATHE is the prologue).

## Pillars
- **One handling, many expressions:** identical handling in every stage; only expression and stage mechanics differ.
- **The world is the HUD:** none by default; a very slight element only if playtesting proves it needed.
- **Visible transformation:** progress shows in the player and world, never numbers or bars.
- **No resets:** never sent back to an earlier stage or section.
- **Rising, then releasing, pressure:** escalates ORIGIN → EXPANSION, gone in ALONE; BREATHE is a pause.
- **Strong identities:** distinct self, world, look and mood per stage; never one generic glowing orb.
- **Controlled scope:** not a biology, city or astrophysics simulator; prefer procedural, lightweight approximations.

## Shared systems
### Handling and expression
- Handling = response to the mouse (acceleration, momentum, easing, turning). Expression = how a form shows it.
- Stage abilities may push beyond the handling as an extra push on top; the model is never altered (2026-12-02).
- The game's movement is `smooth` (2026-12-04); `classic` and `flow` are lab-only. Top speed 1060 is the owner's. Other values: `src/core/handling/SmoothMotion.ts`.
- Owner's goal: small movements near pinpoint; fast, far ones heavier with a little flow; smooth, never too exact.
- **Proposed:** environmental forces (e.g. gravity) may push the flow but never change handling.

### Body and trace stages
- Body (ORIGIN, HUNT, EXPANSION): a body in a world, with survival pressure.
- Trace (BREATHE, CIVILIZATION, ALONE): a permanent trace reshapes the world.
- EXPANSION bridges both. The player always sees a visible self.

### Feedback without a HUD
- HUNT health = fish vibrancy. CIVILIZATION: sunlight = glow brightness, strain = greying land, launch progress = rocket. EXPANSION decay = dimming stars, milestones = steady stars. Progress = world filling in, music building.
- Cues never rely on colour alone (also brightness, size, motion).

### Failure
| Stage | Model |
|---|---|
| ORIGIN | Lose unbanked progress (hunger, enemies); reorganized progress is permanent (exception: losing a boss fight) |
| HUNT | Regression, one step at a time, with a recovery window |
| BREATHE | None |
| CIVILIZATION | Overdevelopment starves vegetation |
| EXPANSION | Constant decay |
| ALONE | None |

### Transitions
Every stage ends on a **player-chosen moment** (usually a click) then an **outward zoom**.

### Audio
- Sound effects in scope. Music is placeholder until the owner writes it; one slot per stage so tracks drop in without code changes.
- **Proposed:** movement-reactive sound.

## Menus and shell (owner-asked; layout details proposed)
- Title: six stage columns, grey until hovered, FLOW, settings gear, version (click for what's new); small white circle cursor.
- Esc: side pause menu: Resume, Settings, Lineage (past runs' genes drawn as a tree; temporary All genes page), Lab, Restart, Main menu, Quit (desktop).
- Settings: volume, music, sounds, resolution, mouse sensitivity, fullscreen, show FPS. Hold left button skips the intro. Restart starts after the intro.
- A real desktop `.exe` plus a shareable ORIGIN-only build.

## Technical risk
The rotating 3D globe is likely much easier with WebGL. Spike and get approval before adopting any library.
