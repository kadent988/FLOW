# ORIGIN Roadmap (round 2)

**Version 1.7** (2026-12-07). Bump on every change; changelog at the bottom. The previous roadmap (milestones 0.2–0.9) is in `_archive/ORIGIN_ROADMAP.md`.

The next round of ORIGIN work, from the owner's list of 2026-12-07. One branch and one playtest per milestone, off `main`. Labels:
- **Decided:** the owner's own request (wording kept close to theirs).
- **Proposal:** Claude's suggestion; not a requirement until the owner confirms.
- **Open:** needs an owner decision before or during the milestone.
- **Conflict:** clashes with a Confirmed rule in `design/stage-1-origin.md`; the owner must say which wins.

---

## Order and reasoning (Proposal)

| # | Milestone | Why here |
|---|---|---|
| 1 | Mutation birthing and acquisition rules | Pure rules, testable, everything else (models, cues, menus) depends on them |
| 2 | Hyper-mutation combinations and models | Needs the owner's list of what each one does; builds on 1 |
| 3 | Mass from what you eat | Small rules change; must settle before progression is tuned |
| 4 | Scale progression (backgrounds per reorganize) | Biggest design change; builds on 3; decides how big things look for 5 and 6 |
| 5 | Bosses: fixed spawn, completion, health meter, look | Needs 4 to know where in the progression the boss appears |
| 6 | Mutation cues and explanations | Needs the final mutation set from 1–2 |
| 7 | Menu revamp | Last, so art and the DNA tree show the final systems |
| 8 | ALONE | Grid built 0.41.0, replaced 0.42.0 by random shapes round the cursor (owner 2026-12-08) |

---

## 1. Mutation birthing and acquisition (ORIGIN 0.19)

**Decided**
- Each written starting-DNA leaf accounts for **25%** of new duplicates. An empty slot births **non-mutated** duplicates (so 1 leaf = 25% mutated, 75% normal).
- Once a hyper-mutation forms, it accounts for **50%** of duplicates. The two leaves that built it are **no longer birthed**.
- **Acquiring another main:** a mutation kind you already have can only be written again if it is the **only** mutated kind among your duplicates. Example: main is spikes; at reorganize you have 2 spike + 1 glow → you acquire **glow**. Non-mutated duplicates are never counted.

**Proposal**
- Read the rule as: "pick the most common mutated kind among fused duplicates, *excluding kinds already written*, unless no other kind is present". Unit-test it in `OriginSim` rules.
- Birth share is decided per birth by a weighted roll, not by rotating, so it stays organic.

**Open**
- Does the "only if it's the only one" rule apply to supports too, or just to repeating a main? (The example implies all written kinds.)
- With plague special (turns every leaf to plague), do the 25%/50% shares still hold?

**Conflict:** replaces "a reorganize writes the kind most fused duplicates carried". **Decided (2026-12-07):** inheritance stays: a mutant duplicate's daughters still carry its mutation ("only its line passes it on" kept); the shares apply to the main cell's births.

## 2. Hyper-mutation combinations and models (ORIGIN 0.20)

**Decided**
- Hyper-mutations try to **combine the abilities of their predecessors** (not just add effects).
- List every hyper-mutation combination; the owner will say what each one does.
- Fix all mutation models (leaf, hyper, final looks).

**Proposal**
- Claude produces a table of every pair from `MUTATION_TABLE.md` with a blank "owner's ability" column and a one-line suggested combination for each, for the owner to fill or overrule.
- A model checklist in the lab: every mutation and hyper shown side by side, so broken models are found in one screen.

**Decided (2026-12-07)**
- Abilities: the owner's worksheet `design/HYPER_PAIRS.md` (built in 0.20.0).
- Support + support pairs get no ability; their effects add up.
- Happy Parasite and Happy Frenzy are one mutation each: any healthy kind + parasite or frenzy. No more "Blighted X".

**Open**
- Fix all mutation models (not started).

## 3. Mass from what you eat (ORIGIN 0.21)

**Decided**
- You should **feel progress and growth**. How much you grow depends on the **mass of the food, prey or enemy eaten**.

**Proposal**
- Growth = a fraction of the eaten thing's area (already "mass = area"), so a hunter is worth many nutrients.
- A short swell-and-settle on the main cell when eating something big, so the gain is felt, not read.

**Decided (2026-12-07):** growth goes to the duplicate (or main cell) that ate. Built in 0.21.0: growth = the meal's mass in standard nutrients; leftover growth carries into up to 3 more divisions; a big meal swells the eater (proposal). The reorganize meter keeps its old values (proposal, to keep pacing).

### Mass ranges and shedding (owner, 2026-12-07; next step of this milestone)

**Decided**
- Mass is a real, visible amount on every cell. Each reorganize sets a **mass range for the main cell** (example: 150–300) and a **range for new duplicates** (example: 50–100).
- Eating adds the meal's mass. Above the main cell's maximum, it **sheds**: roll a mass in the duplicate range, spawn a duplicate of that mass, subtract it from the main cell; repeat until at or under the maximum. (Example: 290 + 70 = 360; roll 50 → 310, still over; roll again, and so on.)
- Goal: duplicates visibly come out of your mass instead of appearing from nowhere.

**Proposal**
- The main cell's range must be at least as wide as the largest duplicate (300 − 150 ≥ 100), so shedding never drops it below its minimum.
- Ranges scale with the tiers of milestone 4; a reorganize sums the group's mass into the new main cell.

**Decided (2026-12-07):** duplicates follow the same rule with their own range: over their maximum they shed duplicates, each rolled so the parent never drops below its minimum (example: 90 + 15 = 105 in 50–100 sheds 50–55).

**Built (0.21.0):** mass is measured in full-grown duplicates. Duplicates 0.5–1 (the sizes they already had). Main cell 0.5–1 times its reorganize growth squared (up to 2.6² ≈ 6.8). A division's worth of food (divisionCost nutrients) is one duplicate range (0.5). A duplicate range of min–2×min means a cell over its maximum can always shed. At the cell cap, extra mass is lost.

**Open**
- What happens below the main cell's minimum (damage, hunger)?

## 4. Scale progression: backgrounds per reorganize (ORIGIN 0.22)

**Decided (as the owner's idea, to be tried)**
- Start with only small food; everything is very small.
- Each reorganize moves you into a **new background**: slight zoom out, you get bigger, and new enemies appear, ones you could already see in the previous background. Repeats.
- Goal: show progress without the main cell growing too big on screen.

**Proposal**
- Treat backgrounds as 4–6 fixed tiers matched to the 4 leaves + hypers + final, so DNA progress and scale progress line up.
- Next tier's creatures drift by blurred and in the background layer, so "I saw that before" is clear.

**Open**
- (2026-12-07, 0.34.0: the dull rules below are replaced; a reorganize needs a mutation to write.)
- How many tiers? Owner direction (2026-12-07): **every reorganize advances DNA and a tier.** **Decided:** reorganizing with no mutated duplicates writes a **dull leaf** (non-mutated DNA; it fills a slot and births normal duplicates). **Decided:** a dull leaf pairing with a mutation forms no hyper; the pair just stays that mutation (spikes + dull = spikes). That pair births its mutation at **50%**, like a hyper. **Decided:** dull + dull forms a pair that births a new **dull duplicate** at 50%. It is regressed and useless in some way. Proposal: smaller, greyer, slower, does not help fight carriers or minions, readable by shape (shrivelled outline) as well as colour. **Decided:** it just does nothing; no extra burden.

**Built (0.22.0, rules pass):** `tiers` in `OriginConfig.ts`: tier = reorganizes (0–6, `sizeLevelCap`). Each tier cells grow (`levelGrowth` 0.55), the camera pulls out (`zoomExponent` 0.8, so cells look ~1.34× bigger by tier 6), and one bigger size class of food and enemies opens (`maxStage` = tier). No world rescale. Dull leaf: written when nothing else can be; a lone dull leaf births plain; dull + mutation = that mutation at 50%; dull + dull = grey dull duplicates that skip carrier/minion fights. Proposal: all-dull final falls to Spear; dull never makes Mirror. Backgrounds per tier and blurred next-tier creatures: built in 0.23.0 (see below). Watch: the main cell reaches ~3× its start size on screen at tier 6 (reorganize growth on top of tiers).

**Built (0.23.0, art pass; proposal look):** each tier has its own background (`tierPour` in `CellDesign.ts`): a new pour pattern, still blues, a little deeper and darker per tier; the next tier's tiles are painted while the group is ready, so the change does not hitch. The next size class's prey and hunters drift far behind, small, blurred and sunk into the water's colour (`TierGhosts.ts`, numbers in `GHOSTS`); none at the top tier, in the opening or the ending.

**Built (0.26.0; owner 2026-12-07: completely different art per tier, the ghosts removed, creatures drawn into the background itself):** `TierBackdrop.ts` paints each tier as its own place in the same three tiles (far, middle, near). Proposal themes: 1 biofilm (teal), 2 algae (green), 3 silt (umber), 4 plant tissue (gold), 5 open water (indigo), 6 the deep (violet black, a far eye). A few of the next size class's prey and hunters are painted into the middle tile, sunk into the water colour; none at tier 6. Tier 0 keeps the run's own pours. `TierGhosts.ts` and `tierPour` removed.

**Built (0.27.0; owner 2026-12-07: the 0.26 art was too basic; keep the out-of-focus layered pours and change only the shapes, less saturated, more dust):** every tier uses the run's own pours (a new pattern per tier); tier 0 is the simplest. From tier 1, larger and larger organisms are painted in the pour style, far and middle (proposal: cells, colonies, ciliates, worms, water fleas, a larval fish), with the next size's creatures greyed into the middle layer. Background colours greyer (`BACKGROUND_DESAT` 0.45, backdrop saturation 1.12 → 0.92), more depth blur (far 8, middle 4, near 1.5), dust motes in all three layers.

**Decided (2026-12-07, spawn sizes):** everything that spawns has a mass range, the same relative to you all game: food 15–25, prey 20–50, hunters 50–200, carriers 400–600; the main cell about 150 at the start, duplicates in proportion. This replaces "one bigger size class of food and enemies per tier": tiers now change the background only. Built 0.27.0 (`spawnMass`, `cellSize`); giants 450–900 and toxic cells 30–70 are proposals.

**Decided (2026-12-07, later; owner chose "bigger against you"):** the ranges grow against your cell every reorganize: low end + half the base per tier, high end ×1.3 per tier (prey 20–50, 30–65, 40–85). After the first tier, each spawn takes the previous tier's range half the time (proposal), so two sizes show; food below the older range withers after a reorganize (0.30.0: everything grew instead; 0.32.0: growth removed, too small things clump). Replaces "the same relative to you all game" above. The opening's reorganize writes no DNA. Built 0.28.0. Watch: with the opening giving no leaf, the final hybrid now forms one reorganize after the boss tier (bosses parked).

**Decided (2026-12-07, later):** each kind grows at its own rate per tier: food ×1.1, prey ×1.2, enemies ×1.3 (both ends of the range; carriers, giants and toxic cells count as enemies, proposal). Replaces "low end + half, high end ×1.3". At a reorganize the world should be seen growing, not shrinking: the camera pulls back while you charge and zooms in after (built 0.29.0). No boss at the last reorganize for now (`bossTier` off).

**Decided (2026-12-07):** tiers replace the old rules "everything relative to your size; no zoom-out cap" and "Rejected: world-look layers per scale".

## 5. Bosses (ORIGIN 0.23)

**Decided**
- Fix bosses. They spawn **the same every time**, not dependent on your size.
- Figure out **boss completion** (what beating it does).
- A **minimalist health meter** and better visuals so it reads as a boss.

**Proposal**
- Boss arrives at a fixed tier from milestone 4 (e.g. the last background) with a fixed size and fixed minions.
- Health meter: a thin arc around the boss itself, not a screen bar, shaped as well as coloured (cue not by colour alone).
- Completion = the ORIGIN ending (pull-out into HUNT), which is built but only reachable from the lab.

**Decided (2026-12-07):** beating the boss ends ORIGIN. **Decided (later the same day):** the boss is the **same size relative to you** every time (built 0.26.0: `bossRelSize` 8 × your radius, proposal value). The owner will decide the boss fights later; parked until then.

**Built (0.25.0, branch `origin-tiers`)**
- With tiers on, the boss comes at `bossTier` 6 (proposal: the last tier), sized from that tier's enemy class, not from you or a timer. With tiers off the old 30-minute / final-hybrid trigger stays.
- Health: a ring of 16 notches around the boss, clockwise from the top; a notch shrinks then goes as the boss buds smaller. Full ring = its size when it came; empty = small enough to absorb. Reads by shape, not colour.
- Beating it makes the group ready at once (even a lone cell); the slow auto-reorganize is off after the boss so the end is the player's moment; the hold prompt comes back after 3 s. That reorganize ends ORIGIN (the fish pull-out).
- Not done: fixed minions, better boss visuals.


**Conflict:** the health meter is a second HUD exception (No-HUD principle); arrival "after 30 min or when the final hybrid forms".

## 6. Mutation cues and explanations (ORIGIN 0.24)

**Decided**
- Prompts plus a pop-up explanation or cue when you find a new mutation.
- The Esc pause menu may show these explanations.
- (2026-12-07) Words allowed; the pop-up pauses the game, first find only; the lineage list starts empty and fills. Built 0.31.0.

**Proposal**
- In-world first: the new mutant duplicate pulses and the DNA tree slot lights; a short pop-up only the first time ever per mutation, dismissed by moving.
- Pause menu "Lineage" lists found mutations with the same text and the model.


## 7. Menu revamp (ORIGIN 0.25)

**Decided**
- Upgrade all main menu art.
- Change the colour of "main" mutations in menus.
- Possibly upgrade or change the DNA tree HUD.
- Polish all in-game pause menus (lineage, lab).

**Proposal**
- Main mutations also get a distinct shape or border, not just colour.
- One art pass with the microscope look shared by menus and the DNA tree.

**Open**
- Keep the corner DNA tree, or replace it?

## 8. ALONE: the grid (part of this update; not an ORIGIN milestone)

**Superseded (owner 2026-12-08, built 0.42.0):** the grid and the echoes are removed. ALONE is now "more shapes, sort of randomly trailed around the cursor": random kinds (circle, square, triangle, diamond, star, ring, bar, hexagon, half circle) and random sizes, flying out from the pen and settling within 46–86 units of it; the colour is random at the start and a click changes it (both decided); each shape strays a little from the current colour (proposal). Kept: the almost white page, faint grain, no words or symbols, the music thinning, the confirmed hold-to-fold (back to the pixel that becomes the cursor). The text below is the grid design, kept for the record.

Source: the owner's "FLOW / ALONE design direction" PDF (2026-12-07), edited with the owner. All of it is **Proposal** unless marked.

**Built (0.41.0, not owner-tested):** all of "How it should look", echoes, the thinning music and the fold, as described below. Choices made while building (proposals): cell 18 units (about 18 px on a 1000 px-high screen), lilac → sky → mint → butter → coral from slow to fast, up to 6 deepening steps, an echo every 2600–6200 units travelled, the music losing a layer every 150 s after 5 minutes. A short click now does nothing (the scatter went with the old shapes). The folded square is tinted with the drawing's average colour so it reads as a square, and the pen keeps a plain ring beside the cell outline.

**Decided**
- ALONE is part of this update and this roadmap.
- **The grid** (2026-12-07): the trail fills grid cells as small squares; squares never overlap. Replaces the free circles/squares/triangles/bars shapes.
- No shapes borrowed from earlier stages.
- **No words or symbols** (2026-12-07): the handwritten phrases are removed.

**How it should look (Proposal)**
- **The page:** almost pure white, very slightly warm, like good paper under a bright lamp. The grid itself is barely there: hairline lines a shade off the white, visible only near the cursor and fading out a few cells away, so the void looks empty until you move.
- **The squares:** small, crisp, flat colour, each with a hair of white gap around it, so the drawing reads as a mosaic, never a smear. They pop in with a tiny settle (scale 0 → slightly over → 1), never fade in.
- **Colour:** soft, saturated-but-chalky colours (sky, coral, mint, butter, lilac). Speed picks the hue band, direction shifts it slightly, so a long sweep becomes a gradient and a slow wander a patch of one colour. Crossing an old square deepens it one step, so paths you repeat get darker: the only record of time.
- **Echoes:** a block of your old squares reappears elsewhere, pale and incomplete (some cells missing, a cell or two shifted), then holds. Over a long session echoes come back a little more wrong.
- **The pen:** the cursor stays unchanged; under it the current cell has a thin outline, the only thing that moves.
- **Texture:** the hand-drawn grain stays very faint, just enough that the white isn't a screen white. No wobbly ink on squares; the grid is the one clean thing in the game.
- **The fold:** hold, and the whole mosaic shrinks to one square, which becomes the new pen's first cell. Pixels making pixels.

**Kept from the PDF**
- Echoes as above: never announced, never timed.
- Guardrails: no hidden objective, no survival meter, no announced cycle, no visual overload, no philosophical narration.

**Changed**
- **Music:** keep "Nowhere", thinning over a long session until it is nearly silent.
- **Leaving:** keep the confirmed hold-to-fold; no new exit.

**Cut**
- The void gradually resembling itself; the five-step emotional arc as a target; shapes from earlier stages.

**Open**

- Beautiful and liberating, or unsettling? Decides how wrong echoes get.
- Grid cell size on screen, and whether it scales with the fold.

---

## Changelog
- 3.5 (2026-12-08): reorganize burst, DNA card, opening help restyled; Cyanotype by kind of thing, drawn directly (0.46.0).
- 3.4 (2026-12-08): Style setting (Normal, Background, Cyanotype); the full print keeps mutation colours and shows dark and toxic zones (0.45.0).
- 3.3 (2026-12-08): spread out (fewer things, spaced, food patches, guarded patches), caustics, particles, focus light, background crossfade, emptier start, eating gulp and pitch, giants darken and tremble (0.43.0).
- 3.2 (2026-12-08): ALONE grid and echoes removed; random shapes round the cursor, click changes the colour (0.42.0).
- 3.1 (2026-12-08): milestone 8 built: ALONE as the grid (0.41.0).
- 3.0 (2026-12-07): time limit on giants and big prey; antidote back to a cell with a cross; quieter opening help (0.36.0).
- 2.9 (2026-12-07): opening gets guide lines and words, holds you still for the attacks, adds a toxic and antidote lesson; new antidote model (0.35.0).
- 2.8 (2026-12-07): dull leaves removed; a reorganize needs a mutation (replaces 1.2); new mutants pulse and their DNA slot lights (0.34.0).
- 2.7 (2026-12-07): traps spawn by mass; carriers left small by a reorganize wither (0.33.1).
- 2.6 (2026-12-07): Lineage tab renamed Mutations, hybrids last, click a mutation for its card (0.33.0).
- 2.5 (2026-12-07): growth removed, outgrown things clump, nothing spawns on screen at a reorganize; the find card shows the model (0.32.0).
- 2.4 (2026-12-07): milestone 6 built: first-find card that pauses the game; Discovered page starts empty (0.31.0).
- 2.3 (2026-12-07): food and enemies visibly swell during the pull-back after a reorganize (0.30.1).
- 2.2 (2026-12-07): the zoom reversal undone; food, prey and enemies grow on screen after a reorganize instead; small food no longer withers (0.30.0).
- 1.0 (2026-12-07): new roadmap from the owner's list; seven milestones, conflicts with confirmed rules flagged.
- 1.1 (2026-12-07): owner confirmed scale tiers replace the size-relative / no-zoom-cap rule.
- 1.2 (2026-12-07): every reorganize advances DNA and a tier; no mutated duplicates writes a dull leaf; spikes + dull stays spikes, births at 50%; dull + dull births regressed dull duplicates.
- 1.3 (2026-12-07): added milestone 8, ALONE echoes, Claude's edit of the owner's ALONE direction PDF.
- 1.4 (2026-12-07): ALONE: borrowed shapes removed; four style directions; words now open.
- 1.5 (2026-12-07): ALONE goes with the grid; style description added; other directions and the note idea removed.
- 1.6 (2026-12-07): ALONE words removed.
- 2.1 (2026-12-07): growth per kind (food 1.1, prey 1.2, enemies 1.3); the world grows into view at a reorganize; no boss for now (0.29.0).
- 2.0 (2026-12-07): ranges grow against you per tier, two ranges at once, small food withers; the opening reorganize writes no DNA (0.28.0).
- 1.9 (2026-12-07): spawn mass ranges relative to you replace bigger size classes per tier; tier art back to the pour style (0.27.0).
- 1.8 (2026-12-07): boss same size relative to you; tier art redone as places with creatures painted in (0.26.0); giants and toxic water (outside the milestones, see the log).
- 1.7 (2026-12-07): milestone 3 extended: mass ranges and shedding duplicates from the main cell (owner). (Platform section later removed by owner.)
