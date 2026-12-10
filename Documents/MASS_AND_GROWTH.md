# ORIGIN mass and growth

Rules in `MassRules.ts`, numbers in `OriginConfig.ts` (all tuning proposals unless marked).

- **Mass = size².** Eating adds the meal's mass exactly; an overfull cell sheds a duplicate from its own mass; division makes no mass. Main cell capped at 10,000.
- **Reorganize keeps all mass (confirmed 2026-12-08):** new main = main + all duplicates. No world change, except:
- **Threshold** `T = top0 × 10 × 1.15^era` (first ≈ 2368). Reaching it: era + 1 (background, enemies, boss, duplicate cap) and the scale resets. One threshold per reorganize at most.
- **Ranges** grow with `g = √(top/top0)`. Most duplicates: `min(250, 50 + 25 × era)`.
- **Big main:** slows to 75% at most; duplicates keep closer; rim smoothed.
- **Meter:** duplicates' eating fills it; need `25 + 15 × reorganizes`. Eating an enemy needs it 1.15× smaller (abilities change this).
- Spawns relative to you: food 15–25, prey 20–50, hunters 50–200, carriers 400–600.
