import test from 'node:test';
import assert from 'node:assert/strict';
import { GROWTH, maturity, pointsFor, pointsForProgress } from '../dist/meta/tree/TreeGrowth.js';
import { BRANCHES, buildArchitecture, limbsAt, PLANTS, SHAPES } from '../dist/meta/tree/TreeBranches.js';
import { leavesAt } from '../dist/meta/tree/TreeLeaves.js';
import { addRun, loadText, newRecord, progressOf, saveText, treeAt, withProgress } from '../dist/meta/tree/TreeRecord.js';

const PLAIN = { finished: true, boss: false, finds: 0 };
const SET = { seed: 5, plant: 'tree', density: 1, shape: 'round', leafDensity: 1 };
const runs = (n, o = PLAIN, seed = 5) => {
  let r = newRecord(seed);
  for (let i = 0; i < n; i++) r = addRun(r, o);
  return r;
};

test('growth: it takes a lot of runs to grow fully, but the first runs already show', () => {
  const m = (n) => maturity(runs(n).saplings[0].points);
  assert.ok(m(1) > 0.03, 'one run shows');
  assert.ok(m(100) < 0.95, 'not grown at 100 runs: ' + m(100));
  assert.equal(m(GROWTH.full / pointsFor(PLAIN)), 1, 'grown at full points');
});

test('growth: progress and points are inverses', () => {
  for (const p of [0, 0.1, 0.37, 0.8, 1]) assert.ok(Math.abs(maturity(pointsForProgress(p)) - p) < 1e-9, String(p));
});

test('branches: the same settings always build the same tree', () => {
  assert.deepEqual(buildArchitecture(SET), buildArchitecture(SET));
  assert.notDeepEqual(buildArchitecture(SET), buildArchitecture({ ...SET, seed: 6 }));
});

test('branches: branches come out of branches, at every depth, within the cap, for every shape', () => {
  for (const shape of SHAPES) {
    for (const density of [0.4, 1, 2]) {
      const arch = buildArchitecture({ ...SET, shape, density });
      assert.ok(arch.length <= BRANCHES.maxLimbs, shape);
      assert.ok(arch.some((l) => l.depth >= 3), `${shape} ${density} reaches depth 3`);
      for (const l of arch) {
        if (l.parent < 0) continue;
        const parent = arch[l.parent];
        assert.equal(l.depth, parent.depth + 1);
        // A child starts after its parent, from the part of the parent already grown.
        assert.ok(l.birth > parent.birth, 'born after its parent');
        assert.ok(l.radius <= parent.radius, 'never thicker than its parent');
      }
      assert.ok(Math.max(...arch.map((l) => l.birth + l.grow)) <= BRANCHES.done + 1e-9, 'all grown by the end');
    }
  }
  assert.ok(buildArchitecture({ ...SET, density: 2 }).length > buildArchitecture({ ...SET, density: 0.5 }).length, 'density adds branches');
});

test('branches: nothing at 0; limbs emerge at different times, extend and thicken as progress rises', () => {
  const arch = buildArchitecture(SET);
  assert.equal(limbsAt(arch, 0).length, 0);
  let lastCount = 0;
  let last = new Map();
  for (let p = 0.02; p <= 1.0001; p += 0.02) {
    const views = limbsAt(arch, p);
    assert.ok(views.length >= lastCount, 'limbs never vanish');
    for (const v of views) {
      const before = last.get(v.limb.id);
      if (before) {
        assert.ok(v.grown >= before.grown - 1e-9, 'extends');
        assert.ok(v.radii[0] >= before.r - 1e-9, 'thickens');
      }
      last.set(v.limb.id, { grown: v.grown, r: v.radii[0] });
    }
    lastCount = views.length;
  }
  const mid = limbsAt(arch, 0.3);
  assert.ok(mid.length > 1 && mid.length < arch.length, 'part way: some limbs, not all');
  assert.equal(limbsAt(arch, 1).length, arch.length);
});

test('leaves: a sapling already has leaves; buds come before leaves', () => {
  const arch = buildArchitecture(SET);
  const sapling = leavesAt(arch, SET, 0.05);
  assert.ok(sapling.some((l) => l.kind === 'leaf'), 'leaves on the sapling');
  assert.ok(sapling.some((l) => l.kind === 'bud'), 'a growing bud');
  for (const l of leavesAt(arch, SET, 0.5)) {
    assert.ok(l.unfold >= 0 && l.unfold <= 1);
    if (l.kind === 'bud') assert.equal(l.unfold, 0);
  }
});

test('leaves: the old wood sheds, the outer shoots keep theirs, leaf density counts', () => {
  const arch = buildArchitecture(SET);
  const grown = leavesAt(arch, SET, 1);
  // Leaves sitting on the trunk's lower half (within a hair of its path).
  const trunk = arch[0].path.slice(0, Math.ceil(arch[0].path.length / 2));
  const nearTrunk = (p) => trunk.some((a, i) => {
    const b = trunk[i + 1];
    if (!b) return false;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / len2));
    return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t) < 1e-6;
  });
  const trunkLeaves = (p) => leavesAt(arch, SET, p).filter((l) => l.kind === 'leaf' && nearTrunk(l.p)).length;
  assert.ok(trunkLeaves(0.35) > 3, 'the young trunk is in leaf: ' + trunkLeaves(0.35));
  assert.equal(trunkLeaves(1), 0, 'the old trunk is bare');
  assert.ok(grown.filter((l) => l.kind === 'leaf').length > 200, 'a full crown');
  assert.ok(leavesAt(arch, { ...SET, leafDensity: 2 }, 1).length > leavesAt(arch, { ...SET, leafDensity: 0.5 }, 1).length);
});

test('leaves: discoveries hang catkins', () => {
  const arch = buildArchitecture(SET);
  assert.equal(leavesAt(arch, SET, 1, 0).filter((l) => l.kind === 'catkin').length, 0);
  assert.equal(leavesAt(arch, SET, 1, 12).filter((l) => l.kind === 'catkin').length, 12);
});

test('record: save and restore round-trips, and bad saves are refused or cleaned', () => {
  const base = runs(20);
  const r = withProgress({ ...base, pot: 3, backdrop: 'cyanotype', pots: [...base.pots, 'pot:Metal/Brass'], saplings: [{ ...base.saplings[0], kind: 'cane-0', colouring: 0, settings: { seed: 9, plant: 'cane', density: 1.4, shape: 'weeping', leafDensity: 0.7 } }] }, 0.42);
  const back = loadText(saveText(r));
  assert.deepEqual(back, r);
  assert.ok(Math.abs(progressOf(back) - 0.42) < 1e-9);
  assert.deepEqual(treeAt(back), treeAt(r), 'the same tree comes back');
  assert.equal(loadText(null), null);
  assert.equal(loadText('not json'), null);
  assert.equal(loadText('{"settings":{}}'), null);
  assert.equal(loadText('{"saplings":[]}'), null);
  const odd = loadText(JSON.stringify({ saplings: [{ settings: { seed: 3, density: 99, shape: 'cube' }, points: -5 }, 'junk'], current: 9 })).saplings[0];
  assert.equal(odd.settings.density, 2);
  // A save from before species (no version) takes its species' shape: the willow weeps.
  assert.equal(odd.settings.shape, 'weeping');
  assert.equal(odd.settings.plant, 'tree');
  assert.equal(odd.points, 0);
  assert.equal(odd.kind, 'tree-0');
});

test('plants: every kind grows, has leaves as a seedling and when grown, and is deterministic', () => {
  for (const plant of PLANTS.filter((p) => p !== 'succulent' && p !== 'fern' && p !== 'flower')) {
    const s = { ...SET, plant };
    const arch = buildArchitecture(s);
    assert.deepEqual(arch, buildArchitecture(s), plant);
    assert.ok(arch.length >= 1 && arch.length <= BRANCHES.maxLimbs, plant);
    assert.ok(leavesAt(arch, s, 0.08).some((l) => l.kind === 'leaf'), `${plant} seedling in leaf`);
    assert.ok(leavesAt(arch, s, 1).filter((l) => l.kind === 'leaf').length > 8, `${plant} grown in leaf`);
  }
  // A cane plant is a clump of stems from the soil; a fig is one stem with at most a few branches.
  const canes = buildArchitecture({ ...SET, plant: 'cane' });
  assert.ok(canes.filter((l) => l.parent < 0).length >= 3 && canes.every((l) => l.depth === 0));
  const fig = buildArchitecture({ ...SET, plant: 'fiddle' });
  assert.equal(fig.filter((l) => l.parent < 0).length, 1);
  assert.ok(fig.length <= 6);
});

test('succulent: leaves appear one by one from the centre, then lengthen, widen, uncurl and lean out', async () => {
  const { ROSETTE_DEFAULTS, rosetteAt, cleanRosette } = await import('../dist/meta/tree/Rosette.js');
  const S = ROSETTE_DEFAULTS;
  assert.equal(rosetteAt(S, 5, 0).length, 0, 'nothing at 0');
  assert.deepEqual(rosetteAt(S, 5, 0.5), rosetteAt(S, 5, 0.5), 'deterministic');
  let count = 0;
  let last = new Map();
  for (let p = 0.01; p <= 1.0001; p += 0.01) {
    const leaves = rosetteAt(S, 5, p);
    assert.ok(leaves.length >= count, 'leaves never vanish');
    count = leaves.length;
    for (const l of leaves) {
      const b = last.get(l.rank);
      if (b && l.dry === 0) {
        assert.ok(l.length >= b.length - 1e-12, 'lengthens');
        assert.ok(l.width >= b.width - 1e-12, 'widens');
        assert.ok(l.tilt >= b.tilt - 1e-12, 'leans out');
        assert.ok(l.open >= b.open - 1e-12, 'opens');
      }
      last.set(l.rank, l);
    }
  }
  assert.equal(count, S.leaves, 'all leaves by the end');
  const grown = rosetteAt(S, 5, 1);
  // A new leaf is an upright cupped bud; the outer ones lean far out with a gentle curve.
  const young = rosetteAt(S, 5, 0.3).at(-1);
  assert.ok(young.open < 0.2 && young.tilt < 0.4 && young.curl > 1);
  assert.ok(grown[3].tilt > 1 && grown[3].curl < 0.7);
  assert.ok(grown[0].dry > 0 && grown[10].dry === 0, 'the oldest leaves dry');
  // A sapling already has a few leaves.
  assert.ok(rosetteAt(S, 5, 0.08).length >= 3);
  assert.ok(rosetteAt({ ...S, openness: 1.4 }, 5, 1)[8].tilt > rosetteAt({ ...S, openness: 0.6 }, 5, 1)[8].tilt);
  const c = cleanRosette({ leaves: 500, blush: -2 });
  assert.equal(c.leaves, 60);
  assert.equal(c.blush, 0);
  assert.equal(c.openness, S.openness);
});

test('succulent motion: leaves settle with a small overshoot; the plant leans slowly towards the light', async () => {
  const { settle, leanTowards, MOTION } = await import('../dist/meta/tree/Rosette.js');
  const target = { tilt: 1, curl: 0.5 };
  let m = settle(undefined, { tilt: 0.2, curl: 1.4 }, 0.016);
  assert.equal(m.tilt, 0.2, 'a new leaf starts where it is');
  let most = 0;
  for (let i = 0; i < 180; i++) {
    m = settle(m, target, 1 / 60);
    most = Math.max(most, m.tilt);
  }
  assert.ok(Math.abs(m.tilt - 1) < 0.01 && Math.abs(m.curl - 0.5) < 0.01, 'settled within 3 s');
  assert.ok(most > 1.001 && most < 1.25, 'a small overshoot');
  // A big step is as stable as small ones.
  assert.ok(Math.abs(settle({ tilt: 0, curl: 0, vTilt: 0, vCurl: 0 }, target, 0.5).tilt) < 2);
  let lean = [0, 0];
  for (let i = 0; i < 60; i++) lean = leanTowards(lean, 1, 0, 0.05);
  assert.ok(lean[0] > 0 && lean[0] < MOTION.lightLean * 0.5, 'gradual: under half way in 3 s');
  for (let i = 0; i < 1200; i++) lean = leanTowards(lean, 1, 0, 0.05);
  assert.ok(Math.abs(lean[0] - MOTION.lightLean) < 0.005 && Math.abs(lean[1]) < 1e-9);
});

test('succulent forms: the star is narrow and pointed; the tower grows pairs up a lengthening stem; no two leaves match', async () => {
  const { ROSETTE_DEFAULTS, rosetteAt, succulentStem, cleanRosette } = await import('../dist/meta/tree/Rosette.js');
  const star = rosetteAt({ ...ROSETTE_DEFAULTS, form: 'star' }, 9, 1);
  const ros = rosetteAt(ROSETTE_DEFAULTS, 9, 1);
  const ratio = (ls) => ls.reduce((t, l) => t + l.width / l.length, 0) / ls.length;
  assert.ok(ratio(star) < ratio(ros) * 0.7, 'star leaves are narrower');
  assert.ok(star.every((l) => l.point > 0.7), 'star leaves are pointed');
  const tower = rosetteAt({ ...ROSETTE_DEFAULTS, form: 'tower' }, 9, 1);
  for (let i = 0; i + 1 < tower.length; i += 2) assert.equal(tower[i].y, tower[i + 1].y, 'leaves in pairs');
  assert.ok(Math.abs(Math.abs(tower[0].azimuth - tower[1].azimuth) - Math.PI) < 0.3, 'a pair faces opposite ways');
  let h = 0;
  for (let p = 0.05; p <= 1; p += 0.05) {
    const s = succulentStem({ ...ROSETTE_DEFAULTS, form: 'tower' }, 9, p);
    assert.ok(s.height >= h - 1e-12, 'the stem only lengthens');
    h = s.height;
  }
  assert.ok(h > 0.05, 'a visible stem');
  // Variety: lengths and tilts are all different.
  assert.equal(new Set(ros.map((l) => l.length.toFixed(5))).size, ros.length);
  assert.equal(cleanRosette({ form: 'tree' }).form, 'rosette');
});

test('fern: fronds unroll from a coil, leaflets open as the unrolling passes; deterministic', async () => {
  const { fernAt, partCount } = await import('../dist/meta/tree/SmallPlants.js');
  const { ROSETTE_DEFAULTS: S } = await import('../dist/meta/tree/Rosette.js');
  assert.equal(fernAt(S, 3, 0).stems.length, 0);
  assert.deepEqual(fernAt(S, 3, 0.5), fernAt(S, 3, 0.5));
  const grown = fernAt(S, 3, 1);
  assert.equal(grown.stems.length, partCount(S, 5, 18), 'every frond by the end');
  // A young frond is a coil: its tip turns back down near its base; a grown one reaches out.
  const young = fernAt(S, 3, 0.05).stems[0];
  const tip = young.points.at(-1);
  const len = young.points.reduce((t, p, i, a) => (i ? t + Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1], p[2] - a[i - 1][2]) : 0), 0);
  assert.ok(Math.hypot(tip[0], tip[1], tip[2]) < len * 0.6, 'a fiddlehead is coiled');
  const old = grown.stems[4].points.at(-1);
  assert.ok(Math.hypot(old[0], old[2]) > 0.08, 'a grown frond arches out');
  // Leaflets open from the base: at mid-unroll the lower leaflets are more open than the upper.
  const mid = fernAt(S, 3, 0.12);
  const opens = mid.leaves.filter((l) => l.open > 0.9).length;
  assert.ok(opens > 0 && opens < mid.leaves.length, 'some open, some still folded');
  for (const l of grown.leaves) {
    assert.ok(Math.abs(l.along[0] * l.up[0] + l.along[1] * l.up[1] + l.along[2] * l.up[2]) < 1e-6, 'face is square to the leaflet');
    assert.ok(l.thickness < l.width * 0.2, 'thin');
  }
});

test('flowering plant: buds nod then lift and open; flowers fade and drop; buds and flowers together when grown', async () => {
  const { flowerAt } = await import('../dist/meta/tree/SmallPlants.js');
  const { ROSETTE_DEFAULTS: S } = await import('../dist/meta/tree/Rosette.js');
  const grown = flowerAt(S, 4, 1);
  assert.ok(grown.leaves.length >= 7, 'low leaves and stem leaves');
  const stages = grown.eyes.map((e) => e.stage);
  assert.ok(stages.some((s) => s === 2), 'a spent seed head');
  assert.ok(stages.some((s) => s > 0.9 && s <= 1), 'an open flower');
  // Follow the first stem: its head points down as a bud, up when open.
  const headAt = (p) => {
    const st = flowerAt(S, 4, p).stems[0];
    const a = st.points.at(-2);
    const b = st.points.at(-1);
    return (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  };
  assert.ok(headAt(0.24) < headAt(0.4), 'a nodding bud lifts as it opens');
  // Petals: closed round the axis in bud, open later, gone when spent.
  const bud = flowerAt(S, 4, 0.22).petals;
  const open = flowerAt(S, 4, 0.45).petals;
  assert.ok(bud.length > 0 && open.length > 0);
  assert.ok(bud.every((p) => p.open < 0.2), 'a bud is closed');
  assert.ok(open.some((p) => p.open > 0.9), 'a flower is open');
  assert.ok(flowerAt(S, 4, 0.12 + 0.72).petals.length < open.length + flowerAt(S, 4, 0.84).eyes.length * 9, 'spent flowers lose petals');
  assert.deepEqual(flowerAt(S, 4, 0.6), flowerAt(S, 4, 0.6));
});

test('saplings: a new player has a willow tree at 0% and the classic terracotta pot; runs grow the one on display', async () => {
  const { SAPLING_KINDS, STARTER_POT, potId, unlockPots, cleanPots, COLOURING_NAMES } = await import('../dist/meta/tree/PlantChoices.js');
  const { newRecord, loadText, saveText, giveSapling, chooseSapling, currentSapling, ownsSapling } = await import('../dist/meta/tree/TreeRecord.js');
  const r = newRecord(5);
  assert.equal(r.saplings.length, 1);
  const willow = currentSapling(r);
  assert.equal(willow.kind, 'tree-0');
  assert.equal(willow.settings.plant, 'tree');
  assert.equal(COLOURING_NAMES.tree[willow.colouring], 'Willow');
  assert.equal(progressOf(r), 0, 'starts at 0%');
  assert.deepEqual(r.pots, [STARTER_POT]);
  assert.equal(STARTER_POT, potId('Terracotta', 'Classic'));
  // Every kind has a unique key and a name; every plant has at least one.
  assert.equal(new Set(SAPLING_KINDS.map((k) => k.key)).size, SAPLING_KINDS.length);
  for (const p of PLANTS) assert.ok(SAPLING_KINDS.some((k) => k.plant === p), p);
  // A new sapling starts at 0%, has its own seed, and runs grow only the one on display.
  let g = addRun(addRun(r, PLAIN), PLAIN);
  g = giveSapling(g, 'fern-1', 77);
  assert.equal(giveSapling(g, 'fern-1', 99), g, 'one of each kind');
  assert.ok(ownsSapling(g, 'fern-1'));
  assert.equal(g.saplings[1].points, 0);
  assert.equal(g.saplings[1].settings.seed, 77);
  assert.equal(g.saplings[1].settings.plant, 'fern');
  const before = g.saplings[0].points;
  g = addRun(chooseSapling(g, 1), PLAIN);
  assert.equal(g.saplings[0].points, before, 'the willow did not grow while the fern was shown');
  assert.ok(g.saplings[1].points > 0);
  assert.equal(chooseSapling(g, 0).saplings[0].points, before, 'switching back keeps its growth');
  // Pots.
  assert.deepEqual(unlockPots(r.pots, 'pot:Metal/Brass', 'pot:Metal/Brass'), [STARTER_POT, 'pot:Metal/Brass']);
  assert.deepEqual(cleanPots(['x', 7, 'pot:Metal/Brass']), [STARTER_POT, 'pot:Metal/Brass']);
  const back = loadText(saveText({ ...g, pots: unlockPots(g.pots, 'pot:Metal/Zinc') }));
  assert.equal(back.saplings.length, 2);
  assert.equal(back.current, 1);
  assert.deepEqual(back.pots, [STARTER_POT, 'pot:Metal/Zinc']);
  // An older save (one plant) becomes one sapling with its growth and colouring.
  const old = loadText(JSON.stringify({ settings: { seed: 3, plant: 'succulent' }, points: 40, succulentPalette: 2 }));
  assert.equal(old.saplings.length, 1);
  assert.equal(old.saplings[0].kind, 'succulent-2');
  assert.equal(old.saplings[0].points, 40);
  assert.deepEqual(old.pots, [STARTER_POT]);
});

test('room music: three songs to start, the rest locked, saves cleaned', async () => {
  const { ROOM_SONGS, STARTER_SONGS, cleanSongs } = await import('../dist/meta/tree/PlantChoices.js');
  const { giveSong } = await import('../dist/meta/tree/TreeRecord.js');
  const { SONG_TITLES } = await import('../dist/core/audio/PocketSongs.js');
  assert.deepEqual(STARTER_SONGS.map((s) => SONG_TITLES[s]), ['Stronghold', 'Umbra', 'Sludgeworks']);
  const r = newRecord(3);
  assert.deepEqual(r.songs, [...STARTER_SONGS]);
  assert.equal(r.song, 'bulwark');
  for (const s of ROOM_SONGS) assert.ok(SONG_TITLES[s], s);
  const more = giveSong(giveSong(r, 'hush'), 'hush');
  assert.equal(more.songs.length, 4);
  // A save: silence is kept, an unowned or unknown song falls back, unknown songs are dropped.
  assert.equal(loadText(saveText({ ...r, song: null })).song, null);
  assert.equal(loadText(saveText({ ...r, song: 'lantern' })).song, 'bulwark');
  assert.deepEqual(cleanSongs(['hush', 'nope', 'hush']), [...STARTER_SONGS, 'hush']);
  // An old save without music gets the starting three.
  const old = JSON.parse(saveText(r));
  delete old.songs;
  delete old.song;
  assert.deepEqual(loadText(JSON.stringify(old)).songs, [...STARTER_SONGS]);
});

test('species: each sapling kind has its own form, new saplings and old saves take it, unknown kinds fall back', async () => {
  const { SPECIES, speciesOf } = await import('../dist/meta/tree/Species.js');
  const { newSapling } = await import('../dist/meta/tree/TreeRecord.js');
  const { SAPLING_KINDS } = await import('../dist/meta/tree/PlantChoices.js');
  for (const k of SAPLING_KINDS.filter((k) => ['tree', 'succulent', 'fern', 'flower'].includes(k.plant))) assert.ok(SPECIES.some((s) => s.key === k.key), k.key);
  assert.equal(newSapling('tree-0', 4).settings.shape, 'weeping');
  assert.equal(newSapling('tree-3', 4).settings.shape, 'spreading');
  assert.equal(newSapling('succulent-4', 4).rosette.form, 'tower');
  assert.equal(speciesOf('cane-0').archetype, 'branching');
  assert.equal(speciesOf('fern-9').archetype, 'fern');
  // Old save (version 2): the willow keeps its growth and seed but weeps now.
  const old = JSON.parse(saveText(runs(5)));
  old.v = 2;
  const back = loadText(JSON.stringify(old));
  assert.equal(back.saplings[0].settings.shape, 'weeping');
  assert.equal(back.saplings[0].points, old.saplings[0].points);
});

test('species: silhouettes differ, not only colours', async () => {
  const { speciesOf } = await import('../dist/meta/tree/Species.js');
  const { fernAt, flowerAt } = await import('../dist/meta/tree/SmallPlants.js');
  const { ROSETTE_DEFAULTS } = await import('../dist/meta/tree/Rosette.js');
  // Willow leaves hang; the jade's stand out.
  const tree = (c) => { const sp = speciesOf('tree-' + c); const s = { ...SET, shape: sp.branch.shape }; return leavesAt(buildArchitecture(s, sp), s, 1, 0, sp).filter((l) => l.kind === 'leaf'); };
  const meanY = (ls) => ls.reduce((a, l) => a + l.dir[1], 0) / ls.length;
  assert.ok(meanY(tree(0)) < meanY(tree(3)) - 0.2, 'willow hangs');
  // A Boston fern has many more, narrower leaflets than a maidenhair; a poppy has four petals, a cosmos eight.
  const fern = (c) => fernAt(ROSETTE_DEFAULTS, 5, 1, speciesOf('fern-' + c)).leaves;
  assert.ok(fern(1).length > fern(0).length);
  assert.ok(fern(1)[40].width / fern(1)[40].length < fern(0)[40].width / fern(0)[40].length);
  const petals = (c) => flowerAt(ROSETTE_DEFAULTS, 5, 0.5, speciesOf('flower-' + c)).petals.length / Math.max(1, flowerAt(ROSETTE_DEFAULTS, 5, 0.5, speciesOf('flower-' + c)).eyes.length);
  assert.ok(petals(2) <= 4 && petals(0) > 6);
});

test('scaffold tree (Summer): a leader, three or four main limbs from one stretch, thinner than the trunk', async () => {
  const { speciesOf } = await import('../dist/meta/tree/Species.js');
  const sp = speciesOf('tree-2');
  assert.equal(sp.branch.structure, 'scaffold');
  for (const seed of [1, 5, 77, 9137]) {
    const limbs = buildArchitecture({ ...SET, seed }, sp);
    assert.deepEqual(limbs, buildArchitecture({ ...SET, seed }, sp), 'deterministic');
    const trunk = limbs.filter((l) => l.depth === 0);
    assert.equal(trunk.length, 1);
    const mains = limbs.filter((l) => l.parent === 0 && l.attach < 0.75);
    assert.ok(mains.length >= 3, `seed ${seed}: ${mains.length} main limbs`);
    for (const l of limbs.filter((l) => l.depth === 1)) assert.ok(l.radius < trunk[0].radius * 0.8);
    assert.ok(limbs.length <= BRANCHES.maxLimbs);
  }
});

test('material library: seamless wrap sampling and whole repeats round a stem', async () => {
  const { sampleWrapped, repeatsRound } = await import('../dist/meta/tree/MaterialLibrary.js');
  const h = [0, 1, 1, 0];
  assert.ok(Math.abs(sampleWrapped(h, 2, 0.1, 0.3) - sampleWrapped(h, 2, 1.1, -0.7)) < 1e-9, 'wraps both ways');
  assert.ok(Math.abs(sampleWrapped(h, 2, 0.25, 0.25) - 0) < 1e-9);
  assert.equal(repeatsRound(0.001, 0.09), 1);
  assert.equal(repeatsRound(0.2, 0.09), 2);
});

test('branches keep clear of structural wood: no limb of depth <= 2 runs through another', async () => {
  const { speciesOf } = await import('../dist/meta/tree/Species.js');
  const { Clearance } = await import('../dist/meta/tree/TreeBranches.js');
  for (const key of ['tree-0', 'tree-1', 'tree-2', 'tree-4']) {
    const sp = speciesOf(key);
    for (const seed of [5, 77]) {
      const limbs = buildArchitecture({ ...SET, seed, shape: sp.branch.shape }, sp);
      // Rebuilt in order, every limb passes the same test it was grown under.
      const room = new Clearance();
      for (const l of limbs) {
        if (l.parent >= 0) assert.ok(!room.blocked(l.path, l.radius, limbs[l.parent]), `${key} seed ${seed} limb ${l.id}`);
        room.add(l);
      }
    }
  }
});

test('ground: parts sink neither into the soil nor through the pot wall; blades turn up to clear', async () => {
  const { clearOf, clearBlade } = await import('../dist/meta/tree/Ground.js');
  const b = { rimTop: 0.03, soil: () => 0.01, inner: () => 0.08, outer: () => 0.09, floor: -0.1 };
  assert.deepEqual(clearOf(b, [0.02, -0.01, 0]), [0.02, 0.0115, 0]);
  const w = clearOf(b, [0.086, 0, 0]);
  assert.ok(Math.abs(w[0] - 0.0915) < 1e-9);
  assert.deepEqual(clearOf(b, [0.2, -0.2, 0]), [0.2, -0.0985, 0]);
  assert.deepEqual(clearOf(b, [0.05, 0.05, 0]), [0.05, 0.05, 0]);
  const d = clearBlade(b, [0, 0.012, 0], [1, -0.3, 0].map((x) => x / Math.hypot(1, 0.3)), 0.05);
  assert.ok(0.012 + d[1] * 0.05 >= 0.0114);
});
