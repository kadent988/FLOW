# Stage 2: HUNT

Ocean. A fish. ~15 min. Predators and survival; must feel distinct from ORIGIN.
Code `src/stages/hunt/`, numbers `HuntConfig.ts`. Last worked on 2026-12-02; abilities and later work not owner-tested.

## Confirmed
- Side view: surface (leaping) at the top, seabed at the bottom; deep ocean with varied relief; no camera zoom on evolving.
- Shared handling; abilities may push beyond it as an extra push. They keep momentum, never teleport.
- Hunt prey, avoid threats. Damage → **regression**, one step at a time, then a recovery window. Health = vibrancy. Nothing carries from ORIGIN: everyone gets the same fish.
- **Upgrades:** eating gives points; when enough, the next thing eaten picks: schooling prey = speed + left-click burst; crab = right-click curl (blocks); nipper = spike; seahorse = vitality heal; grouper, flatfish, shrimp = % boosts. Spike kills of shark, predator, eel, stingray each give their own ability.
- Spike hits: predator 3, shark 5; a hit shark attacks back at once.
- Enemies: predators, sharks (hunt), eels (jab from dens), swimming eels (thin), stingrays, nippers, seabed attackers. Seabed life is food, scenery or attacker.
- Art: procedural only; loose hand-drawn shapes, saturated but grainy (matte fish, slightly glossy short paint trails), darker greyer water; tiny black dot eyes, predators white and red, danger readable without colour. Species designs from locked seeds, individuals vary; small creatures in several colours.
- Idle animation; fish cannot fold on itself.

## Proposed
- Eel and ray 2 spike hits; kill abilities jaws / menace / shock / barb; boost mapping (swift, tough, growth); 5 evolution steps; all numbers.
- Ending: at the top step leap and click mid-air → fish hangs, camera pulls out to the planet → BREATHE.

## Open
- Final abilities and balance; is the ending right; pacing (a bot once topped out in seconds, later slowed to 3–4 min against a ~15 min target).
- Den eels and seabed attackers cannot be speared; should wounds show; do snails/starfish deserve an upgrade.
- Painted look differs from ORIGIN's GPU finish; own fish has less character than enemies (0.10 review).
