# FLOW: development log (live)

Keep under ~60 lines. New entries: 3-5 lines at the bottom. At the end of a phase move entries to `_archive/DEVELOPMENT_LOG_HISTORY.md` (entries 1-169 are there). What is not built yet: `FUTURE_PLANS.md`.

## Status
- Version 0.80.0 on branch `gameplay-update-2` (`package.json`). Committed up to 0.79.0 (d16776f); 0.80.0 is not committed.
- Tests: 565 pass. ORIGIN is feature-complete with no ending and no full playtest. HUNT built, untouched since 2026-12-02. ALONE prototype built. BREATHE, CIVILIZATION, EXPANSION not in `main`.
- Gameplay update (owner 2026-12-08), built: Antibody and its pairs, support-pair abilities, enemy states, hyper looks, mass thresholds, big-main rules, main look from hypers. Left: `FUTURE_PLANS.md` section 7.

## Decisions in force
Design is in `design/`; process rules in `CLAUDE.md`; mass rules in `MASS_AND_GROWTH.md`.
- Handling: `smooth`, top speed 1060 (owner); values in `src/core/handling/SmoothMotion.ts`. Big main cell slows up to 25%.
- ORIGIN numbers are proposals in `OriginConfig.ts` (pacing: fewer, slower enemies since 0.47.0; mass cap 10,000).
- Style setting: Normal, Background (default), Cyanotype; the ORIGIN intro is printed in every look and ends in black.

## Not verified by anyone
Feel, sound and look at full size; most hyper abilities and finals live; FLOW.exe for recent versions; ALONE's song; Electron start time. Playtest list: `FUTURE_PLANS.md` section 8.

## Known issues
See `FUTURE_PLANS.md` section 9 (dead code, branches, slow PCs, tuning sliders).

## Entries
### 170. 2026-12-09 documentation consolidation (docs only)
- Entries 125-169 moved to the history; `ORIGIN_ROADMAP.md`, `design/MENU_COVERS.md` and the old long `MASS_AND_GROWTH.md` archived; `FUTURE_PLANS.md` (owner's plan merged with the open items) added; `MASS_AND_GROWTH.md` rewritten short.
- 0.55.0 / 0.55.1 (Growing big, centred studio mark, intro to black, each hyper half of the main look) were logged as entry 169; see the history.

### 171. 2026-12-09 update 1 audit (docs only)
- Started `FUTURE_PLANS.md` section 1 with a read-only audit: `design/UPDATE1_AUDIT.md`. No code, no version change.
- Found: 16 of 17 hyper ability events share one generic ring (only quills has its own effect); ten support-pair hypers have no hand-built parts; continuous abilities give no signal; Pandemic/Blight forms and colours look swapped in `OriginStage` (unverified on screen).
- Update 1 paused by the owner; plan reordered in `FUTURE_PLANS.md` section 1 (gameplay update 2, music, meta progress, animation/look/ability, gameplay update 3: bosses).

### 204. 2026-12-09 three.js demo: finer succulent, sculpted soil, sharper pots; canvas tree removed (0.75.0)
- Owner: remove the canvas tree; higher quality; soil not flat; pots pixelated. Brief: thinner, delicate, asymmetric leaves; less symmetrical silhouettes with negative space; distinct growth patterns; less plastic; organic soil with stones and moss; better terracotta.
- Removed `src/meta/TreeDemo.ts`, `Tree.ts`, `TreeFoliage.ts`, `tests/tree.test.mjs` (only the canvas tree used them); lab box is now "The plant" / "Open the plant".
- Rules (`Rosette.ts`): forms rosette / star / tower (`FORM_SHAPES`, proposals), `succulentStem` (tower stem lengthens and bends), per-leaf point, cup, wave, larger variation, lopsided lean. New test.
- Leaf mesh: thin lens section (thin margin, shallow top channel, keel below), narrower base; shader adds pointed tips, cupping, edge wave. Material: matte (roughness 0.62, low specular, almost no clearcoat), paler midrib, lengthwise streaks. Tower stem drawn as a tapered tube (tan base, green top).
- Soil: polar height field (mounds, crumbs, rise at the wall and the plant base), damp/dry shading, 1024 texture with soft grit, clods and bark, 27 lumpy half-buried stones, olive moss cushions, 700 crumbs and perlite. Textures cached.
- Pots: soft dots (`softDot`) replace hard per-pixel speckles; 1536x768 maps; painted once per pot and cached (first paint ~1.6 s in the pane, revisit instant). `wrapNoise` now 3D noise with a corrected height scale (fixed diagonal and dashed streaks; stems' bark changes a little). Softer terracotta colours, patchy bloom, damp foot band.
- Seen in the browser: rosette, star, tower, soil close up, terracotta close up, fig; no errors. Frame rate still not measured.

### 203. 2026-12-09 three.js demo: a miniature succulent, post-processing (0.74.0)
- Owner brief: small, delicate, stylised botanical plants like Viridi; start with one fully developed miniature succulent (geometry, materials, light), then growth, then post-processing; each effect adjustable to compare. Other archetypes (branching, fern, flowering) are NOT built yet: next.
- Rules (`Rosette.ts`, pure, tested): leaves one at a time at the golden angle; each lengthens with its opening (a small bud at the heart), widens, uncurls, leans out; later leaves bigger; oldest three dry. `settle` (spring, small overshoot) and `leanTowards` (plant leans to the window over ~14 s). Record: `plant: 'succulent'`, `rosette` settings, `succulentPalette`.
- Look (`SucculentLook3D.ts`): one closed fleshy leaf mesh (rounded tip, narrow base, flattish top, keel below) instanced; the shader sizes, bends, twists and skews each leaf. Colour gradient base to body, tip and edge blush, paler underside, mottling, roughness variation, powder (sheen), wrap light and backlight through thin parts, occlusion under newer leaves. Six palettes.
- Post (`PostFX3D.ts`, no new dependency): half-float scene target with depth; half-size blur for depth of field, quarter-size bloom of light above white; final pass with haze, tone mapping, grading, vignette, grain. Sliders per effect, a switch, Default look; saved under `flow.tree3d.fx`.
- Fixed a false ring on the floor (shadow camera depth 0.5..500 too coarse; now 1.5..8). Framing counts the pot's width. First visit opens on the succulent in the pale pan.
- Seen in the browser: Lola, Ruby, Elegans grown and half grown, post on/off. Frame rate not measured (pane throttled). The thin dark line at leaf edges is the crisp edge of the leaf section: owner to judge.

### 202. 2026-12-09 three.js demo: plants, pots, studio light (0.73.0)
- Owner (with a fiddle-leaf fig and a dieffenbachia picture): the bark looks hollow, see-through; add different plants; a simpler background; much better lighting; more detailed leaves; much better pots with depth, texture, different materials and variants.
- Bug: stem tubes were wound inside out (faces pointed in), so the far inner wall showed. Fixed in `TreeDemo3D` rebuild.
- Rules: `TreeSettings.plant` (`tree`, `fiddle`, `rubber`, `cane`; saves default to tree). `TreeBranches` forms per plant (cane: several stems from the soil, no branches; fig and rubber: one stem, a few late branches). `TreeLeaves` `LEAF_FORMS` per plant (spacing, size, tilt, life, where leaves start). New test in `tree3.test.mjs`.
- Look (`TreeLook3D`): a blade per kind (fiddle, oval, variegated, lance; stalk, wavy margin) and a 512x1024 leaf colour + relief map per kind (veins at three scales, quilting, variegation); stems bark / smooth / cane; tree crown lighting kept, big leaves lit leaf by leaf (`uCrown`, `uCurl` uniforms) with paler undersides. Studio: a cove room all round, soft window key light with floor shadows, contact shadow, environment with softboxes, Neutral tone mapping. Backdrop prints, fibres and edge removed.
- Pots (new `TreePots3D.ts`): 22 pots in 8 families (Terracotta, Concrete, Glazed, Painted, Stone, Metal, Woven, Wood), lathe with a rounded rim of real thickness, colour + relief + glaze/roughness/metal maps in one pass, inner wall darkening, unglazed feet. Panel: plant buttons, pot family then variant.
- Seen in the browser: each plant grown, fig seedling, five pot families; no errors. Frame rate not measured. Look needs the owner.

### 201. 2026-12-09 three.js tree: fuller crown, stylised lighting (0.72.0)
- Owner: the tree looks hollow; another big visual upgrade: proper lighting, a little more stylised like Viridi, a very subtly cyanotype background, prettier colours, more quality texture everywhere.
- Hollow because depths 0-2 shed every leaf and each leaf was lit by its own random facing. `TreeLeaves`: depth 2 keeps its leaves, closer nodes, bigger leaves, tufts of 5.
- `TreeLook3D`: crown lighting (per-leaf instance attribute with the crown's outward direction and depth; leaf normals bent 72% towards it, both faces lit alike), occlusion that darkens and cools the inside (leaves and wood), leaf-tinted rim, translucency; an environment from a painted sky (PMREM); Neutral tone mapping; sun, cool fill, rim. Textures: bark colour and relief (furrows, fibre, lichen), veined leaf, crumbly soil, pots 1024 wide with throwing rings, speckle and mottle, clearcoat glazes (Celadon, Cobalt, Ink), new pot details. Six palettes (Jade new). Backdrop painted per screen size: misty wash with faint brushed edge, exposure strokes, fibres, grain and very faint pressed plants (the 2D demo's print shapes exported). CSS vignette.
- Seen in the browser (grown Round, Weeping, sapling; Cream, Terracotta, Celadon; Spring, Summer, Willow); no errors. Frame rate and the look need the owner.

### 200. 2026-12-09 three.js tree rebuilt (0.71.0)
- Owner: the same visual update for the three.js tree, plus a brief (procedural trunk and branches from branches, growth from one progress value, buds that unfold into 3D leaves, wind, instancing, custom shaders, save and restore, controls for speed, branching, shape, leaf density) and two references (a cream Viridi-like pot with a band of crosses in teal mist; a willow sapling).
- Rules rewritten in `src/meta/tree/` (pure): `TreeGrowth` (runs to points to progress, and back), `TreeBranches` (the whole tree laid out once from seed, density and shape: curved limbs, children born after the parent's tip passes, extend with ease-out, thicken until the end; four shapes; cap 1100 limbs), `TreeLeaves` (nodes along limbs: bud, unfold, grow; leaves on depths 0-2 yellow and fall; growing tips always carry young leaves; tufts; catkins from finds), `TreeRecord` (save text with validation, localStorage `flow.tree3d.v1`). `tests/tree3.test.mjs` rewritten (9 tests).
- Look in new `TreeLook3D.ts`: wind and leaf unfold/flutter through `onBeforeCompile` on standard and depth materials, leaf translucency glow, bark and leaf textures, 9 lathe pots with painted (and bumped) patterns, soil with pebbles and moss, a misty fbm sky dome. `TreeDemo3D.ts` rebuilt: floating pot, soft shadows, mist and dust, falling leaves, auto-framing, the panel.
- Tuned in the browser: thinner saplings, framing, translucent leaves, a weeping shape that weeps. Proposals: all numbers, shapes, pots and colours.
- Seen in the browser (sapling, 40%, grown in three shapes, three pots, save/restore after reload); no errors. Frame rate not measured (pane throttled). Look needs the owner.

### 199. 2026-12-09 2D tree visual update (0.70.0)
- Owner: a massive visual update for the 2D canvas tree; leaf systems with leaves on the sapling; texture, polish, detail; a much better, slightly cyanotype background; better and more varied pots.
- `src/meta/TreeFoliage.ts` (pure): buds (a pair on every growing tip), shoots (nodes along young limbs as they pass, falling as the wood ages except on the outer depths), crown (twig clusters). Test in `tree.test.mjs`. `Tree.ts`: fuller crown (depth 7, wider spread, shorter trunk); saplings thinner.
- `TreeDemo.ts` redrawn: cached cyanotype backdrop (Prussian blue brushed on paper with a noisy soft edge, exposure streaks, light pool, faint fern, leaf and seed-head prints, fibres, grain; vignette). Bark lit across its width with grain lines; roots; leaves two-tone with midrib and side veins, flutter; pots as 72-sided lathes lit with shine and edge light, each with its own surface (mottled terracotta, speckled stone, crackled celadon, cobalt bands and wave, ink glaze with rust drips, woven basket, bronze with verdigris, mossy bowl); inner wall, soil, pebbles and moss; floor shadows; falling leaves that settle; dust motes. Five leaf colours; Print style maps everything to cyanotype.
- Seen in the browser (sapling, full, Print, three pots); no errors. Look needs the owner.

### 198. 2026-12-09 tree demo 2: three.js and three growth systems (0.69.0)
- Owner: another tree demo with three.js (new dependency, owner asked: `three` 0.187, `@types/three` dev); many more runs to grow fully; separate systems for tree growth, branches and leaves that work differently; leaves even on a sapling.
- `src/meta/tree/`: `TreeGrowth` (continuous: points per run, +finish, +boss; maturity = (points/300)^0.55, about 200 runs; trunk height and girth, girth lags; seeded S-bend kept as it grows). `TreeBranches` (discrete buds set at the bud line as the trunk rises, fixed at their height; a boss adds a strong bud; each branch grows by its own age to a cone-shaped length, twigs at fixed ages; low branches shed after 30% maturity). `TreeLeaves` (budget from runs and finds, base 14 so a seedling is in leaf, shared over the leader, the young stem and every tip by size up to each tip's hold; each leaf seeded by tip and number so it stays put). `TreeRecord` ties them (`addRun`, `treeAt`). Tests `tree3.test.mjs` (6).
- `TreeDemo3D` (three.js, lazy-loaded from the lab): lathe pots, tapered wood in one geometry, instanced leaves, sun with shadows, drag/wheel camera, simulated runs. Library served from `node_modules/three/build/three.module.js` + `three.core.js` (import map, serve allow-list, both exe builds).
- Seen in the browser at 0, 10, 60 and 200 runs, no errors. Open: the pot looks small under a grown tree; leaves are simple shapes.

### 197. 2026-12-09 meta progress update starts: tree demo (0.68.0)
- Owner: start the progress update with a demo of the tree; 3D with no library for now (maybe another demo later); open it from the lab.
- `src/meta/Tree.ts` (pure): `buildTree(seed)` gives a seeded 3D tree (two trunk segments and a side shoot, then a crown that forks in two or three, turned by the golden angle); every branch and leaf has a growth time so `grownBranch`/`leafOpen` show it at any growth 0..1, in even layers. `tests/tree.test.mjs` (3).
- `src/meta/TreeDemo.ts`: full-screen overlay, perspective projection on Canvas 2D, painter-sorted tapered limbs and leaves, faceted lit pot, floor shadow, sway. Drag turns (with momentum, then a slow idle turn), wheel zooms, Esc closes. Controls: growth slider, Grow from seed, One run, pots (Clay, Stone, Glaze), leaves (Spring, Autumn, Blossom), New tree. Lab Tools: "The tree" box.
- Seen in the browser (screenshots, no errors). Look and feel need the owner. Not decided: what grows it, the menu tab, saving.

### 196. 2026-12-09 song names, holos, warmer leads (0.67.0)
- Owner: Glowtide melody less sharp and warmer; Hush piano warmer; Glowtide to the Bulwark, the Rampart to the Mire; name all nine, three of them holos with a bracketed name.
- New `warm` lead (triangle through a 1300 Hz lowpass, eased attack, a sine an octave below) for Glowtide. Piano: FM index 1.2 to 0.55, third partial dropped, a filtered triangle body.
- `BOSS_SONGS`: toxic mire, bloom, rampart; shielded bulwark, glowtide, summit; shadow umbra, hush, lantern. `SONG_TITLES`: Sludgeworks, Acid Bloom, Iron Bog (March), Stronghold, Glowtide, Summit (Heights), Umbra, The Hush, Lantern (Wanderer). `HOLOS` = rampart, summit, lantern (one per boss). Names and the holo picks are proposals except Summit (Heights), the owner example. Tests 548. Not listened to.

### 195. 2026-12-09 music dissector, song tuning, holos removed (0.66.0)
- Owner: dissect songs in the lab; Glowtide softer melody, crunchier drums, fill with more impact; Lantern replace the spacey fill; Hush melody on piano, softer drums; remove the holos.
- Lab Music box: By group / Stage 0-5 (uses `layerOverride`), part toggles (`AudioManager.mutedParts`, checked in `PocketMusic.play`), Solo melody, Drums only, All parts.
- New song options `crunch` (tanh drive on the drum bus, noise grit on kick and clap) and `drumLevel`; new `piano` lead (FM struck string with octave and third harmonic). Glowtide: lead 0.5, crunch 0.6, fill with kick and clap under the toms and a crash on bar 1. Lantern: perc ratio 1 (woody), new block pattern, dry tom fill. Hush: piano, drums 0.55.
- Holos removed (songs, lab row, test). Tests 547; the three play in the lab with no errors. Not listened to.

### 194. 2026-12-09 music update, step 4: third songs and bolder holos (0.65.0)
- Owner: holos not different enough; three more songs, one per boss, super catchy like the Bulwark and the Umbra but adventurous. Holos now keep only the melody and pad (plus tempo, key, chords and every sound) and rewrite drums, bass and arpeggio (Mire holo: straight pulse, rolling off-beat bass, fast arpeggio; Bulwark holo: broken beat, syncopated bass, running 16ths; Umbra holo: steady ride, 8th-note bass). This loosens the round 2 rule (only drums) to fix "not different enough"; owner to confirm.
- New: Glowtide (toxic, A minor to C/G, 98 bpm), Summit (shielded, D mixolydian, 88 bpm, walking bass), Lantern (shadow, B dorian, swung 100 bpm, bell). Each has a two-bar hook that returns in bar 5. `BOSS_SONGS` now three per boss; `songVariant` rolls 0-2. Tests 547. Not listened to; names proposals.

### 193. 2026-12-09 holos redone (0.64.1)
- Owner: holos are variations of the same song: same core melody, different drums, same tempo, tonally the same, very close to the originals. `holo(original, name, drums)` takes the original and replaces only its drum voices (kick, snare, clap, rim, hat, open hat, tom, tonal perc). New drum patterns per holo (Mire: off-beat kick in odd bars, paired ticks, answering clanks, rising bubble threes; Bulwark: busier kick, snare with a ghost note instead of the clap, 8th hats; Umbra: late answering kick, rim on four with a ghost, paired hats, falling perc). The Umbra holo keeps the Umbra echo on perc. Test: every setting and every non-drum hit equal to the original, drums differ. Not listened to.

### 192. 2026-12-09 music update, step 3: holos (0.64.0)
- Owner: three more songs remixing the original three melodies, called holos. `PocketSongs`: `HOLO_SONGS`, `mireHolo` (118 bpm, metal kit, melody on a bell an octave up, rolling 16th bass), `bulwarkHolo` (108 bpm shuffle, toy piano), `umbraHolo` (124 bpm broken beat, soft synth lead). Each reuses its original's melody line and chords. Titles "The Mire (Holo)" etc. The lab Music box has a holo row.
- Open (owner): where holos play in a run. Now lab only; not boss songs, not boss-fight songs. Test: holos keep melody and chords, differ in tempo and lead sound, pass the layer and range rules. Not listened to.

### 191. 2026-12-09 music update, step 2: a second song per boss (0.63.0)
- Owner: make the three other songs, name them all, selectable in the lab. New in `PocketSongs`: Acid Bloom (toxic; 104 bpm, F# minor, 8th-note bass, nervous melody), The Rampart (shielded; 76 bpm march, C minor, walking bass, tom fills), The Hush (shadow; 70 bpm, heavy swing, A minor with a dark Bb, heartbeat kick, bell with long echo). `BOSS_SONGS` pairs them; `songForBoss(boss, variant)`; `OriginSim.songVariant` is rolled with the boss at each reset (same seeded roll, boss pick unchanged). The lab picker lists all six by name (it already listed `SONGS`). Names are proposals.
- Tests: 545 (both variants come up; every song named; the layer and range checks cover the new songs). All three play in the lab with no errors; not listened to. Next: three boss-fight songs.

### 190. 2026-12-09 the Mire, round 2 (0.62.1)
- Owner: more melody, slightly less murky, a little more industrial. Melody 15 to 34 notes over 8 bars, plus `MIRE_ANSWER` (a pluck answering in the gaps). Less murky: pad cutoff 450 to 750, bass cutoff 220 to 300, wobble Q 9 to 5 and depth 1.3 to 0.9, sick lead filter 1500 to 2200, the marsh hiss is a piston hiss again. Industrial: full hat hits are clockwork ticks with drips between, a `rim` clank pattern (metal FM), the clap is the metal slam with a little wet slap under it. Not listened to; owner listen needed.

### 189. 2026-12-09 music update, step 1: the Mire redone (0.62.0)
- Owner picked "murky and bubbling". `PocketSongs`: new MIRE (80 bpm, light swing, E phrygian with F, Dm and a sour Bb, an 8-bar melody), `swamp` kit flag and `sick` lead. `PocketMusic`: swamp voices (drip `blip` for hats, rising double bubble for perc, sinking bubble for toms, wet slap clap, dark marsh hiss), `wobble` bass (resonant saw, LFO 1.5x the beat on the cutoff) and `scoop` lead (two voices -16/+14 cents, sliding up 1.5 semitones into each note, slow wide vibrato). Layers unchanged (0 kick and pad .. 5 hiss and toms).
- Tests: the character test now checks the swamp kit, the sickly lead, a melody, and more bubbles. Checked it plays in the lab with no errors; not listened to. Every sound is a proposal; owner listen needed (lab song picker: Mire).
- Next in the music update: a second song per boss (3), then three boss-fight songs.

### 188. 2026-12-09 quick fix: the real cause of the menu flash (0.61.5)
- The 0.61.3 and 0.61.4 guesses were wrong. Found by driving the real Electron app over the debugging port (`--remote-debugging-port`, CDP: per-frame canvas brightness and menu state, plus a screencast). In `Menu.drawTitle` the launch overlay used `smooth((lt - 0.5) * 2)` with no clamp; for `lt < 0.5` that is negative and the cubic goes above 1 (5 at the start), so the first ~0.3 s of the 0.7 s launch was solid black, then the menu came back and darkened. Fix: clamp at 0. Now the launch fades smoothly menu to black, then the intro. Kept from earlier: the shader warm-up behind the title and no cross-fade from title to ORIGIN (both harmless, the warm-up removes a ~1 s first-frame stall seen in the preview).

### 187. 2026-12-09 quick fix: menu flash before the intro, splash unselectable (0.61.4)
- Owner: after 0.61.3 there was still black, then the menu again, then the intro. Cause: switching stages cross-fades the old stage's last picture (the menu) over the new one for 1.5 s. Fix: no cross-fade when ORIGIN is chosen from the title (`main.ts` switchTo). Probe in the preview: menu, then black, then intro, no menu frame between. #studio is `user-select: none`. Not seen in the exe.

### 186. 2026-12-09 quick fix: ORIGIN start hitch, shorter intro, rings (0.61.3)
- Owner: choosing ORIGIN in the menu hitched before the intro. Measured in the dev preview: 2 frames of 200 ms and 835 ms right after the click (stage creation itself is 1 ms), i.e. the GPU building shaders on the first ORIGIN frame (the intro shaders were also only created then, though the comment said "from the title screen on"). Fix: `warmMicroscope` (Microscope.ts) builds the intro shaders and draws a throwaway frame, and `main.ts` draws one silent throwaway ORIGIN frame (Proxy audio) behind the title once the GPU view exists. After: no frame over 60 ms after the click, intro running at once. Only checked in the dev preview, not in the exe.
- Intro: zoom 7 to 6 s, black 1 to 0.8 s. "Levels" are now "rings" in what the player sees (MORE page heading RINGS, notes); code names stay `hyperLevel`.

### 185. 2026-12-09 hyper levels on the MORE page (0.61.2)
- Owner: levels belong on the MORE page. Removed from the card text and lab card; `findDetails` returns `levels` (from `levelList`), `DiscoveryCard` draws a LEVELS section: gold badge with one ring per level, the boost, the kills needed. Checked by screenshot (Quils). Look is a proposal.

### 184. 2026-12-09 lab: enemy state buttons (0.61.1)
- Owner asked to see the states in the lab. Spawn row: Gathered (5 prey in a clump), Held, Wounded, Exposed, Infected (one prey each, state timer 60 s). Not looked at by eye yet.

### 183. 2026-12-09 hyper levels, round 2 (0.61.0)
- Owner: boosts for the rest, levels listed in the lineage, much slower. `hyperLevelKills` 8/24/60 to 40/120/300. Boosts added for Pearl (lure range), Coral (new `reefRate`, reach), Burr (spore count), Filter (aura; `near()` widens it for a levelled Filter or Halo), Hive (drain), Rabid (cooldown), Ravager (new `ravageEvery`: every 2nd birth withers, levels stretch it to 3/4/5; kills credited), Happy Frenzy (new `pickyRatio`). Note Hive and Rabid levels make a harmful hyper stronger. `levelText()` feeds the lineage detail text (`describeFind`) and the lab card.
- Prey "three white triangles": not a bug. It is the Gathered cue (three chevrons pressing in on an enemy that has enough other enemies close round it; `OriginStage` Gathered block). It appears when prey are in a clump, which looks like "when you get close". Left as is; owner to say if it should change.
- Not verified by eye: the lineage text wrapping. Owner playtest needed.

### 182. 2026-12-09 gameplay update 2, step 4: hyper levels (0.60.0)
- Owner: each level is a stat boost, different per hyper (strength, cooldown, range, size of effect), shown by a ring on the DNA tree. Built: `HyperLevels.ts` (data: three steps per hyper as config multipliers), `OriginSim.hyperKills` / `hyperLevel` / `hyperConfig(cell)` (the config seen through the level, live over the real one; used by `stepHypers` as a shadowed `c` and `auraR`, by Mantle and Outbreak), `creditKill`. Level from kills (my proposal, `hyperLevelKills` 8, 24, 60) by duplicates carrying the hyper: eating an enemy, Quils' kills, Lancet's kills. Levels are per hyper kind, shared by all its duplicates, and kept (no reset). DNA tree: one more gold ring per level; the node lights and a tone plays on a level-up.
- Covered: Quils, Fortress, Panacea, Halo, Lancet, Mantle, Vaccine, Serum, Beacon, Phage, Inoculum, Siren, Firefly, Wisp, Weaver, Strangler, Lamprey, Tick, Puffball, Angler, Harpoon, Happy Parasite, Bloodletter, Clam, Cocoon, Seedbed, Mender, Outbreak. Not yet (no hookable stat, or harmful for the player): Pearl, Coral, Burr, Filter, Hive, Rabid, Ravager, Happy Frenzy. Not credited as kills: poison, bleed, plague conversions, burrs. Not shown on carriers or in the lab cards. All numbers are proposals; owner playtest needed.

### 181. 2026-12-09 mimic, thief, spray round two (0.59.4)
- Mimic: spawn size x0.62 (lab 1.2 duplicate units); design black and yellow (yellow body, ink skin, big ink blotches); the bait food is flung backwards (`Nutrient.fling`, 650 units/s fading, in `moveNutrients`); hidden food pulses at normal food speed; hidden legs shorter, only their tips past the food.
- Thief: x1.25 size; black with red (skin, heart, spots, granules). Spray: fat round gobs with a wobble and clinging smaller gobs. Checked in the lab.

### 180. 2026-12-09 spray, mimic legs, black thief (0.59.3)
- Spitter: design now built on the toxic cell (acid tint, bright sac). The spit is a pour: `spitSprayTime` 0.55 s at `spitSprayRate` 75 drops/s in a +-`spitSpread` 0.2 cone, `spitSpeed` 520 with drag in the water; drawn as round short-tailed drops with a merging haze, flung droplets and threads between neighbours. Infection per drop unchanged (more drops: likely deadlier; tune with play).
- Mimic: about 0.6x the size (spawn and lab). Hidden it is drawn exactly as normal food (`baitSize` from `nutrientSize`) with 7 thin legs peeking out from under it (`drawMimicLegs`, under the food); sprung, 12 thin scuttling legs, a plain squat body, and the food it hid under is left as a real piece behind it (`burstFood`). The old streak and arms are gone.
- Thief: black design, two small claws ahead in `FORM.thief`. Checked in the lab.

### 179. 2026-12-09 own designs for the new enemies, liquid spray (0.59.2)
- Owner: 0.59.1 still looked like a toxic cell, a hunter and a prey. Each now has its own design (`creatureCell` in CellDesign.ts, `CellLibrary.creature`, toned for Cyanotype like the rest): spitter acid green in violet skin, big venom-sac nucleus; mimic food-yellow, ink skin and stripes, no hunter spikes or eye (paler while Glow lights it); thief turquoise, navy skin, cream heart. Forms made much stronger (long nozzle and sac; eight legs and a mouth notch; long hooked tail).
- The spray is drawn with the liquid layer's drops (`u.drop`) in the spitter's green, each with three trailing beads; the old ring beads are gone. Checked side by side with a toxic cell and a hunter in the lab.

### 178. 2026-12-09 new enemies in the liquid style (0.59.1)
- Owner: the 0.59.0 models (flat shapes drawn on top) did not match the game's style, and the P key (old painted look) is gone. They are now liquid bodies like every other cell: new rim forms `FORM.spitter` (nozzle ahead, sac behind), `FORM.mimic` (side legs, mouth notch), `FORM.thief` (lean, hooked tail) in `LiquidPack.formRim`, turned to the heading (the spitter to its aim). Designs: spitter = toxic cell; mimic = hunter design darkened (less while Glow lights it); thief = prey design darkened. The flat overlay bodies are removed; only the hidden mimic's faint streak and arms and the thief's thread stay. Checked in the lab; the shapes are fairly subtle at play zoom.

### 177. 2026-12-09 polish: own looks for the spitter, mimic and thief (0.59.0)
- Owner asked for own looks, a spray or an explosion for the spitter (I chose the spray, my call: it can be dodged and reads as liquid), a subtle mimic tell, food pushed behind a sprung mimic.
- Sim: the spit is `spitSpray` (5) droplets in a fan of +-`spitSpread`, each `spitDrop` of the glob size, living `spitSprayLife`; `Enemy.aim` faces the spitter's target. A mimic bursting out throws food within 2.2 radii aside (`burstFood`) and a sprung one shoves food it overlaps out and to its back (`plowFood`).
- Looks: `OriginStage.drawCreatures` (liquid look; the old painted look still draws the plain bodies for these): spitter = sac, shoulder spikes, nozzle; hidden mimic = food bit plus a faint streak and two twitching arms; sprung or lit mimic = dark crawler, six legs, fangs, lure on a stalk; thief = masked bandit, hooked tail (and the hooks from 0.58.0). Checked on screen in the lab at high zoom; the spray, the food push and the feel in motion are not yet seen. Not done: the toxic-explosion alternative.

### 176. 2026-12-09 intro in blue, enemies in the lab (0.58.2)
- Owner: 0.58.1 made the intro too quick; the whole should be only slightly shorter than before. `MICROSCOPE.zoom` 7 s, `black` 1 s (8 s in all; it was 10.6). The picture is now drawn grey and multiplied by a blue that fades toward black as the zoom goes on (`Microscope.draw`; canvas `filter` grayscale, so the shader scenes are untouched). The no-WebGL fallback is unchanged.
- Lab (`MutationLab.ts`, Spawn): Spitter, Mimic and Thief buttons, with a note on each counter. Look and pace need the owner's eye.

### 175. 2026-12-09 shorter intro (0.58.1)
- Owner: the intro should be shorter and simpler, less like a loading screen. `MICROSCOPE.zoom` 9 to 3.5 s and `black` 1.6 to 0.5 s (`Microscope.ts`); the layers, lunges and a click or held button to skip are unchanged, so the zoom is the same picture played faster. Not done: fewer layers (a simpler picture) if it still reads as a loading screen. Needs the owner's eye.

### 174. 2026-12-09 gameplay update 2, step 3: the thief (0.58.0), exe rebuilt
- A thief is a prey-kind enemy with `thief = true` (OriginSim), from reorganize `thiefTier` (3) up to `thiefMax` (2, one more per 3 reorganizes). It seeks the nearest healthy duplicate within `thiefSight`; on reaching it (`thiefGrab`, with the enemy contacts, so a duplicate cannot eat it first) it takes it (`stolenBy` / `loot`), runs from the main cell and drags it behind it. After `thiefHold` (7 s) the duplicate is lost.
- Answers: eating or killing the thief frees the duplicate; a Tendrils link (`tethered`) stops a theft and makes a thief let go. Glow does not lure it. Drawn with three spinning hooks and a thread to the loot; tones for steal and rescue. Not counted as prey for spawning; never divides.
- Intro: the only intro fix on record is the one that ends in black (0.55.1, already committed); it is in this build. Numbers and looks are proposals; owner playtest needed. Next: hyper levels.

### 173. 2026-12-09 gameplay update 2, step 2: the mimic (0.57.0)
- A mimic is a hunter with `mimic = true` (OriginSim), from reorganize `mimicTier` (1) up to `mimicMax` (3, one more per 2 reorganizes); the area keeps that many unsprung. Unsprung it sits still and the stage draws it as a food bit (both looks), hides it from mass tags and the danger warning. It springs (`mimicSpring` event) on the nearest cell it can eat within `mimicSpring` (90) of its edge, then is a plain hunter.
- Glow: a glowing duplicate whose light reaches it sets `lit` (0.6 s, refreshed): it is drawn as an enemy with a double ring, will not spring, and will not bite. The main cell and any big duplicate eat it as ordinary prey-value food. It is not counted as a hunter for spawning and never divides.
- Not done: duplicates still do not avoid food-looking bits; no sound for the reveal beyond the spring tone. All numbers and looks are proposals; owner playtest needed. Next: thief, hyper levels.

### 172. 2026-12-09 gameplay update 2, step 1: the spitter (0.56.0)
- A spitter is a toxic enemy with `spits = true` (OriginSim): from reorganize `spitterTier` (2) up to `spitterMax` (2, one more per 2 reorganizes) it keeps 0.55-0.9 of `spitRange` from the nearest healthy duplicate and fires a glob (`sim.globs`) every ~3.5 s. A glob flies straight and infects the first healthy duplicate it touches (immunity, Filter and Purifier still apply); the main cell shrugs it off.
- Because it is a toxic cell, every toxic counter (Antibody, Halo, Quils, cleanser) already works on it. Drawn as a ring that swells before a shot, a ringed bead glob, a tone on shooting. All numbers and looks are proposals.
- Not done: Mantle's projectile weakness, a Fortress wall or closed Bastion blocking globs, "met alone" (toxic cells still spawn beside it). Untested by eye and ear; owner playtest needed. Next: mimic, thief, hyper levels.

### 205. 2026-12-09 three.js demo: fern and flowering plant; pot shadows and pixelation fixed (0.76.0)
- Owner: build fern and flowering plants; dirt shadows show through the pot; pot sides look pixelated close up (succulent framing).
- Shadows: pot wall and soil now cast from both sides (`shadowSide` DoubleSide), smaller shadow bias. Pixelation: pot relief is a normal map (central differences) instead of a bump map; the pot texture's rows follow the profile smoothly (rounding banded it).
- New pure rules `src/meta/tree/SmallPlants.ts`: `fernAt` (fiddleheads unroll, leaflets open behind the unrolling, oldest fronds dry) and `flowerAt` (basal leaves, staggered stems, bud nods then lifts, petals fade and drop, seed head). Both give general leaf instances; the succulent now uses them too (`rosetteInstances`).
- Leaf mesh: per-material colours (leaves and petals differ), base shade per instance, cap 480. Demo: petal mesh, flower centres, frond and stem tubes, palette rows and slider names per plant. Palettes and all numbers are proposals.
- Tested: 2 new rule tests (563 pass), typecheck, build:desktop. Seen in the browser at full growth. Not seen: the unrolling in motion, wind on fronds, frame rate (the pane throttles).

### 206. 2026-12-09 plant view: chooser with unlocks, cyanotype room, metal pots fixed (0.77.0)
- Owner: fix clipping on metal pots, no green on copper, slight background blur, subtler dust, a style picker (this studio and a new cyanotype), a player UI to pick plant, colouring and pot; start with only the tree and basic terracotta, the rest unlockable later.
- Pots: the inner wall now keeps a wall's thickness inside the outer profile (`outerRadiusAt`); the urn's neck showed the inner wall and soil. Stones clamped inside the soil. Copper patina removed; zinc spangle finer and quieter.
- New pure `PlantChoices.ts`: item ids, starters (tree, Terracotta Classic; a plant brings its first colouring), `hasItem`, `unlock`, cleaning. Record: `colourings` per plant (replaces `palette` and `succulentPalette`; old saves migrate), `unlocked`, `backdrop`. First visit is now the tree in the Classic pot.
- Demo: chooser bar (Plant, Colouring, Pot, Room; locked = dimmed, dashed, lock icon, "Locked"), camera framed above it; lab buttons Unlock all / Back to the start and a room row. `POST.back` background blur; two dust layers; `BACKDROP_LOOKS` + `colourCove`.
- Open: how items unlock (runs, bosses, finds?); whether rooms are unlockable too (proposal: free).
- Tested: 1 new test (564 pass), typecheck, build:desktop. Seen in the browser: brass, copper, zinc, chooser locked and unlocked, cyanotype with fern. Not seen: the blur and dust on a full-size screen.

### 207. 2026-12-09 the player's plant room: saplings, menu mark, plant testing in the lab (0.78.0)
- Owner: a plant icon in the main menu to the plant room, without the left panel (that is the lab's "Plant testing"); saplings (type, colouring, seed) are the unlockables, start with a willow; every plant starts at 0%; the one on display gets the growth from runs; switch saplings and pots any time; less zoom; fix the floor; more depth of field; zoom on the plant.
- Record v2 (`TreeRecord.ts`): `saplings` (kind, settings, colouring, rosette, points), `current`, `pots`, `backdrop`; `addRun` grows the current sapling; v1 saves become one sapling. `PlantChoices.ts`: `SAPLING_KINDS` (29: plant x colouring; succulent forms mixed), `STARTER_SAPLING` tree-0, pots.
- Room (`TreeDemo3D({ testing })`): player mode has only the bottom bar (Sapling, Pot, Style), saves every choice; testing has the panel, its own save (`flow.tree3d.lab`), "Every sapling and pot", and buttons that fill or reset the player's save. A 0% sapling draws as 5% (sprout; proposal).
- Title: `plantMark` in TitleKit corners, `plant` option in Menu, opened from `main.ts`. Fixed a mismatch where Strata drew the corner marks with a different layout than the clicks used.
- Camera: closest zoom 0.72 (was 0.35); aim moves from the pot's middle to the plant's middle as you zoom in. Depth of field 0.8, background blur 1 starting nearer (FX key bumped to `flow.tree3d.fx2`, so saved looks reset). Floor: gradient per pixel (vertex colours showed the mesh's wedges) and no environment reflection (showed cube-map seams as diagonal lines).
- Open: real ORIGIN runs do not grow the plant yet (only the lab's simulated runs); how saplings and pots unlock.
- Tested: sapling test rewritten (564 pass), typecheck, build:desktop. Seen: menu mark opens the room and Esc returns, room at 0% with sprout, floor from above, testing view. Not seen: zoom limits by wheel in the pane, full-size screen.

### 208. 2026-12-09 plant room controls, mouse fix, pause menu (0.79.0)
- Owner: floor still had lines; subtler cyanotype; keep camera drag; Saplings/Pots/Style as icons bottom right that open the selections; the room's own pause menu (Settings, Main menu, Quit); the mouse vanished and nothing could be picked; the circle cursor in the room.
- Mouse: the title menu (open underneath) took every click in capture phase, and the game could capture the pointer. New `src/ui/Overlay.ts` (`markOverlay`, `overlayOpen`, `onOverlay`): Menu, MouseInput click handlers, the lab middle click and `wantsCapture` in `main.ts` all leave the mouse alone while the room is open. The circle cursor moved there (`CURSOR`, `CURSOR_OVER`) and the room uses it.
- Room (`TreeDemo3D`): chooser is three round icons bottom right, the selection opens above them (closed by default; click the icon again, the picture or Esc). Player Esc opens a pause veil (Resume, Settings, Main menu, Quit in the exe); testing still closes at once. `RoomHost` gives settings and quit; `Menu.openSettings(back)` runs `back` when settings close. The room skips rendering at zero size while set aside (it came back blank).
- Floor: the plaster texture streaked at grazing angles; the cove is plain matte now (grain gives texture). Cyanotype floor [130,146,164], wall [54,70,94].
- Tested: typecheck, tests, build:desktop. Seen in the browser: menu mark to room, icons and Style selection, Cyanotype, drag turns the camera, Esc pause, Settings and back to the room, no console errors. Not seen: Quit (exe only), the mouse in FLOW.exe with pointer capture.

### 209. 2026-12-10 plant room music and ten more pots (0.80.0)
- Owner: a music selection in the plant room; Stronghold, Umbra and Sludgeworks to start, the rest unlockable; ten more pots.
- `PlantChoices.ts`: `ROOM_SONGS` (the nine boss songs), `STARTER_SONGS` (bulwark, umbra, mire), `cleanSongs`. Record: `song` (null = silence) and `songs`; `giveSong`; old saves get the starting three. Lab "Every sapling and pot" also gives every song.
- Room: fourth icon, Music (Silence, then songs; locked ones dimmed with a lock and "Locked"). `RoomHost.music`/`leave`; `main.ts` plays the room song at every layer while the room is open and gives the title its soft music back on leaving. `AudioManager.setSilenced` stops the music without touching the on/off setting (song changes and unlock respect it). Plant testing (lab) has no Music tab.
- Pots: ten appended to `POTS3` (Rose clay, Dark fired, Moss trough, Ochre, Midnight, Blush, Clay and white, Slate, Verdigris, Rattan), so saved pot numbers stay valid. All locked by default.
- Tested: new music test (565 pass), typecheck, build:desktop. Seen in the browser: Music tab, Umbra playing at full layers, Silence holds after reopening, leaving restores the title music; all ten pots render without clipping. Not heard: the songs themselves in the room (the pane has no sound for me). Verdigris has only a few patina patches (may want more).
