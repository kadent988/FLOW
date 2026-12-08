/**
 * What you have ever found (owner 2026-12-07, roadmap milestone 6): the first time a mutation, a
 * hyper-mutation or a final hybrid is yours, the game pauses and says what it is; the Lineage page's list
 * starts empty and fills with these. Kept in the browser's storage (FLOW.exe keeps it too). Everything but
 * load, add and forget is pure.
 */
import { ALL_HYPER_PAIRS, FINALS, hyperInfo, isToxicKind, KIND_INFO, orderPair, type DNATree, type FinalKind, type Mutation, type MutationKind } from './Mutations.js';

/** 'kind:spikes', 'hyper:shell+spikes' (pair in its usual order) or 'final:spear'. */
export type FindId = string;

export const DISCOVERY_KEY = 'flow.discovered';

export const kindId = (k: MutationKind): FindId => `kind:${k}`;
export const hyperId = (a: MutationKind, b: MutationKind): FindId => `hyper:${orderPair(a, b).join('+')}`;
export const finalId = (k: FinalKind): FindId => `final:${k}`;
/** The card at your first reorganize that writes DNA (owner 2026-12-08). */
export const DNA_FIND: FindId = 'info:dna';

/** Every find there is: each named mutation, every hyper-mutation pair, every final, and the DNA card (the lab's Unlock all). */
export function allFinds(): FindId[] {
  const ids: FindId[] = [DNA_FIND];
  for (const k of Object.keys(KIND_INFO) as MutationKind[]) ids.push(kindId(k));
  for (const [a, b] of ALL_HYPER_PAIRS) ids.push(hyperId(a, b));
  for (const f of Object.keys(FINALS) as FinalKind[]) ids.push(finalId(f));
  return ids;
}

/** Everything of yours right now: what your duplicates carry and what is written in your DNA. */
export function carried(cells: readonly { isMain: boolean; state: string; mutation: Mutation | null }[], dna: DNATree): FindId[] {
  const ids = new Set<FindId>();
  const add = (m: Mutation): void => {
    if (m.pair) ids.add(hyperId(m.pair[0], m.pair[1]));
    else if (KIND_INFO[m.kind]) ids.add(kindId(m.kind));
  };
  for (const c of cells) if (!c.isMain && c.state !== 'dying' && c.mutation) add(c.mutation);
  for (const k of dna.leaves) if (KIND_INFO[k]) ids.add(kindId(k));
  for (const m of dna.complexes) if (m) add(m);
  if (dna.final) ids.add(finalId(dna.final.kind));
  return [...ids];
}

/** The words of a find's card. */
export function describeFind(id: FindId): { label: string; name: string; text: string; kinds: MutationKind[]; final: FinalKind | null } {
  const [type, rest] = id.split(':') as [string, string];
  const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
  if (id === DNA_FIND) {
    return {
      label: 'YOUR DNA',
      name: 'DNA',
      text: 'Each time you reorganize, a mutation your duplicates carried is written into your DNA, the tree in the corner. From then on some of the duplicates you make are born carrying it, and every duplicate gains a little of its strength. The right pairs bond into hybrids; complete the tree for a final hybrid.',
      kinds: [],
      final: null,
    };
  }
  if (type === 'final') {
    const f = FINALS[rest as FinalKind];
    return { label: 'FINAL HYBRID', name: f.name, text: `${f.ability}.`, kinds: [], final: rest as FinalKind };
  }
  if (type === 'hyper') {
    const [a, b] = rest.split('+') as [MutationKind, MutationKind];
    const h = hyperInfo(a, b);
    return { label: 'HYPER-MUTATION', name: h.name, text: `${cap(h.text ?? `${a} and ${b} together: their effects add up`)}.`, kinds: [a, b], final: null };
  }
  const info = KIND_INFO[rest as MutationKind];
  return { label: `NEW MUTATION  ·  ${(info?.role ?? '').toUpperCase()}`, name: cap(rest), text: `${cap(info?.text ?? '')}.`, kinds: [rest as MutationKind], final: null };
}

/** Is it a harmful one (its card is drawn red)? */
export function isToxicFind(id: FindId): boolean {
  return describeFind(id).kinds.some((k) => isToxicKind(k));
}

export function loadDiscovered(): Set<FindId> {
  try {
    const raw = window.localStorage.getItem(DISCOVERY_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(list) ? (list as FindId[]) : []);
  } catch {
    return new Set();
  }
}

export function saveDiscovered(found: ReadonlySet<FindId>): void {
  try {
    window.localStorage.setItem(DISCOVERY_KEY, JSON.stringify([...found]));
  } catch {
    // Storage full or blocked: the cards just show again next time.
  }
}

export function forgetDiscovered(): void {
  try {
    window.localStorage.removeItem(DISCOVERY_KEY);
  } catch {
    // Nothing to forget.
  }
}
