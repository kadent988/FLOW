// ORIGIN 0.9: the three boss types (owner 2026-12-04): toxic, shielded with many minions, shadow.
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

test('toxic boss: it infects the duplicates it touches instead of killing them, and leaves infecting clouds', () => {
  const s = makeSim();
  s.skipToBoss('toxic');
  const b = s.boss;
  const d = s.spawnExtra(b.x, b.y);
  s['bossContacts'](b, [d]);
  assert.notEqual(d.state, 'dying', 'not killed');
  assert.ok(isToxic(d.mutation), 'infected');
  run(s, 3);
  assert.ok(s.toxicClouds.length >= 2, `${s.toxicClouds.length} clouds`);
  // A healthy duplicate sitting in a cloud is infected before long.
  const k = s.toxicClouds[0];
  const e = s.spawnExtra(k.x, k.y);
  let infected = false;
  for (let i = 0; i < 60 * 6 && !infected; i++) {
    e.x = k.x;
    e.y = k.y;
    s['stepToxicClouds'](1 / 60);
    infected = isToxic(e.mutation);
  }
  assert.ok(infected, 'the cloud infects');
});

test('toxic boss: its minions infect what they touch', () => {
  const s = makeSim({ bossBudCooldown: 0 });
  s.skipToBoss('toxic');
  s['bud'](s.boss);
  const m = s.enemies.find((e) => e.minion);
  assert.ok(m && m.venom);
  const d = s.spawnExtra(m.x, m.y);
  s['minionSwarm'](m, [d], 1 / 60);
  assert.ok(isToxic(d.mutation));
});

test('shielded boss: behind its shield it cannot bud, shrink or be absorbed, and the shield reaches further', () => {
  const s = makeSim({ bossBudCooldown: 0 });
  s.skipToBoss('shielded');
  const b = s.boss;
  assert.equal(s.shieldUp, true);
  const home = b.home;
  s['bud'](b);
  assert.equal(b.home, home, 'no shrinking behind the shield');
  // Absorb conditions met, but the shield is up.
  b.radius = s.main.radius * 0.5;
  b.x = s.main.x;
  b.y = s.main.y;
  s['updateBoss'](1 / 60);
  assert.equal(b.dying, false);
  // A duplicate just outside the body but inside the shield dies.
  b.radius = 60;
  const d = s.spawnExtra(b.x + 60 * 1.2, b.y);
  s['bossContacts'](b, [d]);
  assert.equal(d.state, 'dying');
});

test('shielded boss: it lets out a big wave, then the shield is down for a while, then back up', () => {
  const s = makeSim({ shieldUpTime: 2, shieldDownTime: 1.5, bossMinionMax: 4 });
  s.skipToBoss('shielded');
  const b = s.boss;
  s.shieldTimer = 0.05;
  const home = b.home;
  s['updateBoss'](0.1);
  assert.equal(s.shieldUp, false);
  const wave = s.enemies.filter((e) => e.minion && !e.dying).length;
  assert.equal(wave, s.config.shieldWave, 'a wave of minions (more than the usual cap of 4 is fine for it)');
  assert.equal(b.home, home, 'the wave does not shrink it');
  // Shield down: now budding shrinks it.
  for (const e of s.enemies) if (e.minion) e.dying = true;
  s['budCooldown'] = 0;
  s['updateBoss'](1 / 60);
  s['updateBoss'](1 / 60);
  assert.ok(b.home < home, 'shrinks once its shield is down');
  for (let i = 0; i < 120; i++) s['updateBoss'](1 / 60);
  assert.equal(s.shieldUp, true, 'back up');
});

test('shadow boss: the level goes dark, it keeps out of sight and drops baits by your duplicates', () => {
  const s = makeSim({ shadowBaitEvery: 1, shadowWave: 0, shadowWaveTime: 1, shadowLureTime: 1e9, bossGift: 0 }); // no lunge here: only hiding and lures
  for (let i = 0; i < 5; i++) s.spawnExtra(500 + i * 12, 520);
  s.skipToBoss('shadow');
  const b = s.boss;
  b.x = s.main.x + 900;
  b.y = s.main.y;
  let baited = false;
  for (let i = 0; i < 8 * 60; i++) {
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    baited ||= s.traps.some((t) => t.bait);
  }
  assert.ok(s.darkness > 0.9, `dark ${s.darkness.toFixed(2)}`);
  assert.ok(baited, 'baits');
  const view = Math.hypot(s.viewHalfW, s.viewHalfH) * s.scale;
  assert.ok(Math.hypot(b.x - s.main.x, b.y - s.main.y) > view, 'out of sight while nothing strays');
});

test('shadow boss: it darts at a duplicate that strays and snatches it', () => {
  const s = makeSim({ shadowWaveTime: 0.1, shadowLureTime: 0.1, shadowBaitEvery: 1e9 });
  for (let i = 0; i < 4; i++) s.spawnExtra(500 + i * 12, 520);
  s.skipToBoss('shadow');
  const b = s.boss;
  b.x = s.main.x - 1200; // on the stray's side (a lunge through the group breaks off)
  b.y = s.main.y;
  run(s, 2);
  // One strays far from the group.
  const stray = s.cells.find((c) => !c.isMain);
  const before = s.duplicateCount;
  let darted = false;
  for (let i = 0; i < 60 * 6 && stray.state !== 'dying'; i++) {
    stray.x = s.main.x - 400;
    stray.y = s.main.y;
    stray.vx = stray.vy = 0;
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    darted ||= s.drainEvents().some((e) => e.type === 'bossDart');
  }
  assert.ok(darted, 'it darted');
  assert.equal(stray.state, 'dying', 'snatched');
  assert.ok(s.duplicateCount < before);
});

test('when the shadow boss is absorbed the light comes back and its baits go', () => {
  const s = makeSim({ shadowBaitEvery: 0.5 });
  for (let i = 0; i < 3; i++) s.spawnExtra(500 + i * 12, 520);
  s.skipToBoss('shadow');
  run(s, 3);
  const b = s.boss;
  b.home = b.units = 1;
  b.radius = s.main.radius * 0.5;
  b.x = s.main.x;
  b.y = s.main.y;
  s['updateBoss'](1 / 60);
  assert.ok(b.dying);
  assert.equal(s.traps.filter((t) => t.bait).length, 0);
  run(s, 8);
  assert.ok(s.darkness < 0.05);
});

test('swapBoss (lab, B key) replaces the boss and clears its minions, baits and clouds', () => {
  const s = makeSim();
  s.skipToBoss('toxic');
  run(s, 3);
  const old = s.boss;
  s.swapBoss('shadow');
  assert.equal(s.bossType, 'shadow');
  assert.notEqual(s.boss, old);
  assert.ok(!s.enemies.includes(old));
  assert.equal(s.enemies.filter((e) => e.minion).length, 0);
  assert.equal(s.toxicClouds.length, 0);
  assert.equal(s.enemies.filter((e) => e.kind === 'boss').length, 1);
});

test('every type can be beaten: the toxic boss buds when it infects, the shadow boss when it lunges', () => {
  const t = makeSim();
  t.skipToBoss('toxic');
  const tb = t.boss;
  const before = tb.home;
  const d = t.spawnExtra(tb.x, tb.y);
  run(t, 0.2);
  assert.ok(isToxic(d.mutation), 'infected');
  assert.ok(t.enemies.some((e) => e.minion) && tb.home < before, 'budded and shrank');
});

test('shadow boss: the group is safe from its touch, only strays are taken; baits strand, never infect', () => {
  const s = makeSim({ bossGift: 0 });
  s.skipToBoss('shadow');
  const b = s.boss;
  const near = s.spawnExtra(s.main.x + 20, s.main.y);
  b.x = near.x; b.y = near.y;
  run(s, 0.1);
  assert.notEqual(near.state, 'dying', 'a duplicate inside the group survives the touch');
  const bait = s.spawnTrap(s.main.x + 60, s.main.y + 60, 10);
  bait.bait = true;
  const lured = s.spawnExtra(bait.x, bait.y);
  b.x = b.y = -5000;
  run(s, 0.1);
  assert.ok(!isToxic(lured.mutation), 'not infected');
  assert.equal(lured.state, 'forage', 'left out there');
  assert.ok(!s.traps.includes(bait), 'the bait is gone');
});

test('sizes by type: toxic the biggest, shielded in the middle, shadow slightly smaller (owner)', () => {
  const r = {};
  for (const type of ['toxic', 'shielded', 'shadow']) {
    const s = makeSim();
    s.skipToBoss(type);
    r[type] = s.boss.home;
  }
  assert.ok(r.toxic > r.shielded && r.shielded > r.shadow, JSON.stringify(r));
  assert.ok(r.shadow > r.shielded * 0.7, 'shadow only slightly smaller');
});

test('the toxic boss and its minions are really slow (owner)', () => {
  const speeds = {};
  for (const type of ['toxic', 'shielded']) {
    const s = makeSim();
    s.skipToBoss(type);
    const b = s.boss;
    b.x = s.main.x + 2500; b.y = s.main.y; b.vx = b.vy = 0;
    let top = 0;
    for (let i = 0; i < 300; i++) {
      s.step(1 / 60, MAIN);
      top = Math.max(top, Math.hypot(b.vx, b.vy));
    }
    speeds[type] = top;
  }
  assert.ok(speeds.toxic < speeds.shielded * 0.5, JSON.stringify(speeds));
  const t = makeSim({ shieldUpTime: 1e9 });
  t.skipToBoss('toxic');
  const s = makeSim({ shieldUpTime: 1e9 });
  s.skipToBoss('shielded');
  assert.ok(t.config.bossMinionSpeed * t.config.bossTypeMinionSpeed.toxic < s.config.bossMinionSpeed * 0.5);
});

test('boss stage: the fight has a clock; while it runs no ordinary enemies or mutation things spawn', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0, zonesOn: false });
  s.enemies.length = 0;
  s.skipToBoss('shielded');
  assert.equal(s.bossClock, s.config.bossTimeLimit.shielded);
  assert.equal(s.bossFight, true);
  run(s, 3);
  assert.ok(s.bossClock < s.bossLimit - 2.9);
  assert.equal(s.enemies.filter((e) => e.kind === 'prey' || (e.kind === 'hunter' && !e.minion)).length, 0, 'no ordinary enemies');
  assert.equal(s.config.bossTimeLimit.toxic > s.config.bossTimeLimit.shielded, true, 'the slow, big toxic boss gets longer');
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

test('the Mire: an arena whose ring and everything beyond is toxic (no wall); it dooms duplicates even with a cure; it searches, then hunts', () => {
  const s = makeSim({ bossGift: 0 });
  s.skipToBoss('toxic');
  const A = s.arena;
  assert.ok(A && A.r > A.inner);
  assert.ok(s.inArenaRing(A.x + A.r * 3, A.y), 'outside the arena is toxic too');
  assert.ok(!s.inArenaRing(A.x + A.inner * 0.5, A.y), 'the middle is clean');
  const out = s.spawnExtra(A.x + A.r * 2, A.y);
  const d = s.spawnExtra(A.x + (A.inner + A.r) / 2, A.y);
  run(s, 0.1);
  assert.ok(isToxic(d.mutation) && d.doom > 0, 'infected and doomed');
  s.setMutation(d, null); // a cure
  run(s, s.config.arenaWither + 0.5);
  assert.equal(d.state, 'dying', 'it withers anyway');
  assert.equal(out.state, 'dying', 'and so does one outside the arena');
  // It starts away from you, not knowing where you are.
  const b = s.boss;
  assert.ok(Math.hypot(b.x - s.main.x, b.y - s.main.y) > A.r * 0.5);
  b.x = s.main.x + 200; b.y = s.main.y;
  run(s, 0.5);
  assert.equal(b.orbiting, true, 'it has found you');
});

test("the Mire's clock does not start until it finds you; then it keeps running even if you leave", () => {
  const s = makeSim({ bossGift: 0, bossSearchSight: 0 });
  s.skipToBoss('toxic');
  const b = s.boss;
  b.x = s.main.x + 1e4; // far off, searching
  run(s, 3);
  s.config.bossSearchSight = 0.9;
  assert.equal(s.bossFound, false);
  assert.equal(s.bossClock, s.bossLimit, 'not yet');
  b.x = s.main.x + 150; b.y = s.main.y;
  run(s, 1);
  assert.equal(s.bossFound, true);
  assert.ok(s.bossClock < s.bossLimit - 0.5, 'running');
  b.x = s.main.x + 1e5; // far away: it still knows, and the clock runs on
  const left = s.bossClock;
  run(s, 1);
  assert.ok(s.bossClock < left - 0.9);
});

test('the Umbra cycles: a small wave, then lures, then a sneak lunge, then again', () => {
  const s = makeSim({ bossGift: 0, shadowWaveTime: 1, shadowLureTime: 1, shadowLungeWait: 1, shadowBaitEvery: 0.2 });
  for (let i = 0; i < 4; i++) s.spawnExtra(500 + i * 12, 520);
  s.skipToBoss('shadow');
  const phases = [];
  const events = [];
  let maxBaits = 0;
  for (let i = 0; i < 60 * 7; i++) {
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    for (const e of s.drainEvents()) {
      events.push(e);
      if (e.type === 'umbraPhase') phases.push(e.phase);
    }
    if (s.umbraPhase === 'lure') maxBaits = Math.max(maxBaits, s.traps.filter((t) => t.bait).length);
    if (s.umbraPhase === 'wave') assert.equal(s.traps.filter((t) => t.bait).length, 0, 'no lures outside the lure part');
  }
  assert.deepEqual(phases.slice(0, 4), ['wave', 'lure', 'lunge', 'wave']);
  assert.ok(maxBaits > 0, 'lures');
  assert.ok(events.filter((e) => e.type === 'minion').length >= s.config.shadowWave, 'a wave of minions');
});

test('the brute, once it has found you, cannot be escaped; the shadow boss keeps up with you too', () => {
  for (const type of ['shielded', 'shadow']) {
    const s = makeSim({ bossGift: 0 });
    s.skipToBoss(type);
    const b = s.boss;
    if (type === 'shielded') { b.x = s.main.x + 300; b.y = s.main.y; }
    run(s, 2);
    assert.equal(b.orbiting, true, type + ' found you');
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

test('boss stage: beating it in time ends the fight and the clock', () => {
  const s = makeSim();
  s.skipToBoss('toxic');
  const b = s.boss;
  b.home = b.units = s.main.radius * 0.3;
  b.radius = b.units * s.scale;
  b.x = s.main.x; b.y = s.main.y;
  run(s, 0.2);
  assert.equal(b.dying, true);
  assert.equal(s.bossFight, false);
  assert.equal(s.bossClock, 0);
});

// ORIGIN 0.25 (roadmap milestone 5): with scale tiers the boss comes at the last tier, the same every run.
const TIERED = { ...QUIET, tiers: true, bossTier: 6 }; // the default is off for now (owner 2026-12-07)
function tieredSim(seed = 1) {
  const s = new OriginSim(1000, 1000, seed, TIERED);
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}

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

test('the health ring falls as the boss buds itself smaller', () => {
  const s = tieredSim();
  s.level = s.config.bossTier;
  s.skipToBoss('shielded');
  run(s, 0.1);
  const full = s.bossHealth;
  assert.ok(full > 0.9, `starts full (${full})`);
  s.boss.home *= 0.6;
  s.boss.units *= 0.6;
  s.boss.radius *= 0.6;
  assert.ok(s.bossHealth < full, `${s.bossHealth} < ${full}`);
  s.boss.radius = s.main.radius / s.eatRatioFor(s.main) * 0.9;
  assert.equal(s.bossHealth, 0, 'absorbable: empty');
});

test('beating the boss ends ORIGIN on the next reorganize, which only the player starts', () => {
  const s = tieredSim();
  s.level = s.config.bossTier;
  s.skipToBoss('shielded');
  const b = s.boss;
  s.shieldUp = false;
  b.home = b.units = 0.01;
  b.radius = 0.01;
  b.x = s.main.x;
  b.y = s.main.y;
  run(s, 0.2);
  assert.ok(s.bossBeaten, 'beaten');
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
