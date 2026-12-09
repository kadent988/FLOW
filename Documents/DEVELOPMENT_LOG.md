# FLOW: development log (live)

Keep under ~100 lines. New entries: 5–10 lines at the bottom; roll entries older than the current phase into `_archive/DEVELOPMENT_LOG_HISTORY.md` (entries 1–124 are there).

## Status
- Version 0.22.0 on branch `origin-tiers` (0.21.0 in `main`) (`package.json`; tag `v0.10.0` marks the older approved build).
- ORIGIN feature-complete but no ending and no full playtest since the roadmap build.
- HUNT built, untouched since 2026-12-02. ALONE prototype built. BREATHE, CIVILIZATION, EXPANSION not in `main`.

## Decisions in force
Design decisions live in `design/`. Process rules live in `CLAUDE.md`.
- Handling: `smooth`, top speed 1060 (owner); values in `src/core/handling/SmoothMotion.ts`.
- ORIGIN balance (from logged playtests; proposals, values in `OriginConfig.ts`): very large hunters rare (`giantChance` 0.04), `hunterSize` ≤ 2.5, `divideShootChance` 0.1, `hunterSight` 360, `divisionCostBase` 5 (+2.5/level). Why: hunters took most duplicates.

## Current code state
- Modules: `CODEMAP.md`. Tests: `npm test` (`tests/`).
- Last recorded run: 490 pass, 0 fail (entry 129).
- Automated: rules of ORIGIN, HUNT, ALONE, handling, menus, run log.
- Not verified by anyone: feel, sound, look at full size; most hyper abilities and finals live; FLOW.exe for recent versions; ALONE's song.

## Open questions (stage detail is in `design/`)
- What ends ORIGIN? (proposal: beating the boss)
- HUNT ending and balance; BREATHE completion; globe rendering.

## Known issues
- Dead code: old hybrids (`HYBRIDS`, `cell.hybrid`, `giveHybrid`), retired kinds, `dnaMax`, unused procedural mutations, `showcase()`, `BootStage.ts`, `GeneBubbles` unused by the stage.
- A slow PC drops frames (no automatic resolution); use Settings → Resolution.
- Lineage tree: untested with many generations.
- Extreme tuning-slider values can make the flow circle its target.
- Unmerged branches: `breathe-globe-spike`, `origin-styles` (check before deleting). `alone`, `menus`, `mutation-tree` are merged and can be deleted.

## Next steps
1. Owner playtests a whole ORIGIN run in the exe (run log: Lab → Tools → Copy last run).
2. Decide ORIGIN's ending.
3. Playtest menus, mutation tree, ALONE.
4. Two or three outside testers.
5. HUNT playtest, then the globe spike.

## Entries
### 2026-12-07: documentation compaction (docs only)
- Split design into `design/`, added `CODEMAP.md`, slimmed `CLAUDE.md`, log and roadmap; originals in `_archive/`.
- `MUTATION_TABLE.md` brought up to entry 122. No source changes, no version bump, tests not run.
- Added `.claude/settings.json` read rules (deny `node_modules`, `dist`, `assets/audio`; ask `build`, `_archive`).

### 2026-12-07: entry 125, ORIGIN roadmap milestone 1: birthing and acquisition (0.19.0, branch `origin-birthing`)
- Births (owner): each written leaf is 25% of the main cell's births, a hyper 50% (its leaves no longer birthed), the rest plain; one weighted roll per birth (proposal). `mutantChance` replaced by `leafBirthShare` / `hyperBirthShare` in `OriginConfig.ts`. Pandemic still births only plague.
- Acquisition (owner): `pickLeaf` writes the most common not-yet-written allowed kind; a written kind repeats only if it is the only mutated kind present (strict reading: an unwritable kind like a second main also blocks it). Other rules (main first, one main, plague hijack) unchanged.
- Proposals implemented, flagged: the repeat rule covers supports too; plague special keeps the shares (4 plague leaves = 100% plague); after a final both hypers keep 50% each.
- Owner decided: a mutant duplicate's daughters keep inheriting its mutation (unchanged). Dull leaves left for milestone 4.
- Tests: 476 pass, 0 fail (2 new). Not playtested; feel of fewer mutants early (25% vs old 35%) needs the owner.

### 2026-12-07: entry 126, ORIGIN roadmap milestone 2: hyper abilities from the owner's worksheet (0.20.0, same branch)
- Built `design/HYPER_PAIRS.md` as filled in (blank = suggestion): Harpoon clings and shrinks; Bloodletter's bleeding feeds the group; Burr bursts into spikes spores on death; Pearl lures hunters who bounce off; Coral shares a spare-life charge; Clam feeds on its held hunter; Cocoon / Seedbed launch lure spores (kill / convert).
- Owner: Happy Parasite / Happy Frenzy are one mutation each for any healthy kind (kind, look and effects of the toxic support); Blighted X removed. Happy Parasite latches onto enemies; Happy Frenzy only attacks smaller ones.
- Toxic pairs: Hive drains its host's hunger; Rabid now and then kills a nearby healthy mutant (spare life saves it); Ravager is parasite-sized, sits on the main cell's rim, and every other main-cell birth withers.
- Support pairs keep no ability (owner). New numbers in `OriginConfig.ts` (all proposals); lure spores drawn with a ring (poison) or halo (convert).
- Fixed in passing: a Pearl could be eaten on a second bite while the hunter recoiled.
- Tests: 485 pass, 0 fail (9 new). Not playtested; models still to fix (milestone 2 open item); Ravager's "frenzied look" is just its two parts.

### 2026-12-07: entry 127, fixes (0.20.1, same branch)
- Pause menu (owner: needed ~3 Esc presses): one Esc while the mouse is captured both releases it (opening the menu) and may arrive as a key press that closed it again. Now an Esc within 350 ms of the menu opening, and held-key repeats, are ignored (`main.ts`, `editions/origin.ts`). Likely cause, not reproduced: headless runs cannot capture the mouse.
- Lab hyper card: `describeMutation` leaves out effects that round to 0%.
- Tests: 485 pass, 0 fail.
- 0.20.2 (owner: still glitched from Settings / Lineage): Esc there only stepped back to the pause list, needing a second press. In the pause menu Esc now resumes from any page; on the title it still steps back.
- 0.20.3 (owner: Esc starts to close, then it reopens): closing recaptures the mouse at once and the same Esc can release it, which opened the menu. A release less than 600 ms after capture no longer opens the menu (the mouse just stays free until the next click). Likely cause, not reproducible headless.

### 2026-12-07: entry 128, ORIGIN roadmap milestone 3: growth from eaten mass (0.21.0, branch `origin-mass`)
- 0.19.0–0.20.3 committed and merged into `main` at the owner's request; merged branches `origin-birthing`, `alone`, `menus`, `mutation-tree` deleted. Unmerged `breathe-globe-spike`, `origin-styles` kept.
- Owner: growth goes to the cell that ate. `mealValue(units)` = (radius / nutrientRadius)², so a standard nutrient is 1 and prey/hunters/carriers grow you by mass (no prey/hunter bonus). Small prey give less than before, a base-size enemy about the same, big ones far more.
- Leftover growth (`fed`, at most `fedMax` 3 divisions) carries into the next divisions; a big meal swells the eater (`mealSwellMax`). Reorganize meter values unchanged (proposal). Numbers in `OriginConfig.ts`.
- Opening: the hunter now shrinks relative to your smallest size and `hunterShrink` 0.8 → 0.7, since small prey grow you less (otherwise it could stay uneatable).
- Fixed in passing: a meal that triggered a division lost its swell.
- Tests: 486 pass, 0 fail (1 new, 2 updated to the mass rule). Not playtested: early pacing will be a little slower (small prey worth less).
- Same day, still 0.21.0 (owner): mass ranges and shedding replace the carry-over. Every cell has a range (`massRange`: duplicates ½–1 full duplicate, main cell × `mainScale`²). Over the maximum it sheds duplicates out of its own mass: each rolled in the duplicate range, capped so the parent stays at its minimum, until under its maximum. Mass conserved; the split is no longer an even half (usually close to it). Daughters appear at their own size. `fedMax` removed. Tests rewritten to mass: 486 pass.

### 2026-12-07: entry 129, ORIGIN roadmap milestone 4, rules pass: scale tiers and dull leaves (0.22.0, branch `origin-tiers`)
- 0.21.0 committed and merged into `main` (owner); `origin-mass` deleted.
- Tiers (`tiers`, on with `massGrowth`): tier = reorganizes up to 6. Cells grow by `levelGrowth`, the camera pulls out, `maxStage` = tier so one bigger food/enemy class opens per reorganize; no world rescale. Tests that pin the old relative rescale run with `tiers: false`.
- Dull kind (owner): written when a reorganize has nothing writable; lone dull births plain; dull + X = X at 50% (no hyper); dull + dull = dull duplicates (grey, skip carrier/minion fights, not tallied). No Mirror with dull; all-dull falls to Spear (proposal).
- Headless check, tier 0/3/6: ~0.1–0.17 ms/step; main cell on screen 11 → 34 px (reorganize growth plus tiers): owner to judge.
- Tests: 490 pass, 0 fail (4 new). Not playtested. Next: the tier art pass (backgrounds, next-tier creatures blurred behind).

### 2026-12-07: entry 130, literal mass (0.22.1, branch `origin-tiers`)
- Owner: the shown masses did not add up (swell counted, division cost conversion, a fuse that did not sum). Mass is now literal: a cell's size² in world units, without swell; shown as true mass (÷ world scale²).
- Eating adds exactly the meal's mass (`mealValue` = size²). Shedding conserves mass. A reorganize sums every cell's mass into the main cell's new minimum (`fuseGrowth` 0) and rescales the world so you keep your size on screen; `mainGrowPerLevel` 0.2 → 0.04 for a very slight zoom-in, `GROW_ZOOM_RATE` 0.15 → 0.6 so the camera settles first.
- So the 0.22.0 tier sizing is reverted: tiers now only open size classes (`maxStage`); the world rescales again. `sizeMul` no longer changes size (variety comes from rolled masses); the opening shrinks its duplicate by mass instead.
- Headless: food 204.8 + 25.0 = 229.8; shedding 2226.7 before and after; fuse sum equals the new main mass.
- Tests: 490 pass, 0 fail (9 updated to literal units). Not playtested: feel of the camera and growth pace.

### 2026-12-07: entry 131, tier backgrounds (0.23.0, branch `origin-tiers`)
- Owner asked for the background changes (roadmap milestone 4 art pass). Proposal look, flagged in the roadmap.
- Each tier: its own pour pattern (`tierPour`), still blues, deeper and darker per tier (up to 45% toward near-black). Pre-painted while the group is ready to reorganize, so the switch does not hitch. Cells, wakes and shade keep the run's own pour colour.
- `TierGhosts.ts`: 3 creatures of the next size class (prey and hunter) drift behind with parallax 0.3, painted on a 1/5-size canvas, blurred and sunk into the water colour, fading over 1.5 s when the class changes. GPU: their own sprite above the backdrop (small upload); 2D canvas: drawn after the background.
- `enemyBaseUnits` made public for the ghosts' size.
- Checked in the browser lab at tier 0 and tier 3 (screenshots): the background changes, the ghosts read as blurred and far behind; no console errors. Tests: 490 pass. Not playtested: how strong the ghosts should be, the darkening per tier, the moment of the switch.

### 2026-12-07: entry 132, title screen redo and new stage art (0.24.0, branch `main-menu` off `main`)
- `origin-tiers` (0.22.0–0.23.0) committed on its branch at the owner's request, not merged; `main-menu` starts from `main` (0.21.0). Version 0.24.0 so it does not clash with `origin-tiers`.
- Owner asked for ~10 polished title screens, keep the best ~5 to choose from. `src/ui/titles/`: `TitleKit.ts` (shared light, grain, vignette, wordmark, gear/quit, stage colours and one-line taglines, proposals) and one file per look; `Menu.ts` keeps the clicks, settings and launch, and asks the chosen look for its layout and drawing.
- Ten built and screenshotted: Strata, Abyss, Orbits, Monolith, River, Cards, Lens, Bloom, Cinematic, Ink. Kept five: Strata (columns that widen), Abyss (minimal), Monolith (full-bleed world, list at the left), River (a current with stage beads), Lens (microscope dial). Dropped: Orbits (busy), Cards (generic), Bloom and Cinematic (text over the art), Ink (light paper hid the controls).
- Temporary LOOK picker at the foot (‹ ›), remembered in storage; `?title=N` too. Remove the rest once the owner picks.
- Launch: the stage's colour floods in, then black. Fixed in passing: the cross-fade into a stage started from a stale GPU frame of the title (the title flashed back); it now copies the title's own canvas.
- Tests: 486 pass. Checked each look in the browser (hover, settings, picker, launch into ORIGIN; no console errors). Not playtested: feel, the exe at other screen sizes, how each look reads with music.
- Same day, owner: keep Strata, but the point was the art, not the layout. The other looks and the picker are removed (`Menu.ts` uses `titles/Strata.ts`). `StageArt.ts` repainted: ORIGIN (caustics, light shafts, a translucent cell with nucleus and organelles, daughters), HUNT (surface from below, god rays, a shoal, a predator, kelp on a lit floor), BREATHE (dawn sky, sun bloom, misty hills, glittering sea, ferns, a creature crawling out), CIVILIZATION (dusk, moon, searchlights, skylines with lit windows, a rocket on its tower, river reflections), EXPANSION (nebulae, star flares, a world with atmosphere, a probe's trail), ALONE (paper, a pen line drawing itself, soft ink shapes). Still grey until pointed at; locked stages stay grey. Long names shrink to fit a narrow column. Checked in the browser (a full-colour test canvas and the title). Tests: 486 pass.

### 2026-12-07: entry 133, bosses (0.25.0, branch `origin-tiers`; entry 132 is the title screen on `main-menu`)
- Title work (Strata, repainted stage art, 0.24.0) committed on `main-menu` with the owner's OK; not merged. This branch goes to 0.25.0 so the numbers do not clash.
- Owner: beating the boss ends ORIGIN. Roadmap milestone 5.
- Spawn (proposal): with tiers on, the boss comes at `bossTier` 6 and is sized from that tier's enemy class (`bossStage`), not from you or a timer; with tiers off the 30-minute / final-hybrid trigger stays.
- Health: `bossHealth` (0..1, from its size at arrival down to absorbable); drawn as a ring of 16 notches around the boss, screen space so both renderers show it. Moved out to 1.55 × radius so it clears the shielded boss's bubble.
- Ending: absorbing the boss sets `bossBeaten`: the group is ready even alone, no auto-reorganize, hold prompt after 3 s; that reorganize is final, then the fish pull-out.
- Tests: 494 pass (4 new; the old boss tests run with `tiers: false`). Browser: ring checked at 66% and 48%; beaten → ready → nothing for 30 s → player reorganize → complete with the ending. Not playtested: boss size at a real tier 6, ring look, the hold-prompt moment.

### 2026-12-07: entry 134, giants, tier places, toxic water, boss size (0.26.0, branch `origin-tiers`)
- Owner: the boss is the same size relative to you every time (`bossRelSize` 8 × your radius with tiers, proposal); boss fights parked until the owner decides them. 0.25.0 is not committed yet.
- Giants (owner: big enemies are their own type, worn down like carriers): `EnemyKind` 'giant', spawned by the giant roll (`giantChance` 0.04 → 0.12, `giantSize` [2.4, 5], proposals). They drift, never hunt; the group surrounds them like a carrier (`isSiege`), they harm touching duplicates the same way, shrink to `giantShrink` 0.45 as worn down, and wither into the reorganize meter; no mutant duplicate. Hunters capped (`hunterSize` up to 1.8, `breederSizeMul` 1.6 → 1.25) so no hunter is giant-sized. Lab: Spawn → Giant.
- Toxic water no longer infects (`toxicWaterInfect` 0.07 → 0); traps, toxic cells and the spread between duplicates stay.
- Tier art (owner: completely different art, ghosts out, creatures drawn into the background): `TierBackdrop.ts`, six themed places (proposal themes); the next size's creatures painted into the middle tile, each on its own canvas then sunk into the water colour. `TierGhosts.ts`, the GPU ghost sprite and `tierPour` removed.
- Tests: 495 pass (giant test new; boss size, giant spawn, breeder, run log and toxic-water tests updated). Browser: all six tiers rendered side by side and in play at tiers 1–5; a worn giant greys and shrinks; no console errors. Not playtested: giant numbers and toughness (6 duplicates wither a fresh one in about 3 s), tier 4 reads a little like a brick wall, tier 6 is very dark.

### 2026-12-07: entry 135, spawn mass ranges and the tier art redone (0.27.0, branch `origin-tiers`)
- Owner: too many large things. Every spawn now draws its mass from a range (`spawnMass`, screen units², leaning small): food 15–25, prey 20–50, hunters 50–200 (breeders the top half, chasers the bottom), carriers 400–600 (owner); giants 450–900, toxic cells 30–70 (proposals). Because the main cell keeps its size on screen as the world rescales, the ranges stay the same relative to you; in true mass everything grows with you. Spawns no longer use a bigger size class per tier (with tiers off, the old sizing stays).
- The player's cells shrink by `cellSize` 0.855: the main cell is ~150 at the start (was ~205), duplicates 67–133 (was 91–182). Carrier and giant health by mass (`carrierHpPerMass` 0.024, `giantHpPerMass` 0.02, proposals).
- Owner: the 0.26 tier art was basic and ugly. `TierBackdrop.ts` rewritten: every tier uses the run's own pours (tier 0 the simplest); from tier 1 larger and larger organisms painted in the pour style (proposal: cells, colonies, ciliates, worms, water fleas, larval fish), plus the next size's creatures greyed into the middle layer. Greyer colours (`BACKGROUND_DESAT` 0.45; backdrop saturation 0.92), more depth blur, dust motes in all layers.
- Tests: 496 pass (1 new for the ranges; tier and giant tests updated). Browser: start masses checked live (main 150, prey 20–49, hunter 120, carrier 437); tiers 0, 1, 3, 5, 6 seen in play. Not playtested: pacing with smaller cells, how much the organisms should show through, motes' strength.

### 2026-12-07: entry 136, two size ranges per tier, food withers, no DNA from the opening (0.28.0, branch `origin-tiers`)
- Owner: ranges change every reorganize and grow against you (asked: chose "bigger against you"): `spawnRange` low end × (1 + `tierRangeLo` 0.5 × tier), high end × `tierRangeHi` 1.3^tier, capped at tier 6; prey 20–50, 30–65, 40–84.5, as the owner gave. Applies to food, prey, hunters, carriers, giants and toxic cells.
- Two ranges: after the first tier every spawn takes the previous tier's range with `olderRangeShare` 0.5 (proposal); food uses its own chunk roll for the same split.
- After a reorganize, food below the older range's low end withers (`witherTime` 1.2 s, proposal); it can still be eaten while it shrinks. Old prey and hunters were not asked about: the existing rule still clumps outgrown ones.
- The opening's reorganize writes no DNA (`introFuse`, set by the opening's hold step, cleared if the opening is skipped).
- Dev view masses are now in the frame where you are ~150 (`shownMass`), not true mass, so the numbers stay low (instead of bringing them down every two tiers).
- Tests: 498 pass (3 new, 2 rewritten). Browser: tier 2 after two scripted reorganizes: food 26–49 (tier 1 and 2 ranges × your slight growth), dev view main 138, no console errors. Not playtested: difficulty by tier 6 (prey up to ~240 against your ~150, duplicates can no longer eat the bigger prey), carrier health at the larger sizes.

### 2026-12-07: entry 137, growth per kind, the world grows into view, no boss for now, What's New fits (0.29.0, branch `origin-tiers`)
- Owner: ranges grow per tier by kind: `tierGrowth` food 1.1, prey 1.2, hunters 1.3; carriers, giants and toxic cells 1.3 (proposal). Both ends of each range scale; `tierRangeLo`/`tierRangeHi` removed.
- Owner: at a reorganize the food appeared to grow and then shrink as the camera pulled out; they want to see it grow. The camera now pulls back while you charge (and while fusing) toward `fuseScale` (how far the world will rescale) × `REORGANIZE_PULL` 0.8, and after the rescale never lands closer than 0.8 of its resting zoom, so it then zooms in and the world grows on screen. Checked in the browser: zoom 0.81 → 1 over about 3 s after a quick reorganize (a jump at the fuse if the pull had no time; hidden by the flash). Proposal numbers.
- Owner: no boss at the last reorganize: `bossTier` 6 → 99 (off); the boss tests set it back to 6.
- What's New card: the header and title now wrap to the card, and the whole card's text scales down until it fits the screen. Checked at 800×600 and 480×420.
- Old prey and hunters clumping after a reorganize stays (owner: fine).
- Tests: 500 pass (2 new). Not playtested: the pull-back feel while holding, the late-tier sizes.

### 2026-12-07: entry 138, the zoom reversal undone, the world around you grows instead (0.30.0, branch `origin-tiers`)
- Owner: undo the zoom reversal (entry 137) and keep the camera exactly as it was, but food, prey and enemies should grow, not shrink. The charge pull-back, `REORGANIZE_PULL` and `fuseScale` are removed; the camera is the committed original again (`zoom /= f`, then eases out at `GROW_ZOOM_RATE` 0.6).
- At a reorganize every food, prey, hunter, carrier and giant draws a new size from its kind's ranges and ends at least as big as it looked when you reorganized (`regrowAfterFuse`). While the camera pulls out, `stepRegrow` sizes each one against the settled camera (`seen`, eased at `regrowRate` 1.2/s, proposal) and divides by how far the camera still has to go, so its size on screen only rises. Carrier and giant health scale with the growth.
- This replaces small food withering (`witherTime` removed). Bosses, minions and shards are left alone.
- Side effect to watch (proposal): old things stay their on-screen size while you shrink back, so leftovers from earlier tiers end bigger against you than fresh spawns.
- Tests: 499 pass. Browser, two scripted reorganizes: food 3.72 → 4.18 and prey 4.8 → 5.9 on screen while the zoom eased 2.5 → 1.3; nothing shrank. Not playtested: the feel, and late-tier difficulty with grown leftovers.

### 2026-12-07: entry 139, the world visibly swells after a reorganize (0.30.1, branch `origin-tiers`)
- Owner: 0.30.0 still read as shrinking under the pull-back. Keep the camera; make food and enemies look like they grow.
- What was around now ends up to `regrowSwell` 1.6 times bigger on screen (proposal), capped at 1.6 times the top of its kind's current range. Food and enemies that appear during the pull-back start small and grow in (before, they appeared large and shrank). With tiers on, small things no longer fade away at the rescale.
- Carrier and giant health now scales by the growth against their old size (0.30.0 over-scaled it).
- Tests: 499 pass. Browser: first reorganize, food 3.8 → 5.9 and enemies 5.1 → 8.1 on screen; no shrinking apart from under 1% on one frame at the fuse. Watch: grown leftovers are bigger than fresh spawns until eaten, so later tiers may be harder. Not playtested.

### 2026-12-07: entry 140, first-find cards and a Discovered page that fills in (0.31.0, branch `origin-tiers`)
- Owner (milestone 6): words are allowed; only the first time you ever find a mutation, the game pauses; the Lineage list starts empty and updates as you find more.
- `Discovery.ts` keeps what was found (`flow.discovered`); `DiscoveryCard.ts` draws the card. Finding = a duplicate of yours carries it or your DNA writes it: mutations, hyper-mutations (support pairs too) and finals. The ALL GENES tab is now DISCOVERED.
- Proposals: card 1.2 s after the find, waits while you hold the button, closes on a fresh click; not in the lab, opening or ending; the discovered record starts empty (past generations do not fill it); lab → Discoveries → Forget all.
- Not done from the roadmap proposal: the pulsing duplicate and the lit DNA slot.
- Tests: 502 pass (3 new). Browser: card shows, game frozen, click resumes, Shell appears in Discovered. Not playtested: how often cards interrupt in a first run.

### 2026-12-07: entry 141, growth removed, specks clump, nothing appears on screen, the card shows the model (0.32.0, branch `origin-tiers`)
- Owner: undo the growing; what is on screen at a reorganize keeps its size, so it is small beside you. Too small ones may clump. Nothing may spawn on screen. The card should show the mutation's model and look better.
- Entries 138-139 growth removed. Food below the smallest size that now spawns merges into clumps (`stepFoodClumps`); prey, hunters and giants likewise (merged ones become prey). Carriers and toxic cells stay as they are (proposal: a carrier keeps its mutation).
- The reloading food grid leaves the screen as it was alone (`keepClear`); nothing divides or clumps for 5 s after a reorganize (`SETTLE_AFTER_FUSE`, proposal).
- Card redone (look is a proposal): the model under a round lens, drawn with the 2D painter (the in-game liquid look differs slightly), red for toxic, gold for finals. A final shows your main cell with a gold rim (proposal).
- Tests: 502 pass. Browser: three reorganizes, no new food on screen; divisions are held for 5 s; re-measured, no new enemies on screen in that time either. Cards checked for mutation, toxic, hyper and final. Not playtested.

### 2026-12-07: entry 142, the Mutations page and its cards (0.33.0, branch `origin-tiers`)
- Owner: rename Discovered to Mutations; hybrids at the bottom; no overlapping text; remove "not really a main" from Plague; clicking a mutation opens the popup.
- The page scales down as a whole until it fits, and long names shrink to their slot. A click on any node (also in a generation's tree) opens the find card; it replaces the hover card at the foot of the page (proposal), so how each final is reached is no longer shown anywhere in game.
- The card's model uses the true colours even while the opening is still white. Pausing from ALONE or HUNT shows the sign in place of the model.
- Tests: 502 pass. Browser at 800×600 with everything found: no overlaps, card opens. Not playtested.

### 2026-12-07: entry 143, carrier and trap sizes (0.33.1, branch `origin-tiers`)
- Owner: carriers are too small after a reorganize; toxic traps are too big.
- Traps still used the pre-mass-system sizes. They now spawn by mass like everything else: `spawnMass.trap` 250-500, growing 1.1x a tier (proposal).
- Carriers shrunk by a reorganize stayed and counted toward the limit, so no full-sized one came. They now wither 5 s after the reorganize (proposal; the other choice was leaving them small) and do not count.
- Tests: 504 pass (2 new). Browser, four reorganizes: carriers 2.2-3.3 times your size, new traps 1.7-2.5. Not playtested.

### 2026-12-07: entry 144, a mutation is needed to reorganize, dull removed, new finds pointed out (0.34.0, branch `origin-tiers`)
- Owner: no reorganizing without a mutation, so remove dull; a new mutant pulses and its DNA slot lights.
- `mutationReady`: a duplicate must carry a kind the tree can take. Not asked of the opening's reorganize or once four leaves are written. Dull is removed (old generations drop their dull leaves on load).
- Proposal: when `pickLeaf`'s repeat rule would write nothing (only written kinds beside unusable ones), the most common usable kind is written again, so you are never stuck holding a mutation.
- After a first-find card closes, rings spread from the new mutant and the tree lights its slot for 5 s (look and time are proposals).
- Tests: 502 pass. Browser: plain group not ready, ready with a mutation, ring and lit slot seen. Not playtested: whether the first mutation comes soon enough to keep the start moving.

### 2026-12-07: entry 145, clearer opening, toxic lesson, new antidote model (0.35.0, branch `origin-tiers`)
- Merged `main-menu` (Strata title, entry 132) after committing 0.25.0-0.34.0.
- Owner: more on-screen help, a line to the prey, maybe freeze you for the hunter, a toxic lesson and antidote after it, a more obvious antidote.
- Opening order is now food, prey, first, hunter, kill, second, toxic, antidote, carrier, hold. You are held still during the hunter and toxic attacks.
- Proposals: all the wording, marching guide lines and "!" marks (`OpeningGuide.ts`), the lesson numbers (`OPENING`), the lesson cannot be failed, the capsule-and-cross antidote (`AntidoteArt.ts`).
- The opening is no longer text-free (replaces the earlier no-text rule for it).
- Tests: 505 pass. Browser: hunter, toxic, antidote and hold steps seen. Not playtested: pacing and whether the words are enough.

### 2026-12-07: entry 146, big-enemy time limit, quieter opening, antidote back to a cell (0.36.0, branch `origin-tiers`)
- Owner: no title-screen sub-text; shorter intro words, subtler arrows, no circles; antidote still a cell, a bit more antidote-like.
- Owner: big enemies get a time limit; on failure they push duplicates away, wither a couple, grow slightly, progress resets.
- Read as: giants and prey too big to eat (not carriers); "progress" = your damage on that enemy.
- Proposals: 5 s from first touch (keeps running if you leave), grows 1.12x, kept off 2.5 s, ring that drains; mint tint and cross.
- Tests: 507 pass (2 new). Browser: menu, intro, antidote, ring seen. Not playtested: whether 5 s is fair, mainly at later tiers.

### 2026-12-07: entry 147, menu covers phases 1-3 (no game change)
- Owner: menu art below their bar; wants hand-drawn covers per stage; chose flat vintage print; asked Claude to begin the workflow.
- `Documents/design/MENU_COVERS.md`: workflow, style sheet (inks, line, frame, lettering), six briefs. All proposals except the style family.
- Concepts corrected against the stage designs (BREATHE, CIVILIZATION, EXPANSION had not matched).
- `Documents/design/covers/`: `make-thumbs.mjs` draws six SVG thumbnails and `board.html`; `serve.mjs` (port 5180, also in `.claude/launch.json` as `covers`).
- Checked in the browser; HUNT, BREATHE and ALONE redrawn after review. These guide the artist; they are not final art.
- Open: who makes the finals; covers replace the menu columns or sit inside them.

### 2026-12-07: entry 148, stage covers on the title screen (0.37.0)
- Owner generated six covers elsewhere from the MENU_COVERS.md prompts (one sheet) and asked for them in the game.
- `assets/art/covers.webp` (the sheet as given); `src/ui/titles/CoverArt.ts` cuts each art panel (inside the ink rule, rects measured from the pixels), caches colour and grey copies, crops to fill a column keeping a focal point in view.
- Strata draws the cover in place of the drawn stage art; the drawn art stays as the fallback while loading or if the file is missing.
- The sheet is 1024x1536, so each panel is about 293x640: soft when a column opens on a large screen. Per-stage high-res files can replace the sheet later (one rect each).
- Image-generated art: Steam needs an AI content disclosure on the store page if it ships.
- Tests: 507 pass. Browser: grey columns, ORIGIN and ALONE in colour on hover, no console errors. Not checked on the exe in fullscreen.

### 2026-12-07: entry 149, cyanotype covers and a switch (0.38.0)
- Owner: a button to switch between the print covers and new, simplified covers (1-2 colours, very patchy and grainy, after a cyanotype of birds they sent); smaller title.
- `src/ui/titles/CyanCovers.ts` paints each cover once in code (640x1400): silhouettes as ink density, paper cut back out, printed through a patchy density field with grain, pinholes, splatters, brush edges. One Prussian-blue ink; rust only on ORIGIN's cell, HUNT's mouth, BREATHE's sun and the rocket flame. All proposals.
- Painted one cover a frame so the title never stalls. `CoverArt.ts` now holds two sets; choice kept in localStorage (`flow.coverSet`), cyanotype first (proposal).
- Switch: stacked-cards mark plus the set name (PRINT / CYANOTYPE), bottom-left beside the gear. A comparison tool in the player menu: decide later whether it stays, moves to settings or goes.
- Title wordmark 58 to 44 units, moved up a little.
- Tests: 507 pass. Browser: both sets, the switch both ways, no console errors. Asleep columns are quite dark for the paper covers (not tuned).

### 2026-12-07: entry 150, new cyanotype designs, no hover zoom (0.39.0)
- Owner likes the ORIGIN and ALONE cyanotypes; asked for new designs for the other four, a red triangle on ALONE, no zoom on hover, a little blur on hover.
- What the two liked covers share, applied to the rest: mostly bare paper, faint overlapping exposures, one solid shape, one rust focal point.
- HUNT: a shoal fleeing up-left with a huge faint shark shadow below, one rust fish. BREATHE: a pressed-fern print, grass, rust sun, birds. CIVILIZATION: a city exposed three times over, a small rocket with a long faint trail and rust flame. EXPANSION: a star chart (orbits, rays), ghost spiral, the relit constellation, a rust eight-point star. All proposals.
- Cover scale is now fixed by screen height and the widest a column gets, so opening a column reveals more instead of zooming. Woken covers are drawn with a 1.1 px blur (proposal).
- Tests: 507 pass. Browser: all six, hover on ORIGIN, BREATHE, ALONE, no console errors.

### 2026-12-07: entry 151, cyanotype only, depth of field, title bar (0.40.0)
- Owner: remove the switch, keep only the cyanotypes; keep the hover blur but not over the red; a "funky" depth of field; a black bar at the top behind the title.
- `CoverArt.ts` is cyanotype only (sets, localStorage key and the switch in `TitleKit`/`Menu` removed). The old print sheet moved to `Documents/design/covers/print-sheet.webp`.
- `paintCyanCover` now also returns the rust plate and its weighted middle. A woken cover is a tilt-shift: focal plane through the rust, tilted ±0.22 rad alternating per cover, sharp band, 1.6 px then 5 px blur, a 3 px red/blue split in the far blur, the rust laid back sharp on top. All values in `DOF` (proposals).
- Strata: a 132-unit black bar (proposal) with a faint rule at its foot holds FLOW; columns start below it.
- Tests: 507 pass. Browser: bar, ALONE and HUNT hover checked, no console errors. Locked stages stay grey, so their depth of field is barely seen.

### 2026-12-08: entry 152, ALONE: the grid (0.41.0)
- Owner: continue to the ALONE update in ORIGIN_ROADMAP.md section 8. Built it here on `origin-tiers` (the roadmap allowed its own branch; nothing could be committed to start one).
- `AloneSim` rewritten: moving fills each cell crossed (every cell, even on a long frame), never two squares in a cell; speed picks the colour band, direction shifts it ±0.35 step; re-entering a square deepens it (6 steps max).
- Echoes: a 4–9-cell block round a recent square copied 9–24 cells away, pale, with 20% missing and 4% shifted, both growing with each echo; only into empty cells; crossing one makes it yours. Silent.
- `AloneStage` rewritten: warm-white page, hairline grid only within ~5 cells of the pen, squares with a 1.5-unit white gap, pop-in 0 → over → 1, faint grain (0.14), pen ring plus the current cell outline.
- Fold: the drawing is painted into one square picture during the hold, shrinks to a cell-sized square tinted with its average colour, then stays as the new page's first cell (`plant`). Music: `layersFor(count, seconds)` thins after 5 min.
- Removed: shapes, phrases, symbols, rings, click scatter; `AloneInk` trimmed to grain and `rnd`. All numbers proposals.
- Tests: 505 pass (12 new grid tests replace the 14 shape tests). Browser: drawing, colour shift, an echo, the full fold and the planted square; no console errors. Feel, colours and audio need the owner's playtest.

### 2026-12-08: entry 153, studio logo, title tidy, ALONE again (0.42.0)
- Owner: remove the title bar, smaller FLOW, a "Ticky Studios" logo at launch (small white writing on black, right side), grey out the unplayable covers, remove the grid and echoes from ALONE and make it "more shapes, randomly trailed around the cursor", random sizes and kinds, random colour at the start, clicking to control it.
- Logo: pure HTML/CSS in `index.html` so it shows before the game loads; fades in at 0.5 s, out at 2.9-3.8 s; a click skips it; not shown on `?stage=` links. Timing is a proposal.
- Title: bar removed, wordmark 44 to 36 units. Playable covers show the plain print in colour at rest (0.75) and the depth of field on hover; locked ones stay grey under a 45% veil and no longer wake (proposal for the at-rest colour).
- ALONE: `AloneSim` drops 1-3 shapes every 16 units travelled (more when faster), 9 kinds, radius 3-30 skewed small, landing within 46-86 units of the pen, colour = current hue +-16 deg with random saturation/lightness. Click: `recolour()` moves the hue 70-220 deg, with a ring of the new colour and a chord. Pen ring has a dot of the current colour.
- Fold back to the confirmed version: the drawing zooms to one pixel that becomes the cursor. The grid version is in commit 686d016.
- Tests: 502 pass (9 ALONE tests replace the 12 grid ones). Browser: logo, title, drawing, click recolour and the full fold; no console errors. Feel and audio need the owner's playtest.

### 2026-12-08: entry 154, ORIGIN spread out and polish (0.43.0, branch `origin-spread`)
- Owner: everything too compact; spread things out so each is a choice and play is more relaxing; more focus on the main cell. Plus caustic light, tiny particles, eating feel, giants trembling and darkening, an eased background change, emptier starting backgrounds.
- Counts (proposals): prey 88 to 34 (max 230 to 120), hunters 32 to 12 (+2 a tier, max 50), carriers 3/6 to 2/4, toxic 3/16 to 2/8, traps 2/9 to 1/5, clumps 0.45 to 0.3; food density 4.3 to 2.6 in clusters of 9 (was 6), sparse chunks 0.35 to 0.55.
- Spacing: `roomy()` tries 7 spawn spots and takes the one farthest from hunters, giants, carriers, toxic cells and traps (prey also keep off prey), weighted by zone so zones still decide where things gather. A lone hunter guards a food patch 35% of the time (scaled by the zone's food), with a 140-unit leash (`Enemy.post`).
- Backdrop shader: tileable water caustic (amount 0.09, 700 px cells), specks at three depths riding the layers, a pool of light round the main cell (rest dimmed 22%), and a 3.5 s crossfade to the new tier's layers. Starting tier paints half the pours and fewer dust motes.
- Eating: cells gulp (1.08 to 1 over 0.18 s); bites within 0.7 s climb a pentatonic scale. Giants under siege darken toward red-black and tremble, growing to the end of `siegeTime`.
- Tests: 502 pass; five tests measured the old crowding and were updated (ahead-of-you count scaled to the new target, toxic cells >= 2, zone food measured beyond the starting patch, regrow test without guard food). Browser: background, caustics and focus checked; eating, giants and tier fade not seen live yet.

### 2026-12-08: entry 155, cyanotype mode (0.44.0, branch `cyanotype-mode` off `origin-spread`)
- Owner: a cyanotype mode for ORIGIN and ALONE that completely redoes the visuals, like the menu covers.
- `src/core/rendering/Cyanotype.ts`: a WebGL 2 overlay that reprints the finished frame each frame (from the ORIGIN GPU canvas or the 2D canvas, whichever is shown): luminance to ink (ORIGIN as a photogram, dark = paper; ALONE light = paper), warm saturated colours to rust, the covers' density field at three scales, boiling grain, pinholes, paper stain, a ragged brushed border. Colours are the covers'.
- Settings: `cyanotype` (off by default), a Cyanotype toggle on the settings page. Hidden while a menu is open. No stage code changed, so rules and input are untouched.
- Tests: 503 pass (one new settings test). Browser: ORIGIN and ALONE printed, settings row shown; no console errors. Not checked: a busy ORIGIN scene with hunters and giants, the ending, performance on a slow PC (one full-screen texture upload per frame).

### 2026-12-08: entry 156, three styles (0.45.0, branch `cyanotype-mode`)
- Owner: a selection instead of a toggle with a third option: Normal, cyanotype only in the background (much more subtle), and full Cyanotype; in full mode show more of the mutation colours, change the dark and toxic backgrounds, much thinner border.
- Settings: `cyanotype: boolean` became `style: 'normal' | 'background' | 'cyanotype'` (0.44.0's saved `cyanotype: true` reads as 'cyanotype'). The settings row shows the three names, the chosen one lit and underlined; a click cycles. `src/core/rendering/Style.ts` shares the choice with the stages.
- Background (proposal numbers): ORIGIN's Backdrop shader retints the water as a dark cyanotype (deep blue ramp keeping brightness, patchy density, grain; toxic tea-brown, dark deeper, light paler) mixed in at 0.6. ALONE draws a baked cyanotype sheet (cream, stain, soft pale-blue patches) instead of flat paper.
- Full print: saturated bright colours keep a muted version of their hue (0.85 ORIGIN, 0.3 ALONE); water wash lighter (ink from lum 0.1 to 0.42); zones passed from Backdrop (`zoneShot`) as a texture: dark = heavy deep-ink wash, toxic = tea paper and brown ink wash, light = paler. Border band about a third as wide.
- Tests: 503 pass (settings test rewritten for the three values). Browser: all three styles in ORIGIN (light, toxic, dark zones) and ALONE, and the settings row cycling, checked. Not checked: busy scenes, the ending, slow-PC performance.

### 2026-12-08: entry 157, reorganize burst, DNA card, Cyanotype by kind (0.46.0, branch `cyanotype-mode`)
- Owner: longer studio splash with smaller "Studios" and a texture; bigger reorganize; a first-reorganize DNA popup; better opening text; Cyanotype recoloured (your cells red, prey and food blue or black, dark zone slightly darker blue, toxic slightly green, background pictures visible, everything recognizable); no whole-screen copy each frame.
- Splash (`index.html`): TICKY with STUDIOS smaller, fades in from a blur, a rule draws in, SVG film grain, warm light, vignette; out at 5 s, removed at 6.4 s.
- Reorganize: `drawBursts` (screen space, added as light): core flare, 14-28 rays, two shockwaves to past the screen edge; a little more kick and shake. DNA card `info:dna` (Discovery.ts, helix in the lens), once per save, at the first reorganize outside the opening.
- Opening: `Guide.hint` added; each step is a heading plus a why line (OpeningGuide.caption: spaced heading, rule, quieter line on a soft wash). Wording is a proposal.
- Cyanotype: `src/core/rendering/Cyanotype.ts` (the per-frame screen copy) removed. CellLibrary tones designs by kind (`CyanTone.ts`: red, blue, black, umber, violet with mutation marks, moss). Backdrop `uPrint`: photogram of the water on paper with light texture, zone paper tints. Finish pass: no bloom or contrast curve on paper. ALONE paints shapes in ink on the cyan sheet with a thin border, tiles repainted when the style changes. All colours proposals.
- Tests: 503 pass. Browser: splash, opening caption, burst (normal), DNA card, Cyanotype in light, dark and toxic water with every kind on screen, ALONE Cyanotype. Not checked: the burst's look on paper (light effects are faint there), boss and ending in Cyanotype, the microscope intro (stays normal colours).
- Fix (owner: no splash in the exe): the window shows at its first paint, after the start-up work, so the CSS-timed splash had already played. It now starts two frames after drawing begins (class `go`).
- Owner: the mouse could move onto another monitor; only completed generations in the lineage; the lineage tab should just say hyper-mutations. FLOW.exe now re-captures the pointer itself (page POSTs `/__window/capture` at most every 1.5 s while playing and not captured; main.cjs runs `window.flowCapture()` as a user gesture, also on window focus). `worthKeeping` = reached a final hybrid; older incomplete entries are dropped on load. Mutations page heading "HYPER-MUTATIONS WITH AN ABILITY" -> "HYPER-MUTATIONS". Untested on two monitors (needs the owner).
- Owner: make all models match the Cyanotype style, using the ORIGIN cover and the background; cells as little blobs of ink leaking ink. Liquid shaders `uInk`: no volume, rim light or brush; pooled dark rim, paler mottled middle (like the cover's cut-out cells), printed density, pinholes; edge 1.6x softer and 3x more ragged; the cut pass's shade becomes a fibrous ink bleed (red round your cells, blue round the rest). FxLayer `uInk`: food a ragged ink drop, every shape mottled and grainy, wakes blotchy and feathered. OriginStage `stains`: drops left behind moving cells and enemies at irregular spacing, soaking in and fading over 5-9 s (max 900). Red toned rustier, toward the cover's. Proposals throughout; checked in the browser up close; the boss, the ending and a busy late run not checked.
- Owner: not changed enough, totally redo every model as ink blobs (watercolour blot and lemon cyanotype references); also a document listing every model. SHADE `inkBody`: shape normalised to the rim, pale fbm wash of the body colour, off-centre pool of skin pigment with a feathered noisy fringe, optional inner water line, dark tide line, marks/nucleus/eye as blooms, granulation; bridges as half-dried ink. Ink kinds: red (you), blue (prey), black (food), umber (hunters, giants), violet (carriers), moss (toxic). Doc "Every model in FLOW" written (with an open question on boss inks). Tests pass; bosses and ending in ink not checked.
- Owner: models pop out too much in Cyanotype, it should always look like one smooth image; the models doc should have images. Ink cells now blend by multiply (shade mesh `blendMode` multiply, the cut pass no longer covers the print): the blot passes on what it lets through of the paper (`col / INK_PAPER`, strength `INK_STRENGTH` 0.8), its edge soaks (alpha 0.45 at the rim), tide line halved, bleed halo 0.22 -> 0.09. Fx meshes (food, drips, wakes, parts) multiply too; light fx colours go down as mid-tone ink; carrier plates in the carrier's own ink, no rivets. Doc: Normal/Cyanotype pictures of 13 models (bosses placed by hand, no arena or shield). Proposals; checked in the browser; a busy late run not checked.

- Gameplay update brainstorm (owner): the main sets the playstyle, supports add abilities, every main can beat every boss, enemy states (infected especially), support pairs get small abilities, abilities fire on their own (right click only if needed), fewer and slower enemies, mimic/spitter/thief. Shell keeps toxic enemies off but is weak to projectiles; a spikes hyper kills toxic fast. Notes in `design/GAMEPLAY_UPDATE.md`; full proposed ability list and combinations in the doc "FLOW mutation abilities and combinations". Nothing built.
- Owner: spikes and shell should not counter toxins on their own; it comes from a hyper-mutation with a new support, Antibody. The doc and the design note now have Antibody: Lancet (spikes + antibody, kills toxic fast), Mantle (shell + antibody, keeps toxic enemies off, weak to projectiles), Vaccine, and five support pairs. Quils and the shell leaf lost their toxin roles.
- Owner: Antibody pushes toxic enemies away (its leaf ability; passive a small push). Doc and design note updated.
- Owner: Infected is a plague-build state only; the cleanser leaf cures but does not convert, conversion comes from its hyper-mutations. Doc rows changed: cleanser leaf, Panacea, Halo, Purger, Lancet, Phage, the Purger + Halo combination.
- Owner: hyper-mutations level up to 3 (not duplicates, not leaves). Proposed: level from kills of enemies in the hyper's state; shown by shape in the DNA tree and on carriers. Added to the doc and design note.

### 158. 0.47.0 Gameplay update part one (branch gameplay-update)
- Owner: start the gameplay update on a new branch. Pacing (owner: fewer, slower enemies; numbers proposals): preyBase 34 -> 18, preyMax 120 -> 60, hunterBase 12 -> 6, hunterPerLevel 2 -> 1, hunterMax 50 -> 25, toxicMax 8 -> 5, prey and hunter speeds about 0.75x, enemyMaxSpeed 420 -> 320, enemySpeedPerLevel 0.15 -> 0.1.
- Antibody (owner): new support (defence), stat `repel` pushes toxic enemies and toxic minions away (`repelToxic`, repelRange 120, repelSpeed 120; passive 0.25). Carriers can hold it once a main is written.
- Hypers: Lancet (spikes + antibody, `lance`: kills toxic on touch, immunity 1), Mantle (shell + antibody, `mantle`: toxic enemies kept mantleRange 140 off its edge; projectile weakness waits for projectiles). Vaccine, Serum, Beacon, Filter, Phage, Inoculum named, no abilities yet (support-pair abilities are the next step).
- First state combination (proposal): Harpoon holds what it clings to (Held); Quils prefers Held enemies and shrinks them twice as much.
- DNA icon for antibody (a Y); lineage list. Tests 505 pass (antibody push, Mantle barrier, pairs). Checked in the browser: push and Lancet kill work. Not done: Antibody's own look (it reads as a plain duplicate), Vaccine's ability, support-pair abilities, Gathered and Wounded states, new enemies.
- Owner: a lab setting that spawns things naturally, as when playing. World > Spawning: natural restores the game's own start levels, zones, currents and hunger (saved before the lab quietens them); off brings the quiet lab back. Checked: prey, hunters, carriers and a giant spawn.
- Owner: reorganize clumps at once (`clumpNow`: food and duplicate clumps merged instantly, food at the mass-weighted midpoint, no pulse); plague replaces every leaf with plague and every hyper with Outbreak (DNA in `applyLeaf`, living group in `plagueTakeover`); lab Tools > Discoveries > Unlock all (`allFinds`, 58 finds). Unlock all stays in the lab, not the Lineage tab (developer tools are lab-only). Checked in the browser: Unlock all saves 58 finds. Instant clumping not watched in play yet.
- Owner: hypers bigger than plain duplicates. `hyperMassScale` 1.5 (proposal): plain duplicate 67-133 mass, hyper 100-200, main 118-237 at the start (checked in the browser). Range stays max = 2 x min. Quils reach 6 -> 10 radii (proposal). Open: a model of its own for each hyper, built from its two kinds (today: first kind's body and colours plus both kinds' parts).
- Owner: hypers hand-designed, support pairs generated from parents. `liquid/HyperForms.ts` (24 hand outlines, ids 20+; generated outlines 100+, dice from the pair), `HyperLooks.ts` (look table: outline, tint, faces-ahead; hand parts in `drawHyperParts`; support-pair colour mixed from both parents, both kinds' parts kept). Tint 0.75 (generated 0.65): weaker washed out under the blue liquid. Hive, Rabid, Ravager counted as hand-designed (proposal). Antibody's own parts: Y marks. Test `hyperlooks.test.mjs` (509 pass). Seen in the lab grid: all 38 distinct; looks are first-pass proposals for the owner's playtest. Cyanotype not checked.
- Owner: hypers slightly bigger (lab spawns them at the hyper range: radius 7.7 vs 6.3 plain at 1.5) -> hyperMassScale 1.8. Quils shots visible (hyper event carries target and shooter radius; view flies a needle 0.12 s, then a spray 0.18 s; rules still instant). Innards kept inside (Outbreak buds, Bloodletter blood, Coral polyps, Purger mouth, Rabid foam). Cyanotype trail: drip dots replaced by `inkTrails` drawn with `WakeBatch.addInk` (per-point width: thin when fast, pools, sideways wander, spreads and fades as it dries, tide line in the wake shader); wakes off in Cyanotype. Tendril threads sag, sway, fade. Liquid polish beyond these: waiting for the owner to point at specifics.
- Owner batch: lineage nodes draw the real model (`drawPortrait`, now with the whole hyper from `complexOf` and a shaped body from `formRim` via `portraitBody`; glyph fallback when no ORIGIN stage). Ink trail subtler (alpha 0.2, 55% toward paper, spreads 2.4x as it dries, feathered edge breaks up as it fades). Menu: covers monotone until hover for every stage (lit 0); column tops Cyanotype blue (CYAN_EDGE/WASH in Strata). Full-speed lines: stirred air motes stretched by speed x 0.16; capped at 2.5 sizes and fainter (assumed cause, check in play). Left click huddles the group (huddleSqueeze 0.35 for huddleTime 1.6 s, proposals). Hunger lines only for `hungry` wanderers, not lured, dashing or frenzy-kind. Vaccine sits under Support pairs in the lineage (it has no ability yet).
- Owner: ink trail more liquid, caustic, dissolving. Cause of the sucked-up look: a 140-point cap cut the tail at speed; now only age removes ink (cap 600, points every 0.5 r). Wake data carries dryness (stride 15, aDry); the shader gets world position and time (uCam) so the noise is pinned to the world and drifts; drying ink turns into caustic filaments and spreads to 4.2x. Seen in the browser at full speed only; feel needs the owner.
- Owner fixes: ink has no drying (no caustic, life 1.3 s, widens 2.2x as it disperses). Hunger line only while the duplicate is on screen. Births: the main cell already rolled 50/50 (checked: Quils 142 / Harpoon 158; Outbreak 150 / plague 150); the group drifted because a duplicate's daughters copied the parent, and Outbreak divides fast and in threes. Now a daughter of a parent carrying something the main births rolls from the main's shares (daughterMutation; proposal, the old rule was copy). Test added (510). Tutorial slower: pop-ups stay at least 3.5 s, fade 0.6 s; pause 0.8 -> 1.5, popDelay 1.1 -> 1.6, poisonedFor 1.8 -> 2.8, fogFade 1.8 -> 2.4. Not played through.

### 159. 0.48.0 Mass thresholds (branch mass-thresholds)
- Owner: a reorganize adds the duplicates' mass to the main cell, whose new mass is the top of its range; no rescale, background or enemy change. A group mass threshold brings the rescale, background, enemies and camera; the scale resets; each threshold 15% higher; one threshold per reorganize at most; duplicate cap 50 + 25 per threshold, max 250; reorganize without mutations again (`fuseNeedsMutation` false).
- Rules in `MassRules.ts` (pure, `massrules.test.mjs`): duplicate range [dMin, dMax0 * sqrt(top/top0)]; main range [top - max(dMin, w0 * g), top] (rule A); threshold top0 * 10 * 1.15^era (was 3.33; owner: much higher); crossing scales mass by top0/T, capped at half the next threshold (`thresholdCap` 0.5, proposal: 0.98 let the next reorganize cross at once). Maths in MASS_AND_GROWTH section 0.
- OriginSim: `era`, `mainTop`, `cellCap`, `threshold`, `groupMass`, `reorganizeCrosses`, `stepsUp`; tier, spawn ranges, boss, parallax and background preview follow the era. Hunger and the reorganize need still follow each reorganize (proposal, keeps the cycle pacing). After a reorganize the main cell sits just under full, so it sheds only on its next meal (else the gain split off at once).
- Tests 518 pass (legacy per-reorganize tier test runs with `thresholds: false`; new sim test for under/over the threshold). Lab: group mass / threshold / era row; cap uses `cellCap`.
- Checked in the lab: under the threshold top 237 -> 620, radius 9.4 -> 19.1, no rescale; crossing at 820 / 789 -> era 1, top 246, cap 76; a 5287 group crossed once. 251 cells: 2.8-4.5 ms work per frame. Not played through; pacing of thresholds (10, 1.15) and the main cell's size on screen before a crossing need the owner's playtest. Ink darkening fix still unchecked over a long run.

### 160. 0.49.0 Gameplay update part two: Antibody pairs (branch gameplay-update-2)
- Owner: continue the gameplay update. Next step from entry 158: abilities for Vaccine and the five Antibody support pairs, from the doc "FLOW mutation abilities and combinations" (all proposals, numbers too).
- Vaccine `vaccine`: a toxic enemy in its aura makes the duplicates there immune (resistTime 6 s, every 10 s). The doc had "each enemy it converts"; Vaccine converts nothing (the cleanser leaf does not convert), so it triggers on a toxic enemy coming near (proposal).
- Serum `serum`: cures one infected duplicate every 12 s. Beacon `beacon`: toxic enemies within 260 are pulled at 70/s to a point 160 beyond it, away from the main cell. Filter `filter`: no infection within its aura (in `infect`; aura stands in for "linked"). Phage `phage`: drains toxic enemies it touches (0.35/s, feeds 0.4). Inoculum `inoculum`: every 8 s, cures an infected duplicate in its aura and strips half a toxic enemy.
- Events use the plain hyper ring; no art of their own yet. Tests 522 pass (one per ability). Checked in the lab: all six take their abilities, Serum cured, Inoculum halved a toxic enemy. Not played.
- Left in the gameplay update: the other ten support-pair abilities (Lumen, Siren, Firefly, Wisp, Weaver, Strangler, Mycelium, Lamprey, Tick, Puffball), states Gathered, Wounded, Exposed, Infected, hyper levels to 3, new enemies (mimic, spitter, thief), Mantle projectile weakness (waits for the spitter), bosses.

### 161. 0.49.1 Faster start (branch gameplay-update-2)
- Owner: the game takes a little long to load. Measured: files arrive in 0.15 s; one 4.5 s freeze on the first title frame, all in `paintCyanCover` (0.3-1.9 s per cover).
- Cause 1: the cover canvases were `willReadFrequently`, which keeps them on the CPU, where every blur filter is very slow. Dropped it (CyanCovers `canvas`, CoverArt `layer`); each is read back only once or twice. Six covers: 4566 ms -> about 370 ms.
- Cause 2: the one-cover-a-frame guard used the clock, which moved on while a cover painted, so all six painted in the first frame. Now a flag cleared by a microtask (one per frame task).
- Checked in the browser: longest freeze at start 237 ms (was 4549), covers look the same grey and in colour with the focus on hover; starting ORIGIN has no freezes. Electron launch itself not measured.

### 162. 0.50.0 Start size, lab redesign (branch gameplay-update-2)
- Owner: start the game the same size as in the lab. Measured: the opening ended with main mass 727 (radius 22) against 154 at the start; its practice reorganize added the tutorial group under mass thresholds. Now the intro reorganize (introFuse) leaves the main cell at its starting mass and top. Test added.
- Owner: big lab update (cleaner, more usable, remove what is not needed). Rewrote MutationLab.ts: tabs Group, World, Info, Tools; one mutation picker (Leaves / Hyper-mutations by family) with one card and actions (Birth 1, Birth 3, Whole group, Add to DNA, Carrier); Group box (by DNA, plain, fill, infect, kill, clear, ready); DNA box with the final trees; status chips (fps, ms, duplicates / cap, mass / threshold, era); toggles shown filled.
- Owner: lab duplicates are born as in a division: `sim.labBirth` (pops out of the main cell with a kick, mass rolled in its own range, hyper range for hypers; costs the main cell nothing). Checked: plain 89-132 in 67-133, Quils about 175 in the hyper range.
- Removed (my picks, say if any is missed): the Look switch (old renderers, key P), help texts for retired kinds, "+3 of the top", the HUNT keys note, the long music note. Movement moved from the top of Play to Tools.
- 0.50.1, owner: Group tab simpler and clearer. Three numbered boxes: 1 Pick a mutation (card: name, one line, effects folded; Birth 1 <name>, Birth 3, Give to all or Infect 2 for toxic picks), 2 Group (Birth 3 by DNA, Fill, Ready to reorganize, Kill one, Clear all; plain births dropped), 3 DNA (slots for 4 leaves, 2 hypers, final; Add <leaf>, Bond, Clear; finals folded). Carrier of the picked leaf moved to World. Checked in the browser.

### 163. 0.51.0 Mutation cards: origin, MORE, live demo (branch gameplay-update-2)
- Owner: cards should say how you got a mutation (its two parents for a hyper), and a way to see more: a better description, its stats and percentages, a little video of the ability.
- `FindDetails.ts` (pure): `findOrigin` (hyper: Made from A + B; Happy: a toxic leaf tamed; toxic pairs; finals: how each forms, from finalKindOf; leaves by role), `findDetails` (fuller texts per leaf and per ability, capped stats from describeMutation, a leaf passive line), `demoFoe`, `FINAL_TREE`. Texts are proposals.
- `MutationDemo.ts`: the "video" is a live tiny OriginSim (quiet config) with 4 duplicates of the find (labBirth), 2 plain, food and the foe its ability is for (hunter, prey, toxic), your cell circling; restarts every 8 s; drawn in the lens with the real models via the portrait; decoys, baits, burrs and spores glow; toxic enemies dashed (not colour alone).
- DiscoveryCard: origin line (italic) on every card; MORE / BACK button (Lineage: clickable, hit areas in screen pixels); in a run right click toggles MORE (the mouse may be captured); the larger page shows the demo, What it does, Numbers (two columns only when every line fits), the passive.
- Tests 526 pass (every find has an origin, a description and numbers; every demo runs 10 s). Checked in the browser: in-game card and MORE (Angler), Lineage card, MORE button and BACK (Lancet). Right click in a captured run not tried by hand. In the dev browser I unlocked every find to test the Lineage page.
- Owner follow-up: a hyper-mutation card just says the combination (Glow + Spikes), no further explanation; live demos off for now (DEMOS false in DiscoveryCard; MutationDemo kept, still tested).
- Owner: the origin line only on hyper-mutation cards (not leaves or finals).

### 164. 0.52.0 Support-pair abilities (branch gameplay-update-2)
- Owner: commit, continue the gameplay update. Committed 0.49.0-0.51.0 first.
- The ten support pairs get small abilities, from the doc "FLOW mutation abilities and combinations" (all proposals, numbers in OriginConfig): Lumen lumen (shadow darkness capped at 0.45), Siren whirl (whirlpool among 2+ enemies, 3 s), Firefly lure (lure spores away from the group, eaten = gone), Wisp wisp (drains bleeding enemies in 300), Weaver net (strands to tethered duplicates hold crossing enemies 1.5 s), Strangler strangle (drains held enemies; holds what it touches 1 s, cooldown 5: an addition so it works alone), Mycelium sprout (2 spores where a linked duplicate dies near it), Lamprey ride (cling, bleeding enemies only), Tick tick (a kill near it makes the nearest other enemy bleed), Puffball puff (3+ enemies within 110 shrink 40%).
- States used as they exist now: Wounded = bleed, Held = held, Gathered = a clump check (no state field yet).
- Looks: whirl arcs, net strands, wisp lights, Lumen halo, Firefly lure without a ring (proposals).
- Tests 530 pass (abilities table; Siren, Puffball, Weaver, Strangler, Tick, Wisp, Mycelium). Seen in the lab: Weaver strands draw. Not checked: Lumen against the Umbra, Firefly and Lamprey in play, feel.
- Left: states as fields (Gathered, Exposed, Infected), hyper levels, new enemies, Mantle projectile weakness, bosses.

### 165. 0.53.0 Enemy states: Gathered, Exposed, cues (branch gameplay-update-2)
- Owner: commit, continue the gameplay update. Committed 0.52.0. Next piece chosen from the doc order (mutations, then enemies): enemy states.
- Gathered (proposal): an enemy with 2+ others within 40 of its rim (markGathered each step); moves at 0.7 speed; Puffball also bursts on a Gathered enemy.
- Exposed (proposal): Harpoon (while clinging) and Clam (clamp time + 4 s) crack the shell; drains and Quils take twice as much; Quils aim at Exposed first like Held.
- Cues, shape or motion not colour (proposals): Held ring + pinning strands, Wounded drop trail behind it, Exposed plates breaking off, Gathered chevrons pressing in.
- Tests 531 pass (Gathered clump, Harpoon exposes, Exposed drains faster). Seen in the lab: Gathered chevrons. Not checked: the other cues on screen, the 0.7 slow in play.
- Not done: Infected as an enemy state for plague builds (Pandemic plagued exists; spreading and Outbreak's faster spread wait for the owner on plague balance), hyper levels, new enemies, bosses.

### 166. 0.54.0 Infected, innards inside, lab carriers (branch gameplay-update-2)
- Owner: Infected only from Outbreak and Pandemic (not every plague duplicate). Built stepInfected: Outbreak duplicates infect enemies they touch; an infected enemy passes it to enemies touching it (infectSpread 0.6/s, doubled while an Outbreak lives; infectGap 15); when outbreakTime runs out it dies and returns as a plague duplicate (now with Outbreak too, not only Pandemic: proposal). Cue: boils rising and bursting.
- Owner: innards stay inside the cell. New InsidePen (Pen.ts) pulls lines and fits discs/circles inside the real body outline (formRim with the same turn as the liquid body, 0.84 of it, hunger shrink included). Used for leech, spores, antibody, plague parts (also on pairs and carriers) and the hand hypers Clam, Cocoon, Vaccine, Outbreak, Bloodletter, Burr, Seedbed, Hive, Fortress, Panacea, Coral, Purger, Lancet. Reaching parts (spikes, flagella, tendril threads, Halo, Mantle, Angler, Harpoon, parasite hooks) left as they are.
- Owner: lab carrier of any picked mutation (hyper and toxic too): the World tab button is always shown and sets the carriers mutation to the pick.
- Tests 533 pass (InsidePen; Outbreak infects, spreads, returns as plague). Measured in the browser: all 17 listed mutations draw inside their outline at radius 8 and 40. Seen: Carrier of Puffball. Not checked: killing a hyper carrier by hand, how parts look squeezed at the rim, the boils on screen.

### 167. 0.54.1 Innards follow the real edge, gentler stretch (branch gameplay-update-2)
- Owner: spores, tick and others still poked out; the stretch at speed looked poor. Cause of the first: 0.54.0 clamped to the resting outline, but the shader stretches the body (1 + 0.7 s along the heading, 1/sqrt sideways), adds waves and the soft-body rim.
- LiquidPack now keeps each bodys final rim, heading, stretch and radius by key (EDGES, edgeReach = the shaders local frame turned round); InsidePen uses it in play (0.8 of the edge), the resting outline in portraits.
- Stretch: 1 + 0.35 s (was 0.7); the 3- and 5-waves calm with speed (were growing with it); painted fallback 0.3 (was 0.5). Proposal for the owners playtest.
- Measured in the lab while moving (stretch 1.35): every innard of Clam, Firefly, Lamprey, Puffball, Tick, Vaccine, spores at 0.80 of the real edge. Seen: fast duplicates are rounded drops.

### 168. 0.54.2 Motion as pushed liquid, Cyanotype intro (branch gameplay-update-2)
- Owner: stretching should read as liquid pushed as you move quickly, not the model stretched; a little more noticeable than 0.54.1. Stretch now 1 + 0.12 s (painted fallback 0.15); the motion is in the rim (LiquidPack): front pressed flat (-0.12 s cos^2), sides swept back (+0.2 s sin^2 behind), a soft tail (+0.55 s back^3) with a ripple running down it; the drop term at 0.3 of before. The core stays round. Innards follow it (EDGES).
- Owner: the ORIGIN intro (Microscope) in the Cyanotype look: the glass pass prints it (light = Prussian-blue ink, dark = paper, grain and density like the waters print), and the black fill and the no-WebGL fallback use paper and ink. Normal look unchanged.
- Tests 533 pass. Seen in the lab: moving duplicates with a blunt front and a tail. Seen: the intro printed in blue on paper (two frames). Not checked: the end of the intro into the opening in Cyanotype, the motion in a real run.
- 0.54.3 (owner): the intro is printed in every look (uPrint always 1, paper fill); default look Background (DEFAULT_SETTINGS.style; a saved choice is kept, an unknown value now falls back to Background). Test updated, 533 pass.

### 169. 0.55.0 Growing big (branch gameplay-update-2)
- Owner: mass / main cell update. (1) Duplicates keep closer as you grow: slotPosition measures spacing, roam, sway, hops and the trail in u = (r / g) g^0.35 (g = main growth this era, growthOf(top)), from the main cells rim; same as before at g = 1. (2) A big main cell swims slower: handling.scale times bigSlowdown = max(0.75, 1 / (1 + 0.12 (g - 1))). (3) Mass cap 10,000 (MassPlan.massCap; reorganize never sets the main cell above it). (4) Big main liquid: the rims lumps scaled by 1 / (1 + 0.35 (g - 1)) and smoothed up to 3 passes (LiquidBody calm, smooth); the dents and corners at g 6 are gone. (5) Main cell look from its hyper-mutations before a final: tint toward their colours (0.35, two: 0.45 mixed), the newest ones outline at half strength (formMix), its hand parts at 0.8 size.
- All numbers and looks are proposals. Tests 535 pass (cap; closer and slower). Seen in the lab: a 9,400-mass main cell before and after the smoothing, the group closer, the main cell with Quils. Not checked: feel of the slowdown, every hyper on the main cell.
- Owner follow-up: the main cell's hyper look stronger: tint 0.7 (two: 0.8), the full outline (formMix 1, applied after the big-cell calming so it is not softened), parts at full size. Seen in the lab: Coral on the main cell.
- 0.55.1 (owner): Ticky Studios splash centred (mark, rule and glow); the ORIGIN intro fades to black (the eyepiece edge and the end fade multiply the printed colour; the fill after it is black). Main cell look: each hyper-mutation is half of it. One hyper: half its tint (k/2) and its outline at 0.5, the rest your own look; two: their colours averaged at their own full tint, both outlines at 0.5 (LiquidBody form2, formMix2, spin2), both hand parts drawn. Seen: centred splash, black after the intro, Coral alone and Coral + Quils on the main cell.
