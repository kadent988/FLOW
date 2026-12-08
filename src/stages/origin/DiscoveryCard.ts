/**
 * The first-find card (owner 2026-12-07): the game stops, a card shows the mutation's model under a round
 * lens and says what it does, and a click goes on. The click must be a fresh one, so a button already held
 * never dismisses it. Look is a proposal.
 */
import { describeFind, DNA_FIND, isToxicFind, type FindId } from './Discovery.js';
import { finalGlyph, glyph } from './DnaTree.js';

const FONT = '"Segoe UI Light", "Segoe UI", system-ui, sans-serif';
type Rgb = [number, number, number];
const TEAL: Rgb = [110, 230, 215];
const GOLD: Rgb = [255, 215, 140];
const TOXIC: Rgb = [255, 140, 120];
const WHITE: Rgb = [235, 250, 248];
const rgba = (c: Rgb, a: number): string => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

/** Draws the found thing's body, centred at (x, y), about `r` in radius, `age` seconds into the card; false if it cannot. */
export type Portrait = (ctx: CanvasRenderingContext2D, id: FindId, x: number, y: number, r: number, age: number) => boolean;

/** Seconds before a click counts. */
const SETTLE = 0.6;

export class DiscoveryCard {
  private id: FindId | null = null;
  private age = 0;
  private released = false;
  /** Opened again from the menu, not a first find. */
  private again = false;

  get open(): boolean {
    return this.id !== null;
  }

  show(id: FindId, again = false): void {
    this.id = id;
    this.again = again;
    this.age = 0;
    this.released = false;
  }

  close(): void {
    this.id = null;
  }

  /** Call while open, with the left button's state. */
  update(dt: number, down: boolean): void {
    if (!this.id) return;
    this.age += dt;
    if (this.age < SETTLE) return;
    if (!down) this.released = true;
    else if (this.released) this.id = null;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, portrait: Portrait): void {
    if (!this.id) return;
    const info = describeFind(this.id);
    const accent = info.final ? GOLD : isToxicFind(this.id) ? TOXIC : TEAL;
    const a = Math.min(1, this.age / 0.35);
    const ease = 1 - (1 - a) ** 3;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(2, 7, 11, 0.7)';
    ctx.fillRect(0, 0, w, h);

    // Sized for a 480-wide card, then shrunk to fit a small window.
    const base = Math.max(0.85, scale);
    ctx.font = `300 16px ${FONT}`;
    const cw = 480;
    const lines = wrap(ctx, info.text, cw - 80);
    const ch = 392 + lines.length * 24;
    const k = Math.min(base, (w - 24) / cw, (h - 24) / ch);
    ctx.translate(w / 2, h / 2 + (1 - ease) * 18);
    ctx.scale(k * (0.96 + 0.04 * ease), k * (0.96 + 0.04 * ease));
    const top = -ch / 2;

    const body = ctx.createLinearGradient(0, top, 0, top + ch);
    body.addColorStop(0, 'rgba(14, 36, 44, 0.98)');
    body.addColorStop(1, 'rgba(5, 14, 20, 0.98)');
    ctx.shadowColor = rgba(accent, 0.3);
    ctx.shadowBlur = 40;
    ctx.beginPath();
    ctx.roundRect(-cw / 2, top, cw, ch, 26);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(accent, 0.35);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 11px ${FONT}`;
    ctx.letterSpacing = '4px';
    ctx.fillStyle = rgba(accent, 0.9);
    ctx.fillText(this.again ? info.label.replace('NEW ', '') : info.label, 0, top + 30);
    ctx.letterSpacing = '0px';

    // The lens: a dark round field with the model living in it.
    const ly = top + 154;
    const lr = 102;
    const field = ctx.createRadialGradient(0, ly, 0, 0, ly, lr);
    field.addColorStop(0, rgba(accent, 0.2));
    field.addColorStop(0.55, 'rgba(9, 30, 38, 0.95)');
    field.addColorStop(1, 'rgba(2, 8, 12, 1)');
    ctx.beginPath();
    ctx.arc(0, ly, lr, 0, Math.PI * 2);
    ctx.fillStyle = field;
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 14; i++) {
      // A few motes drifting in the water.
      const t = this.age * (0.12 + (i % 5) * 0.03) + i * 2.4;
      const d = ((i * 37) % 90) + 6;
      ctx.beginPath();
      ctx.arc(Math.cos(t) * d, ly + Math.sin(t * 1.3) * d, 1 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = rgba(WHITE, 0.14);
      ctx.fill();
    }
    if (this.id === DNA_FIND) helix(ctx, 0, ly, 74, this.age, accent);
    else if (!portrait(ctx, this.id, 0, ly + Math.sin(this.age * 1.6) * 3, 46, this.age)) {
      // No model to hand: its sign, large.
      if (info.final) finalGlyph(ctx, info.final, 0, ly, 40, 1, 'spikes');
      else info.kinds.forEach((kind, i) => glyph(ctx, kind, (i - (info.kinds.length - 1) / 2) * 56, ly, info.kinds.length > 1 ? 26 : 40, 1));
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, ly, lr, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(accent, 0.7);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(accent, 0.3);
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * Math.PI * 2 + this.age * 0.08;
      const out = lr + (i % 4 === 0 ? 12 : 8);
      ctx.beginPath();
      ctx.moveTo(Math.cos(t) * (lr + 5), ly + Math.sin(t) * (lr + 5));
      ctx.lineTo(Math.cos(t) * out, ly + Math.sin(t) * out);
      ctx.stroke();
    }

    // Its sign, as the DNA tree and the Lineage page show it.
    if (this.id !== DNA_FIND) {
    const sx = lr * 0.76;
    const sy = ly + lr * 0.7;
    ctx.beginPath();
    ctx.arc(sx, sy, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 24, 30, 1)';
    ctx.fill();
    ctx.strokeStyle = rgba(accent, 0.8);
    ctx.stroke();
    if (info.final) finalGlyph(ctx, info.final, sx, sy, 10, 1, 'spikes');
    else if (info.kinds.length === 2) {
      glyph(ctx, info.kinds[0]!, sx - 7, sy, 6.5, 1);
      glyph(ctx, info.kinds[1]!, sx + 7, sy, 6.5, 1);
    } else glyph(ctx, info.kinds[0]!, sx, sy, 10, 1);
    }

    ctx.fillStyle = rgba(WHITE, 0.98);
    ctx.font = `200 36px ${FONT}`;
    ctx.fillText(info.name, 0, top + 296);
    const rule = ctx.createLinearGradient(-90, 0, 90, 0);
    rule.addColorStop(0, rgba(accent, 0));
    rule.addColorStop(0.5, rgba(accent, 0.7));
    rule.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = rule;
    ctx.fillRect(-90, top + 322, 180, 1);
    ctx.font = `300 16px ${FONT}`;
    ctx.fillStyle = rgba(WHITE, 0.82);
    lines.forEach((l, i) => ctx.fillText(l, 0, top + 346 + i * 24));
    if (this.age >= SETTLE) {
      ctx.font = `400 11px ${FONT}`;
      ctx.letterSpacing = '4px';
      ctx.fillStyle = rgba(accent, 0.6 + 0.3 * Math.sin(this.age * 3));
      ctx.fillText(this.again ? 'CLICK TO CLOSE' : 'CLICK TO CONTINUE', 0, top + ch - 28);
    }
    ctx.restore();
  }
}

/** A turning double helix, its rungs fading in and out with depth. */
function helix(ctx: CanvasRenderingContext2D, x: number, y: number, half: number, age: number, accent: Rgb): void {
  const turns = 1.6;
  const steps = 22;
  const amp = 26;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const py = y - half + u * half * 2;
    const a = u * turns * Math.PI * 2 + age * 1.4;
    const x1 = x + Math.sin(a) * amp;
    const x2 = x - Math.sin(a) * amp;
    const depth = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(a));
    ctx.strokeStyle = rgba(WHITE, 0.25 * depth);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, py);
    ctx.lineTo(x2, py);
    ctx.stroke();
    ctx.fillStyle = rgba(accent, 0.5 + 0.5 * depth);
    ctx.beginPath();
    ctx.arc(x1, py, 2.2 + 1.6 * depth, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(WHITE, 0.3 + 0.6 * (1 - depth));
    ctx.beginPath();
    ctx.arc(x2, py, 2.2 + 1.6 * (1 - depth), 0, Math.PI * 2);
    ctx.fill();
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines;
}
