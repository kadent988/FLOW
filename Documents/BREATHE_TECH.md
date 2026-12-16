# BREATHE: how water, terrain and visuals work (0.171.0)

Code is in `src/stages/breathe/`. Drawn with three.js. Rules (pure, testable) are kept apart from drawing.

## Design approach
- A small stylised low-poly planet. Big shapes first, fine detail last, and only what reads from the game camera.
- One source of truth: `groundAt(direction)` in `World.ts` returns height, climate, biome, river and water level. Terrain, colours, plants, rocks and animals all read it.
- Everything comes from a seed, random on each launch. `?seed=N` repeats a world.
- Generate once; per frame only animate, cull and grow life.

## Terrain (`World.ts`)
- The planet is a sphere sampled with 3D noise, so there are no map seams. The noise is warped so coasts wind.
- Layers: continents, plains, broad uplands and basins, hills, then mountains.
- Mountains are long belts, broken into ranges, with ridged noise for crests and foothills around them.
- Poles: an ice continent with a ragged coast, ringed by sea ice.
- Biomes come from temperature (latitude, height) and rainfall. Their weights blend, and each also reshapes the land (dunes, mesas, flat marsh, rolling hills).
- Mesh: a subdivided icosphere with a colour per vertex, drawn in chunks (`Chunks.ts`) so hidden parts are skipped.

## Water
- **Where it goes (`Rivers.ts`):** each land node on a grid drains to its lowest way to the sea. Rain adds up downstream. Where enough gathers, a river forms and widens; a pit that fills becomes a lake.
- **Carving:** `groundAt` cuts the channel and banks, so water follows the land.
- **Drawing (`Water.ts`, `Shore.ts`):** one surface for sea, rivers and lakes, built on the ground's own triangles so shores meet exactly. A shader gives depth colour, shore waves, foam and flow. Waterfalls are traced down real cliffs, with mist.

## Visuals
- **Ground:** vertex colours by biome, slope, height and wetness (rock, sand, snow, damp soil), with faint photo textures (Poly Haven, CC0) for grain.
- **Life:** low-poly models built in code (`Models.ts`), drawn instanced at three detail levels. Light turns soil green and grows plants (`Ecology.ts`).
- **Animals (`Wildlife.ts`):** fixed paths, no AI: bird flocks, herds, fish.
- **Sky:** day/night and weather fronts (`Sky.ts`), ray-marched clouds that cast matching shadows (`Clouds.ts`), a scattering atmosphere (`Atmosphere.ts`), distance fog.
- **Finish (`Post.ts`):** bloom, soft blur at top and bottom (miniature look), gentle grade and vignette.
- **Cursor:** a soft light shaft, glow and dust. It is separate from the sun.

## Limits
- Looks are tuned by eye and need playtesting; many numbers are proposals.
- Random seeds vary, especially in how much mountain land there is.
