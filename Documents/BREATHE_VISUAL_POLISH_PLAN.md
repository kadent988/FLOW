# BREATHE visual polish plan

Owner request (2026-12-16): the game should look much better and more polished. Biomes are not different enough; models, textures and rocks look weak. This document says what is wrong, what to change, and in what order.

**Everything here is a proposal.** Nothing is confirmed until the owner picks it.

## 1. What the screenshots show (0.180.0, world 362119)

| Problem | Where you see it | Cause in the code |
|---|---|---|
| Rocks look like grey crumpled paper | Every shot; snowfield (shot 1), desert (shot 2), mountain (shot 4) | `Models.ts` `rock()`: 1-3 noisy `blob`s, `flatShading`, one flat stone colour, `jag 0.32`. Hard facets catch light at random; no moss, dirt or ground contact; same rock in every biome. |
| Trees are flat green blobs | Jungle (shot 1), meadow (shot 3) | One `lifeMaterial` for all: `flatShading`, vertex colour, plain Standard lighting. Crowns get no inner shadow, no light-through-leaf glow and no colour change from top to bottom. Every crown of one kind is the same green. |
| Ground looks bare between plants | Desert (shot 2), beach (shot 3) | Grass is sparse sticks (`grass()` near range 8.5). There is no dense ground cover, so the vertex colour shows through. |
| Biomes read alike | Savanna and desert are the same yellow; temperate, boreal and Mediterranean share trees | Biome colours sit close together. Most biomes reuse the same tree kinds. No biome has its own light, air colour or sky. |
| Jagged sawtooth edges where colours meet | Beach and grass edge (shot 4, 5), snow on rock (shot 1) | Ground colour is per vertex, so each edge follows the triangles. |
| Ground textures look noisy | Grey mottling on the mountain (shot 4), dark mud stain in the desert (shot 2) | `groundGrain` multiplies brightness from photo textures; the scale and contrast fight the low-poly style. |
| Brown sticks scattered on beaches | Shot 3 and 5 | Reeds and cattails spawn on dry sand and look like litter. |
| Lighting is flat | All shots | No ambient occlusion, so plants float and valleys don't darken. Shadows are soft and small. |

What already works and should stay: the water, the sky colours, the clouds, the planet shape, the soft depth of field, and the overall low-poly direction.

## 2. Direction

Choose **one art style and commit to it**: clean, stylized low-poly, as in BREATHE's best shots (water, clouds). That means:

- smooth, painterly shading on plants;
- clean colour shapes on the ground, not photo noise;
- strong colour per biome;
- soft ambient occlusion everywhere.

Photo textures mixed with flat-shaded models is the main reason the image feels unpolished: the two styles fight. So texture detail should become **soft, hand-painted-looking noise and height-blended edges**, not photo grain.

## 3. Systems to change or add, by impact

### A. Foliage shading (biggest win, low risk)

1. **Smooth crown normals.** Point each leaf clump's normals outward from the crown centre, as if it were a sphere. A common stylized-foliage trick ([Polycount thread](https://polycount.com/discussion/209623/smooth-foliage-like-in-breath-of-the-wild-europa-by-helder-pinto-mini-tutorial)). Crowns then shade as one soft volume instead of many glinting facets. Done in `Mesher` when building crowns; bark stays faceted.
2. **Wrap lighting and a light-through-leaf term** in `lifeMaterial`. Light wraps a little past the shadow line, and crowns glow slightly when the sun is behind them. Both are a few shader lines.
3. **Gradient and inner shadow.** Leaves darker low and inside the crown, lighter on top (store it as a per-vertex value when building). "Shadowing the underside and inner parts" is a common reason foliage looks good ([80.lv](https://80.lv/articles/stylized-nature-vegetation-animation-shaders)).
4. **Per-tree colour shift.** Each instance gets a small hue and brightness change, so a forest is not one flat green. `instanceColor` and `aTint` already exist.
5. **Better wind.** Sway the whole trunk slowly plus a quicker flutter on the leaves, with gusts that roll across the land. Grass bends with the same gusts.

### B. Rocks (owner named it; medium work)

1. **New rock shapes:** fewer, larger faces with bevelled edges, chosen per kind (rounded river stones, angular cliff blocks, flat slabs, rock columns for karst, dark porous basalt for volcanoes).
2. **Smooth shading plus a few sharp edges**, not random facets.
3. **Top-down tint in the shader:** moss on top in wet biomes, snow on top in cold ones, sand dust in deserts, from the biome at the rock's place.
4. **Ground contact:** sink rocks deeper, put a ring of small stones and darker soil round them, and add AO (see D) so they sit in the ground.
5. **Fewer, better placed rocks:** clusters on slopes and in streams, few on open flats.

### C. Ground: from vertex colour to a texture splat (big visual win, medium-high work)

1. **Ground material weights per vertex** (the `aMat` pattern added in 0.179.0, extended to about 8 materials: grass, dry grass, sand, soil, rock, snow, mud, moss).
2. **Height-based blending in the shader.** Each material carries a height pattern; where two meet, the higher one wins (sand fills between pebbles, snow sits on rock tops). This replaces the jagged triangle edges with natural, crisp edges. It is the standard fix for "unnatural transitions" in texture splatting ([Wikipedia: texture splatting](https://en.wikipedia.org/wiki/Texture_splatting); [InnoGames terrain shader](https://blog.innogames.com/?p=338)).
3. **Stylized texture set.** Replace the photo grain with soft, low-contrast tiles in our own colours: grass tufts, sand ripples, cracked earth, layered rock, snow drifts. Generated in code (noise) or painted once; no new libraries.
4. **Keep vertex colour for tint and AO** only, not for choosing materials.

### D. Lighting and post (medium work)

1. **Ambient occlusion.** Cheapest: bake AO into plants and rocks as vertex data, and darken the ground near plant cells from the life field. Better but heavier: a screen-space AO pass in `Post.ts` (SSAO or GTAO). Bake first, measure, then decide.
2. **Contact shadows under plants:** a soft dark disc under each tree, instanced with it.
3. **Biome colour grade:** each biome gets its own light and air tint (warm haze in the desert, wet green in the jungle, cool blue on the tundra, gold in the savanna) blended at the view, like the heat and cold grades in 0.179.0.
4. **Sharper sun shadows near the light** (a smaller, sharper shadow map round the lit spot).
5. **Rim light** on plants against the sky.

### E. Biome identity (needed so biomes look different)

Give each biome **its own colour key, its own tree outline, its own ground cover, and its own weather mood**:

| Biome | Ground | Signature plants | Mood |
|---|---|---|---|
| Desert | Orange-red sand, rippled, dark pebble patches | Saguaro, barrel cactus, dead shrubs, no grass | Heat shimmer, bleached light |
| Savanna | Golden dry grass, red earth | Flat acacia, baobab, tall grass tufts | Warm haze, long shadows |
| Temperate | Deep green grass, soil | Round oaks, birch, flowers | Clear, soft |
| Boreal (split from temperate) | Moss, needles, dark green | Spruce, fir, birch, lichen rocks | Cool, misty |
| Mediterranean | Pale dust, olive scrub | Cypress, olive, lavender | Bright, dry |
| Rainforest | Dark wet green, mud | Tall jungle trees, ferns, vines, big leaves | Humid mist, green light |
| Wetland | Wet green, standing water | Reeds, willows, lilies | Fog, grey-green |
| Alpine and tundra | Grey-green turf, scree | Dwarf pines, low shrubs, lichen | Cold blue |
| Volcanic | Black basalt, rust cinder | Ferns, moss | Smoky, warm glow at calderas |

Also: reeds and cattails only next to water (the brown sticks on dry beaches), and denser, taller grass in grassland so the ground reads as meadow.

### F. Ground cover density (medium work, watch performance)

**Instanced grass in the shader:** many simple blades or tufts drawn in a few draw calls, bending in the wind, coloured by the ground beneath, fading with distance. Three.js projects show hundreds of thousands to millions of blades this way ([al-ro grass](https://al-ro.github.io/projects/grass); [Codrops: fluffiest grass](https://tympanus.net/codrops/2025/02/04/how-to-make-the-fluffiest-grass-with-three-js/); [three.js forum: 3M instanced grass](https://discourse.threejs.org/t/performance-optimizing-3m-instanced-grass-in-three-js/81286)). For us: only within the lit area, grown by the life field.

### H. Terrain shape and surface (owner asked, 2026-12-16)

The 0.17x terrain work fixed where things go (ranges, valleys, coasts, biome relief). What still looks weak in the screenshots is how the land reads up close:

| Problem | Where | Proposal |
|---|---|---|
| Hills and mountains are smooth lumps | Shot 4 (the grey mountain is one round dome), shot 5 | **Rock outcrops on steep ground:** place cliff and ledge meshes (built like the new rocks in B, large, sunk in) where slope is high, so mountains get crags, ledges and buttresses instead of a smooth skin. This is how most stylized games make terrain look carved. |
| Steep faces show photo mottling | Shot 4 | **Rock strata in the shader:** on steep ground, soft horizontal bands (layers) and vertical streaks running downhill instead of grain. No new geometry. |
| Silhouettes are faceted where the mesh is coarse | Ridge lines against the sky | **Finer ground mesh near the view** (a near ring at about 2x density, as chunks already exist), plus smoother normals on the ground. |
| Slopes have no flow | All hills | **Erosion-style gullies only where water runs:** shallow channels down steep slopes, fed from the river net's flow field, not from random noise (the owner disliked random ridges, log 2026-12-15). Optional, test on one seed first. |
| Every coast is the same beach ring | Shots 3, 5 | Use the coast types already in `shape()` visually: shingle and pebbles on rocky coasts, wide pale sand on sandy ones, mud on marsh. Plus wet dark sand at the water line and foam-washed rocks. |
| Snow is a flat white sheet with grey flecks | Shot 1 | Snow drifts (soft height blend, see C), wind-carved edges, rock poking through on steep and windward faces. |
| Mountains lack scale | Shot 4 | Scree fans at the foot of cliffs (small rock instances in a cone), treeline thinning to dwarf trees, then bare rock, then snow. |

Order: rock outcrops and strata fit with phase 1 (they share the new rock work). Coast and snow surfaces go with phase 3 (ground splat). The finer near mesh and gullies are phase 5 (performance and risk).

### G. Model quality pass (ongoing)

- Clear outlines per tree kind, so each reads from far away.
- A little more geometry where it shows (trunk base flare, branch forks) and less where it doesn't.
- Far copies (impostors) made from the near model's colours, so trees don't change colour when the detail level changes.

## 4. Suggested order

| Phase | Work | Size | Why first |
|---|---|---|---|
| 1 | A (foliage shading) and B (rocks) — **done 0.181.0** (A4 per-tree colour already existed; A5 wind not changed) | 1-2 sessions | Biggest gain per hour, low risk, only touches `Models.ts`. |
| 2 | E (biome identity) and reeds fix — **done 0.182.0** (dead shrubs and vines not made) | 1-2 sessions | Fixes "biomes not different enough" mostly with colour and plant lists. |
| 3 | C (ground splat with height blend) — **done 0.184.0** (height blend, stylized procedural set, weather snow). Stones removed. | 2-3 sessions | Removes the jagged edges and photo noise; biggest technical step. |
| 4 | D (AO, contact shadows, biome grades) — **done 0.186.0** (contact shadows, rim light; grade in phase 2; SSAO and sharper shadows skipped) | 1-2 sessions | Grounds everything and makes it look finished. |
| 5 | F (dense grass) and G (model pass) — **done 0.187.0** (grass near the view; G only trunk flare) | 2+ sessions | Lush ground; needs the earlier steps to look right. |

After each phase: same seeds and camera spots as before/after screenshots, frame-rate check, owner playtest.

## 5. Risks

- **Performance:** grass and screen-space AO are the costly parts. Do them last, with distance limits, and measure each.
- **Style drift:** mixing more photo texture back in would undo the direction. Keep textures soft and in our palette.
- **Scope:** this is a lot. Phase 1 alone should already look clearly better. Stop and judge after it.

## 6. Open questions for the owner

1. Is the clean stylized low-poly direction (section 2) right, or do you want something more realistic?
2. Which phase first? (Recommended: phase 1.)
3. Split boreal off from temperate as its own biome?
4. Hand-paint a few ground textures, or have them made in code?
