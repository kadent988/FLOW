# FLOW · ORIGIN mutation table

This is every mutation, hyper-mutation and final hybrid as built (log entries 116–122; hyper abilities from the owner's worksheet `design/HYPER_PAIRS.md`, entry 126).

**The owner confirmed the rules:**
- mains and supports, one main per run, and gated carriers;
- how a final is chosen;
- support pairs only add their effects;
- no reorganizing after the final.

**Every ability, name and number here is a proposal.** The numbers live in `OriginConfig.ts` and `Mutations.ts`.

## How the tree works

- **Leaves:** each reorganize writes one leaf, the kind most of the group carried among the kinds allowed. A tree holds four leaves.
- **Gating:** only main carriers spawn at first. Once a main is written, every carrier kind can spawn, and the other mains' carriers wither.
- **Hyper-mutations:** leaves 1+2 and 3+4 bond into hyper-mutations at the next reorganize. Then the two hyper-mutations bond into the final hybrid.
- **After the final:** you can't reorganize any more. Both mouse buttons use the final's ability.
- **Main cell:** it grows a little on screen with each reorganize, up to 2.6×. After the final it takes the final's shape and colour.

## Mutations (leaves)

A carrier gives a duplicate the mutation. The **effect** applies to the duplicate carrying it. The **passive** is what each leaf in the DNA gives every duplicate, and it stacks per leaf.

| Mutation | Role | Category | Effect on its duplicate | Passive (per leaf, all duplicates) |
|---|---|---|---|---|
| Spikes | main | attack | eats enemies nearer its size; hunter bites can fail and the hunter recoils; +30% speed; fetches food from further; resists currents | small thorns |
| Shell | main | defence | survives a hit now and then; hard for hunters to see | some armour, a little camouflage |
| Cleanser | main | support | immune to toxins; cures toxic duplicates near it | some immunity |
| Plague | main (toxic) | — | infected: much hungrier, but divides extra duplicates; the toxin kills it in time | hungrier |
| Glow | support | support | lures prey and pulls food in | small lure and food pull |
| Tendrils | support | defence | holds on to the group; linked duplicates ignore traps and get less hungry | some hold |
| Spores | support | defence | when it dies it leaves a spore that hatches a new duplicate | a chance of a spore on death |
| Leech | support | attack | its kills feed the whole group | kills feed a little |
| Parasite | support (toxic) | — | small, feeds off the group | starves sooner |
| Frenzy | support (toxic) | — | fast, attacks everything, wanders off | wanders sooner |

- **Plague as your main:** only plague can be written after it.
- **Plague is special, not really a main (entry 122):** it can be written at any point, even after another main; it then turns every leaf already in the tree to plague.
- **Parasite and frenzy:** any leaf of either makes the final Blight.

## Hyper-mutations

A hyper-mutation duplicate has both parents' effects plus its own ability. A pair of one kind is 1.5× as strong. A healthy kind paired with a toxic one tames the toxin: the duplicate isn't infected, but keeps the drawback. The lab can add 3 duplicates of each hyper-mutation with an ability.

### With an ability (main + main, main + support)

| Hyper-mutation | Pair | Ability |
|---|---|---|
| Quils | spikes + spikes | automatically shoots the nearest enemy nearby, shrinking it; kills it once small enough |
| Fortress | shell + shell | when a hunter comes near, it stops and becomes a wall hunters can't pass |
| Panacea | cleanser + cleanser | fully immune to infection; infected duplicates near it stop losing life |
| Outbreak | plague + plague | its daughters are born ready to divide again |
| Angler | spikes + glow | drops a glowing decoy that hunters chase instead |
| Harpoon | spikes + tendrils | clings to an enemy and lowers its size (owner) |
| Bloodletter | spikes + leech | enemies it touches bleed and shrink; the bleeding feeds the group |
| Burr | spikes + spores | when it dies, bursts into spiked spores that hatch as spikes duplicates |
| Pearl | shell + glow | hunters are drawn to it instead of the others, and bounce off |
| Coral | shell + tendrils | duplicates near it share its armour (charge a spare life) |
| Clam | shell + leech | clamps a hunter that touches it and feeds on it while held |
| Cocoon | shell + spores | launches spores that lure enemies; one that eats a spore dies (owner) |
| Halo | cleanser + glow | draws nearby toxic enemies in and converts what it catches into a duplicate; duplicates near it cannot catch toxic water |
| Mender | cleanser + tendrils | nearby duplicates share what they have eaten, hunger evening out |
| Purger | cleanser + leech | each kill cures the nearest infected duplicate |
| Seedbed | cleanser + spores | launches spores that lure enemies; one that eats a spore becomes your duplicate (owner) |

### Happy and toxic pairs (owner 2026-12-07)

| Hyper-mutation | Pair | Ability |
|---|---|---|
| Happy Parasite | any healthy kind + parasite (one mutation, same look and effects whatever tamed it) | latches onto enemies instead of the group, draining them (owner) |
| Happy Frenzy | any healthy kind + frenzy (one mutation) | only attacks enemies smaller than it (owner) |
| Hive | parasite + parasite | slowly drains its host (owner) |
| Rabid | frenzy + frenzy | now and then attacks a duplicate with a healthy mutation (owner) |
| Ravager | parasite + frenzy | parasite-sized; attaches to your main cell; every other duplicate you birth withers (owner) |

### Without an ability (two supports: their effects just add up; owner confirmed 2026-12-07)

| Hyper-mutation | Pair |
|---|---|
| Lumen | glow + glow |
| Weaver | tendrils + tendrils |
| Lamprey | leech + leech |
| Puffball | spores + spores |
| Siren | glow + tendrils |
| Wisp | glow + leech |
| Firefly | glow + spores |
| Strangler | tendrils + leech |
| Mycelium | tendrils + spores |
| Tick | leech + spores |
| Hive | parasite + parasite |
| Rabid | frenzy + frenzy |
| Ravager | parasite + frenzy |

## Final hybrids

The game checks the finals in this order; the first that fits wins:
1. **Pandemic:** plague is the main.
2. **Blight:** any parasite or frenzy leaf.
3. **Leviathan:** all four leaves are the main.
4. **Mirror:** the same main + support pair twice.
5. **Spear, Bastion or Garden:** the category with the most leaves decides; a tie goes to the main's category.

The final calls the boss. Both mouse buttons use its ability.

| Final | How you get it | Group | Ability (left or right click) | Main cell look |
|---|---|---|---|---|
| Spear | mostly attack leaves | forms a wedge ahead of you | **Lunge:** the wedge shoots to the pointer and flows back | orange, a long point ahead with swept fins |
| Bastion | mostly defence leaves | forms a ring around you | **Hold to close:** the ring shrinks into a shell hunters bounce off; you slow down | steel blue, battlements |
| Garden | mostly support leaves | can be planted and left to feed and heal | **Plant** the group at the pointer; click again to call it home | green, five petals |
| Leviathan (spikes, shell, cleanser) | all four leaves the main | no duplicates: one huge body (3.5× and growing with mass) that's swarmed and slowly loses mass; anything born fuses into it | **Engulf:** a wide mouth swallows everything smaller around you | lumpy with a gaping mouth: red (spikes), steel (shell) or pale (cleanser) |
| Mirror | the same main + support pair twice | half the group moves as your mirror image | **Swap:** jump to your mirror image | pale violet, two matching lobes |
| Pandemic | plague is the main | every birth is plague | **Outbreak:** every plague duplicate bursts; what it infects becomes yours | sickly green, covered in boils |
| Blight | any parasite or frenzy leaf | duplicates ride enemies and steer them toward you | **Harvest:** every ridden enemy bursts into new duplicates | dark crimson, hooked thorns |

The Leviathan versions differ in more than colour:
- **Spikes:** pricks what bites it and eats nearer its size.
- **Shell:** bites take half as much mass.
- **Cleanser:** drains half as fast.
