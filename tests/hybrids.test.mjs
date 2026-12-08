// The mutation tree, round 4 (entries 115-116, owner 2026-12-04): one main per run, supports, four
// leaves, hyper-mutations with their own abilities, and seven final hybrids. Owner rules are tested
// as rules; names and numbers are proposals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';
import {
  mutationOfKind, complexOf, complexName, emptyTree, treeStep, birthPool, birthShares, rollBirth, kindOf, canWriteLeaf, pickLeaf, finalKindOf, mainOf,
  HEALTHY_KINDS, TOXIC_KINDS, RETIRED_KINDS, MAIN_KINDS, SUPPORT_KINDS, KIND_EFFECTS, CATEGORY, DNA_LEAVES,
} from '../dist/stages/origin/Mutations.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { fuseNeedsMutation: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, duplicateScale: 1, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, despawnDistance: 1e9, zonesOn: false, currentsOn: false, hungerRates: [0], idleForageRange: 0, hunterIgnoreBelow: 0, bossOnFinal: false };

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

test('kinds: four mains, seven supports (antibody added 2026-12-08), every healthy kind has a category; retired kinds never come from a seed', () => {
  assert.deepEqual([...MAIN_KINDS].sort(), ['cleanser', 'plague', 'shell', 'spikes']);
  assert.deepEqual([...SUPPORT_KINDS].sort(), ['antibody', 'frenzy', 'glow', 'leech', 'parasite', 'spores', 'tendrils']);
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

test('acquisition (roadmap 0.19): a kind already written is written again only if it is the only mutated kind', () => {
  // Owner's example: main is spikes; 2 spikes + 1 glow at reorganize writes glow.
  assert.equal(pickLeaf(['spikes'], new Map([['spikes', 2], ['glow', 1]])), 'glow');
  assert.equal(pickLeaf(['spikes'], new Map([['spikes', 3]])), 'spikes', 'only spikes: spikes again');
  assert.equal(pickLeaf(['spikes', 'glow'], new Map([['glow', 4], ['spikes', 1]])), null, 'both written, two kinds present: nothing');
  assert.equal(pickLeaf(['spikes'], new Map([['spikes', 2], ['shell', 1]])), null, 'shell present (not writable) still blocks repeating spikes');
  assert.equal(pickLeaf(['spikes'], new Map([['glow', 1], ['tendrils', 3], ['spikes', 9]])), 'tendrils', 'most common new kind');
  assert.equal(pickLeaf(['spikes'], new Map([['spikes', 0], ['glow', 1]])), 'glow', 'zero counts are not present');
  assert.equal(pickLeaf([], new Map()), null, 'no mutated duplicates');
});

test('birth shares (roadmap 0.19): a leaf is 25% of births, a hyper 50% replacing its two leaves, the rest plain', () => {
  const t = emptyTree();
  assert.deepEqual(birthShares(t), [], 'empty DNA: all plain');
  treeStep(t, 'spikes');
  assert.deepEqual(birthShares(t).map((b) => [b.mutation.kind, b.share]), [['spikes', 0.25]]);
  treeStep(t, 'glow');
  treeStep(t, 'leech'); // the first pair bonds, then leech is written
  const s = birthShares(t);
  assert.equal(s.length, 2);
  assert.equal(s[0].mutation.pair?.join('+'), 'spikes+glow', 'the hyper');
  assert.equal(s[0].share, 0.5);
  assert.deepEqual([s[1].mutation.kind, s[1].share], ['leech', 0.25]);
  assert.ok(!s.some((b) => !b.mutation.pair && (b.mutation.kind === 'spikes' || b.mutation.kind === 'glow')), 'its leaves are no longer birthed');
  // The weighted roll: [0, 0.5) the hyper, [0.5, 0.75) leech, the rest plain.
  assert.equal(rollBirth(s, 0.49), s[0].mutation);
  assert.equal(rollBirth(s, 0.6), s[1].mutation);
  assert.equal(rollBirth(s, 0.8), null);
  // Over many births the shares hold.
  const sim = makeSim({ maxCells: 400 }, 3);
  sim.addToDNA(mutationOfKind('spikes'));
  let mutated = 0;
  const N = 300;
  for (let i = 0; i < N; i++) {
    const before = sim.cells.length;
    sim.main.growth = 1;
    sim.step(1 / 60, MAIN);
    const d = sim.cells.at(-1);
    if (sim.cells.length > before && d.mutation?.kind === 'spikes') mutated++;
    for (const c of sim.cells) if (!c.isMain) c.state = 'dying';
    sim.cells = sim.cells.filter((c) => c.isMain);
  }
  assert.ok(mutated > N * 0.15 && mutated < N * 0.35, `one leaf ≈ 25% mutated, got ${mutated}/${N}`);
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

  // A bonded pair becomes Outbreak (owner 2026-12-08: plague replaces hyper-mutations with Outbreak).
  const u = emptyTree();
  for (const k of ['spikes', 'spikes', null]) treeStep(u, k);
  assert.ok(u.complexes[0], 'a pair bonded first');
  treeStep(u, 'plague');
  assert.deepEqual(u.leaves, ['plague', 'plague']);
  assert.equal(u.complexes[0]?.name, 'Outbreak', 'the bonded pair becomes Outbreak');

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

test('hyper-mutations: main + main and main + support have their own ability; two supports add up and get a small ability', () => {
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
  assert.equal(two.ability, 'whirl'); // owner 2026-12-08: support pairs get small abilities
  assert.ok(two.effects.lure > 0 && two.effects.tendril > 0);
  const abilities = new Set();
  for (const main of ['spikes', 'shell', 'cleanser']) for (const k of [main, 'glow', 'tendrils', 'leech', 'spores']) abilities.add(complexOf(main, k).ability);
  assert.equal(abilities.size, 15, 'every one different');
  assert.equal(complexName('spikes', 'parasite'), 'Happy Parasite', 'tamed, not blighted (owner round 5)');
  assert.equal(complexName('spikes', 'frenzy'), 'Happy Frenzy');
  assert.ok(Math.abs(complexOf('spikes', 'spikes').effects.thorns - 1.5 * KIND_EFFECTS.spikes.thorns) < 1e-9);
});

test('happy parasite and happy frenzy: one mutation each, whatever healthy kind tamed it (owner 2026-12-07)', () => {
  const ref = { parasite: complexOf('spikes', 'parasite'), frenzy: complexOf('spikes', 'frenzy') };
  for (const healthy of ['spikes', 'shell', 'cleanser', 'glow', 'tendrils', 'leech', 'spores']) {
    for (const tox of ['parasite', 'frenzy']) {
      const h = complexOf(healthy, tox);
      assert.equal(h.name, tox === 'parasite' ? 'Happy Parasite' : 'Happy Frenzy', `${healthy} + ${tox}`);
      assert.equal(h.toxic, false);
      assert.equal(h.kind, tox, 'its look and kind are the toxic support\'s');
      assert.equal(h.seed, ref[tox].seed);
      assert.deepEqual(h.effects, ref[tox].effects, 'the same effects whatever tamed it');
      assert.equal(h.ability, tox === 'parasite' ? 'latch' : 'picky');
    }
  }
  assert.equal(ref.parasite.effects.parasite, 0, 'no extra hunger on a host');
  assert.ok(ref.frenzy.effects.armour > 0, 'tougher for it');
  assert.ok(!complexName('glow', 'parasite').startsWith('Blighted'), 'no more Blighted X');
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
  const s = makeSim({ leafBirthShare: 1, maxCells: 200 });
  s.addToDNA(mutationOfKind('spikes'));
  s.addToDNA(mutationOfKind('glow'));
  s.addToDNA(mutationOfKind('spikes'));
  s.bondDNA();
  assert.deepEqual(birthPool(s.dna).map((m) => m.name ?? m.kind), ['Angler', 'spikes']);
  const p = makeSim({ leafBirthShare: 0, hyperBirthShare: 0, maxCells: 200 });
  tree(p, 'plague', 'plague', 'plague', 'plague');
  assert.equal(p.activeFinal, 'pandemic');
  p.main.growth = 1;
  p.step(1 / 60, MAIN);
  assert.equal(p.cells.at(-1).mutation?.kind, 'plague', 'even with no birth shares');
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

// --- Hyper abilities from the owner's worksheet (design/HYPER_PAIRS.md, 2026-12-07) -------------

test('Harpoon clings to an enemy and lowers its size; Happy Parasite drains one and feeds the group', () => {
  const s = makeSim();
  const h = s.spawnExtra(600, 500);
  s.setMutation(h, complexOf('spikes', 'tendrils'));
  const prey = s.spawnEnemy('prey', 640, 500, 30);
  const before = prey.radius;
  run(s, 2);
  assert.equal(h.towing, prey, 'clinging to it');
  assert.ok(prey.dying || prey.radius < before * 0.8, `${before.toFixed(1)} -> ${prey.radius.toFixed(1)}`);

  const p = makeSim();
  const hp = p.spawnExtra(600, 500);
  p.setMutation(hp, complexOf('shell', 'parasite'));
  const other = p.spawnExtra(560, 500);
  other.hunger = 0.8;
  const big = p.spawnEnemy('prey', 640, 500, 30);
  const was = big.radius;
  run(p, 2);
  assert.equal(hp.host ?? null, null, 'it never takes a duplicate host');
  assert.ok(big.radius < was, 'drained');
  assert.ok(other.hunger < 0.8, 'the group is fed');
});

test('Bloodletter: the bleeding feeds the group', () => {
  const s = makeSim();
  const b = s.spawnExtra(600, 500);
  s.setMutation(b, complexOf('spikes', 'leech'));
  const other = s.spawnExtra(560, 500);
  const e = s.spawnEnemy('hunter', 950, 950, 60, false);
  e.bleed = 5;
  other.hunger = 0.8;
  run(s, 1);
  assert.ok(other.hunger < 0.8);
});

test('Burr bursts into spiked spores that hatch as spikes duplicates', () => {
  const s = makeSim({ maxCells: 50 });
  const b = s.spawnExtra(600, 500);
  s.setMutation(b, complexOf('spikes', 'spores'));
  b.state = 'dying';
  b.deathTime = 0;
  s['onDeath'](b, 'hunter');
  assert.equal(s.spores.filter((x) => x.m?.kind === 'spikes').length, s.config.burrSpores);
  run(s, s.config.sporeHatch + 0.5);
  assert.ok(dups(s).filter((c) => c.mutation?.kind === 'spikes').length >= s.config.burrSpores, 'hatched as spikes');
});

test('Pearl draws hunters and they bounce off it', () => {
  const s = makeSim();
  const p = s.spawnExtra(600, 500);
  s.setMutation(p, complexOf('shell', 'glow'));
  const hunter = s.spawnEnemy('hunter', 800, 500, p.radius * 4, false);
  run(s, 4);
  assert.ok(!p.dying && p.state !== 'dying', 'never eaten');
  assert.ok(Math.hypot(hunter.x - p.x, hunter.y - p.y) < 400, 'drawn to it');
});

test('Coral: duplicates near it charge a spare life', () => {
  const s = makeSim();
  const c = s.spawnExtra(600, 500);
  s.setMutation(c, complexOf('shell', 'tendrils'));
  const o = s.spawnExtra(620, 500);
  run(s, 3);
  assert.ok(o.lifeCharge > 0);
});

test('Clam feeds on the hunter it holds', () => {
  const s = makeSim();
  const c = s.spawnExtra(600, 500);
  s.setMutation(c, complexOf('shell', 'leech'));
  const h = s.spawnEnemy('hunter', 600, 500, 40, false);
  h.x = c.x + h.radius + c.radius * 0.5;
  const was = h.units;
  run(s, 1);
  assert.equal(c.towing, h);
  assert.ok(h.units < was, 'drained while held');
});

test('Cocoon spores kill what eats them; Seedbed spores make it yours', () => {
  for (const [sup, convert] of [['shell', false], ['cleanser', true]]) {
    const s = makeSim({ maxCells: 50 });
    const c = s.spawnExtra(600, 500);
    s.setMutation(c, complexOf(sup, 'spores'));
    const e = s.spawnEnemy('prey', 750, 500, 5);
    run(s, 0.1);
    assert.equal(s.baits.length, s.config.baitCount, `${sup}: launched`);
    assert.ok(s.baits.every((b) => b.convert === convert));
    const before = s.aliveCount;
    s.baits[0].x = e.x;
    s.baits[0].y = e.y;
    s.baits[0].vx = s.baits[0].vy = 0;
    run(s, 0.05);
    assert.ok(e.dying, 'eaten spore: the enemy dies');
    assert.equal(s.aliveCount > before, convert, convert ? 'it became a duplicate' : 'no duplicate');
  }
});

test('Happy Frenzy only goes after enemies smaller than it', () => {
  const s = makeSim();
  const f = s.spawnExtra(600, 500);
  s.setMutation(f, complexOf('spikes', 'frenzy'));
  f.calmTime = 0;
  const big = s.spawnEnemy('prey', 640, 500, f.radius * 3);
  run(s, 0.2);
  assert.notEqual(f.target, big, 'ignores a bigger one');
  const small = s.spawnEnemy('prey', 560, 500, 2);
  f.calmTime = 0;
  run(s, 0.2);
  assert.equal(f.target, small);
});

test('Hive drains its host; Rabid attacks a healthy mutant; Ravager clings to the main cell and withers every other birth', () => {
  const s = makeSim();
  const host = s.spawnExtra(600, 500);
  const hive = s.spawnExtra(610, 500);
  s.setMutation(hive, complexOf('parasite', 'parasite'));
  hive.toxicLife = 1e6;
  host.hunger = 0;
  run(s, 2);
  assert.equal(hive.host, host);
  assert.ok(host.hunger > 0.02, 'drained');

  const r = makeSim();
  const rabid = r.spawnExtra(600, 500);
  r.setMutation(rabid, complexOf('frenzy', 'frenzy'));
  rabid.toxicLife = 1e6;
  const victim = r.spawnExtra(620, 500);
  r.setMutation(victim, mutationOfKind('glow'));
  run(r, 0.1);
  assert.equal(victim.state, 'dying', 'attacked');

  const v = makeSim({ maxCells: 200 });
  const rav = v.spawnExtra(700, 700);
  v.setMutation(rav, complexOf('parasite', 'frenzy'));
  rav.toxicLife = 1e6;
  run(v, 0.1);
  assert.ok(Math.hypot(rav.x - v.main.x, rav.y - v.main.y) < v.main.radius * 2, 'attached to the main cell');
  let withered = 0;
  for (let i = 0; i < 4; i++) {
    v.main.growth = 1;
    v.step(1 / 60, MAIN);
    if (v.cells.at(-1).state === 'dying') withered++;
  }
  assert.equal(withered, 2, 'every other birth withers');
});

// --- Scale tiers (owner, ORIGIN roadmap 0.22) ------------------------------------

test('no reorganize without a mutation to write; with one it is written, never dull (0.34)', () => {
  const s = makeSim({ fuseNeedsMutation: true });
  const dups = [];
  for (let i = 0; i < 3; i++) dups.push(s.spawnExtra(520 + i * 5, 500));
  s.extraEaten = 1e6;
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), false, 'plain duplicates only');
  s.setMutation(dups[0], mutationOfKind('spikes'));
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), true);
  run(s, 1.5);
  assert.deepEqual(s.dna.leaves, ['spikes']);
});

test('tiers (without mass thresholds): every reorganize is a tier; the summed mass rescales the world; food comes in two ranges (0.28)', () => {
  const s = makeSim({ thresholds: false });
  assert.equal(s.tiersOn, true);
  for (let k = 1; k <= 3; k++) {
    for (let i = 0; i < 4; i++) s.spawnExtra(520 + i * 5, 500);
    s.extraEaten = 1e6;
    s.step(1 / 60, MAIN);
    assert.equal(s.requestFuse(), true);
    run(s, 1.5);
    assert.equal(s.tier, k);
    assert.equal(s.maxStage, k, 'one bigger size class of food and enemies per reorganize');
  }
  assert.ok(s.drainEvents().some((e) => e.type === 'rescale'), 'the world rescales so you keep your size on screen');
  // Owner 2026-12-07: at tier 3, food comes from the tier 2 range (low r) or the tier 3 range (high r).
  const food = (r) => (s.config.nutrientRadius * s.nutrientSize(r)) ** 2 / s.mainScale ** 2;
  const [lo2] = s.spawnRange('food', 2);
  const [, hi3] = s.spawnRange('food', 3);
  assert.ok(Math.abs(food(0) - lo2) < 1e-6, `${food(0)} vs ${lo2}`);
  assert.ok(Math.abs(food(0.999999) - hi3) < 1e-3, `${food(0.999999)} vs ${hi3}`);
});

test('mass thresholds: a reorganize under the threshold keeps the scale and adds the mass of the duplicates; crossing it rescales once (owner 2026-12-08)', () => {
  const s = makeSim();
  assert.equal(s.thresholdsOn, true);
  const before = s.main.mass ?? s.mainUnits;
  for (let i = 0; i < 4; i++) s.spawnExtra(520 + i * 5, 500);
  s.extraEaten = 1e6;
  s.step(1 / 60, MAIN);
  const total = s.groupMass;
  assert.equal(s.reorganizeCrosses, total >= s.threshold);
  assert.equal(s.requestFuse(), true);
  run(s, 1.5);
  assert.equal(s.era, 0, 'below the threshold');
  assert.equal(s.tier, 0);
  assert.ok(!s.drainEvents().some((e) => e.type === 'rescale'), 'no rescale');
  assert.ok(s.top >= total - 1e-6, `top ${s.top} vs total ${total}`);
  // Over the threshold: one era, one rescale, scale back near the start.
  const T = s.threshold;
  s.mainTop = T * 1.5;
  for (let i = 0; i < 4; i++) s.spawnExtra(520 + i * 5, 500);
  s.extraEaten = 1e6;
  s.setMass?.(s.main, T * 1.5);
  s.step(1 / 60, MAIN);
  assert.equal(s.reorganizeCrosses, true);
  assert.equal(s.requestFuse(), true);
  run(s, 1.5);
  assert.equal(s.era, 1, 'one threshold at most');
  assert.ok(s.drainEvents().some((e) => e.type === 'rescale'));
  assert.ok(s.top < T, `top ${s.top} after the reset, threshold ${T}`);
  assert.ok(s.cellCap > 51, 'more duplicates allowed');
  void before;
});

test('spawn ranges grow against you every tier, each kind at its own rate; after the first tier, two ranges spawn (owner 0.29)', () => {
  const s = makeSim();
  assert.deepEqual(s.spawnRange('prey', 0), [20, 50]);
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const [lo1, hi1] = s.spawnRange('prey', 1);
  assert.ok(near(lo1, 24) && near(hi1, 60), 'prey x1.2');
  assert.ok(near(s.spawnRange('food', 1)[1], 27.5), 'food x1.1');
  assert.ok(near(s.spawnRange('hunter', 1)[1], 260), 'hunters x1.3');
  assert.ok(near(s.spawnRange('carrier', 2)[0], 400 * 1.69), 'carriers x1.3');
  const draw = (kind) => {
    const out = [];
    for (let i = 0; i < 400; i++) out.push(s.spawnUnits(kind, 1) ** 2 / s.mainScale ** 2);
    return out;
  };
  for (const m of draw('prey')) assert.ok(m >= 20 - 1e-6 && m <= 50 + 1e-6, 'tier 0: one range');
  s.level = s.era = 2;
  const ms = draw('prey');
  const [plo] = s.spawnRange('prey', 1);
  const [, chi] = s.spawnRange('prey', 2);
  assert.ok(ms.every((m) => m >= plo - 1e-6 && m <= chi + 1e-6), 'from the previous or the current range');
  assert.ok(ms.some((m) => m < s.spawnRange('prey', 2)[0]) && ms.some((m) => m > s.spawnRange('prey', 1)[1]), 'both ranges show up');
});

test('a reorganize leaves food and prey small, places nothing on screen, and the specks clump', () => {
  const s = makeSim({ thresholdRatio: 3.33 }); // this reorganize must cross a threshold
  s.nutrients.push({ x: 1400, y: 1400, vx: 0, vy: 0, phase: 0, size: 0.8 });
  const food = s.nutrients[s.nutrients.length - 1];
  const prey = s.spawnEnemy('prey', 1500, 1400, Math.sqrt(30));
  for (let i = 0; i < 6; i++) s.spawnExtra(520 + i * 5, 500);
  s.extraEaten = 1e6;
  s.step(1 / 60, MAIN);
  const size = food.size;
  const units = prey.units;
  s.requestFuse();
  run(s, 0.6);
  assert.equal(s.tier, 1);
  assert.ok(food.size < size * 0.8, `food is smaller: ${size} -> ${food.size}`);
  assert.ok(prey.units < units * 0.8, `prey is smaller: ${units} -> ${prey.units}`);
  assert.ok(s.outgrown(prey));
  // Two specks side by side become one of their summed mass, once things have settled.
  const speck = (x) => ({ x, y: 900, vx: 0, vy: 0, phase: 0, size: 0.1 });
  const a = speck(900);
  const b = speck(902);
  s.nutrients.push(a, b);
  run(s, 6);
  assert.ok(!s.nutrients.includes(a) || !s.nutrients.includes(b), 'the specks merged');
});

test('the opening reorganize writes no DNA; later ones do (owner 0.28)', () => {
  const s = makeSim();
  const fuse = () => {
    for (let i = 0; i < 3; i++) s.setMutation(s.spawnExtra(520 + i * 5, 500), mutationOfKind('spikes'));
    s.extraEaten = 1e6;
    s.step(1 / 60, MAIN);
    s.requestFuse();
    run(s, 1.5);
  };
  s.introFuse = true;
  fuse();
  assert.equal(s.level, 1);
  assert.equal(s.dna.leaves.filter(Boolean).length, 0, 'no leaf from the intro');
  assert.equal(s.introFuse, false);
  fuse();
  assert.equal(s.dna.leaves.filter(Boolean).length, 1, 'the next one writes a leaf');
});

test('with tiers, traps spawn near your size (0.33.1)', () => {
  const s = makeSim();
  const [, hi] = s.config.spawnMass.trap;
  assert.ok(Math.sqrt(hi) < 2 * Math.sqrt(150), 'a trap is under twice the starting size');
  const units = s.spawnUnits('trap', 1);
  assert.ok(units ** 2 >= s.config.spawnMass.trap[0] * 0.99 && units ** 2 <= hi * 1.01);
});

test('a carrier a reorganize leaves small withers after the view settles (0.33.1)', () => {
  const s = makeSim({ thresholdRatio: 3.33 }); // this reorganize must cross a threshold
  const car = s.spawnCarrier(1500, 1400, Math.sqrt(500));
  for (let i = 0; i < 6; i++) s.spawnExtra(520 + i * 5, 500);
  s.extraEaten = 1e6;
  s.step(1 / 60, MAIN);
  s.requestFuse();
  run(s, 1);
  assert.ok(!car.dying, 'still there as the view pulls back');
  run(s, 6);
  assert.ok(car.dying);
});

