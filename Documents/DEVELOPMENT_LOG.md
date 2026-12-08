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
