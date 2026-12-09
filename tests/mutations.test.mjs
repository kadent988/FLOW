// ORIGIN 0.5 (roadmap milestone 4): the named mutations, 10 healthy and 5 toxic, each a behaviour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';
import { mutationOfKind, ALL_KINDS, HEALTHY_KINDS, TOXIC_KINDS, SUPPORT_KINDS, hyperInfo, complexOf, canWriteLeaf } from '../dist/stages/origin/Mutations.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { fuseNeedsMutation: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, duplicateScale: 1, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, despawnDistance: 1e9, zonesOn: false, currentsOn: false, hungerRates: [0], idleForageRange: 0, hunterIgnoreBelow: 0 };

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
  // Entry 116 (owner): seven healthy (four of them supports), three toxic in the world; every kind ever made keeps its own seed.
  assert.equal(HEALTHY_KINDS.length, 8);
  assert.equal(TOXIC_KINDS.length, 3);
  const seeds = new Set(ALL_KINDS.map((k) => mutationOfKind(k).seed));
  assert.equal(seeds.size, 16);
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

test('tendrils: everything linked ignores traps, and the more are linked the less hungry they are', () => {
  const s = makeSim({ hungerRates: [1 / 40] });
  const t = dup(s, 'tendrils');
  const linked = dup(s, null, 540, 520);
  run(s, 0.1);
  s.spawnTrap(linked.x, linked.y + 120, 30);
  const far = s.spawnExtra(linked.x, linked.y + 100);
  far.x = 2000;
  s.step(1 / 60, MAIN);
  assert.ok(s.tethered.has(linked), 'linked');
  assert.equal(s.trapLure(linked), null, 'not tempted');
  // Hunger: more linked duplicates, less hunger each.
  const few = s.hungerMul(linked);
  for (let i = 0; i < 6; i++) dup(s, null, t.x + 20 * Math.cos(i), t.y + 20 * Math.sin(i));
  run(s, 0.05);
  assert.ok(s.tethered.size >= 6);
  assert.ok(s.hungerMul(linked) < few * 0.8, `${few} -> ${s.hungerMul(linked)}`);
});

test('cleanser: never infected, and cures infected duplicates near it', () => {
  const s = makeSim();
  const c = dup(s, 'cleanser');
  const sick = dup(s, 'contagion', 540, 500);
  for (let i = 0; i < 60 * 20 && isToxic(sick.mutation); i++) {
    sick.x = c.x + 15;
    sick.y = c.y;
    s.step(1 / 60, MAIN);
  }
  assert.ok(!isToxic(c.mutation));
  assert.ok(!isToxic(sick.mutation), 'cured');
});

test('toxic: bloat is slow but less hungry, contagion spreads more, plague is very hungry', () => {
  const s = makeSim();
  const plain = dup(s, null);
  const b = dup(s, 'bloat', 500, 470);
  const r = dup(s, 'contagion', 500, 530);
  const p = dup(s, 'plague', 470, 500);
  assert.ok(s.speedMul(b) < s.speedMul(plain) * 0.85);
  assert.ok(s.hungerMul(b) < s.hungerMul(plain));
  assert.ok(s.effects(r).contagion > 0.5);
  assert.ok(s.hungerMul(p) > s.hungerMul(plain) * 1.4);
});

test('frenzy: never hungry, rushes off to attack the closest thing, and a click calls it back', () => {
  const s = makeSim({ hungerRates: [1 / 20] });
  const f = dup(s, 'frenzy');
  run(s, 0.1);
  assert.equal(s.hungerMul(f), 0);
  const prey = s.spawnEnemy('prey', 500 + 700, 500, 3);
  prey.speedMul = 0;
  run(s, 0.2);
  assert.equal(f.state, 'forage');
  assert.equal(f.target, prey);
  run(s, 6);
  assert.ok(prey.dying, 'eaten');
  // A bigger thing gets bitten smaller.
  const big = s.spawnEnemy('prey', f.x + 300, f.y, (f.radius / s.scale) * 3);
  big.speedMul = 0;
  const units = big.home;
  run(s, 4);
  assert.ok(big.home < units * 0.95 || big.dying, 'bitten');
  // Gather: back it comes, and it stays calm for a while.
  s.gatherCooldown = 0;
  s.gather();
  assert.equal(f.state, 'follow');
  run(s, 1);
  assert.equal(f.state, 'follow', 'calm after a click');
});

test('plague: divides into three, all infected', () => {
  const s = makeSim();
  const p = dup(s, 'plague');
  const before = s.duplicateCount;
  p.growth = 1;
  s.step(1 / 60, MAIN);
  assert.equal(s.duplicateCount, before + 3);
  assert.equal(s.cells.filter((c) => c.mutation?.kind === 'plague').length, 4);
});

test('parasite: tiny, clings to a healthy host and makes it hungrier (stacking), breeds, does not spread', () => {
  const s = makeSim();
  const host = dup(s, null);
  run(s, 0.2);
  const plain = s.hungerMul(host);
  const p1 = dup(s, 'parasite', 540, 520);
  run(s, 0.5);
  assert.equal(p1.host, host);
  assert.ok(p1.radius < host.radius * 0.6, 'tiny');
  assert.ok(Math.abs(s.hungerMul(host) - plain * 1.5) < 1e-9);
  dup(s, 'parasite', 540, 480);
  run(s, 0.1);
  assert.ok(Math.abs(s.hungerMul(host) - plain * 2) < 1e-9, 'stacks');
  run(s, s.config.parasiteBreed + 0.2);
  assert.ok(s.cells.filter((c) => c.mutation?.kind === 'parasite' && c.state !== 'dying').length >= 3, 'bred');
  assert.ok(!isToxic(host.mutation), 'no toxin spread');
});

test('parasite: with no healthy duplicate it wanders off, starves fast and dies quickly', () => {
  const s = makeSim({ hungerRates: [1 / 60] });
  const p = dup(s, 'parasite');
  run(s, 0.2);
  assert.equal(p.host, null);
  assert.equal(p.state, 'forage');
  assert.ok(s.hungerMul(p) >= 4);
  run(s, s.config.parasiteAloneLife + 1);
  assert.equal(p.state, 'dying');
});

test('toxic drawbacks get worse the more of the group is infected', () => {
  const s = makeSim();
  const f = dup(s, 'contagion');
  for (let i = 0; i < 5; i++) dup(s, null, 470, 470 + 10 * i);
  run(s, 0.05);
  const few = s.effects(f).hunger;
  const t = makeSim();
  const g = dup(t, 'contagion');
  for (let i = 0; i < 5; i++) dup(t, 'contagion', 470, 470 + 10 * i);
  run(t, 0.05);
  assert.ok(t.effects(g).hunger > few * 1.5, `${few} -> ${t.effects(g).hunger}`);
});

// Owner 2026-12-04 (entry 106): mutations move differently and carriers have shapes.
import { FORM, formRim } from '../dist/stages/origin/liquid/LiquidPack.js';

/** How far a duplicate wanders from its place and how jerky it is, with the main cell still. */
function motion(kind) {
  const s = makeSim();
  const c = dup(s, kind);
  run(s, 3);
  let path = 0;
  let jerk = 0;
  let pvx = c.vx;
  let pvy = c.vy;
  for (let i = 0; i < 60 * 10; i++) {
    const x = c.x;
    const y = c.y;
    s.step(1 / 60, MAIN);
    path += Math.hypot(c.x - x, c.y - y);
    jerk = Math.max(jerk, Math.hypot(c.vx - pvx, c.vy - pvy));
    pvx = c.vx;
    pvy = c.vy;
  }
  return { path, jerk };
}

test('frenzy moves in sudden jerks; bloat barely drifts', () => {
  const plain = motion(null);
  const frenzy = motion('frenzy');
  const bloat = motion('bloat');
  assert.ok(frenzy.jerk > plain.jerk * 3, `frenzy jerk ${frenzy.jerk.toFixed(1)} vs ${plain.jerk.toFixed(1)}`);
  assert.ok(frenzy.path > plain.path * 1.5, `frenzy path ${frenzy.path.toFixed(0)} vs ${plain.path.toFixed(0)}`);
  assert.ok(bloat.path < plain.path * 0.6, `bloat path ${bloat.path.toFixed(0)} vs ${plain.path.toFixed(0)}`);
});

test('body shapes: the cleanser is a soft plus (longer arms, narrower between), spikes have nine points', () => {
  assert.equal(formRim(FORM.none, 1), 1);
  const arm = formRim(FORM.plus, 0);
  const between = formRim(FORM.plus, Math.PI / 4);
  assert.ok(arm > 1.12 && between < 0.95, `${arm} / ${between}`);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(formRim(FORM.plus, (i * Math.PI) / 2) - arm) < 1e-9);
  let points = 0;
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2;
    const p = formRim(FORM.spiky, a);
    if (p > formRim(FORM.spiky, a - 0.01) && p >= formRim(FORM.spiky, a + 0.01) && p > 1.1) points++;
  }
  assert.equal(points, 9);
});

test('tendrils: the rim reaches out toward a target and nowhere else', async () => {
  const { reachRim } = await import('../dist/stages/origin/liquid/LiquidPack.js');
  const rim = new Float32Array(48).fill(1);
  reachRim(rim, [Math.PI / 2, 2], 0);
  assert.ok(rim[12] > 2.9, 'full length toward the target');
  assert.ok(rim[36] < 1.01 && rim[0] < 1.01, 'nothing elsewhere');
});

test('antibody: a support with a toxic push; Lancet and Mantle are its main pairs (gameplay update)', () => {
  assert.ok(SUPPORT_KINDS.includes('antibody'));
  assert.equal(hyperInfo('spikes', 'antibody').name, 'Lancet');
  assert.equal(hyperInfo('antibody', 'spikes').ability, 'lance');
  assert.equal(hyperInfo('shell', 'antibody').ability, 'mantle');
  assert.equal(complexOf('spikes', 'antibody').effects.immunity, 1);
  assert.ok(canWriteLeaf(['shell'], 'antibody'));
  assert.ok(!canWriteLeaf([], 'antibody'));
});

test('antibody pushes a toxic cell away; Mantle keeps it out (gameplay update)', () => {
  const mk = () => makeSim();
  // Antibody leaf
  let sim = mk();
  let d = sim.spawnExtra(sim.main.x + 300, sim.main.y);
  d.mutation = mutationOfKind('antibody');
  let t = sim.spawnEnemy('toxic', d.x + d.radius + 20, d.y, sim.spawnUnits('toxic'));
  const before = Math.hypot(t.x - d.x, t.y - d.y);
  sim['applyAttractors'](1 / 30);
  assert.ok(Math.hypot(t.x - d.x, t.y - d.y) > before, 'pushed away');
  // Mantle
  sim = mk();
  d = sim.spawnExtra(sim.main.x + 300, sim.main.y);
  d.mutation = complexOf('shell', 'antibody');
  t = sim.spawnEnemy('toxic', d.x + d.radius + 5, d.y, sim.spawnUnits('toxic'));
  sim['applyAttractors'](1 / 60);
  const gap = Math.hypot(t.x - d.x, t.y - d.y) - d.radius - t.radius;
  assert.ok(gap >= sim.config.mantleRange * sim.scale - 1e-6, 'kept out');
});

test('plague takes over the group: hyper-mutations become Outbreak, other mutations plague (owner 2026-12-08)', () => {
  const sim = makeSim();
  sim.addToDNA(mutationOfKind('spikes'));
  sim.addToDNA(mutationOfKind('glow'));
  sim.bondDNA();
  const hyper = sim.spawnExtra(sim.main.x + 40, sim.main.y);
  hyper.mutation = complexOf('spikes', 'glow');
  const leaf = sim.spawnExtra(sim.main.x - 40, sim.main.y);
  leaf.mutation = mutationOfKind('spikes');
  const plain = sim.spawnExtra(sim.main.x, sim.main.y + 40);
  sim.addToDNA(mutationOfKind('plague'));
  assert.equal(sim.dna.complexes[0]?.name, 'Outbreak');
  assert.equal(hyper.mutation.name, 'Outbreak');
  assert.equal(leaf.mutation.kind, 'plague');
  assert.equal(plain.mutation, null);
});

test('a duplicate\'s daughters follow the DNA\'s birth shares (owner 2026-12-08: Outbreak cannot take the whole group)', () => {
  const s = makeSim();
  s.dna.leaves = ['plague', 'plague', 'plague', 'plague'];
  s.dna.complexes = [complexOf('plague', 'plague'), null];
  s.refreshDNA();
  const tally = {};
  for (let i = 0; i < 200; i++) {
    s.cells = s.cells.filter((c) => c.isMain);
    const parent = s.spawnExtra(s.main.x + 40, s.main.y);
    s.setMutation(parent, complexOf('plague', 'plague'));
    const before = new Set(s.cells);
    s['birth'](parent, 0, s.massRange(null)[0], true);
    for (const c of s.cells) if (!before.has(c)) tally[c.mutation?.name ?? c.mutation?.kind ?? 'plain'] = (tally[c.mutation?.name ?? c.mutation?.kind ?? 'plain'] ?? 0) + 1;
  }
  assert.ok((tally.plague ?? 0) > 0, `plague daughters too: ${JSON.stringify(tally)}`);
  assert.ok((tally.Outbreak ?? 0) > 0, `Outbreak daughters too: ${JSON.stringify(tally)}`);
});

test('antibody pairs have small abilities (gameplay update part two, proposals)', () => {
  for (const [a, b, ab] of [['cleanser', 'antibody', 'vaccine'], ['antibody', 'antibody', 'serum'], ['glow', 'antibody', 'beacon'], ['tendrils', 'antibody', 'filter'], ['leech', 'antibody', 'phage'], ['spores', 'antibody', 'inoculum']]) {
    assert.equal(hyperInfo(a, b).ability, ab, `${a} + ${b}`);
  }
});

test('Filter: a duplicate near it cannot be infected; Vaccine: a toxic enemy near it makes its neighbours immune', () => {
  let s = makeSim();
  const f = dup(s, null, s.main.x + 200, s.main.y);
  f.mutation = complexOf('tendrils', 'antibody');
  const near = s.spawnExtra(f.x + 20, f.y);
  s['infect'](near);
  assert.ok(!isToxic(near.mutation), 'filtered');
  const far = s.spawnExtra(f.x + 600, f.y);
  s['infect'](far);
  assert.ok(isToxic(far.mutation), 'out of reach: infected');
  s = makeSim();
  const v = s.spawnExtra(s.main.x + 200, s.main.y);
  v.mutation = complexOf('cleanser', 'antibody');
  const friend = s.spawnExtra(v.x + 20, v.y);
  s.spawnEnemy('toxic', v.x + 40, v.y + 40, s.spawnUnits('toxic'));
  run(s, 1 / 30);
  assert.ok(friend.resistTime > 1, `immune ${friend.resistTime}`);
});

test('Serum cures one infected duplicate now and then; Inoculum cures near it and withers a toxic enemy', () => {
  let s = makeSim();
  const h = s.spawnExtra(s.main.x + 60, s.main.y);
  h.mutation = complexOf('antibody', 'antibody');
  const sick = s.spawnExtra(s.main.x - 60, s.main.y);
  s.poison(sick, s.mutationFor(7, true));
  assert.ok(isToxic(sick.mutation));
  run(s, 1 / 30);
  assert.ok(!isToxic(sick.mutation), 'cured');
  s = makeSim();
  const i = s.spawnExtra(s.main.x + 200, s.main.y);
  i.mutation = complexOf('spores', 'antibody');
  const ill = s.spawnExtra(i.x + 20, i.y);
  s.poison(ill, s.mutationFor(7, true));
  const t = s.spawnEnemy('toxic', i.x + 50, i.y, s.spawnUnits('toxic'));
  const r0 = t.radius;
  run(s, 1 / 30);
  assert.ok(!isToxic(ill.mutation), 'cured');
  assert.ok(t.dying || t.radius < r0 * 0.6, 'withered');
});

test('Phage drains a toxic enemy it touches; Beacon draws toxic enemies away from you', () => {
  let s = makeSim();
  const p = s.spawnExtra(s.main.x + 200, s.main.y);
  p.mutation = complexOf('leech', 'antibody');
  const t = s.spawnEnemy('toxic', p.x + p.radius, p.y, s.spawnUnits('toxic'));
  const r0 = t.radius;
  for (let k = 0; k < 30; k++) {
    t.x = p.x + p.radius;
    t.y = p.y;
    s.step(1 / 60, MAIN);
  }
  assert.ok(t.dying || t.radius < r0 * 0.9, `drained ${r0} -> ${t.radius}`);
  s = makeSim();
  const b = s.spawnExtra(s.main.x + 100, s.main.y);
  b.mutation = complexOf('glow', 'antibody');
  const e = s.spawnEnemy('toxic', b.x, b.y + 150, s.spawnUnits('toxic'));
  const d0 = Math.hypot(e.x - s.main.x, e.y - s.main.y);
  s['stepHypers'](1, s.cells.filter((c) => !c.isMain), 0);
  assert.ok(Math.hypot(e.x - s.main.x, e.y - s.main.y) > d0, 'away from the main cell');
});

test('support pairs get small abilities (owner 2026-12-08, proposals)', () => {
  const want = { 'glow+glow': 'lumen', 'glow+tendrils': 'whirl', 'glow+spores': 'lure', 'glow+leech': 'wisp', 'tendrils+tendrils': 'net', 'tendrils+leech': 'strangle', 'tendrils+spores': 'sprout', 'leech+leech': 'ride', 'leech+spores': 'tick', 'spores+spores': 'puff' };
  for (const [k, ab] of Object.entries(want)) {
    const [a, b] = k.split('+');
    assert.equal(hyperInfo(a, b).ability, ab, k);
    assert.ok(hyperInfo(a, b).text, k);
  }
});

test('Siren pulls a whirlpool of enemies together; Puffball bursts on a clump', () => {
  let s = makeSim();
  const h = s.spawnExtra(s.main.x + 200, s.main.y);
  h.mutation = complexOf('glow', 'tendrils');
  const a = s.spawnEnemy('prey', h.x + 100, h.y - 80, s.spawnUnits('prey'));
  const b = s.spawnEnemy('prey', h.x + 100, h.y + 80, s.spawnUnits('prey'));
  const before = Math.hypot(a.x - b.x, a.y - b.y);
  s.step(1 / 60, MAIN);
  assert.equal(s.whirls.length, 1, 'a whirlpool opens');
  for (let i = 0; i < 30; i++) {
    a.vx = a.vy = b.vx = b.vy = 0;
    s['stepWhirls'](1 / 30);
  }
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < before * 0.8, 'dragged together');
  s = makeSim();
  const p = s.spawnExtra(s.main.x + 200, s.main.y);
  p.mutation = complexOf('spores', 'spores');
  const clump = [0, 1, 2].map((i) => s.spawnEnemy('prey', p.x + 150 + i * 20, p.y, s.spawnUnits('prey')));
  const r0 = clump[0].radius;
  s.step(1 / 60, MAIN);
  assert.ok(clump.every((e) => e.dying || e.radius < r0 * 0.8), 'the clump shrinks');
});

test('Weaver holds an enemy crossing its net; Strangler drains held enemies', () => {
  let s = makeSim();
  const w = s.spawnExtra(s.main.x + 200, s.main.y);
  w.mutation = complexOf('tendrils', 'tendrils');
  const o = s.spawnExtra(w.x + 120, w.y);
  s.tethered.add(o);
  const e = s.spawnEnemy('hunter', w.x + 60, w.y, s.spawnUnits('hunter'));
  s['stepHypers'](1 / 60, [w, o], 0);
  assert.ok(e.held > 1, `held ${e.held}`);
  s = makeSim();
  const st = s.spawnExtra(s.main.x + 200, s.main.y);
  st.mutation = complexOf('tendrils', 'leech');
  const f = s.spawnEnemy('hunter', st.x + 150, st.y, s.spawnUnits('hunter'));
  f.held = 5;
  const r0 = f.radius;
  for (let i = 0; i < 30; i++) s['stepHypers'](1 / 30, [st], 0);
  assert.ok(f.radius < r0 * 0.9, 'drained');
});

test('Tick: a kill near it makes the next enemy bleed; Wisp drains bleeding enemies; Mycelium sprouts', () => {
  let s = makeSim();
  const t = s.spawnExtra(s.main.x + 200, s.main.y);
  t.mutation = complexOf('leech', 'spores');
  const dead = s.spawnEnemy('prey', t.x + 50, t.y, s.spawnUnits('prey'));
  const next = s.spawnEnemy('prey', t.x + 150, t.y, s.spawnUnits('prey'));
  dead.dying = true;
  s['stepHypers'](1 / 60, [t], 0);
  assert.ok(next.bleed > 0, 'bleeds');
  s = makeSim();
  const w = s.spawnExtra(s.main.x + 200, s.main.y);
  w.mutation = complexOf('glow', 'leech');
  const b = s.spawnEnemy('hunter', w.x + 200, w.y, s.spawnUnits('hunter'));
  b.bleed = 0.01; // bleeding, but only just: the drain is Wisp's
  const r0 = b.radius;
  s['stepHypers'](1, [w], 0);
  assert.ok(b.radius < r0 * 0.95, 'drained');
  s = makeSim();
  const m = s.spawnExtra(s.main.x + 200, s.main.y);
  m.mutation = complexOf('tendrils', 'spores');
  const linked = s.spawnExtra(m.x + 40, m.y);
  s.tethered.add(linked);
  const n0 = s.spores.length;
  s['onDeath'](linked, 'hunter');
  assert.ok(s.spores.length >= n0 + 2, 'spores sprout');
});

test('enemy states: a clump is Gathered and slower; Harpoon leaves its target Exposed, and Exposed drains faster', () => {
  let s = makeSim();
  const a = s.spawnEnemy('prey', s.main.x + 400, s.main.y, s.spawnUnits('prey'));
  const b = s.spawnEnemy('prey', a.x + a.radius * 2 + 5, a.y, s.spawnUnits('prey'));
  const c = s.spawnEnemy('prey', a.x, a.y + a.radius * 2 + 5, s.spawnUnits('prey'));
  const lone = s.spawnEnemy('prey', s.main.x - 900, s.main.y, s.spawnUnits('prey'));
  s['markGathered']();
  assert.ok(a.gathered && b.gathered && c.gathered, 'the clump is gathered');
  assert.ok(!lone.gathered, 'alone: not gathered');
  s = makeSim();
  const h = s.spawnExtra(s.main.x + 200, s.main.y);
  h.mutation = complexOf('spikes', 'tendrils');
  const e = s.spawnEnemy('hunter', h.x + 1, h.y, s.spawnUnits('hunter'));
  s['cling'](h, 0, 0, 1 / 60, true);
  assert.ok(e.exposed > 0, 'exposed');
  const plain = s.spawnEnemy('hunter', s.main.x - 600, s.main.y, e.units);
  const r0 = e.radius;
  const p0 = plain.radius;
  s['drainEnemy'](e, 0.2, 0, 0.5);
  s['drainEnemy'](plain, 0.2, 0, 0.5);
  assert.ok(r0 - e.radius > (p0 - plain.radius) * 1.5, 'exposed loses more');
});

test('Infected (owner 2026-12-08: Outbreak and Pandemic only): Outbreak infects by touch, it spreads, the enemy comes back as plague', () => {
  const s = makeSim({ infectSpread: 50 });
  const o = s.spawnExtra(s.main.x + 300, s.main.y);
  o.mutation = complexOf('plague', 'plague');
  const e = s.spawnEnemy('prey', o.x + 1, o.y, s.spawnUnits('prey'));
  const near = s.spawnEnemy('prey', e.x + e.radius * 2 + 2, e.y, s.spawnUnits('prey'));
  const plain = s.spawnExtra(s.main.x - 300, s.main.y);
  const far = s.spawnEnemy('prey', plain.x + 1, plain.y, s.spawnUnits('prey'));
  s['stepHypers'](1 / 60, [o, plain], 0);
  assert.ok(e.plagued > 0, 'touched by Outbreak: infected');
  assert.equal(far.plagued, 0, 'a plain duplicate does not infect');
  s['stepHypers'](1 / 10, [o, plain], 0);
  assert.ok(near.plagued > 0, 'spread to its neighbour');
  const before = s.cells.length;
  e.plagued = 0.01;
  s['stepHypers'](1 / 10, [o, plain], 0);
  assert.ok(e.dying, 'its time ran out');
  assert.ok(s.cells.length > before, 'back as a plague duplicate');
});

test('a big main cell keeps its duplicates closer and swims a little slower (owner 2026-12-08)', () => {
  const s = makeSim();
  const d = s.spawnExtra(s.main.x + 50, s.main.y);
  const at = () => {
    const p = s['slotPosition'](d, MAIN);
    return Math.hypot(p.x - MAIN.x, p.y - MAIN.y) / s.main.radius;
  };
  const small = at();
  assert.equal(s.bigSlowdown, 1);
  s.mainTop = s.massPlan.top0 * 9;
  s.main.radius *= 3;
  assert.ok(at() < small * 0.75, `closer, in main radii: ${at()} vs ${small}`);
  assert.ok(s.bigSlowdown < 1 && s.bigSlowdown >= s.config.bigSlowMin, `slower ${s.bigSlowdown}`);
});
