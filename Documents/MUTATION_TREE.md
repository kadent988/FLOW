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

**Round 4 is built (log entry 116, branch `mutation-tree`).** It replaces points 1, 5, 7, 9 and 10 below: one main per run with gated carriers, leech and spores back as supports, the seven finals from round 4 (each with a formation and a right-click ability, E in the lab) and 16 hyper-mutation abilities. The names and texts are in `FINALS` and `HYPERS` in `Mutations.ts`. Points 2, 4, 6 and 8 still hold (plus leech and spores passives and glyphs, a glyph per final, and a mouse icon when the ability is ready). The rest of this list describes entry 115.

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

## The plan, round 2 (planning, 2026-12-04)

This replaces the earlier "six families" draft and the old list of complex twists. **The owner's rules are marked "Owner"; everything else is a proposal.** Nothing in this section is built yet. The current build still uses "How it works now" above.

### Owner's rules (round 2)
- **Plague locks the DNA.** Once plague is written into the DNA, plague is the only kind that can be written after it. The final hybrid is **Pandemic**, and every duplicate the main cell births is plague.
- **Blight:** any toxic DNA other than plague (parasite or frenzy) gives the final hybrid **Blight**.
- **The blob:** one final hybrid lets you never duplicate. You are one massive blob that enemies swarm and attack, and you slowly lose mass.
- **Three more finals:** these should come from the *combinations*, not from the base kinds (not "a spikes final" or "a shell final"). Be creative.
- **Hyper-mutations** (the two-kind complexes, renamed): each should be original and give its duplicates **a new ability that neither parent has**.
- 4–8 final hybrids in all, each changing how you control the group and giving an ability (round 1).

### Which final hybrid you get (proposal)
Checked in this order. The first rule that fits wins:
1. **Pandemic:** any plague leaf. Plague wins even over parasite or frenzy leaves written before it, because it locks the tree.
2. **Blight:** any parasite or frenzy leaf (and no plague).
3. When all four leaves are healthy, **the shape of the tree** decides, not which kinds are in it:
   - **Leviathan:** all four leaves are the same kind (A A + A A). The purest line becomes one body.
   - **Mirror:** both hyper-mutations are the same, from two different kinds (A B + A B).
   - **Chimera:** all four leaves are different (A B + C D).
   - **Conductor:** everything else, where the two branches overlap or are doubles (A A + B B, A A + A B, A A + B C, A B + A C).

That makes 6 final hybrids. Any kind can lead to any of the four healthy finals; only the pattern matters. The corner tree can preview it: as leaves fill, the empty top shows the faint icon of the finals still possible.

If leaves were picked at random from the five healthy kinds: Conductor about 74%, Chimera 19%, Mirror 6%, Leviathan under 1% (a pure line on purpose). Real runs are not random: you choose which carriers to hunt. That suits a "default" final plus three you aim for. Leviathan and Mirror are a goal you hunt for.

### The six final hybrids
The right mouse button is free in play, so the proposal is **right click = the final's ability**.

- **Pandemic** (Owner: any plague)
  - **Group:** every birth is plague, so the group grows explosively, is always infected and dies young.
  - **Right click, Outbreak:** every duplicate bursts at once, infecting enemies around it. Infected prey and hunters turn into your plague duplicates when they die. Your group is spent to convert the area.
  - **Cost:** you can never keep a group. It is a run of constant waves.
- **Blight** (Owner: parasite or frenzy)
  - **Group:** duplicates do not follow you. They latch onto any enemy nearby and ride it, steering it slowly toward you. Your "group" is a herd of infested enemies.
  - **Right click, Harvest:** every ridden enemy is drained at once. They die, burst into new duplicates, and fill the meter.
  - **Cost:** with nothing nearby to ride, duplicates starve fast.
- **Leviathan** (Owner's blob; proposal: four of the same kind)
  - **Group:** none. Every duplicate fuses into you for good and you never divide again. You are huge, enemies of every size swarm you to bite, and each bite takes mass. Your mass slowly drains on its own, and eating restores it. Mass is your health and your size.
  - **Right click, Engulf:** a surge toward the pointer with a wide mouth that swallows everything smaller in its path.
  - **The kind still flavours it:** for example, a spikes Leviathan's surface pricks biters, and a glow Leviathan draws prey into its mouth. These are a few numbers, not new work.
- **Mirror** (A B + A B)
  - **Group:** it splits into two halves. One follows you; the other moves as your mirror image across a point that stays where the split happened. Two places at once, one hand.
  - **Right click, Swap:** you jump to the mirror half and the point moves with you. It is an escape and a trick.
- **Chimera** (A B + C D)
  - **Group:** duplicates stop being followers and become limbs: fixed, never hungry, joined to you in one creature of many kinds.
  - **Right click, Grab:** the limbs reach toward the pointer, wrap what they touch, and pull it in. You can grab a carrier and drag it, or grab prey from afar.
  - **Cost:** limbs never wander, but you can only reach as far as your limbs.
- **Conductor** (everything else)
  - **Group:** the group stops following you and goes where the pointer is, while you move on your own. You and your group are two things you steer.
  - **Right click (hold), Hold the line:** the group spreads into a wall at the pointer that traps prey and blocks hunters. Release it and the group returns.

### The 36 hyper-mutations, each with a new duplicate ability (names and abilities are proposals)
A hyper-mutation duplicate keeps both parents' effects and adds one ability of its own. Pandemic was renamed **Outbreak** so it doesn't share a name with the final hybrid.

**Healthy, same kind twice**
- **Thornback** (spikes + spikes): *Quills.* When it dies, it fires its spikes outward and kills small things around it.
- **Fortress** (shell + shell): *Wall.* When a hunter comes near, it stops dead and becomes a wall for a few seconds. Hunters cannot pass it.
- **Beacon** (glow + glow): *Reveal.* It shows what is hidden near it: traps, the Umbra and anything camouflaged.
- **Panacea** (cleanser + cleanser): *Revive.* It brings back a duplicate that dies near it, once in a long while.
- **Weaver** (tendrils + tendrils): *Web.* It spins threads to nearby duplicates, and prey that touch them stick.

**Healthy, two kinds**
- **Urchin** (spikes + shell): *Roll.* It curls into a spiked ball, rolls straight through smaller enemies, then uncurls.
- **Angler** (spikes + glow): *Decoy.* It drops a glowing bait that hunters chase instead of the group.
- **Scalpel** (spikes + cleanser): *Excise.* It cuts loose an infected duplicate before the toxin spreads. The body becomes food.
- **Harpoon** (spikes + tendrils): *Tow.* It shoots a line into a carrier and drags it toward the group.
- **Pearl** (shell + glow): *Hoard.* It stores what it eats and releases a burst of food when the group is starving.
- **Sanctum** (shell + cleanser): *Quarantine.* It seals an infected duplicate in a bubble, so the toxin pauses and cannot spread.
- **Coral** (shell + tendrils): *Reef.* It roots in place. Currents break around it, and strays come back to it.
- **Halo** (glow + cleanser): *Dawn.* A pulse that cleans toxic water around it for a while.
- **Siren** (glow + tendrils): *Call.* Lost duplicates within a large range come home by themselves.
- **Mender** (tendrils + cleanser): *Graft.* Two starving duplicates next to it merge into one healthy one.

**Healthy + plague** (plague then locks the tree)
- **Bramble** (spikes + plague): *Thicket.* Its daughters root where they are born as thorn bushes that hurt enemies passing by.
- **Cyst** (shell + plague): *Incubate.* It keeps its daughters inside, then bursts with all of them at once when it dies.
- **Wisp** (glow + plague): *Will-o'-wisp.* Prey it lures and infects become your duplicates.
- **Vaccine** (cleanser + plague): *Inoculate.* Duplicates it touches are immune to infection for a while, but hungrier.
- **Mycelium** (tendrils + plague): *Network.* Duplicates linked to it share their hunger evenly.

**Healthy + parasite**
- **Tick** (spikes + parasite): *Burrow.* It digs into a big enemy, kills it slowly from inside and comes out bigger.
- **Hermit** (shell + parasite): *Borrow.* It moves into a dead carrier's shell and wears it as armour.
- **Mirage** (glow + parasite): *Mimic.* It looks like prey. A hunter that eats it is infested and slowed.
- **Symbiote** (cleanser + parasite): *Tend.* It clings to a duplicate so that duplicate never gets hungry, while it slowly dies itself.
- **Leech** (tendrils + parasite): *Siphon.* It tethers to an enemy and pipes its mass into your meter.

**Healthy + frenzy**
- **Berserker** (spikes + frenzy): *Rampage.* Each kill makes it faster and bigger for a few seconds, and it chains.
- **Juggernaut** (shell + frenzy): *Ram.* It charges the nearest hunter and knocks it far away.
- **Flare** (glow + frenzy): *Flashbang.* When it attacks, everything near the target is stunned.
- **Fever** (cleanser + frenzy): *Burnout.* Infected duplicates near it fight in a frenzy until their time runs out, instead of fading.
- **Lasher** (tendrils + frenzy): *Pull.* The whole group is pulled in behind whatever it attacks.

**Toxic + toxic**
- **Outbreak** (plague + plague): *Chain division.* Its daughters divide again right away.
- **Brood** (plague + parasite): *Nest.* It lays eggs on enemies that hatch into plague parasites.
- **Swarm** (plague + frenzy): *Horde.* Its daughters are born frenzied and attack at once.
- **Hive** (parasite + parasite): *Colony.* Many tiny parasites move as one cloud that smothers small prey.
- **Ravager** (parasite + frenzy): *Gorge.* It eats past full and swells with each meal until it bursts into parasites.
- **Rabid** (frenzy + frenzy): *Madness.* Enemies it bites turn on other enemies for a few seconds.

### What this would change in today's build
- **Leaf writing:** once plague is in the DNA, only plague can be written after it.
- **Final hybrid:** one of the six above, picked by the rules above, instead of "{A} {B}".
- **Formations:** each final needs its own way for the group to move. Leviathan, Chimera and Blight change the group the most.
- **Right click:** each final's ability goes on it, with one wordless prompt (a mouse icon, like the one for holding to reorganize).
- **Hyper-mutations:** 36 small abilities. This is the biggest pile of work. Build them in batches, starting with the ones that need no new systems: Quills, Wall, Reveal, Roll, Decoy, Call, Rampage, Ram, Chain division and Horde.

### Risks
- **Pandemic** could feel like a trap: one plague leaf and the run's direction is locked. A carrier's look could warn you (a plague carrier already reads as sick), and the corner tree could show the lock.
- **Leviathan** has no duplicates, so the duplicate systems (hunger, the reorganize meter, mutations) mostly switch off. Its loop needs its own goal, perhaps mass toward the boss.
- **Two-body control** (Mirror and Conductor) is hard with one mouse. Prototype and playtest it before building the rest.
- **36 hyper-mutation abilities** are many small systems. Prove the idea with a batch of about 10 first.

## Round 3 (planning, 2026-12-04)

### Owner decisions
- **Keep** Pandemic, Blight, Mirror and Leviathan.
- **Remove** Chimera and Conductor.
- **Leviathan has a version for each kind:** it depends on which kind fills all four leaves. The owner said 5 types but named 4 (spike, shield, glow, tendrils); open whether cleanser gets one too.
- The owner likes group movement that depends on your duplicates.

### Owner's open ideas
- Should some of the 5 healthy kinds change, to make them more prominent? The owner likes cleanser and wants one attack kind and one defence kind. Tendrils (support-like) and glow (ok) are the uncertain ones.
- **Main and support mutations:** spikes and shell could be mains, glow a support. Perhaps only one main is allowed per run, so there are fewer hyper-mutations to make.

### Problem created by removing Chimera and Conductor
Those two covered about 93% of all-healthy trees. Leviathan (four of one kind) and Mirror (A B + A B) are rare on purpose, so most runs would have no final hybrid. Something has to cover the ordinary tree.

### Proposal: one main per run, supports around it
**Roles**
- **Mains** give the run its identity. There are three healthy mains and one toxic:
  - **Spikes** (attack)
  - **Shell** (defence)
  - **Cleanser** (sustain)
  - **Plague** (toxic; it already locks the tree, which is the same rule)
- **Supports** shape how a main plays.
  - **Healthy supports:** **glow** (economy: food and prey come to you) and **tendrils** (cohesion: the group holds together, no strays). Their weak spot today is being treated as equals of spikes and shell. As supports, their quiet roles fit, so no new kinds are needed.
  - **Toxic supports:** **parasite** and **frenzy**. Any one of them corrupts the tree into Blight.

**Rules**
- **One main kind per run.** The first main written locks out the other mains, the same way plague does. The main may be written again (repeats allowed). Supports can mix freely.

**Finals** (7 systems, within the owner's 4–8)
- **The main's own final** is the ordinary ending. It gives the group a formation and a right-click ability, which is "group movement based on your duplicates" (round 1 drafts):
  - **Spear** (spikes): the group forms a wedge ahead of you; right click lunges it.
  - **Bastion** (shell): the group forms a ring around you; hold right click to close it into a shell.
  - **Garden** (cleanser): plant the colony and call it home; it heals while planted.
- **Leviathan:** all four leaves are your main. There are three versions (spike, shell, cleanser): one system tuned three ways.
- **Mirror:** main + support twice (A B + A B).
- **Pandemic:** plague is the main.
- **Blight:** any parasite or frenzy.

**Hyper-mutations**
- Healthy ones are 12 instead of 15: main twice (3), main + support (6), and support with support (3).
- Plague pairs are 3: support + plague, and plague + plague.
- Toxic-support pairs need no abilities of their own, because they all become Blight.
- So about 15 abilities to build instead of 36. The round 2 list keeps the ones that fit.

### Open problems with this proposal
- **A tree with no main** (only supports) has no final. Lean: the top waits until a main is written, so a support-only player is pushed to hunt a main carrier.
- **Glow and tendrils Leviathans** (owner's list) only exist if supports can fill all four leaves. This would need either a rule that a support-only tree of one kind counts, or dropping those two.

## Round 4 (planning, 2026-12-04)

### Owner decisions
- **Main and support mutations: yes.** Mains are spikes, shell, cleanser and plague.
- **Carriers are gated by the main.**
  - At first, only main carriers spawn.
  - Once you have a main, carriers of every kind start spawning.
- **Leviathan** comes in 3 versions: spikes, shell and cleanser.
- **Plague** creates Pandemic.
  - With plague in your DNA, you can still kill other carriers.
  - A reorganize then changes the DNA only if the group carries plague.
- **The leaf** is the kind most of the group carried, as built: 2 spikes and 1 shell writes spikes.
- **Repeats of your main are fine.** Example trees:
  - 2 spikes, glow, tendrils
  - 3 spikes, glow
- **The ordinary finals are based on attack, defence and support.**
  - Every kind gets a category: glow is support, tendrils is defence.
  - Add a couple more support mutations.

### Proposal
**Categories**

| Category | Main | Supports |
|---|---|---|
| Attack | spikes | **leech** (new support) |
| Defence | shell | tendrils, **spores** (new support) |
| Support | cleanser | glow |

- Parasite and frenzy stay toxic supports with no category: any one of them makes Blight.

**The two new supports**
- **Leech** and **spores** are retired kinds, so their behaviour, seed and look already exist in the code. That makes them cheap to bring back.
  - **Leech:** its kills feed every duplicate, so attack pays the group.
  - **Spores:** a dying duplicate leaves a spore that hatches a new one. That is staying power, so it counts as defence.
- Both are distinct from the mains, unlike flagella, camouflage and magnet, which were merged into spikes, shell and glow.
- This leaves attack and support with two kinds each, and defence with three.
- **Option for a fourth support:** a brand-new support-category support (for example, a "scout" that finds carriers), if support feels thin in play.

**One main kind per run**
- Your first main locks out the others, but repeats of it are fine.
- **When the gate opens:** when a main is written into the DNA at a reorganize, not when its carrier dies.
  - That way the first leaf is always a main (or a toxin from a trap), so the "tree with no main" problem from round 3 cannot happen.
  - Main carriers keep spawning after the gate opens.

**Final hybrids** (checked in this order)
1. **Pandemic:** plague is the main.
2. **Blight:** any parasite or frenzy leaf.
3. **Leviathan** (spikes, shell or cleanser version): all four leaves are the main.
4. **Mirror:** main + support twice (A B + A B).
5. **Otherwise,** count the four leaves' categories. The biggest category decides, and a tie goes to the main's category:
   - **Spear** (attack): the group forms a wedge ahead of you; right click lunges it.
   - **Bastion** (defence): the group forms a ring around you; hold right click to close it into a shell.
   - **Garden** (support): plant the colony and call it home; it heals while planted.

   Examples:
   - Shell + tendrils + spores + leech → Bastion.
   - Shell + leech + leech + glow → Bastion (attack and defence tie, so the main decides).

That makes 7 final systems: Spear, Bastion, Garden, Leviathan (3 tunings), Mirror, Pandemic and Blight.

**Hyper-mutations**
- **Main + main** (3) and **main + support** (12) each get their own ability, for 15 in all.
- **Support + support** pairs only add their effects together, with no ability of their own.
- **Plague pairs** (support + plague, plague + plague) get abilities. Toxic-support pairs do not, because they become Blight.
- The round 2 list is the starting point, but it needs redoing for leech and spores and for the categories.

### Owner decisions (round 4, confirmed)
- **One main per run:**
  - Once you choose a main, the other main carriers wither and stop spawning.
  - Plague can still reach you (carriers, infection), but with a healthy main it can never be written into your DNA.
- **Support pairs:** two supports bonding add their effects together, with no new ability.
- **New supports:** leech (attack) and spores (defence) come back as supports.
- **The rest of round 4 is approved:**
  - Categories
  - The gate opening when a main is written into the DNA
  - The final order: Pandemic, Blight, Leviathan, Mirror, then Spear, Bastion or Garden
  - 15 hyper-mutation abilities

### Open
- With plague as the main, can support carriers be written before the plague leaf? It cannot happen if the first leaf is always the main. It can if a trap infects the group with plague later; then plague still locks from that point on.
- Do the category finals (Spear, Bastion, Garden) keep the formations from round 1, or should the support leaves change the formation too?

## Final hybrid ideas (later)
- The main cell's look changes with the final hybrid: its parts, its colour, a crown of the four leaves.
- The lineage picture at the end of ORIGIN: the tree drawn large, with the run's moments along its branches. This would carry into the pull-out to HUNT.
- What the final hybrid could mean for the boss: a type picked to counter it, or the hybrid as your weapon against it.

## Open questions (ask one at a time)
0. Round 2: should Pandemic win over Blight when the DNA has both plague and parasite or frenzy (proposed: yes, because plague locks)?
1. Should the leaf be the kind most of the group carried (now), or should the player choose somehow?
2. Should the final hybrid call the boss (now), or should the boss stay on its timer only?
3. Once the tree is full, carriers still give mutant duplicates, but they no longer change the DNA. Is that right?
4. Should losing to a boss clear the whole tree (now), or only the final hybrid?
