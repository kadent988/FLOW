/**
 * The opening's "hold the left button" sign (owner 2026-12-04, log entry 110; no text): a small mouse whose
 * left button glows and goes down, with a ring that fills while it stays down. On its own it shows the
 * gesture over and over; while you really hold, the ring is your own hold.
 */
export const HOLD_PROMPT = {
  /** Seconds of one showing: press, hold while the ring fills, let go, rest. */
  period: 2.2,
  press: 0.15,
  fill: 1.2,
  release: 0.4,
  /** Seconds to fade in and out. */
  fade: 0.5,
};

/** The gesture at time t: how far the button is down and the ring is full (0..1), and how strongly the ring shows. Pure. */
export function holdGesture(t: number): { down: number; ring: number; glow: number } {
  const p = HOLD_PROMPT;
  const at = ((t % p.period) + p.period) % p.period;
  const held = at - p.press;
  const after = held - p.fill;
  return {
    down: Math.max(0, after > 0 ? 1 - after / (p.release * 0.5) : Math.min(1, at / p.press)),
    ring: Math.min(1, Math.max(0, held / p.fill)),
    glow: after > 0 ? Math.max(0, 1 - after / p.release) : 1,
  };
}

export class HoldPrompt {
  private t = 0;
  private shown = 0;

  /** `on`: the opening waits for the hold. */
  update(dt: number, on: boolean): void {
    this.shown = Math.min(1, Math.max(0, this.shown + (on ? dt : -dt) / HOLD_PROMPT.fade));
    this.t = this.shown > 0 ? this.t + dt : 0;
  }

  /** Beside the cell at (x, y) with radius r on screen; `u` is the size of a screen unit. `charge`: how far the player's own hold is. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, height: number, holding: boolean, charge: number): void {
    if (this.shown <= 0) return;
    const g = holding ? { down: 1, ring: charge, glow: 1 } : holdGesture(this.t);
    const R = 52 * u;
    const gap = r + R + 75 * u;
    // Under the cell, or over it near the bottom of the screen.
    const cy = y + gap + R + 12 * u > height ? y - gap : y + gap;
    const w = 20 * u; // half the mouse's width
    const h = 29 * u;
    const split = -h * 0.12;
    ctx.save();
    ctx.translate(x, cy);
    ctx.globalAlpha = this.shown;
    const back = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.5);
    back.addColorStop(0, 'rgba(4, 8, 20, 0.75)');
    back.addColorStop(0.6, 'rgba(4, 8, 20, 0.55)');
    back.addColorStop(1, 'rgba(4, 8, 20, 0)');
    ctx.fillStyle = back;
    ctx.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // The ring: a faint track, filled by the hold.
    ctx.lineWidth = 5 * u;
    ctx.strokeStyle = 'rgba(200, 225, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
    if (g.ring > 0.005 && g.glow > 0) {
      ctx.strokeStyle = `rgba(150, 210, 255, ${g.glow.toFixed(3)})`;
      ctx.shadowColor = 'rgba(110, 180, 255, 0.9)';
      ctx.shadowBlur = 12 * u;
      ctx.beginPath();
      ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.ring);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // The mouse sinks a little as the button goes down.
    const k = 1 - 0.06 * g.down;
    ctx.scale(k, k);
    const shell = (): void => {
      ctx.beginPath();
      ctx.roundRect(-w, -h, w * 2, h * 2, w);
    };
    shell();
    ctx.fillStyle = 'rgba(225, 238, 255, 0.10)';
    ctx.fill();
    ctx.save();
    shell();
    ctx.clip();
    ctx.fillStyle = `rgba(140, 205, 255, ${(0.22 + 0.78 * g.down).toFixed(3)})`;
    ctx.fillRect(-w, -h, w, h + split);
    ctx.restore();
    ctx.strokeStyle = 'rgba(238, 246, 255, 0.95)';
    ctx.lineWidth = 3 * u;
    shell();
    ctx.moveTo(-w, split);
    ctx.lineTo(w, split);
    ctx.moveTo(0, -h);
    ctx.lineTo(0, split);
    ctx.stroke();
    ctx.restore();
  }
}
