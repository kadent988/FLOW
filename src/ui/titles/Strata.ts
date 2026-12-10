/**
 * Title look "Strata": the six stage columns, refined. The column under the cursor opens wider and wakes
 * into colour while the others narrow and stay grey; deep gradients, big numerals, a light sweep over FLOW.
 */
import type { Box } from '../MenuLayout.js';
import { drawStageArt } from '../StageArt.js';
import { drawCover } from './CoverArt.js';
import { STAGE_COLOURS, cornerLayout, corners, ease, grain, isOpen, label, rgba, stageName, vignette, wordmark, FONT_WIDE, type TitleDesign, type TitleLayout, type TitleState } from './TitleKit.js';

/** Cyanotype blues for the column tops: an ink edge and a pale wash (CyanTone's INK, lightened). */
const CYAN_EDGE: [number, number, number] = [96, 132, 186];
const CYAN_WASH: [number, number, number] = [120, 152, 198];

export class Strata implements TitleDesign {
  name = 'Strata';
  private weights = [1, 1, 1, 1, 1, 1];

  layout(w: number, h: number, k: number, hasQuit = true): TitleLayout {
    const total = this.weights.reduce((a, b) => a + b, 0);
    let x = 0;
    const stages: Box[] = this.weights.map((wt) => {
      const b = { x, y: 0, w: (w * wt) / total, h };
      x += b.w;
      return b;
    });
    return { stages, ...cornerLayout(w, h, k, hasQuit) };
  }

  draw(s: TitleState): void {
    const { ctx, w, h, k, time, dt } = s;
    for (let i = 0; i < 6; i++) this.weights[i] = ease(this.weights[i]!, s.hovered === i ? 2.3 : 1, 7, dt);
    const lay = this.layout(w, h, k, s.hasQuit);
    ctx.fillStyle = '#04060a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const b = lay.stages[i]!;
      const hv = s.hover(`stage${i}`);
      const open = isOpen(s, i);
      const c = STAGE_COLOURS[i]!;
      // The picture, drifting slightly with the cursor (parallax), grey until woken.
      const art = { x: b.x - 20 * k + s.leanX * -10 * k, y: -20 * k + s.leanY * -8 * k, w: b.w + 40 * k, h: h + 40 * k };
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
      // The stage's cover (owner 2026-12-07), or the drawn art until it has loaded.
      // Every stage is monotone until hovered, then a playable one wakes into colour (owner 2026-12-08).
      if (!drawCover(ctx, i, art, b, open ? hv : 0, (w * 2.3) / 7.3 + 40 * k, 0)) drawStageArt(ctx, i, art, time, open ? hv : 0);
      if (!open) {
        ctx.fillStyle = 'rgba(4,6,10,0.45)';
        ctx.fillRect(b.x, 0, b.w, h);
      }
      // Depth: dark at the foot, a little at the head; more veil when asleep.
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(2,3,6,0.55)');
      g.addColorStop(0.35, `rgba(2,3,6,${(0.5 * (1 - hv)).toFixed(3)})`);
      g.addColorStop(0.7, `rgba(2,3,6,${(0.35 + 0.25 * (1 - hv)).toFixed(3)})`);
      g.addColorStop(1, 'rgba(2,3,6,0.92)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, 0, b.w, h);
      // The top of a woken column in the Cyanotype style (owner 2026-12-08): a Prussian-blue ink edge and a
      // pale blue wash, instead of the stage's bright glow.
      if (hv > 0.01) {
        ctx.fillStyle = rgba(CYAN_EDGE, 0.85 * hv);
        ctx.fillRect(b.x, 0, b.w, Math.max(1, 2 * k));
        const lg = ctx.createLinearGradient(0, 0, 0, 220 * k);
        lg.addColorStop(0, rgba(CYAN_WASH, 0.16 * hv));
        lg.addColorStop(1, rgba(CYAN_WASH, 0));
        ctx.fillStyle = lg;
        ctx.fillRect(b.x, 0, b.w, 220 * k);
      }
      // Numeral, name, line.
      const cx = b.x + 34 * k;
      const fy = h - 150 * k;
      label(ctx, `0${i + 1}`, cx, fy - 58 * k, 54 * k, [255, 255, 255], 0.08 + 0.25 * hv, { weight: 200, font: FONT_WIDE, track: 2 * k });
      const shiver = !open ? Math.sin(s.flash(`stage${i}`) * 40) * 4 * k * s.flash(`stage${i}`) : 0;
      // The name shrinks to fit a narrow column (CIVILIZATION).
      const name = stageName(s, i);
      const per = (b.w - 40 * k) / name.length;
      const track = Math.min(5 * k, per * 0.22);
      const size = Math.min(18 * k + 2 * k * hv, (per - track) / 0.6);
      label(ctx, name, cx + shiver, fy, size, [255, 255, 255], open ? 0.55 + 0.45 * hv : 0.3 + 0.1 * hv, { track, font: FONT_WIDE, weight: 300 });
      if (!open && hv > 0.02) label(ctx, 'NOT YET', cx, fy + 30 * k, 11 * k + 2, [255, 255, 255], 0.4 * hv, { track: 4 * k });
      ctx.fillStyle = rgba(open ? c.accent : [255, 255, 255], open ? 0.3 + 0.6 * hv : 0.12);
      ctx.fillRect(cx, fy + 52 * k, (16 + 60 * hv) * k, Math.max(1, 1.5 * k));
      ctx.restore();
    }
    // Hairlines between columns.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 1; i < 6; i++) ctx.fillRect(Math.round(lay.stages[i]!.x), 0, 1, h);
    vignette(ctx, w, h, 0.45, 0.45);
    wordmark(ctx, 'FLOW', w / 2, 64 * k, time, { size: 36 * k, weight: 200, track: 30 * k, sweep: true, alpha: s.quiet ? 0.35 : 0.95, glowColour: [0, 0, 0], glowBlur: 30 * k });
    corners(s, lay);
    grain(ctx, w, h, time, 0.06);
  }
}
