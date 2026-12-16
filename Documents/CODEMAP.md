# Code map and conventions

## Layout (`src/`; use Glob/Grep for single files)
| Path | Holds |
|---|---|
| `main.ts` | entry, game loop (dt cap 0.1 s), stage selection, audio unlock |
| `editions/origin.ts` | ORIGIN-only endless edition |
| `core/handling/` | `HandlingModel` (the one model), `Movement` + `SmoothMotion`/`ClassicMotion`/`FlowMotion`, `Pilot` (mouse + handling + camera) |
| `core/{camera,input,trails,expression,rendering,errors}/` | shared systems |
| `core/audio/` | `AudioManager` (music slots, SFX), `SoftMusic`, `PocketSongs`/`PocketMusic`, `MusicLayers` |
| `core/painting/` | procedural painter (fish, cell, creature designs; brush; trails) |
| `stages/origin/` | `OriginSim` (rules), `OriginStage` (camera, drawing), `OriginConfig` (numbers), `Mutations`, `World` (zones, currents), `Opening`, `Microscope`, `MutationLab`, `RunLog`/`RunStore`, `Lineage`, `OriginView` + `liquid/`, `Backdrop`, `Finish`, `Fx*` (GPU) |
| `stages/hunt/` | `HuntSim`, `HuntStage`, `HuntConfig`, `HuntSeabed`, painted ocean and fish |
| `stages/alone/` | `AloneSim`, `AloneStage`, `AloneInk`, `AloneReset` |
| `stages/{sandbox,painter}/` | handling test bed, fish and cell designers |
| `meta/tree/` | the plant room (three.js): `TreeBranches`/`Houseplants`/`SmallPlants`/`Rosette` (pure growth rules), `Species`, `TreeRecord` (save), `Rewards` (what a finished run unlocks, pure), `TreeDemo3D` (room, lab), `TreeLook3D`/`TreePots3D`/`SucculentLook3D` (looks), `NoveltyPots`/`PicturePots` (pots with modelled or bent parts), `MaterialLibrary` (photographed PBR sets in `assets/materials/`, Poly Haven CC0, layered under the procedural look; `DIALS`) |
| `ui/` | `Menu`/`MenuLayout`, `Settings`, `WhatsNew`, `LineageView`, `StageArt`, `TuningPanel`; `titles/`: the title looks (`TitleKit`, one file each, `Titles` lists them) |
| `tests/` | `node:test` files named by area, run against `dist/` |
| `scripts/`, `desktop/` | dev server, exe builds, Electron shell |

## Conventions
- Units are "screen units" = 1/1000 of the shorter screen side (`scale = min(w,h)/1000`); times in seconds.
- Rules pure, seedable, DOM-free; the Stage draws. Tuning numbers in a per-stage config.
- Stages implement `PlayableStage` (`handling`, `update`, `render`, `resize`).
- Sub-step physics (max 1/120 s).
- Imports use `.js` extensions (`tsc`, NodeNext, plain ES modules in `dist/`).
- `pixi.js` (owner-approved) loads via the import map in `index.html`.

## Entry points
- URL `?stage=`: `hunt`, `alone`, `lab`, `sandbox`, `painter`, `cells`, `breathe` (the BREATHE demo, branch `breathe-demo`).
- BREATHE extras: `?seed=N` repeats a world; `?grown` starts fully alive (lab "BREATHE grown"); `?dev` adds the tuning panel (`Dev.ts`, lab "BREATHE dev"); dense grass in `Grass.ts`; fine ground near the view in `Detail.ts`; standing stones in `Monolith.ts`; plants from species recipes (`Species.ts`) built by `Flora.ts` (shapes in `Shapes.ts`); `?view=grey|height|slope|plain` terrain diagnostics (no plants, clouds or clock; `window.breathe` for the camera).
- Title: six stage columns (ORIGIN and ALONE open per entries 118, 123). Esc: side pause menu. `M`: music.
- Lab: tabs Play, Info, Tools; minus pauses. Middle click opens the pause menu everywhere. All dev controls live in `MutationLab.ts`.
- Run logs: `runs/` next to the exe (repo `runs/` for `npm run desktop`); browser keeps 10 in storage.
- `dist/build-info.json` is written by `scripts/build-info.mjs`.

## Testing notes
- Headless Chromium with scripted input works for screenshots; it cannot judge feel or audio.
- When changing handling or ORIGIN numbers, check why a pinned-value test fails before editing it.
