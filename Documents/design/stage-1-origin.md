# Stage 1: ORIGIN

Microscopic. A cell, then a group. Target ~10 min. Pressure low, rising.
Rules `src/stages/origin/OriginSim.ts`, **numbers `OriginConfig.ts` (all numbers are proposals unless marked)**. Related: [mutations](../MUTATIONS.md), [mass and growth](../MASS_AND_GROWTH.md). Owner signed off the first loop (2026-12-02), before most of what follows.

## Confirmed
### Loop
- Absorb nutrients and smaller enemies, divide automatically, keep the group together, **choose when to reorganize** (never automatic): the group fuses into the main cell and progress is banked. This choice is the heart of the stage.
- Endless procedural map; small start cell; up to 100 duplicates (`maxCells` 101). Duplicates are smaller than the main cell.
- Duplicates get hungry, wander, die, rejoin if they eat, reattach if the main cell comes close. Cells are lost only to hunger or enemies.
- **Hold** left click to reorganize (group pulls in and melts, about 1 s; nothing until ready). A short **click** gathers wanderers. Still main cell: duplicates fetch nearby food. Ready duplicates flash gently ("electrons").
- Score = duplicates²; no points goal, score not shown.
- Cells stay cellular all stage; nothing carries into HUNT (the fish ending is switched off, owner 2026-12-14).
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

### Mutation tree
See [MUTATIONS.md](../MUTATIONS.md). No DNA bubbles; a corner icon tree shows the DNA.

### Opening
- Microscope rush (about 9 s, out of focus, then black), then in a fog of war, no text, still camera, calm world: food → prey (first duplicate) → hunter eats it → you eat the hunter → new duplicate → carrier your duplicate strips (you turn blue) → hold to reorganize, fog clears.
- Fresh start only; hold the left button to skip. A mouse-icon ring marks the hold step (the one owner-asked HUD exception).

### Mass growth
Scale tiers by mass thresholds: [MASS_AND_GROWTH.md](../MASS_AND_GROWTH.md). Zoom lags then eases back; outgrown things clump then fade.

### Boss
- One of three per run, known from the start (its song plays all run): **Mire** (toxic), **Bulwark** (shielded brute), **Umbra** (shadow, dark level). Boss update (owner 2026-12-10): all three the same difficulty (same size, speed, clock, health).
- Arrives when the final hybrid forms (owner 2026-12-14; the 30 min timer only runs with tiers off); starts just off screen; brings 5 of your own duplicates; only food spawns during it.
- Staging (owner 2026-12-10): the background turns to the boss's own wash; a very subtle white health bar at the bottom of the screen with the boss's name above it.
- Phases (owner 2026-12-10), repeating: **attack** (dodge its attack on screen) then **minions** (it splits minions off itself, which is what lowers its health). Kill every minion: attack again. Lose every duplicate during a minion phase: its live minions rejoin it and it regains their health. No health and no minions left: beaten.
- The Mire, boss update 3 (owner 2026-12-10): its intro boils your screen (rising bubbles, a green throb) for 4.5 s, then it surfaces beside you; only then its name and bar. Very large (1.8x), hardly moves: sits round you, drifting. Each attack phase: a toxic ring at your screen's edge; touching it turns every duplicate toxic and withers them 5 s later (cures do not help). Attacks: clumps of sprays falling from above (bigger), and toxic bubbles drifting across the screen (hurt anything inside). Each survived minion phase it splits in two; each split adds a clump, a splash per clump, two bubbles, and attacks 25% more often. Boss zoom 0.62. Numbers are proposals.
- 0.88 (owner 2026-12-10): no swimming through an enemy you cannot eat (core 0.7 of its radius). The Mire throws 6 globs (+3 per split) scattered in its ring, not at you; spills last 15-20 s and stay through minion phases. Bubbles 3, faster. Split halves bud side by side and stay in the ring's centre.
- The Mire, 0.87 (owner 2026-12-10): ring round the Mire, inside 5x wider (ringAt 4.4 half sides), band 0.35 again; it stays put after its intro (you can reach it); past the rim, sludge: speed x0.4 and slower response; a spitter with every 3rd minion; size 2.4x; minions 50..350 mass. Supersedes the 0.86 ring and size below.
- The Mire, 0.86 (owner 2026-12-10): intro 12 s (6 s boil, 6 s building itself out of streaming toxin at its seat, touching nothing); size 3x; ring band 5x wider (off screen), the world past it drowned in toxin; it splits every time a minion phase ends (a lost group too). All bosses' minions: mass 30..480 with tiers (even spread, grown like hunters). Numbers are proposals.
- Intros (owner 2026-12-10): Mire stomps in, loud and chaotic (harmless sludge splashes); Bulwark hunts you down from far off; Umbra sneaks up from behind, eyes opening in the dark. No clock and no attacks until it reaches you. The camera zooms out for the fight. Each boss has its own background art (swamp, steel shards, violet tendrils) and its own inks in the Background style; zones are hidden during a fight.
- Two attacks each, switching every 6 s (owner; second ones are proposals): Mire spray / torrent (a line of globs landing in turn); Bulwark shockwave / charge (marked lane, then straight through); Umbra lunge / snares (dark rings that close and snap).
- Attacks (owner): Mire spits toxin up that falls on and around you (landing marked); Umbra marks you from the dark and lunges through where you are; Bulwark (proposal) stamps out shockwaves with one gap, its shield up while it attacks. Mire minions are toxic.
- Bulwark (owner 2026-12-14): wanders after you with echoing stomps and gathers health the longer you keep away; a large bubble bounces you off. Its attack phase: three still, armoured guard giants that must all die (each gives nutrients; one left too long slams you and withers duplicates), with waste beams in a half circle toward you and the shockwave; the charge is gone. Umbra lunges eased (slower, longer warning). Numbers are proposals.
- Minions are sized from the hunters' mass range, like any enemy (owner). They chase, hurt you and kill duplicates; duplicates swarm and kill them.
- Proposals: each minion phase tops the group up to 5; attacks are cleared when a minion phase starts; 3 minion phases of 6 empty its health; the clock (180 s) and losing (DNA, mutations, meter, a level; group stays; it returns later) are unchanged. Removed: Mire arena and search, toxic clouds, Umbra lures and wave cycle, Bulwark shield timer, absorbing the boss.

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
- **What ends ORIGIN?** Decided (owner 2026-12-07): beating the boss. The next reorganize, started by the player, ends the run. Changed 2026-12-14 (0.125.0): running out of time ends it the same way, the pull-out into HUNT is removed, and a reward card (a pot or seed, plus the boss song on a win) leads back to the title. Open: how HUNT is reached, and the stage-end outward zoom (a confirmed principle).
- Balance and pacing of a full run; teaching the many systems; whether to stage systems in after the opening; skip the opening for returning players.
- Do carriers hold only healthy mutations (older rule) now that plague carriers exist?
- Mutation tree: does support leaves change a final's formation; should the final call the boss (it does now).
- Parked: duplicates blocking a few hits; hunger as transparency; group hunger "pulse"; herding; toxic fog; world cues instead of dev panels.
