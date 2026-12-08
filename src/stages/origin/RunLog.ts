/**
 * The quiet run log (owner, 2026-12-04, log entry 98): numbers from one ORIGIN run, for playtests.
 * Pure: it listens to the sim's events and a small snapshot of its state, and keeps a plain object
 * that is saved as JSON (RunStore.ts does the saving). Nothing here is shown in the game or changes play.
 * The format is a proposal (`RUN_FORMAT`).
 */
import type { LossCause, SimEvent } from './OriginSim.js';

export const RUN_FORMAT = 'flow-origin-run/2';

export type ZoneName = 'light' | 'dark' | 'toxic';
const ZONES: readonly ZoneName[] = ['light', 'dark', 'toxic'];

export type EndReason = 'quit' | 'restart' | 'ending' | 'closed';
export type BossResult = 'win' | 'outOfTime';

/** Things the page knows when a run starts. */
export interface RunMeta {
  id: string;
  /** Wall clock, ISO 8601. */
  startedAt: string;
  version: string;
  commit: string | null;
  /** 'full' (the whole game) or 'origin' (the ORIGIN-only edition). */
  edition: string;
  width: number;
  height: number;
  pixelRatio: number;
}

/** What the log reads from the sim each step (kept small so the log stays independent of the sim). */
export interface RunState {
  level: number;
  duplicates: number;
  bossType: string | null;
  bossName: string | null;
  /** The zone the main cell is in (the strongest of the mix), or null while zones are off. */
  zone: ZoneName | null;
}

export type LossTotals = Record<LossCause, number> & { total: number };

export interface Reorganization {
  /** Seconds of play since the run started. */
  t: number;
  fused: number;
  level: number;
  /** How many times bigger you are than at the start (the world shrinks around you on each reorganize). */
  growth: number;
  banked: number;
  /** The zone you reorganized in. */
  zone: ZoneName | null;
  /** Running totals of duplicates lost, at this moment. */
  lost: LossTotals;
}

export interface Gain {
  t: number;
  /** A mutant duplicate from a carrier kill, a mutation written into the DNA at a reorganize, or a hybrid. */
  what: 'mutant' | 'dna' | 'hybrid';
  name: string;
  toxic?: boolean;
}

export interface BossAttempt {
  /** When it arrived (seconds of play). */
  arrived: number;
  /** When it found you (the Mire's clock starts then); null if it never did. */
  found: number | null;
  result: BossResult | null;
  ended: number | null;
  /** Seconds from arrival to the result (or to the end of the run). */
  seconds: number;
}

export interface RunData {
  format: string;
  id: string;
  startedAt: string;
  version: string;
  commit: string | null;
  edition: string;
  resolution: { width: number; height: number; pixelRatio: number };
  /** Average frames per second over the whole run, and the share of frames slower than 1/30 s. */
  fps: { average: number; slowShare: number };
  /** Seconds of play (pauses not counted). */
  playTime: number;
  /** Null while the run is going (or if the game was force-closed or crashed before it could say). */
  end: { reason: EndReason; at: string; t: number } | null;
  /** Wall clock of the last save; set by the store. */
  savedAt: string | null;
  level: number;
  duplicates: number;
  growth: number;
  reorganizations: Reorganization[];
  lost: LossTotals;
  /** Seconds spent in each zone (where the main cell was), and duplicates lost while there. */
  zones: Record<ZoneName, { seconds: number; lost: number }>;
  gained: Gain[];
  boss: { type: string | null; name: string | null; attempts: BossAttempt[]; wins: number };
}

const CAUSES: readonly LossCause[] = ['hunter', 'prey', 'toxic', 'boss', 'hunger', 'carrier', 'giant', 'other'];

function noLosses(): LossTotals {
  return { hunter: 0, prey: 0, toxic: 0, boss: 0, hunger: 0, carrier: 0, giant: 0, other: 0, total: 0 };
}

const round = (v: number, places = 1): number => Math.round(v * 10 ** places) / 10 ** places;

function cap(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Hybrid kinds to their names, so this file needs nothing from Mutations' data. */
const HYBRID_NAMES: Record<string, string> = {
  purifier: 'Purifier',
  predator: 'Predator',
  lantern: 'Lantern swarm',
  berserker: 'Berserker',
  bloom: 'Bloom',
  symbiote: 'Symbiote',
};

export class RunLog {
  readonly data: RunData;
  private frames = 0;
  private slow = 0;
  private realTime = 0;
  /** Exact seconds of play (the data keeps it rounded). */
  private played = 0;
  /** Exact seconds in each zone (rounding every tiny frame step would lose them all). */
  private zoneTime: Record<ZoneName, number> = { light: 0, dark: 0, toxic: 0 };
  /** Something worth saving happened since the last `takeDirty()`. */
  private dirty = true;

  constructor(meta: RunMeta) {
    this.data = {
      format: RUN_FORMAT,
      id: meta.id,
      startedAt: meta.startedAt,
      version: meta.version,
      commit: meta.commit,
      edition: meta.edition,
      resolution: { width: meta.width, height: meta.height, pixelRatio: meta.pixelRatio },
      fps: { average: 0, slowShare: 0 },
      playTime: 0,
      end: null,
      savedAt: null,
      level: 0,
      duplicates: 0,
      growth: 1,
      reorganizations: [],
      lost: noLosses(),
      zones: { light: { seconds: 0, lost: 0 }, dark: { seconds: 0, lost: 0 }, toxic: { seconds: 0, lost: 0 } },
      gained: [],
      boss: { type: null, name: null, attempts: [], wins: 0 },
    };
  }

  get ended(): boolean {
    return this.data.end !== null;
  }

  /** One drawn frame, `seconds` of real time (for the frame rate). */
  frame(seconds: number): void {
    if (this.ended || !(seconds > 0)) return;
    this.frames++;
    this.realTime += seconds;
    if (seconds > 1 / 30) this.slow++;
    this.data.fps.average = round(this.frames / this.realTime);
    this.data.fps.slowShare = round(this.slow / this.frames, 3);
  }

  /** One game step: `dt` seconds of play and the sim events it produced. */
  step(dt: number, events: readonly SimEvent[], state: RunState): void {
    if (this.ended) return;
    const d = this.data;
    this.played += dt;
    d.playTime = round(this.played, 2);
    const t = round(this.played);
    const zone = state.zone ? d.zones[state.zone] : null;
    if (zone && state.zone) {
      this.zoneTime[state.zone] += dt;
      zone.seconds = round(this.zoneTime[state.zone], 1);
    }
    for (const e of events) {
      switch (e.type) {
        case 'lost':
          d.lost[e.cause in d.lost ? e.cause : 'other']++;
          d.lost.total++;
          if (zone) zone.lost++;
          break;
        case 'rescale':
          if (e.f > 0) d.growth /= e.f;
          break;
        case 'fuse':
          // A reorganize also rescales the world in the same step, so growth is read after this loop.
          d.reorganizations.push({ t, fused: e.count, level: e.level, growth: 0, banked: e.banked, zone: state.zone, lost: { ...d.lost } });
          for (const g of e.genes) d.gained.push({ t, what: 'dna', name: cap(g.kind), toxic: g.toxic });
          for (const h of e.hybrids) d.gained.push({ t, what: 'hybrid', name: HYBRID_NAMES[h] ?? cap(h) });
          this.dirty = true;
          break;
        case 'carrierKilled':
          d.gained.push({ t, what: 'mutant', name: cap(e.kind) });
          this.dirty = true;
          break;
        case 'bossSpawn':
          this.closeAttempt(null, t);
          d.boss.attempts.push({ arrived: t, found: null, result: null, ended: null, seconds: 0 });
          this.dirty = true;
          break;
        case 'bossFound': {
          const a = this.openAttempt();
          if (a && a.found === null) a.found = t;
          break;
        }
        case 'bossDefeated':
          this.closeAttempt('win', t);
          d.boss.wins++;
          this.dirty = true;
          break;
        case 'bossFailed':
          this.closeAttempt('outOfTime', t);
          this.dirty = true;
          break;
      }
    }
    for (const r of d.reorganizations) if (r.growth === 0) r.growth = round(d.growth, 2);
    const open = this.openAttempt();
    if (open) open.seconds = round(this.played - open.arrived);
    d.level = state.level;
    d.duplicates = state.duplicates;
    if (state.bossType) {
      d.boss.type = state.bossType;
      d.boss.name = state.bossName;
    }
  }

  /** The run is over. */
  end(reason: EndReason, at: string): void {
    if (this.ended) return;
    const t = round(this.played);
    const open = this.openAttempt();
    if (open) open.seconds = round(this.played - open.arrived);
    this.data.end = { reason, at, t };
    this.dirty = true;
  }

  /** True once after something worth saving at once happened (the store also saves on a timer). */
  takeDirty(): boolean {
    const was = this.dirty;
    this.dirty = false;
    return was;
  }

  private openAttempt(): BossAttempt | null {
    const a = this.data.boss.attempts[this.data.boss.attempts.length - 1];
    return a && a.result === null && a.ended === null ? a : null;
  }

  private closeAttempt(result: BossResult | null, t: number): void {
    const a = this.openAttempt();
    if (!a) return;
    a.result = result;
    a.ended = t;
    a.seconds = round(t - a.arrived);
  }
}

/** m:ss for a number of seconds. */
function clock(s: number): string {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}

/** A short plain-text summary of a run (the lab shows it; easy to paste). */
export function runSummary(d: RunData): string {
  const lines: string[] = [];
  const end = d.end ? `${d.end.reason} after ${clock(d.end.t)}` : `not finished (force-closed, crashed or still going); last saved ${d.savedAt ?? 'never'}`;
  lines.push(`ORIGIN run ${d.id}`);
  lines.push(`Started ${d.startedAt}, ${d.edition} build ${d.version}${d.commit ? ` (${d.commit})` : ''}`);
  lines.push(`Screen ${d.resolution.width}x${d.resolution.height} at ${d.resolution.pixelRatio}x, average ${d.fps.average} fps (${round(d.fps.slowShare * 100)}% of frames slower than 30 fps)`);
  lines.push(`Ended: ${end}. Play time ${clock(d.playTime)}.`);
  lines.push(`Now: level ${d.level}, ${d.duplicates} duplicates, ${d.growth.toFixed(1)}x the start size.`);
  const l = d.lost;
  lines.push(`Lost ${l.total} duplicates: ${CAUSES.filter((c) => l[c] > 0).map((c) => `${l[c]} ${c}`).join(', ') || 'none'}.`);
  const z = d.zones;
  if (z) lines.push(`Zones: ${ZONES.map((k) => `${k} ${clock(z[k].seconds)} (lost ${z[k].lost})`).join(', ')}.`);
  lines.push(`Reorganizations (${d.reorganizations.length}):`);
  for (const r of d.reorganizations) lines.push(`  ${clock(r.t)}  fused ${r.fused}, level ${r.level}, ${r.growth}x, lost so far ${r.lost.total}${r.zone ? `, in ${r.zone}` : ''}`);
  if (d.gained.length) {
    lines.push(`Gained (${d.gained.length}):`);
    for (const g of d.gained) lines.push(`  ${clock(g.t)}  ${g.what} ${g.name}${g.toxic ? ' (toxic)' : ''}`);
  }
  if (d.boss.attempts.length) {
    lines.push(`Boss: ${d.boss.name ?? d.boss.type ?? '?'}, ${d.boss.wins} win(s)`);
    for (const a of d.boss.attempts) {
      lines.push(`  arrived ${clock(a.arrived)}${a.found !== null ? `, found you ${clock(a.found)}` : ''}: ${a.result ?? 'unfinished'} after ${clock(a.seconds)}`);
    }
  } else lines.push('Boss: did not arrive.');
  return lines.join('\n');
}
