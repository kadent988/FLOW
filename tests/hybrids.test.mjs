// The mutation tree (entry 115, owner 2026-12-04): four leaves, two complexes, one final hybrid.
// Structure is the owner's idea; names, passives and powers are proposals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';
import {
  mutationOfKind, complexOf, complexName, emptyTree, treeStep, birthPool, finalStrength, finalPowers, kindOf,
  HEALTHY_KINDS, TOXIC_KINDS, RETIRED_KINDS, KIND_EFFECTS, COMPLEX_NAMES, DNA_LEAVES,
} from '../dist/stages/origin/Mutations.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, duplicateScale: 1, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, despawnDistance: 1e9, zonesOn: false, currentsOn: false, hungerRates: [0], idleForageRange: 0, hunterIgnoreBelow: 0 };

function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}
function leaves(s, ...kinds) {
  s.clearDNA();
  for (const k of kinds) assert.ok(s.addToDNA(mutationOfKind(k)));
}
const ACTIVE = [...HEALTHY_KINDS, ...TOXIC_KINDS];

test('kinds: five healthy and three toxic in the world; retired kinds never come from a seed', () => {
  assert.deepEqual([...HEALTHY_KINDS].sort(), ['cleanser', 'glow', 'shell', 'spikes', 'tendrils']);
  assert.deepEqual([...TOXIC_KINDS].sort(), ['frenzy', 'parasite', 'plague']);
  for (let seed = 1; seed < 400; seed++) {
    assert.ok(!RETIRED_KINDS.includes(kindOf(seed * 7777, false)));
    assert.ok(!RETIRED_KINDS.includes(kindOf(seed * 7777, true)));
  }
  // The merges: spikes took in flagella, shell camouflage, glow magnet.
  assert.ok(KIND_EFFECTS.spikes.thorns > 0 && KIND_EFFECTS.spikes.speed > 0);
  assert.ok(KIND_EFFECTS.shell.extraLife > 0 && KIND_EFFECTS.shell.camo > 0);
  assert.ok(KIND_EFFECTS.glow.lure > 0 && KIND_EFFECTS.glow.magnet > 0);
});

test('every pair of active kinds has its own name, whichever order', () => {
  const names = new Set();
  for (const [i, a] of ACTIVE.entries()) for (const b of ACTIVE.slice(i)) {
    const n = complexName(a, b);
    assert.equal(n, complexName(b, a));
    assert.ok(!n.includes('-'), `${a}+${b} has a real name`);
    names.add(n);
  }
  assert.equal(names.size, 36);
  assert.equal(Object.keys(COMPLEX_NAMES).length, 36);
});

test('complexes: both parents together; one kind twice is 1.5x; a healthy kind tames a toxin; two toxins stay toxic', () => {
  const thornback = complexOf('spikes', 'spikes');
  assert.equal(thornback.name, 'Thornback');
  assert.ok(Math.abs(thornback.effects.thorns - 1.5 * KIND_EFFECTS.spikes.thorns) < 1e-9);
  const urchin = complexOf('shell', 'spikes');
  assert.deepEqual(urchin.pair, ['spikes', 'shell']);
  assert.ok(urchin.effects.thorns > 0 && urchin.effects.extraLife > 0);
  const vaccine = complexOf('plague', 'cleanser');
  assert.equal(vaccine.toxic, false, 'tamed');
  assert.equal(vaccine.kind, 'cleanser', 'looks like its healthy kind');
  assert.ok(vaccine.effects.plague > 0 && vaccine.effects.hunger > 0, 'keeps the drawback');
  assert.equal(complexOf('plague', 'frenzy').toxic, true);
});

test('the tree: a leaf per reorganize, a full pair bonds at the next, the complexes bond into the final hybrid after that', () => {
  const t = emptyTree();
  const steps = ['spikes', 'shell', 'glow', 'glow', null, null].map((k) => treeStep(t, k));
  assert.equal(steps[0].leaf, 'spikes');
  assert.equal(steps[1].complexes.length, 0, 'a pair bonds only at the reorganize after it fills');
  assert.equal(steps[2].complexes[0].name, 'Urchin');
  assert.equal(steps[3].complexes.length, 0);
  assert.equal(steps[4].complexes[0].name, 'Beacon');
  assert.equal(steps[4].final, null);
  assert.equal(steps[5].final.name, 'Urchin Beacon');
  assert.equal(t.leaves.length, DNA_LEAVES);
  assert.equal(treeStep(t, 'tendrils').leaf, null, 'no room after four leaves');
  const same = emptyTree();
  for (const k of ['spikes', 'spikes', 'spikes', 'spikes', null, null]) treeStep(same, k);
  assert.equal(same.final.name, 'Great Thornback');
});

test('final hybrid strength: a kind counts by its share of the leaves, four of one kind is 1.5x', () => {
  assert.equal(finalStrength(1), 0.25);
  assert.equal(finalStrength(2), 0.5);
  assert.equal(finalStrength(4), 1.5);
  const t = emptyTree();
  for (const k of ['shell', 'shell', 'shell', 'shell', null, null]) treeStep(t, k);
  const mixed = emptyTree();
  for (const k of ['shell', 'glow', 'spikes', 'cleanser', null, null]) treeStep(mixed, k);
  assert.ok(finalPowers(t.final).main.armour > 4 * finalPowers(mixed.final).main.armour);
});

test('births: the main cell births the top of each branch, a complex once its pair bonded', () => {
  const s = makeSim({ mutantChance: 1, maxCells: 200 });
  leaves(s, 'spikes', 'shell', 'glow');
  s.bondDNA();
  assert.deepEqual(birthPool(s.dna).map((m) => m.name ?? m.kind), ['Urchin', 'glow']);
  assert.deepEqual(s.unlocked.map((m) => m.name ?? m.kind), ['Urchin', 'glow']);
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    s.main.growth = 1;
    s.step(1 / 60, MAIN);
    const d = s.cells.at(-1);
    if (!d.isMain && d.mutation) seen.add(d.mutation.name ?? d.mutation.kind);
  }
  assert.ok(seen.has('Urchin') && seen.has('glow'));
});

test('a tamed complex duplicate is not infected; a toxic+toxic one is', () => {
  const s = makeSim({ mutantChance: 1, maxCells: 200 });
  leaves(s, 'cleanser', 'plague');
  s.bondDNA();
  s.main.growth = 1;
  s.step(1 / 60, MAIN);
  const d = s.cells.at(-1);
  assert.equal(d.mutation.name, 'Vaccine');
  assert.equal(isToxic(d.mutation), false);
  leaves(s, 'plague', 'frenzy');
  s.bondDNA();
  s.main.growth = 1;
  s.step(1 / 60, MAIN);
  assert.equal(isToxic(s.cells.at(-1).mutation), true);
});

test('passives: every leaf gives every duplicate a weak version, stacking with copies; the main cell is untouched until the final hybrid', () => {
  const s = makeSim();
  const d = s.spawnExtra(530, 500);
  leaves(s, 'shell');
  const one = s.effects(d).armour;
  leaves(s, 'shell', 'shell');
  assert.ok(one > 0 && Math.abs(s.effects(d).armour - 2 * one) < 1e-9);
  assert.ok(s.effects(d).armour < 0.5, 'weak');
  assert.equal(s.effects(s.main).armour, 0);
});

test('the final hybrid acts on the main cell: spikes let it eat nearer its size, shell softens hits, glow lures', () => {
  const s = makeSim();
  const plain = s.eatRatioFor(s.main);
  leaves(s, 'spikes', 'spikes', 'spikes', 'spikes');
  s.bondDNA();
  s.bondDNA();
  assert.equal(s.dna.final.name, 'Great Thornback');
  assert.ok(s.eatRatioFor(s.main) < plain);
  assert.ok(s.effects(s.main).thorns > 0);
  leaves(s, 'shell', 'glow', 'shell', 'glow');
  s.bondDNA();
  s.bondDNA();
  assert.equal(s.dna.final.name, 'Great Pearl');
  assert.ok(s.effects(s.main).armour > 0 && s.effects(s.main).lure > 0 && s.effects(s.main).magnet > 0);
});

test('a reorganize bonds and reports it: the fuse event names new complexes and the final hybrid', () => {
  const s = makeSim();
  leaves(s, 'glow', 'tendrils');
  const d = s.spawnExtra(530, 500);
  s.extraEaten = 1e6;
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), true);
  for (let i = 0; i < 90; i++) s.step(1 / 60, MAIN);
  const fuse = s.drainEvents().find((e) => e.type === 'fuse');
  assert.deepEqual(fuse.hybrids, ['Siren']);
  assert.equal(fuse.finalHybrid, null);
  assert.ok(d);
});
