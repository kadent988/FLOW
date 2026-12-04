// ORIGIN 0.5 (roadmap milestone 4): the named mutations, 10 healthy and 5 toxic, each a behaviour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';
import { mutationOfKind, HEALTHY_KINDS, TOXIC_KINDS } from '../dist/stages/origin/Mutations.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, duplicateScale: 1, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, despawnDistance: 1e9, zonesOn: false, currentsOn: false, hungerRates: [0], idleForageRange: 0, hunterIgnoreBelow: 0 };

function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}
function run(s, seconds, main = MAIN) {
  for (let i = 0; i < Math.round(seconds * 60); i++) s.step(1 / 60, main);
}
/** A duplicate carrying one named mutation. */
function dup(s, kind, x = 530, y = 500) {
  const c = s.spawnExtra(x, y);
  if (kind) {
    c.mutation = mutationOfKind(kind);
    c.lookSeed = c.mutation.seed;
    if (c.mutation.toxic) c.toxicLife = 1e6;
  }
  s.fxVersion++;
  return c;
}

test('every named mutation exists with its own seed and look', () => {
  assert.equal(HEALTHY_KINDS.length, 10);
  assert.equal(TOXIC_KINDS.length, 5);
  const seeds = new Set([...HEALTHY_KINDS, ...TOXIC_KINDS].map((k) => mutationOfKind(k).seed));
  assert.equal(seeds.size, 15);
});

test('spikes: many hunter bites fail and the hunter recoils', () => {
  let survived = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = makeSim({}, seed);
    const c = dup(s, 'spikes', 720, 500); // away from the main cell
    const h = s.spawnEnemy('hunter', c.x, c.y, 60, false);
    h.home = h.units = 60;
    h.radius = 60;
    s.step(1 / 60, MAIN);
    if (c.state !== 'dying') survived++;
  }
  assert.ok(survived > 10 && survived < 32, `${survived} of 40 bites failed`);
});

test('flagella: fetches food from twice as far, and holds against a current', () => {
  const s = makeSim({ idleForageRange: 320 });
  const fast = dup(s, 'flagella');
  const plain = dup(s, null, 470, 500);
  run(s, 1);
  s.nutrients.push({ x: 500, y: 1050, vx: 0, vy: 0, phase: 0 }); // 550 away: beyond 320, within 640
  run(s, 0.3);
  assert.equal(s.fetching.get(fast), s.nutrients[0]);
  assert.equal(s.fetching.get(plain), undefined);
  assert.ok(s.effects(fast).anchor > 0.5);
});

test('glow: nearby prey drift toward a glowing duplicate', () => {
  const s = makeSim();
  const g = dup(s, 'glow');
  const p = s.spawnEnemy('prey', g.x + 250, g.y, 5);
  p.speedMul = 0;
  const x0 = p.x;
  run(s, 1);
  assert.ok(p.x < x0 - 40, 'drawn in');
});

test('magnet: nearby food is pulled toward it', () => {
  const s = makeSim({ nutrientDrift: 0 });
  const m = dup(s, 'magnet');
  s.nutrients.push({ x: m.x, y: m.y + 250, vx: 0, vy: 0, phase: 0 });
  const n = s.nutrients[0];
  const y0 = n.y;
  run(s, 0.5);
  assert.ok(n.y < y0 - 40 || !s.nutrients.includes(n));
});

test('spores: a spore duplicate that dies leaves a spore that hatches a new duplicate', () => {
  const s = makeSim();
  const c = dup(s, 'spores');
  c.hunger = 1;
  s.drainEvents();
  run(s, 0.1);
  assert.equal(c.state, 'dying');
  assert.equal(s.spores.length, 1);
  const before = s.duplicateCount;
  run(s, s.config.sporeHatch + 0.2);
  assert.equal(s.duplicateCount, before + 1);
  assert.ok(s.drainEvents().some((e) => e.type === 'hatch'));
});

test('spores: an enemy touching a spore destroys it', () => {
  const s = makeSim();
  const c = dup(s, 'spores');
  c.hunger = 1;
  run(s, 0.1);
  const sp = s.spores[0];
  const e = s.spawnEnemy('prey', sp.x, sp.y, 10);
  e.speedMul = 0;
  run(s, 0.2);
  assert.equal(s.spores.length, 0);
});

test('camouflage: hunters only notice a camouflaged duplicate from close by', () => {
  const chase = (kind) => {
    const s = makeSim();
    s.main.x = -5000; // the main cell far away, out of sight
    const main = { ...MAIN, x: -5000 };
    const c = dup(s, kind, 500, 500);
    const h = s.spawnEnemy('hunter', 500 + s.config.hunterSight * 0.6, 500, 60, false);
    for (let i = 0; i < 30; i++) {
      c.x = 500;
      c.y = 500;
      s.step(1 / 60, main);
    }
    return h.x;
  };
  const start = 500 + 420 * 0.6;
  const seen = chase(null);
  const hidden = chase('camouflage');
  assert.ok(seen < hidden - 20, `plain chased to ${seen.toFixed(0)}, camouflaged ${hidden.toFixed(0)} (start ${start})`);
});

test('leech: its kills feed every duplicate', () => {
  const s = makeSim();
  const l = dup(s, 'leech');
  const others = [dup(s, null, 470, 500), dup(s, null, 500, 530)];
  for (const o of others) o.hunger = 0.5;
  const prey = s.spawnEnemy('prey', l.x, l.y, 2);
  prey.speedMul = 0;
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.ok(prey.dying);
  for (const o of others) assert.ok(o.hunger < 0.35, `fed: ${o.hunger.toFixed(2)}`);
  assert.ok(s.drainEvents().some((e) => e.type === 'leech'));
});

test('shell: takes one hit, then has to regrow', () => {
  const s = makeSim();
  const c = dup(s, 'shell');
  run(s, 21);
  assert.equal(c.lifeCharge, 1, 'grown');
  const h = s.spawnEnemy('hunter', c.x, c.y, 60, false);
  h.radius = 60;
  s.step(1 / 60, MAIN);
  assert.notEqual(c.state, 'dying', 'the shell took the bite');
  assert.ok(c.lifeCharge < 0.01, 'cracked');
});

test('tendrils: barely drawn by traps', () => {
  const s = makeSim();
  const t = dup(s, 'tendrils');
  const plain = dup(s, null, 530, 540);
  s.spawnTrap(530, 700, 30);
  s.fxVersion++;
  const wt = s.trapLure(t)?.w ?? 0;
  const wp = s.trapLure(plain)?.w ?? 0;
  assert.ok(wp > 0 && wt < wp * 0.3, `${wt} vs ${wp}`);
});

test('cleanser: never infected, and cures infected duplicates near it', () => {
  const s = makeSim();
  const c = dup(s, 'cleanser');
  const sick = dup(s, 'rot', 540, 500);
  for (let i = 0; i < 60 * 20 && isToxic(sick.mutation); i++) {
    sick.x = c.x + 15;
    sick.y = c.y;
    s.step(1 / 60, MAIN);
  }
  assert.ok(!isToxic(c.mutation));
  assert.ok(!isToxic(sick.mutation), 'cured');
});

test('toxic: frenzy starves faster, bloat is slow, rot spreads more', () => {
  const s = makeSim();
  const plain = dup(s, null);
  const f = dup(s, 'frenzy', 470, 500);
  const b = dup(s, 'bloat', 500, 470);
  const r = dup(s, 'rot', 500, 530);
  assert.ok(s.hungerMul(f) > s.hungerMul(plain) * 1.2);
  assert.ok(s.speedMul(b) < s.speedMul(plain) * 0.85);
  assert.ok(s.effects(r).contagion > 0.5);
});

test('parasite: takes part of the meals of duplicates next to it', () => {
  const s = makeSim();
  const eater = dup(s, null);
  const p = dup(s, 'parasite', eater.x + 40, eater.y);
  eater.hunger = 0.6;
  p.hunger = 0.6;
  s.nutrients.push({ x: eater.x, y: eater.y, vx: 0, vy: 0, phase: 0 });
  s.step(1 / 60, MAIN);
  assert.ok(p.hunger < 0.6, 'the parasite was fed');
  const alone = makeSim();
  const e2 = dup(alone, null);
  e2.hunger = 0.6;
  alone.nutrients.push({ x: e2.x, y: e2.y, vx: 0, vy: 0, phase: 0 });
  alone.step(1 / 60, MAIN);
  assert.ok(eater.hunger > e2.hunger + 0.02, `less food for the eater: ${eater.hunger.toFixed(2)} vs ${e2.hunger.toFixed(2)}`);
});

test('drifter: keeps drifting out of formation', () => {
  const s = makeSim();
  const cells = Array.from({ length: 6 }, (_, i) => dup(s, 'drifter', 500 + 30 * Math.cos(i), 500 + 30 * Math.sin(i)));
  let wandered = 0;
  for (let i = 0; i < 60 * 30; i++) {
    s.step(1 / 60, MAIN);
    for (const c of cells) if (c.state === 'forage') {
      wandered++;
      c.state = 'follow';
    }
  }
  assert.ok(wandered >= 4, `wandered ${wandered} times`);
});

test('toxic drawbacks get worse the more of the group is infected', () => {
  const s = makeSim();
  const f = dup(s, 'frenzy');
  for (let i = 0; i < 5; i++) dup(s, null, 470, 470 + 10 * i);
  run(s, 0.05);
  const few = s.effects(f).hunger;
  const t = makeSim();
  const g = dup(t, 'frenzy');
  for (let i = 0; i < 5; i++) dup(t, 'frenzy', 470, 470 + 10 * i);
  run(t, 0.05);
  assert.ok(t.effects(g).hunger > few * 1.5, `${few} -> ${t.effects(g).hunger}`);
});
