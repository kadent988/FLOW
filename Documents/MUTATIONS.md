# ORIGIN mutations (as built, 0.82.0)

Code is the truth: `src/stages/origin/Mutations.ts` (kinds, pairs, finals), `HyperLevels.ts`, numbers in `OriginConfig.ts`.
**Confirmed:** the rules in "Tree" and the decisions list. **Proposed:** every ability, name and number.

## Tree (confirmed)
- 4 leaves. Each reorganize writes one: the allowed kind most fused duplicates carried.
- **Mains** (one per run): spikes (attack), shell (defence), cleanser (support), plague (toxic). Only main carriers spawn until a main is written; then other mains' carriers wither.
- **Supports:** glow, tendrils, leech, spores, antibody; toxic parasite, frenzy.
- Leaves 1+2 and 3+4 bond into hyper-mutations at the next reorganize; the two hypers bond into the final. No reorganizing after the final.
- **Plague** can take hold any time; it turns every leaf already written into plague.
- Births: each leaf 25%, each hyper 50% (its leaves stop being born), rest plain. Hyper duplicates are bigger (1.8× mass).
- Main cell look: each hyper is half of it; the final replaces it.

## Leaves
Effect = on the duplicate carrying it. Passive = per leaf, on every duplicate.

| Kind | Effect | Passive |
|---|---|---|
| Spikes | eats nearer its size, bites can fail, +30% speed, resists currents | thorns |
| Shell | spare life on a cooldown, hard to see | armour, camo |
| Cleanser | immune, cures nearby (does **not** convert) | immunity |
| Plague | much hungrier, divides extra, dies in time | hungrier |
| Glow | lures prey, pulls food | lure |
| Tendrils | holds to the group, ignores traps, less hungry linked | hold |
| Leech | its kills feed the group | a little |
| Spores | leaves a hatching spore on death | spore chance |
| Antibody | pushes toxic enemies away | repel |
| Parasite / Frenzy (toxic) | feeds off the group / fast, attacks all, wanders | frail / wanders |

## Hyper-mutations
Both parents' effects (same kind twice: 1.5×) plus an ability that fires by itself. Each levels to 3 from kills by its duplicates (40 / 120 / 300); each level is a small boost listed in `HyperLevels.ts` and shown as a ring on the DNA tree.

| Pair | Name | Ability |
|---|---|---|
| spikes+spikes | Quils | shoots the nearest enemy, shrinking it |
| shell+shell | Fortress | becomes a wall when a hunter is near |
| cleanser+cleanser | Panacea | fully immune; infected near it stop dying |
| plague+plague | Outbreak | daughters born ready to divide |
| spikes+glow | Angler | drops a decoy hunters chase |
| spikes+tendrils | Harpoon | clings to enemies, shrinks them |
| spikes+leech | Bloodletter | touched enemies bleed; bleeding feeds the group |
| spikes+spores | Burr | dies into spiked spores that hatch spikes |
| shell+glow | Pearl | draws hunters, they bounce off |
| shell+tendrils | Coral | shares its armour nearby |
| shell+leech | Clam | clamps a hunter and feeds on it |
| shell+spores | Cocoon | bait spores kill the enemy that eats one |
| cleanser+glow | Halo | draws toxic enemies in and converts them |
| cleanser+tendrils | Mender | nearby duplicates share food |
| cleanser+leech | Purger | each kill cures the nearest infected |
| cleanser+spores | Seedbed | bait spores convert the enemy that eats one |
| spikes+antibody | Lancet | kills a toxic enemy on touch |
| shell+antibody | Mantle | toxic enemies cannot come close |
| cleanser+antibody | Vaccine | toxic enemy near: neighbours immune a while |
| glow+glow | Lumen | wide light, pushes back darkness |
| tendrils+tendrils | Weaver | net that holds enemies crossing it |
| leech+leech | Lamprey | rides a bleeding enemy, draining it |
| spores+spores | Puffball | spore cloud bursts on a clump |
| glow+tendrils | Siren | whirlpool drags enemies into a clump |
| glow+leech | Wisp | lights seek and drain bleeding enemies |
| glow+spores | Firefly | glowing spores lure enemies away |
| tendrils+leech | Strangler | drains and holds enemies near it |
| tendrils+spores | Mycelium | linked deaths sprout spores |
| leech+spores | Tick | kills leave a tick that makes the next enemy bleed |
| antibody+antibody | Serum | cures one infected now and then |
| glow+antibody | Beacon | draws toxic enemies into one clump |
| tendrils+antibody | Filter | neighbours cannot be infected |
| leech+antibody | Phage | drains toxic enemies it touches |
| spores+antibody | Inoculum | spore puff cures and withers |
| healthy+parasite | Happy Parasite | latches onto enemies, draining them |
| healthy+frenzy | Happy Frenzy | attacks only smaller enemies |
| parasite+parasite | Hive | drains its host |
| frenzy+frenzy | Rabid | sometimes attacks a healthy duplicate |
| parasite+frenzy | Ravager | rides the main cell; every other birth withers |

## Finals (first match wins; both mouse buttons use the ability)
1. **Pandemic** (plague main): every birth is plague. *Outbreak:* plague duplicates burst; the infected become yours.
2. **Blight** (any parasite/frenzy): duplicates ride enemies. *Harvest:* ridden enemies burst into duplicates.
3. **Leviathan** (4× the main): one huge body, swarmed, slowly loses mass. *Engulf* everything smaller. Spikes pricks, shell halves bites, cleanser drains slower.
4. **Mirror** (same pair twice): half the group mirrors you. *Swap* to the mirror.
5. By most leaves of a category (tie: the main's): **Spear** (attack; *Lunge* the wedge), **Bastion** (defence; *hold* to close the ring), **Garden** (support; *Plant* the group, click to recall).

Categories: attack spikes, leech; defence shell, tendrils, spores, antibody; support cleanser, glow.

## Decisions in force (owner 2026-12-08 unless noted)
- The main decides how you play; supports add abilities. Toxin counters come from hypers (Antibody), not mains.
- Every boss should be beatable from every main (routes: Halo/Seedbed convert, Harpoon/Clam expose, Angler/Pearl take lunges, Lumen reveals).
- Enemy states (each shown by shape or motion): Gathered, Held, Wounded, Exposed, Infected (plague builds only). Setups cause them, payoffs punish them.
- New enemies, each first met alone in a later reorganize: mimic (looks like food; Glow reveals), spitter (toxin from range), thief (drags a duplicate away; Tendrils answers).
- Fewer, slower enemies; one encounter in focus.

## Open / proposed
- Jet support (stream that pushes enemies). Mantle's weakness to spitter shots. Antibody's own look. Hyper levels on carriers.
- Does every main need its own toxin answer? Which hyper, if any, needs the right click?
- Pandemic and Blight main-cell looks may be swapped in `OriginStage` (check on screen).
