/**
 * Saves the quiet run log (RunLog.ts, log entry 98). Every run is kept in the browser's storage
 * (the last few, so the lab can show the last one). Where the page is served by FLOW's own programs
 * (the desktop FLOW.exe and the ORIGIN edition's launcher), each run is also written as a JSON file in
 * a `runs` folder next to the program, through a small PUT to `/runs/<id>.json` that those programs
 * answer. A run is saved at its start, whenever something worth keeping happens, every 30 s, and at its end,
 * so a crash or a force-close still leaves a usable file (its `end` is then null).
 */
import { BOSS_NAMES } from './OriginConfig.js';
import type { OriginSim, SimEvent } from './OriginSim.js';
import { RunLog, runSummary, type EndReason, type RunData, type ZoneName } from './RunLog.js';

const KEY = 'flow.runs';
const KEEP = 10;
const SAVE_EVERY = 30;

interface BuildInfo {
  version: string;
  commit: string | null;
}

let buildInfo: BuildInfo | null = null;
/** Written by the build scripts (scripts/build-info.mjs); missing in a bare `tsc` build. */
const buildInfoReady: Promise<void> = (async () => {
  try {
    const r = await fetch('/dist/build-info.json', { cache: 'no-store' });
    if (r.ok) {
      const j = (await r.json()) as { version?: string; commit?: string | null; dirty?: boolean };
      buildInfo = { version: j.version ?? '?', commit: j.commit ? `${j.commit}${j.dirty ? '+changes' : ''}` : null };
    }
  } catch {
    // No build info: the log says '?'.
  }
})();

/** The game's version as the player sees it ('' until known). */
export const gameVersion = (): string => (buildInfo ? `v${buildInfo.version}` : '');

function readAll(): RunData[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as RunData[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function keep(d: RunData): void {
  try {
    const list = readAll().filter((r) => r.id !== d.id);
    list.push(d);
    localStorage.setItem(KEY, JSON.stringify(list.slice(-KEEP)));
  } catch {
    // Storage full or blocked: the file (if any) still has it.
  }
}

/** The most recent runs, oldest first. */
export function savedRuns(): RunData[] {
  return readAll();
}

/** The last run's summary as plain text, or null if none was logged in this browser or program. */
export function lastRunSummary(): string | null {
  const list = readAll();
  const last = list[list.length - 1];
  return last ? runSummary(last) : null;
}

/** The strongest zone where the main cell is, or null while zones are off. */
function zoneOf(sim: OriginSim): ZoneName | null {
  const mix = sim.zoneAt(sim.main.x, sim.main.y);
  if (!mix) return null;
  return mix.dark >= mix.light && mix.dark >= mix.toxic ? 'dark' : mix.toxic >= mix.light ? 'toxic' : 'light';
}

function stamp(d: Date): string {
  const p = (n: number): string => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

export interface RecorderOptions {
  edition: string;
  /** Also write a file through FLOW's own program (desktop or launcher). False in a plain browser. */
  files: boolean;
  width: number;
  height: number;
  pixelRatio: number;
}

/** Records one ORIGIN run: feed it frames and sim steps, end it once. */
export class RunRecorder {
  readonly log: RunLog;
  private sinceSave = 0;
  private readonly files: boolean;

  constructor(options: RecorderOptions) {
    const now = new Date();
    this.files = options.files;
    this.log = new RunLog({
      id: `run-${stamp(now)}-${Math.floor(Math.random() * 36 ** 3).toString(36)}`,
      startedAt: now.toISOString(),
      version: buildInfo?.version ?? '?',
      commit: buildInfo?.commit ?? null,
      edition: options.edition,
      width: options.width,
      height: options.height,
      pixelRatio: options.pixelRatio,
    });
    void buildInfoReady.then(() => {
      if (buildInfo) Object.assign(this.log.data, buildInfo);
      this.save();
    });
  }

  get ended(): boolean {
    return this.log.ended;
  }

  /** A drawn frame (real seconds), for the frame rate and the 30 s save timer. */
  frame(seconds: number): void {
    if (this.ended) return;
    this.log.frame(seconds);
    this.sinceSave += seconds;
    if (this.sinceSave >= SAVE_EVERY) this.save();
  }

  /** A sim step and its events. */
  step(dt: number, events: readonly SimEvent[], sim: OriginSim): void {
    if (this.ended) return;
    const type = sim.bossType;
    this.log.step(dt, events, { level: sim.level, duplicates: sim.duplicateCount, bossType: type, bossName: type ? BOSS_NAMES[type] : null, zone: zoneOf(sim) });
    if (this.log.takeDirty()) this.save();
  }

  /** The run is over: one last save. Resolves once the file write has been answered (or failed). */
  end(reason: EndReason): Promise<void> {
    if (this.ended) return Promise.resolve();
    this.log.end(reason, new Date().toISOString());
    return this.save(true);
  }

  private save(closing = false): Promise<void> {
    this.sinceSave = 0;
    const d = this.log.data;
    d.savedAt = new Date().toISOString();
    keep(d);
    if (!this.files) return Promise.resolve();
    const body = JSON.stringify(d, null, 2);
    return fetch(`/runs/${d.id}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      // The browser only lets small requests outlive a closing page.
      keepalive: closing && body.length < 60000,
    }).then(
      () => undefined,
      () => undefined,
    );
  }
}

/** The part of an ORIGIN stage the run log needs (kept small so this file does not import the stage). */
export interface LoggedStage {
  readonly sim: OriginSim;
  stepListener: ((dt: number, events: readonly SimEvent[]) => void) | null;
}

/**
 * Watches the ORIGIN stage that is being played and keeps one run going for it. The page tells it when
 * a run starts and how it stops; closing the window (or the desktop program asking first) ends it as 'closed'.
 */
export class RunWatch {
  private rec: RunRecorder | null = null;
  private watched: LoggedStage | null = null;

  constructor(private readonly options: { edition: string; files: boolean; size: () => { width: number; height: number; pixelRatio: number } }) {
    window.addEventListener('pagehide', () => void this.stop('closed'));
    // The desktop program calls this before it closes the window, and waits for the file to be written.
    (window as unknown as { flowBeforeClose?: () => Promise<void> }).flowBeforeClose = () => this.stop('closed');
  }

  /** True if a run is going on this stage. */
  isWatching(stage: unknown): boolean {
    return this.watched !== null && this.watched === stage;
  }

  /** A new run on this stage (ending any run that is still going as 'quit'). */
  begin(stage: LoggedStage): void {
    void this.stop('quit');
    const rec = new RunRecorder({ edition: this.options.edition, files: this.options.files, ...this.options.size() });
    this.rec = rec;
    this.watched = stage;
    stage.stepListener = (dt, events) => rec.step(dt, events, stage.sim);
  }

  /** One drawn frame of play (not while paused), in real seconds. */
  frame(seconds: number): void {
    this.rec?.frame(seconds);
  }

  stop(reason: EndReason): Promise<void> {
    const rec = this.rec;
    if (this.watched) this.watched.stepListener = null;
    this.rec = null;
    this.watched = null;
    return rec ? rec.end(reason) : Promise.resolve();
  }
}
