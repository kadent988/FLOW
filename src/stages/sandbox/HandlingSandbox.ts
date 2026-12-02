import type { Form } from '../../core/expression/Form.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import { Trail, type TrailMode } from '../../core/trails/Trail.js';
import type { Stage } from '../Stage.js';
import { CellForm } from './forms/CellForm.js';
import { FishForm } from './forms/FishForm.js';
import { StarForm } from './forms/StarForm.js';

const TRAIL_MODES: TrailMode[] = ['fade', 'persist', 'off'];

/**
 * Phase 1 test bed. One shared HandlingModel drives interchangeable placeholder forms, so the
 * feel can be tuned once and checked against very different visuals.
 *
 * Keys: 1/2/3 switch form, T cycles trail mode, C clears the permanent trail, M toggles the
 * pointer marker.
 */
export class HandlingSandbox implements Stage {
  readonly handling: HandlingModel;
  private forms: Form[] = [new CellForm(), new FishForm(), new StarForm()];
  private formIndex = 0;
  private trail: Trail;
  private showMarker = true;
  private width: number;
  private height: number;

  constructor(
    private input: MouseInput,
    width: number,
    height: number,
    params: HandlingParams,
  ) {
    this.width = width;
    this.height = height;
    this.handling = new HandlingModel(input.x, input.y, params);
    this.handling.scale = this.screenScale();
    this.trail = new Trail(width, height);
    this.currentForm().reset(this.handling.state);
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  /** Lines describing the keys, for the tuning panel. */
  static readonly help: string[] = [
    '<b>1 / 2 / 3</b> cell · fish · star',
    '<b>T</b> trail: fade · permanent · off',
    '<b>C</b> clear permanent trail',
    '<b>M</b> pointer marker · <b>H</b> hide panel',
  ];

  get formName(): string {
    return this.currentForm().name;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.handling.scale = this.screenScale();
    this.trail.resize(width, height);
  }

  update(dt: number): void {
    const form = this.currentForm();
    this.handling.update(dt, this.input.x, this.input.y);
    const state = this.handling.state;
    form.update(state, dt, this.handling.scale);
    this.trail.push(state.x, state.y, form.trailWidth(this.handling.scale), form.trailRgb);
    this.trail.update(dt);
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, width, height);

    this.trail.render(ctx);

    const scale = this.handling.scale;
    if (this.showMarker) {
      ctx.strokeStyle = 'rgba(220, 245, 240, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.input.x, this.input.y, 7 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.currentForm().draw(ctx, this.handling.state, scale);
  }

  private screenScale(): number {
    return Math.min(this.width, this.height) / 1000;
  }

  private currentForm(): Form {
    return this.forms[this.formIndex] ?? (this.forms[0] as Form);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key.toLowerCase()) {
      case '1':
      case '2':
      case '3': {
        this.formIndex = Number(e.key) - 1;
        this.currentForm().reset(this.handling.state);
        break;
      }
      case 't': {
        const next = TRAIL_MODES[(TRAIL_MODES.indexOf(this.trail.mode) + 1) % TRAIL_MODES.length];
        if (next) this.trail.setMode(next);
        break;
      }
      case 'c':
        this.trail.clear();
        break;
      case 'm':
        this.showMarker = !this.showMarker;
        break;
    }
  }
}
