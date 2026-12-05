// The mutation tree, round 4 (entries 115-116, owner 2026-12-04): one main per run, supports, four
// leaves, hyper-mutations with their own abilities, and seven final hybrids. Owner rules are tested
// as rules; names and numbers are proposals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';
import {
  mutationOfKind, complexOf, complexName, emptyTree, treeStep, birthPool, kindOf, canWriteLeaf, pickLeaf, finalKindOf, mainOf,
  HEALTHY_KINDS, TOXIC_KINDS, RETIRED_KINDS, MAIN_KINDS, SUPPORT_KINDS, KIND_EFFECTS, CATEGORY, DNA_LEAVES,
} from '../dist/stages/origin/Mutations.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, duplicateScale: 1, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, despawnDistance: 1e9, zonesOn: false, currentsOn: false, hungerRates: [0], idleForageRange: 0, hunterIgnoreBelow: 0, bossOnFinal: false };

function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}
function run(s, seconds, main = MAIN) {
  for (let i = 0; i < Math.round(seconds * 60); i++) s.step(1 / 60, main);
}
function tree(s, ...kinds) {
  s.clearDNA();
  for (const k of kinds) assert.ok(s.addToDNA(mutationOfKind(k)), `leaf ${k}`);
  s.bondDNA();
  s.bondDNA();
}
const dups = (s) => s.cells.filter((c) => !c.isMain && c.state !== 'dying');
function press(s, x = 900, y = 500) {
  s.setAbility(true, x, y);
  s.step(1 / 60, MAIN);
  s.setAbility(false, x, y);
}

test('kinds: four mains, six supports, every healthy kind has a category; retired kinds never come from a seed', () => {
  assert.deepEqual([...MAIN_KINDS].sort(), ['cleanser', 'plague', 'shell', 'spikes']);
  assert.deepEqual([...SUPPORT_KINDS].sort(), ['frenzy', 'glow', 'leech', 'parasite', 'spores', 'tendrils']);
  assert.equal(CATEGORY.glow, 'support');
  assert.equal(CATEGORY.tendrils, 'defence');
  for (const k of HEALTHY_KINDS) assert.ok(CATEGORY[k], k);
  for (let seed = 1; seed < 300; seed++) {
    assert.ok(!RETIRED_KINDS.includes(kindOf(seed * 7777, false)));
    assert.ok(!RETIRED_KINDS.includes(kindOf(seed * 7777, true)));
  }
  assert.ok(KIND_EFFECTS.spikes.speed > 0 && KIND_EFFECTS.shell.camo > 0 && KIND_EFFECTS.glow.magnet > 0, 'the merges');
});

test('leaves: a main first, then only your main again or supports; plague can always take hold (owner round 5)', () => {
  assert.equal(canWriteLeaf([], 'glow'), false, 'no support before a main');
  assert.equal(canWriteLeaf([], 'shell'), true);
  assert.equal(canWriteLeaf(['spikes'], 'spikes'), true, 'repeats of the main');
  assert.equal(canWriteLeaf(['spikes'], 'shell'), false, 'never a second main');
  assert.equal(canWriteLeaf(['spikes'], 'plague'), true, 'plague can always take hold');
  assert.equal(canWriteLeaf(['spikes'], 'parasite'), true);
  assert.equal(canWriteLeaf(['plague'], 'glow'), false, 'plague locks the tree');
  assert.equal(canWriteLeaf(['plague'], 'plague'), true);
  assert.equal(canWriteLeaf(['spikes', 'spikes', 'glow', 'tendrils'], 'spikes'), false, 'four leaves');
  assert.equal(canWriteLeaf(['spikes', 'spikes', 'glow', 'tendrils'], 'plague'), true, 'plague ignores the four-leaf cap too');
  // The most carried kind among those allowed (owner: 2 spikes and 1 shell writes spikes).
  assert.equal(pickLeaf([], new Map([['spikes', 2], ['shell', 1]])), 'spikes');
  assert.equal(pickLeaf(['spikes'], new Map([['plague', 5], ['glow', 1]])), 'plague', 'plague can hijack the tree now');
  assert.equal(pickLeaf(['plague'], new Map([['glow', 5]])), null, 'already plague: nothing else is allowed');
});

test('plague infection (owner round 5): caught with a different main, it turns every leaf already there to plague', () => {
  const t = emptyTree();
  for (const k of ['spikes', 'glow']) treeStep(t, k);
  assert.deepEqual(t.leaves, ['spikes', 'glow']);
  treeStep(t, 'plague');
  assert.deepEqual(t.leaves, ['plague', 'plague'], 'infected in place, no new slot used');
  assert.equal(mainOf(t.leaves), 'plague');
  // Already full of plague: it just grows normally from here.
  treeStep(t, 'plague');
  assert.deepEqual(t.leaves, ['plague', 'plague', 'plague']);

  // A bonded pair is discarded along with the infection (the tree heads to Pandemic fresh).
  const u = emptyTree();
  for (const k of ['spikes', 'spikes', null]) treeStep(u, k);
  assert.ok(u.complexes[0], 'a pair bonded first');
  treeStep(u, 'plague');
  assert.deepEqual(u.leaves, ['plague', 'plague']);
  assert.equal(u.complexes[0], null, 'the bonded pair is wiped by the infection');

  // The very first leaf ever is unaffected: plague just becomes your main, as before.
  const v = emptyTree();
  treeStep(v, 'plague');
  assert.deepEqual(v.leaves, ['plague']);
});

test('finals: Pandemic, Blight, Leviathan, Mirror, then by category; ties go to the main (owner order)', () => {
  assert.equal(finalKindOf(['plague', 'plague', 'plague', 'plague']), 'pandemic');
  assert.equal(finalKindOf(['spikes', 'parasite', 'spikes', 'glow']), 'blight');
  assert.equal(finalKindOf(['shell', 'shell', 'shell', 'shell']), 'leviathan');
  assert.equal(finalKindOf(['spikes', 'glow', 'spikes', 'glow']), 'mirror');
  assert.equal(finalKindOf(['spikes', 'glow', 'glow', 'spikes']), 'mirror', 'the same pair either way round');
  assert.equal(finalKindOf(['spikes', 'leech', 'spikes', 'glow']), 'spear');
  assert.equal(finalKindOf(['shell', 'tendrils', 'shell', 'spores']), 'bastion');
  assert.equal(finalKindOf(['cleanser', 'glow', 'cleanser', 'tendrils']), 'garden');
  assert.equal(finalKindOf(['shell', 'leech', 'tendrils', 'leech']), 'bastion', 'attack and defence tie: the main decides');
  assert.equal(finalKindOf(['cleanser', 'leech', 'cleanser', 'leech']), 'mirror');
  assert.equal(finalKindOf(['cleanser', 'leech', 'leech', 'leech']), 'spear', 'supports can outweigh the main');
  assert.equal(mainOf(['spikes', 'glow']), 'spikes');
});

test('hyper-mutations: main + main and main + support have their own ability; two supports only add up', () => {
  for (const main of ['spikes', 'shell', 'cleanser']) {
    assert.ok(complexOf(main, main).ability, `${main} twice`);
    for (const sup of ['glow', 'tendrils', 'leech', 'spores']) {
      const h = complexOf(main, sup);
      assert.ok(h.ability, `${main} + ${sup}`);
      assert.ok(!h.name.includes('-'), h.name);
    }
  }
  assert.equal(complexOf('plague', 'plague').ability, 'outbreak');
  const two = complexOf('glow', 'tendrils');
  assert.equal(two.ability, undefined);
  assert.ok(two.effects.lure > 0 && two.effects.tendril > 0);
  const abilities = new Set();
  for (const main of ['spikes', 'shell', 'cleanser']) for (const k of [main, 'glow', 'tendrils', 'leech', 'spores']) abilities.add(complexOf(main, k).ability);
  assert.equal(abilities.size, 15, 'every one different');
  assert.equal(complexName('spikes', 'parasite'), 'Happy Parasite', 'tamed, not blighted (owner round 5)');
  assert.equal(complexName('spikes', 'frenzy'), 'Happy Frenzy');
  assert.ok(Math.abs(complexOf('spikes', 'spikes').effects.thorns - 1.5 * KIND_EFFECTS.spikes.thorns) < 1e-9);
});

test('happy parasite and happy frenzy lose their drawback; same-kind and parasite+frenzy pairs are debuffs (owner round 5)', () => {
  for (const main of ['spikes', 'shell', 'cleanser']) {
    const hp = complexOf(main, 'parasite');
    assert.equal(hp.name, 'Happy Parasite');
    assert.equal(hp.toxic, false);
    assert.equal(hp.effects.parasite, 0, 'no extra hunger on its host');
    assert.ok(hp.effects.leech > 0, 'quietly feeds the group instead');
    const hf = complexOf(main, 'frenzy');
    assert.equal(hf.name, 'Happy Frenzy');
    assert.equal(hf.toxic, false);
    assert.ok(hf.effects.armour > 0, 'tougher for it');
  }
  const hive = complexOf('parasite', 'parasite');
  assert.equal(hive.name, 'Hive');
  assert.equal(hive.toxic, true);
  assert.ok(hive.effects.frailty > 0, 'a debuff, not a reward');
  const rabid = complexOf('frenzy', 'frenzy');
  assert.equal(rabid.name, 'Rabid');
  assert.ok(rabid.effects.drift < 0, 'wanders off sooner: a debuff');
  const ravager = complexOf('parasite', 'frenzy');
  assert.equal(ravager.name, 'Ravager');
  assert.ok(ravager.effects.frailty > 0, 'a debuff');
});

test('the tree bonds a pair at the next reorganize and the final after that', () => {
  const t = emptyTree();
  const steps = ['spikes', 'glow', 'spikes', 'leech', null, null].map((k) => treeStep(t, k));
  assert.equal(steps[2].complexes[0].name, 'Angler');
  assert.equal(steps[4].complexes[0].name, 'Bloodletter');
  assert.equal(steps[5].final.kind, 'spear');
  assert.equal(t.leaves.length, DNA_LEAVES);
  const L = emptyTree();
  for (const k of ['cleanser', 'cleanser', 'cleanser', 'cleanser', null, null]) treeStep(L, k);
  assert.equal(L.final.name, 'Cleanser Leviathan');
});

test('carriers: the first main written withers the other mains; plague carriers stay', () => {
  const s = makeSim();
  const shell = s.spawnCarrier(3000, 3000, 40, 0, mutationOfKind('shell').seed);
  const plague = s.spawnCarrier(3500, 3000, 40, 0, mutationOfKind('plague').seed);
  const spikes = s.spawnCarrier(4000, 3000, 40, 0, mutationOfKind('spikes').seed);
  assert.ok(s.addToDNA(mutationOfKind('spikes')));
  assert.ok(shell.dying);
  assert.ok(!plague.dying && !spikes.dying);
});

test('births: the top of each branch; Pandemic births only plague', () => {
  const s = makeSim({ mutantChance: 1, maxCells: 200 });
  s.addToDNA(mutationOfKind('spikes'));
  s.addToDNA(mutationOfKind('glow'));
  s.addToDNA(mutationOfKind('spikes'));
  s.bondDNA();
  assert.deepEqual(birthPool(s.dna).map((m) => m.name ?? m.kind), ['Angler', 'spikes']);
  const p = makeSim({ mutantChance: 0, maxCells: 200 });
  tree(p, 'plague', 'plague', 'plague', 'plague');
  assert.equal(p.activeFinal, 'pandemic');
  p.main.growth = 1;
  p.step(1 / 60, MAIN);
  assert.equal(p.cells.at(-1).mutation?.kind, 'plague', 'even with no mutant chance');
});

test('Spear: a wedge ahead of you; right click lunges it at the pointer', () => {
  const s = makeSim();
  for (let i = 0; i < 6; i++) s.spawnExtra(500 + i, 520);
  tree(s, 'spikes', 'leech', 'spikes', 'glow');
  assert.equal(s.activeFinal, 'spear');
  run(s, 2, { ...MAIN, heading: 0 });
  const ahead = dups(s).filter((c) => c.x > 500).length;
  assert.ok(ahead >= 5, `the wedge is ahead (${ahead})`);
  press(s, 1200, 500);
  assert.ok(s.lunge);
  run(s, 0.6);
  assert.ok(dups(s).some((c) => c.x > 800), 'they shoot out');
  assert.ok(s.drainEvents().some((e) => e.type === 'ability' && e.final === 'spear'));
});

test('Bastion: hold to close the ring; hunters are pushed out and the main cell is not hurt', () => {
  const s = makeSim();
  for (let i = 0; i < 8; i++) s.spawnExtra(500, 520 + i);
  tree(s, 'shell', 'tendrils', 'shell', 'spores');
  assert.equal(s.activeFinal, 'bastion');
  s.setAbility(true, 500, 500);
  run(s, 0.5);
  const h = s.spawnEnemy('hunter', 520, 500, 80, false);
  h.home = h.units = 80;
  run(s, 1);
  assert.ok(s.bastionClosed);
  assert.ok(Math.hypot(h.x - 500, h.y - 500) > s.bastionRadius(), 'pushed out');
  assert.ok(!s.drainEvents().some((e) => e.type === 'hurt'));
});

test('Garden: plant the group at the pointer; it stays, feeds and heals there; click again calls it home', () => {
  const s = makeSim();
  for (let i = 0; i < 5; i++) s.spawnExtra(500, 520 + i);
  tree(s, 'cleanser', 'glow', 'cleanser', 'tendrils');
  const d = dups(s)[0];
  d.hunger = 0.35;
  press(s, 1100, 500);
  assert.ok(s.plant);
  run(s, 4);
  assert.ok(dups(s).every((c) => Math.hypot(c.x - 1100, c.y - 500) < 300), 'planted');
  assert.ok(d.hunger < 0.35);
  run(s, 1);
  press(s);
  assert.equal(s.plant, null);
});

test('Leviathan (owner): no duplicates, one big body that never divides; bites and time take mass; engulf eats bigger', () => {
  const s = makeSim();
  for (let i = 0; i < 6; i++) s.spawnExtra(500, 520 + i);
  const r0 = s.main.radius;
  tree(s, 'spikes', 'spikes', 'spikes', 'spikes');
  assert.equal(s.dna.final.name, 'Spikes Leviathan');
  run(s, 1);
  assert.equal(dups(s).length, 0);
  assert.ok(s.main.radius > r0 * 1.3, 'bigger');
  const m0 = s.leviathan.mass;
  s.main.growth = 1;
  run(s, 2);
  assert.equal(dups(s).length, 0, 'never divides');
  assert.ok(s.leviathan.mass < m0 + 0.2);
  const mass = s.leviathan.mass;
  run(s, 10);
  assert.ok(s.leviathan.mass < mass, 'drains');
  const prey = s.spawnEnemy('prey', 500 + s.main.radius * 1.4, 500, (s.main.radius * 0.9) / s.scale);
  press(s);
  run(s, 0.5);
  assert.ok(prey.dying, 'the open mouth swallows it');
});

test('Mirror: half the group mirrors you; right click swaps you to your mirror image', () => {
  const s = makeSim();
  for (let i = 0; i < 6; i++) s.spawnExtra(500, 520 + i);
  tree(s, 'spikes', 'glow', 'spikes', 'glow');
  assert.equal(s.activeFinal, 'mirror');
  const moving = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
  for (let i = 0; i < 120; i++) {
    moving.x += 4;
    s.step(1 / 60, moving);
  }
  assert.ok(s.mirrorPivot.x < moving.x - 50, 'the mirror point trails behind');
  s.setAbility(true, 0, 0);
  s.step(1 / 60, moving);
  const tp = s.drainEvents().find((e) => e.type === 'teleport');
  assert.ok(tp && tp.x < moving.x, 'jumps back to the mirror image');
});

test('Pandemic: Outbreak bursts the plague duplicates; enemies near catch it and come back as yours', () => {
  const s = makeSim({ maxCells: 200 });
  tree(s, 'plague', 'plague', 'plague', 'plague');
  const p = s.spawnExtra(600, 500);
  s.setMutation(p, mutationOfKind('plague'));
  p.toxicLife = 1e6;
  const e = s.spawnEnemy('prey', 640, 500, 10);
  press(s);
  assert.equal(p.state, 'dying');
  assert.ok(e.plagued > 0);
  const before = dups(s).length;
  run(s, s.config.outbreakTime + 0.2);
  assert.ok(e.dying);
  assert.ok(dups(s).length > before && dups(s).some((c) => c.mutation?.kind === 'plague'));
});

test('Blight: duplicates ride enemies; Harvest bursts the ridden ones into new duplicates', () => {
  const s = makeSim({ maxCells: 200 });
  for (let i = 0; i < 3; i++) s.spawnExtra(500, 520 + i);
  tree(s, 'spikes', 'parasite', 'spikes', 'frenzy');
  assert.equal(s.activeFinal, 'blight');
  const e = s.spawnEnemy('prey', 650, 500, 60);
  e.home = 60;
  run(s, 1);
  assert.ok(dups(s).some((c) => c.ride === e), 'a rider');
  const before = dups(s).length;
  press(s);
  assert.ok(e.dying);
  assert.ok(dups(s).length > before);
});

test('hyper abilities: Quils auto-shoots nearby enemies, Fortress wall, Halo keeps toxic water off, Outbreak daughters, Purger cures', () => {
  const s = makeSim();
  const q = s.spawnExtra(700, 500);
  s.setMutation(q, complexOf('spikes', 'spikes'));
  const small = s.spawnEnemy('prey', 720, 500, 4);
  run(s, 1);
  assert.ok(small.dying, 'quills: automatic, and this one was small enough to kill outright');

  const s2 = makeSim();
  const q2 = s2.spawnExtra(700, 500);
  s2.setMutation(q2, complexOf('spikes', 'spikes'));
  const big = s2.spawnEnemy('prey', 720, 500, q2.radius * 3);
  const before = big.radius;
  run(s2, 1);
  assert.ok(big.radius < before && !big.dying, 'too big to kill outright: shrunk instead');

  const w = makeSim();
  const f = w.spawnExtra(600, 500);
  w.setMutation(f, complexOf('shell', 'shell'));
  w.spawnEnemy('hunter', 700, 500, 60, false);
  run(w, 0.2);
  assert.ok(f.walled > 0);

  const o = makeSim({ maxCells: 200 });
  const b = o.spawnExtra(600, 500);
  o.setMutation(b, complexOf('plague', 'plague'));
  b.toxicLife = 1e6;
  b.growth = 1;
  o.step(1 / 60, MAIN);
  assert.ok(o.cells.some((c) => c !== b && c.mutation === b.mutation && c.growth >= 0.5), 'daughters ready to divide');

  const c = makeSim();
  const purger = c.spawnExtra(600, 500);
  c.setMutation(purger, complexOf('cleanser', 'leech'));
  const sick = c.spawnExtra(560, 500);
  c.setMutation(sick, mutationOfKind('parasite'));
  sick.toxicLife = 1e6;
  c.spawnEnemy('prey', 600, 500, 3);
  run(c, 0.2);
  assert.equal(isToxic(sick.mutation), false, 'cured by the kill');
});

test('Halo draws toxic enemies in and converts what it catches into a duplicate (owner round 5)', () => {
  const s = makeSim();
  const halo = s.spawnExtra(600, 500);
  s.setMutation(halo, complexOf('cleanser', 'glow'));
  const toxicEnemy = s.spawnEnemy('toxic', 650, 500, 6);
  const before = s.aliveCount;
  run(s, 2);
  assert.ok(toxicEnemy.dying, 'caught and converted');
  assert.equal(s.aliveCount, before + 1, 'became a new duplicate');
});

test('Mender shares hunger between nearby duplicates instead of a single periodic full feed (owner round 5)', () => {
  const s = makeSim();
  const mender = s.spawnExtra(600, 500);
  s.setMutation(mender, complexOf('cleanser', 'tendrils'));
  const hungry = s.spawnExtra(610, 500);
  hungry.hunger = 0.9;
  mender.hunger = 0;
  run(s, 2);
  assert.ok(hungry.hunger < 0.9 && mender.hunger > 0, 'hunger evened out between them');
});

test('a reorganize writes the most carried allowed kind and reports bonds', () => {
  const s = makeSim();
  const [a, b, c] = [s.spawnExtra(520, 500), s.spawnExtra(530, 500), s.spawnExtra(540, 500)];
  s.setMutation(a, mutationOfKind('spikes'));
  s.setMutation(b, mutationOfKind('spikes'));
  s.setMutation(c, mutationOfKind('shell'));
  s.extraEaten = 1e6;
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), true);
  run(s, 1.5);
  assert.deepEqual(s.dna.leaves, ['spikes']);
  assert.equal(TOXIC_KINDS.length, 3);
});

test('entry 117: no reorganizing after the final; the Leviathan is far larger than a main cell', () => {
  const s = makeSim();
  const plain = s.main.radius;
  tree(s, 'spikes', 'spikes', 'spikes', 'spikes');
  assert.ok(s.dna.final, 'a final');
  for (let i = 0; i < 6; i++) s.spawnExtra(s.main.x + 20, s.main.y);
  s.extraEaten = 1e6;
  run(s, 2);
  assert.equal(s.groupReady, false, 'never ready after the final');
  assert.ok(s.main.radius > plain * 4, `${plain.toFixed(1)} -> ${s.main.radius.toFixed(1)}`);
});
