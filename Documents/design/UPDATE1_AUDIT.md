# Update 1 audit: Animation, Look and Ability (read-only, 2026-12-09)

Step one of `FUTURE_PLANS.md` section 1. Found by reading `HyperLooks.ts`, `OriginSim.ts` and `OriginStage.ts` at 0.55.1. Nothing was changed in code. **Proposed** priorities, not decided.

## Findings

1. **Ability feedback is one generic ring.** `OriginSim` emits 17 distinct `hyper` events (quills, wall, decoy, clamp, dawn, lance, vaccine, serum, inoculum, whirl, lure, net, strangle, puff, sprout, outbreak, rabid). `OriginStage` (case `'hyper'`, ~line 2270) draws a special effect only for `quills`; **every other ability shows the same pale ring** (`addRing`) and no sound. Abilities work but are hard to read in play.
2. **Ten support-pair hypers have no hand-built parts.** Lumen, Weaver, Lamprey, Puffball, Siren, Wisp, Firefly, Strangler, Mycelium, Tick use a generated outline tinted from their parents (`HyperLooks.ts`, `GENERATED_FORM`) and none has an entry in `HAND` or `drawHyperParts`. The other 23 (16 main hypers, Lancet, Mantle, Vaccine, five toxic/happy) are hand-designed.
3. **Abilities with no event at all:** passive or continuous ones (Panacea, Coral, Mender, Pearl, Halo's conversion, Bloodletter, Hive, Happy Frenzy) show only through the body model. Nothing signals "this is working now".
4. **Antibody** still reads as a plain duplicate (already in `FUTURE_PLANS.md` section 7).
5. **Finals:** Spear, Bastion, Garden, Leviathan, Mirror, Pandemic, Blight have a main-cell look and an `ability` event. In `OriginStage` (~lines 1043-1044) the `pandemic` case uses `FORM.blight` and the `blight` case uses `FORM.pandemic`, and their colours (crimson vs green) are the reverse of the doc table in `MUTATION_TABLE.md` (Pandemic sickly green, Blight dark crimson). **Possibly swapped; check on screen before changing.**
6. **Balance:** 38 hypers (counting every pair) have no data. The run logs (`runs/`) are the source; none was found in the repo, so the owner needs to supply some.

## Proposed order

1. One short effect and one tone per ability event (17), shared helpers, starting with the ones that happen most (wall, decoy, clamp, lance, net, whirl).
2. Hand-built parts for the ten support pairs.
3. Signal for continuous abilities (a soft pulse or link line while active).
4. Antibody look.
5. Balance pass once run logs exist, before the art is final.
6. Resolve finding 5 (verify first).

## Open

- Should each ability get its own sound, or only the loudest ones (keeps the "no HUD, calm" mood)?
