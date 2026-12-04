// ORIGIN 0.5: DNA (6 slots, healthy and toxic alike) and the six hybrids (owner 2026-12-03).
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';
import { mutationOfKind, HYBRIDS, hybridsFor, HEALTHY_KINDS, TOXIC_KINDS } from '../dist/stages/origin/Mutations.js';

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
function dup(s, kind, x = 530, y = 500) {
  const c = s.spawnExtra(x, y);
  if (kind) s.setMutation(c, mutationOfKind(kind));
  return c;
}
function dna(s, ...kinds) {
  s.clearDNA();
  for (const k of kinds) assert.ok(s.addToDNA(mutationOfKind(k)));
}
const live = (s) => s.cells.filter((c) => !c.isMain && c.state !== 'dying');

test('recipes: six hybrids, each made of named mutations, active only with every part', () => {
  assert.equal(HYBRIDS.length, 6);
  const all = new Set([...HEALTHY_KINDS, ...TOXIC_KINDS]);
  for (const h of HYBRIDS) {
    assert.ok(h.recipe.every((k) => all.has(k)), h.kind);
    assert.deepEqual(hybridsFor(h.recipe).includes(h.kind), true);
    assert.equal(hybridsFor(h.recipe.slice(1)).includes(h.kind), false);
  }
  assert.deepEqual(hybridsFor(['flagella', 'frenzy']), ['berserker']);
});

test('DNA: a reorganize writes healthy and toxic mutations alike, at most 6; the main cell births toxic ones infected', () => {
  const s = makeSim({ maxCells: 40 });
  for (const k of ['spikes', 'glow', 'magnet', 'shell', 'leech', 'bloat', 'plague']) dup(s, k);
  s.extraEaten = s.reorganizeNeed;
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), true);
  run(s, 1.2);
  assert.equal(s.genes.length, 6, 'six slots');
  assert.equal(s.unlocked.length, 6);
  assert.ok(s.genes.some((g) => g.mutation.toxic), 'toxic counts as a slot');
  assert.equal(s.addToDNA(mutationOfKind('tendrils')), false, 'full');
  assert.equal(s.addToDNA(mutationOfKind('spikes')), true, 'one already there is fine');
  // Births: with only a toxic entry, newborns of the main cell are infected.
  const t = makeSim({ maxCells: 40, mutantChance: 1 });
  dna(t, 'bloat');
  t.main.growth = 1;
  t.step(1 / 60, MAIN);
  const born = live(t);
  assert.ok(born.length >= 1 && born.every((c) => isToxic(c.mutation) && c.mutation.kind === 'bloat'));
});

test('Purifier: duplicates close together are linked, and none can be infected', () => {
  const s = makeSim();
  dna(s, 'cleanser', 'shell', 'tendrils');
  assert.ok(s.hasHybrid('purifier'));
  const a = dup(s, null, 560, 500);
  const b = dup(s, null, 590, 500);
  run(s, 0.5);
  assert.ok(s.tethered.has(a) && s.tethered.has(b));
  s['infect'](a);
  assert.ok(!isToxic(a.mutation), 'not infected');
  // Without it, the same cell is infected.
  const t = makeSim();
  const c = dup(t, null);
  t['infect'](c);
  assert.ok(isToxic(c.mutation));
});

test('Predator: a predator duplicate dashes out at a killable enemy, kills it, comes back, and the kill feeds all', () => {
  const s = makeSim();
  dna(s, 'spikes', 'flagella', 'leech');
  const cells = [dup(s, null, 540, 500), dup(s, null, 460, 500), dup(s, null, 500, 540)];
  s.giveHybrid(cells[0], 'predator');
  run(s, 0.5);
  for (const c of cells) c.hunger = 0.5;
  const prey = s.spawnEnemy('prey', 800, 500, 4);
  prey.speedMul = 0;
  s.step(1 / 60, MAIN);
  const hunter = cells.find((c) => c.dash);
  assert.equal(hunter, cells[0], 'only the predator duplicate dashes');
  assert.equal(hunter.target, prey);
  let fed = false;
  for (let i = 0; i < 60 * 4 && !prey.dying; i++) s.step(1 / 60, MAIN);
  assert.ok(prey.dying, 'killed');
  fed = cells.every((c) => c.hunger < 0.5);
  assert.ok(fed, 'every duplicate fed');
  s.step(1 / 60, MAIN);
  assert.equal(hunter.state, 'follow', 'comes straight back');
  assert.equal(hunter.dash, false);
});

test('Lantern swarm: hunters never chase lantern duplicates, and they lure prey from far away', () => {
  const s = makeSim();
  dna(s, 'glow', 'camouflage', 'flagella');
  const c = dup(s, null, 700, 500);
  s.giveHybrid(c, 'lantern');
  const h = s.spawnEnemy('hunter', 950, 500, 60, false);
  h.home = h.units = 60;
  run(s, 0.15); // short: the duplicate is still out of formation, the main cell out of the hunter's sight
  const chase = (sim, hunter, cell) => (hunter.vx * (cell.x - hunter.x) + hunter.vy * (cell.y - hunter.y)) / Math.hypot(cell.x - hunter.x, cell.y - hunter.y);
  assert.ok(chase(s, h, c) < s.config.hunterChaseSpeed * 0.05, 'not chasing');
  // Control: without the hybrid the same hunter does chase.
  const t = makeSim();
  const c2 = dup(t, null, 700, 500);
  const h2 = t.spawnEnemy('hunter', 950, 500, 60, false);
  h2.home = h2.units = 60;
  run(t, 0.15);
  assert.ok(chase(t, h2, c2) > t.config.hunterChaseSpeed * 0.15, 'control chases');
  // Prey well beyond the plain lure range drifts in.
  const far = s.config.lureRange * 1.8;
  const p = s.spawnEnemy('prey', c.x, c.y + far, 4);
  p.speedMul = 0;
  const y0 = p.y;
  run(s, 1, MAIN);
  assert.ok(p.y < y0 - 20, `lured ${(y0 - p.y).toFixed(0)}`);
});

test('Berserker: berserker duplicates are frenzied and never hungry; others are not', () => {
  const s = makeSim({ hungerRates: [0.1] });
  dna(s, 'flagella', 'frenzy');
  const c = dup(s, null);
  const plain = dup(s, null, 470, 500);
  s.giveHybrid(c, 'berserker');
  assert.equal(s.effects(plain).frenzy, 0);
  assert.ok(s.effects(c).frenzy > 0);
  assert.equal(s.hungerMul(c), 0);
  assert.equal(s.effects(s.main).frenzy, 0, 'the main cell is never affected');
});

test('Bloom: a dying duplicate bursts into spores that lure enemies in, kill them, and each kill is a new duplicate', () => {
  const s = makeSim();
  dna(s, 'spores', 'bloat');
  const plain = dup(s, null, 450, 500);
  plain.hunger = 1;
  const c = dup(s, null, 600, 500);
  s.giveHybrid(c, 'bloom');
  c.hunger = 1;
  s.config.hungerRates = [0.01];
  run(s, 0.1);
  s.config.hungerRates = [0];
  assert.equal(s.blooms.length, s.config.bloomSpores);
  const before = live(s).length;
  const b = s.blooms[0];
  const prey = s.spawnEnemy('prey', b.x + 150, b.y, 4);
  prey.speedMul = 0;
  run(s, 3);
  assert.ok(prey.dying, 'lured and killed');
  assert.ok(live(s).length > before, 'a new duplicate');
});

test('Symbiote: tiny helpers bud onto duplicates, breed, and make their hosts less hungry', () => {
  const s = makeSim({ symbioteBreed: 1, maxCells: 40 });
  dna(s, 'contagion', 'cleanser');
  const hosts = [dup(s, null, 540, 500), dup(s, null, 460, 500), dup(s, null, 500, 540), dup(s, null, 500, 460)];
  run(s, 3.5);
  const syms = live(s).filter((c) => c.symbiote);
  assert.ok(syms.length >= 2 && syms.length <= 2, `symbiotes: ${syms.length} (half of 4 hosts)`);
  assert.ok(syms.every((x) => hosts.includes(x.host)));
  assert.equal(s.hungerMul(syms[0]), 0, 'a symbiote is never hungry');
  const host = syms[0].host;
  assert.ok(s.hungerMul(host) < 0.75, `host hunger x${s.hungerMul(host).toFixed(2)}`);
  assert.ok(syms[0].radius < host.radius * 0.6, 'tiny');
});

test('hybrid duplicates: the main cell births them (Purifier and Symbiote are group-wide), and their line passes it on', () => {
  const s = makeSim({ maxCells: 60, mutantChance: 1 });
  dna(s, 'flagella', 'frenzy', 'cleanser', 'shell', 'tendrils');
  let hybrids = 0;
  for (let i = 0; i < 40; i++) {
    s.main.growth = 1;
    s.step(1 / 60, MAIN);
  }
  for (const c of live(s)) if (c.hybrid) {
    hybrids++;
    assert.equal(c.hybrid, 'berserker', 'purifier is never a duplicate of its own');
  }
  assert.ok(hybrids > 0, 'some births are hybrids');
  const parent = live(s).find((c) => c.hybrid);
  parent.growth = 1;
  const before = live(s).length;
  s.step(1 / 60, MAIN);
  assert.ok(live(s).length > before);
  assert.equal(live(s).at(-1).hybrid, 'berserker');
});

test('glow: prey in its light stop fleeing and swim into it, even right beside the group', () => {
  const s = makeSim();
  const g = dup(s, 'glow', 560, 500);
  run(s, 0.3);
  const p = s.spawnEnemy('prey', g.x + 150, g.y, 4);
  run(s, 2);
  assert.ok(p.dying || Math.hypot(p.x - g.x, p.y - g.y) < 60, `prey at ${Math.hypot(p.x - g.x, p.y - g.y).toFixed(0)}`);
  // Without the glow the same prey runs away.
  const t = makeSim();
  const h = dup(t, null, 560, 500);
  run(t, 0.3);
  const q = t.spawnEnemy('prey', h.x + 150, h.y, 4);
  run(t, 2);
  assert.ok(Math.hypot(q.x - h.x, q.y - h.y) > 200);
});
