# Stage 1: ORIGIN

Microscopic. A cell, then a group. Target ~10 min. Pressure low, rising.
Rules `src/stages/origin/OriginSim.ts`, **numbers `OriginConfig.ts` (all numbers are proposals unless marked)**. Related: [mutation table](../MUTATION_TABLE.md), [mass and growth](../MASS_AND_GROWTH.md). Owner signed off the first loop (2026-12-02), before most of what follows.

## Confirmed
### Loop
- Absorb nutrients and smaller enemies, divide automatically, keep the group together, **choose when to reorganize** (never automatic): the group fuses into the main cell and progress is banked. This choice is the heart of the stage.
- Endless procedural map; small start cell; up to 100 duplicates (`maxCells` 101). Duplicates are smaller than the main cell.
- Duplicates get hungry, wander, die, rejoin if they eat, reattach if the main cell comes close. Cells are lost only to hunger or enemies.
- **Hold** left click to reorganize (group pulls in and melts, about 1 s; nothing until ready). A short **click** gathers wanderers. Still main cell: duplicates fetch nearby food. Ready duplicates flash gently ("electrons").
- Score = duplicates²; no points goal, score not shown.
- Cells stay cellular all stage; the fish appears only in the ending; nothing carries into HUNT.
- Camera zoom changes only on reorganize; nutrients never appear on screen; nothing spawns inside the view.

### Enemies
- Agar.io rule (bigger absorbs smaller); prey and hunters from the start, always around, many sizes, they divide, sometimes clumped; giants stay giant on screen.
- Hunters only hunt you while you have duplicates (minions still do).
- Prey never eat duplicates or hurt you; prey too big to eat are surrounded like carriers.

### Zones and currents
| Zone | Food / prey | Enemies | Carriers | Role |
|---|---|---|---|---|
| Light | abundant | very few; duplicates very hard to kill | few, many antidotes | build the group |
| Dark | lots of prey | fewer hunters than before | more | win mutations |
| Toxic | no food, lots of prey | lots, smaller | most, no antidotes | easy growth, toxin almost unavoidable (water infects) |
- Strong currents push everything, including the main cell, and sweep duplicates off.
- Note: earlier text said toxic zones have "very little prey"; the later rule (lots of prey) wins.

### Carriers and infection
- Carriers: large, armoured, never divide or hunt; a density, no timer; appear from the start. Duplicates surround and wear them down (fleeing calls them back); they wither visibly, no health bar.
- A kill gives **one mutant duplicate**; only its line passes it on until a reorganize fuses it.
- Infection comes from traps and toxic cells, never hunters. Toxic water alone does not infect (owner 2026-12-07, 0.26.0). Infected duplicates look sick, spread it, die in time. Traps lure duplicates. Toxicity never ends the stage; healthy mutations are stronger than toxic.
- Antidote carriers burst into hostile shards; eat all to cure toxins and remove one toxic gene.
- Mutations are passive on duplicates (no new controls before a final hybrid) and should change how the group plays, not just stats.

### Mutation tree (rules confirmed; names, abilities, numbers proposed; not playtested)
- Mains: spikes, shell, cleanser, plague; one per run. Only main carriers spawn until a main is written, then other mains wither.
- Supports: glow, tendrils, spores, leech; toxic parasite, frenzy.
- A reorganize writes one leaf (the kind most fused duplicates carried); 4 leaves; pairs bond into hyper-mutations, those into a final.
- Finals in order: Pandemic (plague main), Blight (any parasite/frenzy), Leviathan (4× main), Mirror (AB+AB), else by category Spear/Bastion/Garden. Each changes the group and gives an ability.
- Main+main and main+support pairs have abilities; support pairs add effects only. Happy Parasite, Happy Frenzy, Hive, Rabid, Ravager.
- Plague is special: written at any time, it turns every leaf to plague.
- No reorganizing after the final; both mouse buttons use its ability. Main cell grows on screen per reorganize, looks differ per final, Leviathan huge. No DNA bubbles; a corner icon tree shows the DNA.

### Opening
- Microscope rush (about 9 s, out of focus, then black), then in a fog of war, no text, still camera, calm world: food → prey (first duplicate) → hunter eats it → you eat the hunter → new duplicate → carrier your duplicate strips (you turn blue) → hold to reorganize, fog clears.
- Fresh start only; hold the left button to skip. A mouse-icon ring marks the hold step (the one owner-asked HUD exception).

### Mass growth
- Mass = area, adds on fusion. **Replaced (2026-12-07):** progression is by scale tiers: each reorganize brings a new background, a slight zoom-out and new enemies (`_archive/ORIGIN_ROADMAP_round2.md` milestone 4; current rules in `MASS_AND_GROWTH.md`), instead of everything relative to your size with no zoom-out cap.
- Zoom lags then eases back; outgrown things clump then fade; parallax slows. World-look layers per scale are now wanted (tiers). Rejected: heavier sound/motion on a big cell.

### Boss
- One of three per run, known from the start (its song plays all run): **Mire** (toxic, biggest, very slow, as are its minions), **Bulwark** (shielded brute, many minions), **Umbra** (shadow, smallest, dark level, lures, separates duplicates).
- Arrives after 30 min or when the final hybrid forms (this replaced "full DNA"); screen darkens; brings 5 of your own duplicates; only food spawns during it.
- Always sees you; Bulwark and Umbra cannot be escaped. Mire: arena with no wall, toxic ring and beyond; clock starts once it finds you. Umbra cycles wave → lures → sneak lunge, never lunges at the group.
- All shrink per bud and are absorbed once small. Time limit; losing costs the DNA, all mutations and infections, the meter, a level and size (group stays); the boss returns later.
- Minions chase, hurt you and kill duplicates; duplicates swarm and kill them.

### Payoff, look, music
- Fusion effect grows with duplicates fused; kills burst into motes your cells soak up.
- Through-a-microscope look, slight glass, depth of field by layer, liquid cells joined by short sticky bridges, subtle ink plumes; painted background. Rejected: GPU presets, the scope ring, dust circles and lines, wet 3D-slime surface.
- Music changes with group size; three pocket-operator songs, one per boss (Mire kick/bass, slow industrial; Bulwark warm melodic; Umbra ominous).

### Tools
- Developer tools only in the lab (`?stage=lab`); the game has only Esc and `M`.
- Quiet run log, nothing on screen.

## Proposed
- Group stretches and bunches with speed.
- Boss details, mutation abilities, formations, looks, all numbers.
- From the 0.10 review (none decided, [archive](../_archive/REVIEW_0.10.md)): 12-minute act structure ending on the boss; group size at fusion decides the gift; movement as the group's combat verb; toxic water as the place for strongest mutations; end-of-run lineage picture; recurring witness creature; DNA colours carrying onward (would change a confirmed rule); music layers at 1/3/6/12/25; clearer main cell; shorter stray lines.

## Open
- **What ends ORIGIN?** Decided (owner 2026-12-07): beating the boss. The next reorganize, started by the player, ends ORIGIN with the pull-out into HUNT (built 0.25.0).
- Balance and pacing of a full run; teaching the many systems; whether to stage systems in after the opening; skip the opening for returning players.
- Do carriers hold only healthy mutations (older rule) now that plague carriers exist?
- Mutation tree: does support leaves change a final's formation; should the final call the boss (it does now).
- Parked: duplicates blocking a few hits; hunger as transparency; group hunger "pulse"; herding; toxic fog; world cues instead of dev panels.
