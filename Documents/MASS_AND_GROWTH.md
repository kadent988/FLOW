# ORIGIN — Mass, Growth and Duplicates (how it actually works)

A reference doc, not a design doc: everything below describes code as it exists today
(`src/stages/origin/OriginSim.ts`, `OriginConfig.ts`), written out in plain terms so the systems
are easy to reason about together. Numbers cited are the current defaults; they are tuning
values, not confirmed design (see CLAUDE.md §6 for what's confirmed vs. proposal).

## 0. Mass thresholds (owner 2026-12-08, branch mass-thresholds; replaces §4–§6 where they differ)

**Confirmed (owner):**
- A reorganize keeps all the mass: your new mass is your main cell plus every duplicate, and it is the **top** of your new mass range. Nothing else changes on a normal reorganize: no background change, no enemy change, no camera change, no world rescale. You visibly grow. DNA still updates. A reorganize no longer needs a mutation.
- A **total mass threshold**: a reorganize that takes you past it is the big one (background, enemy shift, camera, and the scale reset). Each reset raises the next threshold a little.
- **At most one threshold per reorganize**, so a big group cannot carry you through several background changes at once.
- Duplicates get bigger as you do.
- The most duplicates you can have starts at 50 and rises with every threshold, to a hard ceiling of 200–300.

**Proposed (the maths; numbers are tuning values):** masses in shown units (with today's sizes the start is: main 118–237, duplicate 67–133).
- `top0` = the main cell's starting top; `g = √(top / top0)`.
- Duplicate range: `[dMin, dMax0 · g]` (the bottom stays; the top grows with the square root, so duplicates grow but slower than you). Hyper-mutations: × hyperMassScale.
- Main range: `[top − w0 · g, top]` (rule A: a fixed width that grows with the duplicates; never narrower than the smallest duplicate, so you can always shed one).
- Reorganize: `total = main + duplicates`; `top = max(top, total)`; your mass is the top (just under full: it sheds duplicates only once a meal takes it over).
- Threshold `n` (in the reset scale): `T(n) = top0 · 10 · 1.15^n (owner: much higher than the first 3.33)`.
- Crossing: when `total ≥ T(era)`, era + 1, the world shrinks around you by `√(top0 / T)` (radius), and your mass becomes `total · top0 / T` (overshoot carries over), capped at half of `T(era + 1)` (`thresholdCap` 0.5: one threshold at most, and the next reorganize cannot cross straight away).
- Most duplicates: `min(250, 50 + 25 · era)`.
- The background, enemy spawn ranges, the boss, the parallax and the duplicate cap follow the **era** (thresholds crossed). Hunger and the reorganize meter still rise with each reorganize, so the pacing of cycles stays as before.

## 1. The basic loop

You are the **main cell**. Around you follow **duplicates** — smaller copies of yourself. Both you
and your duplicates eat **food** (nutrients) and, once big enough, smaller **enemies**. Eating
fills a cell's own **growth** meter; a cell at full growth **divides** in two. Separately, your
**duplicates collectively** fill a **reorganize meter**; once full, holding the mouse button
**fuses** the whole group back into one (bigger) main cell. That fuse is the "level up" moment —
it is the only place the main cell permanently grows.

So there are two different meters to keep straight:
- **A cell's own growth (0→1):** fills from eating, triggers that one cell dividing into two.
- **The reorganize meter (group-wide):** fills from duplicates eating, triggers a fuse.

## 2. Mass: what the number means

**Mass = radius².** That's it — `massOf(r) = r * r` (`OriginSim.ts`). It is not a separate stat
tracked per-cell; it's just area, computed on demand from whatever `radius` already is. This is
why it's the one number the dev view can show for absolutely everything (cells, enemies, traps,
food) with no extra bookkeeping: anything round already has a radius.

It isn't arbitrary — it's the same quantity the fuse step was already summing internally (see §4)
to decide how much the world should shrink. The dev view just exposes that existing internal
measure.

Mass (and radius) are in **screen units** — scale-independent world units, not literal pixels —
so the number is comparable across different screen sizes, but note: once you start reorganizing,
"big" and "small" become relative (see §5), so a mass of, say, 500 means something different after
your third fuse than it did at the start.

## 3. Eating and growth (per-cell)

> **Changed in 0.22.1 (entry 130), owner:** mass is literal. A cell's mass is its size² in world units without swelling (shown as true mass, ÷ world scale²). Eating adds exactly the meal's mass (size²); shedding conserves mass; a reorganize sums every cell's mass into the main cell's new **minimum** (`fuseGrowth` 0) with `f = now / √mass` (no cap), so you keep your size on screen while the world rescales; `mainGrowPerLevel` 0.04 gives a very slight zoom-in. Tiers only open size classes. Where §4–§5 below differ, this note wins.

> **Changed in 0.21.0 (entry 128):** a cell's growth now comes from the **mass** of its meal, `mealValue = (radius / nutrientRadius)²` (a standard nutrient = 1), for food, prey, hunters and carriers alike. Every cell has a mass range (`massRange`: duplicates ½–1 full duplicate, the main cell that × `mainScale`²); over its maximum it **sheds** duplicates out of its own mass (`tryDivide`): each a random mass in the duplicate range, capped so the parent stays at or above its minimum, repeated until it is under its maximum. Mass is conserved; a division is no longer an even halving. The values below still drive the **reorganize meter**.

Every cell — main or duplicate — has its own `growth` value from 0 to 1. `targetRadius(growth)`
turns that into an actual radius: half-size at `growth = 0` (right after dividing), full size at
`growth = 1` (ready to divide again). `minSizeFrac` (0.5) sets that half-size floor normally; with
mass growth on (see §5) it's `√½` instead, so a division exactly halves *mass*, not radius.

Eating a nutrient:
- Its **value** is `nutrientValue(size) = max(1, round(size^1.5))` — bigger food is worth
  disproportionately more.
- That value (scaled by `appetiteMul`, an upgrade effect) is divided by the cell's **division
  cost** and added to its `growth`. Division cost is `divisionCostBase (5) + divisionCostPerLevel
  (2.5) × tier` — so the *more times you've reorganized*, the more food each division needs. Early
  on a cell divides easily; later it takes much more eating per split.
- If the cell is a duplicate, the same eaten value (after a possible appetite bonus via
  `meterGain`) also adds to the **group's** reorganize meter — this is the only way the reorganize
  meter fills. The main cell eating does **not** feed the reorganize meter at all (except
  indirectly, through a Leviathan hybrid's own separate mass stat).
- Eating also relieves a duplicate's hunger.

Eating an enemy works the same way but needs the enemy to be smaller than you by at least
`eatRatio` (1.15× your radius, modified by abilities like spikes or frenzy) — you have to be
noticeably bigger to eat something, not just marginally bigger.

**Division:** once `growth` hits 1, the cell splits. Both halves end up at the same (now lower)
growth-based size: the parent resets to `growth = 0` and a daughter spawns at the parent's current
radius then also shrinks toward the half-size target. A division is "free" in that it costs no
resource beyond having already eaten enough — but there's a population cap: no cell divides once
`aliveCount >= maxCells` (101, i.e. 100 duplicates plus the main cell).

## 4. The reorganize meter and the fuse

The **reorganize meter** (`extraEaten` vs. `reorganizeNeed`) is filled only by what your
*duplicates* eat (food, enemies, carriers — anything that credits `extraEaten`). `reorganizeNeed =
25 + 15 × tier`, so each successive reorganize demands more.

Once the meter is full and you have at least 2 living cells, holding the mouse triggers a fuse
(a short charge-up, then the whole group visibly streams into the main cell over ~1.1s total).
`finishFuse()` then does several things at once:

1. **Score:** `duplicates² ` (duplicate count squared) is added to `banked`. This is a legacy
   scoring mechanic — the old 1000-point ending was removed, so `banked` currently has no gameplay
   effect, but it's still tracked.
2. **Level up:** `this.level += 1`, meter resets to 0.
3. **DNA/mutation bonding:** whatever mutation kinds the fused duplicates were carrying get tallied
   and may write a new leaf into your mutation tree (see CLAUDE.md §6, mutation tree sections —
   a separate system from mass/growth, not covered further here).
4. **Mass sums, then the new main cell forms:** every living cell's `radius²` is summed into one
   `mass` total. All cells are discarded except the main cell, which is set to `fuseGrowth` (0.6)
   — i.e. it reappears already 60% grown toward its *new* full size, not from scratch.

That "new full size" is where growth-per-level (§5) and the main-cell's own additional scale (§6)
come in.

## 5. Mass growth: why the world shrinks instead of you growing huge

`massGrowth` is on by default (`OriginConfig.massGrowth = true`). With it on, two older growth
mechanics are turned off:
- `sizeTier` (which used to directly scale up `baseRadius` every level) is forced to 0. Your
  cell's *base* target radius from `targetRadius()` never changes by level.
- Division still exactly halves your mass (daughter and parent both end at `growth=0`,
  `minSizeFrac = √½`, so `radius² ` of each half is half the parent's).

Instead, growth happens like this: at the moment of a fuse, the sim compares —
- `mass` — the total `radius²` the group had just before fusing (summed across every living cell).
- `now` — the radius² the reorganized main cell *should* visually be (`targetRadius(fuseGrowth) ×
  mainScale`, see §6), squared.

It computes `f = min(1, now / sqrt(mass))` and, if `f < 0.999`, calls `rescaleWorld(f, ...)`:
**everything in the world — enemies, traps, food, their positions, radii — is multiplied by `f`**,
centered on the main cell. Since `f < 1`, this *shrinks* the whole world relative to you. You don't
get bigger on screen (beyond the modest `mainScale` bump, §6) — the world gets smaller around you,
which reads the same way visually (everything else looks tinier relative to you) without the
camera or any single body's radius ever needing to grow unboundedly.

This is why "how much you grow" is really "how much the world shrinks": a fuse with a bigger total
mass (more duplicates, bigger duplicates) shrinks the world by a bigger factor. A fuse with only 1
or 2 small duplicates barely shrinks it at all.

Consequences of the shrink:
- Enemies and traps below a threshold (`fadeBelow` × baseRadius, 0.035) are marked dying and fade
  out — they've become too small to matter.
- Food below `foodFadeBelow` (0.3× size) is deleted outright; the food grid is cleared and
  restarts at normal sizes around you.
- Things that didn't disappear but are now small (`outgrownBelow`, 0.12× baseRadius) count as
  **outgrown**: harmless drifting specks that slowly clump together (`stepClumps`, pulling within
  `clumpRange` 260 units at `clumpPull` 70 units/s) and merge into bigger harmless clumps when they
  touch, combining their mass (`Math.hypot(a, b)`, i.e. combined as if the masses add in
  quadrature — consistent with mass being an area/radius² measure). A clump that was a hunter
  becomes harmless prey the moment it merges.

Net effect: nothing on screen ever needs an unbounded radius. The main cell's own radius stays in
a tight range forever; scale is expressed entirely by how the rest of the world compares to it.

## 6. What actually makes the main cell itself bigger (`mainScale`)

Separately from the world-shrinking trick, the main cell does get a *little* visually bigger per
level, via `mainScale`:

```
mainScale = min(mainGrowMax, 1 + mainGrowPerLevel × level)
```

With defaults `mainGrowPerLevel = 0.2`, `mainGrowMax = 2.6`: each reorganize adds 20% to your own
displayed size, capping out at 2.6× your base size after 8 reorganizes (level 8: 1 + 0.2×8 = 2.6).
Beyond level 8, this stops increasing — all further growth-feel comes purely from the world
shrinking around you (§5), not from your own radius growing further.

(If the active final hybrid is Leviathan, there's an unrelated separate multiplier,
`leviathanScale × sqrt(leviathan.mass)`, stacked on top — Leviathan cells never divide; instead
their mass stat itself grows directly from eating, and that feeds back into physical size. This is
a one-off hybrid-specific mechanic, not part of the general mass system.)

## 7. Duplicates: how they're born, and what they're worth

Duplicates come from three places:
1. **Your own division** when you (the main cell) hit `growth = 1` — `bornOfMain(daughter)` spawns
   a new duplicate that carries your current DNA/mutation profile.
2. **A duplicate's own division**, once *it* fills its own growth meter from eating.
3. **Eating a hunter enemy or carrier** directly spawns a new duplicate as a reward (separate from
   either cell's growth meter).

A duplicate's `sizeMul` (relative size) can be boosted by the `growth` mutation effect
(`growthFor`), so not all duplicates are the same base size — a duplicate born from a parent with
the growth gene starts larger. Duplicates are also scaled down overall by `duplicateScale` (0.75):
they're rendered/sized as three-quarters of what a main cell of the same growth value would be.

**What a duplicate is "worth":**
- Toward the reorganize meter: whatever it personally eats (§3) — a duplicate that doesn't eat
  contributes nothing to the next fuse.
- At the fuse itself: its current `radius²` is added into the total `mass` that determines how
  much the world shrinks (§5) — so a duplicate that has grown large (close to dividing, or boosted
  by the growth gene) contributes more to the shrink than a freshly-divided small one.
- To score: the *count* of duplicates alive at fuse time, squared — not their size. One giant
  duplicate and one tiny one are both just "2 duplicates" for the `banked` score, but very
  different contributions to how far the world shrinks.

This is the crux of the "when to reorganize" decision floated as an open question in CLAUDE.md:
waiting longer lets more/bigger duplicates accumulate (bigger shrink, bigger score), but risks
losing duplicates to hunters in the meantime (losing them before they fuse means their mass never
counts at all).

## 8. Quick reference: what changes when

| Event | What grows / shrinks | Mechanism |
|---|---|---|
| A duplicate eats food/an enemy | that duplicate's own `growth` (→ bigger, up to full size) | `eatNutrients` / enemy-eating code, ÷ `divisionCost` |
| A duplicate eats food/an enemy | the group's reorganize meter | `extraEaten += meterGain(value)` |
| Any cell's `growth` hits 1 | that cell divides into two half-mass cells | `tryDivide` |
| Reorganize meter is full + hold | the whole group fuses into one main cell | `startFuse` → `stepFusing` → `finishFuse` |
| A fuse happens | `level` +1; reorganize meter resets; main cell's own display size gets +20%/level, capped at 2.6× | `mainScale` |
| A fuse happens | the entire world (enemies, traps, food) shrinks by a factor based on total fused mass | `rescaleWorld` |
| World shrinks a lot | very small enemies/food fade or merge into harmless drifting clumps | `outgrown`, `stepClumps`, `fadeBelow`/`foodFadeBelow` |

## 9. Caveats / things this doc does not cover

- The mutation tree, DNA leaves, hybrids and finals (what a fused group's *mutations* do) are a
  separate system layered on top of this one; see CLAUDE.md §6's mutation-tree entries.
- Toxic/infection mechanics, boss fights, and hunger/wandering/regression are separate systems that
  interact with cells but don't change how mass or growth itself is computed.
- Everything above reflects the current code (`main` is at log entry 120 / version 0.14.0,
  `massGrowth: true`). Several of the exact numbers (growth-per-level, mainScale cap, clump/fade
  thresholds) are tuning proposals, not owner-confirmed design — they're accurate to what's
  running today, not necessarily final.
