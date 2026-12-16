# BREATHE Phase 0 audit (0.171.0, no code changed)

Done against `BREATHE_Claude_Prompt_Roadmap.pdf`. The v2 research guide it refers to was not provided, so items are judged against the roadmap's own phase descriptions.

## Architecture map (`src/stages/breathe/`)
| Area | Where | What it does |
|---|---|---|
| Terrain query | `World.ts` `groundAt(dir)`, `shape()` | Pure; unit-direction coordinates. Returns height, mountain, river, lake level, bank, climate, biome weights. The single source of truth. |
| Landforms | `World.ts` `shape()` | Warped 3D noise: continents, regions (uplands, basins), hills, range belts with ridged crests, foothills, drainage valleys, polar ice continents. Biome lifts in `groundAt`. |
| Terrain mesh | `BreatheDemo.buildGround`, `Chunks.ts` | Icosphere detail 200 (about 800k triangles), jittered vertices, per-vertex colour; chunked, with horizon and frustum culling. No terrain LOD. |
| Hydrology | `Rivers.ts` | Lat/long node grid: priority flood from the sea, downslope flow, accumulation, channels from flow, lakes in filled pits, spring pools. `groundAt` carves channels and banks. |
| Water | `Shore.ts` (pure), `Water.ts` | One surface on the ground's triangles. Shore distance and direction, shore waves, tide, river crests along the flow, lakes calmer, patchy foam, waterfalls traced on cliffs. |
| Climate and biomes | `World.ts` `biomeWeights` | Temperature (latitude, height, noise) and rain; weights blended, then squared. |
| Ground material | `BreatheDemo.buildGround`, `groundGrain` | Vertex colour from biome, slope, height, snow line, wetness and scree; triplanar CC0 photo detail (grass, rock, sand) as brightness only. |
| Vegetation | `World.scatterCell`, `Models.ts`, `BreatheDemo.drawLife` | Seeded per cell: groves, meadows, bank trees, outcrops. Instanced at three LODs (near, mid, far); cells built lazily and ahead of view. |
| Renderer | `BreatheDemo`, `Post.ts`, `Clouds.ts`, `Atmosphere.ts` | WebGL, ACES tone mapping at exposure 1.1, half-float target with 4x MSAA, bloom, tilt blur, vignette. Ray-marched clouds at half resolution. Shadow 2048 PCF-soft. Fog. |

## Roadmap items: status
| Phase | Status |
|---|---|
| 1 Hydrology | **Mostly done**: priority flood, accumulation, lakes, carving, deterministic. Missing: a debug view; routing runs on a lat/long grid (cells crowd near the poles, which are now ice). |
| 2 Water | **Partial**: shore waves, tide, river flow crests, calm lakes, foam from causes. Missing: a wind-driven open-ocean swell (Gerstner); wave normals are approximate; wetland water uses the lake palette. |
| 3 Landforms | **Mostly done**: hierarchical pipeline, range belts, ridged crests, foothills, biome lifts. Weak: alpine cirques, wetland meanders, mountain amount varies a lot by seed. |
| 4 Colour and materials | **Partial**: rules come from terrain fields, depth colour, Fresnel. Not audited as a set: ACES with hand-picked sRGB palette values, and per-vertex jitter is still a main source of variation. |
| 5 Rendering quality | **Partial**: triplanar textures, 4x MSAA, shadows tuned. Not checked: shimmer at distance, shadow acne at low sun. |
| 6 Vegetation | **Mostly done**: groves, meadows, river corridors, slope thinning, biome species. |

## Baselines (fixed seeds, normal start camera, about 20 s before noon, life at 90%, clouds and weather cleared, 800x746 pane)
| Seed | Ready | Triangles a frame | Draw calls | Frame (median / p95) | JS heap |
|---|---|---|---|---|---|
| 11 | 3.4 s | 3.59 M | 410 | 11.4 / 14.0 ms | 188 MB |
| 1234 | 3.1 s | 3.46 M | 362 | 10.0 / 10.9 ms | 157 MB |
| 98765 | 3.2 s | 4.35 M | 401 | 10.0 / 10.5 ms | 164 MB |

- About 10 ms a frame, near this display's 100 Hz cap.
- Plants are about 80% of the triangles. Ground and water draw about 250k.
- Load times exclude page start-up.
- Screenshots were checked during the session but not saved.

## The three biggest visible weaknesses
1. **Vegetation reads as a carpet at the start view.** Small plants (grass, flowers) cover everything, so groves and clearings blur together. It is also the main frame cost.
2. **Open sea is still.** Motion only shows at shores and in rivers. Rivers read as flat grey-teal at gameplay distance.
3. **Ground colour mottling.** Per-vertex jitter and noise; snow patches show on cold lowland at the start of seed 98765 (bigger climate regions put tundra nearer).

## Risks
- Every change now runs on random seeds; a fix tuned on one seed can break another. Test three or more fixed seeds each time.
- Hydrology is the costliest part of start-up; changing the grid changes all rivers.
- Colour-space fixes (Phase 4) would shift every palette at once.

## Proposed order and code paths
1. **Phase 2 water**: open-sea swell in `Water.ts` (vertex `surf()` plus a tangent-frame Gerstner term, normals); river contrast; wetland palette. Smallest change with the most visible gain.
2. **Phase 6 vegetation density**: thin small plants outside clearings in `World.scatterCell` chances; stronger grove contrast. It also lowers frame cost.
3. **Phase 4 colour**: audit palette values against ACES; replace jitter as the main variation in `buildGround`; tundra snow threshold.
4. **Phase 1 debug view** (flow and lakes overlay in the lab) only if river problems come up again.
5. Phases 3 and 5 later, as targeted fixes.
