# BREATHE terrain update: progress against the v2 roadmap

Source: `BREATHE_Terrain_Research_and_Claude_Prompt_Roadmap_v2.pdf` (owner, 2026-12-15). Branch `breathe-terrain` (from `breathe-demo`), version 0.176.0.
Owner asked for the full update in one pass, so the phases were done one after another rather than stopping for review between them. **Everything below is a proposal until the owner playtests it.**

## Status by phase
| Phase | Status | What was done | Left / open |
|---|---|---|---|
| 0 Audit | Done | Measured hypsometry and local relief on seeds 11, 1234, 98765, 5. Causes: relief spread evenly (1-5% of land calm), ranges narrow and dome-like, random "drain" valleys that ignored the rivers, the same gentle coast ramp everywhere. Added `?view=grey|height|slope` diagnostics. | No separate written audit beyond this file and log entry 335. |
| 1 Macro relief | Done | Calm plain vs hill-country provinces (`hilly` 0.12..1.72, biome hills scaled by `rough`); ranges wider (`RANGE_W` 0.34) and taller (x2.5) with broad foothill aprons (`REACH_W` 0.8); plateau escarpments with a bench and dissected rim. | Plains are calmer but the 1-unit local-relief metric still counts few "plain" places (hill country dominates by area). Tune `hilly` if the owner wants more open country. |
| 2 Landforms | Mostly | Segmented crests (summits and saddles), stronger ridgelines and spurs; valleys carved from the river network (V upstream, flat floors downstream, U-troughs and cirque-like heads in cold mountains); caprock mesas; wind-aligned asymmetric dunes (`duneAt`, round `WIND_AXIS`); wetland creeks and ponds instead of random pits. | Not done: explicit alluvial fans, badlands, moraines. |
| 3 Biome geometry | Partial | Existing lifts kept (rainforest hills and vales, savanna knolls, desert mesas and gorges, wetland flats, alpine uplands); Mediterranean now has folded ridges; temperate, rainforest and alpine hills follow the provinces. | No per-biome variant system beyond `vary`; boreal and tundra are not biomes here. |
| 4 Coasts | Mostly | Coast-type field: rocky coasts rise steeply (cliffs, steep shelf), sandy coasts shelve wide with a dune ridge and a damp hollow behind; river flats are wet soil, not sand. 0.177.0: deltas (`deltaAt`) at wide rivers near sea level: low wet flats, distributary creeks, shoaling sea off the mouth. | Not done: barrier lagoons, fjords. |
| 5 Ecotones | Mostly | Per-biome blend widths (`EDGE`: savanna and desert broad, alpine sharp); broad low-frequency sweep on warmth and moisture so borders bend coherently. 0.178.0: `ecotone(g)` edge plants: groves with scrub at forest-to-grass, shrubs on dry washes at savanna-to-desert, lush valleys and thin ridges at rainforest-to-dry. | Not done: edges that change landform or soil colour; alpine treeline stunting; upland-to-wetland. Not seen with plants grown. |
| 6 New variants | Done | Moorland and alpine meadow (0.176.0). 0.179.0: volcanic (shield cones with calderas on a basalt plain, rust cinder), karst (rounded limestone towers and sink ponds), cloud forest (high wet jungle, moss, mist), coastal marsh (flat tidal flats with creeks; mangrove stand-in willows where warm), glacial foreland (gravel, moraine humps, pools by cold rivers), oasis (palms and green round desert water). Each on `Ground` with its own colours and plant mix; each 0.1-7% of land. | Mangrove and heather use stand-in models. Not seen with plants grown. |
| 9 Textures and effects (owner 2026-12-16) | Done | Biome detail textures from the local CC0 materials (moss, dry mud, lichen rock, soil, boulder) picked per corner (`aMat`, `aVolc`), sand ripples across the wind, snow glints. Post pass: heat shimmer and warm grade in hot dry country by day, cold grade and frost edge in the arctic; drifting mist banks over wet and cold country. Biome reliefs moved into `shape()` so lakes and rivers form in the final land (fixed the crater rings round desert lakes). | Feel and look need the owner's playtest; shimmer and mist strength are guesses. |
| 7 Camera | Proposal | ALT 2.2 to 1.9, AHEAD 1.0 to 1.4 (about 23 degrees down instead of 29). Start picker prefers gentle ground all round, with two looser fallbacks (seed 5 had no start before the last one). | Needs the owner's playtest for feel. Clearance logic unchanged. |
| 8 QA | Partial | 622 tests pass (0.179.0); new test for dune asymmetry, valley walls, coast variety and variant placement. Ground pass about 1.5 s for 404k vertices, river net under 0.1 s (node, seeds 11 and 1234). Start views 100 FPS (display cap). | Not measured: frame median/p95, triangles and draw calls against the Phase 0 baselines; seams, poles and faceting not checked in detail. |

## Screenshots
`Documents/screenshots/terrain-v2/`: before and after for seed 11 (grey start, grey orbit), after shots of a range, the height bands, a rocky coast, a wetland, and the start views of seeds 5, 11 and 98765.

## Next, in order
1. Owner playtest: camera height, start views, mountains and coasts at play distance.
2. (Done in 0.177.0: deltas.)
3. (Done in 0.178.0: ecotone vegetation.)
4. Phase 8: frame and triangle numbers against the Phase 0 table; seam and pole check.
