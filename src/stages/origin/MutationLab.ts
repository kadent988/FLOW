/**
 * The lab (the menu's "Lab", or ?stage=lab): ORIGIN with the opening skipped and nothing spawning by
 * itself, plus one side panel with every developer tool. Nothing here exists in the normal game.
 * Redesigned 2026-12-08 (owner: cleaner, more usable, only what is needed):
 *   Group  pick any mutation (leaf or hyper-mutation) and birth it, the group's own actions, the DNA tree
 *   World  spawn enemies, food and carriers, the bosses, world switches
 *   Info   everything the game knows, live: frames, the group and its mass, the world, DNA, mutants, infections
 *   Tools  picture, dev view, sliders, movement, music, discoveries, runs, jumps to other stages
 * Duplicates are born out of the main cell as in a real division (sim.labBirth), never placed at a fixed size.
 */
import { keyName, SettingsStore } from '../../ui/Settings.js';
import { allFinds, forgetDiscovered, saveDiscovered } from './Discovery.js';
import { addEffects, ALL_HYPER_PAIRS, capEffects, complexOf, describeEffect, describeMutation, FINALS, MAIN_KINDS, noEffects, SUPPORT_KINDS, mutationName, mutationOfKind, TOXIC_KINDS, type Mutation, type MutationKind, type MutationStat } from './Mutations.js';
import type { OriginStage } from './OriginStage.js';
import { isToxic } from './OriginSim.js';
import { BOSS_NAMES } from './OriginConfig.js';
import { opticsOn, setOptics } from './PaintedOrigin.js';
import { lastRunSummary } from './RunStore.js';
import { MOVEMENT_STYLES, MOVEMENTS, type MovementStyle } from '../../core/handling/Movement.js';
import { SONG_TITLES, SONGS, songForBoss, type Voice } from '../../core/audio/PocketSongs.js';
import { MAX_LAYERS } from '../../core/audio/MusicLayers.js';

/** What to try with each leaf to see it work (only the kinds still in the game). */
const TRY: Partial<Record<MutationKind, string>> = {
  spikes: 'Spawn a hunter: about half of its bites fail and it is thrown back.',
  shell: 'Spawn a hunter: the first bite cracks the shell; it regrows in about 20 s.',
  cleanser: 'Infect a few duplicates: cleansers cure those touching them and never catch it.',
  plague: 'Very hungry; when one divides it makes three, all infected (hunger on, then food).',
  glow: 'Spawn prey: prey nearby drift into the light.',
  tendrils: 'Linked duplicates ignore traps, toxic pulls, currents and frenzy. Spawn a trap or turn on the current.',
  leech: 'Spawn prey and eat it with a leech: every duplicate is fed.',
  spores: 'Kill one: it leaves a spore that hatches a new duplicate after 5 s, unless an enemy touches it.',
  antibody: 'Spawn a toxic cell nearby: antibody duplicates push it away.',
  parasite: 'They cling to healthy duplicates, making each host hungrier, and breed. Alone they wander off and die.',
  frenzy: 'Spawn prey or a hunter: frenzied cells rush off to attack it. Click to call them back.',
};

/** How the last half second of frames went (measured by the game loop). */
export interface FrameStats {
  fps: number;
  /** Milliseconds of work per frame, and the longest wait between two frames. */
  work: number;
  worst: number;
  width: number;
  height: number;
}

/** What the lab needs from the page around the game. */
export interface LabHost {
  readonly stats: FrameStats;
  /** Show or hide the handling and camera sliders; returns whether they are showing now. */
  tuneHandling(show?: boolean): boolean;
  /** Change how you move (in the lab only). */
  setMovement(style: MovementStyle): void;
  jump(to: 'origin' | 'origin-end' | 'hunt' | 'hunt-end' | 'breathe' | 'breathe-grown' | 'breathe-dev'): void;
}

const TABS = ['Group', 'World', 'Info', 'Tools'] as const;
type Tab = (typeof TABS)[number];
const TEAL = '120,220,200';
const RED = '255,140,110';
const GOLD = '255,210,120';
const REFRESH_MS = 250;

const CSS = `
.flow-lab { position: fixed; right: 10px; top: 10px; bottom: 10px; width: 310px; z-index: 30; display: flex; flex-direction: column;
  font: 12px/1.4 system-ui, sans-serif; color: #dcefeb; background: rgba(9,14,19,0.92); border: 1px solid rgba(255,255,255,0.08);
  border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,0.35); overflow: hidden; }
.flow-lab-paused { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 29; padding: 7px 14px; pointer-events: none; text-align: center;
  font: 12px/1.4 system-ui, sans-serif; color: #eafffa; background: rgba(9,14,19,0.88); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; }
.flow-lab header { padding: 10px 12px 0; }
.flow-lab .top { display: flex; align-items: baseline; justify-content: space-between; }
.flow-lab .top b { font-size: 14px; letter-spacing: .04em; }
.flow-lab .hint { font-size: 11px; opacity: .5; }
.flow-lab .status { display: flex; flex-wrap: wrap; gap: 4px; margin: 8px 0 8px; }
.flow-lab .status span { padding: 1px 7px; border-radius: 10px; background: rgba(255,255,255,0.07); font-variant-numeric: tabular-nums; font-size: 11px; }
.flow-lab nav { display: flex; border-bottom: 1px solid rgba(255,255,255,0.08); }
.flow-lab nav button { flex: 1; padding: 7px 0 6px; border: 0; border-bottom: 2px solid transparent; background: none; color: inherit; font: inherit; cursor: pointer; opacity: .55; }
.flow-lab nav button:hover { opacity: .85; }
.flow-lab nav button.on { opacity: 1; border-color: rgb(${TEAL}); font-weight: 600; }
.flow-lab section { flex: 1; overflow-y: auto; padding: 8px 10px 12px; scrollbar-width: thin; }
.flow-lab section[hidden] { display: none; }
.flow-lab .box { margin: 0 0 8px; padding: 8px 9px 9px; border-radius: 8px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.05); }
.flow-lab h3 { margin: 0 0 6px; font-size: 10px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; opacity: .55; }
.flow-lab h4 { margin: 6px 0 3px; font-size: 11px; font-weight: 500; opacity: .5; }
.flow-lab .row { display: flex; flex-wrap: wrap; gap: 4px; }
.flow-lab .row + .row, .flow-lab .row + h4 { margin-top: 4px; }
.flow-lab .row button { padding: 3px 8px; font: inherit; color: #eafffa; background: rgba(var(--tone),0.1); border: 1px solid rgba(var(--tone),0.3); border-radius: 12px; cursor: pointer; }
.flow-lab .row button:hover { background: rgba(var(--tone),0.24); }
.flow-lab .row button.on { background: rgba(var(--tone),0.55); border-color: rgba(var(--tone),0.9); color: #08110f; font-weight: 600; }
.flow-lab .row.act button { border-radius: 6px; padding: 4px 9px; }
.flow-lab .seg { display: flex; margin-bottom: 6px; border-radius: 6px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); }
.flow-lab .seg button { flex: 1; padding: 4px 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; opacity: .6; }
.flow-lab .seg button.on { background: rgba(${TEAL},0.18); opacity: 1; font-weight: 600; }
.flow-lab kbd { margin-left: 5px; padding: 0 4px; border-radius: 3px; background: rgba(255,255,255,0.12); font: 10px ui-monospace, Consolas, monospace; }
.flow-lab .card { margin: 8px 0 6px; padding: 7px 8px; border-radius: 6px; background: rgba(0,0,0,0.25); }
.flow-lab .card .name { font-weight: 600; font-size: 13px; }
.flow-lab .card ul { margin: 3px 0 0; padding-left: 15px; }
.flow-lab .card p { margin: 5px 0 0; opacity: .8; }
.flow-lab .slots { display: flex; align-items: center; gap: 4px; margin: 2px 0; }
.flow-lab .slots .dim { width: 46px; font-size: 11px; }
.flow-lab .slot { padding: 1px 7px; border-radius: 10px; background: rgba(var(--tone),0.14); border: 1px solid rgba(var(--tone),0.35); font-size: 11px; }
.flow-lab .slot.empty { min-width: 22px; text-align: center; border: 1px dashed rgba(255,255,255,0.18); background: none; opacity: .5; }
.flow-lab details summary { font-size: 11px; margin-top: 4px; }
.flow-lab dl { display: grid; grid-template-columns: auto 1fr; gap: 1px 10px; margin: 0; }
.flow-lab dt { opacity: .55; } .flow-lab dd { margin: 0; font-variant-numeric: tabular-nums; }
.flow-lab i { display: inline-block; width: 8px; height: 8px; margin-right: 5px; border-radius: 50%; }
.flow-lab .dim { opacity: .55; }
.flow-lab .note { margin: 6px 0 0; font-size: 11px; opacity: .55; }
.flow-lab pre { margin: 6px 0 0; padding: 6px; max-height: 260px; overflow: auto; white-space: pre-wrap; font: 11px/1.35 ui-monospace, Consolas, monospace;
  background: rgba(0,0,0,0.25); border-radius: 5px; user-select: text; }
`;

/** A button or key of the lab. */
interface Command {
  label: string | (() => string);
  key?: string;
  run: () => void;
  tone?: string;
  /** Shown filled while this is true. */
  on?: () => boolean;
  /** Hidden while this is false. */
  shown?: () => boolean;
}

const dot = (c: readonly number[]): string => `<i style="background:rgb(${c.map(Math.round).join(',')})"></i>`;
const table = (rows: readonly (readonly [string, string])[]): string => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const cap1 = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** A tree that makes each final hybrid (MAIN = the picked main, or spikes). */
const FINAL_TREES: [string, string[]][] = [
  ['Spear', ['spikes', 'leech', 'spikes', 'glow']],
  ['Bastion', ['shell', 'tendrils', 'shell', 'spores']],
  ['Garden', ['cleanser', 'glow', 'cleanser', 'tendrils']],
  ['Leviathan', ['MAIN', 'MAIN', 'MAIN', 'MAIN']],
  ['Mirror', ['spikes', 'glow', 'spikes', 'glow']],
  ['Pandemic', ['plague', 'plague', 'plague', 'plague']],
  ['Blight', ['spikes', 'parasite', 'spikes', 'frenzy']],
];

/** The hyper-mutations, in families for the picker. */
const HYPER_FAMILIES: [string, number[]][] = (() => {
  const fam = new Map<string, number[]>();
  ALL_HYPER_PAIRS.forEach(([a, b], i) => {
    const toxicPair = (TOXIC_KINDS as readonly string[]).includes(a) && (TOXIC_KINDS as readonly string[]).includes(b);
    const name = (MAIN_KINDS as readonly string[]).includes(a) && a !== 'plague' ? cap1(a) : a === 'plague' || b === 'plague' ? 'Plague' : toxicPair ? 'Toxic pairs' : 'Support pairs';
    if (!fam.has(name)) fam.set(name, []);
    fam.get(name)!.push(i);
  });
  return [...fam];
})();

type Pick = { hyper: false; kind: MutationKind } | { hyper: true; idx: number };

export class MutationLab {
  private readonly style = document.createElement('style');
  private readonly el = document.createElement('div');
  private readonly status = document.createElement('div');
  private readonly pages = {} as Record<Tab, HTMLElement>;
  private readonly tabs = {} as Record<Tab, HTMLButtonElement>;
  private readonly pausedNote = document.createElement('div');
  private readonly moveNote = document.createElement('p');
  private readonly card = document.createElement('div');
  private readonly groupLine = document.createElement('p');
  private readonly dnaInfo = document.createElement('div');
  private readonly leafPane = document.createElement('div');
  private readonly hyperPane = document.createElement('div');
  private readonly keys = new Map<string, () => void>();
  /** Buttons whose text, fill or visibility shows a state. */
  private readonly live: { b: HTMLButtonElement; c: Command }[] = [];
  private readonly timer: number;
  private tab: Tab = 'Group';
  private pick: Pick = { hyper: false, kind: 'spikes' };
  private showHypers = false;
  private hungerOff = true;
  private savedHunger: number[];
  /** Natural spawning (owner 2026-12-08): the world fills itself as in a real run. The game's own values, saved before the lab quietens them. */
  private natural = false;
  private savedWorld: { enemyStartLevel: number; hunterStartLevel: number; mutationStartLevel: number; zonesOn: boolean; currentsOn: boolean };
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const run = this.keys.get(e.key.toLowerCase());
    if (!run) return;
    e.preventDefault();
    run();
    this.refresh();
  };

  constructor(
    private readonly stage: OriginStage,
    private readonly host: LabHost,
  ) {
    const sim = stage.sim;
    stage.skipOpening();
    sim.config.bossOnFinal = false; // the lab calls bosses with its own buttons
    stage.opening = null;
    // A quiet world: nothing spawns by itself, no zones, no hunger (switches), so each mutation can be seen alone.
    const c = sim.config;
    this.savedWorld = { enemyStartLevel: c.enemyStartLevel, hunterStartLevel: c.hunterStartLevel, mutationStartLevel: c.mutationStartLevel, zonesOn: c.zonesOn, currentsOn: c.currentsOn };
    c.enemyStartLevel = 99;
    c.hunterStartLevel = 99;
    c.mutationStartLevel = 99;
    c.zonesOn = false;
    c.currentsOn = false;
    c.autoFuseDelay = 1e9;
    c.goal = 1e9; // the lab never ends ORIGIN
    this.savedHunger = [...c.hungerRates];
    c.hungerRates = [0];
    sim.enemies.length = 0;
    sim.traps.length = 0;
    for (let i = 0; i < 4; i++) sim.labBirth(null);

    this.style.textContent = CSS;
    document.head.appendChild(this.style);
    this.el.className = 'flow-lab';
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'wheel'] as const) this.el.addEventListener(type, (e) => e.stopPropagation());
    const head = document.createElement('header');
    head.innerHTML = '<div class="top"><b>LAB</b><span class="hint">Middle click pauses · Tab hides</span></div>';
    this.status.className = 'status';
    const nav = document.createElement('nav');
    head.append(this.status, nav);
    this.el.append(head);
    for (const name of TABS) {
      const b = document.createElement('button');
      b.textContent = name;
      b.addEventListener('click', () => {
        this.tab = name;
        b.blur();
        this.refresh();
      });
      nav.append(b);
      this.tabs[name] = b;
      this.pages[name] = document.createElement('section');
      this.el.append(this.pages[name]);
    }
    this.buildGroup(this.pages.Group);
    this.buildWorld(this.pages.World);
    this.buildTools(this.pages.Tools);
    this.keys.set('tab', () => (this.el.style.display = this.el.style.display === 'none' ? 'flex' : 'none'));
    this.pausedNote.className = 'flow-lab-paused';
    this.showPaused(false);
    document.body.append(this.el, this.pausedNote);
    window.addEventListener('keydown', this.onKey);
    this.timer = window.setInterval(() => this.refresh(), REFRESH_MS);
    this.refresh();
    stage.attached.push(this);
  }

  dispose(): void {
    window.clearInterval(this.timer);
    window.removeEventListener('keydown', this.onKey);
    this.host.tuneHandling(false);
    // The lab's song and layer picks end with the lab.
    this.stage.audio.songOverride = null;
    this.stage.audio.layerOverride = null;
    this.el.remove();
    this.pausedNote.remove();
    this.style.remove();
  }

  /** Is the panel showing (Tab)? */
  get open(): boolean {
    return this.el.style.display !== 'none';
  }

  /** Is the liquid panel open, on the left? */
  get leftPanel(): boolean {
    return this.stage.liquidPanel.open;
  }

  showPaused(on: boolean): void {
    // The lab pause key from the keybinds setting (it may have been changed while paused).
    const key = keyName(new SettingsStore().values.labPauseKey);
    this.pausedNote.innerHTML = on
      ? `<b>Paused</b> · the mouse is free for the panel<br><span style="opacity:.7">Press ${key} or click the game to play</span>`
      : `<span style="opacity:.7">Press ${key} to pause</span>`;
  }

  /** Out of sight while the title screen is up; `middle`: where the game's picture has its middle. */
  arrange(away: boolean, middle: number): void {
    const left = `${Math.round(middle)}px`;
    if (this.pausedNote.style.left !== left) this.pausedNote.style.left = left;
    const v = away ? 'hidden' : '';
    if (this.el.style.visibility !== v) this.el.style.visibility = this.pausedNote.style.visibility = v;
  }

  // --- Building blocks -------------------------------------------------------------------------------

  /** A titled box on a page. */
  private box(page: HTMLElement, title: string): HTMLElement {
    const box = document.createElement('div');
    box.className = 'box';
    const h = document.createElement('h3');
    h.textContent = title;
    box.append(h);
    page.append(box);
    return box;
  }

  /** A row of buttons (`act`: square action buttons rather than pills). */
  private row(parent: HTMLElement, commands: readonly Command[], act = false): HTMLButtonElement[] {
    const row = document.createElement('div');
    row.className = act ? 'row act' : 'row';
    parent.append(row);
    return commands.map((c) => {
      const b = document.createElement('button');
      b.style.setProperty('--tone', c.tone ?? TEAL);
      this.label(b, c);
      if (typeof c.label === 'function' || c.on || c.shown) this.live.push({ b, c });
      if (c.key) this.keys.set(c.key, c.run);
      b.addEventListener('click', () => {
        c.run();
        b.blur();
        this.refresh();
      });
      row.append(b);
      return b;
    });
  }

  private note(parent: HTMLElement, text: string): HTMLParagraphElement {
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = text;
    parent.append(p);
    return p;
  }

  private label(b: HTMLButtonElement, c: Command): void {
    const text = typeof c.label === 'function' ? c.label() : c.label;
    const html = `${text}${c.key ? `<kbd>${c.key.toUpperCase()}</kbd>` : ''}`;
    if (b.innerHTML !== html) b.innerHTML = html;
    if (c.on) b.classList.toggle('on', c.on());
    if (c.shown) b.hidden = !c.shown();
  }

  // --- Group -----------------------------------------------------------------------------------------

  /** The picked mutation. */
  private picked(): Mutation {
    if (!this.pick.hyper) return mutationOfKind(this.pick.kind);
    const [a, b] = ALL_HYPER_PAIRS[this.pick.idx]!;
    return complexOf(a, b);
  }

  private birth(m: Mutation | null | undefined, n: number): void {
    for (let i = 0; i < n; i++) if (!this.stage.sim.labBirth(m)) break;
  }

  private buildGroup(page: HTMLElement): void {
    const sim = this.stage.sim;
    const kindTone = (k: MutationKind): string => ((TOXIC_KINDS as readonly string[]).includes(k) ? RED : TEAL);

    // 1. Pick a mutation and birth it (owner 2026-12-08: simpler and clearer).
    const pickBox = this.box(page, '1 · Pick a mutation');
    const seg = document.createElement('div');
    seg.className = 'seg';
    for (const [text, hypers] of [['Leaves', false], ['Hyper-mutations', true]] as const) {
      const b = document.createElement('button');
      b.textContent = text;
      b.addEventListener('click', () => {
        this.showHypers = hypers;
        b.blur();
        this.refresh();
      });
      b.dataset.seg = String(hypers);
      seg.append(b);
    }
    pickBox.append(seg, this.leafPane, this.hyperPane);
    const leaves = (title: string, kinds: readonly MutationKind[]): void => {
      const h = document.createElement('h4');
      h.textContent = title;
      this.leafPane.append(h);
      this.row(this.leafPane, kinds.map((k) => ({ label: k, tone: kindTone(k), on: () => !this.pick.hyper && this.pick.kind === k, run: () => (this.pick = { hyper: false, kind: k }) })));
    };
    leaves('Mains', MAIN_KINDS);
    leaves('Supports', SUPPORT_KINDS.filter((k) => !(TOXIC_KINDS as readonly string[]).includes(k)));
    leaves('Toxic', SUPPORT_KINDS.filter((k) => (TOXIC_KINDS as readonly string[]).includes(k)));
    for (const [family, idxs] of HYPER_FAMILIES) {
      const h = document.createElement('h4');
      h.textContent = family;
      this.hyperPane.append(h);
      this.row(this.hyperPane, idxs.map((i) => ({
        label: ALL_HYPER_PAIRS[i]![2].name,
        tone: ALL_HYPER_PAIRS[i]![2].ability === undefined ? TEAL : GOLD,
        on: () => this.pick.hyper && this.pick.idx === i,
        run: () => (this.pick = { hyper: true, idx: i }),
      })));
    }
    this.card.className = 'card';
    pickBox.append(this.card);
    this.row(pickBox, [
      { label: () => `Birth 1 ${this.pickName()}`, run: () => this.birth(this.picked(), 1) },
      { label: 'Birth 3', run: () => this.birth(this.picked(), 3) },
      { label: 'Give to all', shown: () => !this.picked().toxic, run: () => {
        const m = this.picked();
        for (const cell of this.dups()) sim.setMutation(cell, m);
      } },
      { label: 'Infect 2', tone: RED, shown: () => this.picked().toxic, run: () => {
        const toxin = this.picked();
        for (const cell of this.dups().filter((c) => !isToxic(c.mutation)).slice(0, 2)) sim.setMutation(cell, toxin);
      } },
    ], true);

    // 2. The group as a whole.
    const group = this.box(page, '2 · Group');
    this.groupLine.className = 'note';
    this.groupLine.style.margin = '0 0 6px';
    group.append(this.groupLine);
    this.row(group, [
      { label: 'Birth 3 by DNA', run: () => this.birth(undefined, 3) },
      { label: 'Fill', run: () => this.birth(undefined, sim.cellCap) },
      { label: 'Ready to reorganize', tone: GOLD, run: () => (sim.extraEaten = sim.reorganizeNeed) },
    ], true);
    this.row(group, [
      { label: 'Kill one', tone: RED, run: () => {
        const list = this.dups();
        const victim = list[list.length - 1];
        if (victim) victim.hunger = 1;
      } },
      { label: 'Clear all', tone: RED, run: () => {
        for (const cell of this.dups()) cell.state = 'dying';
        sim.spores.length = 0;
      } },
    ], true);
    this.note(group, 'By DNA: what your DNA would birth. Ready: hold the mouse to reorganize.');

    // 3. The DNA tree (entry 115): slots, then the buttons; finals folded away.
    const dna = this.box(page, '3 · DNA');
    this.dnaInfo.style.margin = '0 0 6px';
    dna.append(this.dnaInfo);
    this.row(dna, [
      { label: () => `Add ${this.pick.hyper ? 'leaf' : this.pick.kind}`, tone: GOLD, shown: () => !this.pick.hyper, run: () => !this.pick.hyper && sim.addToDNA(mutationOfKind(this.pick.kind)) },
      { label: 'Bond', tone: GOLD, run: () => sim.bondDNA() },
      { label: 'Clear', tone: RED, run: () => sim.clearDNA() },
    ], true);
    const finals = document.createElement('details');
    finals.style.marginTop = '6px';
    finals.innerHTML = '<summary class="dim" style="cursor:pointer">Build a final</summary>';
    dna.append(finals);
    this.row(finals, FINAL_TREES.map(([name, tree]) => ({ label: name, tone: GOLD, run: () => {
      sim.clearDNA();
      const main = !this.pick.hyper && (['spikes', 'shell', 'cleanser'] as string[]).includes(this.pick.kind) ? this.pick.kind : 'spikes';
      for (const k of tree) sim.addToDNA(mutationOfKind(k === 'MAIN' ? main : (k as MutationKind)));
      sim.bondDNA();
      sim.bondDNA();
      this.birth(undefined, Math.max(0, 16 - sim.aliveCount));
    } })));
  }

  /** The picked mutation's name, for button labels. */
  private pickName(): string {
    return this.pick.hyper ? ALL_HYPER_PAIRS[this.pick.idx]![2].name : this.pick.kind;
  }

  /** The DNA tree as slots: four leaves, two hyper-mutations, the final. */
  private dnaHtml(): string {
    const t = this.stage.sim.dna;
    const slot = (text: string | null, tone: string): string =>
      text ? `<span class="slot" style="--tone:${tone}">${text}</span>` : '<span class="slot empty">·</span>';
    const leaves = [0, 1, 2, 3].map((i) => slot(t.leaves[i] ?? null, TEAL)).join('');
    const hypers = [0, 1].map((i) => slot(t.complexes[i]?.name ?? null, GOLD)).join('');
    return `<div class="slots"><span class="dim">Leaves</span>${leaves}</div><div class="slots"><span class="dim">Hypers</span>${hypers}</div>` +
      `<div class="slots"><span class="dim">Final</span>${slot(t.final?.name ?? null, GOLD)}</div>`;
  }

  private cardHtml(): string {
    const effects = (m: Mutation): string => `<details><summary class="dim" style="cursor:pointer">Effects</summary><ul>${describeMutation(m).map((d) => `<li>${d}</li>`).join('')}</ul></details>`;
    if (!this.pick.hyper) {
      const k = this.pick.kind;
      const m = mutationOfKind(k);
      return `<div class="name" style="color:${m.toxic ? '#ffb9a6' : '#bff5e6'}">${cap1(k)}${m.toxic ? ' <span class="dim">toxic</span>' : ''}</div>` +
        (TRY[k] ? `<p>${TRY[k]}</p>` : '') + effects(m);
    }
    const [a, b, info] = ALL_HYPER_PAIRS[this.pick.idx]!;
    const hm = complexOf(a, b);
    const shown: Mutation = { ...hm, effects: capEffects(addEffects(noEffects(), hm)) }; // capped, as it acts on a duplicate
    return `<div class="name" style="color:#ffe3a0">${info.name} <span class="dim">${cap1(a)} + ${cap1(b)}${hm.toxic ? ', toxic' : ''}</span></div>` +
      `<p>${info.text ? cap1(info.text) + '.' : 'No ability of its own: both parents\u2019 effects add up.'}</p>` + effects(shown);
  }

  // --- World -----------------------------------------------------------------------------------------

  private buildWorld(page: HTMLElement): void {
    const sim = this.stage.sim;
    const spawn = this.box(page, 'Spawn');
    this.row(spawn, [
      { label: 'Food ×8', run: () => {
        const p = this.around(280);
        for (let i = 0; i < 8; i++) sim.nutrients.push({ x: p.x + (Math.random() - 0.5) * 120 * sim.scale, y: p.y + (Math.random() - 0.5) * 120 * sim.scale, vx: 0, vy: 0, phase: Math.random() * 6 });
      } },
      { label: 'Prey ×5', run: () => {
        const p = this.around(260);
        for (let i = 0; i < 5; i++) sim.spawnEnemy('prey', p.x + (Math.random() - 0.5) * 80 * sim.scale, p.y + (Math.random() - 0.5) * 80 * sim.scale, this.dupUnits() * 0.6);
      } },
      { label: 'Hunter', tone: RED, run: () => {
        const p = this.around(320);
        const h = sim.spawnEnemy('hunter', p.x, p.y, this.dupUnits() * 2.4, false);
        h.home = h.units;
      } },
      { label: 'Giant', tone: RED, run: () => {
        const p = this.around(420);
        sim.spawnGiant(p.x, p.y, sim.enemyBaseUnits(sim.maxStage) * 3.5, sim.maxStage);
      } },
      { label: 'Toxic cell', tone: RED, run: () => {
        const p = this.around(300);
        sim.spawnEnemy('toxic', p.x, p.y, this.dupUnits() * 1.6);
      } },
      { label: 'Spitter', tone: RED, run: () => {
        const p = this.around(380);
        const e = sim.spawnEnemy('toxic', p.x, p.y, this.dupUnits() * 1.6);
        e.spits = true;
        e.spitTimer = sim.config.spitCooldown;
      } },
      { label: 'Mimic', tone: RED, run: () => {
        const p = this.around(300);
        const e = sim.spawnEnemy('hunter', p.x, p.y, this.dupUnits() * 1.2, false);
        e.mimic = true;
        e.divideTimer = 1e9;
      } },
      { label: 'Thief', tone: RED, run: () => {
        const p = this.around(340);
        sim.spawnEnemy('prey', p.x, p.y, this.dupUnits() * 0.6).thief = true;
      } },
      { label: 'Gathered', tone: RED, run: () => {
        // A tight clump of prey: each has enough neighbours to be Gathered (three chevrons, slower).
        const p = this.around(300);
        for (let i = 0; i < 5; i++) sim.spawnEnemy('prey', p.x + Math.cos(i * 1.26) * 18 * sim.scale, p.y + Math.sin(i * 1.26) * 18 * sim.scale, this.dupUnits() * 0.6);
      } },
      ...(['Held', 'Wounded', 'Exposed', 'Infected'] as const).map((state) => ({
        label: state,
        tone: RED,
        run: () => {
          // One prey in the state for a long while, so there is time to look (they normally run out).
          const p = this.around(260);
          const e = sim.spawnEnemy('prey', p.x, p.y, this.dupUnits() * 0.6);
          if (state === 'Held') e.held = 60;
          else if (state === 'Wounded') e.bleed = 60;
          else if (state === 'Exposed') e.exposed = 60;
          else e.plagued = 60;
        },
      })),
      { label: 'Trap', tone: RED, run: () => {
        const p = this.around(240);
        sim.spawnTrap(p.x, p.y, 30);
      } },
      { label: 'Antidote carrier', run: () => {
        const p = this.around(320);
        sim.spawnCarrier(p.x, p.y, this.dupUnits() * 3, 0).antidote = true;
      } },
    ], true);
    // Owner 2026-12-08: a carrier of any mutation picked on the Group page (leaf, hyper-mutation or toxic).
    this.row(spawn, [{ label: () => `Carrier of ${this.pickName()}`, run: () => {
      const p = this.around(320);
      sim.spawnCarrier(p.x, p.y, this.dupUnits() * 3, 0).mutation = this.picked();
    } }], true);
    this.note(spawn, 'The carrier carries the mutation picked on the Group page; killing it gives you one duplicate with it.');
    this.note(spawn, 'Spitter shoots toxin globs (Antibody pushes it away). Mimic looks like food until it springs; a Glow duplicate shows it. Thief steals a duplicate; eat it, or link duplicates with Tendrils.');
    this.row(spawn, [{ label: 'Clear enemies', tone: RED, run: () => {
      sim.enemies.length = 0;
      sim.traps.length = 0;
    } }], true);
    const bosses = this.box(page, 'Bosses');
    this.row(bosses, (['toxic', 'shielded', 'shadow'] as const).map((type) => ({ label: `${BOSS_NAMES[type]} <span class="dim">${type}</span>`, tone: RED, run: () => sim.swapBoss(type) })), true);
    const world = this.box(page, 'World');
    this.row(world, [
      { label: () => `Spawning ${this.natural ? 'natural' : 'off'}`, on: () => this.natural, run: () => this.setNatural(!this.natural) },
      { label: 'Current', on: () => sim.forcedCurrent !== null, run: () => (sim.forcedCurrent = sim.forcedCurrent ? null : { vx: sim.config.currentSpeed * sim.scale, vy: 0 }) },
      { label: 'Hunger', on: () => !this.hungerOff, run: () => {
        this.hungerOff = !this.hungerOff;
        sim.config.hungerRates = this.hungerOff ? [0] : [...this.savedHunger];
      } },
    ]);
    this.note(world, 'Natural spawning fills the world as in a real run: enemies, carriers, zones, currents and hunger.');
  }

  /**
   * Natural spawning on: prey, hunters, carriers, toxic cells, traps, zones and currents come back as in a real run,
   * and hunger with them. Off: the quiet lab world again (what is already out there stays).
   */
  private setNatural(on: boolean): void {
    const c = this.stage.sim.config;
    this.natural = on;
    const w = on ? this.savedWorld : { enemyStartLevel: 99, hunterStartLevel: 99, mutationStartLevel: 99, zonesOn: false, currentsOn: false };
    Object.assign(c, w);
    this.hungerOff = !on;
    c.hungerRates = on ? [...this.savedHunger] : [0];
  }

  // --- Tools -----------------------------------------------------------------------------------------

  private buildTools(page: HTMLElement): void {
    const s = this.stage;
    const { handling } = s;
    const picture = this.box(page, 'Picture');
    // The dev view (entry 120): a mass number over everything; pause and point at a body for its full card.
    this.row(picture, [
      { label: 'Dev view', key: 'v', on: () => s.devView, run: () => (s.devView = !s.devView) },
      { label: 'Optics', key: 'o', on: () => opticsOn(), run: () => setOptics(!opticsOn()) },
      { label: 'Pointer mark', key: 'k', on: () => s.showMarker, run: () => (s.showMarker = !s.showMarker) },
    ]);
    this.note(picture, 'Dev view shows every mass; pause (middle click) and point at a body for its detail.');
    // Both slider panels open on the left, so one closes the other.
    const sliders = this.box(page, 'Sliders');
    this.row(sliders, [
      { label: 'Liquid', key: 'l', on: () => s.liquidPanel.open, run: () => {
        this.host.tuneHandling(false);
        s.liquidPanel.toggle();
      } },
      { label: 'Movement and camera', key: 'h', run: () => {
        s.liquidPanel.close();
        this.host.tuneHandling();
      } },
    ]);
    const move = this.box(page, 'Movement');
    this.row(move, MOVEMENT_STYLES.map((style) => ({ label: MOVEMENTS[style].label, on: () => handling.style === style, run: () => this.host.setMovement(style) })));
    this.moveNote.className = 'note';
    move.append(this.moveNote);
    // The boss songs (owner 2026-12-04, entry 100): by default the run's boss picks; here any can be chosen.
    const audio = s.audio;
    const music = this.box(page, 'Music');
    this.row(music, [
      { label: () => `By boss: ${SONG_TITLES[songForBoss(s.sim.upcomingBoss, s.sim.songVariant)]}`, on: () => audio.songOverride === null, run: () => (audio.songOverride = null) },
      ...SONGS.map((name) => ({ label: SONG_TITLES[name], tone: GOLD, on: () => audio.songOverride === name, run: () => (audio.songOverride = name) })),
    ]);
    // The dissector (owner 2026-12-09): hear a song stage by stage without changing the group, and part by part.
    const stage = (n: number | null): void => {
      audio.layerOverride = n;
      audio.setMusicLayers(n ?? 0);
    };
    this.row(music, [
      { label: 'By group', on: () => audio.layerOverride === null, run: () => stage(null) },
      ...Array.from({ length: MAX_LAYERS + 1 }, (_, n) => ({ label: `Stage ${n}`, on: () => audio.layerOverride === n, run: () => stage(n) })),
    ]);
    const PARTS: [string, Voice[]][] = [
      ['Kick', ['kick']], ['Pad', ['pad']], ['Bass', ['bass']], ['Melody', ['lead']], ['Hats', ['hat', 'openHat']],
      ['Snare, clap, rim', ['snare', 'clap', 'rim']], ['Percussion', ['perc']], ['Arpeggio', ['pluck']], ['Toms', ['tom']],
    ];
    this.row(music, PARTS.map(([label, voices]) => ({
      label,
      on: () => !voices.some((v) => audio.mutedParts.has(v)),
      run: () => {
        const mute = !voices.some((v) => audio.mutedParts.has(v));
        for (const v of voices) {
          if (mute) audio.mutedParts.add(v);
          else audio.mutedParts.delete(v);
        }
      },
    })), true);
    this.row(music, [
      { label: 'Solo melody', run: () => { for (const [, vs] of PARTS) for (const v of vs) if (v !== 'lead') audio.mutedParts.add(v); audio.mutedParts.delete('lead'); } },
      { label: 'Drums only', run: () => { audio.mutedParts.clear(); for (const v of ['pad', 'bass', 'lead', 'pluck'] as Voice[]) audio.mutedParts.add(v); } },
      { label: 'All parts', run: () => audio.mutedParts.clear() },
    ]);
    this.note(music, 'M turns music on or off. Stage 0 to 5 is what the song plays as the group grows (By group follows your duplicates). Click a part to mute it.');
    // The plant demo (meta progress, owner 2026-12-09; the earlier canvas tree removed): opened from the lab for now.
    const tree = this.box(page, 'The plant');
    this.row(tree, [
      // The three.js demo (owner 2026-12-09), loaded only when opened.
      { label: 'Plant testing', run: () => void import('../../meta/tree/TreeDemo3D.js').then((m) => new m.TreeDemo3D({ testing: true }).open()) },
    ], true);
    this.note(tree, 'Every plant setting, with its own save (the player\'s plant room, from the menu, is not changed). Drag to turn, wheel to zoom, Esc closes.');
    const finds = this.box(page, 'Discoveries');
    this.row(finds, [
      // Owner 2026-12-08: unlock everything in the Lineage page (developer tools live in the lab).
      { label: 'Unlock all', run: () => saveDiscovered(new Set(allFinds())) },
      { label: 'Forget all', tone: RED, run: () => forgetDiscovered() },
    ], true);
    // The quiet run log: the last ORIGIN run played outside the lab.
    const runs = this.box(page, 'Runs');
    const runText = document.createElement('pre');
    runText.hidden = true;
    const showRun = (): string | null => {
      const text = lastRunSummary();
      runText.textContent = text ?? 'No run logged yet. Play ORIGIN from the menu (not the lab).';
      runText.hidden = false;
      return text;
    };
    let runNote: HTMLParagraphElement | null = null;
    this.row(runs, [
      { label: 'Show last run', run: () => void showRun() },
      { label: 'Copy last run', run: () => {
        const text = showRun();
        if (!text) return;
        navigator.clipboard.writeText(text).then(
          () => runNote && (runNote.textContent = 'Copied.'),
          () => runNote && (runNote.textContent = 'Could not copy: select the text and press Ctrl+C.'),
        );
      } },
    ], true);
    runs.append(runText);
    runNote = this.note(runs, window.location.protocol === 'app:' ? 'Each run is also a JSON file in the runs folder next to FLOW.exe.' : 'In a browser the last 10 runs stay in its storage only.');
    const jump = this.box(page, 'Jump (leaves the lab)');
    this.row(jump, [
      { label: 'ORIGIN', key: '1', run: () => this.host.jump('origin') },
      { label: 'ORIGIN ending', key: '2', run: () => this.host.jump('origin-end') },
      { label: 'HUNT', key: '3', run: () => this.host.jump('hunt') },
      { label: 'HUNT ending', key: '4', run: () => this.host.jump('hunt-end') },
      { label: 'BREATHE', key: '5', run: () => this.host.jump('breathe') },
      { label: 'BREATHE grown', key: '6', run: () => this.host.jump('breathe-grown') },
      { label: 'BREATHE dev', key: '7', run: () => this.host.jump('breathe-dev') },
    ], true);
  }

  // --- Info ------------------------------------------------------------------------------------------

  private infoHtml(): string {
    const { sim, handling } = this.stage;
    const f = this.host.stats;
    const dups = this.dups();
    const alive = (m: (c: (typeof dups)[number]) => boolean): number => dups.filter(m).length;
    const colour = (m: Mutation): string => dot(this.stage.mutationColour(m));
    const does = (m: Mutation): string => `<span class="dim">${describeMutation(m).join(', ')}</span>`;
    const out: string[] = [];
    const part = (title: string, html: string): void => void out.push(`<div class="box"><h3>${title}</h3>${html}</div>`);

    part('Frames', table([
      ['Rate', `${f.fps} fps`],
      ['Work per frame', `${f.work.toFixed(1)} ms`],
      ['Longest wait', `${f.worst.toFixed(1)} ms`],
      ['Picture', `${f.width} × ${f.height}`],
    ]));
    const hungry = dups.length ? dups.reduce((a, c) => a + c.hunger, 0) / dups.length : 0;
    part('Group', table([
      ['Duplicates', `${dups.length} / ${sim.cellCap - 1}`],
      ['Mass', sim.thresholdsOn ? `${Math.round(sim.groupMass)} / ${Math.round(sim.threshold)}` : '-'],
      ['Main cell', `${Math.round(sim.cellMass(sim.main))} (range ${sim.massRange(sim.main).map(Math.round).join('–')})`],
      ['Era · level', `${sim.era} · ${sim.level}`],
      ['Meter', `${sim.extraEaten} / ${sim.reorganizeNeed}${sim.groupReady ? ' · <b>ready</b>' : ''}`],
      ['Score', String(sim.banked)],
      ['Hunger', `${Math.round(hungry * 100)}% on average, ${alive((c) => c.state === 'forage')} wandering`],
      ['Handling weight', handling.state.weight.toFixed(2)],
    ]));
    const count = new Map<string, number>();
    for (const e of sim.enemies) if (!e.dying) count.set(e.minion ? 'minion' : e.kind, (count.get(e.minion ? 'minion' : e.kind) ?? 0) + 1);
    const z = sim.zoneAt(sim.main.x, sim.main.y);
    const boss = sim.boss && !sim.boss.dying && sim.bossType ? `${BOSS_NAMES[sim.bossType]}${sim.bossFight ? `, ${sim.bossPhase}, ${Math.round(sim.bossHp * 100)}%, ${Math.ceil(sim.bossClock)} s left` : ''}` : 'none';
    const fed = sim.engaged;
    part('World', table([
      ['Enemies', [...count].map(([k, n]) => `${n} ${k}`).join(', ') || 'none'],
      ['Food', String(sim.nutrients.length)],
      ['Zone', z ? `light ${Math.round(z.light * 100)}%, dark ${Math.round(z.dark * 100)}%, toxic ${Math.round(z.toxic * 100)}%` : 'off'],
      ['Boss', boss],
      ['Carrier', fed ? `${Math.max(0, fed.hp).toFixed(1)} / ${fed.maxHp.toFixed(1)} health, ${fed.attackers} feeding` : 'none being fed on'],
    ]));

    const t = sim.dna;
    part(`DNA tree · ${t.leaves.length} / 4 leaves`,
      (t.leaves.length ? `<div>Leaves: <b>${t.leaves.join(', ')}</b></div>` : '<div class="dim">Empty: each reorganize writes the kind most of the group carries.</div>') +
      t.complexes.map((m, i) => m ? `<div>${colour(m)}<b>${mutationName(m)}</b> ×${alive((c) => c.mutation === m || c.mutation?.name === m.name)} ${does(m)}</div>` : `<div class="dim">Pair ${i + 1}: ${t.leaves.length >= 2 * i + 2 ? 'bonds at the next reorganize' : 'not full'}</div>`).join('') +
      (t.final ? `<div><b style="color:#ffe3a0">${t.final.name}</b> (final, on the main cell): ${(Object.entries(sim.power.main) as [MutationStat, number][]).filter(([, v]) => v > 0).map(([k, v]) => describeEffect(k, v)).join('; ')}</div>` : '<div class="dim">Final: after both pairs bond.</div>'));
    const kinds = new Map<string, { m: Mutation; n: number }>();
    for (const c of dups) {
      if (!c.mutation || isToxic(c.mutation)) continue;
      const k = kinds.get(mutationName(c.mutation));
      if (k) k.n++;
      else kinds.set(mutationName(c.mutation), { m: c.mutation, n: 1 });
    }
    part('Mutants alive', [...kinds].map(([name, { m, n }]) => `<div>${colour(m)}<b>${name}</b> ×${n}</div>`).join('') || '<div class="dim">none</div>');
    const sick = dups.filter((c) => isToxic(c.mutation));
    part(`Infected · ${sick.length}`, sick.slice(0, 8).map((c) => `<div>${colour(c.mutation!)}<b>${mutationName(c.mutation!)}</b> ${c.toxicLife > 1e5 ? 'kept alive' : `${Math.ceil(c.toxicLife)} s left`}</div>`).join('') || '<div class="dim">none</div>');
    return out.join('');
  }

  private refresh(): void {
    const { sim } = this.stage;
    const f = this.host.stats;
    const chips = [`${f.fps} fps`, `${f.work.toFixed(1)} ms`, `${this.dups().length} / ${sim.cellCap - 1} duplicates`, sim.thresholdsOn ? `mass ${Math.round(sim.groupMass)} / ${Math.round(sim.threshold)}` : '', `era ${sim.era}`];
    const html = chips.filter(Boolean).map((c) => `<span>${c}</span>`).join('');
    if (this.status.innerHTML !== html) this.status.innerHTML = html;
    for (const t of TABS) {
      this.pages[t].hidden = t !== this.tab;
      this.tabs[t].classList.toggle('on', t === this.tab);
    }
    for (const { b, c } of this.live) this.label(b, c);
    if (this.tab === 'Info') this.pages.Info.innerHTML = this.infoHtml();
    const about = MOVEMENTS[this.stage.handling.style].about;
    if (this.moveNote.textContent !== about) this.moveNote.textContent = about;
    if (this.tab !== 'Group') return;
    this.leafPane.hidden = this.showHypers;
    this.hyperPane.hidden = !this.showHypers;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('button[data-seg]')) b.classList.toggle('on', b.dataset.seg === String(this.showHypers));
    const key = this.pick.hyper ? `h${this.pick.idx}` : `k${this.pick.kind}`;
    if (this.card.dataset.key !== key) {
      this.card.innerHTML = this.cardHtml();
      this.card.dataset.key = key;
    }
    const line = `${this.dups().length} duplicates, up to ${sim.cellCap - 1} · main cell ${Math.round(sim.cellMass(sim.main))} mass`;
    if (this.groupLine.textContent !== line) this.groupLine.textContent = line;
    const t = sim.dna;
    const dna = this.dnaHtml() + (t.final ? `<p class="note">${FINALS[t.final.kind].group}. ${FINALS[t.final.kind].ability}</p>` : '');
    if (this.dnaInfo.innerHTML !== dna) this.dnaInfo.innerHTML = dna;
  }

  // --- Helpers ---------------------------------------------------------------------------------------

  private dups() {
    return this.stage.sim.cells.filter((c) => !c.isMain && c.state !== 'dying');
  }

  /** A duplicate's radius, in screen units. */
  private dupUnits(): number {
    const s = this.stage.sim;
    return (this.dups()[0]?.radius ?? s.main.radius * 0.75) / s.scale;
  }

  /** A point this far (screen units) from the main cell, in a random direction. */
  private around(dist: number): { x: number; y: number } {
    const s = this.stage.sim;
    const a = Math.random() * Math.PI * 2;
    return { x: s.main.x + Math.cos(a) * dist * s.scale, y: s.main.y + Math.sin(a) * dist * s.scale };
  }
}
