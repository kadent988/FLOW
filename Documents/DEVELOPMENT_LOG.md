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
