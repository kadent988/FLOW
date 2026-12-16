# FLOW: development log

Keep under ~40 lines. New entry: 2–4 lines at the bottom. Full entries 1–209: `_archive/DEVELOPMENT_LOG_HISTORY.md`. What is not built: `FUTURE_PLANS.md`.

## Status
- Version 0.93.3, branch `boss-update` (off `gameplay-update-2`, its uncommitted 0.81–0.82 work carried along). Committed up to 0.80.0 (a20e880).
- Tests 574 pass. ORIGIN feature-complete, no ending, no full playtest. HUNT built (untouched since 2026-12-02). ALONE prototype. BREATHE, CIVILIZATION, EXPANSION not in `main`. Plant room (meta progress) built.

## Decisions in force
- Design: `design/`; mutations `MUTATIONS.md`; mass `MASS_AND_GROWTH.md`; process `CLAUDE.md`.
- Handling `smooth`, top speed 1060; big main slows up to 25%. ORIGIN numbers are proposals (`OriginConfig.ts`).
- Style setting: Normal, Background (default), Cyanotype.
- Pause: Esc or middle click. Lab pause (free mouse): minus.

## Not verified by anyone
Boss update (feel, difficulty, sound); feel, sound, look at full size; most hyper abilities and finals live; recent FLOW.exe builds; new plants. Playtest list: `FUTURE_PLANS.md` §8.

## Version summary (details in the history)
- **0.47–0.55** gameplay update: Antibody and pairs, support-pair abilities, enemy states, hyper looks, mass thresholds, growing big.
- **0.56–0.61** gameplay update 2: spitter, mimic, thief (own liquid looks); hyper levels to 3.
- **0.61.x** fixes: start hitch, menu flash, shorter blue intro.
- **0.62–0.67** music update: Mire redone, two more songs per boss, song names.
- **0.68–0.76** meta progress: three.js plant demo (tree, succulent, fern, flower, figs, cane), pots, soil, post-processing.
- **0.77–0.80** plant room: chooser with unlocks, saplings, pots, styles, pause menu, music.

## Entries
### 210. 2026-12-10 pause keys, two plants, docs (0.81.0–0.82.0)
- 0.81.0: middle click opens/closes the pause menu; lab pause moved to minus, hint shown at the top.
- 0.82.0: Umbrella plant and Corn plant saplings (proposals; reuse oval/lance leaves). Exe rebuilt.
- Docs: one `MUTATIONS.md` replaces the mutation table, hyper worksheet and gameplay-update design; `MASS_AND_GROWTH.md` shortened; `GAME_DESIGN.md`, `UPDATE1_AUDIT.md` archived; log entries moved to the history.

### 211. 2026-12-10 boss update (0.83.0)
- Every boss repeats attack → minion phase (`OriginSim` boss section rewritten). Health = minions split off; regain if the group dies in a minion phase; beaten at 0 health with no minions. Mire: falling toxin globs; Bulwark: gapped shockwaves (proposal); Umbra: marked lunges from the dark. Minions from the hunter mass range.
- Staging: per-boss background wash, subtle bottom health bar with the name. Same size/speed/clock for all. Removed: arena, clouds, lures, shield timer, absorbing.
- Tests rewritten (boss.test.mjs). Checked in the lab browser for all three; not playtested. Bosses still parked (bossTier 99).

### 212. 2026-12-10 boss intros, second attacks, zoom, boss backgrounds (0.84.0)
- Boss phase 'intro' (no clock, no attacks): Mire fast chaotic stomps with harmless splashes, Bulwark hunts from 4 screen half-diagonals at 650 + your speed, Umbra creeps from behind. Then the fight.
- Two attacks each, switched every attackSwitch (6 s): torrent, charge, snares (proposals). Camera bossZoom 0.72.
- New boss backgrounds in TierBackdrop.ts (bubbles/sludge, plates/shards, tendrils/eyes), own light and Background-style inks; zones hidden in fights. Checked in the lab browser; not playtested.

### 213. 2026-12-10 the Mire remade (0.85.0)
- Intro: screen boils (drawMireScreen), it surfaces at mireSeat from you after mireIntro; bar and name fade in only then (barShow).
- Huge (bossTypeSize 1.8), moveMire sits round you. Toxic ring (mireRing) each attack phase: touch = all duplicates toxic + Cell.doom (withers in ringWither 5 s).
- Attacks: spray clumps from straight above (clumpSize, mireClump), bubbles (new hazard) replace the torrent. splitMire after each survived minion phase (bossParts share mass, bud from all bodies); attacks scale with mireSplits.
- bossZoom 0.62. Checked in the lab browser (boil, ring, bubbles, clumps); split and feel not seen on screen; not playtested.

### 214. 2026-12-10 the Mire rises (0.86.0)
- mireIntro 12 with mireForm 6: it surfaces at its seat and grows from ~nothing (mireBuild, smoothstep), no contacts meanwhile; toxin streams and a churning core drawn round it; mireForm groan.
- bossTypeSize toxic 3; mireSeat keeps its body off you. ringBand 1.75 (5x); past the outer edge the screen is filled with toxic murk and bubbles.
- splitMire also on regather. Minions: bossMinionMass [30, 480] x hunter tierGrowth, even spread (was the hunter range).
- Checked in the lab browser (building, size, ring); not playtested.

### 215. 2026-12-10 the Mire's swamp (0.87.0)
- Owner meant the ring's inside 5x wider: ringAt 4.4, ringBand back to 0.35; ring centred on the Mire. moveMire holds still after its intro (only split kicks, about 2 radii).
- Sludge: sim.sludge eases to 1 past the rim in an attack phase; the stage scales handling speed by sludgeSpeed (0.4) and steps it slower (heavier).
- Spitter every mireSpitEvery (3) buds, free. bossTypeSize toxic 2.4; bossMinionMass [50, 350].
- Checked in the lab browser (sludge slows, ring, Mire holds still); not playtested.

### 216. 2026-12-10 boss pacing (0.87.1)
- ringAt 2.64 (3x the first 0.88); the ring is made once and kept all fight (sludge and touch in every phase).
- Longer phases: bossAttackTime 20, bossBudEvery 1, attackSwitch 10. Quicker attacks: every *Every x0.7. Tests only; not playtested.

### 217. 2026-12-10 solid enemies, Mire spills, split fix (0.88.0)
- sim.keepOut: main (stage, after handling) and duplicates (each step) are pushed out of coreBlock (0.7) of any non-prey enemy they cannot eat; their speed into it is dropped.
- Mire spray: sprayThrow globs thrown from its bodies to random points in the ring; spills (linger 15-20 s) kill on touch and survive the minion phase clear. Bubbles 3 at 300.
- Bug: bossContacts killed the other boss body, so splits vanished at once; fixed. Halves bud 1.4 radii apart and settle side by side round the ring centre.
- Checked in the lab browser (two halves, thrown spills); not playtested.

### 218. 2026-12-10 Mire tweaks (0.88.1)
- Each throw is a clump of clumpSize (5) splashes at 0.55 size; sprayThrow 3 (+1 per split). mireMaxBodies 4. Tests only; not playtested.

### 219. 2026-12-10 the Mire polished (0.89.0)
- New MireFx.ts (drawing only): drawToxicRing (drowned world, churning band, ooze tongues, membrane rim + shimmer, inner haze by nearness), drawMireStain, drawGlobShadow, drawGlob, drawSpill (splat-out, bubbles, dries), drawToxicBubble (film sheen, swirl, fizz), Droplets.
- Stage: drawMireGround on the under layer (ring, stains, shadows, spills); globs arc with trails and bubbles in the over layer; droplets on splash, pop, ring touch, split.
- AudioManager: playNoise (filtered noise) and a stereo pan for playTone; Mire sounds layered and placed (heard()); a sludge squelch in and out.
- Checked in the lab browser (ring, spills, globs, bubbles, split); sound not heard; not playtested.

### 220. 2026-12-10 Mire minion waves (0.90.0)
- mireWave: mireWaves [8 small, 5 middle, 3 big] (share of bossMinionMass), next wave when the last is dead or after mireWaveGap 12 s, minions mireBudEvery 0.15 s apart; minionShare uses phaseWave (16 for the Mire). minionWave event: swell, groan, droplets.
- Counts and sizes are proposals (owner said bigger waves; read as bigger minions). Tests only; not playtested.

### 221. 2026-12-10 the Umbra remade (0.91.0)
- Intro umbraIntro 9 s by time; moveShadow rewritten: it flits to a new angle round you every umbraShift s (umbraShiftSpeed), lurking at umbraLurk; after a lunge it flits at once.
- Lunges: umbraWarn 0.35 s, umbraDartSpeed 2600, every umbraLungeEvery 1.4 s; 'flurry' (3 lunges 0.55 s apart) replaces the snares. sim.lungeWarn per type.
- Size 0.8; minions x1.6 health, x1.2 speed; waves via budWaves (shared with the Mire): umbraWaves 6 small, 4 middle, 3 giants (fuse 15 s, hp 16, blast 2.6 radii, Enemy.fuse, stepGiants, giantBlast).
- Stage: the Umbra's body is not drawn while alive (umbraHidden); drawUmbra draws fog wisps, a faint ripple, red eyes with streaks, the red lunge glint, giant fuse rings; bar waits for its intro. Sounds for shift, mark, dart, fuse ticks, blast.
- Checked in the lab browser (fog intro, eyes, giants); feel, difficulty and sound not checked; not playtested. The old snare drawing and config are now unused.

### 222. 2026-12-10 the Umbra off screen (0.91.1)
- umbraLurk = viewDiag x umbraOff 1.12 (off screen); minion phase at umbraEdge 0.82 with eyes off; intro shifts by about pi so it sweeps across the screen.
- Umbra attacks wait for its intro; umbraWarn 0.55, umbraDartSpeed 2200.
- drawUmbra: soft world-fixed fog banks in two layers plus a vignette; the eye trail only while darting, faint and 0.12 s long; a red edge glow while it marks you from off screen.
- Browser check: off screen in the attack phase, crossing on lunges; the intro passes across. Feel not playtested.

### 223. 2026-12-11 the Umbra polished (0.92.0)
- Lunges lead you (umbraLead 0.7 of your motion over the dash) and home in at umbraHoming 2.2 rad/s until past you (dash); new test.
- Fog: paintMist draws three world-fixed layers of stretched violet mist into the quarter-res fog canvas (shadow only); the earlier over-fog banks and vignette removed.
- Body: no outline, only a dark gradient when within 0.6 lurk of you. Eyes: slanted slits, base glow 0.16-0.3 breathing with the mist; flare when marking; trail fainter still.
- Sounds: layered mark (inhale, detuned rise, lock ping), doppler dart, cloth shift, whispers and heartbeat every 5-11 s, crackling giant blast.
- Browser: mist and barely visible eyes checked; no console errors. Sounds and difficulty not checked; not playtested.

### 224. 2026-12-11 keybinds and now playing (0.93.0)
- Settings: pauseKey ('escape') and musicKey ('m'), saved lower case; keyName, isKey; parse falls back on broken values; test added.
- Menu: two key-cap rows; click to wait for a key (capture-phase listener so the key does nothing else); Escape cancels; the two keys cannot be the same.
- main.ts and editions/origin.ts use isKey for music and pause (Escape always pauses too, since the browser frees the mouse on it).
- AudioManager.nowPlaying (song title, 'Ambient' for the soft music, null when off); the pause menu draws bars and the title above the version.
- Browser: rows drawn, N rebind saved and toggled music, now-playing shown. Done on boss-update (not its own branch).

### 225. 2026-12-11 keybinds section (0.93.1)
- Settings rows: a 'Keybinds' heading row (no target) over Pause, Music on / off, Lab pause; labPauseKey ('-') added; no two binds share a key.
- main.ts lab pause uses isKey; MutationLab's pause hint names the bound key.
- Browser: section fits at 800x600; P bound as lab pause paused the lab and the hint read 'Press P'.

### 226. 2026-12-11 plant room pause menu (0.93.2)
- TreeDemo3D.setPaused rebuilt as ORIGIN's side column (DOM): FLOW / PAUSED, left items, edge line, sliding white dot; the room unblurred beside it; a click beside the column resumes.
- Middle click (capture listener on the room's root) toggles it; closes a chooser first. Not in plant testing.
- ALONE: middle click already opened the pause menu (main.ts handler); checked in the browser with a synthetic middle click, no change made.

### 227. 2026-12-11 plant room uses the game pause menu (0.93.3)
- Owner: the 0.93.2 copy did not match. The room's DOM menu is gone: RoomHost.pause(still, resume, leave) hides the room and main.ts shows the game's own side menu over a still of it (popup also while room is set).
- In the room the menu hides Lineage, Lab and Restart; Resume, Esc and middle click bring the room back; Main menu closes it to the title.
- Browser: same menu as ORIGIN, Resume and Main menu work, no console errors.

### 228. 2026-12-11 plant room botany: species, silhouettes, pots, room (0.94.0)
- Branch plant-room-botany. New Species.ts: a table keyed by sapling kind (archetype + overrides for branching, leaves, fern, flowering, rosette); speciesFor(sapling) uses plant + colouring; new saplings and v<3 saves (SAVE_VERSION 3) take the species' tree shape and rosette.
- Trees: laterals skipped (gaps), uneven lengths, fewer outer laterals, trunk bend; leaves only on the outer share of kept shoots, hang, roll, vary in size/width/asymmetry; growing tips of three graded leaves; two seed leaves on a seedling (gone by 0.4); young wood green. Crown lighting 0.72 -> 0.38.
- Six tree species: weeping willow, upright oval, open round, bonsai-like jade (round blade, pads), autumn, spreading blossom. Ferns: maidenhair, Boston, stiff silver, shield. Flowers: cosmos, anemone, cupped poppy, low violet, buttercup bowls (petal count/width/cup, stem height, basal leaf shape).
- Leaves: new blades willow/elliptic/round; geometry with neck, midrib crease, arch, tip drip, own normals; shader asymmetry and width per leaf; backlit translucency from the key light. Fern/flower leaves on their own light 14x12 instanced mesh (up to 1400).
- Pots: terracotta throwing ridges replaced by faint swells and dents; hand-made wobble of the lathe (per family); rounded rim; three new terracotta pots (Rolled rim, Bellied, Bonsai dish) at the end of POTS3. Soil: damp darker ring at the stem, finer crumbs, rare grey perlite, quieter stones.
- Room: warm stone/sage studio, window patch with leaf dapple on the cove wall, warm floor pool; PCF shadows radius 5.
- Tests: record test updated (old saves weep), two species tests; npm test 582 pass. Browser: all species looked at; 3-4 ms/frame for one plant, ~7 ms for seven potted willows at 1600x1000. Look not playtested by the owner.

### 229. 2026-12-11 plant room stage 1: the Summer tree's structure (0.95.0)
- Branch tree-structure. Owner brief "Botanical Model and Material Quality Overhaul", in six stages with an inspection after each; this is stage 1 (one tree archetype).
- TreeBranches: new 'scaffold' structure (BranchRules.structure, set on tree-2 Summer): a leader trunk, 3-4 main limbs from one short stretch (uneven spacing round and up the trunk, spreading out), then side shoots and twigs alternating left/right at uneven gaps, turned up and away from the trunk, shorter towards each tip; a light side makes the crown lopsided. Other species keep the generic rules.
- Stems (TreeDemo3D): root buttresses at the trunk foot, an uneven oval section and faint ridges on old wood, a collar where each branch leaves its parent; branch radius capped at 0.62 of the parent there.
- Leaves (TreeLook3D LEAF_VERTEX): each leaf's midrib curve, fold and a slight twist vary with its random phase.
- Tests: scaffold test (determinism, 3+ main limbs, thinner than trunk); npm test 583 pass. Browser: Summer at 40% and 100%, two seeds, no console errors. Look not playtested by the owner.

### 230. 2026-12-11 plant room stages 2-6: fern, succulent, pots, soil fit, materials (0.96.0)
- Branch tree-structure, owner asked for all remaining stages at once (no inspection between them).
- Fern (SmallPlants fernAt): each frond sways sideways towards its tip (tangents recomputed), one side fuller, uneven leaflet spacing, leaflets sweep tipwards higher up.
- Succulent: fleshyLeafGeometry gains a base width (rosette mesh 0.42, clasping; fronds and petals keep 0.2); rosetteAt adds shy leaves (12%: smaller, more upright) and a little sag on long outer leaves.
- Pots (TreePots3D): RELIEF per family pushes the outside wall by the surface height (woven 4 mm, wood 1.6, stone 1, clay/concrete 0.5, painted 0.3; woven lathe 320 segments); glaze edge wavy with a darker bead; painted chips to the foot clay. wobbleAt shared; potMesh returns wall(angle, y), the inner wall radius with wobble and taper.
- Soil: soilGroup takes the wall; its edge ring follows the inner wall at the meniscus height on every angle (all 35 pots checked: edge inside the rim); bark chips among the crumbs.
- Materials: bark furrows of varying width (two frequencies mixed by noise, stronger warp); per-limb tone and paler tops on old wood; per-leaf hue/lightness shift; contact shadow sized to the foot with a tighter edge.
- npm test 583 pass; browser: fern, succulent, basket, glazed, Summer tree looked at; no console errors. Triangles unchanged except woven pots (+~10%); pane was hidden so frame times not measured. Look not playtested by the owner.

### 231. 2026-12-11 plant room: photographed PBR materials layered under the procedural look (0.97.0)
- Branch tree-structure. Owner brief "High-Quality Procedural Plant Materials and Geometry"; owner approved downloading 11 Poly Haven CC0 sets (1K jpg: diff, nor GL, rough, disp, ao; 37.3 MB) into assets/materials/<id>/ (LICENSE.txt there); packed into the exe with assets/.
- MaterialLibrary.ts: pbrSet (load once, cache, wrap, sRGB colour), heightField (disp read back at 256 for geometry; onHeightsLoaded rebuilds), DIALS per layer (bark, soil, pot: blend, tile, normal, roughness, photo colour, variation, noise, displacement; uniforms, live), PARTICLES.density; addLayer chains onto a material's own onBeforeCompile: colour detail relative to the set's mean (top mip), roughness, normal via a derivative cotangent frame; two sets mixed by an attribute or noise.
- Bark: bark_willow (mature) / sakura_bark (young) mixed by limb radius and age; aLayerUv has whole repeats round each limb (no seam) and world scale along it; trunk ridges displaced from the height map (24 sides trunk, 12 limbs); parent swells and darkens at each child's join, child base darker. Painted bark bump fades as the photo blends in.
- TreeBranches: Clearance (spatial hash of depth<=2 segments); a new limb is turned up to +-0.9 rad, else dropped, when it would pass through structural wood (0-15% fewer limbs; builds 0.5-4.5 ms).
- Soil: one shared material with farm_soil/brown_mud_dry by noise, relief from the height map (not at the wall), crumbs placed in drifts, coir fibres. Pots: layer for terracotta (clay_plaster), concrete, stone (lichen_rock), painted (grey_plaster); glazed, metal, woven, wood keep their own; foot ring under flat-bottomed pots.
- Leaves: margin ripple, stalk-to-tip colour, per-leaf roughness. Not done: leaf thickness (doubles leaf cost and breaks the two-face shading).
- Lab: Materials section (specimen buttons, all dials, particle density). Not a side-by-side scene: plants share materials (fern and succulent share one), so clones would recolour each other.
- npm test 585 pass (2 new); browser: tree, fern/glazed, succulent/terracotta, no console errors. Pane hidden for timing. Look not playtested by the owner.

### 232. 2026-12-11 plant room: branch emergence and taper, twig clearance, pebbles, moss, per-material pots (0.98.0)
- Branch tree-structure. Owner brief "Procedural Plant Quality Improvements - Next Iteration". New CC0 sets: rock_boulder_dry, rock_surface, smooth_concrete_floor (Poly Haven), Moss002 (ambientCG, unzipped, maps renamed); LICENSE.txt updated.
- TreeBranches: pathFrom takes the parent's direction, starts between it and its own and turns out over the first 35%; a per-limb bow; Clearance holds every depth (twigs must not cross, structural wood keeps its margin). limbsAt: pipe-model taper (a limb narrows after each child, by the child's section share, smoothed). Main limbs off the trunk up to 0.76 of its radius.
- Leaves: LEAF_VERTEX moves each leaf's widest point and tip bluntness by its phase.
- MaterialLibrary: 'pos' coords (object-space planar wrap, per-instance shift), offsets per pot and soil, DIALS per material (terracotta, concrete, stone, ceramic, glaze, pebbles, moss) in place of one pot dial; lab sliders for each.
- Soil: five faceted rockShape pebbles (flat underside, settled deeper) with rock_boulder_dry/rock_surface; moss cushions lumpier, taller in a patch's middle, Moss002 over a green base; 1600 fine grains. Pots: stone uses rock_surface, concrete smooth_concrete_floor, glazed a faint ceramic trace; rim top and inner wall no longer paint one row (the pale rim stripes).
- npm test 585 pass; browser: Summer, Willow, Jade, Blossom, fern/charcoal, succulent/granite; no console errors. Pane hidden for timing. Look not playtested by the owner.

### 233. 2026-12-11 plant room: pot and soil clearance, one-piece joins, thick leaves, flowers (0.99.0)
- Branch tree-structure. Owner: "work specifically on the plants: leaf textures, leaf thickness, smooth one-piece joins, flowers look bad, trees look bad, add collision, plants must not collide with dirt or pot".
- New Ground.ts (pure, tested): a Bowl (rim top, real soil height from soilGroup's heightAt, inner wall, outer profile, floor); clearOf moves a point out of soil/wall/floor, clearBlade turns a blade up until its tip clears. TreeDemo3D groundView applies it to limbs (depth > 0, by radius), tree leaves, small-plant stems, leaflets (bases > 3 cm out move too), petals, flower heads; rosette leaves per frame. Fern parts in the soil: 59-70 -> 0-3 (the rest at the plant's base); trees, flowers, succulents had none in the cases checked.
- Joins: a branch's first 6 radii take the parent's tone, greenness and bark mask, and their normals turn to the parent's radial direction; collar 0.55; base darkening cut to 0.4.
- Leaves: leafGeometry builds upper face, lower face (body 0.006 + midrib 0.014 of length) and a margin strip; aBack attribute replaces gl_FrontFacing for top/underside; material FrontSide. Lance/elliptic 12x6, round 10x6. Lance texture blotches and cell grain; tree leafBump 1.3. Crowns: denser, smaller leaves, outer 0.7-0.8.
- Flowers: flowerDisc (260 florets, golden spiral, closed middle) oriented along Eye.axis; calyxCup (5 sepals) under each head; both double-sided; bounds recomputed (a stale bound culled heads before). Petals start at 0.75 of the centre's radius; uStreaks on petals, uVeins on fern/flower leaves; petal SSS x0.55, sheen x0.35.
- npm test 586 pass; browser: Summer, Willow, flowers 0 and 2, ferns, succulent; no console errors. Leaf triangles about 1.9x (thicker leaves, more of them); frame time not measured (pane hidden). Look not playtested by the owner.

### 234. 2026-12-14 mouse keybinds, boss at the final hybrid, wood and woven pots (0.100.0)
- Branch tree-structure. Owner: "use mouse buttons for keybinds, fix wood and woven pots, make the boss spawn when you get your final hybrid".
- Boss: bossDue checks bossOnFinal before the tier rule (tiers on used to ignore it, and bossTier 99 meant never). A lost fight clears the DNA, so the next final hybrid calls it again.
- Keybinds: new ui/MouseKeys.ts passes a bound button on as a key press (mouse1-mouse4: middle, right, side buttons); left is never a bind. A bound button does only its bind: right click bound means no ability on right click; middle click still pauses unless bound elsewhere. Not active in the plant room.
- Pots: woven() is stakes and weavers going over and under, coils are stitched rope; wood() cuts through tree rings (grain()), barrel planks with gaps and riveted hoops, rounder barrel and bowl outlines. Woven lathe 240 x 264.
- npm test 588 pass; browser: all five pots seen, binding right click and side button 1, pausing and resuming with it (side button simulated). Boss trigger tested in the sim only. Real side buttons, FLOW.exe and the boss fight not playtested.

### 235. 2026-12-14 the Bulwark hunts; the Umbra eased (0.101.0)
- Intro: wanders at wanderSpeed 90, heals bulwarkHeal 0.012/s up to 1.5 (bar shows a share), then rushes; echoing stomps and rings; bar hidden until found. Bubble (shieldReach 2) repels in keepOut, no longer kills.
- Attack phase: three guard giants (Enemy.guard, stationary, plates, countdown, edge arrows; slam + knock + wither; 16 nutrients each) end the phase; waste beams alternate with the shockwave; charge removed.
- Umbra: dart 1600, warn 0.75, lead 0.35, homing 1.2, lungeEvery 1.8, flurryGap 0.8, shift speed 1200, lungeMax 2.2.
- 591 tests pass; bubble, guards and beams checked in the lab browser. Feel, difficulty and sound not playtested. All numbers proposals.

### 236. 2026-12-14 the Bulwark walls you in; wider, rarer shockwaves (0.102.0)
- Branch tree-structure. Owner: outer ring so you cannot leave (at least in the attack phase), much larger openings, rings slightly less frequent.
- OriginSim.arena: solid wall (bulwarkRing 2.64 x half the shorter side, centred on you as the phase starts); keepOut holds your cells, the Bulwark stays inside; gone in the minion phase.
- waveGap 9 -> 22 main radii, waveEvery 1.5 -> 2. The gap still lands as far from you as before. Numbers are proposals.
- 592 tests pass; wall and wide ring seen in the lab browser, no console errors. Feel not playtested.

### 237. 2026-12-14 more room against the Bulwark (0.103.0)
- Owner: wall further out, bigger ring gaps that are never impossible, rings less frequent, giant timers start on attack.
- bulwarkRing 2.64 -> 3.2, waveGap 22 -> 40, waveEvery 2 -> 4. A guard counts down only once hurt; guardStagger removed. Numbers are proposals.
- Tests pass, FLOW.exe built; not played.

### 238. 2026-12-14 Bulwark fairness (0.103.1)
- Owner: wall further back, a laser kills 2 duplicates at most, giants seemed to explode at random.
- bulwarkRing 3.2 -> 4.2; beamKills 2 per volley; guard countdown runs only while attackers > 0, else resets. The random deaths were likely the old countdown running on after one touch (slam withers 3 wherever they are).
- Duplicates pressed on a giant still die from fighting it. Not playtested.

### 239. 2026-12-14 Bulwark bounce, waves, clean arena (0.103.2)
- Owner: smooth bubble bounce, hunters spawning, minions should start small and ramp up, more nutrients from giants.
- Main cell gets a decaying knock (bubbleBounce 900) off the bubble. Attack phase clears everything but prey, boss and minions. Bulwark uses mireWaves; the old bossWave/bossBudEvery path is gone. guardNutrients 16 -> 32.
- Tests pass; not playtested.

### 240. 2026-12-14 the Bulwark's new look and footfalls (0.104.0)
- Owner: cooler, more unique Bulwark; new attack, ring and giant visuals; stomp sounds while hunting.
- New BulwarkArt.ts (canvas): body, bubble, wall, shockwave, guards; the boss and guards are no longer drawn as cells. Beam restyled. Stomp got mid-frequency layers (the old tones were below most speakers).
- Look and sound not playtested.

### 241. 2026-12-14 the Bulwark as an armoured cell (0.105.0)
- Owner: keep the spikes and scales but make it look like a cell, and match its abilities to that.
- BulwarkArt.ts redrawn with wobbling membranes (MireFx blobPath), rounded scales and curved thorns: body, bubble, wall, shockwave, guards.
- Beam now in its own blue (was amber waste; proposal), rippling edges, curved direction marks.
- Seen in the lab; not playtested.

### 242. 2026-12-14 the Mire's new look (0.106.0)
- Owner: change how the Mire looks, after the Bulwark redraw. Design is a proposal.
- drawMireBody in MireFx.ts: lumpy membrane, drip tails, boils, churning sludge, three nuclei, sores by damage; drawn for every split body, no longer as a cell. Attacks, minions and ground unchanged.
- Seen in the lab (one body; splits and death not seen there); not playtested.

### 243. 2026-12-14 glow against the Umbra; its new look (0.107.0)
- Owner: any glow mutation lets you see much better in the Umbra fight; update its look.
- OriginSim.hasGlow (glow, a hyper made with it, Lantern): sight x glowSight 2.4, duplicates' light 0.7 (was 0.45), fog 0.8, and its body shows from far off. Numbers are proposals.
- New UmbraArt.ts: shadow cell, wisps, violet rim, maw on the lunge warning; dying uses it too. Minions unchanged.
- Seen in the lab with and without glow; not playtested.

### 244. 2026-12-14 the Umbra darkened (0.107.1)
- Owner: far too visible; it must not glow and be almost impossible to see; glow only helps you see it.
- UmbraArt: violet rim, smoke and bright maw replaced with black and very faint edges; second eye pair removed. Glow no longer makes it solid from across the screen.
- Not playtested.

### 245. 2026-12-14 the Umbra lurks (0.108.0)
- Owner: still sort of glows; very very hard to see; the intro too obvious, lurk near the screen edge.
- Intro: creeps just inside the screen edge (umbraCreepSpeed 260, umbraCreepEvery 1.6) instead of sweeping across; no shift or whisper sounds, quieter arrival drone. Numbers are proposals.
- No edge light without glow (very faint with it); eye halo only as it marks you, eyes barely open while stalking; fainter lunge line and edge glint (less warning: check fairness).
- 594 tests pass; seen in the lab. Not playtested.

### 246. 2026-12-14 the Umbra swoops; straight lunges (0.109.0)
- Owner: no turning toward you in the lunge; longer intro, always moving, swooping in and out of frame, out of it before name and bar appear.
- Homing removed (umbraHoming gone), lunge still leads you; body and eyes face where it is going while stalking and lunging.
- Intro 9 -> 13 s: circles at umbraCircle 0.5 rad/s, swoops (umbraSwoop 1.5), leaves over umbraLeave 2.5 s. Numbers are proposals. Not playtested.

### 247. 2026-12-14 the Umbra keeps to the edge (0.109.1)
- Owner: no coming toward you and backing away in the intro; always moving, near the screen edge; 99% invisible but for very slightly glowing eyes.
- Swing 0.45 -> 0.22 of the edge, circle 0.55 rad/s. Body alpha without glow 0.06-0.08 (glow 0.45-0.85); eyes faint and steady, tiny halo. Not playtested.

### 248. 2026-12-14 plant room: fuller trees, leaf textures, flower spacing, ten pots (0.110.0)
- Owner: better leaf textures, flowers grow into each other, massively upgrade the trees, about ten more pots. All designs are proposals.
- Flowers: flowerAims gives each stem a height, direction and lean that keep heads and stems apart (tested); petals narrower when many, two clearer whorls.
- Trees: every tree species uses the scaffold structure, scaled by its shape; 4-5 main limbs from low down, more twigs, about 4000 leaves (was about 800); ridged surface roots.
- Leaves: 512x1024 blade paint with a fine vein net and spots, alternating side veins, per-leaf browning in the shader; lighter blade meshes. Ten pots added at the end of POTS3 (family Fluted is new).
- npm test 595 pass (1 new); browser: trees, flowers, pots, leaf close-up, no console errors; a tree rebuild about 9 ms. Frame rate, FLOW.exe and the look not playtested.

### 249. 2026-12-14 plant room: trees removed, named houseplants, Kaden's Pot (0.111.0)
- Owner: remove the trees, add smaller named species (aloe vera, echeveria serrana, sedum morganianum, snake, zebra, money tree, peace lily; cosmos, zinnias, tulips), Kaden's Pot from a photo, two more mosaics.
- New `Houseplants.ts`; tree growth, `TreeLeaves`, catkins and falling leaves deleted. Ferns kept (proposal). Starter is the money tree (proposal).
- Save v4: tree-like plants become one money tree (most growth wins); old flower colours map to cosmos/zinnia/tulip.
- Three pots appended to POTS3 (locked like the others). npm test 590 pass; browser: every species, flowers, new pots, no console errors. Look, feel, frame rate and the exe not playtested.

### 250. 2026-12-14 plant room: money tree and Kaden's Pot from photos, stone soil, legendary pots (0.112.0)
- Owner: four more photos (their money tree is ailing, so draw it fuller); a little-stones soil; fix the diamond mosaic; two very rare legendary pots with something special; Kaden's Pot locked and very rare.
- Kaden's Pot: taller shape, finer herringbone weave, braided band, V stitch, black liner and button. Money tree: five braided trunks with swollen feet, green tie, dry sticks, shoots, long-stalked hands of drooping leaflets.
- `Pot3.rarity` and `Pot3.live` (moving parts); legendary: Little Universe (stars, gold ring, moon), Living Current (flowing light veins, rising motes). Designs are proposals. Soil choice saved, free from the start (proposal).
- Rarity is a label only: nothing in the game unlocks pots yet.
- npm test 590 pass; browser: money tree, pots, stones, chooser labels, no console errors. Look in motion, frame rate and the exe not playtested.

### 251. 2026-12-14 plant room: flush rim, closer trunks, joinless branches (0.112.1)
- Owner: drops decided later; keep their lab slider values; Kaden's Pot band must not stick out; trunks closer; branches smoothly joined.
- DIALS defaults: soil (tile .14, normal 1.32, rough 1.63, displace .0041), soil stones (tile .108, normal 1.43, rough 1.3), moss tile .11, particles 90%.
- Money tree shoots are now the trunk paths running on (`Limb.shoot`), browning to green along the wood; leaf stalks leave along them.
- npm test 590 pass; browser: money tree and pot, no console errors. Exe not launched.

### 252. 2026-12-14 plant room: money tree growth, handmade Kaden's Pot (0.112.2)
- Owner: tree slightly shorter, no green bands (read as the tie on the trunk, not the pot's band), growth like a real money tree; pot shorter and less perfect.
- Growth: braid 0.37 high; hands open at the tips (small, pale, upright to spread, dark, hanging); juvenile leaves on the young stems shed; trunk feet swell with age; dry sticks only once grown.
- Kaden's Pot: height 0.38 to 0.34, wobble 0.042, sagging rows, uneven strands and stitch, stray fibres.
- npm test 590 pass; browser: six growth stages and pot close-up, no console errors. Exe not launched.

### 253. 2026-12-14 plant room: aglaonema, Evan's Pot (0.113.0)
- Owner: add the pot in the photo as Evan's Pot, and aglaonema as a plant.
- Aglaonema: five canes, leaves unfurl from a spear and are pushed out and down; painted silver chevron blade.
- Evan's Pot: ringed gloss black, grey lip, black nursery pot, white three-cornered saucer (`Pot3.soil` sets a smaller soil). Very rare and locked, like Kaden's (proposal).
- npm test 590 pass; browser: plant and pot from the front and above, no console errors. Exe not launched.

### 254. 2026-12-14 plant room: ginseng ficus bonsai, Evan's Pot smoothed (0.114.0)
- Owner: top of Evan's Pot too textured (the bottom looked better); add the bonsai in the photo (pot not asked for).
- Evan's Pot: ripples and photographed grain removed (`Pot3.bare`), softer rings.
- Ficus: three fat twisting roots, neck, six boughs (`ficusWood`), twigs of small glossy oval leaves; young leaves paler.
- npm test 590 pass; browser: plant and pot full grown, no console errors; young stages checked by leaf counts only. Exe not launched.

### 255. 2026-12-14 plant room: square pots, ginseng trunk, taller aglaonema (0.115.0)
- Owner: side photo of the aglaonema; bonsai trunks must look much better; add square pots.
- Trunk: one swollen body and three side roots, each with its own thickness profile (`Limb.profile`), smooth ringed skin.
- Square pots: the round lathe pushed into a soft square (`Pot3.square`, `squareAt`); wall, soil, leaf clearance and the burro's tail follow it.
- npm test 590 pass; browser: cube and two square pots, bonsai, aglaonema, burro's tail on a square rim, no console errors. Exe not launched.

### 256. 2026-12-14 plant room: navy hollow Evan's Pot, leaf and pot collisions (0.115.1)
- Owner: Evan's Pot dark navy, soil only in the inner pot; leaves must not go through pot lips.
- Evan's Pot: navy glaze, deep hollow, `Pot3.liner` holds the soil and its lip is the plant's rim.
- Collisions: the whole blade (midrib, margins, droop) is checked, not only the tip; stems lift over the lip; tiny leaflets shrink.
- npm test 590 pass; browser: 11 plants in 6 pots, 1 of 17,384 leaves still touches by the same measure (wind sway not measured). Exe not launched.

### 257. 2026-12-14 plant room: mandrake, sprout, old boot, Japanese peace lily (0.116.0)
- Owner: smoother aglaonema stalks; the boot and plant from WALL-E, the mandrake from Harry Potter, the Japanese peace lily from Hot Fuzz.
- Own designs, no film names or likenesses (Steam): a mandrake from folklore, "Old boot" (`Boot.ts`) and "Sprout"; the peace lily is a real plant.
- Aglaonema: canes are one curve; stalks leave along it (rounder tubes).
- Old boot very rare and locked (proposal).
- npm test 590 pass; browser: the four new things and aglaonema full grown, no console errors; young stages by tests only. Exe not launched.

### 258. 2026-12-14 plant room: sculpted mandrake and boot (0.117.0)
- Owner: mandrake and boot to look much better; peace lily flower not as tall.
- `Mandrake.ts`: displaced root with face, vertex-painted skin, tube roots for crown, arms, fingers and hairs (own design).
- `Boot.ts`: one lofted leather upper, layered sole, seams, eyelets, laces; `Sculpt.ts` shared noise, grids, grain.
- Japanese peace lily stalk 0.44 to 0.25.
- npm test 590 pass; browser: all three full grown, no console errors; mandrake young stages and frame rate not checked. Exe not launched.

### 259. 2026-12-14 plant room: Snapjaw, rootier mandrake, reshaped boot (0.118.0)
- Owner sent boot reference photos; asked for more mandrake texture, better arms/hands, and the man-eater from a film.
- Snapjaw is our own design (no film names or branding, Steam rights risk): `Snapjaw.ts`, ruff leaves in `Houseplants.ts`.
- Mandrake: warts, pits and fibres; braided root arms with forking fingers; roots over the soil. Face kept quieter so it reads.
- `Boot.ts` reshaped to the photos; root tube builder moved to `Sculpt.ts`.
- npm test 590 pass; browser: all three, no console errors. Build time of the denser models and frame rate not measured; exe not launched.

### 260. 2026-12-14 plant room: moving Snapjaw, leather boot, three legendary pots (0.119.0)
- Owner: boot less boxy and leathery; Snapjaw head to move, close its mouth, have a tongue; three more legendary pots.
- `Snapjaw.ts`: jaws and tongue are separate meshes posed from `bite(t)` (tested); `TreeDemo3D` ticks the creature.
- `Boot.ts`: rounder cross-section and plan, ankle waist, pebbled leather, stitches.
- Ember Heart, Koi Pond, Winter Heart added at the end of the pot list (designs are proposals).
- npm test 591 pass; browser: boot, open and shut jaws, three pots, no console errors. Frame rate not measured; exe not launched.

### 261. 2026-12-14 plant room: ten novelty pots, varied Snapjaw (0.120.0)
- Owner: keep Ember Heart only; boot looks worse (find a model online); ten funny pots; better Snapjaw motion.
- `NoveltyPots.ts`: the ten, modelled parts round a lathe pot (which ten and their animations are proposals; rarity undecided).
- `Snapjaw.ts`: `act(t, seed)` shuffles seven moods (tested); tongue shortened into the mouth.
- Boot: stitching removed. No free boot model downloadable without an account (Sketchfab CC BY options need the owner).
- npm test 592 pass; browser: all ten pots and jaw stills, no console errors. Motion and frame rate not judged; exe not launched.

### 262. 2026-12-14 plant room: six pots from the owner's photos (0.121.0)
- Owner: remove the novelty pots but the tin robot; add the pots in the reference photos.
- Added Carved lilac, Rainbow mosaic, Smiley rocker, Takeout box, Split slats, Brass on a stand (names are proposals; rarity undecided).
- `Pot3` gained `floor` (saucer, stand, chair below the pot) and `crown` (flaps leaves must clear).
- Maker's mark and pagoda are our own drawings. The red stool under the mosaic pot was not built.
- npm test 592 pass; browser: all six, no console errors. Exe not launched.

### 263. 2026-12-14 plant room: pot fixes against the photos (0.122.0)
- Owner: carved and brass pots more like the photos, takeout collisions, split slats and chair shapes, no mosaic saucer.
- Carved: narrow smooth grooves, lilac/buff, clotted aqua, hand-built wobble and foot notch (`Pot3.hand`).
- Brass: its own painted surroundings to reflect, deeper pot, taller stand, moss top.
- Takeout: chopsticks moved to the back corner; `clearStem` lifts the segment before a wall crossing too.
- Slats and smiley set `Pot3.girth` so leaves go round the parts that bulge.
- npm test 592 pass; browser stills and a leaf/chopstick overlap count of 0 on 13 plants. Exe not launched.

### 264. 2026-12-14 plant room: fixes and eleven pots from the owner's picture (0.123.0)
- Fixes: brass moss removed; carved pot grainy, no dots; slat ends bevelled into the gap; soil, stones and crumbs keep inside square walls (`soilGroup`).
- New in `PicturePots.ts`: ten pots from the picture plus a gardening boot from the list. Names are proposals, rarity undecided.
- `Pot3.warp` bends the lathe (replaces `hand`), `Pot3.dress` changes its material (glass, facets).
- The Stack follows the picture (rings), not the list's three bowls.
- npm test 593 pass; browser stills; 11 pots x 8 plants built without errors. Exe not launched.

### 265. 2026-12-14 plant room: eight pot fixes and no nautilus (0.124.0)
- Owner: a real rubber boot, flatter crater top, much better cat, less tilted tin, wider glass bubble, straight rings, no nautilus, no ruffle clipping, hollow without moss on top.
- Boot and cat ears are the lathe itself bent (`booted`, `eared`), so each is one surface.
- Bubble: `Pot3.shell` draws no inner wall; soil sits low under water, with a window ring.
- Soil on bent pots now finds the wall height that ends up at soil level (it showed through the ruffle).
- npm test 593 pass; browser stills; 8 pots x 8 plants built without errors. Exe not launched.

### 266. 2026-12-14 rewards for playing, no HUNT transition, crater edges (0.125.0)
- Owner: a finished run (boss beaten or failed) gives a random reward right after you reorganize; the beating song unlocks; cooler pots rarer; HUNT transition removed.
- `meta/tree/Rewards.ts`: tiers and odds 55/27/13/4/1 (proposals). Losing now ends the run too (`OriginSim.bossLost`); the card leads to the title (proposal).
- Lab runs reward the lab room, never the player's. `FishTransition.ts` is kept but unused.
- Crater: eased face joins and smooth normals instead of flat shading.
- npm test 598 pass; browser: one won and one lost run, plant room showed both. Exe not launched.
- Open: runs do not yet grow the plant on display (only the lab calls `addRun`); route into HUNT.

### 267. 2026-12-14 finished runs grow the plant (0.126.0)
- Owner yes: `claimRunReward` also calls `addRun` for the plant on display (won: 2.5 points, lost: 1; about 200 runs to full).
- A seed won that run starts at 0%. Lab runs grow the lab plant only.
- npm test pass; exe built, not launched.

### 268. 2026-12-14 starting collection (0.127.0)
- Owner: start with only the classic pot and Kaden's Pot, and a 100% money tree.
- Kaden's Pot is added to existing saves too and can no longer drop; growth of existing saves is unchanged.
- Starting songs, backdrops and soils unchanged. A full money tree does not grow further from runs.
- npm test 598 pass; exe built, not launched.

### 269. 2026-12-15 aglaonema feet (0.127.1)
- Owner: brown clipping at the base; it should just be green. The cane stems were brown at the foot, now green throughout.
- Checked in the browser at full growth; npm test pass; exe built, not launched.

### 270. 2026-12-15 plants come out of the soil (0.127.2)
- Owner: plant bases looked hollow and did not interact with the dirt, fix for every plant.
- `Ground.bury` carries stems and trunks under the soil; soil-level leaves start lower; crumbs heaped round each foot; buried stems shaded at the foot.
- Checked close up in the browser (all plants); npm test pass; exe built, not launched.

### 271. 2026-12-15 soil glitches (0.127.3)
- Owner: dirt glitches; no dirt when little stones are chosen.
- The crumb heaps (black specks on trunks, dark patches on stones) are gone; the soil mesh is mounded and darkened round each foot instead, not for stones.
- Checked close up: aglaonema (soil, stones), money tree. npm test pass; exe built, not launched.

### 272. 2026-12-15 moonstones, natural mound, closer trunks (0.128.0)
- Owner: mound less circular; money tree trunks closer; add the plant from a reference photo, healthier.
- New succulent colouring `succulent-1` Moonstones: form `moon` (Rosette.ts), palette 3, Species row. Name and look are proposals; a seed reward with the other succulents (Uncommon).
- Mound edge and height now vary with angle, shade lighter; money braid radius 0.043 to 0.033.
- Checked in the browser; npm test pass; exe built, not launched. The leaf shape still reads slightly faceted up close.

### 273. 2026-12-15 lab Moonstones, stem feet (0.128.1)
- Owner: Moonstones not in the lab; aglaonema stems seemed to stop short above the soil.
- Lab: a Succulent colouring row. The stem foot was shaded dark so it read as a gap; the shading is removed.
- Checked the aglaonema close up and the lab buttons; npm test pass; exe built, not launched.

### 274. 2026-12-15 stem shadow bands, lab colouring switch (0.128.2)
- Owner circled where the aglaonema stem light green stops: it was a hard leaf shadow on the stem. Small stems no longer receive shadows.
- Lab: switching colouring reset the form (Moonstones left the plant on `moon`); sliders now refresh after any button.
- Open: the owner says the succulents have far fewer colours and look broken; not found yet, asked which screen.
- npm test pass; exe built, not launched.

### 275. 2026-12-15 succulent colourways, bulbous Moonstones (0.129.0)
- Owner: the echeveria used to have other colours; call it Succulent; Moonstones bigger, fewer bigger bulbous leaves.
- Restored the six old colourways (Lola, Elegans, Perle, Green rose, Ruby, Sunset) as succulent-2..7 with their old forms (rosette, star, tower); old v3 saves map to them. Plant renamed Succulent; Echeveria serrana is its first colourway.
- Moonstones: 20 leaves, length 1.5, plumpness 1.6, round section; leaf section rounder for all succulents (less channel and keel).
- Checked Moonstones, Ruby, Elegans in the browser; npm test pass; exe built, not launched. Proposal: names, forms and rarity (all Uncommon with the other succulents).

### 276. 2026-12-15 BREATHE demo (0.130.0, branch breathe-demo)
- Owner: a BREATHE demo on a new branch with the plant room's plants and growth; many plants; a large three.js world that starts barren; the cursor is the sunlight. Owner chose a small globe (matches stage-3 design).
- `stages/breathe/`: `BreatheRules` (pure: light disc, growth, soil life, stages, sphere hash), `PlantBake` (each kind baked per growth stage, near and far detail, from `treeAt`), `BreatheDemo` (globe, sun spotlight, handling-model sun, camera that turns towards the sun, instanced plants). `?stage=breathe`; `window.flow` is the demo.
- Proposals: R 8, sun disc 0.22 rad, ~9 s of light to grow, patches by species, sky dusk to blue with soil life; mandrake and snapjaw left out (creatures).
- Stress test (scripted): 34k plants, full cover; 1.6k drawn, 1.15M triangles, 459 draw calls, ~1.1 ms CPU a frame. Frame rate not measured (preview pane hidden).
- npm test pass (new tests/breathe.test.mjs). Not done: sound, wind, shadows, ending, menu entry, exe. Feel and look need the owner's playtest.

### 277. 2026-12-15 lab BREATHE jump (0.131.0)
- Owner: a way to reach BREATHE from the lab. Jump row gets BREATHE (key 5); it reloads into `?stage=breathe`, since the demo takes the whole page.
- npm test pass; checked the button in the browser; exe rebuilt, not launched.

### 278. 2026-12-15 BREATHE demo remade (0.132.0, branch breathe-demo)
- Owner: redo from scratch with concept art and a visual brief (stylized low-poly planet, real relief, rivers and lakes, modelled trees and bushes, golden ray from the sun to the cursor, bloom, haze); not the plant room's plants.
- Replaced `BreatheRules`/`PlantBake` with `World` (pure: seeded noise, terrain with continents, hills, ridged ranges and carved rivers, surfaces, scatter of all life, light and growth), `Models` (low-poly pines, oaks, birches, bushes, grass, flowers, ferns, rocks, boulders, clouds; one material with tint and wind sway), `Post` (bloom, tilt-shift blur, grade, vignette; guards NaN), `BreatheDemo` (icosphere ground with per-vertex life, sea, atmosphere, stars, sun, ray, motes, shadows, instanced life by planet cells).
- All life is scattered once (about 67k) and dormant until lit; rocks are there from the start. No HUD (the art's icon and minimap left out, CLAUDE.md).
- Checked in the browser: forest growth, travel by mouse, whole planet grown at about 100 fps in the preview pane, under 1 ms CPU a frame. Fixed: shader vColor is vec4 in three 0.187, zero-size faces, NaN in bloom.
- Proposals: every number, palette, the camera, sea and cloud heights. Not done: sound, ending, menu entry. npm test pass; exe rebuilt, not launched.

### 279. 2026-12-15 BREATHE demo: wider world, god rays, climates (0.133.0, branch breathe-demo)
- Owner: zoom out a lot, bigger world, camera tilted down (less space), better visuals, god rays as real subtle lighting, smaller trees, more variety.
- Planet radius 10 to 18, camera 10 up and looking down; finer ground mesh with hollows darker and ridges lighter; smooth glinting sea; smaller, lower clouds.
- Sunlight: the solid beam is gone; a faint streaked shaft (drifting god rays), a warm spot light on the place, faint dust, a faint ring as the cursor cue.
- Climates by latitude, height and rain (ice, cold, temperate, dry, tropic) colour the ground and pick the plants. New models: fir, palm, acacia, blossom tree, autumn oaks (rare), reeds, dry grass, berry bush, mossy boulders; more variants. Fixed palm, fern and grass faces that were wound away from the camera.
- Plants now made cell by cell (`scatterCell`) when the camera first comes near, at most 10 cells a frame; tests updated.
- Checked in the browser (pane shown): 100 fps still and while travelling, about 1.3 ms CPU a frame. Proposals: every number and colour. npm test pass; exe rebuilt, not launched.

### 280. 2026-12-15 BREATHE gameplay, priority 1 (0.134.0, branch breathe-demo)
- Owner brief: relaxing 5-15 min planet restoration; sunlight follows the mouse, hold left to intensify, scroll zoom, natural spread, Life Progress UI with a target of about 85-90%, a completion and the next stage. To come in later updates: moisture, soil and temperature (2), species spread, shade and biodiversity (3), day and night and weather (4).
- New `Ecology.ts` (pure): a life field per planet cell; light raises it (times 3.5 held), it spreads from the most alive land neighbour and never falls; plants and ground colour read from it (each plant appears at its own threshold, grass first, trees last); progress = habitable land (no sea, ice, snow or high rock), full from 0.8, target 0.88.
- Pacing from a scripted player: about 7 min to the target when active; 1 min of play then idle reaches it in about 19 min.
- Demo: per-plant growth state gone (plants are drawn from the field), ground recoloured 40k vertices a frame, hold brightens the pool, rays, glow and ring; zoom 0.5-1.8 by wheel amount; haze scales with distance.
- Ending: at the target the bar says so; scrolling out past the farthest zoom rises into space, then a card (CIVILIZATION not built; click or Esc for the title). Player-chosen moment, then outward zoom (CLAUDE.md).
- The Life Progress bar is a HUD the owner asked for (CLAUDE.md says no HUD by default). The brief's top-left globe preview was in the concept art only; there was none to remove.
- Checked in the browser: hold, zoom, full planet, ending; 100 fps, about 2.5 ms CPU a frame. npm test pass; exe rebuilt, not launched.

### 281. 2026-12-15 BREATHE gameplay, priority 2: climate and biomes (0.135.0, branch breathe-demo)
- Owner brief part 2: moisture, soil, sunlight preferences, temperature and elevation, six biomes with natural transitions, biomes never changed by the player's light.
- `World.groundAt` now gives temperature (latitude, colder with height), rainfall, moisture (rain plus nearness to sea, rivers and lakes), fertility, sunniness, and every biome's share (`biomeWeights`, soft ranges summing to 1; fine noise makes edges wander). Biomes: alpine, temperate, rainforest, savanna, desert, wetland (marsh pools cut into the lowlands), plus polar ice.
- Plants: each place's chances blend its biomes' lists; sun-lovers favour sunny latitudes, ferns and moss shade and woods. New models: rainforest giant (roots, broad canopy, vines), cactus (three forms), moss, lily pads (float on pools).
- Ecology: growth runs at `paceOf(moisture, fertility)` (0.45-1.15); life raises fertility over time. Spread 0.015 to 0.018 to keep the pace: scripted player about 7.5 min to the target, 1 min then idle about 24 min.
- Ground colours blend by biome shares. Clouds hidden when right in front of the lens (zoomed in).
- Land share: temperate 42%, alpine 26%, rainforest 12%, savanna 10%, desert 8%, wetland 3%. Checked in the browser (each biome visited close up); 100 fps travelling, about 3 ms CPU. npm test pass; exe rebuilt, not launched.
- The owner's new reference image (golden-hour light, lavender clouds, sun on the horizon) is for part 4 (day, night, weather).

### 282. 2026-12-15 BREATHE gameplay, priority 3: ecosystems (0.136.0, branch breathe-demo)
- Owner brief part 3: growth stages, seeding from mature plants, species spreading at different speeds, flower clusters, ferns and moss in moist shade, tree shade, biodiversity; no death or survival needs.
- `Ecology.LifeField` now has three layers per cell (ground cover, shrubs, trees; `layerOf`). Light raises each (cover fastest); seeds spread only from mature neighbours of the same layer (0.042 / 0.026 / 0.016 per second); shrubs need cover, trees need shrubs (succession). Overall life `v` = 0.5 cover + 0.25 shrubs + 0.25 trees, for progress.
- Shade: canopy adds up to 0.2 moisture; ferns and moss appear earlier under trees (threshold falls 0.35 times the canopy). Biodiversity: up to 35% faster growth with all three layers established.
- Plants read their own layer; ground colour reads ground cover. Flowers keep their patch-picked thresholds (clusters).
- Pacing (scripted player): about 7 min to the target active; 1 min then idle about 31 min. Checked in the browser: a lit patch, then 90 s and 5 min later (green front, then shrubs, then forest); 100 fps, about 3 ms CPU, the field 0.6 ms. npm test pass; exe rebuilt, not launched.

### 283. 2026-12-15 BREATHE gameplay, priority 4: day, night and weather (0.137.0, branch breathe-demo)
- New pure `Sky.ts`: `daylight(phase)` (180 s day, 66% of it day; golden low sun, blue moonlit night, never black) and `Weather` (7 fronts: cloudy, rain, storm, fog; each drifts on a great circle, swells in, fades out, is replaced elsewhere; `at(place)` = regional weather).
- Demo: sun, hemisphere, fog and atmosphere colours follow the day; a sun disc low top-right sets behind the rim; stars fade by day. The player's light never drops below the horizon, so it works at night.
- 150 clouds swell under fronts and thin away from them, darken in rain, cast shadows. Rain streaks and snowflakes round the view (snow where ground temp < 0.2); lightning bolt and flash in storms; fog fronts and rain draw haze in.
- Rain sets `LifeField.wet` per cell (every 0.5 s), adding up to 0.4 moisture and drying over about 40 s. Snow settles per ground vertex on cold ground and melts later (looks only).
- Checked in the browser: noon, golden hour (sun disc), night, a forced storm (rain, clouds, bolt, flash, snow on cold slopes); 100 fps, about 4 ms CPU in a storm. Snowfall particles and fog fronts not seen up close. npm test pass; exe rebuilt, not launched.

### 284. 2026-12-15 BREATHE world visual direction, update 1 of 6: terrain and camera (0.138.0, branch breathe-demo)
- Owner brief "World Generation and Environment Visual Direction", split into six updates: 1 terrain and camera, 2 vegetation models, 3 biome terrain and vegetation, 4 rivers, lakes and water, 5 lighting and atmosphere, 6 performance.
- Terrain (`World.groundAt`): drainage valleys (cut deeper where higher), plateaus with cliff edges (terraces, softened), lowland bowls that fill with lake water; finer and fewer octaves for smoother peaks.
- Camera: ALT 4.5, BACK 2, AHEAD 1.8 (was 10 / 6 / 1.2). The planet is small, so its horizon dips about 35 degrees below level and the camera must look down about 55 degrees to fill the screen with land.
- Sun disc and halo removed (brief: the sun is never visible). Start spot must have gentle country all round. Ground mesh DETAIL 150 to 200.
- Checked in the browser: 100 fps, 2.7 ms CPU, no console errors; new terrain test. npm test pass. Rivers are still square-walled channels (update 4).

### 285. 2026-12-15 BREATHE world visual direction, update 2 of 6: plant models (0.139.0, branch breathe-demo)
- `Models.ts`: `limbs` (recursive forking branches) and `crown` (several jittered leaf blobs per tip, colours varying) for oak, blossom and birch; `bough` and `conifer` (tiers of drooping, gapped boughs round a small core) for pine and fir. Far (low detail) versions keep the old cheap cones and blobs.
- Bush: stems into 7 clumps. Grass: more blades, short and tall, seed heads. Flowers: daisy, cup and spike shapes. Fern: 9 fronds, tapering double-sided leaflets. Moss: 7 cushions.
- New kind `succulent` (agave, echeveria, aloe with a flower spike): in World.ts kinds, spacing, size, desert, savanna and rocky-ground lists; SHRUB layer in Ecology.
- Checked in the browser (forest, savanna): 100 fps, 3.3 ms CPU at full life, no console errors. Succulents are covered by tests but I did not see one up close. Rocks and boulders still look like faceted domes (not in this brief's list; candidate for a later update).

### 286. 2026-12-15 BREATHE world visual direction, update 3 of 6: biome terrain and plants (0.140.0, branch breathe-demo)
- `World.groundAt`: after the biome weights, each biome shapes the height (lift keeps sea and river beds alone): desert dune crests, savanna hills flattened, wetland pulled to a flat 0.07, rainforest noise hills, alpine mountains raised. Blends follow the weights, so transitions stay soft. Biome land tally unchanged (pacing sim).
- New kind `broadleaf` (big arching leaves, three variants, one with a red bract): rainforest understory, shade-loving, shrub layer. Jungle vines 5 to 9. Desert and alpine rock chances up; temperate wildflowers up. Ground colours: mud, golden savanna, deeper jungle.
- Checked in the browser (desert, jungle, marsh, savanna spots): jungle at full life 97 fps, median 6 ms and p95 11 ms just after a jump there (cells being built; for update 6). No console errors. npm test pass.
- Not done: waterfalls (rainforest brief item) go with rivers in update 4. Dune ripples are subtle at this camera distance. The ending can trigger by itself when the field is forced full in a test (zoom state), unexplained.

### 287. 2026-12-15 BREATHE world visual direction, update 4 of 6: water (0.141.0, branch breathe-demo)
- `World.groundAt`: river width varies along its length (core 0.006-0.018, banks about 3 times wider and smooth), tributaries (finer noise, only near the main river), small ponds in the low country.
- New kind `waterfall` (a rippled white-blue ribbon plus foam and a lip), placed by `waterfallSite` on cliffs (slope 0.4+) with water at least 0.2 lower within 0.04 rad, yawed to face downhill; 12% of tries, spaced 0.35. About 680 on the planet (1241 at 35%, too many). Drawn like rocks (always grown).
- Sea material: animated ripple normals (world-space waves, uTime) and a fresnel that mixes in the sky (haze) colour and opacity at low angles. Still one sphere at R; shallow banks come from the ground showing through.
- Tests: new water test (rivers, waterfalls on cliffs); npm test pass; exe rebuilt.
- NOT measured: speed. The preview browser was throttled when I tried (a trivial WebGL clear loop also ran at 2.8 fps), so no valid fps for this update; the last good readings (update 3) were 97-100 fps. Re-check on the owner's machine. Waterfalls are simple ribbons standing on the cliff face, not water cut into the terrain.

### 288. 2026-12-15 BREATHE water, update 4b: flowing rivers, animated waterfalls, waves (0.142.0, branch breathe-demo)
- Owner: "actual flowing water, rivers and waterfalls, less waterfalls, also waves".
- `World.flowAt(d)`: a river's downstream direction (the channel is the zero line of a noise, so its direction is at right angles to the noise's slope, signed towards lower land). Main river or tributary, whichever is nearer by width.
- Demo `buildRivers`: a thin skin at R + 0.004 over every ground corner with river in it (hs < 0.06), each corner carrying its flow vector; the shader draws thin lanes along the flow with bright dashes sliding downstream and foam, lit by the day (`waterLight`). Faded past 9 to 20 units.
- Waterfalls: own geometry with uvs and `waterfallMaterial` (ShaderMaterial, instanced): racing streaks down the sheet, an upstream stream over the lip, a foam pool of rings. Rate 12% to 3%, spacing 1.4, drop at least 0.3: 169 on the planet (679 before).
- Sea: per-corner `aDeep` (waves) and `aShallow` (foam) from the ground height; vertex swell (3 summed waves, 0.032) on open water only, matching analytic normals; thin shore foam; sky mirror and glare toned down (roughness 0.55, fresnel 0.28) after the first pass looked milky.
- Checked in the browser (100 fps, 2.8 ms CPU, no console errors). The browser went very slow (1-3 fps) for a while for any page (a bare WebGL loop too): focus or throttling, not the game. Tests: models test allows water models (uvs, no tint), new flow test; npm test pass.
- Not done: waterfalls are still placed on cliffs beside water, not carved into river courses (rivers are flat at sea level, so a river never drops). Open sea waves are best seen from a low angle at an open coast.

### 289. 2026-12-15 BREATHE water remade (0.143.0, branch breathe-demo)
- Owner: "large revamp: much better and more realistic, waves that come in to the shore, tide, better waterfalls, flowing rivers".
- New `Shore.ts` (pure): over the ground mesh, distance to the still-water shoreline (nearest shore point carried along, so fronts are round), the direction away from it, and reach from open water (lakes never reached). Zero-length edges once made the search loop forever (float rounding): fixed with a margin, regression test.
- New `Water.ts` (drawing): one water mesh on the ground's own triangles (423k, replaces the sea sphere and the river skin), so depth and shoreline are exact. Waves run shoreward (front steepens, grows near shore, breaks into white water and trails foam, swash up the beach); tide 75 s, +-0.028, fading up rivers; lace foam at the edge; colour by depth; river foam streaks and ripples sliding downstream along `flowAt`.
- Waterfalls: `World.fallCourse` traces each from a short stream over the lip, arcing out and down off the real cliff to the water (162 of 169 sites); drawn as a stream, two sheets, a foam pool and rising mist (`waterfallGeometry`, `waterfallMaterial`). The old waterfall model is gone.
- Browser: coast, river and falls checked; 100 fps with or without the water at a busy view, CPU 3.3 ms. Tests pass.
- Not checked: night, snow and storm looks on the new water; lily pads at low tide; the far side of the planet's shores.

### 290. 2026-12-15 BREATHE water polish (0.144.0, branch breathe-demo)
- Owner: "way less waterfalls, only in mountains or large elevation changes; waves a little better; polish the water look".
- Waterfalls: sites now need h > 0.6 and mountain > 0.15 (or h > 1.0), and a drop of 0.6 to water: 46 on the planet (169 before), drops 0.66 to 2.3. Tests: few falls, each a big drop.
- Waves: the break is a thin bright line on the crest within 0.9 of the shore, then white water that thins into lace and fades (holes grow with age); open-sea caps use the same lace.
- Look: three depth bands, a slightly darker trough and brighter crest, faint caustics on the sand under shallow water, roughness 0.14 for sharper glints. Edge foam scaled by waves, so ponds have no white rim. Waterfall sheets lost their finest streak layer (it aliased into stripes).
- Browser: coast and mountain falls checked by eye. Speed not measured this pass (the pane was throttled to 1 fps for any page); the same mesh ran 100 fps last pass.

### 291. 2026-12-15 BREATHE lighting and atmosphere, update 5 (0.145.0, branch breathe-demo)
- From the owner's visual brief (lighting: warm light from outside the frame, soft shadows, ambient, distance fog, volumetric-looking sun, cloud shadows; the sun never visible; the golden beam separate). Already there: directional sun with soft shadow maps, hemisphere ambient, distance fog, bloom, the beam's own rays.
- New `Atmos.ts`: cloud shadows as drifting noise patches that dim only the sun's light (patched into three's directional light loop) on the ground, plants and water; cover follows the weather at the light (`shade.uCloud`, eased).
- Post: a warm glow and faint shafts fanning in from the side of the screen the sun is on (it sits behind the view plane, so its direction across the screen is used), stronger towards the top; by day only, less under cloud, fog and the ending.
- Midday sun warmer (0xffe8c6). Water's direct sun highlight capped at 0.7 (a low sun blew out into white blotches).
- Browser: noon with clouds, golden hour and night checked by eye. Speed not measured: the pane kept throttling to 1-2 fps even with drawing off.

### 292. 2026-12-15 BREATHE bug fixes and softer light (0.145.1, branch breathe-demo)
- Owner: waterfalls glitchy, rivers flash white, sun softer with no visible rays, cursor light less harsh.
- Light: removed the sun glow and shafts from the finishing pass (and the cursor's god-ray cylinder); sunI 0.5 + 1.1 (was 0.55 + 1.65), hemiI 0.6 + 1.1 (was 0.55 + 0.8), bloom 0.6, cloud shade lighter. Cursor: spotlight 1.2 + 1.2 on hold (was 7 + 4.5), wide fully soft edge; glow 0.1; the ring is now a wide soft shimmer with no core.
- Rivers: flow vectors made consistent by spreading from corner to corner (alignFlow, Water.ts; 1% of edges still oppose, so streaks fade where the interpolated current is weak); foam dimmer and greyer; rivers rougher with calmer ripples (sun glints flashed off moving ripples).
- Waterfalls: a site must trace to a steep drop (run <= 1.1 x drop + 0.1), else it is no waterfall (the long ribbons down slopes): 29 on the planet (46 before); sheets hug the ground at +0.06; pool foam swirls (radial push made spiky rays); mist puffs 0.09 alpha each (they stacked to opaque blobs).
- Water hidden where the ground stands above it (low land under the water mesh, worse at low tide).
- Checked in the browser: a mountain fall, a river, the default view. Speed not measured (pane throttled).

### 293. 2026-12-15 BREATHE performance, update 6 (0.146.0, branch breathe-demo)
- Owner's brief: terrain chunking and level of detail where needed, instancing for repeated assets. Measured first: the default view drew about 10M triangles a frame (ground 0.8M and water 0.4M whole, plants 4.4M, shadow pass 3.3M), 198 draw calls; CPU: plants 10 ms, ground colour 3.8 ms, rain 2 ms (throttled pane, so relative).
- New `Chunks.ts`: ground and water split into about 970 chunk meshes by place on the sphere (16 x 32 bins), sharing one vertex buffer each (so the ground's colour updates still upload once), each with its own index and bounding sphere so three culls them from the view and the shadow view; `cullChunks` drops those over the horizon (horizon angle + chunk width + its height).
- Plants: skip everything beyond the fog's far edge (+1.5) before any growth maths (the LOD distances were set for the old high camera: far copies out to 38 were drawn fully hazed); grass, drygrass and flowers get a lighter far copy (7 blades, 3 stems, no seed heads) and shrink away at the far edge; trees' full detail 15 to 13; bushes and far copies cast no shadow.
- Rain and snow skip their loops when none falls (7 s grace); ground colour chunk 40k to 25k vertices a frame.
- After: ground 187k and water 73k triangles in view, plants about 3.9M (was 4.4M, shown at a different spot), 356 calls, CPU about 2.5 ms a frame, 100 fps (the 100 Hz cap) at zoom 1.0 and 1.8; a jump to a new place costs one 20 ms frame. The pane throttles unless woken by a screenshot, so numbers were taken right after one.
- Not done: plants are still the biggest cost (near bushes 800 tris, flower variant 2 at 560); no per-chunk LOD for the ground (it is one detail everywhere); the shadow pass still draws all instances of a shadow-casting bucket. Not tested on a weak GPU.

### 294. 2026-12-15 BREATHE cursor light (0.146.1, branch breathe-demo)
- Owner: bring back the cursor's light rays and particles, no big bright circle on the ground, keep the small halo but smaller.
- Restored the god-ray shaft (`raysMaterial`) and the thin ring + dot halo texture; ground spotlight intensity cut to 0.4-0.9 (was 1.2-2.4), glow sprite 3-3.6 wide, ring scale 0.26-0.34.
- Checked: compiles, page runs with no console errors. Look not judged by eye (pane throttled); needs the owner's playtest.

### 295. 2026-12-15 BREATHE smoother terrain and ground texture (0.147.0, branch breathe-demo)
- Owner: terrain too polygonal and grid-like; smoother, more realistic; maybe textures.
- Ground material: flatShading off (smooth vertex normals); each icosphere corner jittered along the surface by up to ~0.0023 rad (a third of an edge) before heights are read, so ground and water stay consistent; shader grain (3-octave value noise on world position) varies colour and adds a faint bump, faded out by ~30 units.
- Textures are made in the shader, not image files: downloading outside images needs the owner's say and adds files; say if you want real image textures.
- Checked: compiles, mountain and lowland views in the pane. First bump was too strong (streaks on slopes), halved. Sharp mountain ridges and the snow line (per-vertex colour) are still somewhat faceted. Not tested on a weak GPU.

### 296. 2026-12-15 BREATHE real ground textures, palette (0.148.0, branch breathe-demo)
- Owner: add real textures, subtle but high quality; terrain to match the 8-biome reference image.
- Three CC0 Poly Haven 1k textures in `assets/textures/` (aerial_grass_rock, rocky_terrain_02, aerial_beach_01; LICENSE.txt there). Ground shader: triplanar brightness detail only (divided by each texture's mean so biome colours stay), rock by slope, sand by height, ground texture at two scales against tiling, faded with distance, bump from the same detail. Replaces the procedural grain colour. Uniform `uReady` keeps it off until all three have loaded.
- Biome colours moved towards the reference (savanna gold, desert orange, greener temperate and rainforest).
- Not done: the reference has 8 biomes; the game has 6 (alpine, temperate, rainforest, savanna, desert, wetland). Mediterranean (cypress, lavender, terraced rock) and Coral Coastline (palms, reef shallows, fish) do not exist yet. Also not done: the reference's softer rolling hills, and checked only temperate and a mountain slope by eye.

### 297. 2026-12-15 BREATHE Mediterranean and Coral Coastline biomes (0.149.0, branch breathe-demo)
- Owner: build both missing biomes from the 8-biome reference.
- World.ts: biomes 'mediterranean' (temp band between temperate and hot, drier moisture; takes share from temperate) and 'coral' (hot, low, wet coast; also the whole tropical sea, |y| < 0.42, via REEF weights so the shallows can hold reefs). New kinds cypress, lavender, coral (spacing, size, soil rules; reef plants allowed down to -0.3). Ground colours for both; Ecology treats lavender and coral as cover.
- Models.ts: cypress (stacked ragged cones), lavender (mound with purple spikes, 2 colours), coral (4 variants: branching and brain, pink, orange, purple, yellow).
- Test: the biome list includes both; scatter test lets reef plants sit in shallows. 611 pass. Seen in the pane: lavender and cypress hills, a coral reef beside a palm beach. Cypresses were too many and too big at first; cut.
- Not done: fish and sea life on the reef, olive trees and terraced rock for Mediterranean (oaks and boulders stand in), biome edge looks only checked in two places. Playtest for balance (how much of the map each takes: about 7% mediterranean, 2% coral of land).

### 298. 2026-12-15 BREATHE subtler ground and atmosphere, volumetric clouds, coral fix (0.150.0, branch breathe-demo)
- Owner: ground textures much subtler; atmosphere much subtler, weather from within it; volumetric clouds; coral too big, underwater only, faint glow.
- Ground detail strength 0.55 to 0.2 near (0.15 to 0.04 base), noise 0.16 to 0.06, bump 0.05 to 0.015. Atmosphere rim glow about a quarter as strong.
- Clouds: `cloud()` is now a heap of 7-11 smooth icosphere puffs; `cloudMaterial` (ShaderMaterial, alpha-blended, no depth write, fog on) fades each puff to its edge, erodes it with noise, lights it from the sun with a grey underside and silvery rim, overlaps accumulate. Size up (0.7-1.3). Clouds no longer cast shadow-map shadows (the cloud shade in Atmos.ts does the shadowing).
- Rain and snow spawn at the cloud layer (R+2.6..3.2) instead of 0.5-6.5 over the ground; lightning bolts start there too.
- Coral: size 0.22-0.45 (was 0.6-1.2), only where the floor is below -0.07 (so never dry at low tide), own material with a faint glow (vertex colour x 0.22 added as emission, `lifeMaterial(..., glow)`).
- Checked in the pane: ground texture subtle, rain falls from the sky layer, a soft cloud shows. Not verified by eye: coral after the change (could not locate a clear view of one; the pane was throttled and plants load slowly), cloud look at full size and at dusk. Volumetric here is a cheap fake (soft overlapping puffs), not ray-marched.

### 299. 2026-12-15 BREATHE flowing, flat cursor; trailing rays and dust (0.151.0, branch breathe-demo)
- Owner: rays subtler; rays and particles not tied to the cursor (old ones stay and dissolve); the cursor should move like ORIGIN's body (flowy) and ignore terrain.
- Steering: `steerSpot` replaces `findSpot`. The shared HandlingModel now runs in a flat frame centred on the camera (about 100 handling units per world unit at zoom 1, divided by zoom): its body is re-anchored each frame to the spot's place, its target is where the pointer's ray meets the sea-level sphere (mountains ignored), and the result becomes the spot (placed on the terrain for drawing). Same handling parameters as before; the camera still follows the spot.
- Rays: strength 0.16+0.2k to 0.085+0.1k; every 0.5 units of travel a ghost ray (10 pooled, 70% strength) is left behind and fades over 3.5 s. Dust: 240 motes each born in the shaft, drifting on their own for 4 s, fading by vertex colour.
- Checked in the pane with simulated mouse moves: the spot flows steadily towards the pointer, ghost rays persist (7-10 visible), motes alive, no console errors. Not judged: how the flow feels compared with ORIGIN (the units, 100 per world unit, are a guess), and what the ghosts look like in motion.

### 300. 2026-12-15 BREATHE heavier cursor (0.151.1, branch breathe-demo)
- Owner: slower, more weight, draggier. BREATHE's HandlingModel now gets its own params (smooth style): maxSpeed 1060 to 420, acceleration 18000 to 2500, arriveRadius 90 to 320, drag 0 to 1.2, turnRate 32 to 6, precision 0.6 to 0.1, heavyRange 250.
- Checked with simulated mouse moves: the spot covers about 40% less ground in the same time. Feel not judged; the numbers are the knobs to turn after a playtest. These are BREATHE-only; ORIGIN's handling is unchanged.

### 301. 2026-12-15 BREATHE cursor back to ORIGIN's handling (0.151.2, branch breathe-demo)
- Owner: 0.151.1 was far too weighty; it should feel exactly like ORIGIN. BREATHE's HandlingModel is back to the game's default parameters (as ORIGIN uses), undoing entry 300's overrides.
- Still different from ORIGIN, so it may not feel identical: BREATHE steers in a flat frame of about 100 handling units per world unit (divided by zoom), and the camera follows with its own turn-to-light rule (STILL, FOLLOW, MAX_TURN), not ORIGIN's Pilot camera. If it still differs, those are what to change.

### 302. 2026-12-15 BREATHE world plan phase 1: landscape camera, divine light apart from the sun (0.152.0, branch breathe-demo)
- Owner's world plan, phase 1, plus the clarification: two lights (cursor divine light, which the camera follows; day/night sun).
- Camera: ALT 4.5 to 2.7, BACK 2 to 2.7, AHEAD 1.8 to 0.8 (times zoom), so it looks across the land (about 38 degrees down) with the horizon in the upper part of the screen; CLEAR lift over hills behind (damped); zoom limits 0.75-1.6 (was 0.5-1.8); fog distances widened to reach past the new horizon.
- Divine light: `divine` (fixed in the view frame, DIVINE constants) replaces `toSun` for rays, ghosts, motes and the ground glow; dims to 75% at night. Clouds are lit by `dayDir` (sun) and moved up to CLOUD_H 5 (rain, snow and lightning start there).
- Checked: compiles, tests. NOT checked in the game: the view, horizon, steering near the horizon, performance (usage limit reached). Next: look at it in the pane, then the owner's playtest before phase 2.

### 303. 2026-12-15 BREATHE world plan phase 1 checked and tuned, phase 2 atmosphere (0.153.0, branch breathe-demo)
- Phase 1 seen in the pane: the 0.152.0 camera still looked mostly down. Tuned to ALT 2.2, BACK 3, AHEAD 1 (light rests about a third up the screen, horizon in the upper part). Camera height now follows the highest ground under the view and up to 2 units ahead (x0.9), plus the CLEAR lift behind, so it rises over hills it looks at. Follow faster (FOLLOW 2.2, MAX_TURN 0.5, STILL 0.02) and steering REACH 5 units, so a pointer near the horizon no longer flings the light there (it did: the spot ran to the horizon and the camera chased it). The divine shaft is shorter and more upright (fades by 7 units, DIVINE ahead 0.3, left 0.35) and ghost rays 45%: with the low camera the old 40-unit shafts stood up the whole sky.
- Phase 2: new `Atmosphere.ts`: a shell to R+6 drawn behind the land (additive, BackSide), colour from an 8-sample march along the view ray (exponential air, scale height 1.3), Rayleigh-like blue with a (1+mu^2) phase, a Mie glow round the sun, warm at golden hour, faint blue at night. Replaces the old rim-glow shell. Fog kept separate (unchanged colour logic). Tilt-shift blur 0.85 to 0.3.
- Seen in the pane: blue sky over a curved horizon by day, faint stars and dark blue by night, a violet-pink hint at dusk. Not judged: the sun's own glow (the sun sits ahead-right of the view and was not in frame), mountain-heavy places (a hillside can still fill the upper view), the ending's flight out (atmosphere seen from outside).

### 304. 2026-12-15 BREATHE world plan phase 3: day/night and lighting (0.154.0, branch breathe-demo)
- One world clock: `Sky.sunDir(time, a0)` circles the planet's axis once a DAY.length (180 s, tilt 0.3); `moonDir` roughly opposite. The light, atmosphere (uSun), shadows (dayDir, kept 0.12 above the horizon) and sun/moon discs all read it, so each place has its own hour and travel moves you through it. a0 set on first frame so the start is mid-morning, rising.
- `daylightAt(elev, rising)` gives the moods from the sun's height over the place in view: warm soft morning, plain midday, orange/pink evening (stronger than morning), blue-purple twilight (sun -0.32..-0.04), dark readable night (hemi 0.6, stars). `daylight(phase)` kept as a wrapper for tests. Atmosphere warmer and with a wider sun glow at golden hour. Divine light untouched.
- Seen in the pane at one place: morning, noon, evening (facing the sun: warm sky, pink haze), twilight (purple, stars coming), night (moon disc, blue, readable). Test added (sun goes round, evening warmer, twilight blue). Not checked: fps, a full real-time cycle, the sun disc behind mountains, cloud colours (phase 4).

### 305. 2026-12-15 BREATHE steering drag back, lighter (0.154.1, branch breathe-demo)
- Owner: wants ORIGIN-like drag, precise short moves, not heavy. Why it felt dragless: default params plus phase 1's faster camera follow (FOLLOW 2.2) kept the light pinned on screen. Now BREATHE's own STEER params, about halfway to 0.151.1: maxSpeed 720, acceleration 7000, arriveRadius 150, drag 0.45, turnRate 14, precision 0.75 (kept high for small moves). STEER_SCALE 140 handling units per world unit (was 100) and REACH 3.5 (was 5), so the same hand movement goes a shorter way. Camera FOLLOW back to 1.4.
- Checked with a simulated move: the light eases over about 1.2 s to the new place, speeding up smoothly. Feel not judged.

### 306. 2026-12-15 BREATHE slower steering, zoom range out (0.154.2, branch breathe-demo)
- Owner: a little slower, a little more drag. STEER maxSpeed 720 to 580, acceleration 7000 to 5000, arriveRadius 150 to 180, drag 0.45 to 0.65, turnRate 14 to 12.
- Owner: closest zoom = old halfway, and a bit further out. ZOOM min 0.75 to 1.175, max 1.6 to 1.9; start zoom 1 to 1.3. Checked in the pane: wheel clamps at 1.18 and 1.90, both views look right. Feel not judged.

### 307. 2026-12-15 BREATHE world plan phase 4: clouds (0.155.0, branch breathe-demo)
- Kept the existing puff meshes (no raymarching: 150 clouds, cheap) and reshaded them as one volume each: the vertex shader passes the point's place inside the whole cloud, so light falls off through the cloud away from the sun, the base is darker, plus the puff's own facing and a sun rim. Lit by the world sun/moon (not dayDir), with colour from the sun's height over that cloud (+0.05: clouds keep the light a little after the ground), so clouds have their own hour: golden/pink at sunset, purple at twilight, faint moonlight at night. Rain/storm darkening unchanged (uColor), weather still drives cover.
- Found: with 0.154.2's zoom-out the camera (up to ~5.3 over sea) sat in the cloud layer and above most of the air, so the sky went navy at noon. CLOUD_H 5 to 7 (rain/snow start there), atmosphere top 6 to 10 and scale height 1.3 to 2.0. Clouds bigger (1.8..3.2, was 0.7..1.3); hidden only within 4 of the camera (was 6).
- Seen in the pane: noon (soft shaded clouds on blue), evening facing the sun (pinkish clouds, pink sky), night (dim blue clouds). Not judged: storm clouds overhead (my test fronts sat ahead of the light, so no clear look), fps (pane throttled to 2 fps while hidden), cloud shadows on the ground (Atmos.ts, unchanged).

### 308. 2026-12-15 BREATHE cloud overhaul: raymarched layer, shadows from the same field (0.156.0, branch breathe-demo)
- Owner brief: replace the sphere-puff clouds and the separate noise shadows with a procedural volumetric system. New `Clouds.ts`: one density field in a shell R+6.2..R+8.8 (3D value noise: low freq formations, mid freq edges with slow evolution, fine erosion; coverage threshold, height profile for flatter bases and rounded tops). Coverage = fair weather (CLOUDS.cover 0.34) or the weather fronts' (packed as uniforms each frame, same reach as Weather.at), with front darkness for rain/storm.
- `CloudPass`: half-resolution fullscreen raymarch (30 steps, jittered, early exit), stopped by the scene's depth (Post's main target now has a resolved DepthTexture and an `overlay` hook before the blur/bloom), 2 light samples toward the sun for shaded interiors and dark undersides, powder and forward scattering, each sample lit by the sun's height over it (golden, dusk, moonlit night), far clouds hazed and faded by 75 units (no horizon wall); composited premultiplied into the scene.
- Wind: a quaternion turning the field (no regeneration, no loop), axis leaning toward the fronts' drift, faster in storms. Shadows: `addCloudShade` (moved from the deleted Atmos.ts) now marches the same field toward the real sun (3 samples) on land, plants and water. Global overcast sun dimming cut from 55% to 30% (the shadows do the rest). Local rain/storm greys all clouds a little (gloom). Old puff clouds, cloud() model and cloud material removed.
- Seen in the pane: day (cumulus-like formations, depth, mountains correctly in front), more cover (connected banks), overcast, evening (pink-lit clouds, shadow patches visible on the land), night (dim blue clouds), storm (greyer clouds, rain). Shadows confirmed by toggling uCShadow with sky light lowered. fps 100 with or without clouds at 974x910 x1.25 (capped; true cost not measured). Test added (front packing, wind). Not judged: shadow alignment checked only by eye, clouds from above in the ending, the sky itself does not grey in storms (phase 8).

### 309. 2026-12-15 BREATHE world plan phase 5: terrain and geology (0.157.0, branch breathe-demo)
- Geometry (World.groundAt): fine detail cut (0.045/0.014 to 0.03/0.006) so large forms read; foothills: the mountain range mask lifts the land around ranges by up to ~0.3 in broad uplands. Existing valleys, plateaus with cliff tiers, lakes and rivers kept (they already cover the plan's ridges/plateaus/cliffs).
- Materials (buildGround): land colour now blends by weights instead of discrete surfaces: rock by slope and by mountain+height, sand by height at the shore, snow by height and less on steep faces (cliffs stay rock under snowy ledges). Lives/progress still use the discrete surface (unchanged gameplay). Ice biome stays all snow.
- Geology: `World.outcrop(d, slope, g)`: patches from noise, plus slope feet and river banks. Rocks/boulders outside outcrops are mostly dropped, extra stones appear in strong outcrops, and stones are 0.7..1.3x size by outcrop strength. Yaw was already random.
- Seen in the pane: a temperate range with rock faces, snow on the upper ledges blending into rock, forest and a savanna patch below, river valley; boulders on the slopes. Test added (outcrop). Not checked: fps (same mesh), the whole planet (one range and one polar peak seen), whether the foothills shifted any rivers or waterfalls badly.

### 310. 2026-12-15 BREATHE world plan phase 6: rivers, lakes and water (0.158.0, branch breathe-demo)
- New pure `Rivers.ts`: 160x320 lat/lon nodes (jittered), heights from World's new `shape()` (the land before any channel). Priority flood from the sea gives each node its way down and its spill height; rain (World's rain field x area) accumulates downstream; channels where flow >= 26, half-width 0.06 + 0.009*sqrt(extra flow) up to 0.3, depth from width; filled pits deeper than 0.035 (below 1.4) are lakes at their spill height. Segments bucketed for `riverAt` (nearest channel in widths, level, dir, steepness, distance) and `lakeAt`. Built lazily on first use: ~130 ms; groundAt ~4.4 us.
- World.groundAt: old noise rivers, tributaries, noise lakes and ponds removed. Channels carved from the network (bed below the water, banks rising from just above it); `Ground.level` = the water's own height (sea 0); biome shaping kept off channels, banks and lakes; moisture now from distance to real channels (by size) and lakes. flowAt/rapidsAt from the network. Waterfalls: site needs water below at its own level, the course lands on that level, drop >= 0.55. Nothing grows in raised water.
- Water: the mesh covers corners near their own water level and sits at it (aLevel); no surf or tide inland; rapids (aSteep): faster, whiter streaks on steep reaches. Ground under raised water coloured as riverbed/lake floor and not counted as habitable.
- Seen in the pane: a river winding down a mountain valley through savanna with greener trees on its banks, a second river, a mountain lake in a basin with its outlet river. Frame: step 4.8 ms, render 3.4 ms (pane throttled, so no fps). Tests: waterfall test now accepts landing in raised water; new river test (network size, water never climbs, raised rivers exist with flow). Not checked: river mouths at the sea, rapids look, wide floodplains, all lakes.

### 311. 2026-12-15 BREATHE river polish: flow and unbroken channels (0.158.1, branch breathe-demo)
- Owner: rivers should visibly flow; some just end. Cause of the breaks: channels (half-width 0.06) were narrower than the ground mesh's corner spacing (~0.11), so where no corner fell in the channel the mesh had no channel and no water (dashes, sudden ends; the analytic channel middles were all wet). Fix: half-width 0.12 at least (up to 0.34), wet band to 1.25 half-widths, and streams start at 55% of minFlow and fade in (shallow, narrower: `grown`, segment stride 12). minFlow 26 to 36 for fewer, fuller rivers.
- Not flowing: the ripple pattern slid by flow*time, which smears as directions differ between corners (noise, not motion); the old flip pass could also turn currents round. Now two staggered copies of the ripples slide downstream and restart in turn (flow-map style), speed from steepness; light/dark bands drift with the current; no flipping (network directions are right). Riverbeds darker, river water more opaque when shallow.
- Seen in the pane: unbroken rivers through savanna with rapids at the mountain bend, a river mouth where streams join into the sea, a stream fading out at its source. Motion itself not judged from stills.

### 312. 2026-12-15 BREATHE river polish 2: current, spring pools, no sheets (0.158.2, branch breathe-demo)
- Owner screenshots: ripples not wave-like or flowing; flat pale sheets beside rivers; a river branch ending bluntly with a dotted-line pattern. Fixes: (1) river surface = noise crests in the current's own frame (along/across), elongated across the flow and moving downstream at a speed from steepness; normal from the crests' slope, colour lighter on crests, foam on crests (more in rapids). Calm ripples kept faint. (2) Each stream source gets a spring pool (a zero-length segment, radius ~0.3, full depth) in Rivers.ts: 144 pools. (3) Beyond the wet band, inland banks are lifted to just above the water (fading by the banks' reach), so no flat sheet spreads beside a river. (4) Dotted lines were the sea's caustic net and lace foam on shallow inland water: caustics off inland, lace mostly off inland; water edge softened and ragged by low-frequency noise.
- Seen in the pane: a spring pool feeding a river, rivers with crest shading. Not judged: motion itself (stills only), the white patch near one lake (probably a waterfall's pool and mist).

### 313. 2026-12-15 BREATHE river glare fix + world plan Phase 7: vegetation and biomes (0.159.0, branch breathe-demo)
- Owner: river stretches flashing white. Likely cause: sun glare on river water sloping down a hillside (it can face the sun squarely; specular was capped only at 0.7). Rivers inland now cap glare at 0.18 and get rougher in rapids; the rapids' crests and foam were also slowed and thinned (fast low-frequency foam could whiten a stretch). Not reproduced in the pane, so the cause is a judgement.
- Phase 7 (owner approved): `grove(d)` noise (groves and clearings); a tree is kept by grove, slope and `Ground.bank` (new: river proximity), else becomes meadow grass/flowers (dry grass, ferns by biome). Bare spots near rivers grow the biome's bank tree or bushes (birch, acacia, desert palms, cypress, fir, jungle). `formOf` gives each plant height/width (trees taller in a grove's heart), a lean for a quarter of trees, and a regional colour tone; BreatheDemo applies it to the instance basis and tint. Jungle 3 to 6 variants in three silhouettes; oak crowns of five shapes.
- Biomes already blend by weights (temperature, rain, moisture, height): unchanged. Seen in the pane: tree-lined savanna rivers, a temperate wooded valley with meadow. Jungle shapes not seen (camera landed on a cliff).

### 314. 2026-12-15 BREATHE water look pass (0.159.1, branch breathe-demo)
- Owner brief: less cyan, depth colour, subtler pattern, selective foam, better river joins and flow, varied lakes, less bright waterfalls; keep generation. Main cause of the cyan: the sea floor itself (PALETTE.shallow 0x3f9aa2) showing through the half-clear water. Now the floor runs wet sand to sea-green 0x3b706c to deep 0x123444, and the water shader's own colour is muted and darker by depth, inland water greener, a slow broad tint drift; fresnel sky mix 0.3 to 0.22; caustics halved.
- Foam: the shore lace and breaking lines are masked by a slow patch noise (no unbroken outline); foam greyer. Ripples fainter (0.08 to 0.045) and masked into calm and ruffled patches. River crests a little stronger.
- Rivers: widths vary per node (x0.85-1.15); a tributary's end width capped at 1.25x its own (no funnel at a join); spring pools 0.3 to 0.22. Lakes: shore heights jittered by noise (bays, points), floors 1.5x deeper with a deeper middle.
- Waterfalls: greyer, darker colours, sheet partly see-through and torn by moving gaps, width wobbles along the fall, pool size varies, more mist at the landing.
- Seen in the pane: the coast (sand, teal, deep; no white outline) and a savanna river. Not seen: a waterfall or lake close up.

### 315. 2026-12-15 BREATHE new plan Phase 8: terrain and geology (0.160.0, branch breathe-demo)
- Owner's new plan (phases 8-12: terrain, biome identity, vegetation diversity, environment, integration) replaces the old 8-10. Phase 8 in `shape()`: a hilliness field (0.4-1.5x hills), low ridgelines (ridged noise cubed) outside ranges; mountain style by slow noise: sharp (ridges^3), rounded (fbm dome^2), layered (ridges^2 plus strata terraces 0.22, 30%); range height x0.65-1.35; lone peaks in the lowlands; gullies cut mountain faces (more in eroded regions). Rivers re-route over the new land automatically.
- `snowLine(temp)` shared by ground colour and surfaceOf. Ground colour: scree on middling slopes under mountains, rock banded by height, sandstone tint by desert/savanna/mediterranean share. Stones: shape (slab to block, tipped) and tone from `formOf`, sandstone in dry lands; bare rock faces 0.22 to 0.09 stone chance (outcrops gate the rest).
- Seen in the pane: varied savanna peaks, a layered gullied range at dusk, the temperate coast. Not judged: whether every range reads distinct from the normal camera; one boulder looked possibly floating in mist (not confirmed).

### 316. 2026-12-15 BREATHE terrain calmed: fewer smoother mountains, ice caps, fewer rivers and falls (0.160.1, branch breathe-demo)
- Owner: less mountains, smoother, less random ridges; poles ice; fewer rivers and waterfalls; floating falls; rock craters out of place. Removed the phase-8 low ridgelines, gullies and strata; ridged noise blended 60/40 with the dome; ranges need a higher noise (0.05-0.28); lone peaks rarer; plateau steps halved; fine detail smaller. Mountain >0.3 now ~2% of samples.
- `capAt`: smooth ice sheets at |y| > ~0.82 over land and sea (h 0.12-0.24), ice biome there, no rain on them, and the river net treats the cap as sea so rivers end at its edge; no river lookup on the cap; no stones on ice. minFlow 36 to 70 (804 river nodes). Waterfall chance 0.03 to 0.025 and spacing 1.4 to 2.6 (about 10 on the planet); tests loosened to match.
- Floating falls: the ground mesh cuts below the true surface on convex cliffs; the fall geometry is now seated 0.02 (stream) / 0.045 (sheets) into the ground. The 'crater' was the boulders' sunken moss cap: removed.
- Seen in the pane: a smooth forested range, the north ice cap with forest at its edge, smooth savanna with one river. Not seen: a waterfall close up after the seating fix.

### 317. 2026-12-15 BREATHE arctic poles, no unnatural landforms, boulders (0.160.2, branch breathe-demo)
- Owner screenshots: a shark-fin spike, a flat-topped cylinder mesa, a mesa with a fall; boulders ugly (underside showing). Removed lone peaks and the plateau tier steps; the 'sharp' range profile squared, not cubed; drainage valleys wider and half as deep.
- Arctic (ice biome at both poles): sheet thins toward its edge and breaks into floes (noise) with leads of water at -0.3; ice colour white to glassy blue in hollows; no stones on ice; tundra snow on land by temperature (temp < 0.2, thickening to 0.04) so the land blends into the ice. Cap edge widened (0.76-0.87).
- Boulders: no lean (it showed the underside), height 0.6-0.95, size 0.7-1.25, model blobs sunk (-0.12 s), smoother (jag 0.55 to 0.32).
- Seen in the pane: north arctic edge with floes, leads and snowy tundra; south tundra with a boulder. Not seen: whether every mesa and spike is gone planet-wide.

### 318. 2026-12-15 BREATHE more relief + Phase 9 start: biome landforms (0.161.0, branch breathe-demo)
- Owner: not enough mountains or elevation change; wants more hills, plateaus, desert canyons; smooth and natural, never harsh. Ranges back up (noise threshold -0.04..0.24: mountain >0.3 on 3.5% of samples, was 2%); hills broader and higher (fbm at 3.2, 2 octaves, x0.5, hilliness 0.6-1.6).
- Phase 9 biome identity in groundAt's biome lift (so rivers, which route over shape(), keep their beds; lifted land beside them makes valleys): temperate rolling hills (+0.14 fbm); dry lands (desert 1, savanna 0.55, mediterranean 0.45) rise toward a soft table top (0.42 +-0.12) by a smoothstep mask, so sides are long slopes; desert gorges from |noise| < 0.07, depth 0.75 of height above 0.08, squared profile.
- Seen in the pane: smooth desert hills with a soft gorge, a snow-capped range rising from forest. Not judged: wetland and mediterranean identity (unchanged beyond the tables).

### 319. 2026-12-15 BREATHE Phase 10: vegetation diversity (0.162.0, branch breathe-demo)
- New kinds `willow` (2 variants: short trunk, crown, 22 hanging strands; wetland chance and 68% of temperate/wetland bank trees; ~250 planet-wide) and `baobab` (2 variants: bottle trunk, stubby branches, sparse small crowns; savanna 0.016 + tree*0.02). Both are TREES (spacing, groves, form), default growth layer.
- `Spot.deep`: width along the second axis, so crowns and stones are lopsided (trees 0.8-1.2 independent of width). Grove noise gets a finer octave so wood edges fray. Bush 4 to 6 variants: upright (taller, narrower) and a low yellow-green mat; flowering only variants 2-3.
- Earlier phases already gave groves/clearings, river-lined woods, regional tone, jungle and oak silhouettes. Seen in the pane: willow domes along a temperate stream, instance counts of the new models. Not judged: a baobab close up; whether the willow reads as weeping from the gameplay camera.

### 320. 2026-12-15 BREATHE Phase 11: wildlife, cloud variety (0.163.0, branch breathe-demo)
- Surveyed first: weather (fronts, rain/snow/lightning, rain watering cells, wind), day/night (sun, moon, stars, golden hours), atmosphere shell and volumetric clouds already exist; wildlife did not. New `Wildlife.ts`: pure deterministic paths (makeFlocks/flockAt/birdAt on great circles; herdSites in open savanna/temperate/mediterranean clearings, animalAt grazing circles; fishSites in inland water deeper than 0.09, fishAt circling) plus a Wildlife class with three instanced meshes updated each frame. Birds: 4 flocks of 6-11, V formation, wing flap in the vertex shader, at max(1.5, ground + 0.7) under the camera, hidden at night. Herds: 28 sites, 4-7 box animals, coats per herd, shown when the cover layer's life > 0.55. Fish: 40 spots x 3, dark, under the surface when life > 0.4.
- Clouds: a slow regional noise mixes puff scale and nudges the threshold (scattered small puffs vs fuller banks).
- Seen in the pane: a herd by a meadow river, a V flock at sunset, varied clouds over savanna. Not seen: fish (under water, subtle). Frame cost not measured (~100 groundAt calls a frame for herds and birds).

### 321. 2026-12-15 BREATHE terrain brief, steps 1-2: audit and foundation (0.164.0, branch breathe-demo)
- Owner's terrain brief (foundation, mountains, biome geography, materials, geology, QA), one step at a time. Audit: all land comes from `shape()` in World.ts (warped continents fbm, plains, hilliness field, hills fbm, range mask x ridged/dome, foothills, drainage valleys, polar cap); `groundAt` adds rivers (routed over shape by Rivers.ts), lakes, climate, biome weights and per-biome lifts (dunes, tables, gorges, wetland flats, jungle hills, temperate rolls); BreatheDemo colours vertices from Ground (slope, height, snow line, scree, sandstone); scatter uses Ground, slope and outcrops. One shared data path already: Ground.
- Foundation: a second finer domain warp for regions and hills; a region fbm (3 octaves, 0.9) giving uplands (+0.4 x 0.75-1.25, wide smoothstep edges, flat-ish tops) and basins (down to 0.06 over sea, hills damped 60%); a finer relief octave (fbm 10, 0.035, by hilliness, damped in basins). Land height p25 0.20 to 0.14, p90 0.91 to 0.96.
- Seen in the pane: savanna and a lake valley, no artefacts. The visible change is gentle; the mountains step is next.

### 322. 2026-12-15 BREATHE terrain brief, step 3: mountain ranges (0.165.0, branch breathe-demo)
- Replaced the range mask (blobby noise threshold x ridged/dome styles) with belts: ranges follow the zero line of a warped low-frequency noise (|N(0.85)| + a finer wobble), cut into separate chains by a coverage field; `range` falloff 0.3, `reach` 0.55 for foothills (now x0.5). Massif = range^2 x (ridged 4.4 / dome blend) x peak-height noise + spurs (ridged 6.5), soft-capped with 1-exp(-1.4x); height x2.1. Ridgelines carved after the cap: h += range^2 x (ridged - 0.4) x 0.9.
- First try (narrow belts, x2.5) gave a spike out of a flat desert; the widened version gave smooth blobs until the ridges were carved after the cap. Mountain slope p50 0.30 to 0.17, p99 0.73 to 0.76; land above mountain 0.3 703 to 450 of 20000 samples.
- Seen: a temperate range with twin peaks, a spine and valleys either side; an alpine massif with a rugged summit. Not seen: a desert range, the effect on waterfall count.

### 323. 2026-12-15 BREATHE terrain brief, step 4: biome geography (0.166.0, branch breathe-demo)
- Already there from Phase 9: desert dunes, mesas and gorges; savanna flattening; wetland flats and pools; jungle bumps; temperate rolls; alpine peaks raised. Blending comes from the smooth biome weights. Added in groundAt's lift block: a slow `vary` field (N 1.3) scaling dunes, jungle and temperate hills by plus or minus 50-60%; rainforest hills 0.1 to 0.16 plus winding valleys (|N 5| < 0.14, cut 0.5 x height); savanna knolls (N 13 > 0.42, up to +0.22); alpine plateaus off the peaks (+0.12 to 0.28, rough fbm 5.5).
- Seen: open savanna with a rocky knoll, a rainforest edge. Not seen: alpine plateaus, a dune sea against stony desert. Mountain slope p99 0.76 to 0.82 (the alpine lift on slopes).

### 324. 2026-12-15 BREATHE terrain brief, step 5: materials (0.167.0, branch breathe-demo)
- Already data-driven in buildGround: rock by slope and mountain height, sand at the shore, snow by the local snow line, scree, sandstone in dry lands, biome colours blended by weight, hollow shading. Added: per-vertex `banks` from Ground.bank; wetW = max(bank, wet lowland) darkens bare soil 22% and lerps grass 35% toward deep green; earthW (slope 0.12-0.28, jittered, up to 0.4) lets bare soil show through the grass.
- Seen: a lusher band along a meadow river. Not checked: whether the thin-soil patches read on hills at a distance.

### 325. 2026-12-15 BREATHE terrain brief, step 6: geology (0.168.0, branch breathe-demo)
- outcrop() already weighted slope feet and river banks; its noise patches now scale by roughness (max of slope 0.05-0.18 and mountain 0.02-0.2): patch x (0.25 + 0.6 rough). Outcrop boulder odds +0.3 toward mountains. Flat-grassland samples with outcrop > 0.55: 14% to 0.4%; rough ground unchanged at 41%. Outcrop test extended.
- Erosion not added: the drainage valleys (shape), scree colouring and carved ridges already cover what a cheap pass would give; a real hydraulic or thermal pass would need a height grid separate from the pure groundAt. Seen: stones on a temperate range's flanks and foot, clear meadow below.

### 326. 2026-12-15 BREATHE terrain brief, step 7: testing; FPS counter, animal detail (0.169.0, branch breathe-demo)
- Owner asks: FPS counter top right (BreatheDemo, real time, every 0.5 s); land animals much smaller (scale 2.1 to 0.8); more detailed models from a `model()` helper (pitched boxes and triangles with per-vertex shade): beast 23 parts, bird with body, head, beak, tail and two-part swept wings, fish with fins; birds fade out within 9-12 units of the camera (camera sits about 9 from its focus), so flocks show only beyond the focus point. Checked with a debug camera next to a herd, and a flock seen over the horizon (nearest bird 13.3 from the camera).
- Testing (scratch copies compiled with seeds 11, 23, 57): river network and first groundAt 145-175 ms, groundAt 7-8 us; sea 39-46%; land above mountain 0.3 from 450 (seed 11) to 1216 (seed 23), so range coverage varies a lot by seed; biome shares similar. Seams: height jumps across the x<0 meridian match jumps elsewhere, poles flat (3D noise, no seam).
- Performance in the pane: about 30 ms a frame (30 FPS), 6.1 M triangles and 654 draw calls a frame, JS heap 131 MB, wildlife 0.8 ms. Triangle count is the likely cost (plants and shadows); not optimised here, a Phase 12 item.

### 327. 2026-12-15 BREATHE: loading without pop-in, mid LOD, pointer lock, cursor ring, ray line, mountain shrubs (0.170.0, branch breathe-demo)
- Performance first: the 30 FPS in 326 was the hidden Browser pane throttling; shown, the same view runs at about 10 ms a frame (display cap). Triangles were 80% plants (bushes 682 tris near, oak/birch/blossom 820, flowers 303). Added a `mid` copy per model built with every blob at detail 0 (a module flag LOW in Models.blob; daisy petals 8 to 5), used between MID_DIST 10.5 and nearDist; kept only if under 80% of near's vertices. 3.23 M to 2.93 M triangles in the test view.
- No pop-in: drawLife's horizon margin was 0.15 rad, so plants on peaks beyond the horizon were missing until near; now acos(R/(R+3)) + 0.05. Cells out of view but within reach are built ahead with spare budget (over half of CELL_BUDGET left). farDist: bush and cactus 26 to 36, succulent and broadleaf 26 to 32, rock 22 to 32. Grass and flowers still shrink away by 13 (gradual).
- Mouse: BreatheDemo set `input.lockPointer = true` (it runs as its own page, so main.ts's capture never applied); a click captures, Esc releases. No auto re-capture after Esc (it would trap the player). Cursor ring sprite and ringTexture removed (the glow, rays and dust remain as the cursor's cue). Rays: fade by height above the landing spot (vR - |spot|, 0.15-1.8) and the along-fade 1.5 to 3, so the cone wall fades before a hillside.
- Shrubs on 'rock' surfaces: bush 0.1 and succulent +0.03, by `below` (fading over 0.4 under the local snow line), not in desert. Seen: shrubs up a temperate range's flank, no ray line, 95 FPS. Not seen: pop-in while moving (needs the owner's playtest), the exe's mouse lock.

### 328. 2026-12-15 BREATHE: random worlds, Antarctic poles, bigger biomes (0.171.0, branch breathe-demo)
- WORLD.seed is random per load (1..1e6); `?seed=N` repeats one; node tests keep 11. Poles: polarAt/iceAt replace the flat cap (continent within 0.4 +- noise rad of the pole, plateau and low ridges; sea ice with sloped floe edges to coast + 0.34). Seabed under ice coloured ice, not sand. Climate noise lower frequency (temp 2 to 1.1, rain 2.2 to 1.25 with more contrast) and biome weights squared. Ridge carve 4.4x3 to 3.4x2 octaves, 0.9 to 0.55; desert gorges short, shallow stretches only; mesa edges wider. Waterfall pool swirl removed (mist kept).
- Six seeds: ice 27-35% of land, sea 37-56%, mountain samples 60-324 of 8000 (varies a lot by seed). Seen: a polar coast and sea ice on seeds 11 and 1234 (clouds off). Not seen: the desert canyons and waterfalls after the change.

### 329. 2026-12-15 BREATHE roadmap Phase 2 (water): open-sea swell (0.172.0, branch breathe-demo)
- Phase 0 audit written (Documents/BREATHE_PHASE0_AUDIT.md, no code). Owner chose Phase 2 first.
- Water.ts: SWELL GLSL, three wave trains (88/0, 64/45, 250/-110 waves round / across CLOUDS.windAxis; amplitude 0.02, 0.011, chop 0.0035 normal-only), crest-sharpened, phase warped by noise, amplitude by wind strength (distance from the wind axis) and slow wave-group noise. Whole wave counts round the axis, so no seam. Applied where vOpen = aTide x smoothstep(0.3, 1.5, shore distance): vertex height and fragment slope; crests lighter, whitecaps follow crests. Shore surf now fades 90% (was 65%) beyond 2.5-5 from shore. Lake ripples halved.
- Checked: seed 1234 open sea, same frame with the swell on and off (uniform zeroed); seed 98765 open sea; no console errors; frame time unchanged (about 10 ms, display cap). Not checked: the wind axis's poles (calm by design), storms (swell does not grow with storms yet), the exe.

### 330. 2026-12-15 BREATHE Phase 2 corrections: wave origins, gloss, rivers and mouths (0.172.1, branch breathe-demo)
- Wave origins, causes: (1) ripple() summed 3D plane waves, which on a sphere draw rings round the points where each direction meets it (8 fixed centres); now the slope of drifting value noise (nSlope), no direction. (2) Shore surf's phase is the shore distance, so where that distance peaks mid-sea waves spread outward; surf now only within 0.6-1.1 of the shore, swell (vOpen 0.4-1.0) beyond. (3) Swell's wind field circles CLOUDS.windAxis, still at its poles; swell zero within 30 degrees of them (under the polar ice). Added a fourth train (76/-30).
- Gloss: the sun's raw specular is far above any cap, so caps drew a flat grey plateau; now cap*(1-exp(-spec/cap)) at 0.07 (rivers 0.06), roughness 0.14 to 0.2, Fresnel sky 0.22 to 0.14 and alpha 0.5 to 0.35. Checked by switching lights off: it was the sun, not the cursor light.
- Rivers: inland water darker and more saturated (it matched the grass's brightness and washed out), rivers mix 0.85 of it; streaks long along / thin across the current sliding downstream, crest slope 0.065 to 0.09, alpha 0.72 to 0.85.
- Mouths: groundAt returned early for shape land < 0 without carving rivers, so where that coast sat 0.001-0.006 above sea level each river met a sand bar (seed 11: 13 of 45 sea mouths, 1234: 12 of 29, 98765: 7 of 37). The sea branch now carves the channel to below low tide (-0.035) and carries the river weight into the shallows. Now 0 dry mouths on all three; new test. Data: every channel already drains to the sea, a lake, or the ice edge (3-6 per seed end at the ice).
- Screenshots in Documents/screenshots/phase2-fix (before/after, seeds 11, 1234, 98765). Frame time about 10 ms, draw calls unchanged (water geometry unchanged).

### 331. 2026-12-15 BREATHE water: wavy ocean, river banding, shore surf (0.172.2, branch breathe-demo)
- Owner report: ocean grid-like, rivers show white flashing bands, dark polygon patches in the sea.
- River bands, cause: crests were measured in coordinates projected from the planet's centre onto the per-vertex flow, times speed x ever-growing time; small flow changes became huge phase jumps. Now noise in world space, smeared along the current, carried in two cross-faded 2 s phases. Nested lines at estuaries were shore surf (phase = shore distance) inside channels: surf now only on open coasts (reach under 1.1-1.5, no river). Inland colour switch at level 0.02 was a hard contour: now a fade.
- Ocean: crests bent by two noise scales (bend slope fed to the normal), amplitude 0.02 to 0.028, more crest/trough colour, ripple noise turned off the lattice axes.
- Dark sea patches: not reproduced on seed 1234, not changed. World seed now shown beside FPS to report it.

### 332. 2026-12-15 BREATHE roadmap Phase 6: vegetation distribution (0.173.0, branch breathe-demo)
- grove(): noise 16/48 to 9/30 with a sharper edge (woods and clearings about two units across); trees kept (0.04 + 1.06 wood), less on steep and above h 0.7-1.3. Grass, drygrass, flowers and lowland bushes thinned by a new drift() field, fewer under woods, more on river banks. Thinning uses a position hash, not the cell's random stream, so waterfalls and everything else stay where they were.
- Sampled cells, seeds 11/1234/98765: small plants down about half, trees down 12-18%, shrubs/others down about 13%. Start view triangles 3.59/3.46/3.99 M to 2.56/2.20/2.95 M; frame about 10 ms (display cap). Screenshots in Documents/screenshots/phase6.
- Not done: biome-specific species profiles (unchanged), close look at desert, savanna and wetland.

### 333. 2026-12-15 BREATHE roadmap Phase 4: ground and water colour (0.174.0, branch breathe-demo)
- Colour handling checked: hex colours through THREE.Color, textures tagged sRGB, linear half-float target, ACES and sRGB once in Post. No change needed.
- Ground: per-vertex random palette picks replaced by a seeded noise field; less per-vertex jitter on sand, snow and ice; grass tinted by moisture; tundra snow dusting starts at colder temperatures. Water: aMarsh attribute for brown-olive marsh water; lakes bluer than rivers.
- Seed 11 start view unchanged in cost: 2.56 M tris, 408 calls, 9.9 ms (display cap). Day/sunset/night shots in Documents/screenshots/phase4.
- Open: a faint straight-edged shade on the seed 11 start meadow. It is in the baked ground colours (gone with a flat colour; not shadows, atmosphere, clouds, post or upload). Term not found; also visible before this phase.

### 334. 2026-12-15 BREATHE roadmap Phase 3: terrain, targeted fixes (0.175.0, branch breathe-demo)
- World.ts: warp(), warp2(), beltAt() pulled out of shape(); rangeBias() shifts the range coverage per world so about 7% of land is in a range (bisection over 6000 samples, once). Desert dunes elongated (noise 7/17/7), amplitude 0.085 to 0.14.
- Land with mountain > 0.25 on seeds 11/1234/98765/5/77/4040: was 2.8-12.4%, now 5.7-7.9%. Desert height range over a short walk up about 25%.
- Waterfalls follow the cliffs: seed 11 6 to 4, seed 5 6 to 3; test minimum lowered from 5 to 3 (worlds already ran 0-6).
- Not done: alpine cirques, wetland meanders. Frame time not measured (preview pane throttled).

### 335. 2026-12-15 BREATHE terrain v2 roadmap, full pass (0.176.0, branch breathe-terrain)
- Owner gave the v2 terrain research roadmap and asked for the whole update at once; progress per phase in `Documents/BREATHE_TERRAIN_V2_PROGRESS.md`. Diagnostics: `?view=grey|height|slope` (no plants, clouds or clock; `window.breathe` for the camera).
- World.ts: calm plain vs hill-country provinces; wider, taller ranges with summits, saddles, ridgelines, spurs and broad foothills; plateau escarpments; the random drain valleys replaced by valleys carved from the river network (V, flat-floored, glacial U with cirque-like heads); rocky vs sandy coasts with steep or wide shelves and beach dune ridges; wind-aligned asymmetric dunes (`duneAt`, `WIND_AXIS` now shared with Clouds); caprock mesas; Mediterranean folds; wetland creeks; per-biome blend widths and a broad climate sweep; moorland and alpine meadow variants (`moor`, `meadow` on Ground) with their own plants and colours.
- BreatheDemo: camera ALT 1.9, AHEAD 1.4 (proposal); start picker prefers gentle ground, two fallbacks (seed 5 had none). River flats no longer sandy.
- Seed 11: land p90 height 1.04 to 1.32, max 2.32 to 2.83. Tests 619 pass (new terrain v2 test). Seen: grey and colour views on seeds 5, 11, 1234, 98765. Not seen: moor and meadow colours with life grown, frame numbers, the camera's feel (needs the owner's playtest).

### 336. 2026-12-15 BREATHE river deltas (0.177.0, branch breathe-terrain)
- World.ts `deltaAt(rn)`: wide rivers (half-width 0.16-0.26+) running near sea level, within about 1 unit. Land there flattens to 0.03, cut by winding creeks of open water (noise lines); moisture +0.4 so some turn wetland. Sea near the mouth shoals up to -0.04 (never above low tide).
- About 180-250 delta samples of 40k on seeds 11/1234/98765/5. New test (deltas low, water and flats both). 620 tests pass. Seen: seed 1234 delta in height view. Not seen: in colour with life, playtest.

### 337. 2026-12-15 BREATHE ecotone vegetation (0.178.0, branch breathe-terrain)
- World.ts `ecotone(g)`: edge strength for forest-grass, savanna-desert and rainforest-dry pairs (sqrt of 2 min/sum), plus where life gathers: groves (forest noise), washes (forest noise near its middle: winding lines), valleys (banks, low ground). `chances` scales trees, bush, drygrass, acacia, succulent, jungle, broadleaf, fern, palm by these.
- Edge zones (strength > 0.5): forest-grass about 5-6% of land, savanna-desert 3%, rainforest-dry under 0.5%. New test: trees denser in groves, shrubs denser on washes. 621 tests pass. Not seen in the browser with plants grown; needs playtest.

### 338. 2026-12-16 BREATHE smooth biomes, regional variants, textures, climate effects (0.179.0, branch breathe-terrain)
- Owner showed a crater ring round a desert lake. Cause: biome lifts ran after hydrology. Fix: `biomeRelief()` (and shared `climate()`) now run inside `shape()`, so rivers and lakes form in the final land; ice-edge step faded; rocky coast rise softened.
- Variants on `Ground` (proposals): `volcanic` (shield cones, calderas), `karst` (towers, sinks), `cloud` (high wet jungle), `marsh` (tidal flats and creeks; willow as mangrove stand-in), `foreland` (moraine humps, gravel pools), `oasis`. Own colours and plant mixes in `chances`. Each 0.1-7% of land over seeds 11/1234/98765/4040.
- Texture pass: per-corner `aMat` (dry, wet, cold, snow) and `aVolc` pick Moss002, brown_mud_dry, lichen_rock, farm_soil, rock_boulder_dry detail in `groundGrain`; sand ripples across `WIND_AXIS`; snow glints.
- Effects: Post.ts `uHeat` (shimmer band + warm grade), `uCold` (blue grade + frost edge); `stepClimate` reads the ground under the light every 0.4 s; 48 drifting mist sprites; mist thickens the fog. `?view=plain` for colour without life.
- 622 tests pass (new variants test). Seen: volcano, karst, ice cold, desert heat grade in the browser pane (slow FPS there). Not seen: shimmer motion, mist in play, variants with plants grown. Needs playtest.

### 339. 2026-12-16 Lab: BREATHE grown (0.179.1, branch breathe-terrain)
- Owner asked for a button that completes the planet. Per the lab-only rule it is a lab Jump button (key 6) loading `?stage=breathe&grown`, which calls `LifeField.fill(1)` at start. Seen in browser: progress 1.0, plants everywhere, ending note shown. Tests not re-run (no rule code changed).

### 340. 2026-12-16 BREATHE stuck steering, less ice and sea, commoner variants (0.179.2, branch breathe-terrain)
- Owner: could not move forward. Cause: a pointer above the horizon aimed at the ray's nearest point to the planet (close by), and the lower camera (ALT 1.9) shows more sky. `steerSpot` now aims at the horizon in that heading. Seen: camera turned 0.04 rad in 4 s before, 0.77 after.
- Polar coast 0.4 to 0.27 rad, sea-ice ring narrower, temperature falls 0.98 per |y| (was 1.1), land noise +0.05 (was +0.02). Ice 23% to 12% of the planet, sea about 35% to 32% (seeds 11/1234/98765/4040).
- Karst, volcanic and cloud forest gates wider: each now about 1-12% of land on every seed checked.
- River beds at sea level now stay below low tide on the land side too (a mouth on seed 11 had dried after the land change). 622 tests pass.

### 341. 2026-12-16 BREATHE orbit view after 100% (0.180.0, branch breathe-terrain)
- Owner: at 100% zoom out and hold left click to turn the world, with plants still showing. Once Life Progress reaches the target, zoom goes past `ZOOM.max` to `ORBIT.max` (6): the camera rises (up to 40) and turns to face the planet's middle. In orbit the light is not steered; left-drag turns camDir/camUp (grab feel). Scrolling out at the far end still starts the ending (proposal: kept as the player's chosen moment).
- Plants in orbit: ranges stretch with height (x up to 6), only models with a far mesh, every 3rd at full orbit, no sun shadows; cells made a little faster. Full orbit about 3.3M triangles and 640 calls per frame (ground view about 2.8M).
- Seen in the browser: orbit, drag turning, plants on the land. FPS there unreliable (pane hidden). 622 tests pass. Needs playtest for drag speed and frame rate.

### 342. 2026-12-16 BREATHE visual polish phase 1 (0.181.0, branch breathe-terrain)
- Owner asked for phase 1 of `Documents/BREATHE_VISUAL_POLISH_PLAN.md`. `Mesher` now writes its own normals (faceted by default) plus `aLeaf` and `aStone`; `flatShading` dropped from `lifeMaterial`.
- Foliage (A1-A3): crown clumps, conifer tiers, cones and bushes take normals out from their mass's centre; leaves darker deep inside and underneath; wrap light and a back-light glow for leaves in the shader. Per-plant colour shift already existed (unchanged).
- Rocks (B): new `rock()` shapes per variant (rounded, block, slab, cluster; boulder pair, tor, standing stone), softer normals, faint strata, pebbles round the foot. Shader covers upward faces with the instance colour, set by `stoneCover()` from the ground (snow, ash, lime, sand, moss, lichen).
- Terrain (H): new kind `crag` (cut blocks set deep) on slopes 0.5-0.8, about 400 a planet on world 362119; ground shader rock faces have less photo grain, soft strata and downhill streaks. Mist opacity 0.3 to 0.16.
- 622 tests pass. Seen in browser (dusk, rain): crags and rounded crowns. Not seen: full daylight close-ups of every rock variant; needs the owner's playtest.

### 343. 2026-12-16 BREATHE visual polish phase 2: biome identity (0.182.0, branch breathe-terrain)
- Stronger ground colour keys per biome (`CLIMATE`), desert pebble patches, grass tinted by land. Proposal: boreal is a variant (`Ground.boreal`, the cool edge of temperate woods, about 13-17% of land) rather than a new biome type.
- Plant mixes: desert drops grass for cactus and succulents, savanna more tall grass and acacia, Mediterranean cypress and lavender, temperate more oak and less pine, boreal spruce/fir/birch/moss. Grass 0.8-1.5 size. Reeds only by fresh water, marsh or wetland.
- Air colour per biome as a multiply in the post pass (`Post.tint`), eased over time.
- 623 tests pass. Seen in the browser: desert, savanna, boreal; rainforest, wetland, Mediterranean not looked at. Needs playtest.

### 344. 2026-12-16 BREATHE: stones removed, height-blended ground (0.183.0, branch breathe-terrain)
- Owner: rocks too big, too many, ugly → `scatterCell` skips rock/boulder/crag (`NO_STONES` in World.ts; models kept in Models.ts so they can come back).
- Polish plan phase 3 (C, part): rock, sand and snow no longer baked into vertex colours; their colours and weights go to the shader (`aRock`, `aSand`, `aSurf`) and are laid over the soil with a height blend (`hb()`: weight plus a noise "height" pattern), so edges follow blobs, not triangles. Snow favours flat ground.
- Not done from phase 3: tileable texture sets / triplanar per surface. Settling snow from weather still lerps the vertex colour.
- 623 tests pass. Seen in browser on boreal coast in daylight. Needs playtest.

### 345. 2026-12-16 BREATHE polish phase 3 finished: stylized ground set (0.184.0, branch breathe-terrain)
- Photo ground textures (8 jpgs) replaced by procedural detail in `groundGrain`: grass tufts and bare spots, moss, cracked mud (`crack()`, cell edges), rock with lichen spots and strata, volcanic rock, sand grain and ripples, snow drifts. `GROUND_U` now only `uR`, `uWAxis`; texture loader removed. The jpg files stay in `assets/` (unused by BREATHE now; not deleted).
- Moss and mud use the height blend (`hb`) like rock, sand and snow.
- Weather snow writes into `aSurf.z` (dynamic, `gSurf`, base in `snowBase`) instead of whitening vertex colours.
- Plan C point 1 (8 material weights) kept as the existing 4 `aMat` weights plus 3 surfaces; enough for now.
- 623 tests pass. Seen in browser: boreal coast, desert/savanna in daylight. Mountains and snowfall not looked at. Needs playtest.

### 346. 2026-12-16 BREATHE: subtler ground, dev panel (0.185.0, branch breathe-terrain)
- Owner: textures too strong → ground detail strength halved (`DEV.uTex` 0.5).
- New `src/stages/breathe/Dev.ts`: `DEV` uniforms shared by the ground (`groundGrain`) and water (`waterMaterial`) shaders, and `devPanel()` (Pause/Play, Reset, Copy values; sliders: texture strength, edge softness, rock layers, rock/sand/snow cover, waves, foam, opacity). Shown only with `?dev`, reached from the lab's "BREATHE dev" jump (key 7). Values are not saved.
- Pause freezes the whole step (camera too); drawing goes on so sliders still show.
- Terrain shape (heights, mountains) is not on the panel: it is built once at load; that would need a rebuild.
- 623 tests pass. Panel, a slider and pause checked in the browser. Needs playtest.

### 347. 2026-12-16 BREATHE dev pause key (0.185.1, branch breathe-terrain)
- Dev panel Pause also toggles on the lab pause key (`labPauseKey`, Settings > Keybinds, default `-`), read from the saved settings when the panel opens.
- Mouse-button binds don't work there (the BREATHE page does not set up `mouseKeys`); keyboard keys do. Checked in browser with `-`. 623 tests pass.

### 348. 2026-12-16 BREATHE look tuned by owner (0.185.2, branch breathe-terrain)
- Owner's dev panel values made the defaults in `Dev.ts`: uTex 0.315, uEdge 0.201, uSnow 0.005, uStrata 0.3, uWave 1.995, uFoam 1.4 (rock, sand 0; opacity 1 unchanged).

### 349. 2026-12-16 BREATHE polish phase 4: contact shadows, rim light (0.186.0, branch breathe-terrain)
- Contact shadows (plan D2): one instanced bucket (`blobs`) of flat discs, multiply-blended, no depth write, under trees and shrubs (`BLOB_KINDS`) within 16 of the camera, sized by each model's footprint and growth, fading out at range. ~2000 discs in a grown view, one draw call.
- Rim light on plants (D5) in `lifeMaterial`, following the sun's colour so it goes dark at night.
- Not done from D: screen-space AO (D1; the discs cover most of it, measure before adding), sharper sun shadows (D4; the shadow map is already 2048 over 30 units). Biome grade (D3) was done in phase 2 as the per-biome air tint.
- 623 tests pass. Seen in browser on the boreal coast in daylight (discs checked on/off and in debug colour). Needs playtest, also for frame rate.

### 350. 2026-12-16 BREATHE polish phase 5: dense grass, trunk flare (0.187.0, branch breathe-terrain)
- New `src/stages/breathe/Grass.ts`: instanced tufts (5 bent blades each) scattered on the ground's own triangles within 5 units of the lit place (`scatter()`, pure, hashed per triangle so the same tufts come back). Colour from the live ground colour, none on rock/sand/snow/ice or dry desert, grown by the life field's cover. Remade after moving 0.8 or every 3 s (~1.2 ms for ~9.5k tufts); far tufts shrink into the ground; wind bend in the shader; lit with the ground's normal. Hidden in orbit and `?view`.
- Dev panel: Grass slider (`DEV.uGrass`).
- Model pass (G, small part): broadleaf trunks (`limbs` root) and pine/fir trunks flare at the foot. Clearer outlines per kind and impostor work not done (far copies already share the near colours).
- New test for grass scatter rules. 624 tests pass. Seen in the browser: boreal meadow, desert/savanna edge. Needs playtest and an FPS check in the exe.

### 351. 2026-12-16 BREATHE finer grass (0.187.1, branch breathe-terrain)
- Owner: grass slightly smaller and thinner → tuft height ×0.8, width 0.05→0.04, blade width 0.09→0.065.
- Fix: grass colour now mixes the ground's bare/alive colours by its own life (`GrassGround.bare/alive`), instead of copying the live ground colour, which lags behind (brown grass for the first seconds).
- Owner asked for a huge vegetation model pass; asked which system first (procedural species generator vs CC0 model packs). 624 tests pass. Seen in browser.

### 352. 2026-12-16 BREATHE plant generator and species (0.188.0, branch breathe-terrain)
- Owner chose a plant generator in code (over CC0 packs or Blender) for a big model pass.
- `Shapes.ts`: Mesher and shape helpers moved out of `Models.ts`. `Species.ts` (pure): 112 species, each a role (`kind`), where it grows (biome and ground-variant weights), 2-3 seeded forms, a recipe. `Flora.ts`: generators for broad trees (branching, leaf clusters of single leaves round a core, fruit, weeping strands, vines, buttress roots), conifers (cone, spire, column, umbrella, krummholz, larch; needle sprays), palms (feather, fan, joshua/dragon heads), shrubs (incl. dead and spiky), cacti (ribbed saguaro, organ, barrel, pads, cholla), rosettes, fronds (fern, cycad, banana, broad, horsetail), flowers (7 styles), tufts (grass, tussock, reed, cattail, papyrus, bamboo, pampas), cushions (moss, lichen, mushrooms, heather, lavender). Middle and far copies lighter.
- `scatterCell` picks the species by `placeOf(g)` (`chooseVariant`); flowers by patch noise. Old per-kind generators removed; lily, coral, stones stay in `Models.ts`.
- 291 models, ~1000 triangles per near tree, built in ~0.4 s. ~56-100 FPS in the browser with the pane visible.
- New species test; autumn-oak test replaced. Seen in browser: boreal, desert, savanna, rainforest, a temperate/rainforest edge, close-ups. Needs playtest (look, FPS in the exe).

### 353. 2026-12-16 BREATHE terrain v3 phase 1: landform cells (0.189.0, branch breathe-terrain)
- Owner: past terrain passes stayed too smooth; wants cliffs, real dunes, distinct biome shapes, bigger biomes. Plan in `Documents/BREATHE_TERRAIN_V3_PLAN.md` (5 phases).
- `World.ts`: 40 landform cells (jittered Fibonacci sphere, warped borders, blend band 0.035). Each cell has one climate (temp, rain) and a `Landform` (dunes, mesa, canyon, alpine, rolling, karst, volcanic, wetland, plains, folded) from `landformOf`. `climate()` uses the cell's climate (10% local latitude kept), so biomes fill their cell with short edges.
- `Ground.form`; `cellAt`, `formShare` exported. Desert relief gated by cell (dune sea vs mesa vs canyon); karst comes from karst cells.
- Seed 11: land forms rolling 30%, alpine 16, plains 16, mesa 12, folded 8, canyon 7, volcanic 5, dunes 3, karst 3; wetland biome only 1% (watch).
- Browser (pane at 1-2 FPS): desert cell is solid desert. Heights unchanged (phase 2). Needs playtest.

### 354. 2026-12-16 BREATHE terrain v3 phase 2: landform heights (0.190.0, branch breathe-terrain)
- `World.ts`: `formHeight` per landform, applied after `biomeRelief` in `shape()` (so rivers route over it): mesa (sharp risers at 3 noise thresholds, talus skirt), canyon (plateau 1.15 cut by gorges, `steps()` terraced walls, side gorges), dunes (`sharpDune`: straight windward, steep lee, plus draa), alpine (ridged^1.6 x4.6 in massifs), volcanic (one cone at the cell centre, caldera, lava benches), karst towers, plains kopjes, folded ridges, rolling hills.
- Blended only over the cell edge band; rough forms meet the sea in cliffs (`STEEP_COAST`). Old dune/mesa/gorge/karst/folded code removed from `biomeRelief`. Cold cells (temp < 0.3) are alpine. Height cooling 0.07 (0.17 in alpine) so mesa tops stay desert.
- Waterfall chance 0.025 -> 0.006, spacing 2.6 -> 4 (cliffs are everywhere now). Height test bound 4 -> 7.
- Seed 11: canyon 22% steep ground, alpine 37%, mesa 5%. Browser: mesas, alpine peaks, a tropical cliff coast read clearly; dunes subtle; camera clips into tall peaks (phase 4). 626 tests pass.

### 355. 2026-12-16 BREATHE terrain v3 phase 3: sharp rock (0.191.0, branch breathe-terrain)
- Ground shader (`groundGrain`): on steep faces the normal blends to the triangle's own face normal (`dFdx/dFdy` of the view position, by `gFlat` from 0.8 to 0.55), so cliffs shade as crisp facets while hills stay smooth. No mesh change.
- Cliff strata: thick pale beds with thin dark partings every ~0.15 units of height (`lay`, `bed`), fine layering, a colour shift between beds, scaled by steepness and `uStrata`.
- Rock colour (`buildGround`): redder in desert, pale limestone in karst.
- Browser: mesa walls and alpine faces read as faceted layered rock. Talus band at cliff feet not done. Needs playtest (look at night, shimmer far away).

### 356. 2026-12-16 BREATHE terrain v3 phase 4: low flight (0.192.0, branch breathe-terrain)
- `placeCamera`: `LOW = { alt 0.75, back 2.4, clear 0.3 }` (proposal). Height and set-back ease from low (zoom min) to the old high view (zoom max). Camera height = ground under and beside it (5 samples) + alt, raised so the line to the view's middle clears the ground (3 samples, capped +3); rises fast, sinks slowly, never under ground + 0.25. Looks at the ground height at the view's middle. `camGround`/`camLift`/`CLEAR` removed.
- Fog no closer than the old view's (near 7.8, far 18).
- Browser: mesa and karst views low and immersive; at an alpine face the camera stays outside and looks up at the wall. Steering unchanged. Needs playtest (feel, motion sickness, ridges blocking the light).

### 357. 2026-12-16 BREATHE terrain v3 fixes after playtest (0.193.0, branch breathe-terrain)
- Owner: liked the mountain shapes but far too many; wants a bigger world; dislikes rock layering; camera buggy; skinny spikes and wild elevation changes.
- World radius 18 -> 22, ground DETAIL 200 -> 244 (edges stay ~0.1 units; about 1.2M triangles).
- Fewer mountains: alpine cells only below temp 0.2 (was 0.3), alpine massif can fall to 0 (lowland between), RANGE_SHARE 0.07 -> 0.045. Seed 11: 6.8% of land above 1.5.
- Spikes: alpine peaks soft-capped (`4 * (1 - exp(-1.4 r^1.6))`, 3 octaves), volcano a broad cone with a wide crater, karst towers and kopjes wider and capped. Land heights blend over `HEIGHT_EDGE` 0.16 (climate still 0.035), same-form neighbours don't blend. Spike check (point 0.25 above its 0.1-unit ring): 0 of 11k land samples.
- Rock beds and old strata removed (shader and CPU banding); "Rock layers" slider removed.
- Camera: look height smoothed, rise rate 6 -> 3, sink 1.2 -> 0.8, the ground floor eased instead of snapped.
- 625 tests pass. Not seen: FPS with the bigger mesh, camera feel.

### 358. 2026-12-16 BREATHE terrain v3 phase 5: finer mesh (0.194.0, branch breathe-terrain)
- Profiled `groundAt`: ~40% Perlin noise, 11% `cellAt` (`Math.hypot`). `Noise.at` now uses a gradient table (`GT`, the same values as `grad()`, which is linear) and inlined lerps; `cellAt` compares squared distances. groundAt ~4.5x faster (ground build at DETAIL 244: 8.0 s -> 1.8 s in node); same world (spike/height stats identical).
- Ground DETAIL 244 -> 300: edges ~0.08 units, 1.8M triangles, ground build ~2.7 s. Browser with the pane shown: 100 FPS (cap) in mesa country.
- Quadtree LOD (plan B) not needed for now.
- Not seen: FPS in the exe on the owner's machine, memory.

### 359. 2026-12-16 BREATHE ground LOD, bigger planet, no button boost, no ending (0.195.0, branch breathe-terrain)
- LOD (`Detail.ts`, proposal; a near patch, not a full quadtree): coarse triangles with a corner within 6.5 units of the view's middle are split 3x3; new corners take `groundAt` heights, rim points stay on the coarse edges (no cracks); colour, life, rock, sand, snow blended from the coarse corners (colour and snow refreshed 20k corners a frame). Built in slices (5 ms a frame), rebuilt after 1.6 units of travel. Coarse ground and its shadow discard inside the patch (`uPatchC`, `uPatchCos`); the patch draws with polygon offset. Off in orbit. ~90k corners, ~187k triangles; 100 FPS in the browser with the pane shown.
- World radius 22 -> 26; coarse DETAIL 300 -> 260 (edges ~0.11, fine ~0.037).
- Left button: the held boost is now always on (`ECO.boost` power, held look `k = 1`); button does nothing except drag in orbit.
- Ending removed (owner): scroll out to orbit, drag, scroll back in; ending card/rise code deleted. NOTE: conflicts with CORE "each stage ends on a player-chosen moment, then an outward zoom"; owner's call, to revisit.
- New test: patch splits evenly, finite, blended looks, no overlapping edges. 626 tests pass. Not checked: seams at the patch rim up close, popping on rebuild, exe FPS.

### 360. 2026-12-16 BREATHE sharp close ground, grass LOD, falling light (0.196.0, branch breathe-terrain)
- "Blurry up close" was mostly Post's miniature (tilt) blur on the screen's bottom: now `post.tilt = 0.3 * orbit` (off in low flight). Plus a fine grain (`fb(P*70)`) on ground within ~7 units.
- Fine patch reach 6.5 -> 9 (~400k triangles near the view); still 100 FPS in the browser.
- Grass LOD: full density to 5 units, then thins as (5/d)^2.5 and grows up to 2.2x out to 15 (into fog). Per-tuft `aKeep` hash fades each tuft by distance in the shader, so no popping between remakes; cap 130k.
- Light: shaft dimmer; new `lightFall` points (700, GPU-animated) falling and swirling down it. Shaft and sparks fade above `rayFloor` = highest ground under the shaft's foot (12 groundAt samples), fixing the line on slopes.
- Not checked: exe FPS, sparks at night, the line fix on a steep slope up close.

### 361. 2026-12-16 BREATHE light redone, orbit wobble fixed (0.196.1, branch breathe-terrain)
- Removed shaft, ghost shafts, halo sprite, old motes and `lightFall` (owner: still glitchy). New `stepSparks`: up to 1500 world-space sparks, each born 2.8 units above the lit place, falling radially into a narrowing funnel (radius 0.45), brighter as it lands. Moving the cursor only changes where new ones are born.
- Orbit wobble cause: camera "up" was `camDir`, parallel to the view when looking straight down. Now blends to `camUp` with orbit; ground-following height fades out in orbit; near plane 0.1 -> 6 with orbit against flicker.
- Checked in the browser: sparks visible, orbit view and drag clean, no console errors. Not checked: motion over time by eye, sparks over thick forest (hidden by leaves near the ground) or snow (faint).

### 362. 2026-12-16 BREATHE sparks subtle and spiralling (0.196.2)
- Owner: smaller, subtler, spiral. Size 0.09 -> 0.032, spawn 650 -> 260 a second, dimmer; offset turns 2.5 times round the fall line. Not checked by eye; needs playtest.

### 363. 2026-12-16 BREATHE world generation plan, step 1: look and air (0.197.0)
- Plan from the owner's idea sheet: 1 look and air, 2 water, 3 land detail, 4 life ripples (light shafts left out).
- Fog chunk patched (`layeredHaze`): mid distance turns blue before fading to haze. Cloud shadow 0.42 -> 0.59. Gusts (`GUST_GLSL`, Clouds.ts) push plants and grass along the wind, more on high ground; grass flashes paler.
- Checked: compiles, no console errors, 100 FPS. Not checked by eye: wind and shadows in motion, exe.

### 364. 2026-12-16 BREATHE world generation plan, step 2: water (0.198.0)
- Braided reaches: gentle, grown, wide rivers widen (up to 2.1x) and shallow, with noise sand bars (main thread stays open). Damp sand rim along rivers and lakes. Ground under carved valley walls is moister. Waterfall mist puffs 22 -> 40, bigger.
- Changes rivers in existing seeds. 626 tests pass; braid seen in the browser. Not checked: waterfalls and banks up close, exe FPS.

### 365. 2026-12-16 BREATHE world generation plan, step 3: land detail (0.199.0)
- Shader wind ripples (snow, dry ground, within ~18 units). Talus colouring and rock texture where land stands higher within two corners. Stubby buttes on mesa floors; sharp crest step on alpine ridges (not a true overhang: the ground is a height field).
- 626 tests pass, no console errors. Not checked by eye: ripples and snow crests up close, exe FPS. Next: step 4, life ripples.

### 366. 2026-12-16 BREATHE step 4 life ripples, continents, bigger world (0.200.0)
- Radius 26 -> 32.5, DETAIL 260 -> 300, orbit lift 52. `land` is now 6 seeded continent blobs plus coast noise (land ~49%; seed 11 still has some continents joined).
- `WAVE` ripples (Ecology.ts): every 3.5 s a ring of extra ground cover runs 7 units from the lit place; faint ring in the ground shader; flowers sprout earliest.
- 627 tests pass. Not checked: ripple look in play, load time and FPS in exe, progress pace on the bigger world.

### 367. 2026-12-16 BREATHE monoliths, pause menu (0.201.0)
- `Monolith.ts`: 5 sites by farthest-point sampling on dry open land; lock within 1.8 units (released by moving the pointer 130 px while not holding); hold 2.2 s to wake; `LifeField.bloom` grows everything within 12 units over 2.5 s with a bright ring. Each wakes once.
- Esc: pause menu (resume, quit to title) instead of leaving at once. Committed on breathe-terrain at the owner's request.
- 628 tests pass; wake and menu checked in the browser (one stone 2% -> 9%). Not checked: finding the stones in real play, mouse feel of the lock, exe.

### 368. 2026-12-16 BREATHE in the title menu, new stones, pause menu (0.202.0)
- Title: Breathe column open (reloads into `?stage=breathe`). Orbit no longer needs the 88% target.
- Pause uses the game's `Menu` on a 2D canvas over the planet (Resume, Settings, Restart same seed, Main menu, Quit in the exe); Esc/pause key, also on losing mouse capture. Mouse sensitivity and resolution apply; volume has nothing to act on yet (no audio).
- Monoliths rebuilt (plinth, chipped mossy slab, glyphs, stone ring, floating crystal and shards).
- 628 tests pass. Not checked: Restart, Settings and Main menu clicks, Esc with the mouse captured, exe.
