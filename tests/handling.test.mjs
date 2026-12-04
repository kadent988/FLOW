// Deterministic tests for the shared handling model. Run with `npm test` (builds first).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HANDLING, HandlingModel as AnyModel } from '../dist/core/handling/HandlingModel.js';
import { MOVEMENT_STYLES, MOVEMENTS } from '../dist/core/handling/Movement.js';
import { FlowMotion } from '../dist/core/handling/FlowMotion.js';
import { GlideCamera } from '../dist/core/camera/GlideCamera.js';
import { FollowCamera } from '../dist/core/camera/FollowCamera.js';
import { MouseInput } from '../dist/core/input/MouseInput.js';

/** The tests above the smooth model's own were written for it and the classic one; `each` runs a test for every movement. */
class HandlingModel extends AnyModel {
  constructor(x, y, params, style = 'smooth') {
    super(x, y, params, style);
  }
}
const each = (name, check) => {
  for (const style of MOVEMENT_STYLES) test(`${style}: ${name}`, () => check((x, y, params) => new AnyModel(x, y, params, style), MOVEMENTS[style]));
};

/** Run the model for `seconds` at a fixed frame rate toward a fixed or scripted target. */
function run(model, seconds, fps, target) {
  const dt = 1 / fps;
  const frames = Math.round(seconds * fps);
  for (let i = 0; i < frames; i++) {
    const t = typeof target === 'function' ? target(i * dt) : target;
    model.update(dt, t.x, t.y);
  }
}

each('settles on a stationary target and stops', (make, movement) => {
  const m = make(0, 0);
  run(m, 6, 60, { x: 600, y: 300 });
  assert.ok(Math.hypot(m.state.x - 600, m.state.y - 300) < 2, 'ends at the target');
  assert.ok(m.state.speed < 5, 'ends at rest');
});

each('never exceeds top speed', (make, movement) => {
  const m = make(0, 0);
  const maxV = movement.params.maxSpeed * m.scale;
  let peak = 0;
  for (let i = 0; i < 600; i++) {
    m.update(1 / 60, i % 120 < 60 ? 5000 : -3000, i % 90 < 45 ? 2000 : -2000);
    peak = Math.max(peak, m.state.speed);
  }
  assert.ok(peak <= maxV * 1.0001, `peak ${peak} within top speed ${maxV}`);
  assert.ok(peak > maxV * 0.5, 'actually reached a high speed in the test');
});

each('does not react instantly: velocity builds up gradually', (make, movement) => {
  const m = make(0, 0);
  m.update(1 / 60, 2000, 0);
  const maxV = movement.params.maxSpeed * m.scale;
  assert.ok(m.state.speed > 0, 'starts moving');
  assert.ok(m.state.speed < maxV * 0.5, 'but not at full speed after one frame');
});

test('fast motion cannot reverse direction instantly (turn limit)', () => {
  const m = new HandlingModel(0, 0);
  run(m, 1, 60, { x: 40000, y: 0 }); // far target: reach high speed heading +x
  assert.ok(m.state.vx > 0 && m.state.speed > 1000, `speed before flip ${m.state.speed}`);
  const heading0 = Math.atan2(m.state.vy, m.state.vx);
  m.update(1 / 60, -40000, 0); // pointer jumps directly behind
  const heading1 = Math.atan2(m.state.vy, m.state.vx);
  const turned = Math.abs(Math.atan2(Math.sin(heading1 - heading0), Math.cos(heading1 - heading0)));
  assert.ok(turned <= m.params.turnRate / 60 + 1e-6, `turned ${turned} rad in one frame`);
  assert.ok(m.state.vx > 0, 'still carrying forward momentum');
});

test('lower turn rate gives a wider arc', () => {
  const sharp = new HandlingModel(0, 0, { turnRate: 12 });
  const wide = new HandlingModel(0, 0, { turnRate: 2 });
  for (const m of [sharp, wide]) {
    run(m, 1.5, 60, { x: 4000, y: 0 });
    run(m, 0.3, 60, { x: 0, y: 4000 }); // sudden right-angle request, checked mid-turn
  }
  // Mid-turn, the sharper-turning flow has swung further toward straight down (+y).
  assert.ok(sharp.state.vy > wide.state.vy, 'higher turn rate turns more');
});

each('frame rate barely changes the result (60 vs 144 vs 30 fps)', (make, movement) => {
  const path = (t) => ({ x: 500 + 300 * Math.cos(t * 2), y: 400 + 200 * Math.sin(t * 3) });
  const end = {};
  for (const fps of [30, 60, 144]) {
    const m = make(500, 400);
    run(m, 3, fps, path);
    end[fps] = { x: m.state.x, y: m.state.y };
  }
  const d60_144 = Math.hypot(end[60].x - end[144].x, end[60].y - end[144].y);
  const d30_144 = Math.hypot(end[30].x - end[144].x, end[30].y - end[144].y);
  assert.ok(d60_144 < 12, `60 vs 144 fps differ by ${d60_144.toFixed(2)} px`);
  assert.ok(d30_144 < 30, `30 vs 144 fps differ by ${d30_144.toFixed(2)} px`);
});

each('same inputs give identical results (deterministic)', (make, movement) => {
  const a = make(10, 10);
  const b = make(10, 10);
  const path = (t) => ({ x: 300 + 200 * Math.sin(t * 4), y: 300 + 100 * Math.cos(t * 5) });
  run(a, 2, 60, path);
  run(b, 2, 60, path);
  assert.equal(a.state.x, b.state.x);
  assert.equal(a.state.y, b.state.y);
});

each('handling scales with screen size (same feel on a bigger screen)', (make, movement) => {
  const small = make(0, 0);
  small.scale = 1;
  const big = make(0, 0);
  big.scale = 2;
  run(small, 2, 60, { x: 500, y: 250 });
  run(big, 2, 60, { x: 1000, y: 500 }); // same target, doubled
  assert.ok(Math.abs(big.state.x - small.state.x * 2) < 0.5);
  assert.ok(Math.abs(big.state.y - small.state.y * 2) < 0.5);
});

each('ignores zero or negative time steps', (make, movement) => {
  const m = make(5, 5);
  m.update(0, 100, 100);
  m.update(-1, 100, 100);
  assert.equal(m.state.x, 5);
  assert.equal(m.state.y, 5);
});

// --- Weight: pinpoint small movements, heavier big ones ---------------------------------

/** Frames until the flow is within 2 px of a target `jump` pixels away and nearly stopped. */
function settleTime(params, jump) {
  const m = new HandlingModel(500, 500, params);
  m.update(1 / 60, 500, 500);
  for (let i = 1; i <= 180; i++) {
    m.update(1 / 60, 500 + jump, 500);
    if (Math.hypot(m.state.x - 500 - jump, m.state.y - 500) < 2 && m.state.speed < 20) return i / 60;
  }
  return Infinity;
}

/** Steady-state distance behind a pointer moving at constant speed. */
function lagBehind(params, pointerSpeed) {
  const m = new HandlingModel(0, 0, params);
  let t = 0;
  for (let i = 0; i < 240; i++) {
    t += 1 / 60;
    m.update(1 / 60, pointerSpeed * t, 0);
  }
  return pointerSpeed * t - m.state.x;
}

test('small slow movements are much tighter with precision', () => {
  const loose = lagBehind({ precision: 0 }, 200);
  const tight = lagBehind({ precision: 0.75 }, 200);
  assert.ok(tight < loose * 0.5, `lag ${tight.toFixed(1)} px vs ${loose.toFixed(1)} px without precision`);
  assert.ok(settleTime({ precision: 0.75 }, 30) < settleTime({ precision: 0 }, 30) * 0.7, 'small jump settles faster');
});

test('big fast movements feel the same regardless of precision (heavy end)', () => {
  const a = lagBehind({ precision: 0, heavyRange: 300 }, 1800);
  const b = lagBehind({ precision: 1, heavyRange: 300 }, 1800);
  assert.ok(Math.abs(a - b) / a < 0.03, `lag ${a.toFixed(0)} vs ${b.toFixed(0)} px`);
});

test('weight is heavy for a big flick, light after settling, and rises quickly but smoothly', () => {
  const m = new HandlingModel(500, 500);
  m.update(1 / 60, 500, 500);
  assert.ok(m.state.weight < 0.05, 'light when idle');
  m.update(1 / 60, 1400, 500); // big flick
  assert.ok(m.state.weight < 0.9, 'no sudden switch');
  for (let i = 0; i < 5; i++) m.update(1 / 60, 1400, 500);
  assert.ok(m.state.weight > 0.95, `heavy within a tenth of a second (${m.state.weight.toFixed(2)})`);
  for (let i = 0; i < 20; i++) m.update(1 / 60, 1400, 500);
  assert.ok(m.state.weight > 0.3, 'still partly heavy shortly after (a landing stays heavy)');
  for (let i = 0; i < 180; i++) m.update(1 / 60, 1400, 500);
  assert.ok(m.state.weight < 0.05, `light again once settled (${m.state.weight.toFixed(2)})`);
});

test('a fast sweep of small distance still counts as heavy (pointer speed matters)', () => {
  const m = new HandlingModel(500, 500);
  for (let i = 0; i < 60; i++) m.update(1 / 60, 500 + 100 * Math.sin(i * 0.9), 500); // ~5000 px/s wiggle
  assert.ok(m.state.weight > 0.5, `weight ${m.state.weight.toFixed(2)}`);
});

/** Peak overshoot (px) past a target `jump` pixels away, and how many clear (>1 px) side changes follow the first approach. */
function overshoot(params, jump) {
  const m = new HandlingModel(0, 0, params);
  m.update(1 / 60, 0, 0);
  let past = 0;
  let crossings = 0;
  let side = -1; // which side of the target it was last clearly on
  for (let i = 0; i < 180; i++) {
    m.update(1 / 60, jump, 0);
    const err = m.state.x - jump;
    past = Math.max(past, err);
    if (Math.abs(err) > 1) {
      // Only count clear (more than 1 px) swings from one side to the other.
      const now = err > 0 ? 1 : -1;
      if (now !== side) crossings++;
      side = now;
    }
  }
  crossings -= 1; // the first approach from the starting side is not an overshoot
  return { past, crossings };
}

test('full precision lands without overshoot on small and medium jumps', () => {
  for (const jump of [20, 40, 100]) {
    // Pinned to the earlier owner-tuned values so this keeps testing the precision behaviour, not the current defaults.
    const { past } = overshoot({ precision: 1, maxSpeed: 2150, acceleration: 16100, arriveRadius: 215, drag: 1.2, turnRate: 30 }, jump);
    assert.ok(past < 1, `jump ${jump}: overshoot ${past.toFixed(2)} px`);
  }
});

test('aggressive settings do not ring around the target (at most one overshoot)', () => {
  // Very low ease distance with very high speed CAN ring; see the dev log. This is the aggressive but sane zone.
  const extreme = { precision: 1, maxSpeed: 3000, arriveRadius: 150, acceleration: 30000, turnRate: 30 };
  for (const jump of [20, 100, 300, 800]) {
    const { crossings } = overshoot(extreme, jump);
    assert.ok(crossings <= 1, `jump ${jump}: ${crossings} crossings`);
  }
});

// --- The smooth model (log entry 111) --------------------------------------------------------

test('no slider setting makes it ring or circle round a still pointer', () => {
  const pick = { maxSpeed: [300, 3000], acceleration: [4000, 60000], arriveRadius: [40, 800], turnRate: [4, 40], precision: [0, 1] };
  const keys = Object.keys(pick);
  for (let mask = 0; mask < 1 << keys.length; mask++) {
    const params = Object.fromEntries(keys.map((k, i) => [k, pick[k][(mask >> i) & 1]]));
    const m = new HandlingModel(0, 0, params);
    run(m, 0.4, 60, { x: 0, y: 900 });
    run(m, 12, 60, { x: 500, y: 0 });
    assert.ok(Math.hypot(m.state.x - 500, m.state.y) < 12, JSON.stringify(params) + ' ends at ' + m.state.x.toFixed(0) + ',' + m.state.y.toFixed(0));
  }
});

test('a hand flick moves it without a jolt: its push builds up over several frames', () => {
  const m = new HandlingModel(0, 0);
  const ease = (u) => (u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
  let before = 0;
  let biggest = 0;
  let last = 0;
  for (let i = 1; i <= 100; i++) {
    m.update(1 / 100, 400 * ease(i / 14), 0);
    const push = (m.state.vx - last) * 100;
    biggest = Math.max(biggest, Math.abs(push - before));
    before = push;
    last = m.state.vx;
  }
  assert.ok(biggest < 16000, 'largest change of push in one frame ' + biggest.toFixed(0));
  assert.ok(m.state.x > 396 && m.state.x < 402);
});

test('the camera rests near the middle, follows at full speed with the cell well inside the view, and never jolts', () => {
  const cam = new FollowCamera();
  assert.deepEqual(cam.step(1 / 60, 0, 0, 60, 40, 889, 500, 0.45, 5), [0, 0]);
  for (const a of [0, Math.PI / 4, Math.PI / 2]) {
    cam.reset();
    let cx = 0, cy = 0, v = 0, jolt = 0;
    for (let i = 1; i <= 600; i++) {
      const x = Math.cos(a) * 1060 * (i / 100);
      const y = Math.sin(a) * 1060 * (i / 100);
      const [nx, ny] = cam.step(1 / 100, cx, cy, x, y, 889, 500, 0.45, 5);
      const now = Math.hypot(nx - cx, ny - cy) * 100;
      jolt = Math.max(jolt, Math.abs(now - v));
      v = now;
      cx = nx;
      cy = ny;
      assert.ok(Math.abs(x - cx) < 889 * 0.8 && Math.abs(y - cy) < 500 * 0.8, 'stays well inside');
    }
    assert.ok(Math.abs(v - 1060) < 5, 'keeps up');
    assert.ok(jolt < 150, 'largest change of camera speed in one frame ' + jolt.toFixed(0));
  }
});

// --- The movement made from scratch (log entry 112) ------------------------------------------

const hand = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
/** Play hand movements [start, seconds, dx, dy] through a captured mouse. */
function flow(moves, seconds, fps = 100, params = {}) {
  const m = new AnyModel(0, 0, params, 'flow');
  const log = [];
  let px = 0, py = 0;
  for (let i = 1; i <= seconds * fps; i++) {
    let x = 0, y = 0;
    for (const [at, dur, dx, dy] of moves) {
      const u = hand((i / fps - at) / dur);
      x += dx * u;
      y += dy * u;
    }
    const aim = m.moveAim(x - px, y - py);
    px = x;
    py = y;
    m.update(1 / fps, aim.x, aim.y, true);
    log.push({ t: i / fps, ...m.state });
  }
  return log;
}

test('smooth is the movement the game plays', () => {
  assert.equal(new AnyModel().style, 'smooth');
  assert.deepEqual(DEFAULT_HANDLING, MOVEMENTS.smooth.params);
});

test('flow: a small hand movement is an exact step', () => {
  for (const d of [5, 20, 60, 120]) {
    const log = flow([[0, 0.18, d, 0]], 1.5);
    assert.ok(Math.abs(log.at(-1).x - d) < 1 + 0.02 * d, `${d} lands at ${log.at(-1).x.toFixed(1)}`);
    assert.ok(Math.max(...log.map((s) => s.x)) < d + 1 + 0.02 * d, 'without swinging past');
  }
});

test('flow: a harder flick throws you further than the hand went; a held push cruises', () => {
  const far = flow([[0, 0.25, 250, 0]], 4).at(-1);
  assert.ok(far.x > 275 && far.speed < 1, `thrown to ${far.x.toFixed(0)}`);
  const held = flow([[0, 0.25, 400, 0]], 6).at(-1);
  assert.ok(held.speedNorm > 0.95, 'still at full speed');
});

test('flow: pulling back brakes to a stop quickly, without springing back', () => {
  const log = flow([[0, 0.2, 330, 0], [2, 0.18, -200, 0]], 4);
  const stop = log.find((s) => s.t > 2 && s.vx < 80);
  assert.ok(stop && stop.t < 2.35, `stopped after ${(stop?.t - 2).toFixed(2)} s`);
  assert.ok(Math.min(...log.map((s) => s.vx)) > -60);
});

test('flow: turning carves and keeps its speed', () => {
  const log = flow([[0, 0.2, 330, 0], [2, 0.2, -230, 280]], 3.5).filter((s) => s.t > 2);
  assert.ok(Math.min(...log.map((s) => s.speedNorm)) > 0.6);
});

test('flow: what the hand does gives the same at any frame rate', () => {
  const moves = [[0, 0.2, 180, 40], [0.5, 0.2, -90, 160], [1, 0.3, 200, -250]];
  const ends = [30, 60, 144].map((fps) => flow(moves, 2, fps).at(-1));
  for (const e of ends) assert.ok(Math.hypot(e.x - ends[2].x, e.y - ends[2].y) < 40, `${e.x.toFixed(0)},${e.y.toFixed(0)}`);
});

test('flow: no slider setting makes a captured mouse ring', () => {
  for (const meta of MOVEMENTS.flow.meta) for (const v of [meta.min, meta.max]) {
    const log = flow([[0, 0.2, 100, 0]], 8, 60, { [meta.key]: v });
    let turns = 0;
    for (let i = 1; i < log.length; i++) if (Math.abs(log[i].vx) > 15 && Math.abs(log[i - 1].vx) > 0 && log[i].vx * log[i - 1].vx < 0) turns++;
    assert.ok(turns <= 1 && Number.isFinite(log.at(-1).x), `${meta.key} ${v}`);
  }
});

test('flow: the aim waits while something else steers, and wanted speed only grows with distance', () => {
  const m = new AnyModel(0, 0, {}, 'flow');
  m.moveAim(60, 0);
  m.update(1 / 60, 0, 400);
  assert.ok(Math.abs(m.aim.x - m.state.x - 60) < 1e-9);
  let last = 0;
  for (let d = 10; d <= 320; d += 10) {
    const v = FlowMotion.wanted(d, m.params);
    assert.ok(v > last);
    last = v;
  }
  assert.ok(Math.abs(last - m.params.maxSpeed) < 5);
});

test('the gliding camera keeps you near the middle, starts softly and looks ahead at speed', () => {
  const cam = new GlideCamera();
  let cx = 0, cy = 0, x = 0, v = 0, far = 0, jolt = 0, was = 0;
  for (let i = 0; i < 900; i++) {
    const want = i < 300 ? 1060 : i < 600 ? -1060 : 0;
    v += (want - v) * (1 - Math.exp(-1 / 7));
    x += v / 100;
    [cx, cy] = cam.step(1 / 100, cx, cy, x, 0);
    far = Math.max(far, Math.abs(x - cx));
    jolt = Math.max(jolt, Math.abs(cam.vx - was));
    was = cam.vx;
    if (i === 299) assert.ok(cx > x + 20, 'ahead of you at speed');
  }
  assert.ok(far < 300, 'largest distance ' + far.toFixed(0));
  assert.ok(jolt < 200, 'largest change in a frame ' + jolt.toFixed(0));
  assert.ok(Math.abs(x - cx) < 1 && Math.abs(cam.vx) < 5, 'comes to rest on you');
});

test('the captured pointer stays on its leash, and sensitivity scales it', () => {
  const on = {};
  const saved = { window: globalThis.window, document: globalThis.document };
  const canvas = { addEventListener() {} };
  globalThis.window = { innerWidth: 1000, innerHeight: 800, addEventListener: (n, f) => (on[n] = f) };
  globalThis.document = { pointerLockElement: canvas, addEventListener: (n, f) => (on[n] = f) };
  try {
    const input = new MouseInput(canvas);
    input.sensitivity = 2;
    on.pointermove({ movementX: 10, movementY: 0 });
    assert.equal(input.x, 520);
    assert.deepEqual(input.takeDelta(), [20, 0]);
    assert.deepEqual(input.takeDelta(), [0, 0], 'only once');
    on.pointermove({ movementX: 9000, movementY: 0 });
    assert.equal(input.x, 999, 'without a leash the window holds it');
    input.leash(900, 400, 300);
    on.pointermove({ movementX: 9000, movementY: 0 });
    assert.ok(Math.abs(input.x - 1200) < 1e-9, 'on the leash it may pass the edge, but no further than its reach');
    on.pointermove({ movementX: -160, movementY: 0 });
    assert.ok(input.x < 900, 'so turning round answers at once');
    globalThis.document.pointerLockElement = null;
    on.pointermove({ clientX: 5, clientY: 6 });
    assert.equal(input.x, 5);
  } finally {
    Object.assign(globalThis, saved);
  }
});
