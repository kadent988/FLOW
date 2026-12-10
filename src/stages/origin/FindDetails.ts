/**
 * The longer words of a find's card (owner 2026-12-08): where it comes from, what it does in full, and its
 * numbers; plus what a live demo of it needs. Pure: no drawing. Texts are proposals.
 */
import { DNA_FIND, type FindId } from './Discovery.js';
import { levelList } from './HyperLevels.js';
import { addEffects, capEffects, complexOf, describeEffect, describeMutation, FINALS, hyperInfo, isToxicKind, MAIN_KINDS, mutationOfKind, noEffects, PASSIVES, type FinalKind, type Mutation, type MutationKind, type MutationStat } from './Mutations.js';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** What a demo of it puts in the water against the group. */
export type DemoFoe = 'hunter' | 'prey' | 'toxic' | 'food';

/** Four leaves that make each final (the main first). */
export const FINAL_TREE: Record<FinalKind, MutationKind[]> = {
  spear: ['spikes', 'leech', 'spikes', 'glow'],
  bastion: ['shell', 'tendrils', 'shell', 'spores'],
  garden: ['cleanser', 'glow', 'cleanser', 'tendrils'],
  leviathan: ['spikes', 'spikes', 'spikes', 'spikes'],
  mirror: ['spikes', 'glow', 'spikes', 'glow'],
  pandemic: ['plague', 'plague', 'plague', 'plague'],
  blight: ['spikes', 'parasite', 'spikes', 'frenzy'],
};

/** A fuller description of each leaf, and what to look for. */
const LEAF_ABOUT: Partial<Record<MutationKind, string>> = {
  spikes: 'The attack main. Spiked duplicates swim faster, can eat enemies closer to their own size, and hurt whatever bites them: about half of a hunter’s bites on them fail and throw it back.',
  shell: 'The defence main. A shelled duplicate survives one hit, then its shell regrows over about 20 seconds; hunters also notice it later.',
  cleanser: 'The support main. Cleansers never catch a toxin, and they cure infected duplicates that touch them.',
  plague: 'A main that takes over. Plague duplicates divide into three instead of one, but every one is infected, hungrier and dies in time. Once it takes hold, every leaf becomes plague.',
  glow: 'A light. Prey nearby drift into it and food slides toward it, so the group eats without chasing.',
  tendrils: 'Threads. Duplicates within reach of a tendril cell are linked: they ignore traps, toxic pulls, currents and frenzy, and get less hungry the more are linked.',
  leech: 'Shared meals. Each kill by a leech feeds the whole group a little.',
  spores: 'A second life. When a spore duplicate dies it leaves a spore; if no enemy touches it, it hatches a new duplicate after 5 seconds.',
  antibody: 'A toxin guard. Antibody duplicates push toxic enemies away from them. Paired with a main or a support it becomes a stronger toxin answer.',
  parasite: 'Toxic. Parasites shrink and cling to healthy duplicates, making each host hungrier, and breed. Alone they wander off and die.',
  frenzy: 'Toxic. Frenzied duplicates rush off to attack the nearest thing and wander away from the group; a click calls them back for a moment.',
};

/** A fuller description of each hyper-mutation ability. */
const ABILITY_ABOUT: Record<string, string> = {
  quills: 'Shoots a spine at the nearest prey or hunter in reach, shrinking it; a small enough target dies. Held enemies are aimed at first and take twice the damage.',
  wall: 'When a hunter comes near it stops and becomes a wall for a few seconds: hunters cannot pass it, so duplicates behind it are safe.',
  sanctuary: 'Fully immune. Infected duplicates near it stop losing life while they stay close.',
  outbreak: 'Its daughters are born ready to divide again, so the group swells fast, but every one is plague.',
  decoy: 'When a hunter is near it drops a glowing decoy; hunters chase the decoy instead of your duplicates.',
  cling: 'Fires a line into a prey or hunter, clings to it and holds it in place while shrinking it.',
  bleed: 'Every enemy it touches bleeds and shrinks, and the bleeding feeds the group.',
  burrs: 'When it dies it bursts into spiked spores that hatch as spikes duplicates.',
  hoard: 'It glows so hunters go for it instead of the others, and they bounce off its shell.',
  reef: 'Duplicates near it share its armour: their spare life recharges while they stay close.',
  clamp: 'Clamps a hunter that touches it, holds it, and feeds on it while it is held.',
  baitPoison: 'Launches spores that attract enemies; an enemy that eats one dies.',
  dawn: 'Draws nearby toxic enemies in and turns each one it catches into a new duplicate of yours.',
  mend: 'Nearby duplicates share what they have eaten, so hunger evens out between them.',
  purge: 'Each of its kills cures the nearest infected duplicate.',
  baitConvert: 'Launches spores that attract enemies; an enemy that eats one becomes your duplicate.',
  lance: 'Kills any toxic enemy it touches at once, and is never infected by one.',
  mantle: 'A membrane toxic enemies cannot come close to.',
  vaccine: 'When a toxic enemy comes near, the duplicates around it are immune for a while.',
  serum: 'Every so often one infected duplicate in the group is cured.',
  beacon: 'Draws toxic enemies away from the group into one clump.',
  filter: 'Duplicates near it cannot be infected.',
  phage: 'Drains toxic enemies it touches to death, and the group feeds on them.',
  inoculum: 'Now and then a spore puff cures an infected duplicate near it and withers a toxic enemy.',
  lumen: 'A wide light round it. While one lives, the Umbra cannot make the level fully dark.',
  whirl: 'When two or more enemies are near, a slow whirlpool opens among them for a few seconds and drags them into one clump.',
  lure: 'When a hunter comes near, it launches glowing spores away from the group. Enemies go for them instead of you; eaten, they are simply gone.',
  wisp: 'Small lights travel from it to every bleeding enemy in reach and drain it, feeding the group. Pairs well with Bloodletter and Tick.',
  net: 'Strands run from it to each duplicate linked to it. An enemy that crosses a strand is held fast for a moment.',
  strangle: 'Held enemies near it are drained and shrink, feeding the group. What it touches is held for a moment, now and then.',
  sprout: 'When a linked duplicate near it dies, spores sprout where it fell and hatch into new duplicates.',
  ride: 'Latches onto a bleeding enemy and rides it, draining it and feeding the group.',
  tick: 'Every enemy that dies near it sends a tick to the nearest other enemy, which starts to bleed.',
  puff: 'When three or more enemies bunch up near it, a spore cloud bursts on the clump and shrinks them all; small ones die.',
  latch: 'Latches onto enemies instead of the group and drains them.',
  picky: 'Only attacks enemies smaller than itself, so it no longer throws itself at hunters.',
  drain: 'Slowly drains the duplicate it lives on.',
  rabid: 'Now and then it attacks one of your duplicates that carries a healthy mutation.',
  ravage: 'Clings to your main cell, and every other duplicate you birth withers.',
};

/** How each final forms. */
const FINAL_HOW: Record<FinalKind, string> = {
  spear: 'Forms when both pairs have bonded and your leaves are mostly attack (spikes, leech).',
  bastion: 'Forms when both pairs have bonded and your leaves are mostly defence (shell, tendrils, spores, antibody).',
  garden: 'Forms when both pairs have bonded and your leaves are mostly support (cleanser, glow).',
  leviathan: 'Forms when all four leaves are your main.',
  mirror: 'Forms when both pairs are the same two different leaves.',
  pandemic: 'Forms when plague is your main.',
  blight: 'Forms when any leaf is parasite or frenzy.',
};

/** Where it comes from: how a run gets it. */
export function findOrigin(id: FindId): string {
  if (id === DNA_FIND) return 'Your first reorganize that writes a mutation.';
  const [type, rest] = id.split(':') as [string, string];
  if (type === 'final') return FINAL_HOW[rest as FinalKind];
  if (type === 'hyper') {
    const [a, b] = rest.split('+') as [MutationKind, MutationKind];
    return `${cap(a)} + ${cap(b)}`; // owner 2026-12-08: just the combination
  }
  const k = rest as MutationKind;
  if (k === 'plague') return 'Caught rather than chosen: when most of your group carries plague at a reorganize, it is written into your DNA.';
  if (isToxicKind(k)) return 'Caught from toxic cells and traps; written into your DNA if most of your group carries it when you reorganize.';
  if ((MAIN_KINDS as readonly string[]).includes(k)) return 'A main. Feed on a carrier of it with your duplicates, then reorganize: what most of your group carries is written into your DNA.';
  return 'A support. Its carriers come once your main is written; feed on one, then reorganize to write it into your DNA.';
}

/** The mutation a find stands for (null for a final or the DNA card). */
export function findMutation(id: FindId): Mutation | null {
  const [type, rest] = id.split(':') as [string, string];
  if (type === 'kind') return mutationOfKind(rest as MutationKind);
  if (type === 'hyper') {
    const [a, b] = rest.split('+') as [MutationKind, MutationKind];
    return complexOf(a, b);
  }
  return null;
}

/** The card's longer page: what it does in full, its numbers, and (a leaf) what each copy in your DNA gives every duplicate. */
export function findDetails(id: FindId): { about: string; stats: string[]; passive: string[]; levels?: string[] } {
  const [type, rest] = id.split(':') as [string, string];
  if (id === DNA_FIND) return { about: 'Four leaves, two hyper-mutations and a final: the tree in the corner.', stats: [], passive: [] };
  if (type === 'final') {
    const f = FINALS[rest as FinalKind];
    return { about: `${cap(f.group)}. ${f.ability}. Use it with the right mouse button (and the left, once it has formed).`, stats: [], passive: [] };
  }
  const m = findMutation(id)!;
  const capped: Mutation = { ...m, effects: capEffects(addEffects(noEffects(), m)) }; // as it acts on a duplicate
  const listed = describeMutation(capped);
  const stats = listed.length ? listed : ['no changes to its numbers: its ability is what it does'];
  if (type === 'hyper') {
    const [a, b] = rest.split('+') as [MutationKind, MutationKind];
    const h = hyperInfo(a, b);
    const about = h.ability ? (ABILITY_ABOUT[h.ability] ?? cap(h.text ?? '') + '.') : `No ability of its own: it carries everything both ${a} and ${b} do, added together.`;
    return { about, stats, passive: [], levels: levelList(h.ability) };
  }
  const k = rest as MutationKind;
  const passive = Object.entries(PASSIVES[k] ?? {}).map(([s, v]) => describeEffect(s as MutationStat, v as number));
  return { about: LEAF_ABOUT[k] ?? '', stats, passive };
}

/** What its demo needs in the water. */
export function demoFoe(id: FindId): DemoFoe {
  const [type, rest] = id.split(':') as [string, string];
  if (type === 'final') return rest === 'leviathan' ? 'prey' : 'hunter';
  const kinds = rest.split('+');
  const ability = type === 'hyper' ? hyperInfo(kinds[0] as MutationKind, kinds[1] as MutationKind).ability : undefined;
  if (kinds.includes('antibody') || kinds.includes('cleanser') || ability === 'dawn') return 'toxic';
  if (kinds.includes('spikes') || kinds.includes('shell') || kinds.includes('tendrils') || kinds.includes('frenzy')) return 'hunter';
  if (kinds.includes('glow') || kinds.includes('leech') || kinds.includes('spores')) return 'prey';
  return 'food';
}
