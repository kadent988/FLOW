# ORIGIN: mass and growth (current rules)

Reference for how the code works now (`MassRules.ts` pure rules, `OriginSim.ts`, numbers in `OriginConfig.ts`). Numbers are tuning values, not confirmed design. The older, longer version (world shrinking, `mainScale`, per-tier ranges) is in `_archive/MASS_AND_GROWTH_pre-0.55.md`; where they differ, this file wins.

## Mass
- **Mass = size squared**, in shown units (the start: main 118-237, plain duplicate 67-133, hyper 1.8x that, `hyperMassScale`). Mass is literal: eating adds exactly the meal's mass; a cell over its maximum **sheds** a duplicate out of its own mass; a division never creates mass.
- Spawn ranges (relative to you): food 15-25, prey 20-50, hunters 50-200, carriers 400-600; each kind grows per era (food 1.1, prey 1.2, enemies 1.3).

## Reorganize (owner 2026-12-08, confirmed)
- It keeps all the mass: new main = main + every duplicate, and that is the **top** of the new main range (`mainTop`). You visibly grow. No background, enemy, camera or world change on a normal reorganize. DNA updates; a mutation is needed to write a leaf.
- **Thresholds:** `T(era) = top0 x 10 x 1.15^era` (`thresholdRatio`, `thresholdGrowth`; the first is about 2368). A reorganize that reaches it is the big one: era + 1 (background, enemy ranges, boss, parallax, duplicate cap) and the scale resets (mass x top0/T, capped at half the next threshold, `thresholdCap` 0.5). **At most one threshold per reorganize.**
- **Ranges:** `g = sqrt(top/top0)` (`growthOf`). Duplicates `[dMin, dMax0 x g]`; main `[top - w0 x g, top]`, never narrower than the smallest duplicate.
- **Most duplicates:** `min(250, 50 + 25 x era)` (`dupCapBase`, `dupCapPer`, `dupCapMax`).
- **Mass cap:** the main cell never weighs more than `massCap` 10,000 (0.55.0).

## Big main cell (0.55.0, all proposals)
- **Formation:** duplicates keep closer as `g` grows: spacing, roaming, sway and hops are measured in `u = (r/g) x g^formationGrow` (0.35); the same as before at `g = 1`.
- **Slower:** `bigSlowdown = max(bigSlowMin 0.75, 1 / (1 + bigSlow 0.12 x (g - 1)))` scales handling.
- **Liquid:** a big main cell's rim lumps are calmed (`1 / (1 + 0.35 (g - 1))`) and smoothed (up to 3 passes), so no kinks show.
- **Look:** before a final hybrid, each hyper-mutation is half the look (colour, outline, parts); with one hyper, your own look is the other half. A final replaces it.

## Cell growth and division
- A cell's meal value is `(radius / nutrientRadius)^2`; a standard nutrient is 1. Duplicates' eating fills the group's reorganize meter (`reorganizeNeed = 25 + 15 x reorganizes`); the main cell's does not.
- Eating an enemy needs it smaller by `eatRatio` (1.15x your radius, changed by abilities).
- Hunger and the reorganize need still rise with each reorganize (keeps the pacing of cycles).
- Duplicates come from the main cell's births (leaf 25% each, hyper 50%; the rest plain), their own divisions (a daughter of a parent carrying something the main births rolls from the main's shares), and eating hunters or carriers.
- `duplicateScale` 0.75 sizes duplicates against the main cell. Leviathan has its own mass stat and never divides.
