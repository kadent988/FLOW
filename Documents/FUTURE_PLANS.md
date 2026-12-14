# FLOW: future plans (post 0.55.1)

The one place for what is not built yet. Built work: `DEVELOPMENT_LOG.md` (live) and `_archive/`. Merged 2026-12-09 with the rest of the gameplay update, the old ORIGIN roadmap and open items from the log.

Written 2026-12-09 from a design discussion with the owner. Labels follow the project convention: **Confirmed** (owner decided), **Proposed** (Claude's suggestion, not locked), **Open** (needs a decision). Nothing here is built.

---

## 1. Update order

**Confirmed (owner 2026-12-09, reordered)**
1. **Gameplay update 2: enemy states and new enemies** (the open part of section 7: new enemies, hyper levels, enemy states).
2. **Music update.** Redo the toxic song (done 0.62.0-0.62.1); write new songs so each boss has two (done 0.63.0: Acid Bloom, The Rampart, The Hush; a third each in 0.65.0: Glowtide, Summit, Lantern); write three boss-fight songs.
3. **Meta progress update:** the replay and progress layer (sections 2-4).
4. **Animation, Look and Ability update.** Polish the mutations, hyper-mutations and finals: how they move, how they look, what they do. Paused; audit (archived, `_archive/UPDATE1_AUDIT.md`): 16 of 17 ability events share one ring, ten support-pair hypers have no hand-built parts, continuous abilities give no signal.
5. **Gameplay update 3: bosses** (the boss fight, boss minions and visuals, every boss beatable from every main). Boss update 0.83.0 (branch `boss-update`): phases, attacks, staging; needs playtest; since 0.100.0 the final hybrid calls the boss.

**Proposed**
- Include a balance pass in the Animation, Look and Ability update, using run logs, since 38 hypers will not all be equal.
- Side effects of the new order, for the owner to confirm: boss songs (item 2) are written before the boss roster is final, and the replay layer (item 3) is built before the boss fight it builds toward (section 2).

**Confirmed (2026-12-09)**
- Music count: 3 bosses x 2 songs = 6 songs (the toxic song redone plus new ones), plus 3 boss-fight songs.

---

## 2. ORIGIN as a replayable run

**Confirmed**
- Beating ORIGIN once unlocks the next stage (unchanged: the story path stays linear).
- Replaying ORIGIN works like a roguelike: roughly **20 minutes** to gather duplicates, assign DNA and build a group, then a boss fight. (Owner 2026-12-09: 20 minutes is the more accurate figure; the design doc's ~10 should be updated.)
- The main game is the replayed mode.

**Proposed**
- Write down explicitly that replay is a separate, optional layer on top of the linear path, so it does not break "no resets".
- Build variety (which main, which pairs, which final) is the replay value; the boss is the test of the build.
- Modifiers (for example, "more toxic water this run") are a cheap source of variety without new art.

**Open**
- Does the first story run differ from replays?
- Skip the opening and intro after the first win?
- **Endless mode:** owner unsure. Concern: ALONE is already the endless stage. Alternative: a harder "ascension" run after beating the boss.
- The boss fight comes with the final hybrid since 0.100.0 (log entry 234), not playtested; it is on the critical path, since the run builds toward it.

---

## 3. Mutations and discovery

**Confirmed**
- No gating of hyper-mutations. Mutations stay **discoveries**: the Mutations page and first-find cards remain a record.
- New mutations could come later from **bonus levels** or a **boss reward** (only if those are added).

**Proposed**
- Everything is playable from the start, so first runs have full variety.
- Mastery marks (not locks): beating a boss with a given final marks that final on the Mutations page.
- Discovering many hypers can be a visible milestone on the tree (section 4).

**Rejected (for now)**
- Gating hypers behind in-run items; a currency; stat-upgrade meta-progression (stronger cells, more starting mass). Reason: extra rules without tutorial text, weaker first runs, and it conflicts with one shared handling and balance.

---

## 4. The tree: "stage 0"

**Confirmed**
- A **tree** (inspired by Viridi) with its **own tab from the main menu**.
- It **grows slowly from run progress in any stage of FLOW**.
- **No currency.** You do not spend anything; it simply grows from play.
- Customisation unlocks: **pots, pins, styles, variations, decor**, and maybe eventually **new trees**.
- **3D**, with a camera you can rotate around it.

**Proposed**
- The tree is a mirror of play, never a chore: it grows from what you do, not from waiting or tending.
- Growth sources (to tune): runs finished, bosses beaten, stages cleared, discoveries made.
- Rewards are cosmetic or sideways (looks, decor), never stronger numbers.
- Early on, only ORIGIN feeds it. Other stages add sources as they are built.

**Open**
- Where it sits in the design (the owner is not sure yet). Menu change: a new tab beside or behind the Strata title screen.
- Does ALONE feed the tree? Owner (2026-12-09): it probably gives little, not decided. ALONE has no progress by design; at most a small contribution, or none.
- Build the tree before HUNT is further along, or wait so it has more to show?
- Demo built 0.68.0 (lab, Tools): Canvas 2D projection, no library. Second demo 0.69.0 with three.js (owner asked; dependency added) and three systems: growth (trunk, about 200 runs), branches (buds, own age, shedding), leaves (budget from runs and finds, seedling in leaf). Rebuilt 0.71.0 as a progress-driven procedural tree (branches from branches, buds that unfold, save and restore, shape and density controls). Which demo to keep is open.
- **Technical risk:** a rotatable 3D tree needs WebGL, the same question as the Earth globe. Run it as part of (or alongside) the globe spike. Any library, such as Three.js, needs approval first; `pixi.js` is already approved for 2D only.
- Save data: the tree needs persistent storage that survives across runs and builds (browser storage and the exe).

---

## 5. New bosses and songs

**Confirmed**
- New bosses can be added later, each with **new songs to unlock**.

**Proposed**
- Boss songs unlock on first defeat and become playable in the tree's tab or a music list.
- More bosses give the replay layer fresh exams for existing builds.

---

## 6. Conflicts with the current design (owner to confirm)

| Existing rule | Effect of these plans |
|---|---|
| Linear stages, no resets | Replay is optional and separate; the story path is unchanged. |
| No HUD / the world is the HUD | The tree lives outside play, in the menu, so it is compatible. |
| ALONE has no progress | It could feed the tree, or stay out of it. Open. |
| ORIGIN about 10 minutes | Replay runs are about 20 (owner). Update `design/stage-1-origin.md` and the stage table in `design/CORE.md`. |
| Title screen is six stage columns | A tree tab changes the menu layout. |

---

## 7. Gameplay updates 2 and 3: what is left (ORIGIN)

Design: `MUTATIONS.md`. Built so far (0.47.0-0.55.1): Antibody and its pairs, all support-pair abilities, states Gathered, Held, Wounded, Exposed, Infected, hyper looks and bigger hypers, mass thresholds, big-main rules, main cell look from its hypers. Left:

**Confirmed (owner 2026-12-08)**
- **Hyper-mutations level up to 3** (leaves do not). Owner 2026-12-09: each level is a stat boost chosen per hyper; shown by a ring on the DNA tree. BUILT in 0.60.0-0.61.0 (kills 40/120/300 are my proposal; all hypers have boosts; the lineage lists them). Left: levels are not shown on carriers.
- **New enemies:** mimic (looks like food, Glow reveals it), spitter (toxin from range), thief (drags a duplicate away, Tendrils answers it). Each arrives in a later reorganize and is first met alone.
- **Every boss beatable from every main** (routes table in the design doc). The bosses come with the final hybrid since 0.100.0.
- **Fewer, slower enemies**, one encounter in focus. Numbers are in (0.47.0); the owner still confirms the change to the old "always around and clumped" rules in `design/stage-1-origin.md`.
- Hyper abilities fire automatically; a right-click ability only if one really needs it.

**Proposed**
- **Jet** support (pushes enemies away in a stream, a second way to gather).
- Mantle's projectile weakness (waits for the spitter).
- Antibody's own look (it reads as a plain duplicate), art for the new ability events, Antibody models.
- Boss fixed minions and better boss visuals (ORIGIN roadmap milestone 5, never done).
- Mass: what happens below the main cell's minimum.

**Open**
- Does every main need its own toxin answer, or is Mire hardest without cleanser?
- Where plague, parasite and frenzy fit among the states; which hyper, if any, needs the right click.
- DNA tree HUD: keep the corner tree or replace it. Menu art pass (menu revamp, milestone 7) stays low priority.
- ALONE: beautiful or unsettling (how wrong echoes get is moot now the grid is gone); grid is replaced by random shapes round the cursor (0.42.0).

## 8. Needs the owner (playtest / checks), nothing to build

- A full ORIGIN run in the exe, no ending decided yet (proposal: beating the boss).
- Feel of: stretch and push, the big-cell slowdown and closer duplicates, mass threshold pacing, instant clumping, all ability numbers.
- Not checked on screen: Lumen against the Umbra, Firefly and Lamprey in play, Held/Wounded/Exposed/Infected cues, the intro end into the opening, every hyper on the main cell.
- Outside testers, unaided. HUNT playtest, then the globe spike. FLOW.exe for recent versions; Electron start time.

## 9. Housekeeping

- Dead code to clear when asked: `HYBRIDS`, `cell.hybrid`, `giveHybrid`, retired kinds, `dnaMax`, unused procedural mutations, `showcase()`, `BootStage.ts`, `GeneBubbles` unused by the stage.
- Branches: unmerged `breathe-globe-spike`, `origin-styles`; merged and deletable: `alone`, `menus`, `mutation-tree`. Nothing since 0.52.0 is committed (branch `gameplay-update-2`).
- Extreme tuning-slider values can make the flow circle its target; a slow PC drops frames (use Settings, Resolution).
- Update `design/stage-1-origin.md` and the stage table in `design/CORE.md` (ORIGIN replay runs about 20 minutes).

## 10. Next steps

1. Gameplay update 2: enemy states and new enemies (mimic, spitter, thief), hyper levels (section 7). Owner answers the open questions in section 7 first (toxin answer, where plague, parasite and frenzy fit among the states).
2. Music update.
3. Meta progress update. Owner answers the open questions in sections 2 and 4 first (endless mode, first run versus replays, tree timing, ALONE's contribution); prototype the tree once the 3D approach is chosen (with the globe spike).
4. Animation, Look and Ability update with a balance pass (see section 1).
5. Gameplay update 3: bosses.
