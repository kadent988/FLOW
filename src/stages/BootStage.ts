import type { Stage } from './Stage.js';

/**
 * Phase 0 placeholder scene. It only proves the canvas, the loop, and the audio layer work.
 * It is not part of the game and will be replaced by the Phase 1 handling prototype.
 */
export class BootStage implements Stage {
  private time = 0;
  audioReady = false;
  /** Seconds since the last test sound, used for a brief visual pulse. */
  private sincePing = Infinity;

  ping(): void {
    this.sincePing = 0;
  }

  resize(_width: number, _height: number): void {
    // Nothing cached by size yet.
  }

  update(dt: number): void {
    this.time += dt;
    this.sincePing += dt;
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const cx = width / 2;
    const cy = height / 2;
    const base = Math.min(width, height);

    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, width, height);

    // Slow breathing glow.
    const breath = 0.5 + 0.5 * Math.sin(this.time * 1.2);
    const radius = base * (0.16 + 0.03 * breath);
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 2.4);
    glow.addColorStop(0, 'rgba(120, 220, 200, 0.55)');
    glow.addColorStop(0.5, 'rgba(60, 120, 180, 0.18)');
    glow.addColorStop(1, 'rgba(5, 7, 13, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Ring that expands when the test sound plays.
    if (this.sincePing < 1) {
      const t = this.sincePing;
      ctx.strokeStyle = `rgba(200, 255, 240, ${1 - t})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + t * base * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(220, 245, 240, 0.9)';
    ctx.font = `${Math.round(base * 0.07)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FLOW', cx, cy);

    ctx.font = `${Math.round(Math.max(14, base * 0.022))}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(220, 245, 240, 0.55)';
    ctx.fillText(
      this.audioReady ? 'Phase 0 · click to play the test sound again' : 'Phase 0 · click to enable audio and play a test sound',
      cx,
      cy + base * 0.14,
    );
  }
}
