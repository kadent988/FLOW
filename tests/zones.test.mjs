// ORIGIN zones and currents (ORIGIN roadmap milestone 3, ORIGIN 0.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { zoneAt, zoneKindOf, currentAt } from '../dist/stages/origin/World.js';
import { DEFAULT_ORIGIN } from '../dist/stages/origin/OriginConfig.js';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';

const W = DEFAULT_ORIGIN;
const STILL = { vx: 0, vy: 0, speedNorm: 0, heading: 0 };

/** The first grid point (screen units) deep inside one kind of zone (pure for 1200 units around). */
function find(kind, seed = 1) {
  const pure = (x, y) => zoneAt(x, y, seed, W)[kind] > 0.97;
  const deep = (x, y) => pure(x, y) && pure(x + 1200, y) && pure(x - 1200, y) && pure(x, y + 1200) && pure(x, y - 1200);
  for (let r = 1; r < 40; r++) {
    for (let i = -r; i <= r; i++) {
      for (const [x, y] of [[i, -r], [i, r], [-r, i], [r, i]]) {
        const p = { x: x * 1000, y: y * 1000 };
        if (deep(p.x, p.y)) return p;
      }
    }
  }
  throw new Error('no ' + kind + ' zone found');
}

function simAt(p, config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { fuseNeedsMutation: false, autoFirstFuse: false, autoFuseDelay: 1e9, ...config });
  s.resize(1000, 1000, 1);
  s.reset(p.x, p.y);
  s.step(1 / 60, { x: p.x, y: p.y, ...STILL });
  return s;
}

test('a zone mix always adds up to one, and you start in a light zone', () => {
  for (let i = 0; i < 200; i++) {
    const m = zoneAt(Math.sin(i) * 30000, Math.cos(i * 1.7) * 30000, 3, W);
    assert.ok(Math.abs(m.light + m.dark + m.toxic - 1) < 1e-9);
  }
  for (const seed of [1, 2, 3, 77]) assert.ok(zoneAt(0, 0, seed, W).light > 0.99, `seed ${seed}`);
});

test('all three kinds of zone appear, roughly as often as their odds say', () => {
  const count = { light: 0, dark: 0, toxic: 0 };
  for (let gx = -30; gx <= 30; gx++) for (let gy = -30; gy <= 30; gy++) count[zoneKindOf(5, gx, gy, W.zoneOdds)]++;
  const n = 61 * 61;
  assert.ok(Math.abs(count.light / n - 0.3) < 0.05, JSON.stringify(count));
  assert.ok(Math.abs(count.dark / n - 0.45) < 0.05, JSON.stringify(count));
  assert.ok(Math.abs(count.toxic / n - 0.25) < 0.05, JSON.stringify(count));
});

test('zones are large and their borders are soft: a small step never changes the mix much', () => {
  let mixed = 0;
  for (let i = 0; i < 4000; i++) {
    const x = i * 20;
    const a = zoneAt(x, 3333, 1, W);
    const b = zoneAt(x + 20, 3333, 1, W);
    assert.ok(Math.abs(a.light - b.light) < 0.1 && Math.abs(a.dark - b.dark) < 0.1 && Math.abs(a.toxic - b.toxic) < 0.1, `jump at ${x}`);
    if (Math.max(a.light, a.dark, a.toxic) < 0.9) mixed++;
  }
  assert.ok(mixed > 50 && mixed < 2000, `blended stretches: ${mixed} of 4000`);
});

test('the map comes from the seed: same seed, same map; another seed, another map', () => {
  const a = JSON.stringify(zoneAt(12345, -6789, 4, W));
  assert.equal(JSON.stringify(zoneAt(12345, -6789, 4, W)), a);
  let differ = 0;
  for (let i = 1; i < 30; i++) if (zoneKindOf(4, i, i, W.zoneOdds) !== zoneKindOf(9, i, i, W.zoneOdds)) differ++;
  assert.ok(differ > 5);
});

test('currents run in streams: still water in most places, never faster than the top speed, smooth along a stream', () => {
  let moving = 0;
  for (let i = 0; i < 4000; i++) {
    const c = currentAt((i % 63) * 157, Math.floor(i / 63) * 157, 1, W);
    const sp = Math.hypot(c.vx, c.vy);
    assert.ok(sp <= W.currentSpeed + 1e-6);
    if (sp > 1) moving++;
  }
  assert.ok(moving > 40 && moving < 2000, `moving water at ${moving} of 4000 points`);
  // Follow one stream: the direction turns gently, it never flips.
  let start = null;
  for (let i = 0; i < 10000 && !start; i++) {
    const p = { x: i * 7, y: 500 };
    if (currentAt(p.x, p.y, 1, W).strength > 0.8) start = p;
  }
  assert.ok(start, 'found a stream');
  let p = { ...start };
  let last = currentAt(p.x, p.y, 1, W);
  for (let i = 0; i < 40; i++) {
    p = { x: p.x + last.vx * 0.05, y: p.y + last.vy * 0.05 };
    const c = currentAt(p.x, p.y, 1, W);
    if (c.strength < 0.3) break;
    const dot = (c.vx * last.vx + c.vy * last.vy) / (Math.hypot(c.vx, c.vy) * Math.hypot(last.vx, last.vy));
    assert.ok(dot > 0.8, `step ${i}: turned too sharply (${dot.toFixed(2)})`);
    last = c;
  }
});

test('owner rules (2026-12-04, entries 100 and 104): light = lots of prey, very few hunters; dark = lots of prey and hunters; toxic = lots of prey and lots of smaller hunters', () => {
  const light = simAt(find('light')).enemyTargets();
  const dark = simAt(find('dark')).enemyTargets();
  const toxic = simAt(find('toxic')).enemyTargets();
  assert.ok(dark.hunters > light.hunters * 8, `hunters light ${light.hunters} vs dark ${dark.hunters}`);
  assert.ok(toxic.hunters >= dark.hunters * 0.9, `hunters toxic ${toxic.hunters} vs dark ${dark.hunters}`);
  assert.ok(light.prey > dark.prey * 0.7, `prey light ${light.prey} vs dark ${dark.prey}`);
  assert.ok(dark.prey >= light.prey && toxic.prey >= dark.prey, `prey ${light.prey}/${dark.prey}/${toxic.prey}`);
  const off = simAt(find('dark'), { zonesOn: false }).enemyTargets();
  assert.ok(off.hunters > dark.hunters, 'dark zones now hold fewer hunters than the no-zone default');
});

test('antidote carriers: often in light zones, sometimes in dark, never in toxic', () => {
  const share = (kind) => {
    let anti = 0;
    let all = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const p = find(kind, seed);
      const s = simAt(p, { currentsOn: false, zoneCarriers: { light: 4, dark: 4, toxic: 4 } }, seed);
      for (let i = 0; i < 60 * 2; i++) s.step(1 / 60, { x: p.x, y: p.y, ...STILL });
      // Count only carriers that are well inside the zone (some appear across a border).
      for (const e of s.enemies) if (e.kind === 'carrier' && s.zoneAt(e.x, e.y)[kind] > 0.95) { all++; if (e.antidote) anti++; }
    }
    return { anti, all };
  };
  const light = share('light');
  const dark = share('dark');
  const toxic = share('toxic');
  assert.ok(light.all > 5 && dark.all > 5 && toxic.all > 5, JSON.stringify({ light, dark, toxic }));
  assert.equal(toxic.anti, 0);
  assert.ok(light.anti / light.all > dark.anti / dark.all + 0.2, JSON.stringify({ light, dark }));
});

test('toxic zones have no food (beyond the starting cluster, which in play is always in a light zone)', () => {
  let toxicFood = 0;
  let checked = 0;
  for (const seed of [1, 2, 3]) {
    const p = find('toxic', seed);
    const s = simAt(p, { currentsOn: false }, seed);
    const start = s.config.chunkSize ?? 600;
    for (const n of s.nutrients) {
      if (Math.abs(n.x - p.x) < start * 1.5 && Math.abs(n.y - p.y) < start * 1.5) continue;
      checked++;
      if (s.zoneAt(n.x, n.y).toxic > 0.95) toxicFood++;
    }
  }
  assert.ok(checked > 0, 'some food nearby in other zones');
  assert.equal(toxicFood, 0);
});

test('light zones hold far more food than dark ones', () => {
  const food = (p) => {
    const s = simAt(p, { currentsOn: false });
    const r = 1500;
    // Beyond the starting patch (always 260 away, the same in every zone).
    return s.nutrients.filter((n) => Math.hypot(n.x - p.x, n.y - p.y) < r && Math.hypot(n.x - p.x, n.y - p.y) > 500).length;
  };
  let light = 0;
  let dark = 0;
  for (const seed of [1, 2, 3]) {
    light += food(find('light', seed));
    dark += food(find('dark', seed));
  }
  assert.ok(light > dark * 2, `light ${light} vs dark ${dark}`);
});

test('toxic zones are where carriers, toxic cells and traps gather; light zones have none', () => {
  const things = (p) => {
    const s = simAt(p, { currentsOn: false, antidoteChance: 0 });
    for (let i = 0; i < 60 * 3; i++) s.step(1 / 60, { x: p.x, y: p.y, ...STILL });
    return {
      carriers: s.enemies.filter((e) => e.kind === 'carrier').length,
      toxic: s.enemies.filter((e) => e.kind === 'toxic').length,
      traps: s.traps.length,
    };
  };
  const light = things(find('light'));
  const toxic = things(find('toxic'));
  assert.equal(light.toxic, 0);
  assert.equal(light.traps, 0);
  assert.ok(toxic.toxic >= 2, JSON.stringify(toxic)); // fewer since 2026-12-08 (spread out)
  assert.ok(toxic.carriers > light.carriers, `${JSON.stringify(light)} vs ${JSON.stringify(toxic)}`);
});

test('currents carry food, enemies and wandering duplicates, but not while the world is calm', () => {
  // Find a strong stream point in pixels (scale 1: pixels = screen units).
  let at = null;
  for (let i = 0; i < 20000 && !at; i++) {
    const p = { x: 5000 + i * 3, y: -2000 };
    if (currentAt(p.x, p.y, 1, W).strength > 0.9) at = p;
  }
  assert.ok(at);
  const quiet = { nutrientDensity: 0, nutrientsPerLevel: 0, enemyStartLevel: 99, hunterStartLevel: 99, idleForageRange: 0 };
  const s = simAt({ x: at.x + 3000, y: at.y }, quiet);
  const cur = s.currentAt(at.x, at.y);
  s.nutrients.push({ x: at.x, y: at.y, vx: 0, vy: 0, phase: 0 });
  const e = s.spawnEnemy('prey', at.x, at.y, 5);
  e.speedMul = 0;
  const n = s.nutrients.at(-1);
  s.step(0.1, { x: at.x + 3000, y: at.y, ...STILL });
  const moved = Math.hypot(n.x - at.x, n.y - at.y);
  assert.ok(moved > Math.hypot(cur.vx, cur.vy) * 0.1 * 0.5, `food moved ${moved.toFixed(1)}`);
  // Calm: no current at all.
  s.calm = true;
  assert.equal(s.currentAt(at.x, at.y).strength, 0);
  const x0 = n.x;
  s.nutrients.forEach((q) => { q.vx = 0; q.vy = 0; });
  s.config.nutrientDrift = 0;
  s.step(0.1, { x: at.x + 3000, y: at.y, ...STILL });
  assert.ok(Math.abs(n.x - x0) < 0.5);
});

test('with zones and currents off, nothing changes from the old rules', () => {
  const s = simAt(find('toxic'), { zonesOn: false, currentsOn: false });
  assert.equal(s.zoneAt(0, 0), null);
  assert.equal(s.zoneMul(0, 0, W.zonePrey), 1);
  assert.equal(s.currentAt(0, 0).strength, 0);
});

test('a strong current pushes duplicates out of formation and sweeps some away, but not during a hold', () => {
  let at = null;
  for (let i = 0; i < 20000 && !at; i++) {
    const p = { x: 5000 + i * 3, y: -2000 };
    if (currentAt(p.x, p.y, 1, W).strength > 0.95 && currentAt(p.x + 60, p.y, 1, W).strength > 0.8) at = p;
  }
  assert.ok(at);
  const quiet = { nutrientDensity: 0, nutrientsPerLevel: 0, enemyStartLevel: 99, hunterStartLevel: 99, idleForageRange: 0, hungerRates: [0], duplicateSizeVariety: 0 };
  const main = { x: at.x, y: at.y, ...STILL };
  const s = simAt(at, quiet);
  const cells = Array.from({ length: 6 }, (_, i) => s.spawnExtra(at.x + 30 * Math.cos(i), at.y + 30 * Math.sin(i)));
  cells.forEach((c) => (c.graceTime = 0));
  for (let i = 0; i < 60 * 6; i++) s.step(1 / 60, main);
  const swept = cells.filter((c) => c.state === 'forage').length;
  assert.ok(swept >= 2, `swept away: ${swept} of 6`);

  // Holding: the group is being pulled in, so the current does not tear it apart.
  const h = simAt(at, quiet);
  const group = Array.from({ length: 6 }, (_, i) => h.spawnExtra(at.x + 30 * Math.cos(i), at.y + 30 * Math.sin(i)));
  group.forEach((c) => (c.graceTime = 0));
  h.extraEaten = h.reorganizeNeed;
  h.holding = true;
  h.step(1 / 60, main);
  assert.ok(h.groupReady);
  const inFormation = group.filter((c) => c.state === 'follow');
  for (let i = 0; i < 30; i++) h.step(1 / 60, main);
  assert.ok(inFormation.length >= 4 && inFormation.every((c) => c.state === 'follow'));
});

// Owner 2026-12-04 (entry 104): prey never kill; big prey are surrounded; light zones safe; toxic zones infect.
test('big prey: the duplicates surround it, wear it down together and eat it; nobody dies when there are enough', () => {
  const p = find('light');
  const s = simAt(p, { currentsOn: false, zonesOn: false, hungerRates: [0], enemyStartLevel: 99, hunterStartLevel: 99, nutrientDensity: 0 });
  for (let i = 0; i < 8; i++) s.spawnExtra(p.x + 30 * Math.cos(i), p.y + 30 * Math.sin(i));
  const prey = s.spawnEnemy('prey', p.x + 120 * s.scale, p.y, s.main.radius * 2.5);
  let killed = false;
  for (let i = 0; i < 60 * 40 && !killed; i++) {
    s.step(1 / 60, { x: prey.x - 60 * s.scale, y: prey.y, ...STILL });
    for (const e of s.drainEvents()) if (e.type === 'eatEnemy') killed = true;
  }
  assert.ok(killed, 'the big prey was eaten');
  assert.ok(s.cells.filter((c) => !c.isMain && c.state !== 'dying').length >= 8, 'no duplicate died');
});

test('toxic water alone does not infect (owner 2026-12-07); with toxicWaterInfect set it does', () => {
  const rate = (kind, extra = {}) => {
    const p = find(kind);
    const s = simAt(p, { ...extra, currentsOn: false, enemyStartLevel: 99, hunterStartLevel: 99, carrierBase: 0, carrierMax: 0 });
    for (let i = 0; i < 10; i++) s.spawnExtra(p.x + 20 * i, p.y);
    for (let i = 0; i < 60 * 30; i++) s.step(1 / 60, { x: p.x, y: p.y, ...STILL });
    const dup = s.cells.filter((c) => !c.isMain && c.state !== 'dying');
    return { toxic: dup.filter((c) => c.mutation?.toxic).length / Math.max(1, dup.length) };
  };
  assert.equal(rate('light').toxic, 0);
  assert.equal(rate('toxic').toxic, 0, 'the water alone spreads nothing');
  const on = rate('toxic', { toxicWaterInfect: 0.07 });
  assert.ok(on.toxic > 0.7, `infected share after 30 s with the old rate: ${on.toxic}`);
});
