/**
 * The gene lineage (owner 2026-12-05, log entry 118): every ORIGIN run is a generation, kept with the genes
 * it wrote, so the pause menu can show past runs and what their genes did. Kept in the browser's storage
 * (FLOW.exe keeps it too). The record and the codex are pure; load and save touch storage.
 */
import { ALL_KINDS, FINALS, HYPER_PAIRS, type FinalKind, type MutationKind } from './Mutations.js';

export interface LineageEntry {
  /** One per run. */
  id: string;
  /** When the run began (ISO time). */
  at: string;
  /** Seconds of play. */
  seconds: number;
  /** Reorganizations. */
  level: number;
  leaves: MutationKind[];
  complexes: { name: string; pair: [MutationKind, MutationKind] }[];
  final: { kind: FinalKind; name: string; main: MutationKind | null } | null;
}

export const LINEAGE_KEY = 'flow.lineage';
export const LINEAGE_MAX = 60;

/** What the stage knows about a run, turned into a lineage entry. */
export function lineageEntryOf(run: {
  id: string;
  at: string;
  seconds: number;
  level: number;
  leaves: readonly MutationKind[];
  complexes: readonly ({ name?: string; kind: MutationKind; pair?: readonly MutationKind[] } | null)[];
  final: { kind: FinalKind; name: string; main: MutationKind | null } | null;
}): LineageEntry {
  const complexes: LineageEntry['complexes'] = [];
  for (const c of run.complexes) {
    if (!c) continue;
    const pair = (c.pair && c.pair.length === 2 ? [c.pair[0], c.pair[1]] : [c.kind, c.kind]) as [MutationKind, MutationKind];
    complexes.push({ name: c.name ?? c.kind, pair });
  }
  return {
    id: run.id,
    at: run.at,
    seconds: Math.round(run.seconds),
    level: run.level,
    leaves: [...run.leaves],
    complexes,
    final: run.final ? { ...run.final } : null,
  };
}

/** Is the run a generation? Only a completed one, that reached its final hybrid (owner 2026-12-08). */
export function worthKeeping(e: LineageEntry): boolean {
  return e.final !== null;
}

/** The list with this entry in it (newest first), replacing an older copy of the same run, at most `max`. */
export function withEntry(list: readonly LineageEntry[], e: LineageEntry, max = LINEAGE_MAX): LineageEntry[] {
  return [e, ...list.filter((x) => x.id !== e.id)].slice(0, max);
}

/** How much of the tree the lineage has ever found. */
export function codex(list: readonly LineageEntry[]): { kinds: number; kindsOf: number; hypers: number; hypersOf: number; finals: number; finalsOf: number } {
  const kinds = new Set<string>();
  const hypers = new Set<string>();
  const finals = new Set<string>();
  const abilityNames = new Set(HYPER_PAIRS.map(([, , h]) => h.name));
  for (const e of list) {
    for (const k of e.leaves) kinds.add(k);
    for (const c of e.complexes) if (abilityNames.has(c.name)) hypers.add(c.name);
    if (e.final) finals.add(e.final.kind);
  }
  const active = ALL_KINDS.filter((k) => !['flagella', 'magnet', 'camouflage', 'bloat', 'contagion'].includes(k));
  return { kinds: kinds.size, kindsOf: active.length, hypers: hypers.size, hypersOf: abilityNames.size, finals: finals.size, finalsOf: Object.keys(FINALS).length };
}

export function loadLineage(): LineageEntry[] {
  try {
    const raw = window.localStorage.getItem(LINEAGE_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    // Dull leaves are gone (owner 2026-12-07): leave them out of old generations too.
    const known = (k: MutationKind): boolean => (ALL_KINDS as readonly string[]).includes(k);
    // Runs saved before 0.46.0 that never reached a final hybrid are left out too.
    return Array.isArray(list) ? (list as LineageEntry[]).filter((e) => e && e.final).map((e) => ({ ...e, leaves: e.leaves.filter(known), complexes: e.complexes.filter((x) => x.pair.every(known)) })) : [];
  } catch {
    return [];
  }
}

export function saveLineage(e: LineageEntry): void {
  if (!worthKeeping(e)) return;
  try {
    window.localStorage.setItem(LINEAGE_KEY, JSON.stringify(withEntry(loadLineage(), e)));
  } catch {
    // Storage full or blocked: the lineage is a nicety, never worth an error.
  }
}
