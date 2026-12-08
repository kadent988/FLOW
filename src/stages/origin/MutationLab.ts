/**
 * The lab (the menu's "Lab", or ?stage=lab): ORIGIN with the opening skipped and nothing spawning by
 * itself, plus one side panel with every developer tool. Nothing here exists in the normal game.
 *   Play   give duplicates any named mutation, set the DNA, spawn what shows it off, the bosses, the world
 *   Info   everything the game knows, live: frame time, the group, DNA, hybrids, infections (it replaces
 *          the old Y icons, Y panel, G text, score number and frame rate counter)
 *   Tools  looks, liquid and handling sliders, jumps to other stages, with their keys, and the last
 *          logged run (the quiet run log, log entry 98; the lab's own play is never logged)
 */
import { allFinds, forgetDiscovered, saveDiscovered } from './Discovery.js';
import { addEffects, ALL_HYPER_PAIRS, capEffects, complexOf, describeEffect, describeMutation, FINALS, kindSeed, MAIN_KINDS, noEffects, SUPPORT_KINDS, mutationName, mutationOfKind, TOXIC_KINDS, type Mutation, type MutationKind, type MutationStat } from './Mutations.js';
import type { OriginStage } from './OriginStage.js';
import { isToxic } from './OriginSim.js';
import { BOSS_NAMES } from './OriginConfig.js';
import { opticsOn, setOptics } from './PaintedOrigin.js';
import { lastRunSummary } from './RunStore.js';
import { MOVEMENT_STYLES, MOVEMENTS, type MovementStyle } from '../../core/handling/Movement.js';
import { SONG_TITLES, SONGS, songForBoss } from '../../core/audio/PocketSongs.js';
import { MAX_LAYERS } from '../../core/audio/MusicLayers.js';

/** What to try with each mutation to see it work. */
const TRY: Record<MutationKind, string> = {
  spikes: 'Spawn a hunter: about half of its bites fail and it is thrown back (white flash).',
  flagella: 'Stand still near food further out: they fetch it from twice as far. Turn on the current: they hold their place.',
  glow: 'Spawn prey: prey nearby drift into the warm light.',
  spores: 'Kill one: it leaves a green spore that hatches a new duplicate after 5 s (unless an enemy touches it).',
  magnet: 'Spawn food: nearby food slides toward them.',
  camouflage: 'Spawn a hunter: it only notices them from close by (they are drawn faint).',
  leech: 'Spawn prey and eat it with a leech: every duplicate is fed (pink ring).',
  shell: 'Spawn a hunter: the first bite cracks the shell; it regrows in about 20 s (the rim fills back in).',
  tendrils: 'Every duplicate within thread reach of a tendril cell is linked: it ignores traps, toxic pulls, currents and frenzy, and the more are linked the less hungry each gets (turn hunger on). Spawn a trap or turn on the current.',
  cleanser: 'Infect some duplicates (pick a toxic mutation, then Infect): cleansers cure those touching them and never catch it.',
  frenzy: 'Spawn prey or a hunter anywhere nearby: frenzied cells rush off to attack the closest thing (eat it, or bite it smaller). Never hungry. Click to call them back (calm for 6 s).',
  bloat: 'Infected cells swell, lag behind the group and get hungry more slowly.',
  contagion: 'Infected cells starve sooner and the toxin spreads to neighbours fast.',
  plague: 'Very hungry, and when one divides it makes three, all infected (hunger on, then spawn food).',
  parasite: 'Infect 2: they shrink and cling to healthy duplicates, making each host 50% hungrier per parasite, and breed every 18 s. Clear all but parasites: alone they wander off and die in about 10 s. They do not spread toxicity.',
  antibody: 'Spawn a toxic cell nearby: antibody duplicates push it away from them.',
};

function cap1(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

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
  jump(to: 'origin' | 'origin-end' | 'hunt' | 'hunt-end'): void;
}

const TABS = ['Play', 'Info', 'Tools'] as const;
type Tab = (typeof TABS)[number];
const TEAL = '160,230,215';
const RED = '255,140,110';
const GOLD = '255,215,120';
const REFRESH_MS = 250;

const CSS = `
.flow-lab { position: fixed; right: 10px; top: 10px; bottom: 10px; width: 310px; z-index: 30; display: flex; flex-direction: column;
  font: 12px/1.35 system-ui, sans-serif; color: #dff4ef; background: rgba(8,16,22,0.88); border: 1px solid rgba(${TEAL},0.3); border-radius: 8px; }
.flow-lab-paused { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 29; padding: 8px 16px; pointer-events: none; text-align: center;
  font: 13px/1.4 system-ui, sans-serif; color: #eafffa; background: rgba(8,16,22,0.85); border: 1px solid rgba(${TEAL},0.4); border-radius: 8px; }
.flow-lab header { padding: 10px 10px 0; }
.flow-lab .status { margin: 2px 0 8px; opacity: .8; font-variant-numeric: tabular-nums; }
.flow-lab nav { display: flex; gap: 4px; border-bottom: 1px solid rgba(${TEAL},0.25); }
.flow-lab nav button { flex: 1; padding: 6px 0; border: 0; border-bottom: 2px solid transparent; background: none; color: inherit; font: inherit; cursor: pointer; opacity: .65; }
.flow-lab nav button.on { opacity: 1; border-color: #7fe3cf; font-weight: 600; }
.flow-lab section { flex: 1; overflow-y: auto; padding: 4px 10px 10px; }
.flow-lab section[hidden] { display: none; }
.flow-lab h3 { margin: 10px 0 4px; font-size: 12px; opacity: .85; }
.flow-lab .row { display: flex; flex-wrap: wrap; gap: 4px; }
.flow-lab .row button { padding: 4px 7px; font: inherit; color: #eafffa; background: rgba(var(--tone),0.14); border: 1px solid rgba(var(--tone),0.45); border-radius: 5px; cursor: pointer; }
.flow-lab .row button:hover { background: rgba(var(--tone),0.28); }
.flow-lab .row button.on { outline: 2px solid #fff; }
.flow-lab kbd { margin-left: 5px; padding: 0 4px; border-radius: 3px; background: rgba(255,255,255,0.14); font: 11px ui-monospace, Consolas, monospace; }
.flow-lab .card { margin: 8px 0; padding: 8px; border-radius: 6px; background: rgba(255,255,255,0.06); min-height: 90px; }
.flow-lab dl { display: grid; grid-template-columns: auto 1fr; gap: 1px 10px; margin: 0; }
.flow-lab dt { opacity: .6; } .flow-lab dd { margin: 0; font-variant-numeric: tabular-nums; }
.flow-lab i { display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 50%; }
.flow-lab .dim { opacity: .6; }
.flow-lab pre { margin: 6px 0 0; padding: 6px; max-height: 260px; overflow: auto; white-space: pre-wrap; font: 11px/1.35 ui-monospace, Consolas, monospace;
  background: rgba(255,255,255,0.06); border-radius: 5px; user-select: text; }
`;

/** A button or key of the lab. */
interface Command {
  label: string | (() => string);
  key?: string;
  run: () => void;
  tone?: string;
}

const dot = (c: readonly number[]): string => `<i style="background:rgb(${c.map(Math.round).join(',')})"></i>`;
const table = (rows: readonly (readonly [string, string])[]): string => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;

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

export class MutationLab {
  private readonly style = document.createElement('style');
  private readonly el = document.createElement('div');
  private readonly status = document.createElement('div');
  private readonly pages = {} as Record<Tab, HTMLElement>;
  private readonly tabs = {} as Record<Tab, HTMLButtonElement>;
  private readonly pausedNote = document.createElement('div');
  private readonly moveNote = document.createElement('p');
  private readonly card = document.createElement('div');
  private readonly hyperCard = document.createElement('div');
  private readonly dnaInfo = document.createElement('div');
  private readonly keys = new Map<string, () => void>();
  /** Buttons whose text shows a state. */
  private readonly live: { b: HTMLButtonElement; c: Command }[] = [];
  private readonly timer: number;
  private tab: Tab = 'Play';
  private selected: MutationKind = 'spikes';
  private selectedHyperIdx = 0;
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
    // A quiet world: nothing spawns by itself, no zones, no hunger (toggle), so each mutation can be seen alone.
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
    for (let i = 0; i < 4; i++) this.addDuplicate(null);

    this.style.textContent = CSS;
    document.head.appendChild(this.style);
    this.el.className = 'flow-lab';
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'wheel'] as const) this.el.addEventListener(type, (e) => e.stopPropagation());
    const head = document.createElement('header');
    head.innerHTML = '<b style="font-size:14px">Lab</b> <span class="dim">Middle click: pause and use the mouse here · Tab hides this panel</span>';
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
    this.buildPlay(this.pages.Play);
    this.buildTools(this.pages.Tools);
    this.keys.set('tab', () => (this.el.style.display = this.el.style.display === 'none' ? 'flex' : 'none'));
    this.pausedNote.className = 'flow-lab-paused';
    this.pausedNote.innerHTML = '<b>Paused</b> · the mouse is free for the panels<br><span style="opacity:.75">Middle click, or click on the game, to play</span>';
    this.pausedNote.hidden = true;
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
    this.pausedNote.hidden = !on;
  }

  /** Out of sight while the title screen is up; `middle`: where the game's picture has its middle. */
  arrange(away: boolean, middle: number): void {
    const left = `${Math.round(middle)}px`;
    if (this.pausedNote.style.left !== left) this.pausedNote.style.left = left;
    const v = away ? 'hidden' : '';
    if (this.el.style.visibility !== v) this.el.style.visibility = this.pausedNote.style.visibility = v;
  }

  /** A titled row of buttons. */
  private group(page: HTMLElement, title: string, commands: readonly Command[]): HTMLButtonElement[] {
    const h = document.createElement('h3');
    h.textContent = title;
    const row = document.createElement('div');
    row.className = 'row';
    page.append(h, row);
    return commands.map((c) => {
      const b = document.createElement('button');
      b.style.setProperty('--tone', c.tone ?? TEAL);
      this.label(b, c);
      if (typeof c.label === 'function') this.live.push({ b, c });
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

  private label(b: HTMLButtonElement, c: Command): void {
    const text = typeof c.label === 'function' ? c.label() : c.label;
    const html = `${text}${c.key ? `<kbd>${c.key.toUpperCase()}</kbd>` : ''}`;
    if (b.innerHTML !== html) b.innerHTML = html;
  }

  // --- Play ------------------------------------------------------------------------------------------

  private buildPlay(page: HTMLElement): void {
    const sim = this.stage.sim;
    const { handling } = this.stage;
    this.group(page, 'Movement (in the lab only)', MOVEMENT_STYLES.map((style) => ({
      label: () => `${MOVEMENTS[style].label}${handling.style === style ? ' ✓' : ''}`,
      tone: GOLD,
      run: () => this.host.setMovement(style),
    })));
    this.moveNote.className = 'dim';
    this.moveNote.style.margin = '4px 0 0';
    page.append(this.moveNote);
    const pickers = (title: string, kinds: readonly MutationKind[], tone: string): void => {
      const buttons = this.group(page, title, kinds.map((k) => ({ label: k, tone, run: () => (this.selected = k) })));
      buttons.forEach((b, i) => (b.dataset.kind = kinds[i]));
    };
    pickers('Mains (one per run)', MAIN_KINDS, TEAL);
    pickers('Supports', SUPPORT_KINDS, TEAL);
    this.card.className = 'card';
    page.append(this.card);

    const toxicPicked = (): boolean => (TOXIC_KINDS as readonly string[]).includes(this.selected);
    const three = (kind: () => MutationKind | null) => (): void => {
      for (let i = 0; i < 3; i++) this.addDuplicate(kind());
    };
    this.group(page, 'Duplicates', [
      { label: '+3 with it', run: three(() => this.selected) },
      { label: '+3 plain', run: three(() => null) },
      { label: 'Fill the group', run: () => { for (let i = sim.aliveCount; i < sim.cellCap; i++) this.addDuplicate(null); } },
      { label: 'Whole group gets it', run: () => { for (const cell of this.dups()) sim.setMutation(cell, mutationOfKind(this.selected)); } },
      { label: 'Infect 2 plain ones', run: () => { for (const cell of this.dups().filter((c) => c.mutation === null).slice(0, 2)) sim.setMutation(cell, mutationOfKind(toxicPicked() ? this.selected : 'plague')); } },
      { label: 'Kill one', run: () => {
        const list = this.dups();
        const victim = list.find((c) => c.mutation?.kind === this.selected) ?? list[0];
        if (victim) victim.hunger = 1;
      } },
      { label: 'Clear all', run: () => {
        for (const cell of this.dups()) cell.state = 'dying';
        sim.spores.length = 0;
      } },
      { label: 'Group ready', run: () => (sim.extraEaten = sim.reorganizeNeed) },
    ]);

    // The mutation tree (entry 115): leaves, bonds as a reorganize would, and the births of each branch.
    this.group(page, 'DNA tree', [
      { label: 'Add leaf', tone: GOLD, run: () => sim.addToDNA(mutationOfKind(this.selected)) },
      { label: 'Bond (as a reorganize)', tone: GOLD, run: () => sim.bondDNA() },
      ...FINAL_TREES.map(([name, leaves]) => ({ label: name, tone: GOLD, run: () => {
        sim.clearDNA();
        const main = (['spikes', 'shell', 'cleanser'] as string[]).includes(this.selected) ? this.selected : 'spikes';
        for (const k of leaves) sim.addToDNA(mutationOfKind(k === 'MAIN' ? main : (k as MutationKind)));
        sim.bondDNA();
        sim.bondDNA();
        for (let i = sim.aliveCount; i < 16; i++) this.addDuplicate(null);
      } })),
      { label: '+3 of the top', tone: GOLD, run: () => {
        const pool = sim.unlocked;
        for (let i = 0; i < 3 && pool.length; i++) {
          const m = pool[i % pool.length] as Mutation;
          const c = sim.spawnExtra(sim.main.x + 30, sim.main.y);
          sim.setMutation(c, m);
          if (m.toxic) c.toxicLife = 1e6;
        }
      } },
      { label: 'Clear DNA', tone: GOLD, run: () => sim.clearDNA() },
    ]);
    this.dnaInfo.style.cssText = 'margin-top:4px;opacity:.85';
    page.append(this.dnaInfo);
    // Hyper-mutations (owner, entry 117; every pair, not just the ones with an ability, since entry 121):
    // each button adds three duplicates carrying it and selects it below, same as picking a plain kind.
    const hyperButtons = this.group(page, 'Hyper-mutations (+3 each; click to read)', ALL_HYPER_PAIRS.map(([a, b, h], i) => ({ label: h.name, tone: GOLD, run: () => {
      this.selectedHyperIdx = i;
      const m = complexOf(a, b);
      for (let k = 0; k < 3 && sim.cells.length < sim.cellCap; k++) {
        const c = sim.spawnExtra(sim.main.x + 30, sim.main.y);
        sim.setMutation(c, m);
        if (m.toxic) c.toxicLife = 1e6;
      }
    } })));
    hyperButtons.forEach((b, i) => (b.dataset.hyper = String(i)));
    this.hyperCard.className = 'card';
    page.append(this.hyperCard);

    this.group(page, 'Spawn', [
      { label: 'Hunter', run: () => {
        const p = this.around(320);
        const h = sim.spawnEnemy('hunter', p.x, p.y, this.dupUnits() * 2.4, false);
        h.home = h.units;
      } },
      { label: 'Giant', run: () => {
        const p = this.around(420);
        sim.spawnGiant(p.x, p.y, sim.enemyBaseUnits(sim.maxStage) * 3.5, sim.maxStage);
      } },
      { label: 'Prey ×5', run: () => {
        const p = this.around(260);
        for (let i = 0; i < 5; i++) sim.spawnEnemy('prey', p.x + (Math.random() - 0.5) * 80 * sim.scale, p.y + (Math.random() - 0.5) * 80 * sim.scale, this.dupUnits() * 0.6);
      } },
      { label: 'Food ×8', run: () => {
        const p = this.around(280);
        for (let i = 0; i < 8; i++) sim.nutrients.push({ x: p.x + (Math.random() - 0.5) * 120 * sim.scale, y: p.y + (Math.random() - 0.5) * 120 * sim.scale, vx: 0, vy: 0, phase: Math.random() * 6 });
      } },
      { label: 'Trap', run: () => {
        const p = this.around(240);
        sim.spawnTrap(p.x, p.y, 30);
      } },
      { label: 'Toxic cell', run: () => {
        const p = this.around(300);
        sim.spawnEnemy('toxic', p.x, p.y, this.dupUnits() * 1.6);
      } },
      { label: 'Carrier (this kind)', run: () => {
        if (toxicPicked()) return;
        const p = this.around(320);
        sim.spawnCarrier(p.x, p.y, this.dupUnits() * 3, 0, kindSeed(this.selected));
      } },
      { label: 'Antidote carrier', run: () => {
        const p = this.around(320);
        sim.spawnCarrier(p.x, p.y, this.dupUnits() * 3, 0).antidote = true;
      } },
      { label: 'Clear enemies', run: () => {
        sim.enemies.length = 0;
        sim.traps.length = 0;
      } },
    ]);
    this.group(page, 'Bosses', (['toxic', 'shielded', 'shadow'] as const).map((type) => ({ label: `${BOSS_NAMES[type]} (${type})`, tone: RED, run: () => sim.swapBoss(type) })));
    this.group(page, 'World', [
      { label: () => `Spawning: ${this.natural ? 'natural' : 'off'}`, run: () => this.setNatural(!this.natural) },
      { label: () => `Current: ${sim.forcedCurrent ? 'on' : 'off'}`, run: () => (sim.forcedCurrent = sim.forcedCurrent ? null : { vx: sim.config.currentSpeed * sim.scale, vy: 0 }) },
      { label: () => `Hunger: ${this.hungerOff ? 'off' : 'on'}`, run: () => {
        this.hungerOff = !this.hungerOff;
        sim.config.hungerRates = this.hungerOff ? [0] : [...this.savedHunger];
      } },
    ]);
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
    this.group(page, 'Picture', [
      { label: () => `Look: ${s.look}`, key: 'p', run: () => s.nextLook() },
      { label: () => `Optics: ${opticsOn() ? 'on' : 'off'}`, key: 'o', run: () => setOptics(!opticsOn()) },
      { label: () => `Pointer mark: ${s.showMarker ? 'on' : 'off'}`, key: 'k', run: () => (s.showMarker = !s.showMarker) },
    ]);
    // The dev view (entry 120): a mass number over everything; middle click pauses the lab, and the body
    // under the free cursor gets a full card (kind, mass, hunger, and the rest).
    this.group(page, 'Dev view', [
      { label: () => `Dev view: ${s.devView ? 'on' : 'off'}`, key: 'v', run: () => (s.devView = !s.devView) },
    ]);
    const devNote = document.createElement('p');
    devNote.className = 'dim';
    devNote.textContent = 'Shows every mass (the main cell, duplicates, prey, hunters, carriers, the boss, food, traps). Middle click to pause and point at one for its full detail.';
    page.append(devNote);
    // Both slider panels open on the left, so one closes the other.
    this.group(page, 'Sliders', [
      { label: 'Liquid', key: 'l', run: () => {
        this.host.tuneHandling(false);
        s.liquidPanel.toggle();
      } },
      { label: 'Movement and camera', key: 'h', run: () => {
        s.liquidPanel.close();
        this.host.tuneHandling();
      } },
    ]);
    this.group(page, 'Jump (leaves the lab)', [
      { label: 'ORIGIN', key: '1', run: () => this.host.jump('origin') },
      { label: "ORIGIN's ending", key: '2', run: () => this.host.jump('origin-end') },
      { label: 'HUNT', key: '3', run: () => this.host.jump('hunt') },
      { label: "HUNT's ending", key: '4', run: () => this.host.jump('hunt-end') },
    ]);
    // The boss songs (owner 2026-12-04, entry 100): by default the run's boss picks; here any can be chosen.
    const audio = s.audio;
    this.group(page, 'Music (M turns it on or off)', [
      { label: () => `By boss${audio.songOverride === null ? ': ' + SONG_TITLES[songForBoss(s.sim.upcomingBoss)] + ' ✓' : ''}`, run: () => (audio.songOverride = null) },
      ...SONGS.map((name) => ({ label: () => `${SONG_TITLES[name]}${audio.songOverride === name ? ' ✓' : ''}`, tone: GOLD, run: () => (audio.songOverride = name) })),
      { label: () => `Layers: ${audio.layerOverride === null ? 'by group' : 'all'}`, run: () => {
        audio.layerOverride = audio.layerOverride === null ? MAX_LAYERS : null;
        audio.setMusicLayers(MAX_LAYERS);
      } },
    ]);
    const musicNote = document.createElement('p');
    musicNote.className = 'dim';
    musicNote.textContent = 'Layers grow with the group: soft kick and pad, then bass (1 duplicate), melody and hats (5), snare and percussion (15), arpeggio (30), extras (50). "All" plays the whole song.';
    page.append(musicNote);

    // The quiet run log: the last ORIGIN run played outside the lab.
    const runText = document.createElement('pre');
    runText.hidden = true;
    const runNote = document.createElement('p');
    runNote.className = 'dim';
    const showRun = (): string | null => {
      const text = lastRunSummary();
      runText.textContent = text ?? 'No run logged yet. Play ORIGIN from the menu (not the lab); each run is saved as it goes.';
      runText.hidden = false;
      return text;
    };
    this.group(page, 'Discoveries', [
      { label: 'Forget all', run: () => forgetDiscovered() },
      // Owner 2026-12-08: a developer button to unlock everything in the Lineage page (dev tools live in the lab).
      { label: 'Unlock all', run: () => saveDiscovered(new Set(allFinds())) },
    ]);
    this.group(page, 'Runs', [
      { label: 'Last run', run: () => void showRun() },
      { label: 'Copy last run', run: () => {
        const text = showRun();
        if (!text) return;
        navigator.clipboard.writeText(text).then(
          () => (runNote.textContent = 'Copied.'),
          () => (runNote.textContent = 'Could not copy: select the text above and press Ctrl+C.'),
        );
      } },
    ]);
    runNote.textContent = window.location.protocol === 'app:'
      ? 'Each run is also a JSON file in the runs folder next to FLOW.exe.'
      : 'In a browser the last 10 runs stay in its storage only; FLOW.exe writes JSON files.';
    page.append(runText, runNote);
    const note = document.createElement('p');
    note.className = 'dim';
    note.textContent = 'In HUNT opened from here: G shows its debug text, K the pointer, P the old fish. Esc, then Lab, comes back.';
    page.append(note);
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
    const part = (title: string, html: string): void => void out.push(`<h3>${title}</h3>${html}`);

    part('Frames', table([
      ['Rate', `${f.fps} fps`],
      ['Work per frame', `${f.work.toFixed(1)} ms`],
      ['Longest wait', `${f.worst.toFixed(1)} ms`],
      ['Picture', `${f.width} × ${f.height}, full resolution`],
    ]));
    const hungry = dups.length ? dups.reduce((a, c) => a + c.hunger, 0) / dups.length : 0;
    part('Group', table([
      ['Duplicates', `${dups.length} / ${sim.cellCap - 1}`],
      ['Level', String(sim.level)],
      ['Mass', sim.thresholdsOn ? `${Math.round(sim.groupMass)} / ${Math.round(sim.threshold)} (era ${sim.era})` : '-'],
      ['Meter', `${sim.extraEaten} / ${sim.reorganizeNeed}${sim.groupReady ? ' · <b>ready</b>' : ''}`],
      ['Score', String(sim.banked)],
      ['Hunger', `${Math.round(hungry * 100)}% on average, ${alive((c) => c.state === 'forage')} wandering`],
      ['Handling weight', handling.state.weight.toFixed(2)],
    ]));
    const count = new Map<string, number>();
    for (const e of sim.enemies) if (!e.dying) count.set(e.minion ? 'minion' : e.kind, (count.get(e.minion ? 'minion' : e.kind) ?? 0) + 1);
    const z = sim.zoneAt(sim.main.x, sim.main.y);
    const boss = sim.boss && !sim.boss.dying && sim.bossType ? `${BOSS_NAMES[sim.bossType]}${sim.bossFight ? `, ${Math.ceil(sim.bossClock)} s left` : ''}` : 'none';
    const fed = sim.engaged;
    part('World', table([
      ['Enemies', [...count].map(([k, n]) => `${n} ${k}`).join(', ') || 'none'],
      ['Food', String(sim.nutrients.length)],
      ['Zone', z ? `light ${Math.round(z.light * 100)}%, dark ${Math.round(z.dark * 100)}%, toxic ${Math.round(z.toxic * 100)}%` : 'off'],
      ['Boss', boss],
      ['Carrier', fed ? `${Math.max(0, fed.hp).toFixed(1)} / ${fed.maxHp.toFixed(1)} health, ${fed.attackers} feeding` : 'none being fed on'],
    ]));

    const t = sim.dna;
    part(`DNA tree: ${t.leaves.length} / 4 leaves`,
      (t.leaves.length ? `<div>Leaves: <b>${t.leaves.join(', ')}</b> <span class="dim">(each gives every duplicate a weak passive)</span></div>` : '<div class="dim">empty: each reorganize writes the kind most of the group carries</div>') +
      t.complexes.map((m, i) => m ? `<div>${colour(m)}<b>${mutationName(m)}</b> ×${alive((c) => c.mutation === m || c.mutation?.name === m.name)} ${does(m)}</div>` : `<div class="dim">Pair ${i + 1}: ${t.leaves.length >= 2 * i + 2 ? 'bonds at the next reorganize' : 'not full'}</div>`).join('') +
      (t.final ? `<div><b style="color:#ffe3a0">${t.final.name}</b> (final hybrid, on the main cell): ${(Object.entries(sim.power.main) as [MutationStat, number][]).filter(([, v]) => v > 0).map(([k, v]) => describeEffect(k, v)).join('; ')}</div>` : '<div class="dim">Final hybrid: after both pairs bond</div>'));
    const kinds = new Map<string, { m: Mutation; n: number }>();
    for (const c of dups) {
      if (!c.mutation || isToxic(c.mutation)) continue;
      const k = kinds.get(mutationName(c.mutation));
      if (k) k.n++;
      else kinds.set(mutationName(c.mutation), { m: c.mutation, n: 1 });
    }
    part('Mutants alive', [...kinds].map(([name, { m, n }]) => `<div>${colour(m)}<b>${name}</b> ×${n} ${sim.genes.some((g) => g.mutation.kind === m.kind) ? '' : does(m)}</div>`).join('') || '<div class="dim">none</div>');
    const sick = dups.filter((c) => isToxic(c.mutation));
    part(`Infected ${sick.length}`, sick.slice(0, 8).map((c) => `<div>${colour(c.mutation!)}<b>${mutationName(c.mutation!)}</b> ${Math.ceil(c.toxicLife)} s left ${does(c.mutation!)}</div>`).join('') || '<div class="dim">none</div>');
    return out.join('');
  }

  private refresh(): void {
    const { sim } = this.stage;
    const f = this.host.stats;
    this.status.textContent = `${f.fps} fps · ${f.work.toFixed(1)} ms work · ${this.dups().length} duplicates · score ${sim.banked}`;
    for (const t of TABS) {
      this.pages[t].hidden = t !== this.tab;
      this.tabs[t].classList.toggle('on', t === this.tab);
    }
    for (const { b, c } of this.live) this.label(b, c);
    if (this.tab === 'Info') this.pages.Info.innerHTML = this.infoHtml();
    if (this.tab !== 'Play') return;
    const about = MOVEMENTS[this.stage.handling.style].about;
    if (this.moveNote.textContent !== about) this.moveNote.textContent = about;
    const m = mutationOfKind(this.selected);
    const card =
      `<div style="font-weight:bold;font-size:13px;color:${m.toxic ? '#ffb9a6' : '#bff5e6'}">${this.selected}${m.toxic ? ' (toxic)' : ''}</div>` +
      describeMutation(m).map((d) => `<div>• ${d}</div>`).join('') +
      `<div style="margin-top:6px;opacity:.85"><b>Try:</b> ${TRY[this.selected]}</div>`;
    if (this.card.dataset.kind !== this.selected) this.card.innerHTML = card;
    this.card.dataset.kind = this.selected;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('button[data-kind]')) b.classList.toggle('on', b.dataset.kind === this.selected);
    const t = sim.dna;
    this.dnaInfo.innerHTML =
      `Leaves: ${t.leaves.join(', ') || 'none'}<br>Complexes: ${t.complexes.map((m) => m?.name ?? '—').join(', ')}<br>` +
      (t.final ? `<b style="color:#ffe3a0">${t.final.name}</b>: ${FINALS[t.final.kind].group}. Right click (left click too, once it has formed): ${FINALS[t.final.kind].ability}` : 'No final hybrid yet. A final button builds its tree (Leviathan uses the picked main).');

    // The hyper-mutation card (entry 121): same idea as the plain-kind card above, for whichever one was
    // last clicked. Effects are shown capped the way they actually act on a duplicate, not the raw sum.
    const [ha, hb, hinfo] = ALL_HYPER_PAIRS[this.selectedHyperIdx]!;
    const hm = complexOf(ha, hb);
    const shown: Mutation = { ...hm, effects: capEffects(addEffects(noEffects(), hm)) };
    const hyperCard =
      `<div style="font-weight:bold;font-size:13px;color:#ffe3a0">${hinfo.name}</div>` +
      `<div class="dim">${cap1(ha)} + ${cap1(hb)}${hm.toxic ? ' (toxic)' : ''}</div>` +
      describeMutation(shown).map((d) => `<div>• ${d}</div>`).join('') +
      (hinfo.text ? `<div style="margin-top:6px;opacity:.85"><b>${hinfo.ability ? 'Ability' : 'Also'}:</b> ${hinfo.text}</div>` : '');
    if (this.hyperCard.dataset.hyper !== String(this.selectedHyperIdx)) this.hyperCard.innerHTML = hyperCard;
    this.hyperCard.dataset.hyper = String(this.selectedHyperIdx);
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('button[data-hyper]')) b.classList.toggle('on', b.dataset.hyper === String(this.selectedHyperIdx));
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

  private addDuplicate(kind: MutationKind | null): void {
    const s = this.stage.sim;
    if (s.aliveCount >= s.cellCap) return;
    const m = s.main;
    const a = Math.random() * Math.PI * 2;
    const cell = s.spawnExtra(m.x + Math.cos(a) * 40 * s.scale, m.y + Math.sin(a) * 40 * s.scale);
    if (kind) s.setMutation(cell, mutationOfKind(kind));
  }

  /** A point this far (screen units) from the main cell, in a random direction. */
  private around(dist: number): { x: number; y: number } {
    const s = this.stage.sim;
    const a = Math.random() * Math.PI * 2;
    return { x: s.main.x + Math.cos(a) * dist * s.scale, y: s.main.y + Math.sin(a) * dist * s.scale };
  }
}
