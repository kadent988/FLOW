# BREATHE terrain v3: a real landform rebuild (plan, 2026-12-16)

Status: **Phases 1-5 done (0.189.0-0.194.0; plan A for phase 5, no LOD rebuild needed so far).** Owner wants a big change, not another tweak: cliffs, sharp rock, rolling
hills, real dunes, each biome its own shape, bigger biomes, and flying *through* mountains and canyons.

## Why the past passes failed

Read from `World.ts` and `BreatheDemo.ts` as they stand:

1. **One shape function, then smoothed on purpose.** `shape()` builds one land for the whole planet. `biomeRelief()`
   then nudges it a little per biome, scaled by `lift` and the biome's share. Many comments say "long slopes, never
   sheer walls", "no plateau steps", "soft cap", "smooth land". Earlier passes removed every sharp form on purpose.
2. **Biome edges blend on climate shares** (`biomeWeights`, powers 1.6–2.6). Every landform is multiplied by a
   share that fades over a wide band, so a mesa or a dune is at most half itself almost everywhere.
3. **Small relief.** Dunes are 0.15 high, mesas about 0.42, and most land sits under 0.6. Mountains reach about 2.5
   on a planet of radius 18. The camera hovers about 1.9 × zoom above the ground, so nothing fills the screen.
4. **Smooth normals.** `computeVertexNormals()` on shared corners shades a 1-edge cliff as a soft ramp.
5. **Even mesh.** An icosphere of DETAIL 200 has edges of about 0.1 units everywhere. That is fine for hills, but
   too coarse for crisp cliffs. Making the whole planet finer costs too much.
6. **Biome size.** The climate noise (`climateRain` ×1.25, temp noise ×1.1) makes biomes about a quarter of the
   view wide at a time.

So the fix is not tuning. Change how land is made.

## The new model: biome first, then shape

Each place picks a **landform** (one type, with hard edges between types), and each landform has its own height
function. The colour biome and the landform come from the same climate, so desert land *is* mesa or dune shaped.

### 1. Landform field (World.ts)
- Big cells (a warped Voronoi on the sphere, about 25–40 cells per planet), each with one landform type chosen by
  its climate: `dunes`, `mesa`, `canyon`, `alpine`, `rolling`, `jungle-karst`, `volcanic`, `wetland`, `plains`,
  `coast-cliff`, `ice`.
- **Blend zone narrow:** about 0.03 of a unit direction (about 0.5 world units), not the whole biome. The middle
  of a cell is 100% its landform.
- Climate (temp and rain) is sampled at the **cell's centre**, so a biome is the size of a cell. That gives bigger
  biomes for free. Small edge noise keeps borders from looking like straight lines.

### 2. One height function per landform
Each gives height in world units *before* rivers. All are pure and testable.

| Landform | Shape | Key tools |
|---|---|---|
| Dunes | Long crests across the wind, a steep lee face (about 33°), star dunes where winds meet, flat pans between | the existing `duneAt` ×5 taller, sharp crest (no `smooth` on the lee) |
| Mesa / butte | Flat tops, **vertical** walls, talus skirts, 2–4 strata steps | terrace function `floor(h/step)` plus a sharp riser, cap rock noise |
| Canyon | Plateau cut by deep winding gorges with stepped walls | abs(noise) channel, terraced walls, a flat floor |
| Alpine | Knife ridges, horns, cirques, U-valleys, scree aprons | ridged multifractal with no soft dome; height ×2–3 |
| Rolling | Smooth broad hills and vales (the one place smooth stays) | the current hills, kept |
| Jungle karst | Steep round towers, sinkholes, sea cliffs, waterfalls | thresholded noise with steep sides |
| Volcanic | A cone with a caldera, lava benches, black coast cliffs | the current cone, steeper, with a sharp rim |
| Wetland | Nearly flat, pools, channels, hummocks | current creek logic |
| Plains / savanna | Flat, the odd kopje (rock knoll) | current knolls, sharper |
| Coast cliff | Where land meets deep sea in rough country: a sheer drop, stacks, arches skipped | step at the shoreline |

**Scale:** mountains rise to about 6–8 units (from 2.5), mesas 1–2, dunes 0.5–0.8. Sea level and rivers keep
working on the new heights. Rivers are routed after (as now), so canyons and valleys get rivers.

### 3. Sharp surfaces (shader and mesh)
- **Hard normals on steep faces:** split vertices where the slope between neighbours changes a lot (a crease
  angle of about 40°), so cliffs shade flat and crisp, and hills stay soft. Simpler alternative: compute the
  normal per pixel with `dFdx`/`dFdy` where the slope is high, so the mesh needs no change. **Try the shader way
  first.**
- **Rock by slope:** faces over about 45° get rock colour with horizontal strata bands (world-height bands, not
  texture), per biome: red sandstone layers in the desert, grey granite in the alpine, black basalt on volcanoes,
  pale limestone in karst. The `uStrata` slider already exists; make it real and much stronger on cliffs.
- **Talus:** a darker, gravelly band at a cliff's foot (from the slope above).
- No stone models (owner disliked them). Rock is the ground itself.

### 4. Mesh detail where it counts (Chunks.ts)
Sharp cliffs need small triangles near the camera.
- **Plan A (smaller):** keep the icosphere but raise DETAIL 200 → 280 (about 1.6M triangles) and check FPS. Cheap
  to try, may be enough with the shader normals.
- **Plan B (proper LOD):** a cube-sphere quadtree. Each face splits into tiles, finer near the camera (edges about
  0.03 close, 0.4 far), with skirts to hide cracks. Tiles are built off the main thread, or a few per frame. This
  replaces the single ground buffer, so life colour, grass, water and the per-corner data arrays all move to
  per-tile buffers. **It is a big architectural change; the owner must OK it before it starts.**

Recommendation: do Plan A first with phases 1–3. Move to Plan B only if cliffs still look soft or FPS drops.

### 5. Bigger world and immersive camera
- **World size:** keep radius 18, but scale heights up (×2.5) and make biomes larger (the cell field). Visually
  this is "a bigger world" without moving every distance in the code. Changing R later stays possible.
- **Low flight:** a camera mode that keeps about 0.6–1.0 units above the ground (from about 1.9 × zoom). It looks
  ahead across the surface, not down. Ground clearance is checked along the view ray, so you rise over a ridge
  but fly down a canyon. The handling model stays the same (CORE rule); only the camera's height and pitch change.
- Mountains then stand above the camera, so they fill the screen.
- Fog, the horizon cull (`cullChunks`) and plant draw distances need re-tuning for a camera this low.

## Phases (each its own version, playtest between)

| # | What | Version | Risk |
|---|---|---|---|
| 1 | Landform cell field and bigger biomes; colour biome follows it | 0.189.0 | biomes jumping at cell edges |
| 2 | Height functions: dunes, mesa, canyon, alpine, coast cliff (then the rest); heights ×2.5 | 0.190.0 | rivers and lakes on new land, plants on cliffs |
| 3 | Sharp shading: per-pixel normals on steep faces, strata rock per biome, talus | 0.191.0 | shimmer on far cliffs |
| 4 | Low camera through valleys, fog and culling re-tuned | 0.192.0 | the feel of steering; needs owner playtest |
| 5 | Mesh detail: DETAIL 280 test → quadtree LOD only if needed (ask first) | 0.193.0 | FPS, a big refactor |

Every phase:
- Plants must not stand on faces over about 40° (the scatter already checks slope; tighten it).
- Waterfalls move to real cliff edges (mesa walls, coast cliffs, cirques).
- Tests: each landform's height is finite and in range, cliffs are really steep (a slope test on sample mesas and
  coast cliffs), biome cells are large, and the same seed gives the same world.

## What this will not match
The reference images are painted concept art (soft bounce light, painted sky). This plan targets their **shapes**
and biome identity. Their lighting quality is a separate pass.

## Open questions for the owner (one at a time)
1. OK to throw away the "always soft" rules in `World.ts` (most of the current shaping gets rewritten)?
2. Low flight: always low, or low only when zoomed in (zoom out still gives today's high view)?
3. If Plan A is not enough: OK to start the quadtree LOD refactor?
