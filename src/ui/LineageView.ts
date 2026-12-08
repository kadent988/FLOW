/**
 * The Lineage page (owner 2026-12-05, log entry 119: "an actual tree, not just text").
 *
 * - Generations: a living stem down the left of the page, one bud per past run (newest at the top, the
 *   wheel scrolls). The chosen generation's DNA grows on the right as a real tree: four leaves at the
 *   roots, branches curling up into its two hyper-mutations, and the final hybrid as the crown. Point at
 *   any node to read what it does.
 * - Mutations (owner 2026-12-07): every mutation, hyper-mutation and final hybrid as nodes in the same
 *   style, final hybrids at the bottom. It starts empty: a node shows once you have found it.
 * A click on any mutation opens its card (the first-find card). Text shrinks to fit; nothing overlaps.
 *
 * Drawing only; the records come from Lineage.ts and the texts from Mutations.ts. Look is a proposal.
 */
import { finalId, hyperId, kindId, loadDiscovered, type FindId } from '../stages/origin/Discovery.js';
import { DiscoveryCard, type Portrait } from '../stages/origin/DiscoveryCard.js';
import { finalGlyph, glyph } from '../stages/origin/DnaTree.js';
import { codex, type LineageEntry } from '../stages/origin/Lineage.js';
import { FINALS, HYPER_PAIRS, HYPERS, KIND_INFO, type FinalKind, type MutationKind } from '../stages/origin/Mutations.js';
import type { Box } from './MenuLayout.js';

const FONT = '"Segoe UI Light", "Segoe UI", system-ui, sans-serif';
type Rgb = [number, number, number];
const WHITE: Rgb = [235, 250, 248];
const TEAL: Rgb = [110, 230, 215];
const GOLD: Rgb = [255, 215, 140];
const TOXIC: Rgb = [255, 140, 120];
/** Plague (owner 2026-12-05): not really a main — shown black/void, not toxic red, and last in the list. */
const SPECIAL: Rgb = [70, 70, 78];
const rgba = (c: Rgb, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const isToxic = (k: MutationKind): boolean => k === 'plague' || k === 'parasite' || k === 'frenzy';
/** A kind's colour on the page: plague is its own special black, other toxic kinds red, the rest teal. */
const colourOf = (k: MutationKind): Rgb => (k === 'plague' ? SPECIAL : isToxic(k) ? TOXIC : TEAL);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const FINAL_ORDER: FinalKind[] = ['spear', 'bastion', 'garden', 'leviathan', 'mirror', 'pandemic', 'blight'];
const KINDS: MutationKind[] = ['spikes', 'shell', 'cleanser', 'glow', 'tendrils', 'spores', 'leech', 'antibody', 'parasite', 'frenzy', 'plague'];

/** A thing on the page the cursor can point at. */
interface Spot {
  x: number;
  y: number;
  r: number;
  click: () => void;
}

export class LineageView {
  private tab: 'generations' | 'genes' = 'generations';
  private chosen = 0;
  private scroll = 0;
  private spots: Spot[] = [];
  private hot: Spot | null = null;
  private hotGlow = 0;
  private time = 0;
  private list: LineageEntry[] = [];
  private grow = 0;
  private found = new Set<FindId>();
  private readonly card = new DiscoveryCard();
  /** Draws a mutation's model for its card; set by the game (false: it cannot just now). */
  portrait: Portrait = () => false;

  open(list: LineageEntry[]): void {
    this.list = list;
    this.found = loadDiscovered();
    this.card.close();
    this.hot = null;
    this.chosen = 0;
    this.scroll = 0;
    this.grow = 0;
  }

  /** Is the cursor on something clickable? */
  overClickable(x: number, y: number): boolean {
    return this.card.open || this.spotAt(x, y) !== null;
  }

  click(x: number, y: number): boolean {
    // An open card: its buttons act (MORE, BACK); any other click closes it.
    if (this.card.open) {
      this.card.click(x, y);
      return true;
    }
    const s = this.spotAt(x, y);
    if (!s) return false;
    s.click();
    return true;
  }

  wheel(dy: number): void {
    if (this.tab === 'generations') this.scroll = Math.max(0, Math.min(Math.max(0, this.list.length - 1), this.scroll + Math.sign(dy)));
  }

  private spotAt(x: number, y: number): Spot | null {
    let best: Spot | null = null;
    let bd = Infinity;
    for (const s of this.spots) {
      const d = Math.hypot(x - s.x, y - s.y);
      if (d <= s.r && d < bd) {
        best = s;
        bd = d;
      }
    }
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, region: Box, k: number, mx: number, my: number, dt: number): void {
    this.time += dt;
    this.grow = Math.min(1, this.grow + dt / 0.9);
    this.spots = [];
    const x0 = region.x + 40 * k;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `200 ${Math.round(36 * k)}px ${FONT}`;
    spacing(ctx, 16 * k);
    ctx.fillStyle = rgba(WHITE, 0.9);
    ctx.fillText('LINEAGE', x0, 90 * k);
    // The two pages, as small words under the heading.
    const tabs: ['generations' | 'genes', string][] = [['generations', 'GENERATIONS'], ['genes', 'MUTATIONS']];
    let tx = x0 + 2 * k;
    ctx.font = `300 ${Math.round(12 * k + 2)}px ${FONT}`;
    spacing(ctx, 4 * k);
    for (const [id, label] of tabs) {
      const w = ctx.measureText(label).width;
      const on = this.tab === id;
      ctx.fillStyle = rgba(WHITE, on ? 0.95 : 0.4);
      ctx.fillText(label, tx, 132 * k);
      if (on) {
        ctx.fillStyle = rgba(TEAL, 0.8);
        ctx.fillRect(tx, 144 * k, w - 4 * k, Math.max(1, 1.2 * k));
      }
      this.spots.push({ x: tx + w / 2, y: 132 * k, r: Math.max(w / 2, 14 * k), click: () => {
        this.tab = id;
        this.grow = 0;
      } });
      tx += w + 30 * k;
    }
    const page: Box = { x: region.x, y: 170 * k, w: region.w, h: region.y + region.h - 170 * k };
    if (this.tab === 'generations') this.drawGenerations(ctx, page, k);
    else this.drawGenes(ctx, page, k);

    // What the cursor points at glows.
    const hot = this.card.open ? null : this.spotAt(mx, my);
    if (hot) this.hot = hot;
    this.hotGlow = Math.max(0, Math.min(1, this.hotGlow + (hot ? dt : -dt) * 5));
    spacing(ctx, 0);
    ctx.restore();
    if (this.card.open) {
      this.card.update(dt, false);
      const px = ctx.getTransform().a;
      this.card.draw(ctx, ctx.canvas.width / px, ctx.canvas.height / px, k, this.portrait);
    }
  }

  // ----- Generations: the stem and the chosen generation's tree -----

  private drawGenerations(ctx: CanvasRenderingContext2D, page: Box, k: number): void {
    const list = this.list;
    const x0 = page.x + 40 * k;
    if (list.length === 0) {
      ctx.font = `300 ${Math.round(13 * k + 2)}px ${FONT}`;
      spacing(ctx, 2 * k);
      ctx.fillStyle = rgba(WHITE, 0.45);
      ctx.fillText('No generations yet. A run of ORIGIN that reaches its final hybrid is kept here, with the genes it wrote.', x0, page.y + 30 * k);
      // A lone seed, waiting.
      this.seed(ctx, page.x + page.w / 2, page.y + page.h * 0.45, 10 * k);
      return;
    }
    const cx = codex(list);
    ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
    spacing(ctx, 3 * k);
    ctx.fillStyle = rgba(WHITE, 0.38);
    fitText(ctx, `${list.length} generation${list.length === 1 ? '' : 's'}  ·  mutations ${cx.kinds}/${cx.kindsOf}  ·  hyper-mutations ${cx.hypers}/${cx.hypersOf}  ·  finals ${cx.finals}/${cx.finalsOf}`, x0, page.y, page.w - 60 * k);

    // The stem: one bud per generation, newest at the top.
    const stemX = x0 + 14 * k;
    const top = page.y + 44 * k;
    const gap = 54 * k;
    const fit = Math.max(1, Math.floor((page.h - 150 * k) / gap));
    const first = Math.min(this.scroll, Math.max(0, list.length - fit));
    const shown = list.slice(first, first + fit);
    const sway = (y: number): number => Math.sin(y / (70 * k) + this.time * 0.6) * 4 * k;
    const bottom = top + (shown.length - 1) * gap + (first + fit < list.length ? gap * 0.7 : 20 * k);
    ctx.beginPath();
    for (let y = top - 16 * k; y <= bottom; y += 4) {
      if (y === top - 16 * k) ctx.moveTo(stemX + sway(y), y);
      else ctx.lineTo(stemX + sway(y), y);
    }
    const stem = ctx.createLinearGradient(0, top, 0, bottom);
    stem.addColorStop(0, rgba(TEAL, 0.7));
    stem.addColorStop(1, rgba(TEAL, 0.08));
    ctx.strokeStyle = stem;
    ctx.lineWidth = Math.max(1, 2 * k);
    ctx.stroke();
    shown.forEach((e, j) => {
      const i = first + j;
      const y = top + j * gap;
      const x = stemX + sway(y);
      const on = i === this.chosen;
      // A short twig out to the bud.
      const bx = x + 26 * k;
      ctx.beginPath();
      ctx.moveTo(x, y + 8 * k);
      ctx.quadraticCurveTo(x + 6 * k, y, bx - 8 * k, y);
      ctx.strokeStyle = rgba(TEAL, on ? 0.8 : 0.35);
      ctx.lineWidth = Math.max(1, 1.4 * k);
      ctx.stroke();
      const r = (on ? 11 : 8) * k;
      if (on) this.halo(ctx, bx, y, r * 3, TEAL, 0.35);
      ctx.beginPath();
      ctx.arc(bx, y, r, 0, Math.PI * 2);
      ctx.fillStyle = rgba([10, 30, 36], 0.9);
      ctx.fill();
      ctx.strokeStyle = rgba(e.final ? GOLD : TEAL, on ? 0.95 : 0.5);
      ctx.lineWidth = Math.max(1, 1.3 * k);
      ctx.stroke();
      if (e.final) finalGlyph(ctx, e.final.kind, bx, y, r * 0.6, on ? 0.95 : 0.6, e.final.main);
      else if (e.leaves[0]) glyph(ctx, e.leaves[0], bx, y, r * 0.55, on ? 0.9 : 0.5);
      ctx.font = `300 ${Math.round(14 * k)}px ${FONT}`;
      spacing(ctx, 3 * k);
      ctx.fillStyle = rgba(WHITE, on ? 0.95 : 0.5);
      ctx.fillText(`GENERATION ${list.length - i}`, bx + 20 * k, y - 7 * k);
      ctx.font = `300 ${Math.round(11 * k + 1)}px ${FONT}`;
      spacing(ctx, 1 * k);
      ctx.fillStyle = rgba(WHITE, on ? 0.55 : 0.3);
      ctx.fillText(`${dateOf(e.at)}  ·  ${minutes(e.seconds)}  ·  ${e.final ? e.final.name : `${e.leaves.length} gene${e.leaves.length === 1 ? '' : 's'}`}`, bx + 20 * k, y + 10 * k);
      this.spots.push({ x: bx + 70 * k, y, r: 90 * k, click: () => {
        if (this.chosen !== i) this.grow = 0;
        this.chosen = i;
      } });
    });
    if (first > 0 || first + fit < list.length) {
      ctx.font = `300 ${Math.round(10 * k + 2)}px ${FONT}`;
      ctx.fillStyle = rgba(WHITE, 0.3);
      ctx.fillText('scroll for more', stemX + 26 * k, bottom + 18 * k);
    }

    const e = list[Math.min(this.chosen, list.length - 1)];
    const listW = 300 * k;
    const area: Box = { x: page.x + listW + 40 * k, y: page.y + 20 * k, w: page.w - listW - 80 * k, h: page.h - 150 * k };
    if (e) this.drawTree(ctx, area, k, e);
  }

  /** One generation's DNA as a tree: leaves below, hyper-mutations above them, the final as the crown. */
  private drawTree(ctx: CanvasRenderingContext2D, a: Box, k: number, e: LineageEntry): void {
    const g = this.grow * this.grow * (3 - 2 * this.grow);
    const cx = a.x + a.w / 2;
    const span = Math.min(a.w * 0.8, 520 * k);
    const ground = a.y + a.h * 0.9;
    const leafY = a.y + a.h * 0.72;
    const hyperY = a.y + a.h * 0.42;
    const crownY = a.y + a.h * 0.14;
    const leafX = (i: number): number => cx - span / 2 + (span * (i + 0.5)) / 4;
    const hyperX = (j: number): number => cx + (j === 0 ? -1 : 1) * span * 0.25;
    // The ground and the trunk the four leaves rise from.
    ctx.strokeStyle = rgba(TEAL, 0.12);
    ctx.lineWidth = Math.max(1, k);
    ctx.beginPath();
    ctx.moveTo(cx - span * 0.6, ground);
    ctx.lineTo(cx + span * 0.6, ground);
    ctx.stroke();
    const branch = (x1: number, y1: number, x2: number, y2: number, w: number, c: Rgb, alpha: number, at: number): void => {
      // A soft curve, tapering, drawn as far as the tree has grown.
      const t = Math.max(0, Math.min(1, (g - at) / 0.35));
      if (t <= 0) return;
      const my = (y1 + y2) / 2;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(c, alpha);
      ctx.lineWidth = w;
      ctx.beginPath();
      const steps = 24;
      for (let s = 0; s <= steps * t; s++) {
        const u = s / steps;
        const x = (1 - u) ** 3 * x1 + 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3 * x2;
        const y = (1 - u) ** 3 * y1 + 3 * (1 - u) ** 2 * u * my + 3 * (1 - u) * u * u * my + u ** 3 * y2;
        const sw = Math.sin(this.time * 0.8 + u * 3) * 1.5 * k * u * (1 - u) * 4;
        if (s === 0) ctx.moveTo(x + sw, y);
        else ctx.lineTo(x + sw, y);
      }
      ctx.stroke();
      ctx.restore();
    };
    // Trunk: from the ground up to the crown, thin when there is no final yet.
    branch(cx, ground, cx, crownY, Math.max(1.5, (e.final ? 4 : 2) * k), e.final ? GOLD : TEAL, e.final ? 0.45 : 0.18, 0);
    for (let i = 0; i < 4; i++) branch(cx, ground, leafX(i), leafY, Math.max(1, 2 * k), TEAL, e.leaves[i] ? 0.5 : 0.12, 0.05 + i * 0.03);
    for (let j = 0; j < 2; j++) {
      const c = e.complexes[j];
      for (let i = 0; i < 2; i++) branch(leafX(j * 2 + i), leafY, hyperX(j), hyperY, Math.max(1, 2.4 * k), c ? TEAL : WHITE, c ? 0.55 : 0.1, 0.3 + j * 0.05);
      branch(hyperX(j), hyperY, cx, crownY, Math.max(1, 3 * k), e.final ? GOLD : WHITE, e.final ? 0.55 : 0.1, 0.55 + j * 0.05);
    }
    // Nodes, from the roots up.
    for (let i = 0; i < 4; i++) {
      const kind = e.leaves[i];
      const x = leafX(i);
      const show = Math.max(0, Math.min(1, (g - 0.2) / 0.3));
      if (!kind) {
        this.emptyNode(ctx, x, leafY, 14 * k, show);
        continue;
      }
      this.node(ctx, x, leafY, 16 * k * show, colourOf(kind), show, () => glyph(ctx, kind, x, leafY, 9 * k * show, 0.95, kind === 'plague' ? SPECIAL : undefined));
      this.label(ctx, cap(kind), x, leafY + 30 * k, k, show * 0.7, span / 4 - 8 * k);
      if (KIND_INFO[kind]) this.opens(x, leafY, 22 * k, kindId(kind));
    }
    for (let j = 0; j < 2; j++) {
      const c = e.complexes[j];
      const x = hyperX(j);
      const show = Math.max(0, Math.min(1, (g - 0.5) / 0.3));
      if (!c) {
        this.emptyNode(ctx, x, hyperY, 18 * k, show);
        continue;
      }
      this.node(ctx, x, hyperY, 21 * k * show, TEAL, show, () => {
        glyph(ctx, c.pair[0], x - 7 * k, hyperY, 6.5 * k * show, 0.95);
        glyph(ctx, c.pair[1], x + 7 * k, hyperY, 6.5 * k * show, 0.95);
      });
      this.label(ctx, c.name, x, hyperY + 36 * k, k, show * 0.85, span / 2 - 12 * k);
      this.opens(x, hyperY, 26 * k, hyperId(c.pair[0], c.pair[1]));
    }
    const show = Math.max(0, Math.min(1, (g - 0.75) / 0.25));
    if (e.final) {
      this.halo(ctx, cx, crownY, 70 * k * show, GOLD, 0.3 + 0.08 * Math.sin(this.time * 1.5));
      this.node(ctx, cx, crownY, 26 * k * show, GOLD, show, () => finalGlyph(ctx, e.final!.kind, cx, crownY, 13 * k * show, 0.95, e.final!.main));
      this.label(ctx, e.final.name.toUpperCase(), cx, crownY - 42 * k, k, show, a.w, 15);
      this.opens(cx, crownY, 32 * k, finalId(e.final.kind));
    } else this.emptyNode(ctx, cx, crownY, 22 * k, show);
    ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
    spacing(ctx, 2 * k);
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(WHITE, 0.3);
    ctx.fillText(`${e.level} reorganization${e.level === 1 ? '' : 's'}  ·  ${minutes(e.seconds)}`, cx, ground + 20 * k);
    ctx.textAlign = 'left';
  }

  // ----- Mutations -----

  private drawGenes(ctx: CanvasRenderingContext2D, page: Box, k: number): void {
    const x0 = page.x + 40 * k;
    const w = page.w - 80 * k;
    const plain = [...HYPERS.entries()].filter(([, h]) => !h.ability).map(([key, h]) => ({ pair: key.split('+') as [MutationKind, MutationKind], name: h.name }));
    interface Row {
      title: string;
      ids: FindId[];
      gap: number;
      r: number;
      name: (i: number) => string;
      draw: (i: number, x: number, y: number, q: number) => void;
    }
    const pairGlyphs = (a: MutationKind, b: MutationKind, x: number, y: number, q: number, off: number, r: number): void => {
      glyph(ctx, a, x - off * q, y, r * q, 0.95);
      glyph(ctx, b, x + off * q, y, r * q, 0.95);
    };
    // Final hybrids last (owner).
    const rows: Row[] = [
      { title: 'SINGLE MUTATIONS', ids: KINDS.map(kindId), gap: 86, r: 15, name: (i) => cap(KINDS[i]!), draw: (i, x, y, q) => {
        const kind = KINDS[i]!;
        this.node(ctx, x, y, 15 * q, colourOf(kind), 1, () => this.model(ctx, kindId(kind), x, y, 11 * q) || glyph(ctx, kind, x, y, 8.5 * q, 0.95, kind === 'plague' ? SPECIAL : undefined));
      } },
      { title: 'HYPER-MUTATIONS', ids: HYPER_PAIRS.map(([a, b]) => hyperId(a, b)), gap: 86, r: 17, name: (i) => HYPER_PAIRS[i]![2].name, draw: (i, x, y, q) => {
        const [a, b] = HYPER_PAIRS[i]!;
        this.node(ctx, x, y, 17 * q, TEAL, 1, () => this.model(ctx, hyperId(a, b), x, y, 12 * q) || pairGlyphs(a, b, x, y, q, 6, 5.5));
      } },
      { title: 'SUPPORT PAIRS (THEIR EFFECTS ADD UP)', ids: plain.map((p) => hyperId(...p.pair)), gap: 86, r: 13, name: (i) => plain[i]!.name, draw: (i, x, y, q) => {
        const [a, b] = plain[i]!.pair;
        this.node(ctx, x, y, 13 * q, WHITE, 0.6, () => this.model(ctx, hyperId(a, b), x, y, 10 * q) || pairGlyphs(a, b, x, y, q, 5, 4.5));
      } },
      { title: 'FINAL HYBRIDS', ids: FINAL_ORDER.map(finalId), gap: 96, r: 18, name: (i) => FINALS[FINAL_ORDER[i]!].name, draw: (i, x, y, q) => {
        const kind = FINAL_ORDER[i]!;
        this.node(ctx, x, y, 18 * q, GOLD, 1, () => finalGlyph(ctx, kind, x, y, 10 * q, 0.95, 'spikes'));
      } },
    ];
    // Shrink everything together until the whole page fits.
    const TITLE = 34;
    const LINE = 62;
    const AFTER = 6;
    const per = (r: Row, q: number): number => Math.max(1, Math.floor(w / (r.gap * q)));
    const height = (q: number): number => rows.reduce((sum, r) => sum + (TITLE + Math.ceil(r.ids.length / per(r, q)) * LINE + AFTER) * q, 0);
    let q = k;
    const room = page.h - 20 * k;
    while (q > 0.25 && height(q) > room) q *= 0.95;
    let y = page.y + 10 * q;
    for (const row of rows) {
      ctx.font = `300 ${Math.round(11 * q + 2)}px ${FONT}`;
      spacing(ctx, 5 * q);
      ctx.fillStyle = rgba(WHITE, 0.35);
      ctx.textAlign = 'left';
      fitText(ctx, `${row.title}  ${row.ids.filter((id) => this.found.has(id)).length} / ${row.ids.length}`, x0, y, w);
      y += TITLE * q;
      const n = per(row, q);
      const gap = row.gap * q;
      row.ids.forEach((id, i) => {
        const x = x0 + gap / 2 + (i % n) * gap;
        const cy = y + Math.floor(i / n) * LINE * q;
        if (!this.found.has(id)) {
          this.emptyNode(ctx, x, cy, row.r * q, 1);
          return;
        }
        row.draw(i, x, cy, q);
        this.label(ctx, row.name(i), x, cy + (row.r + 13) * q, q, 0.7, gap - 8 * q);
        this.opens(x, cy, (row.r + 6) * q, id);
      });
      y += (Math.ceil(row.ids.length / n) * LINE + AFTER) * q;
    }
  }

  /** A mutation's real model (owner 2026-12-08), when the game can draw one; false for the glyph instead. */
  private model(ctx: CanvasRenderingContext2D, id: FindId, x: number, y: number, r: number): boolean {
    ctx.save();
    const ok = this.portrait(ctx, id, x, y, r, this.time);
    ctx.restore();
    return ok;
  }

  /** A node that opens its mutation's card on a click. */
  private opens(x: number, y: number, r: number, id: FindId): void {
    this.spots.push({ x, y, r, click: () => this.card.show(id, true) });
  }

  // ----- Pieces -----

  private node(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Rgb, a: number, inside: () => void): void {
    if (r <= 0.5) return;
    const hot = this.hot && Math.hypot(this.hot.x - x, this.hot.y - y) < 1 ? this.hotGlow : 0;
    this.halo(ctx, x, y, r * (2.2 + 0.8 * hot), c, (0.18 + 0.25 * hot) * a);
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const t = (i / 30) * Math.PI * 2;
      const rr = r * (1 + 0.05 * Math.sin(t * 3 + this.time * 1.6 + x) + 0.08 * hot);
      if (i === 0) ctx.moveTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr);
      else ctx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = rgba([8, 24, 30], 0.92 * a);
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.strokeStyle = rgba(c, (0.6 + 0.4 * hot) * a);
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha *= a;
    inside();
    ctx.restore();
  }

  private emptyNode(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
    if (a <= 0.01) return;
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = rgba(WHITE, 0.18 * a);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private seed(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    this.halo(ctx, x, y, r * 5, TEAL, 0.2 + 0.08 * Math.sin(this.time * 1.4));
    this.node(ctx, x, y, r, TEAL, 0.8, () => undefined);
  }

  private halo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Rgb, a: number): void {
    if (r <= 1 || a <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, a));
    g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** A name centred under a node, in smaller type if it would be wider than `max`. */
  private label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, k: number, a: number, max: number, size = 12): void {
    if (a <= 0.01) return;
    ctx.font = `300 ${Math.round(size * k + 2)}px ${FONT}`;
    spacing(ctx, k);
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(WHITE, a);
    fitText(ctx, text, x, y, max);
    ctx.textAlign = 'left';
  }
}

/** Draw text, shrinking the type until it is no wider than `max`. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number): void {
  const width = ctx.measureText(text).width;
  if (width <= max) {
    ctx.fillText(text, x, y);
    return;
  }
  const font = ctx.font;
  const gaps = ctx.letterSpacing;
  ctx.letterSpacing = '0px';
  const plain = ctx.measureText(text).width;
  if (plain > max) ctx.font = font.replace(/(\d+(\.\d+)?)px/, (_, size: string) => `${Math.floor((Number(size) * max * 10) / plain) / 10}px`);
  ctx.fillText(text, x, y);
  ctx.font = font;
  ctx.letterSpacing = gaps;
}

function minutes(s: number): string {
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min` : `${Math.round(s)} s`;
}

function dateOf(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}


function spacing(ctx: CanvasRenderingContext2D, px: number): void {
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px.toFixed(1)}px`;
}
