/**
 * The mutation lab (?stage=lab): ORIGIN with the opening skipped and nothing spawning by itself, plus
 * a side panel to give duplicates any of the named mutations (ORIGIN 0.5) and to spawn whatever shows
 * each one off (hunters, prey, food, traps, a current...). A developer playtest tool, not part of the game.
 */
import { describeMutation, HEALTHY_KINDS, HYBRIDS, kindSeed, mutationOfKind, TOXIC_KINDS, type MutationKind } from './Mutations.js';
import type { OriginStage } from './OriginStage.js';
import { BOSS_NAMES } from './OriginConfig.js';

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
  tendrils: 'Every duplicate within thread reach of a tendril cell is linked: it ignores traps, toxic pulls, currents and frenzy, and the more are linked the less hungry each gets (hunger on: key G). Spawn a trap or turn on the current.',
  cleanser: 'Infect some duplicates (pick a toxic mutation, then Infect): cleansers cure those touching them and never catch it.',
  frenzy: 'Spawn prey or a hunter anywhere nearby: frenzied cells rush off to attack the closest thing (eat it, or bite it smaller). Never hungry. Click to call them back (calm for 6 s).',
  bloat: 'Infected cells swell, lag behind the group and get hungry more slowly.',
  contagion: 'Infected cells starve sooner and the toxin spreads to neighbours fast.',
  plague: 'Very hungry, and when one divides it makes three, all infected (hunger on, then spawn food).',
  parasite: 'Infect 2: they shrink and cling to healthy duplicates, making each host 50% hungrier per parasite, and breed every 18 s. Clear all but parasites: alone they wander off and die in about 10 s. They do not spread toxicity.',
};

export class MutationLab {
  private el: HTMLDivElement;
  private info: HTMLDivElement;
  private selected: MutationKind = 'spikes';
  private hungerOff = true;
  private savedHunger: number[];

  constructor(private stage: OriginStage) {
    const sim = stage.sim;
    stage.opening?.skip();
    stage.opening = null;
    // A quiet world: nothing spawns by itself, no zones, no hunger (toggle), so each mutation can be seen alone.
    const c = sim.config;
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

    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;right:10px;top:10px;bottom:10px;width:300px;z-index:30;overflow-y:auto;padding:10px;' +
      'font:12px/1.35 system-ui,sans-serif;color:#dff4ef;background:rgba(8,16,22,0.86);border:1px solid rgba(160,230,215,0.3);border-radius:8px;';
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'wheel'] as const) el.addEventListener(type, (e) => e.stopPropagation());
    this.el = el;
    this.info = document.createElement('div');
    this.info.style.cssText = 'margin:8px 0;padding:8px;border-radius:6px;background:rgba(255,255,255,0.06);min-height:90px';
    this.build();
    document.body.appendChild(el);
    stage.attached.push(this);
  }

  dispose(): void {
    this.el.remove();
  }

  private build(): void {
    const el = this.el;
    el.innerHTML = '<div style="font-weight:bold;font-size:14px;margin-bottom:2px">Mutation lab</div><div style="opacity:.7">Pick a mutation, give it to duplicates, then spawn what shows it off. Move with the mouse as usual.</div>';
    const section = (title: string): HTMLDivElement => {
      const h = document.createElement('div');
      h.textContent = title;
      h.style.cssText = 'margin:10px 0 4px;font-weight:bold;opacity:.85';
      el.appendChild(h);
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px';
      el.appendChild(row);
      return row;
    };
    const button = (row: HTMLElement, label: string, fn: () => void, tone = '160,230,215'): HTMLButtonElement => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = `padding:4px 7px;font:12px system-ui,sans-serif;color:#eafffa;background:rgba(${tone},0.14);border:1px solid rgba(${tone},0.45);border-radius:5px;cursor:pointer`;
      b.addEventListener('click', () => {
        fn();
        b.blur();
        this.refresh();
      });
      row.appendChild(b);
      return b;
    };

    const healthy = section('Healthy');
    for (const k of HEALTHY_KINDS) button(healthy, k, () => (this.selected = k)).dataset.kind = k;
    const toxic = section('Toxic');
    for (const k of TOXIC_KINDS) button(toxic, k, () => (this.selected = k), '255,140,110').dataset.kind = k;
    el.appendChild(this.info);

    const give = section('Duplicates');
    button(give, '+3 with it', () => {
      for (let i = 0; i < 3; i++) this.addDuplicate(this.selected);
    });
    button(give, 'Whole group gets it', () => {
      for (const cell of this.dups()) this.stage.sim.setMutation(cell, mutationOfKind(this.selected));
    });
    button(give, 'Infect 2 plain ones', () => {
      const toxicKind = (TOXIC_KINDS as readonly string[]).includes(this.selected) ? this.selected : 'contagion';
      for (const cell of this.dups().filter((c) => c.mutation === null).slice(0, 2)) this.stage.sim.setMutation(cell, mutationOfKind(toxicKind));
    });
    button(give, '+3 plain', () => {
      for (let i = 0; i < 3; i++) this.addDuplicate(null);
    });
    button(give, 'Kill one', () => {
      const list = this.dups();
      const victim = list.find((c) => c.mutation?.kind === this.selected) ?? list[0];
      if (victim) victim.hunger = 1;
    });
    button(give, 'Clear all', () => {
      for (const cell of this.dups()) cell.state = 'dying';
      this.stage.sim.spores.length = 0;
    });
    button(give, 'Group ready', () => {
      this.stage.sim.extraEaten = this.stage.sim.reorganizeNeed;
    });

    const dna = section('DNA and hybrids');
    button(dna, 'Add to DNA', () => {
      this.stage.sim.addToDNA(mutationOfKind(this.selected));
    }, '255,215,120');
    button(dna, 'Clear DNA', () => this.stage.sim.clearDNA(), '255,215,120');
    for (const h of HYBRIDS) {
      button(dna, h.name, () => {
        const s = this.stage.sim;
        s.clearDNA();
        for (const k of h.recipe) s.addToDNA(mutationOfKind(k));
        // Per-duplicate hybrids: give it to three duplicates at once to see it.
        if (h.reach === 'cell') for (let i = 0; i < 3; i++) this.addDuplicate(null);
        if (h.reach === 'cell') for (const c of this.dups().filter((d) => !d.hybrid && !d.mutation).slice(0, 3)) s.giveHybrid(c, h.kind);
      }, '255,215,120').title = h.recipe.join(' + ') + ': ' + h.text;
    }
    this.dnaInfo = document.createElement('div');
    this.dnaInfo.style.cssText = 'margin-top:4px;opacity:.85';
    el.appendChild(this.dnaInfo);

    const spawn = section('Spawn');
    button(spawn, 'Hunter', () => {
      const s = this.stage.sim;
      const p = this.around(320);
      const h = s.spawnEnemy('hunter', p.x, p.y, (this.dupRadius() / s.scale) * 2.4, false);
      h.home = h.units;
    });
    button(spawn, 'Prey ×5', () => {
      const s = this.stage.sim;
      const p = this.around(260);
      for (let i = 0; i < 5; i++) s.spawnEnemy('prey', p.x + (Math.random() - 0.5) * 80 * s.scale, p.y + (Math.random() - 0.5) * 80 * s.scale, (this.dupRadius() / s.scale) * 0.6);
    });
    button(spawn, 'Food ×8', () => {
      const s = this.stage.sim;
      const p = this.around(280);
      for (let i = 0; i < 8; i++) s.nutrients.push({ x: p.x + (Math.random() - 0.5) * 120 * s.scale, y: p.y + (Math.random() - 0.5) * 120 * s.scale, vx: 0, vy: 0, phase: Math.random() * 6 });
    });
    button(spawn, 'Trap', () => {
      const p = this.around(240);
      this.stage.sim.spawnTrap(p.x, p.y, 30);
    });
    button(spawn, 'Toxic cell', () => {
      const s = this.stage.sim;
      const p = this.around(300);
      s.spawnEnemy('toxic', p.x, p.y, (this.dupRadius() / s.scale) * 1.6);
    });
    button(spawn, 'Carrier (this kind)', () => {
      const s = this.stage.sim;
      if ((TOXIC_KINDS as readonly string[]).includes(this.selected)) return;
      const p = this.around(320);
      s.spawnCarrier(p.x, p.y, (this.dupRadius() / s.scale) * 3, 0, kindSeed(this.selected));
    });
    button(spawn, 'Antidote carrier', () => {
      const s = this.stage.sim;
      const p = this.around(320);
      const car = s.spawnCarrier(p.x, p.y, (this.dupRadius() / s.scale) * 3, 0);
      car.antidote = true;
    });
    for (const type of ['toxic', 'shielded', 'shadow'] as const) {
      button(spawn, `Boss: ${BOSS_NAMES[type]} (${type})`, () => this.stage.sim.swapBoss(type));
    }
    button(spawn, 'Clear enemies', () => {
      this.stage.sim.enemies.length = 0;
      this.stage.sim.traps.length = 0;
    });

    const world = section('World');
    this.currentButton = button(world, 'Current: off', () => {
      const s = this.stage.sim;
      s.forcedCurrent = s.forcedCurrent ? null : { vx: s.config.currentSpeed * s.scale, vy: 0 };
    });
    this.hungerButton = button(world, 'Hunger: off', () => {
      this.hungerOff = !this.hungerOff;
      this.stage.sim.config.hungerRates = this.hungerOff ? [0] : [...this.savedHunger];
    });
    this.refresh();
  }

  private currentButton: HTMLButtonElement | null = null;
  private dnaInfo: HTMLDivElement | null = null;
  private hungerButton: HTMLButtonElement | null = null;

  private refresh(): void {
    const m = mutationOfKind(this.selected);
    const toxic = m.toxic;
    this.info.innerHTML =
      `<div style="font-weight:bold;font-size:13px;color:${toxic ? '#ffb9a6' : '#bff5e6'}">${this.selected}${toxic ? ' (toxic)' : ''}</div>` +
      describeMutation(m).map((d) => `<div>• ${d}</div>`).join('') +
      `<div style="margin-top:6px;opacity:.85"><b>Try:</b> ${TRY[this.selected]}</div>`;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('button[data-kind]')) b.style.outline = b.dataset.kind === this.selected ? '2px solid #fff' : 'none';
    if (this.currentButton) this.currentButton.textContent = `Current: ${this.stage.sim.forcedCurrent ? 'on' : 'off'}`;
    if (this.dnaInfo) {
      const s = this.stage.sim;
      const active = HYBRIDS.filter((h) => s.hasHybrid(h.kind));
      this.dnaInfo.innerHTML =
        `DNA ${s.genes.length}/${s.config.dnaMax}: ${s.genes.map((g) => g.mutation.kind).join(', ') || 'empty'}<br>` +
        (active.length ? active.map((h) => `<b style="color:#ffe3a0">${h.name}</b>: ${h.text}`).join('<br>') : 'No hybrid active. A hybrid button sets the DNA to its recipe; the main cell then births those mutations (or use the duplicate buttons).');
    }
    if (this.hungerButton) this.hungerButton.textContent = `Hunger: ${this.hungerOff ? 'off' : 'on'}`;
  }

  private dups() {
    return this.stage.sim.cells.filter((c) => !c.isMain && c.state !== 'dying');
  }

  private dupRadius(): number {
    return this.dups()[0]?.radius ?? this.stage.sim.main.radius * 0.75;
  }

  private addDuplicate(kind: MutationKind | null): void {
    const s = this.stage.sim;
    if (s.aliveCount >= s.config.maxCells) return;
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
