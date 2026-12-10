/**
 * The first-find card (owner 2026-12-07): the game stops, a card shows the mutation's model under a round
 * lens and says what it does, and a click goes on. The click must be a fresh one, so a button already held
 * never dismisses it. Look is a proposal.
 *
 * Owner 2026-12-08: it also says where the find came from, and MORE (a button; right click in the game, where
 * the mouse may be captured) opens a larger page: a live demo in the lens, a fuller description and its numbers.
 */
import { DEFAULT_ORIGIN } from './OriginConfig.js';
import { describeFind, DNA_FIND, isToxicFind, type FindId } from './Discovery.js';
import { finalGlyph, glyph } from './DnaTree.js';
import { findDetails, findOrigin } from './FindDetails.js';
import { hasDemo, MutationDemo } from './MutationDemo.js';

const FONT = '"Segoe UI Light", "Segoe UI", system-ui, sans-serif';
type Rgb = [number, number, number];
const TEAL: Rgb = [110, 230, 215];
const GOLD: Rgb = [255, 215, 140];
const TOXIC: Rgb = [255, 140, 120];
const WHITE: Rgb = [235, 250, 248];
const rgba = (c: Rgb, a: number): string => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

/** Draws the found thing's body, centred at (x, y), about `r` in radius, `age` seconds into the card; false if it cannot. */
export type Portrait = (ctx: CanvasRenderingContext2D, id: FindId, x: number, y: number, r: number, age: number) => boolean;

/** The live demo in MORE (off for now, owner 2026-12-08). */
const DEMOS = false;

/** Seconds before a click counts. */
const SETTLE = 0.6;

/** A clickable area, in screen pixels. */
type Hit = { x: number; y: number; w: number; h: number; run: () => void };

export class DiscoveryCard {
  private id: FindId | null = null;
  private age = 0;
  private released = false;
  private rightReleased = false;
  /** Opened again from the menu, not a first find. */
  private again = false;
  /** The larger page (MORE). */
  private more = false;
  private demo: MutationDemo | null = null;
  private hits: Hit[] = [];

  get open(): boolean {
    return this.id !== null;
  }

  show(id: FindId, again = false): void {
    this.id = id;
    this.again = again;
    this.age = 0;
    this.released = false;
    this.rightReleased = false;
    this.more = false;
    this.demo = null;
    this.hits = [];
  }

  close(): void {
    this.id = null;
    this.demo = null;
  }

  /** Switch between the card and its larger page. */
  toggleMore(): void {
    if (!this.id || this.id === DNA_FIND) return;
    this.more = !this.more;
    // Live demos are off for now (owner 2026-12-08); MutationDemo stays for later.
    if (DEMOS && this.more && !this.demo && hasDemo(this.id)) this.demo = new MutationDemo(this.id);
  }

  /** Call while open, with the left (and right) button's state: a fresh left click goes on, a fresh right click shows more. */
  update(dt: number, down: boolean, right = false): void {
    if (!this.id) return;
    this.age += dt;
    if (this.more) this.demo?.update(dt);
    if (this.age < SETTLE) return;
    if (!right) this.rightReleased = true;
    else if (this.rightReleased) {
      this.rightReleased = false;
      this.toggleMore();
    }
    if (!down) this.released = true;
    else if (this.released) this.id = null;
  }

  /** A click on the card (where the cursor is free): a button acts; anywhere else closes it. */
  click(x: number, y: number): void {
    const hit = this.hits.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit) hit.run();
    else this.close();
  }

  /** Is the cursor on one of the card's buttons? */
  overButton(x: number, y: number): boolean {
    return this.hits.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, portrait: Portrait): void {
    if (!this.id) return;
    this.hits = [];
    const id = this.id;
    const info = describeFind(id);
    const accent = info.final ? GOLD : isToxicFind(id) ? TOXIC : TEAL;
    const a = Math.min(1, this.age / 0.35);
    const ease = 1 - (1 - a) ** 3;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(2, 7, 11, 0.7)';
    ctx.fillRect(0, 0, w, h);

    const base = Math.max(0.85, scale);
    const origin = id.startsWith('hyper:') ? findOrigin(id) : ''; // owner 2026-12-08: only hyper-mutations show their combination
    const details = this.more ? findDetails(id) : null;
    const cw = this.more ? 600 : 480;
    ctx.font = `300 16px ${FONT}`;
    const lines = this.more ? [] : wrap(ctx, info.text, cw - 80);
    ctx.font = `italic 300 13px ${FONT}`;
    const originLines = origin ? wrap(ctx, origin, cw - 90) : [];
    ctx.font = `300 14px ${FONT}`;
    const aboutLines = details ? wrap(ctx, details.about, cw - 80) : [];
    const statLines = details ? details.stats : [];
    const passive = details && details.passive.length ? `Each copy in your DNA gives every duplicate: ${details.passive.join(', ')}.` : '';
    const passiveLines = passive ? wrap(ctx, passive, cw - 80) : [];
    const levels = details?.levels ?? [];
    ctx.font = `300 13px ${FONT}`;
    // Two columns only when every line fits in one; otherwise one line each, in full.
    const two = statLines.length > 3 && statLines.every((s) => ctx.measureText(`· ${s}`).width <= (cw - 80) / 2 - 8);
    const statRows = two ? Math.ceil(statLines.length / 2) : statLines.length;
    const ch = this.more
      ? 552 + originLines.length * 18 + aboutLines.length * 20 + statRows * 20 + (passiveLines.length ? 14 + passiveLines.length * 19 : 0) + (levels.length ? 40 + levels.length * 30 : 0)
      : 392 + lines.length * 24 + (originLines.length ? 12 + originLines.length * 18 : 0) + (id === DNA_FIND ? 0 : 34);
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
    ctx.fillText(this.again || this.more ? info.label.replace('NEW ', '') : info.label, 0, top + 30);
    ctx.letterSpacing = '0px';

    // The lens: the model living in it, or (more) the live demo.
    const ly = top + (this.more ? 170 : 154);
    const lr = this.more ? 124 : 102;
    this.lens(ctx, ly, lr, accent, () => {
      if (this.more && this.demo) this.demo.draw(ctx, 0, ly, lr, portrait, accent);
      else if (id === DNA_FIND) helix(ctx, 0, ly, 74, this.age, accent);
      else if (!portrait(ctx, id, 0, ly + Math.sin(this.age * 1.6) * 3, 46, this.age)) {
        if (info.final) finalGlyph(ctx, info.final, 0, ly, 40, 1, 'spikes');
        else info.kinds.forEach((kind, i) => glyph(ctx, kind, (i - (info.kinds.length - 1) / 2) * 56, ly, info.kinds.length > 1 ? 26 : 40, 1));
      }
    });
    if (id !== DNA_FIND) this.sign(ctx, info, lr * 0.76, ly + lr * 0.7, accent);

    let y = ly + lr + (this.more ? 50 : 40);
    ctx.fillStyle = rgba(WHITE, 0.98);
    ctx.font = `200 36px ${FONT}`;
    ctx.fillText(info.name, 0, y);
    y += 26;
    const rule = ctx.createLinearGradient(-90, 0, 90, 0);
    rule.addColorStop(0, rgba(accent, 0));
    rule.addColorStop(0.5, rgba(accent, 0.7));
    rule.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = rule;
    ctx.fillRect(-90, y, 180, 1);
    y += 22;
    // Where it came from.
    ctx.font = `italic 300 13px ${FONT}`;
    ctx.fillStyle = rgba(accent, 0.85);
    originLines.forEach((l) => {
      ctx.fillText(l, 0, y);
      y += 18;
    });
    if (originLines.length) y += 12;

    if (!this.more || !details) {
      ctx.font = `300 16px ${FONT}`;
      ctx.fillStyle = rgba(WHITE, 0.82);
      lines.forEach((l) => {
        ctx.fillText(l, 0, y);
        y += 24;
      });
    } else {
      y = this.heading(ctx, 'WHAT IT DOES', y, accent);
      ctx.font = `300 14px ${FONT}`;
      ctx.fillStyle = rgba(WHITE, 0.85);
      aboutLines.forEach((l) => {
        ctx.fillText(l, 0, y);
        y += 20;
      });
      y += 10;
      if (statLines.length) {
        y = this.heading(ctx, 'NUMBERS', y, accent);
        ctx.font = `300 13px ${FONT}`;
        ctx.fillStyle = rgba(WHITE, 0.8);
        const colW = (cw - 80) / 2;
        statLines.forEach((s, i) => {
          const col = two ? i % 2 : 0;
          const row = two ? Math.floor(i / 2) : i;
          ctx.textAlign = two ? 'left' : 'center';
          const x = two ? -cw / 2 + 40 + col * colW : 0;
          ctx.fillText(fit(ctx, `· ${s}`, cw - 60), x, y + row * 20);
        });
        ctx.textAlign = 'center';
        y += statRows * 20 + 6;
      }
      if (levels.length) {
        // Hyper rings (levels): a gold badge with one more ring for each, then what the level adds.
        y = this.heading(ctx, 'RINGS', y + 4, GOLD);
        levels.forEach((text, i) => {
          const bx = -cw / 2 + 62;
          const by = y + 4;
          ctx.beginPath();
          ctx.arc(bx, by, 5, 0, Math.PI * 2);
          ctx.fillStyle = rgba(GOLD, 0.9);
          ctx.fill();
          for (let l = 0; l <= i; l++) {
            ctx.beginPath();
            ctx.arc(bx, by, 8.5 + 3.2 * l, 0, Math.PI * 2);
            ctx.strokeStyle = rgba(GOLD, 0.45 + 0.2 * l);
            ctx.lineWidth = 1.1 + 0.25 * l;
            ctx.stroke();
          }
          ctx.lineWidth = 1;
          ctx.textAlign = 'left';
          ctx.font = `300 14px ${FONT}`;
          ctx.fillStyle = rgba(WHITE, 0.88);
          ctx.fillText(fit(ctx, text, cw - 230), -cw / 2 + 96, by);
          ctx.textAlign = 'right';
          ctx.font = `300 12px ${FONT}`;
          ctx.fillStyle = rgba(GOLD, 0.6);
          ctx.fillText(`${DEFAULT_ORIGIN.hyperLevelKills[i]} kills`, cw / 2 - 44, by);
          ctx.textAlign = 'center';
          y += 30;
        });
        y += 4;
      }
      if (passiveLines.length) {
        y += 8;
        ctx.font = `italic 300 13px ${FONT}`;
        ctx.fillStyle = rgba(WHITE, 0.65);
        passiveLines.forEach((l) => {
          ctx.fillText(l, 0, y);
          y += 19;
        });
      }
    }

    // MORE / BACK, then how to go on.
    if (id !== DNA_FIND) this.button(ctx, this.more ? '‹  BACK' : 'MORE  ›', 0, top + ch - 64, accent, () => this.toggleMore());
    if (this.age >= SETTLE) {
      ctx.font = `400 11px ${FONT}`;
      ctx.letterSpacing = '3px';
      ctx.fillStyle = rgba(accent, 0.6 + 0.3 * Math.sin(this.age * 3));
      const go = this.again ? 'CLICK ELSEWHERE TO CLOSE' : 'CLICK TO CONTINUE';
      ctx.fillText(id === DNA_FIND ? go : this.again ? go : `${go}  ·  RIGHT CLICK: ${this.more ? 'BACK' : 'MORE'}`, 0, top + ch - 26);
      ctx.letterSpacing = '0px';
    }
    ctx.restore();
  }

  /** A round lens with motes, clipped content, a rim and ticks. */
  private lens(ctx: CanvasRenderingContext2D, ly: number, lr: number, accent: Rgb, inside: () => void): void {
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
      const t = this.age * (0.12 + (i % 5) * 0.03) + i * 2.4;
      const d = ((i * 37) % 90) + 6;
      ctx.beginPath();
      ctx.arc(Math.cos(t) * d, ly + Math.sin(t * 1.3) * d, 1 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = rgba(WHITE, 0.14);
      ctx.fill();
    }
    inside();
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
  }

  /** Its sign, as the DNA tree and the Lineage page show it. */
  private sign(ctx: CanvasRenderingContext2D, info: ReturnType<typeof describeFind>, sx: number, sy: number, accent: Rgb): void {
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
    } else if (info.kinds[0]) glyph(ctx, info.kinds[0], sx, sy, 10, 1);
  }

  private heading(ctx: CanvasRenderingContext2D, text: string, y: number, accent: Rgb): number {
    ctx.font = `400 10px ${FONT}`;
    ctx.letterSpacing = '3px';
    ctx.fillStyle = rgba(accent, 0.75);
    ctx.fillText(text, 0, y);
    ctx.letterSpacing = '0px';
    return y + 22;
  }

  /** A pill button centred at (x, y); its screen rectangle is kept for clicks. */
  private button(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, accent: Rgb, run: () => void): void {
    ctx.font = `400 12px ${FONT}`;
    ctx.letterSpacing = '3px';
    const bw = ctx.measureText(text).width + 36;
    const bh = 30;
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, bh / 2);
    ctx.fillStyle = rgba(accent, 0.12);
    ctx.fill();
    ctx.strokeStyle = rgba(accent, 0.6);
    ctx.stroke();
    ctx.fillStyle = rgba(WHITE, 0.95);
    ctx.fillText(text, x, y + 1);
    ctx.letterSpacing = '0px';
    // Into screen pixels (the canvas transform includes the device pixel ratio).
    const m = ctx.getTransform();
    const px = ctx.canvas.width / Math.max(1, ctx.canvas.clientWidth || ctx.canvas.width);
    const p0 = m.transformPoint(new DOMPoint(x - bw / 2, y - bh / 2));
    const p1 = m.transformPoint(new DOMPoint(x + bw / 2, y + bh / 2));
    this.hits.push({ x: p0.x / px, y: p0.y / px, w: (p1.x - p0.x) / px, h: (p1.y - p0.y) / px, run });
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

/** Shortens text with an ellipsis to fit a width. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 4 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t}…`;
}
