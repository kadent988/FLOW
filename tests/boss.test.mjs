// ORIGIN 0.9: the three boss types (owner 2026-12-04): the Mire (toxic), the Bulwark (shielded), the Umbra (shadow).
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { fuseNeedsMutation: false, tiers: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, zonesOn: false, currentsOn: false, hungerRates: [0] };
function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}
const run = (s, seconds, main = () => ({ ...MAIN, x: s.main.x, y: s.main.y })) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) s.step(1 / 60, main());
};

test('the boss is one of the three types, picked at random each run', () => {
  const seen = new Set();
  for (let seed = 1; seed < 40 && seen.size < 3; seed++) {
    const s = makeSim({}, seed);
    s.skipToBoss();
    seen.add(s.bossType);
  }
  assert.deepEqual([...seen].sort(), ['shadow', 'shielded', 'toxic']);
});


// ORIGIN 0.25 (roadmap milestone 5): with scale tiers the boss comes at the last tier, the same every run.
const TIERED = { ...QUIET, tiers: true, bossTier: 6 }; // the default is off for now (owner 2026-12-07)
function tieredSim(seed = 1) {
  const s = new OriginSim(1000, 1000, seed, TIERED);
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}

// Boss update (owner 2026-12-10): every boss repeats an attack phase and a minion phase.
const TYPES = ['toxic', 'shielded', 'shadow'];
/** Run only the boss's own rules (no movement, eating or minion swarming), collecting events. */
function tick(s, seconds, events = []) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    s['updateBoss'](1 / 60);
    events.push(...s.drainEvents());
  }
  return events;
}
/** A boss that has reached you and is not attacking (so only the phase rules act). */
function fight(type, config = {}) {
  const s = makeSim({ bossAttackTime: 1, bossAttackDelay: 1e9, ...config });
  s.skipToBoss(type);
  skipIntro(s);
  return s;
}
/** Skip the boss's intro: it has reached you and the fight is on. */
function skipIntro(s) {
  if (s.bossType === 'toxic') { s.boss.x = s.main.x + 300; s.boss.y = s.main.y; } // it has surfaced beside you
  s.boss.orbiting = true;
  s.bossFound = true;
  s['setBossPhase'](s.boss, 'attack');
  s.drainEvents();
}
const live = (s) => s.enemies.filter((e) => e.minion && !e.dying);
const outWave = (s) => {
  for (const e of s.enemies) if (e.guard) e.dying = true; // the Bulwark attacks until its guard giants are dead
  const events = tick(s, 1.3);
  // Later waves come mireWaveGap s on (or once the last is dead).
  while (s.bossPhase === 'minions' && s['phaseBudded'] < s.phaseWave && s.bossHp > 1e-6) tick(s, s.config.mireWaveGap + 0.1, events);
  return events;
};

test('toxic boss: its minions infect what they touch', () => {
  const s = makeSim();
  s.skipToBoss('toxic');
  s['bud'](s.boss);
  const m = s.enemies.find((e) => e.minion);
  assert.ok(m && m.venom);
  const d = s.spawnExtra(m.x, m.y);
  s['minionSwarm'](m, [d], 1 / 60);
  assert.ok(isToxic(d.mutation));
});

test('every boss: an attack phase, then a minion phase that splits it into minions; kill them all and it attacks again', () => {
  for (const type of TYPES) {
    const s = fight(type);
    const home = s.boss.home;
    const events = outWave(s);
    assert.equal(s.bossPhase, 'minions', type);
    assert.equal(live(s).length, s.phaseWave, `${type}: a full wave`);
    assert.ok(Math.abs(s.bossHp - (1 - 1 / s.config.bossCycles)) < 1e-9, `${type}: each minion costs it health (${s.bossHp})`);
    assert.equal(s.bossHealth, s.bossHp, 'the health bar shows it');
    assert.ok(s.boss.home < home, `${type}: it shrinks`);
    for (const m of live(s)) m.dying = true;
    tick(s, 0.1, events);
    assert.equal(s.bossPhase, 'attack', type);
    assert.deepEqual(events.filter((e) => e.type === 'bossPhase').map((e) => e.phase), ['minions', 'attack'], type);
    if (type === 'toxic') assert.ok(s.enemies.every((e) => !e.minion || e.venom), 'the Mire spawns only toxic minions');
  }
});

test('lose every duplicate in a minion phase and its live minions rejoin it, giving their health back', () => {
  const s = fight('shielded');
  outWave(s);
  const [a, b] = live(s);
  a.dying = b.dying = true; // you killed two
  for (const c of s.cells) if (!c.isMain) c.state = 'dying';
  const events = tick(s, 0.05);
  const regain = events.find((e) => e.type === 'bossRegain');
  assert.ok(regain && regain.n === s.phaseWave - 2);
  assert.ok(Math.abs(s.bossHp - (1 - 2 / (s.phaseWave * s.config.bossCycles))) < 1e-9, `${s.bossHp}`);
  assert.equal(live(s).length, 0);
  assert.equal(s.bossPhase, 'attack');
});

test('each minion phase tops your group back up to the boss gift', () => {
  const s = fight('toxic');
  for (const c of s.cells) if (!c.isMain) c.state = 'dying';
  tick(s, 1.05);
  assert.equal(s.bossPhase, 'minions');
  assert.equal(s.duplicateCount, s.config.bossGift);
});

test('beaten once its health is gone and its last minions die; the fight ends', () => {
  for (const type of TYPES) {
    const s = fight(type, { bossCycles: 1 });
    outWave(s);
    assert.ok(s.bossHp < 1e-6);
    assert.equal(s.bossBeaten, false, 'not while minions are out');
    for (const m of live(s)) m.dying = true;
    const events = tick(s, 0.1);
    assert.ok(events.some((e) => e.type === 'bossDefeated'), type);
    assert.ok(s.bossBeaten && !s.bossFight && s.bossClock === 0);
  }
});

test('minions come in a wide mass range, small and large, grown with the tiers like hunters (tiers)', () => {
  const s = tieredSim();
  s.level = s.era = 2;
  s.skipToBoss('shielded');
  const g = (t) => Math.pow(s.config.tierGrowth.hunter, Math.min(t, s.config.sizeLevelCap));
  const lo = s.config.bossMinionMass[0] * g(s.tier);
  const hi = s.config.bossMinionMass[1] * g(s.tier);
  assert.deepEqual(s.config.bossMinionMass, [50, 350]); // owner
  for (let i = 0; i < 30; i++) {
    s['bud'](s.boss);
    const m = s.enemies[s.enemies.length - 1];
    const mass = (m.units / s.mainScale) ** 2;
    assert.ok(mass >= lo * 0.999 && mass <= hi * 1.001, `${mass} in ${lo}..${hi}`);
  }
});

test('the Mire throws toxin scattered about its ring; each lands as a spill that lasts 15-20 s and kills what swims in', () => {
  const s = fight('toxic', { bossAttackTime: 100 });
  const b = s.boss;
  const R = s.mireRing;
  s.bossHazards = [];
  s['attackTimer'] = 0;
  s['stepAttack'](b, 0.01);
  const globs = s.bossHazards.filter((h) => h.kind === 'spray');
  assert.equal(globs.length, s.config.sprayThrow * s.config.clumpSize, 'clumps of small splashes');
  assert.ok(globs.every((g) => Math.hypot(g.x - R.x, g.y - R.y) <= R.inner + 1e-6), 'within the ring');
  assert.ok(globs.every((g) => g.fromX === b.x && g.fromY === b.y), 'thrown from the Mire');
  assert.ok(globs.every((g) => g.linger >= 15 && g.linger <= 20));
  const g = globs[0];
  for (const o of globs.slice(1)) o.x += 1e6;
  g.t = 0;
  const fall = g.fall;
  s['stepHazards'](b, fall + 0.01);
  s['stepHazards'](b, 10);
  assert.ok(s.bossHazards.includes(g), 'still there 10 s on');
  const late = s.spawnExtra(g.x, g.y);
  s['stepHazards'](b, 0.01);
  assert.equal(late.state, 'dying', 'swam into it');
  s['stepHazards'](b, 11);
  assert.ok(!s.bossHazards.includes(g), 'gone by 21 s');
});

test('the Bulwark stamps out a shockwave: it kills what it passes, but not through its gap', () => {
  const s = makeSim();
  s.skipToBoss('shielded');
  const b = s.boss;
  s.bossPhaseTime = s.config.attackSwitch + 0.1; // its second attack
  s['attackTimer'] = 0;
  s['stepAttack'](b, 0.01);
  const w = s.bossHazards.find((h) => h.kind === 'wave');
  assert.ok(w);
  const D = 400;
  const inGap = s.spawnExtra(w.x + Math.cos(w.gap) * D, w.y + Math.sin(w.gap) * D);
  const hit = s.spawnExtra(w.x + Math.cos(w.gap + Math.PI) * D, w.y + Math.sin(w.gap + Math.PI) * D);
  const before = s.spawnExtra(w.x + Math.cos(w.gap + Math.PI) * D * 3, w.y + Math.sin(w.gap + Math.PI) * D * 3);
  s['stepHazards'](b, D / (s.config.waveSpeed * s.scale) - w.t);
  assert.equal(hit.state, 'dying');
  assert.notEqual(inGap.state, 'dying', 'through the gap');
  assert.notEqual(before.state, 'dying', 'not reached yet');
});

test('the Umbra marks you from the dark, then lunges through where you are', () => {
  const s = makeSim({ bossGift: 0 });
  s.skipToBoss('shadow');
  const events = [];
  let lockedAt = null;
  for (let i = 0; i < 60 * 20; i++) {
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    events.push(...s.drainEvents());
    const l = s.bossHazards.find((h) => h.kind === 'lunge');
    if (l && l.dx !== 0 && !lockedAt) lockedAt = Math.hypot(s.boss.vx, s.boss.vy);
  }
  assert.ok(events.some((e) => e.type === 'bossAttack'), 'it marked you');
  assert.ok(events.some((e) => e.type === 'bossDart'), 'and lunged');
  assert.ok(events.some((e) => e.type === 'hurt'), 'you stood still: it hit you');
});

test('the bosses are the same difficulty: same size, speed, clock, waves and health', () => {
  const r = {};
  for (const type of TYPES) {
    const s = makeSim();
    s.skipToBoss(type);
    r[type] = [s.boss.home / s.config.bossTypeSize[type], s.bossLimit, s.config.bossTypeSpeed[type]];
  }
  // The Mire is very large (owner, boss update 3), but no harder: same health, waves, clock and speed.
  assert.deepEqual(r.toxic, r.shielded);
  assert.deepEqual(r.shadow, r.shielded);
});

test('the Umbra darkens the level while it lives; the light comes back once it is beaten', () => {
  const s = fight('shadow', { bossCycles: 1 });
  run(s, 3);
  assert.ok(s.darkness > 0.8, `dark ${s.darkness.toFixed(2)}`);
  outWave(s);
  for (const m of live(s)) m.dying = true;
  tick(s, 0.1);
  assert.ok(s.bossBeaten);
  run(s, 8);
  assert.ok(s.darkness < 0.05);
});

test('swapBoss (lab, B key) replaces the boss and clears its minions and attacks', () => {
  const s = makeSim();
  s.skipToBoss('toxic');
  s['bud'](s.boss);
  s['attackTimer'] = 0;
  s['stepAttack'](s.boss, 0.01);
  const old = s.boss;
  s.swapBoss('shadow');
  assert.equal(s.bossType, 'shadow');
  assert.notEqual(s.boss, old);
  assert.ok(!s.enemies.includes(old));
  assert.equal(s.enemies.filter((e) => e.minion).length, 0);
  assert.equal(s.bossHazards.length, 0);
  assert.equal(s.enemies.filter((e) => e.kind === 'boss').length, 1);
});


test('boss stage: the fight has a clock; while it runs no ordinary enemies or mutation things spawn', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0, zonesOn: false });
  s.enemies.length = 0;
  s.skipToBoss('shielded');
  skipIntro(s);
  assert.equal(s.bossClock, s.config.bossTimeLimit.shielded);
  assert.equal(s.bossFight, true);
  run(s, 3);
  assert.ok(s.bossClock < s.bossLimit - 2.9);
  assert.equal(s.enemies.filter((e) => e.kind === 'prey' || (e.kind === 'hunter' && !e.minion)).length, 0, 'no ordinary enemies');
});

test('boss stage: out of time you lose your mutations and shrink a level; the group stays; it comes back later', () => {
  const s = makeSim({ tiers: false, bossTimeLimit: { toxic: 2, shielded: 2, shadow: 2 }, bossGift: 0 }); // pins the relative rescale
  // Two reorganizes, so there is a growth step to undo.
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 6; i++) s.spawnExtra(480 + i * 6, 520);
    s.extraEaten = s.reorganizeNeed;
    s.step(1 / 60, MAIN);
    assert.equal(s.requestFuse(), true);
    run(s, 2);
  }
  assert.equal(s.level, 2);
  const cells = [];
  for (let i = 0; i < 5; i++) cells.push(s.spawnExtra(480 + i * 6, 520));
  s.setMutation(cells[0], s.mutationFor(123, false));
  s.setMutation(cells[1], s.mutationFor(77, true));
  s.genes.push({ mutation: s.mutationFor(456, false), count: 1 });
  s.extraEaten = 7;
  s.skipToBoss('shielded');
  skipIntro(s);
  const banked = s.banked;
  s.drainEvents();
  const events = [];
  for (let i = 0; i < 60 * 3; i++) {
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    events.push(...s.drainEvents());
  }
  assert.ok(events.find((e) => e.type === 'bossFailed'), 'failed');
  assert.equal(s.level, 1);
  assert.equal(s.extraEaten, 0);
  assert.equal(s.genes.length, 0, 'DNA gone');
  assert.equal(s.hybrids.length, 0);
  assert.equal(cells[0].mutation, null, 'duplicates lose their mutations');
  assert.equal(cells[1].mutation, null, 'toxic infections go too (owner)');
  assert.ok(s.duplicateCount >= 1, 'the group stays');
  assert.equal(s.banked, banked, 'banked points stay');
  const grow = events.findLast((e) => e.type === 'rescale');
  assert.ok(grow && grow.f > 1, 'the world grows back: you are smaller');
  assert.equal(s.boss, null);
  assert.equal(s.enemies.filter((e) => e.minion && !e.dying).length, 0, 'minions withdraw');
  assert.ok(Math.abs(s.bossDueTime - (s.playTime + s.config.bossAfter)) < 3.1);
});

test('the boss comes after 30 minutes of play, or as soon as the final hybrid forms, whichever is first', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0 });
  assert.equal(s.config.bossAfter, 1800);
  run(s, 2);
  assert.equal(s.boss, null);
  s.playTime = 1800;
  run(s, 0.1);
  assert.ok(s.boss, 'after 30 minutes');
  const d = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0 });
  for (let i = 0; i < 4; i++) assert.ok(d.addToDNA(d.mutationFor(0x51ed0, false))); // spikes x4
  d.bondDNA();
  run(d, 0.1);
  assert.equal(d.boss, null, 'complexes alone do not call it');
  d.bondDNA();
  run(d, 0.1);
  assert.ok(d.boss, 'the final hybrid');
});

test('a boss brings you five of your own duplicates: born from your DNA, nothing else', () => {
  const s = makeSim({ leafBirthShare: 1 });
  const mine = s.mutationFor(4242, false);
  s.addToDNA(mine);
  const before = s.duplicateCount;
  s.skipToBoss('shielded');
  const gifts = s.cells.filter((c) => !c.isMain).slice(before);
  assert.equal(s.duplicateCount - before, 5);
  assert.ok(gifts.every((c) => c.mutation && c.mutation.kind === mine.kind), 'your DNA');
  const plain = makeSim({ leafBirthShare: 1 });
  plain.skipToBoss('shielded');
  assert.ok(plain.cells.filter((c) => !c.isMain).every((c) => !c.mutation), 'no DNA: plain duplicates');
});

test('the Mire stays put once it has built itself; past its ring the sludge slows you', () => {
  const s = fight('toxic', { bossAttackTime: 100 });
  const at = { x: s.boss.x, y: s.boss.y };
  run(s, 3);
  assert.ok(Math.hypot(s.boss.x - at.x, s.boss.y - at.y) < s.boss.radius * 0.5, 'it stays');
  assert.equal(s.sludgeSpeed, 1, 'inside the ring: free');
  const R = s.mireRing;
  run(s, 2, () => ({ ...MAIN, x: R.x + R.inner * 1.1, y: R.y }));
  assert.ok(s.sludgeSpeed < 0.5, 'in the sludge');
});

test('once a boss has found you it cannot be escaped (the Bulwark and the Umbra; the Mire holds its ground)', () => {
  for (const type of ['shielded', 'shadow']) {
    const s = makeSim({ bossGift: 0 });
    s.skipToBoss(type);
    const b = s.boss;
    if (type !== 'shadow') { b.x = s.main.x + 300; b.y = s.main.y; }
    run(s, type === 'toxic' ? s.config.mireIntro + 0.5 : 2);
    assert.equal(b.orbiting, true, type + ' found you');
    s.arena = null; // the chase itself: the Bulwark's wall has its own test
    // Flee at top speed for 10 s.
    let x = s.main.x;
    for (let i = 0; i < 600; i++) {
      x += 1000 / 60;
      s.step(1 / 60, { ...MAIN, x, y: s.main.y, vx: 1000, vy: 0 });
    }
    const far = Math.hypot(b.x - s.main.x, b.y - s.main.y);
    const z = Math.max(0.2, s.viewZoom);
    const diag = Math.hypot(s.viewHalfW, s.viewHalfH) * s.scale / z;
    assert.ok(far < diag * 2, `${type} still with you (${far.toFixed(0)} vs ${diag.toFixed(0)})`);
    assert.equal(b.orbiting, true);
  }
});


test('by default no boss comes, even at the last reorganize (owner 2026-12-07: bosses parked)', () => {
  const s = new OriginSim(1000, 1000, 1, { ...QUIET, tiers: true });
  s.resize(1000, 1000, 1);
  s.level = s.config.sizeLevelCap;
  s.playTime = 1e6;
  run(s, 0.5);
  assert.equal(s.boss, null);
});

test('tiers: the boss comes at the last tier, not before and not on a timer', () => {
  const s = tieredSim();
  s.level = s.era = s.config.bossTier - 1;
  s.playTime = 1e6;
  run(s, 0.2);
  assert.equal(s.boss, null, 'one tier short, even after a long time');
  s.level = s.era = s.config.bossTier;
  run(s, 0.2);
  assert.ok(s.boss, 'at the last tier');
  assert.equal(s.boss.stage, Math.min(s.config.bossTier, s.config.sizeLevelCap));
});

test('tiers: the final hybrid calls the boss whatever the tier (owner 2026-12-14)', () => {
  const s = tieredSim();
  s.config.bossTier = 99;
  for (let i = 0; i < 4; i++) assert.ok(s.addToDNA(s.mutationFor(0x51ed0, false)));
  s.bondDNA();
  run(s, 0.1);
  assert.equal(s.boss, null, 'hyper-mutations alone do not');
  s.bondDNA();
  run(s, 0.1);
  assert.ok(s.boss);
});

test('tiers: the boss is the same size relative to you every time (owner)', () => {
  const ratio = (grow) => {
    const s = tieredSim(3);
    s.level = s.config.bossTier;
    s.main.radius *= grow;
    s.skipToBoss('shielded');
    return s.boss.radius / s.main.radius;
  };
  const small = ratio(1);
  const big = ratio(2.5);
  assert.ok(Math.abs(small - big) < 0.02 * small, `${small} vs ${big}`);
  assert.ok(Math.abs(small - tieredSim().config.bossRelSize) < 0.02 * small, 'bossRelSize x your radius');
});


test('beating the boss ends ORIGIN on the next reorganize, which only the player starts', () => {
  const s = tieredSim();
  s.level = s.config.bossTier;
  s.config.bossCycles = 1;
  s.config.bossAttackTime = 0.5;
  s.skipToBoss('shielded');
  skipIntro(s);
  outWave(s);
  for (const m of live(s)) m.dying = true;
  tick(s, 0.1);
  assert.ok(s.bossBeaten, 'beaten');
  run(s, 0.2);
  assert.ok(s.groupReady, 'ready at once, even alone');
  run(s, 30);
  assert.equal(s.phase, 'playing', 'no automatic ending');
  assert.ok(s.requestFuse());
  run(s, s.config.fuseDuration + 0.5);
  assert.equal(s.phase, 'complete');
});

// 0.26 (owner 2026-12-07): big enemies are giants, worn down like carriers.
test('a giant drifts instead of hunting; duplicates around it wear it down and it shrinks until it withers', () => {
  const s = makeSim({ carrierMinGroup: 99 });
  const g = s.spawnGiant(s.main.x + 300, s.main.y, s.config.baseRadius * 3.5);
  const start = { x: g.x, y: g.y, units: g.units };
  run(s, 2);
  assert.ok(Math.hypot(g.x - start.x, g.y - start.y) < s.config.carrierSpeed * 2.5 + 1, 'it only drifts');
  const before = s.extraEaten;
  const born = s.duplicateCount;
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ring.push(s.spawnExtra(g.x + Math.cos(a) * g.radius, g.y + Math.sin(a) * g.radius));
  }
  let shrank = false;
  for (let i = 0; i < 60 * 30 && !g.dying; i++) {
    ring.forEach((c, k) => {
      const a = (k / 6) * Math.PI * 2;
      c.x = g.x + Math.cos(a) * g.radius;
      c.y = g.y + Math.sin(a) * g.radius;
      c.harm = 0;
    });
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    shrank ||= g.units < start.units * 0.8;
  }
  assert.ok(g.dying, 'withered');
  assert.ok(shrank, 'it shrank while worn down');
  assert.ok(s.extraEaten > before, 'it counts toward the reorganize');
  assert.ok(s.drainEvents().some((e) => e.type === 'giantKilled'));
  assert.equal(s.duplicateCount, born + 6, 'no mutant duplicate, unlike a carrier');
});

// 0.36 (owner 2026-12-07): big enemies have a time limit.
function surround(s, g, cells) {
  cells.forEach((c, k) => {
    if (c.state === 'dying') return;
    const a = (k / cells.length) * Math.PI * 2;
    c.x = g.x + Math.cos(a) * g.radius;
    c.y = g.y + Math.sin(a) * g.radius;
    c.harm = 0;
  });
}

test('a giant that outlasts its time limit throws your duplicates off, withers two, grows and heals', () => {
  const s = makeSim({ carrierMinGroup: 99 });
  const g = s.spawnGiant(s.main.x + 300, s.main.y, s.config.baseRadius * 6);
  const units = g.home;
  const hp = g.maxHp;
  const ring = [];
  for (let i = 0; i < 4; i++) ring.push(s.spawnExtra(g.x + g.radius, g.y));
  const born = s.duplicateCount;
  let repelled = false;
  for (let i = 0; i < 60 * (s.config.siegeTime + 1) && !repelled; i++) {
    surround(s, g, ring);
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    repelled = s.drainEvents().some((e) => e.type === 'repel');
  }
  assert.ok(repelled, 'it held out');
  assert.ok(!g.dying);
  assert.equal(s.duplicateCount, born - 2, 'a couple withered');
  assert.ok(g.home > units * 1.05, 'it grew');
  assert.ok(g.maxHp > hp && g.hp === g.maxHp, 'your damage is gone');
  assert.equal(g.fight, 0);
  for (let i = 0; i < 90; i++) s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
  for (const c of s.cells.filter((c) => !c.isMain && c.state !== 'dying')) assert.ok(Math.hypot(c.x - g.x, c.y - g.y) > g.radius * 1.5, 'kept off');
  assert.equal(g.hp, g.maxHp);
});

test('the time limit only runs once your duplicates set on it', () => {
  const s = makeSim({ carrierMinGroup: 99 });
  const g = s.spawnGiant(s.main.x + 600, s.main.y, s.config.baseRadius * 4);
  const units = g.home;
  run(s, s.config.siegeTime + 2);
  assert.equal(g.fight, 0);
  assert.equal(g.home, units);
});

test('each boss has an intro: no clock and no attacks until it reaches you, then the fight starts', () => {
  for (const type of TYPES) {
    const s = makeSim({ bossGift: 0 });
    s.skipToBoss(type);
    assert.equal(s.bossPhase, 'intro', type);
    const events = [];
    let attackedEarly = false;
    for (let i = 0; i < 60 * 15 && s.bossPhase === 'intro'; i++) {
      s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
      for (const e of s.drainEvents()) {
        events.push(e);
        if (e.type === 'bossAttack' && s.bossPhase === 'intro') attackedEarly = true;
      }
      if (s.bossPhase === 'intro') assert.equal(s.bossClock, s.bossLimit, type + ': no clock in the intro');
    }
    assert.equal(s.bossPhase, 'attack', type);
    assert.ok(!attackedEarly, type);
    assert.ok(events.some((e) => e.type === 'bossFound'), type);
    if (type === 'toxic') {
      assert.ok(Math.abs(s.bossPhaseTime) < 1e-9 && events.filter((e) => e.type === 'bossFound').length === 1);
      const d = Math.hypot(s.boss.x - s.main.x, s.boss.y - s.main.y);
      assert.ok(d < s.boss.radius * 1.5 + s.main.radius * 6, 'the Mire has built itself beside you');
      assert.ok(Math.abs(s.boss.units - s.boss.home) < 1e-9, 'whole');
    }
  }
});

test('the Umbra sneaks up from behind you', () => {
  const s = makeSim({ bossGift: 0 });
  const heading = { ...MAIN, vx: 300, vy: 0 };
  s.step(1 / 60, heading);
  s.main.vx = 300; s.main.vy = 0;
  s.skipToBoss('shadow');
  assert.ok(s.boss.x < s.main.x, 'behind (you swim to the right)');
});

test('each boss switches between its two attacks during an attack phase', () => {
  const pairs = { toxic: ['spray', 'bubbles'], shielded: ['beam', 'wave'], shadow: ['lunge', 'flurry'] };
  for (const type of TYPES) {
    const s = makeSim();
    s.skipToBoss(type);
    skipIntro(s);
    const first = s.bossAttack;
    s.bossPhaseTime = s.config.attackSwitch + 0.1;
    assert.deepEqual([first, s.bossAttack], pairs[type], type);
    s['attackTimer'] = 0;
    s.boss.x = s.main.x + 50; // the Umbra only lunges once it lurks on screen
    s['stepAttack'](s.boss, 0.01);
    assert.ok(s.bossHazards.length > 0, type + ': its second attack is out');
  }
});

test('the Mire\'s bubbles drift across the screen and hurt what is inside; the Bulwark\'s waste beams fire in a half circle toward you', () => {
  const s = makeSim();
  s.skipToBoss('toxic');
  skipIntro(s);
  s.bossPhaseTime = s.config.attackSwitch + 0.1;
  s['attackTimer'] = 0;
  s['stepAttack'](s.boss, 0.01);
  const bubbles = s.bossHazards.filter((h) => h.kind === 'bubble');
  assert.equal(bubbles.length, s.config.bubbleCount);
  const h = bubbles[0];
  h.t = 0;
  const x0 = h.x;
  s['stepHazards'](s.boss, 0.1);
  assert.notEqual(h.x, x0, 'it drifts');
  const inside = s.spawnExtra(h.x, h.y);
  s['stepHazards'](s.boss, 0.05);
  assert.notEqual(inside.state, 'dying', 'harmless while it forms');
  h.t = s.config.bubbleForm + 0.1;
  inside.x = h.x; inside.y = h.y;
  s['stepHazards'](s.boss, 0.01);
  assert.equal(inside.state, 'dying');
  const b = makeSim({ bossGift: 0 });
  b.skipToBoss('shielded');
  skipIntro(b);
  b['attackTimer'] = 0;
  b['stepAttack'](b.boss, 0.01);
  const beams = b.bossHazards.filter((x) => x.kind === 'beam');
  assert.equal(beams.length, b.config.beamCount);
  const toYou = Math.atan2(b.main.y - b.boss.y, b.main.x - b.boss.x);
  assert.ok(beams.every((x) => Math.abs(Math.atan2(Math.sin(x.a - toYou), Math.cos(x.a - toYou))) <= Math.PI / 2 + 1e-9), 'the half circle facing you');
  const one = beams[0];
  const on = b.spawnExtra(one.x + Math.cos(one.a) * 500, one.y + Math.sin(one.a) * 500);
  one.t = 0;
  b['stepHazards'](b.boss, b.config.beamWarn * 0.5);
  assert.notEqual(on.state, 'dying', 'only warning');
  b['stepHazards'](b.boss, b.config.beamWarn * 0.5 + 0.05);
  assert.equal(on.state, 'dying');
});

test('the Bulwark hunts you slowly, gathering health the longer you keep away', () => {
  const s = makeSim();
  s.skipToBoss('shielded');
  const far = Math.hypot(s.boss.x - s.main.x, s.boss.y - s.main.y);
  s.main.x = 1e6; // you flee
  tick(s, 10);
  assert.equal(s.bossPhase, 'intro');
  assert.ok(s.bossHp > 1.05, `${s.bossHp}`);
  assert.equal(s.bossHealth, 1, 'the bar is full');
  tick(s, 60);
  assert.equal(s.bossHp, s.config.bulwarkHealMax);
  assert.ok(far > 0);
});

test('the Bulwark\'s three guard giants: its attack lasts until all are dead; one left too long slams you and withers duplicates', () => {
  const s = makeSim({ bossAttackDelay: 1e9 });
  s.skipToBoss('shielded');
  skipIntro(s);
  const guards = s.enemies.filter((e) => e.guard);
  assert.equal(guards.length, 3);
  tick(s, s.config.bossAttackTime + 5);
  assert.equal(s.bossPhase, 'attack', 'no time limit');
  const before = s.duplicateCount;
  const g = guards[0];
  tick(s, 1);
  assert.equal(g.fuse, s.config.guardTime, 'untouched: no countdown');
  g.attackers = 1;
  g.fuse = 0.01;
  const events = [];
  s['stepGuards'](0.05);
  events.push(...s.events.splice(0));
  assert.ok(events.some((e) => e.type === 'guardSlam'));
  assert.equal(before - s.duplicateCount, Math.min(before, s.config.guardWithers));
  assert.ok(Math.hypot(s.knockX, s.knockY) > 0, 'you are bumped away');
  const nutrients = s.nutrients.length;
  for (const e of guards) { e.hp = 1e-9; const p = s.spawnExtra(e.x + e.radius, e.y); s['carrierContacts'](e, [p], 1); }
  assert.ok(s.nutrients.length >= nutrients + 3 * s.config.guardNutrients, 'each spills nutrients');
  tick(s, 0.05);
  assert.equal(s.bossPhase, 'minions');
});

test('one volley of waste beams kills at most beamKills duplicates', () => {
  const s = makeSim({ bossAttackDelay: 1e9 });
  s.skipToBoss('shielded');
  const b = s.boss;
  s.bossHazards = [];
  s['attackTimer'] = 0;
  s.bossPhaseTime = 0;
  s['stepAttack'](b, 0.01);
  const beams = s.bossHazards.filter((h) => h.kind === 'beam');
  const cells = beams.flatMap((h) => [200, 260, 320].map((d) => s.spawnExtra(h.x + Math.cos(h.a) * d, h.y + Math.sin(h.a) * d)));
  for (const h of beams) h.t = s.config.beamWarn;
  s['stepHazards'](b, 0.01);
  assert.equal(cells.filter((p) => p.state === 'dying').length, s.config.beamKills);
});

test('the Bulwark\'s bubble pushes your cells off', () => {
  const s = makeSim();
  s.skipToBoss('shielded');
  const b = s.boss;
  const p = { x: b.x + b.radius * 0.5, y: b.y, vx: 0, vy: 0 };
  s.keepOut(p);
  assert.ok(Math.hypot(p.x - b.x, p.y - b.y) >= b.radius * s.config.shieldReach);
});

test('the Bulwark\'s wall holds you in through the attack phase, then drops', () => {
  const s = makeSim();
  s.skipToBoss('shielded');
  skipIntro(s);
  const a = s.arena;
  assert.ok(a);
  const p = { x: a.x + a.r * 3, y: a.y, vx: 100, vy: 0 };
  s.keepOut(p);
  assert.ok(Math.hypot(p.x - a.x, p.y - a.y) <= a.r);
  assert.equal(p.vx, 0);
  for (const e of s.enemies) if (e.guard) e.dying = true;
  tick(s, 0.05);
  assert.equal(s.bossPhase, 'minions');
  assert.equal(s.arena, null);
});

// Boss update 3 (owner 2026-12-10): the Mire's toxic ring and its splitting.
test('the Mire rings you in toxin each attack phase: touch it and every duplicate turns toxic, then withers ringWither s later', () => {
  const s = fight('toxic', { bossAttackTime: 100 });
  const R = s.mireRing;
  assert.ok(R && R.inner > 0.8 * Math.min(s.viewHalfW, s.viewHalfH) * s.scale / Math.max(0.2, s.viewZoom), 'out at the screen edge');
  const d = s.spawnExtra(s.main.x + 20, s.main.y);
  tick(s, 0.5);
  assert.ok(!isToxic(d.mutation), 'inside the ring: safe');
  s.main.x = R.x + R.inner + 5;
  const events = tick(s, 0.1);
  assert.ok(events.some((e) => e.type === 'ringTouch'));
  assert.ok(isToxic(d.mutation) && d.doom > 0);
  d.mutation = null; // a cure does not save it
  tick(s, s.config.ringWither - 0.3);
  assert.notEqual(d.state, 'dying');
  tick(s, 0.5);
  assert.equal(d.state, 'dying');
});

test('survive a Mire minion phase and it splits in two, its attacks harder; the halves share its mass', () => {
  const s = fight('toxic');
  outWave(s);
  const home = s.boss.home;
  for (const m of live(s)) m.dying = true;
  const events = tick(s, 0.1);
  assert.ok(events.some((e) => e.type === 'bossSplit'));
  assert.equal(s.mireSplits, 1);
  assert.equal(s.bossBodies.length, 2);
  assert.ok(s.boss.home < home && s.boss.home > home * 0.5);
  s['attackTimer'] = 0;
  s.bossHazards = [];
  s['stepAttack'](s.boss, 0.01);
  assert.equal(s.bossHazards.filter((h) => h.kind === 'spray').length, (s.config.sprayThrow + 1) * s.config.clumpSize, 'a clump more each split');
  // It still loses: its minions come from both bodies, and beating it ends every body.
  s.bossHp = 0.0;
  s['setBossPhase'](s.boss, 'minions');
  tick(s, 0.1);
  for (const m of live(s)) m.dying = true;
  tick(s, 0.1);
  assert.ok(s.bossBeaten);
  assert.ok(s.enemies.filter((e) => e.kind === 'boss').every((e) => e.dying));
});

test('the Mire builds itself out of toxin during its 10-15 s intro, touching nothing as it does', () => {
  const s = makeSim({ bossGift: 0 });
  s.skipToBoss('toxic');
  assert.ok(s.config.mireIntro >= 10 && s.config.mireIntro <= 15);
  const sizes = [];
  const events = [];
  for (let i = 0; i < 60 * 15 && s.bossPhase === 'intro'; i++) {
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    events.push(...s.drainEvents());
    if (s.mireBuild > 0) sizes.push(s.boss.units);
  }
  assert.ok(events.some((e) => e.type === 'mireForm'));
  assert.ok(sizes.length > 60 && sizes[0] < sizes[sizes.length - 1] * 0.2, 'it grows from almost nothing');
});

test('the Mire splits whenever a minion phase ends, even when you lose your group', () => {
  const s = fight('toxic');
  outWave(s);
  for (const c of s.cells) if (!c.isMain) c.state = 'dying';
  const events = tick(s, 0.05);
  assert.ok(events.some((e) => e.type === 'bossRegain') && events.some((e) => e.type === 'bossSplit'));
  assert.equal(s.bossBodies.length, 2);
});

test('the Mire spits out spitters with its minions, at no cost to its health', () => {
  const s = fight('toxic');
  outWave(s);
  const spitters = s.enemies.filter((e) => e.spits && !e.dying);
  assert.equal(spitters.length, Math.floor(s.phaseWave / s.config.mireSpitEvery));
  assert.ok(Math.abs(s.bossHp - (1 - 1 / s.config.bossCycles)) < 1e-9);
});

test('the Mire\'s ring stays the whole fight, minion phases too, in the same place', () => {
  const s = fight('toxic');
  const R = s.mireRing;
  outWave(s);
  assert.equal(s.bossPhase, 'minions');
  assert.equal(s.mireRing, R);
  for (const m of live(s)) m.dying = true;
  tick(s, 0.1);
  assert.equal(s.bossPhase, 'attack');
  assert.equal(s.mireRing, R);
});

test('nothing swims through the core of an enemy it cannot eat', () => {
  const s = makeSim();
  const e = s.spawnEnemy('hunter', s.main.x + 100, s.main.y, s.main.radius / s.scale * 3);
  const p = { x: e.x, y: e.y + 1, vx: 0, vy: -500 };
  s.keepOut(p);
  assert.ok(Math.hypot(p.x - e.x, p.y - e.y) >= e.radius * s.config.coreBlock - 1e-6);
  assert.ok(p.vy >= 0, 'its speed into it is gone');
  const small = s.spawnEnemy('prey', s.main.x - 100, s.main.y, 1);
  const q = { x: small.x, y: small.y, vx: 0, vy: 0 };
  s.keepOut(q);
  assert.equal(q.x, small.x, 'what you can eat, you can swim into');
});

test('a split Mire keeps both halves, side by side in its ring\'s centre', () => {
  const s = fight('toxic');
  s['splitMire']();
  run(s, 6);
  const [a, b] = s.bossBodies;
  assert.ok(a && b && !a.dying && !b.dying, 'neither eats the other');
  const R = s.mireRing;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  assert.ok(Math.hypot(mid.x - R.x, mid.y - R.y) < a.radius, 'in the centre');
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < a.radius * 3, 'next to each other');
});

test('the Mire splits into at most four bodies', () => {
  const s = fight('toxic');
  for (let i = 0; i < 4; i++) s['splitMire']();
  assert.equal(s.bossBodies.length, 4);
  assert.equal(s.mireSplits, 4);
});

test('the Mire\'s minion phase: a swarm of small minions first, then bigger and bigger waves', () => {
  const s = fight('toxic');
  tick(s, 1.05 + 2);
  const sizes = () => live(s).map((e) => e.units);
  const [w0, w1, w2] = s.config.mireWaves;
  assert.equal(live(s).length, w0.count, 'the first wave only');
  const small = Math.max(...sizes());
  for (const m of live(s)) m.dying = true;
  tick(s, 0.2 + w1.count * s.config.mireBudEvery);
  assert.equal(live(s).length, w1.count, 'killed: the next wave comes at once');
  const mid = Math.min(...sizes());
  tick(s, s.config.mireWaveGap + 1);
  assert.equal(live(s).length, w1.count + w2.count, 'or after a while anyway');
  assert.ok(mid >= small * 0.999, 'bigger than the first');
  assert.ok(Math.abs(s.bossHp - (1 - 1 / s.config.bossCycles)) < 1e-9, 'a whole phase takes one cycle of its health');
});

test('the Umbra lurks near the screen edge through its intro, then fights; it is a little smaller', () => {
  const s = makeSim({ bossGift: 0 });
  s.skipToBoss('shadow');
  const events = [];
  let inside = 0;
  let outside = 0;
  let out = 0;
  for (let i = 0; i < 60 * 16 && s.bossPhase === 'intro'; i++) {
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    events.push(...s.drainEvents());
    out = Math.max(Math.abs(s.boss.x - s.main.x) / (s.viewHalfW * s.scale), Math.abs(s.boss.y - s.main.y) / (s.viewHalfH * s.scale));
    if (i > 180) {
      if (out < 0.95) inside++;
      if (out > 1.05) outside++;
      if (s.bossPhase === 'intro' && s.bossPhaseTime < s.config.umbraIntro - s.config.umbraLeave) assert.ok(out > 0.65 && out < 1.35, 'it keeps to the edge ' + out.toFixed(2) + ' at ' + s.bossPhaseTime.toFixed(2));
    }
  }
  assert.equal(s.bossPhase, 'attack');
  assert.ok(inside > 30 && outside > 30, 'it slips in and out of frame');
  assert.ok(out > 1.2, 'it has left the frame as its bar appears');
  assert.ok(s.bossPhaseTime < 0.1 && events.some((e) => e.type === 'bossFound'));
  assert.ok(s.config.bossTypeSize.shadow < s.config.bossTypeSize.shielded);
});

test('the Umbra\'s lunges warn only a split second', () => {
  const s = fight('shadow', { bossAttackDelay: 0 });
  assert.ok(s.lungeWarn < s.config.lungeWarn);
  s.boss.x = s.main.x + 50;
  s['attackTimer'] = 0;
  s['stepAttack'](s.boss, 0.01);
  const h = s.bossHazards.find((x) => x.kind === 'lunge');
  assert.ok(h);
  s['stepHazards'](s.boss, s.lungeWarn + 0.01);
  assert.ok(h.dx !== 0 || h.dy !== 0, 'locked');
});

test('the Umbra\'s minions are stronger; its last wave is three giants that blow up unless killed', () => {
  const s = fight('shadow');
  outWave(s);
  const all = live(s);
  const giants = all.filter((e) => e.fuse > 0);
  assert.equal(giants.length, 3);
  const g = giants[0];
  assert.ok(Math.max(...all.filter((e) => e.fuse < 0).map((e) => e.units)) < g.units, 'giants are the biggest');
  const near = s.spawnExtra(g.x + g.radius * 1.5, g.y);
  const kept = giants[1];
  kept.dying = true; // you killed one in time
  g.fuse = 0.01;
  const events = tick(s, 0.05);
  assert.ok(events.some((e) => e.type === 'giantBlast'));
  assert.equal(near.state, 'dying', 'caught in the blast');
  assert.ok(!events.some((e) => e.type === 'giantBlast' && Math.hypot(e.x - kept.x, e.y - kept.y) < 1));
});

test('the Umbra\'s lunge leads you, then holds its line: it does not turn after you', () => {
  const s = fight('shadow', { bossAttackDelay: 0 });
  const b = s.boss;
  b.x = s.main.x - 600;
  b.y = s.main.y;
  s.main.vx = 0;
  s.main.vy = 400;
  const h = { kind: 'lunge', x: s.main.x, y: s.main.y, dx: 0, dy: 0, t: s.lungeWarn };
  s.bossHazards.push(h);
  s['stepHazards'](b, 0.001);
  assert.ok(h.dy > 0.05, 'aims ahead of you');
  const first = Math.atan2(h.dy, h.dx);
  s.main.y += 150; // you keep going sideways
  s['dash'](b, 2000, 100, 0.05);
  assert.equal(Math.atan2(h.dy, h.dx), first, 'it does not turn');
});

test('glow of any sort is seen by the sim: the mutation, a hyper made with it, a Lantern swarm', () => {
  const s = new OriginSim(1000, 800);
  const m = s.main;
  assert.equal(s.hasGlow, false);
  for (const [mutation, hybrid] of [[{ kind: 'glow' }, null], [{ kind: 'shell', pair: ['shell', 'glow'] }, null], [null, 'lantern']]) {
    m.mutation = mutation;
    m.hybrid = hybrid;
    assert.equal(s.hasGlow, true);
  }
});

test('losing to the boss also ends the run on the next reorganize, which only the player starts (owner 2026-12-14)', () => {
  const s = tieredSim();
  s.level = 2;
  s.config.bossTimeLimit = { toxic: 1, shielded: 1, shadow: 1 };
  s.skipToBoss('shielded');
  skipIntro(s);
  run(s, 3);
  assert.ok(s.bossLost, 'lost');
  run(s, 30);
  assert.ok(s.groupReady, 'ready at once, even with no DNA');
  assert.equal(s.phase, 'playing', 'no automatic reorganize');
  assert.ok(s.requestFuse());
  run(s, s.config.fuseDuration + 0.5);
  assert.equal(s.phase, 'complete');
});
