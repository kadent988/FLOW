# Gameplay update (ORIGIN): brainstorm

Started 2026-12-08. Goal: polish and balance ORIGIN's gameplay. Mutations, hyper-mutations, enemies and bosses should work together and feel intentional. Order: mutations, then enemies, then progression, then bosses last.

## Confirmed (owner 2026-12-08)
- **The main decides how you play:** spikes = attack, shell = defence, cleanser = converting and support.
- **Supports add abilities and combinations.** More support mutations may be added.
- **Every boss can be beaten from every main.** Each main has an obvious route against each boss.
- **Enemy states are in,** infected especially.
- **Infected is a plague-build state only.**
- **Hyper-mutations level up, to level 3.** Leaves do not level. (How they level and how it shows: proposed, in the doc.)
- **The cleanser leaf does not convert;** converting enemies comes from cleanser hyper-mutations (e.g. Halo, Seedbed).
- **Support pairs get small abilities.**
- **Hyper-mutation abilities fire automatically where possible.** A right-click ability is allowed if one really needs it.
- **New enemies the owner likes:** mimic, spitter, thief.
- **Fewer enemies, and each one matters:** never a crowd on screen. The game is slow, and everything is clear, so decisions are intentional.
- **Toxin counters come from hyper-mutations, not the mains:** spikes and shell have no innate toxin counter. A new support, **Antibody**, provides it.
  - Spikes + Antibody kills toxic enemies quicker.
  - Shell + Antibody keeps toxic enemies from coming close, but takes extra damage from enemy projectiles.
- **Hyper-mutation duplicates are bigger than plain ones.** (1.5 times the mass: proposal.)
- **Every hyper-mutation has its own model, based on its two mutations but unique.** Hyper-mutations are hand-designed; pairs of two supports are generated from their parents. (Which counts as which: Hive, Rabid and Ravager are treated as hand-designed, since they have abilities. Proposal.)

## Proposed (not decided)
### Enemy states (each shown by shape or motion, never colour alone)
- **Gathered:** pulled into a clump.
- **Held:** tethered and still.
- **Wounded:** bleeding, leaves a trail.
- **Infected:** boils; spreads to neighbours.
- **Exposed:** shell cracked open.

Setups put enemies into a state; payoffs punish it.
- Built (0.53.0): Gathered (2+ enemies close, slower) and Exposed (Harpoon, Clam; double damage from drains and Quils) as states; Held and Wounded got shape cues. Proposals, log entry 165.
- Built (0.54.0): Infected from Outbreak (touch) and Pandemic, spreading by touch, twice as fast with an Outbreak (owner: Outbreak and Pandemic only; numbers proposals, log entry 166).

### New supports, to give every main an answer to every boss
- **Antibody** (support, confirmed): pushes toxic enemies away (owner). Proposed pairs: Lancet (spikes), Mantle (shell), Vaccine (cleanser), Serum, Beacon, Filter, Phage, Inoculum.
  - Built (0.47.0 and 0.49.0): Lancet, Mantle, and the small abilities of Vaccine, Serum, Beacon, Filter, Phage and Inoculum (abilities and numbers are proposals; log entry 160).
  - Built (0.52.0): small abilities for the ten support pairs (Lumen, Siren, Firefly, Wisp, Weaver, Strangler, Mycelium, Lamprey, Tick, Puffball); proposals, log entry 164.
- **Jet** (support, attack): pushes enemies away in a stream. It is a second way to gather, against walls or currents.

### Routes: main × boss
| | Mire (toxic) | Bulwark (shielded) | Umbra (shadow) |
|---|---|---|---|
| **Spikes** | Bloodletter or Quils kill minions before they touch; Antibody covers the toxin | Harpoon holds and exposes; Quils shoots the exposed | Angler's decoy takes the lunge; Glow reveals |
| **Shell** | Coral shares armour; Antibody; shell blocks some toxic touches | Clam clamps and exposes; Fortress walls off the charges | Pearl draws and bounces the lunge; Weaver or Coral keep the group whole |
| **Cleanser** | Halo converts its minions (a hyper); Panacea and Purger | Seedbed converts minions to fight for you; Mender sustains | Halo's light reveals; Mender keeps a split group fed |

### Pacing
- Roughly half the enemy density.
- One encounter in focus at a time.
- Slower global speeds.
- Each new enemy type is first met alone.

This changes confirmed rules in `stage-1-origin.md`: prey and hunters always around and clumped, and the toxic zone with lots of enemies. The owner should confirm before those rules change.

### New enemies
- **Mimic:** looks like food until close; Glow reveals it.
- **Spitter:** shoots toxin from range.
- **Thief:** drags a duplicate away to be chased; Tendrils answers it.

Each arrives in a later reorganize.

## Open
- Does every main need its own toxin answer, or is Mire meant to be hardest without cleanser?
- How many states to build first. Proposal: infected, held, gathered.
- Where plague, parasite and frenzy fit.
- Which hyper-mutation, if any, needs the right click.
