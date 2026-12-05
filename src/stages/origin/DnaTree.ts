/**
 * The DNA tree on screen (entry 115, owner 2026-12-04: "I wouldn't hate icons if it comes down to
 * that"). A small, faint tree of icons in the bottom-left corner: four leaves at the bottom, the two
 * complexes above them, the final hybrid on top, joined by lines. A link that will bond at the next
 * reorganize pulses. It is faint most of the time and brightens for a few seconds when the DNA
 * changes and while you hold to reorganize. Hidden until the first leaf is written.
 *
 * Each kind has its own glyph, so it reads without colour (toxic ones are also reddish):
 * spikes starburst, shell ridged dome, glow rays, cleanser plus, tendrils waves, plague dot cluster,
 * parasite crescent, frenzy zigzag. Layout and look are proposals.
 */
import { finalReady, pairReady, type DNATree, type MutationKind } from './Mutations.js';

const HEALTHY: [number, number, number] = [215, 245, 240];
const TOXIC: [number, number, number] = [255, 140, 120];
const GOLD: [number, number, number] = [255, 220, 140];

const rgba = (c: [number, number, number], a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export class DnaTreeView {
  /** 0 faint .. 1 bright. */
  private bright = 0;
  private hold = 0;
  private time = 0;
  private sig = '';

  update(dt: number, dna: DNATree, holding: boolean): void {
    this.time += dt;
    const sig = `${dna.leaves.join(',')}|${dna.complexes.map((c) => c?.name ?? '').join(',')}|${dna.final?.name ?? ''}`;
    if (sig !== this.sig) {
      if (this.sig !== '' || dna.leaves.length > 0) this.hold = 4;
      this.sig = sig;
    }
    this.hold = Math.max(0, this.hold - dt);
    const want = this.hold > 0 || holding ? 1 : 0;
    this.bright += (want - this.bright) * Math.min(1, dt * (want > this.bright ? 6 : 1.5));
  }

  draw(ctx: CanvasRenderingContext2D, height: number, scale: number, dna: DNATree): void {
    if (dna.leaves.length === 0) return;
    const a = 0.3 + 0.65 * this.bright;
    const s = scale * (1 + 0.15 * this.bright);
    const gap = 30 * s;
    const x0 = 30 * scale;
    const y0 = height - 30 * scale;
    const leaf = (i: number): [number, number] => [x0 + i * gap, y0];
    const pair = (i: number): [number, number] => [x0 + (2 * i + 0.5) * gap, y0 - 34 * s];
    const top: [number, number] = [x0 + 1.5 * gap, y0 - 68 * s];
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Links: leaf to complex, complex to the final hybrid. A pending bond pulses gold.
    const link = (p: [number, number], q: [number, number], on: boolean, pending: boolean): void => {
      ctx.strokeStyle = pending ? rgba(GOLD, a * (0.4 + 0.6 * pulse)) : rgba(HEALTHY, a * (on ? 0.6 : 0.18));
      ctx.lineWidth = (pending ? 2.2 : 1.3) * s;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1] - 9 * s);
      ctx.lineTo(q[0], q[1] + 9 * s);
      ctx.stroke();
    };
    for (let i = 0; i < 2; i++) {
      const ready = pairReady(dna, i);
      for (let j = 0; j < 2; j++) link(leaf(2 * i + j), pair(i), !!dna.complexes[i], ready);
      link(pair(i), top, !!dna.final, finalReady(dna));
    }
    for (let i = 0; i < 4; i++) {
      const k = dna.leaves[i];
      const [x, y] = leaf(i);
      if (k) glyph(ctx, k, x, y, 7.5 * s, a);
      else emptySlot(ctx, x, y, 7 * s, a);
    }
    for (let i = 0; i < 2; i++) {
      const c = dna.complexes[i];
      const [x, y] = pair(i);
      if (!c || !c.pair) {
        emptySlot(ctx, x, y, 8 * s, a);
        continue;
      }
      ring(ctx, x, y, 10.5 * s, c.toxic ? TOXIC : HEALTHY, a, 1.4 * s);
      glyph(ctx, c.pair[0], x - 4.2 * s, y, 4.6 * s, a);
      glyph(ctx, c.pair[1], x + 4.2 * s, y, 4.6 * s, a);
    }
    if (dna.final) {
      ring(ctx, top[0], top[1], 12 * s, GOLD, a, 1.6 * s);
      ring(ctx, top[0], top[1], 15.5 * s, GOLD, a * 0.6, 1 * s);
      ctx.fillStyle = rgba(GOLD, a);
      ctx.beginPath();
      ctx.arc(top[0], top[1], 4 * s, 0, Math.PI * 2);
      ctx.fill();
    } else emptySlot(ctx, top[0], top[1], 10 * s, a);
    ctx.restore();
  }
}

function emptySlot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  ctx.setLineDash([2 * r * 0.25, 2 * r * 0.3]);
  ring(ctx, x, y, r, HEALTHY, a * 0.35, Math.max(1, r * 0.13));
  ctx.setLineDash([]);
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: [number, number, number], a: number, w: number): void {
  ctx.strokeStyle = rgba(c, a);
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** One kind's icon, about 2r across. */
export function glyph(ctx: CanvasRenderingContext2D, kind: MutationKind, x: number, y: number, r: number, a: number): void {
  const toxic = kind === 'plague' || kind === 'parasite' || kind === 'frenzy' || kind === 'bloat' || kind === 'contagion';
  const c = toxic ? TOXIC : HEALTHY;
  ctx.strokeStyle = rgba(c, a);
  ctx.fillStyle = rgba(c, a);
  ctx.lineWidth = Math.max(1, r * 0.22);
  ctx.beginPath();
  switch (kind) {
    case 'spikes':
    case 'flagella':
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * Math.PI * 2;
        const inner = i % 2 ? 0.25 : 0.35;
        ctx.moveTo(x + Math.cos(t) * r * inner, y + Math.sin(t) * r * inner);
        ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
      }
      ctx.stroke();
      break;
    case 'shell':
    case 'camouflage':
      ctx.arc(x, y + r * 0.35, r * 0.9, Math.PI, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      for (const f of [-0.45, 0, 0.45]) {
        ctx.moveTo(x + f * r, y + r * 0.35);
        ctx.lineTo(x + f * r * 0.6, y - r * 0.4);
      }
      ctx.stroke();
      break;
    case 'glow':
    case 'magnet':
      ctx.arc(x, y, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const t = (i / 6) * Math.PI * 2 + 0.26;
        ctx.moveTo(x + Math.cos(t) * r * 0.6, y + Math.sin(t) * r * 0.6);
        ctx.lineTo(x + Math.cos(t) * r * 0.95, y + Math.sin(t) * r * 0.95);
      }
      ctx.stroke();
      break;
    case 'cleanser':
      ctx.lineWidth = Math.max(1.2, r * 0.38);
      ctx.moveTo(x - r * 0.75, y);
      ctx.lineTo(x + r * 0.75, y);
      ctx.moveTo(x, y - r * 0.75);
      ctx.lineTo(x, y + r * 0.75);
      ctx.stroke();
      break;
    case 'tendrils':
    case 'leech':
      for (const dy of [-0.45, 0, 0.45]) {
        ctx.moveTo(x - r * 0.85, y + dy * r);
        ctx.quadraticCurveTo(x - r * 0.42, y + (dy - 0.3) * r, x, y + dy * r);
        ctx.quadraticCurveTo(x + r * 0.42, y + (dy + 0.3) * r, x + r * 0.85, y + dy * r);
      }
      ctx.stroke();
      break;
    case 'plague':
    case 'spores':
    case 'contagion':
      for (const [dx, dy, rr] of [[-0.4, 0.3, 0.3], [0.4, 0.3, 0.3], [0, -0.38, 0.3], [0, 0.15, 0.18]] as const) {
        ctx.moveTo(x + dx * r + rr * r, y + dy * r);
        ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
      }
      ctx.fill();
      break;
    case 'parasite':
      ctx.arc(x, y, r * 0.85, Math.PI * 0.25, Math.PI * 1.75);
      ctx.arc(x + r * 0.4, y, r * 0.6, Math.PI * 1.6, Math.PI * 0.4, true);
      ctx.closePath();
      ctx.fill();
      break;
    case 'frenzy':
    case 'bloat':
      ctx.moveTo(x - r * 0.85, y + r * 0.4);
      ctx.lineTo(x - r * 0.4, y - r * 0.5);
      ctx.lineTo(x, y + r * 0.4);
      ctx.lineTo(x + r * 0.4, y - r * 0.5);
      ctx.lineTo(x + r * 0.85, y + r * 0.4);
      ctx.stroke();
      break;
  }
}
