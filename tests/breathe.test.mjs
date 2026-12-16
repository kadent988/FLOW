import test from 'node:test';
import assert from 'node:assert/strict';
import { cellCentre, cellOf, GRID, grow, groundAt, lightAt, scatterCell, slopeAt, surfaceOf, WORLD } from '../dist/stages/breathe/World.js';
import { buildModels, VARIANTS } from '../dist/stages/breathe/Models.js';

const dirs = (n) => Array.from({ length: n }, (_, i) => {
  const z = 1 - (2 * (i + 0.5)) / n;
  const a = i * 2.399963;
  const r = Math.sqrt(1 - z * z);
  return [Math.cos(a) * r, z, Math.sin(a) * r];
});

test('breathe world: land and sea, mountains, river channels, snow, climates', () => {
  const pts = dirs(6000);
  const g = pts.map((d) => groundAt(...d));
  const land = g.filter((x) => x.h >= 0).length / g.length;
  assert.ok(land > 0.4 && land < 0.75, 'land share ' + land);
  assert.ok(g.some((x) => x.h > 1.2), 'some peaks');
  assert.ok(g.some((x) => x.river > 0.8 && x.h < 0), 'rivers run below sea level');
  const kinds = new Set(pts.map((d, i) => surfaceOf(g[i].h, slopeAt(d, g[i].h), g[i].mountain)));
  for (const k of ['deep', 'shallow', 'sand', 'soil', 'rock', 'snow']) assert.ok(kinds.has(k), k);
  assert.deepEqual(groundAt(...pts[7]), groundAt(...pts[7]), 'the same place is always the same');
  const biomes = new Set(g.filter((x) => x.h >= 0).map((x) => x.biome));
  for (const b of ['ice', 'alpine', 'temperate', 'rainforest', 'savanna', 'desert', 'wetland', 'mediterranean', 'coral']) assert.ok(biomes.has(b), b);
  // Soft edges: plenty of places belong to two biomes at once; shares always sum to 1.
  const landG = g.filter((x) => x.h >= 0 && x.biome !== 'ice');
  assert.ok(landG.filter((x) => Object.values(x.w).filter((v) => v > 0.2).length >= 2).length > landG.length * 0.1, 'blended edges');
  assert.ok(landG.every((x) => Math.abs(Object.values(x.w).reduce((a, b) => a + b, 0) - 1) < 1e-6));
  // Wetter by the water: coasts and rivers moister than the land's average.
  const avg = landG.reduce((a, x) => a + x.moist, 0) / landG.length;
  const shore = landG.filter((x) => x.h < 0.08);
  assert.ok(shore.reduce((a, x) => a + x.moist, 0) / shore.length > avg, 'moist near water');
  // Colder up high: peaks colder than lowlands.
  const t = (list) => list.reduce((a, x) => a + x.temp, 0) / list.length;
  assert.ok(t(landG.filter((x) => x.h > 1.5)) < t(landG.filter((x) => x.h < 0.3)), 'colder up high');
});

test('breathe light: full under the ray, soft edge, nothing beyond; growth only rises', () => {
  const sun = [0, 1, 0];
  assert.equal(lightAt(sun, sun), 1);
  const at = (dist) => {
    const a = dist / WORLD.radius;
    return lightAt(sun, [Math.sin(a), Math.cos(a), 0]);
  };
  const mid = at(WORLD.light * 0.8);
  assert.ok(mid > 0 && mid < 1, 'soft edge ' + mid);
  assert.equal(at(WORLD.light * 1.01), 0);
  assert.equal(grow(0.4, 0, 5), 0.4);
  assert.equal(grow(0.9, 1, 10), 1);
});

test('breathe scatter: kinds on the right ground, trees apart, the same every time', () => {
  // A band of cells round the middle latitudes, covering every climate but ice.
  const cells = [];
  for (let r = 16; r < 48; r += 3) for (let c = 0; c < GRID.cols; c += 4) cells.push(r * GRID.cols + c);
  const a = cells.flatMap((c) => scatterCell(c, 160, VARIANTS));
  assert.deepEqual(scatterCell(cells[9], 160, VARIANTS), scatterCell(cells[9], 160, VARIANTS));
  const kinds = new Set(a.map((p) => p.kind));
  // (Waterfalls are too rare for this sample: their own tests find them.)
  for (const k of Object.keys(VARIANTS)) if (k !== 'waterfall') assert.ok(kinds.has(k), k);
  assert.ok(a.every((p) => (p.h >= 0 || ((p.kind === 'lily' || p.kind === 'reeds') && p.h > -0.16) || ((p.kind === 'coral' || p.kind === 'rock') && p.h > -0.31)) && p.variant >= 0 && p.variant < VARIANTS[p.kind]), 'on land (lilies, reeds and reef in shallows), known variant');
  const oaks = a.filter((p) => p.kind === 'oak');
  assert.ok(oaks.filter((p) => p.variant >= 3).length < oaks.length * 0.25, 'autumn oaks are few');
  for (const c of cells.slice(0, 40)) {
    const trees = scatterCell(c, 160, VARIANTS).filter((p) => p.kind === 'oak');
    for (let i = 0; i < trees.length; i++)
      for (let j = i + 1; j < trees.length; j++) {
        const p = trees[i].dir, q = trees[j].dir;
        assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * WORLD.radius > 0.12, 'oaks keep apart');
      }
  }
});

test('breathe cells: every place in its cell, centres round trip', () => {
  for (let c = 0; c < GRID.rows * GRID.cols; c += 97) assert.equal(cellOf(cellCentre(c)), c);
  const spots = scatterCell(1234, 160, VARIANTS);
  assert.ok(spots.every((p) => cellOf(p.dir) === 1234));
});

test('breathe models: every kind and variant, far meshes lighter, a tint flag on every vertex', () => {
  const models = buildModels();
  // Waterfalls are drawn along their course (Water.ts), not as models.
  for (const [k, n] of Object.entries(VARIANTS)) assert.equal(models.filter((m) => m.kind === k).length, k === 'waterfall' ? 0 : n, k);
  for (const m of models) {
    const tris = m.near.attributes.position.count / 3;
    assert.ok(tris > 0 && tris < 3000, `${m.kind} ${m.variant}: ${tris}`);
    assert.equal(m.near.attributes.aTint.count, m.near.attributes.position.count);
    if (m.far) assert.ok(m.far.attributes.position.count <= m.near.attributes.position.count, `${m.kind} far lighter`);
    assert.ok(m.near.attributes.position.array.every(Number.isFinite), `${m.kind} finite`);
  }
});

test('breathe ecology: light raises life, seeds spread alone, cover before shrubs before trees, never falls', async () => {
  const { LifeField, ECO, growthAt, sproutOf, gridPos, paceOf, layerOf, COVER, SHRUB, TREE } = await import('../dist/stages/breathe/Ecology.js');
  const n = GRID.rows * GRID.cols;
  const w = new Float32Array(n);
  const row = 32;
  for (let c = 0; c < 40; c++) w[row * GRID.cols + c] = 1; // a strip of land
  const at = (c) => row * GRID.cols + c;
  const f = new LifeField(w);
  const sun = cellCentre(at(5));
  for (let t = 0; t < 30; t++) f.step(0.1, sun, 1);
  const [cv, sh, tr] = f.layers;
  assert.ok(cv[at(5)] > 0.5, 'lit cover grows ' + cv[at(5)]);
  assert.ok(cv[at(5)] > sh[at(5)] && sh[at(5)] > tr[at(5)], 'cover, then shrubs, then trees');
  const g = new LifeField(w);
  for (let t = 0; t < 30; t++) g.step(0.1, sun, ECO.boost);
  assert.ok(g.v[at(5)] > f.v[at(5)], 'holding grows faster');
  assert.equal(f.v[(row + 3) * GRID.cols + 5], 0, 'sea never grows');
  const before = f.layers.map((L) => Array.from(L));
  for (let t = 0; t < 900; t++) f.step(0.1, null);
  assert.ok(f.layers.every((L, l) => L.every((x, i) => x >= before[l][i])), 'never falls');
  assert.ok(cv[at(10)] > 0, 'seeds spread without light');
  assert.ok(cv[at(10)] > tr[at(10)], 'trees spread slower than cover');
  assert.ok(f.fert[at(5)] > 0.6, 'life enriches the soil');
  assert.ok(f.progress() > 0 && f.progress() < 1);
  f.fill(ECO.full);
  assert.ok(Math.abs(f.progress() - 1) < 1e-6);
  const [fr, fc] = gridPos(cellCentre(at(7)));
  assert.ok(Math.abs(f.sample(fr, fc, COVER) - cv[at(7)]) < 1e-6, 'sample at a centre is its cell');
  assert.ok(paceOf(0.1, 0.1) > 0.4 && paceOf(0.9, 0.9) > paceOf(0.2, 0.2), 'dry, poor ground slower but never stopped');
  assert.equal(layerOf('grass'), COVER);
  assert.equal(layerOf('fern'), SHRUB);
  assert.equal(layerOf('oak'), TREE);
  assert.equal(layerOf('rock'), -1);
  assert.equal(growthAt(1, ...sproutOf('oak', 1)), 1);
  assert.equal(growthAt(0, ...sproutOf('grass', 0.5)), 0);
});

test('breathe sky: day and night, fronts move and fade, weather differs by place, rain waters the ground', async () => {
  const { daylight, DAY, Weather } = await import('../dist/stages/breathe/Sky.js');
  const { LifeField } = await import('../dist/stages/breathe/Ecology.js');
  const noon = daylight(DAY.light / 2), dusk = daylight(DAY.light * 0.97), night = daylight(DAY.light + (1 - DAY.light) / 2);
  assert.ok(noon.elev > 0.95 && noon.day === 1 && noon.gold < 0.1, 'noon high and plain');
  assert.ok(dusk.gold > 0.4, 'evening golden ' + dusk.gold);
  assert.ok(night.elev < -0.9 && night.day === 0 && night.stars > 0.9, 'night');
  assert.ok(night.hemiI > 0.4, 'night never black');
  for (let p = 0; p < 1; p += 0.01) { const L = daylight(p); assert.ok([...L.sun, ...L.sky, L.sunI, L.hemiI].every(Number.isFinite)); }
  // Phase 3: one world sun on one clock; each place has its own hour; evening warmer than morning.
  const { sunDir, daylightAt } = await import('../dist/stages/breathe/Sky.js');
  const s0 = sunDir(0, 0), sHalf = sunDir(DAY.length / 2, 0);
  assert.ok(Math.abs(Math.hypot(...s0) - 1) < 1e-9 && s0[0] * sHalf[0] + s0[2] * sHalf[2] < -0.8, 'sun goes round in a day');
  const morning = daylightAt(0.1, true), evening = daylightAt(0.1, false), twilight = daylightAt(-0.2, false);
  assert.ok(evening.sun[2] < morning.sun[2], 'evening warmer than morning');
  assert.ok(twilight.day < 0.05 && twilight.sky[2] > twilight.sky[0], 'twilight blue-purple');
  const w = new Weather(3);
  const f0 = w.fronts[0];
  const d0 = [...f0.dir];
  w.step(1);
  assert.ok(w.fronts[0] !== f0 || Math.hypot(f0.dir[0] - d0[0], f0.dir[1] - d0[1], f0.dir[2] - d0[2]) > 0, 'fronts move');
  for (let t = 0; t < 400; t++) w.step(1);
  assert.equal(w.fronts.length, 7, 'spent fronts replaced');
  // Sample the globe: some places rain, some are clear, all values in range.
  let rainy = 0, clear = 0;
  for (let i = 0; i < 2000; i++) {
    const z = (i / 1000) - 1, a = i * 2.39996, r = Math.sqrt(1 - z * z);
    const h = w.at([Math.cos(a) * r, z, Math.sin(a) * r]);
    assert.ok([h.cloud, h.rain, h.storm, h.fog].every((x) => x >= 0 && x <= 1));
    assert.ok(h.storm <= h.rain + 1e-9, 'storms rain');
    if (h.rain > 0.2) rainy++;
    if (h.cloud === 0) clear++;
  }
  assert.ok(rainy > 20 && clear > 600, 'regional weather ' + rainy + ' ' + clear);
  // Rain makes a cell grow faster, and the ground dries again.
  const n = GRID.rows * GRID.cols, wt = new Float32Array(n).fill(0); wt[100] = wt[101] = 1;
  const dry = new LifeField(wt, new Float32Array(n).fill(0.2)), wet = new LifeField(wt, new Float32Array(n).fill(0.2));
  const sun = cellCentre(100);
  for (let t = 0; t < 20; t++) { wet.water(100, 1); dry.step(0.1, sun); wet.step(0.1, sun); }
  assert.ok(wet.v[100] > dry.v[100], 'rain speeds growth');
  for (let t = 0; t < 1000; t++) wet.step(0.1, null);
  assert.ok(wet.wet[100] < 0.2, 'ground dries');
});

test('breathe terrain: broad landforms with some cliffs, not jagged, bowls hold lakes', async () => {
  const { groundAt, slopeAt } = await import('../dist/stages/breathe/World.js');
  let land = 0, cliff = 0, flat = 0, inland = 0;
  for (let i = 0; i < 6000; i++) {
    const z = 1 - (2 * (i + 0.5)) / 6000, a = i * 2.399963, r = Math.sqrt(1 - z * z);
    const d = [Math.cos(a) * r, z, Math.sin(a) * r];
    const g = groundAt(...d);
    assert.ok(Number.isFinite(g.h) && g.h < 4, 'finite, bounded');
    if (g.h < 0.02) continue;
    land++;
    const s = slopeAt(d, g.h);
    if (s > 0.42) cliff++;
    if (s < 0.12) flat++;
  }
  assert.ok(cliff / land > 0.02 && cliff / land < 0.35, 'some cliffs, not everywhere ' + cliff / land);
  assert.ok(flat / land > 0.3, 'broad gentle ground ' + flat / land);
  // Lakes: water on land well away from the sea (low ground fully ringed by land).
  for (let i = 0; i < 20000 && inland === 0; i++) {
    const z = 1 - (2 * (i + 0.5)) / 20000, a = i * 2.399963, r = Math.sqrt(1 - z * z);
    const g = groundAt(Math.cos(a) * r, z, Math.sin(a) * r);
    if (g.h < -0.1 && g.h > -0.2 && g.mountain === 0 && g.river === 0 && g.biome !== 'ice') inland++;
  }
  assert.ok(inland > 0, 'bowls with water exist');
});

test('breathe water: rivers with tributaries and ponds exist, waterfalls stand on cliffs above water', async () => {
  const { groundAt, scatterCell, GRID, slopeAt } = await import('../dist/stages/breathe/World.js');
  const { VARIANTS } = await import('../dist/stages/breathe/Models.js');
  let river = 0;
  for (let i = 0; i < 20000; i++) {
    const z = 1 - (2 * (i + 0.5)) / 20000, a = i * 2.399963, r = Math.sqrt(1 - z * z);
    if (groundAt(Math.cos(a) * r, z, Math.sin(a) * r).river > 0.5) river++;
  }
  assert.ok(river > 100, 'river channels ' + river);
  let falls = 0;
  for (let c = 0; c < GRID.rows * GRID.cols; c++) {
    for (const p of scatterCell(c, 160, VARIANTS)) {
      if (p.kind !== 'waterfall') continue;
      falls++;
      assert.ok(p.h > 0.6 && Number.isFinite(p.yaw), 'on high ground, with a direction');
      assert.ok(slopeAt(p.dir, p.h) >= 0.4, 'on a cliff');
    }
  }
  assert.ok(falls >= 5 && falls < 60, 'waterfalls: few ' + falls);
});

test('breathe rivers flow: a unit direction along the channel, downstream towards lower land', async () => {
  const { groundAt, flowAt } = await import('../dist/stages/breathe/World.js');
  let n = 0;
  for (let i = 0; i < 20000 && n < 60; i++) {
    const z = 1 - (2 * (i + 0.5)) / 20000, a = i * 2.399963, r = Math.sqrt(1 - z * z);
    const d = [Math.cos(a) * r, z, Math.sin(a) * r];
    if (groundAt(...d).river < 0.7) continue;
    const f = flowAt(d);
    if (!f) continue;
    n++;
    assert.ok(Math.abs(Math.hypot(...f) - 1) < 1e-6, 'unit');
    assert.ok(Math.abs(f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) < 0.05, 'along the ground, not up or down');
  }
  assert.ok(n >= 30, 'flow found on rivers ' + n);
});

test('breathe shore: distance to the shoreline, facing away from it, open water reached, lakes calm', async () => {
  const { shoreField, NO_REACH } = await import('../dist/stages/breathe/Shore.js');
  // A flat strip far from the origin (so "up" is +y): sea for x < 5.5, land beyond; a little pond on the land.
  const W = 20, H = 6, pos = [], hs = [], index = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    pos.push(i, 100, j);
    hs.push(i === 15 && j === 3 ? -0.1 : (i - 5.5) * 0.1);
  }
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i;
    index.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
  }
  // Two corners at one place (a zero-length edge), as the planet's mesh has: must not loop forever.
  pos.push(2, 100, 2);
  hs.push((2 - 5.5) * 0.1);
  index.push(2 * W + 2, W * H, 2 * W + 3);
  const f = shoreField(new Float32Array(pos), new Float32Array(hs), index);
  const at = (i, j) => j * W + i;
  assert.ok(Math.abs(f.dist[at(2, 2)] - 3.5) < 0.05, 'distance ' + f.dist[at(2, 2)]);
  assert.ok(f.away[at(2, 2) * 3] < -0.99, 'away from the shore');
  assert.ok(f.dist[at(6, 2)] < 0, 'land a little below zero');
  assert.equal(f.reach[at(1, 2)], 0, 'open water');
  assert.ok(f.reach[at(5, 2)] > 0 && f.reach[at(5, 2)] < 5, 'near shore reached');
  assert.equal(f.reach[at(15, 3)], NO_REACH, 'the pond is calm');
});

test('breathe waterfalls: each runs over its lip and down to the water, never climbing', async () => {
  const { scatterCell, fallCourse, GRID, groundAt } = await import('../dist/stages/breathe/World.js');
  const { VARIANTS } = await import('../dist/stages/breathe/Models.js');
  let falls = 0, traced = 0;
  for (let c = 0; c < GRID.rows * GRID.cols && falls < 40; c++) {
    for (const p of scatterCell(c, 160, VARIANTS)) {
      if (p.kind !== 'waterfall') continue;
      falls++;
      const f = fallCourse(p.dir);
      if (!f) continue;
      traced++;
      assert.ok(f.lip > 0 && f.dirs.length > f.lip + 1, 'a stream and a fall');
      // Into the water below: the sea, or a river or lake at its own height (phase 6).
      const end = f.dirs[f.dirs.length - 1], ge = groundAt(...end);
      assert.ok(ge.h <= ge.level && f.hs[f.hs.length - 1] <= ge.level + 0.01, 'reaches the water');
      assert.ok(f.hs[f.lip] - f.hs[f.hs.length - 1] > 0.5, 'a big drop');
      for (let i = f.lip + 1; i < f.hs.length; i++) assert.ok(f.hs[i] <= f.hs[i - 1] + 1e-9, 'never climbs');
    }
  }
  assert.ok(traced >= falls * 0.85 && traced >= 5, `traced ${traced} of ${falls}`);
});

test('breathe clouds: fronts packed for the shader, the wind turns smoothly', async () => {
  const THREE = await import('three');
  const { cloudField, packFronts, frontCloud, Wind, CLOUDS } = await import('../dist/stages/breathe/Clouds.js');
  const f = cloudField(18, { value: 0 });
  const storm = { kind: 'storm', dir: [0, 1, 0], axis: [1, 0, 0], speed: 0, radius: 0.5, strength: 1, age: 30, life: 100 };
  packFronts(f, [storm]);
  assert.ok(Math.abs(f.uFront.value[0].w - Math.cos(0.5)) < 1e-9 && f.uFrontK.value[0].x > 0.9 && f.uFrontK.value[0].y > 0.6, 'storm packed');
  assert.equal(f.uFrontK.value[1].x, 0, 'unused slots empty');
  assert.ok(frontCloud({ ...storm, kind: 'fog' }).cloud <= 0.2, 'fog adds little cloud');
  const w = new Wind();
  for (let i = 0; i < 600; i++) w.update(0.1, [storm], 1, f);
  assert.ok(Math.abs(w.turn.length() - 1) < 1e-9, 'unit turn');
  assert.ok(w.speed > CLOUDS.windSpeed * 1.5, 'storm speeds the wind');
  const m = f.uWind.value, v = new THREE.Vector3(0, 0, 1).applyMatrix3(m);
  assert.ok(Math.abs(v.length() - 1) < 1e-6, 'field frame is a rotation');
});

test('breathe outcrops: stones gather by slope foot, banks and patches', async () => {
  const { outcrop, groundAt } = await import('../dist/stages/breathe/World.js');
  const g = groundAt(1, 0, 0);
  const flat = outcrop([1, 0, 0], 0, { ...g, river: 0 }), foot = outcrop([1, 0, 0], 0.22, { ...g, river: 0 }), bank = outcrop([1, 0, 0], 0, { ...g, river: 0.3 });
  assert.ok(foot > flat && bank > flat, 'foot ' + foot + ' bank ' + bank + ' flat ' + flat);
  assert.ok([flat, foot, bank].every((v) => v >= 0 && v <= 1));
  // Flat grassland is seldom rocky; mountain flanks are rockier (terrain brief, geology).
  assert.ok(outcrop([1, 0, 0], 0, { ...g, river: 0, mountain: 0.3 }) >= outcrop([1, 0, 0], 0, { ...g, river: 0, mountain: 0 }));
});

test('breathe rivers: drainage network, water at its own height, flows downhill', async () => {
  const { riverNet, groundAt, flowAt } = await import('../dist/stages/breathe/World.js');
  const net = riverNet();
  assert.ok(net.riverCells > 200 && net.riverCells < 3000, 'river nodes ' + net.riverCells);
  assert.ok(net.lakeCells > 50, 'lakes ' + net.lakeCells);
  assert.ok(net.pools > 20, 'every stream rises from a pool ' + net.pools);
  // Each segment's water never climbs downstream.
  for (let o = 0; o < net.seg.length; o += 12) assert.ok(net.seg[o + 7] <= net.seg[o + 6] + 1e-3, 'downhill');
  let high = 0, n = 0, flowing = 0;
  for (let i = 0; i < 20000; i++) {
    const z = Math.sin(i * 12.9898) * 0.98, a = i * 2.399, r = Math.sqrt(1 - z * z);
    const d = [Math.cos(a) * r, z, Math.sin(a) * r], g = groundAt(...d);
    if (g.river > 0.8 && g.h < g.level) {
      n++;
      if (g.level > 0.2) high++;
      if (flowAt(d)) flowing++;
    }
  }
  assert.ok(n > 100 && high > 10, 'rivers ' + n + ', above the sea ' + high);
  // All but the still spring pools have a current.
  assert.ok(flowing > n * 0.7, 'flowing ' + flowing + ' of ' + n);
});

test('breathe: plants have their own proportions and colour; woods gather in groves (phase 7)', async () => {
  const W = await import('../dist/stages/breathe/World.js');
  const tall = [], tones = [];
  let open = 0, wood = 0;
  for (let i = 0; i < 400; i++) {
    const z = 1 - (2 * (i + 0.5)) / 400, a = i * 2.39996, r = Math.sqrt(1 - z * z);
    const d = [Math.cos(a) * r, z, Math.sin(a) * r];
    const f = W.formOf('oak', d, W.grove(d));
    assert.ok(f.tall > 0.7 && f.tall < 1.4 && f.wide > 0.8 && f.wide < 1.2 && Math.abs(f.tone) <= 1, 'in range');
    assert.deepEqual(f, W.formOf('oak', d, W.grove(d)), 'the same every time');
    tall.push(f.tall); tones.push(f.tone);
    if (W.grove(d) < 0.1) open++; else if (W.grove(d) > 0.9) wood++;
    assert.deepEqual(W.formOf('flower', d, 0.5), { tall: 1, wide: 1, deep: 1, lean: [0, 0], tone: 0 }, 'flowers keep their shape');
  }
  assert.ok(Math.max(...tall) - Math.min(...tall) > 0.25 && Math.max(...tones) - Math.min(...tones) > 0.8, 'they vary');
  assert.ok(open > 40 && wood > 40, 'clearings ' + open + ' and woods ' + wood);
});

test('breathe: snow lies lower where it is cold; mountains differ in height (phase 8)', async () => {
  const W = await import('../dist/stages/breathe/World.js');
  assert.ok(W.snowLine(0.1) < W.snowLine(0.45) && W.snowLine(0.45) < W.snowLine(0.9), 'snow line by warmth');
  const peaks = [];
  for (let i = 0; i < 20000; i++) {
    const z = 1 - (2 * (i + 0.5)) / 20000, a = i * 2.39996, r = Math.sqrt(1 - z * z);
    const g = W.groundAt(Math.cos(a) * r, z, Math.sin(a) * r);
    if (g.mountain > 0.4) peaks.push(g.h);
  }
  peaks.sort((p, q) => p - q);
  assert.ok(peaks.length > 50, 'mountains ' + peaks.length);
  assert.ok(peaks[Math.floor(peaks.length * 0.9)] - peaks[Math.floor(peaks.length * 0.1)] > 0.6, 'low and high ranges');
});

test('breathe wildlife: flocks fly round the planet, herds graze in the open, fish swim in deep water (phase 11)', async () => {
  const Wl = await import('../dist/stages/breathe/Wildlife.js');
  const W = await import('../dist/stages/breathe/World.js');
  const [f] = Wl.makeFlocks(1);
  const a = Wl.flockAt(f, 0), b = Wl.flockAt(f, 30);
  assert.ok(Math.abs(Math.hypot(...a.at) - 1) < 1e-6 && Math.abs(a.at[0] * a.fwd[0] + a.at[1] * a.fwd[1] + a.at[2] * a.fwd[2]) < 1e-6, 'on the sphere, heading along it');
  assert.ok(a.at[0] * b.at[0] + a.at[1] * b.at[1] + a.at[2] * b.at[2] < 0.9999, 'it moves');
  assert.deepEqual(Wl.birdAt(f, 3, 12), Wl.birdAt(f, 3, 12), 'the same every time');
  const herds = Wl.herdSites(10);
  assert.ok(herds.length >= 8, 'herds ' + herds.length);
  for (const s of herds) {
    const g = W.groundAt(...s);
    assert.ok(g.h > 0.05 && g.level <= 0.02, 'on dry land');
    for (let t = 0; t < 600; t += 97) {
      const p = Wl.animalAt(s, 2, t).at;
      assert.ok(p[0] * s[0] + p[1] * s[1] + p[2] * s[2] > Math.cos(0.03), 'stays near its site');
    }
  }
  const fish = Wl.fishSites(10);
  assert.ok(fish.length >= 5, 'fish spots ' + fish.length);
  for (const s of fish) assert.ok(W.groundAt(...s.at).level - W.groundAt(...s.at).h > 0.08, 'deep water');
});

test('breathe river mouths: every river that reaches the sea is water all the way in, below low tide', async () => {
  const { riverNet } = await import('../dist/stages/breathe/World.js');
  const net = riverNet(), s = net.seg, m = s.length / 12;
  const key = (o) => [s[o], s[o + 1], s[o + 2]].map((v) => v.toFixed(5)).join();
  const starts = new Set();
  for (let k = 0; k < m; k++) starts.add(key(k * 12));
  let mouths = 0;
  for (let k = 0; k < m; k++) {
    const o = k * 12;
    if (s[o] === s[o + 3] && s[o + 1] === s[o + 4]) continue;
    if (starts.has(key(o + 3))) continue;
    if (groundAt(s[o + 3], s[o + 4], s[o + 5]).h >= 0) continue;
    mouths++;
    for (let t = 0; t <= 1.0001; t += 0.0625) {
      const p = [0, 1, 2].map((i) => s[o + i] + (s[o + 3 + i] - s[o + i]) * t);
      const l = Math.hypot(...p);
      const g = groundAt(p[0] / l, p[1] / l, p[2] / l);
      // Wet where the river's own water stands, or under the sea at low tide (0.028 down).
      assert.ok(g.h < g.level && (g.level > 0.001 || g.h < -0.028), `mouth ${k} dry at t=${t}: h ${g.h.toFixed(3)} level ${g.level.toFixed(3)}`);
    }
  }
  assert.ok(mouths > 10, 'mouths ' + mouths);
});
