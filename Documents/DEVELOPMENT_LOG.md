# FLOW: development log (live)

Keep under ~100 lines. New entries: 5–10 lines at the bottom; roll entries older than the current phase into `_archive/DEVELOPMENT_LOG_HISTORY.md` (entries 1–124 are there).

## Status
- Version 0.20.3 on branch `origin-birthing` (0.18.0 in `main`) (`package.json`; tag `v0.10.0` marks the older approved build).
- ORIGIN feature-complete but no ending and no full playtest since the roadmap build.
- HUNT built, untouched since 2026-12-02. ALONE prototype built. BREATHE, CIVILIZATION, EXPANSION not in `main`.

## Decisions in force
Design decisions live in `design/`. Process rules live in `CLAUDE.md`.
- Handling: `smooth`, top speed 1060 (owner); values in `src/core/handling/SmoothMotion.ts`.
- ORIGIN balance (from logged playtests; proposals, values in `OriginConfig.ts`): very large hunters rare (`giantChance` 0.04), `hunterSize` ≤ 2.5, `divideShootChance` 0.1, `hunterSight` 360, `divisionCostBase` 5 (+2.5/level). Why: hunters took most duplicates.

## Current code state
- Modules: `CODEMAP.md`. Tests: `npm test` (`tests/`).
- Last recorded run: 485 pass, 0 fail (entry 126).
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
