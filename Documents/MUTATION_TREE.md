# ORIGIN mutation tree

Built on branch `mutation-tree`, log entry 115 (2026-12-04). **The owner called this "all just ideas for right now"**: the structure below follows the owner's message; every name, number, passive and power is a proposal, waiting for a playtest.

## From the owner's message (direction, not locked)
- Few starting mutations, with a cap (owner: "maybe 4").
- Mutations bond in pairs into more complex mutations; the complex ones bond into a final hybrid. Each run draws a lineage picture.
- The final hybrid affects the main cell.
- Every mutation has a passive as well as its birthing DNA (the mutant duplicates the main cell births).
- Any mutation can combine with any other.
- For now: 3 toxic (plague, parasite, frenzy) and 5 healthy (spikes merged with flagella, shell with camouflage, glow with magnet, cleanser, tendrils).
- The same kind may be taken more than once (four spikes = only spike duplicates, and a stronger final).
- A much better way to see your DNA. Icons are fine if needed.

## How it works now (proposals)
1. **Four leaves.** Each reorganize writes one leaf: the kind that most of the fused group carried. Healthy and toxic kinds both count, and a complex duplicate counts for both of its kinds. Only four leaves fit.
2. **Pairs bond.** Leaves 1+2 and leaves 3+4 are pairs. A full pair bonds into a complex mutation at the *next* reorganize, so you see it waiting (a pulsing gold link).
3. **The final hybrid.** Once both complexes exist, they bond into the final hybrid at the reorganize after that. A full tree takes about six reorganizes. The final hybrid now calls the boss (it replaces the old "full DNA" trigger; the 30-minute timer still applies).
4. **Passives.** Every leaf gives every duplicate a weak passive, which stacks per copy:
   - spikes: small thorns
   - shell: armour and a little camouflage
   - glow: a small lure and food pull
   - cleanser: some immunity
   - tendrils: some hold
   - plague: hungrier
   - parasite: starves sooner
   - frenzy: wanders sooner
5. **Births.** The main cell births the top of each branch: a pair's two leaves until it bonds, then its complex.
6. **Complexes.** A complex has both parents' effects. One kind twice is 1.5×. A healthy kind tames a toxin: the duplicate is not infected (it does not die of it) but keeps the drawback. Two toxins stay toxic. A complex duplicate looks like its first kind and wears both kinds' parts.
7. **The final hybrid** acts on the main cell. Each kind counts by its share of the four leaves (one leaf = ¼), and four of the same kind is 1.5×.
   - spikes: eats nearer its size, and hunters' bites on it can fail
   - shell: hunters take less of the meter
   - glow: lures prey and pulls food toward the main cell
   - cleanser: cures duplicates near it and gives every duplicate some immunity
   - tendrils: duplicates reattach from much further, and every duplicate holds better
   - plague: the main cell births extra duplicates, but all duplicates are hungrier
   - parasite: more meter from what duplicates eat, but duplicates are hungrier
   - frenzy: the main cell eats bigger things, but duplicates wander sooner

   Its name is "{first complex} {second complex}", or "Great {name}" when both are the same.
8. **Display.** A small, faint icon tree sits in the bottom-left corner: leaves at the bottom, complexes above, the final hybrid on top. It brightens for 4 s when it changes and while you hold to reorganize, and it is hidden until the first leaf. Each glyph has its own shape, so colour is not needed to tell them apart; toxic glyphs are also reddish:
   - spikes: starburst
   - shell: ridged dome
   - glow: rays
   - cleanser: plus
   - tendrils: waves
   - plague: dot cluster
   - parasite: crescent
   - frenzy: zigzag
9. **Old hybrids retired.** Purifier, Predator, Lantern swarm, Berserker, Bloom and Symbiote no longer form. Their code stays, reachable only through old tests.
10. **Retired kinds.** Flagella, spores, magnet, camouflage, leech, bloat and contagion are no longer found in the world. They keep their seeds, so the looks don't shift.

## The 36 complexes (names are proposals)
| | spikes | shell | glow | cleanser | tendrils | plague | parasite | frenzy |
|---|---|---|---|---|---|---|---|---|
| **spikes** | Thornback | Urchin | Angler | Scalpel | Harpoon | Bramble | Tick | Berserker |
| **shell** | | Fortress | Pearl | Sanctum | Coral | Cyst | Hermit | Juggernaut |
| **glow** | | | Beacon | Halo | Siren | Wisp | Mirage | Flare |
| **cleanser** | | | | Panacea | Mender | Vaccine | Symbiote | Fever |
| **tendrils** | | | | | Weaver | Mycelium | Leech | Lasher |
| **plague** | | | | | | Pandemic | Brood | Swarm |
| **parasite** | | | | | | | Hive | Ravager |
| **frenzy** | | | | | | | | Rabid |

Today a complex is simply both parents' effects added together. The ideas below are possible special twists, to try later one at a time. None is built.

- **Angler** (spikes+glow): lures prey straight onto its spikes, so a lured kill feeds the group.
- **Harpoon** (spikes+tendrils): grabs a fleeing prey and reels it back in.
- **Pearl** (shell+glow): its glow hides the group from hunters for a moment after a hit.
- **Sanctum** (shell+cleanser): infected duplicates next to it stop losing life.
- **Coral** (shell+tendrils): linked duplicates share the shell's spare life.
- **Siren** (glow+tendrils): lured prey get tied in place.
- **Mender** (cleanser+tendrils): cures along the links, not just nearby.
- **Bramble** (spikes+plague): its extra daughters are born spiked.
- **Cyst** (shell+plague): sealed; it divides only when it is safe.
- **Hermit** (shell+parasite): the parasite lives inside the shell and feeds its host.
- **Juggernaut** (shell+frenzy): charges and cannot be eaten while charging.
- **Wisp** (glow+plague): leaves glowing motes that lure prey for a few seconds.
- **Mirage** (glow+parasite): hunters chase a false glow.
- **Flare** (glow+frenzy): flashes and stuns prey before it attacks.
- **Vaccine** (cleanser+plague): its daughters are immune.
- **Symbiote** (cleanser+parasite): the old Symbiote; it feeds its host instead of starving it.
- **Fever** (cleanser+frenzy): burns infections out of whatever it touches.
- **Mycelium** (tendrils+plague): a web of daughters that stay linked.
- **Leech** (tendrils+parasite): the old leech; its kills feed every linked duplicate.
- **Lasher** (tendrils+frenzy): whips enemies near the group.
- **Pandemic, Brood, Swarm, Hive, Ravager, Rabid** (two toxins): strong but costly. Each could be a deliberate bargain, such as a big swarm that starves fast.

## Final hybrid ideas (later)
- The main cell's look changes with the final hybrid: its parts, its colour, a crown of the four leaves.
- The lineage picture at the end of ORIGIN: the tree drawn large, with the run's moments along its branches. This would carry into the pull-out to HUNT.
- What the final hybrid could mean for the boss: a type picked to counter it, or the hybrid as your weapon against it.

## Open questions (ask one at a time)
1. Should the leaf be the kind most of the group carried (now), or should the player choose somehow?
2. Should the final hybrid call the boss (now), or should the boss stay on its timer only?
3. Once the tree is full, carriers still give mutant duplicates, but they no longer change the DNA. Is that right?
4. Should losing to a boss clear the whole tree (now), or only the final hybrid?
