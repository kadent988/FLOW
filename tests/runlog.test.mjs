// The quiet run log (log entry 98): sim events in, a plain JSON record out. The sim only reports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';
import { RunLog, runSummary, RUN_FORMAT } from '../dist/stages/origin/RunLog.js';

const META = { id: 'run-test', startedAt: '2026-12-04T10:00:00.000Z', version: '0.0.2', commit: 'abc1234', edition: 'full', width: 2560, height: 1440, pixelRatio: 1 };
const STATE = { level: 0, duplicates: 3, bossType: null, bossName: null, zone: null };
const lost = (cause) => ({ type: 'lost', cause });

test('a new run log is plain, empty and says it is not finished', () => {
  const log = new RunLog(META);
  const d = log.data;
  assert.equal(d.format, RUN_FORMAT);
  assert.equal(d.end, null);
  assert.equal(d.lost.total, 0);
  assert.deepEqual(d.reorganizations, []);
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d, 'survives JSON unchanged');
});

test('losses are counted by cause and sampled at each reorganization', () => {
  const log = new RunLog(META);
  log.step(10, [lost('hunter'), lost('hunter'), lost('hunger')], STATE);
  log.step(5, [lost('toxic'), { type: 'rescale', x: 0, y: 0, f: 0.5 }, { type: 'fuse', x: 0, y: 0, count: 6, value: 36, level: 1, banked: 36, final: false, genes: [], hybrids: [] }], { ...STATE, level: 1 });
  log.step(5, [lost('boss'), lost('carrier'), lost('nonsense')], STATE);
  const d = log.data;
  assert.deepEqual(d.lost, { hunter: 2, prey: 0, toxic: 1, boss: 1, hunger: 1, carrier: 1, giant: 0, other: 1, total: 7 });
  assert.equal(d.reorganizations.length, 1);
  const r = d.reorganizations[0];
  assert.equal(r.t, 15);
  assert.equal(r.fused, 6);
  assert.equal(r.level, 1);
  assert.equal(r.growth, 2, 'the world shrank by half, so you are twice the start size');
  assert.equal(r.lost.total, 4, 'losses up to that moment, not later ones');
  assert.equal(r.lost.hunter, 2);
});

test('zones: time spent and duplicates lost in each, and where each reorganization happened', () => {
  const log = new RunLog(META);
  log.step(30, [], { ...STATE, zone: 'light' });
  log.step(20, [lost('hunter'), lost('hunter')], { ...STATE, zone: 'dark' });
  log.step(10, [lost('prey'), { type: 'fuse', x: 0, y: 0, count: 3, value: 9, level: 1, banked: 9, final: false, genes: [], hybrids: [] }], { ...STATE, zone: 'toxic' });
  log.step(5, [lost('hunger')], STATE);
  const d = log.data;
  assert.deepEqual(d.zones, { light: { seconds: 30, lost: 0 }, dark: { seconds: 20, lost: 2 }, toxic: { seconds: 10, lost: 1 } });
  assert.equal(d.lost.total, 4, 'a loss with zones off still counts in the totals');
  assert.equal(d.lost.prey, 1);
  assert.equal(d.reorganizations[0].zone, 'toxic');
  assert.ok(runSummary(d).includes('Zones: light 0:30 (lost 0), dark 0:20 (lost 2), toxic 0:10 (lost 1).'));
  assert.match(runSummary(d), /fused 3, level 1, .*, in toxic/);
});

test('zone time adds up over many small frame steps (it once rounded each step away)', () => {
  const log = new RunLog(META);
  for (let i = 0; i < 6000; i++) log.step(1 / 100, [], { ...STATE, zone: i < 4000 ? 'dark' : 'light' });
  assert.equal(log.data.zones.dark.seconds, 40);
  assert.equal(log.data.zones.light.seconds, 20);
});

test('mutants, DNA and hybrids are listed by name and time', () => {
  const log = new RunLog(META);
  log.step(30, [{ type: 'carrierKilled', x: 0, y: 0, seed: 1, kind: 'spikes' }], STATE);
  log.step(30, [{ type: 'fuse', x: 0, y: 0, count: 2, value: 4, level: 1, banked: 4, final: false, genes: [{ kind: 'spikes', toxic: false, seed: 1 }, { kind: 'plague', toxic: true, seed: 2 }], hybrids: ['predator'] }], STATE);
  assert.deepEqual(log.data.gained, [
    { t: 30, what: 'mutant', name: 'Spikes' },
    { t: 60, what: 'dna', name: 'Spikes', toxic: false },
    { t: 60, what: 'dna', name: 'Plague', toxic: true },
    { t: 60, what: 'hybrid', name: 'Predator' },
  ]);
});

test('boss attempts: arrival, finding you, out of time, return, win', () => {
  const log = new RunLog(META);
  const boss = { ...STATE, bossType: 'toxic', bossName: 'the Mire' };
  log.step(100, [{ type: 'bossSpawn', x: 0, y: 0 }], boss);
  log.step(20, [{ type: 'bossFound', x: 0, y: 0 }], boss);
  log.step(10, [{ type: 'bossFound', x: 0, y: 0 }], boss);
  log.step(150, [{ type: 'bossFailed', x: 0, y: 0, level: 0 }], boss);
  log.step(200, [{ type: 'bossSpawn', x: 0, y: 0 }], boss);
  log.step(60, [], boss);
  assert.equal(log.data.boss.attempts[1].seconds, 60, 'an open attempt keeps counting');
  log.step(30, [{ type: 'bossDefeated', x: 0, y: 0 }], boss);
  const b = log.data.boss;
  assert.equal(b.type, 'toxic');
  assert.equal(b.name, 'the Mire');
  assert.equal(b.wins, 1);
  assert.deepEqual(b.attempts, [
    { arrived: 100, found: 120, result: 'outOfTime', ended: 280, seconds: 180 },
    { arrived: 480, found: null, result: 'win', ended: 570, seconds: 90 },
  ]);
});

test('the end: reason and time, an unfinished boss fight is left open, and nothing is added after', () => {
  const log = new RunLog(META);
  log.step(50, [{ type: 'bossSpawn', x: 0, y: 0 }], STATE);
  log.step(25, [], STATE);
  log.end('quit', '2026-12-04T10:05:00.000Z');
  assert.deepEqual(log.data.end, { reason: 'quit', at: '2026-12-04T10:05:00.000Z', t: 75 });
  assert.equal(log.data.boss.attempts[0].result, null);
  assert.equal(log.data.boss.attempts[0].seconds, 25);
  log.step(10, [lost('hunter')], STATE);
  log.end('closed', 'later');
  assert.equal(log.data.lost.total, 0);
  assert.equal(log.data.end.reason, 'quit');
});

test('frame rate: average over the run and the share of slow frames', () => {
  const log = new RunLog(META);
  for (let i = 0; i < 90; i++) log.frame(1 / 100);
  for (let i = 0; i < 10; i++) log.frame(1 / 20);
  assert.equal(log.data.fps.average, Math.round((100 / (0.9 + 0.5)) * 10) / 10);
  assert.equal(log.data.fps.slowShare, 0.1);
  log.frame(0);
  log.frame(NaN);
  assert.equal(log.data.fps.slowShare, 0.1, 'bad frames are ignored');
});

test('saving is asked for after events worth keeping, not after every step', () => {
  const log = new RunLog(META);
  assert.equal(log.takeDirty(), true, 'the start is saved');
  assert.equal(log.takeDirty(), false);
  log.step(1, [lost('hunter')], STATE);
  assert.equal(log.takeDirty(), false, 'a loss alone waits for the timer');
  log.step(1, [{ type: 'carrierKilled', x: 0, y: 0, seed: 1, kind: 'glow' }], STATE);
  assert.equal(log.takeDirty(), true);
});

test('the summary is short plain text with the key numbers', () => {
  const log = new RunLog(META);
  log.step(65, [lost('hunger'), { type: 'fuse', x: 0, y: 0, count: 4, value: 16, level: 1, banked: 16, final: false, genes: [], hybrids: [] }], STATE);
  log.end('restart', 'now');
  const text = runSummary(log.data);
  assert.match(text, /restart after 1:05/);
  assert.match(text, /Lost 1 duplicates: 1 hunger/);
  assert.match(text, /1:05 {2}fused 4, level 1/);
  assert.match(text, /Boss: did not arrive/);
  assert.match(runSummary(new RunLog(META).data), /not finished/);
});

// --- With the real sim: every duplicate death is reported once, with its cause -----------------------

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { fuseNeedsMutation: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, zonesOn: false, currentsOn: false, hungerRates: [0] };
function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  s.drainEvents();
  return s;
}
function runCollect(s, seconds) {
  const all = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
    all.push(...s.drainEvents());
  }
  return all;
}
const causes = (events) => events.filter((e) => e.type === 'lost').map((e) => e.cause);

test('sim: starving duplicates are lost to hunger', () => {
  const s = makeSim({ hungerRates: [0.5] });
  for (let i = 0; i < 3; i++) s.spawnExtra(500 + 30 * i, 520);
  const events = runCollect(s, 30);
  const starved = events.filter((e) => e.type === 'starve').length;
  assert.ok(starved >= 3, `${starved} starved`);
  assert.deepEqual(causes(events), Array(starved).fill('hunger'));
});

test('sim: a hunter eating a duplicate is a hunter loss; the boss body is a boss loss', () => {
  const s = makeSim();
  const d = s.spawnExtra(500, 560);
  const h = s.spawnEnemy('hunter', d.x, d.y, 40);
  h.radius = d.radius * 3;
  s['enemyContacts'](h, [d], 1 / 60);
  assert.deepEqual(causes(s.drainEvents()), ['hunter']);

  const t = makeSim();
  t.skipToBoss('shielded');
  const b = t.boss;
  const e = t.spawnExtra(b.x, b.y);
  t.drainEvents();
  t['bossContacts'](b, [e]);
  assert.deepEqual(causes(t.drainEvents()), ['boss']);
});

test('sim: prey never eat a duplicate, however big (owner, entry 104)', () => {
  const s = makeSim();
  const d = s.spawnExtra(500, 560);
  const p = s.spawnEnemy('prey', d.x, d.y, 40);
  p.radius = d.radius * 3;
  s['enemyContacts'](p, [d], 1 / 60);
  assert.deepEqual(causes(s.drainEvents()), []);
  assert.equal(d.state === 'dying', false);
});

test('sim: a duplicate that withers on a big prey it surrounds is logged as prey', () => {
  const s = makeSim();
  const d = s.spawnExtra(500, 560);
  const p = s.spawnEnemy('prey', d.x, d.y, 40);
  p.radius = d.radius * 3;
  p.hp = p.maxHp = 1e9;
  s.engaged = p;
  for (let i = 0; i < 60 * 30; i++) s['enemyContacts'](p, [d], 1 / 60);
  assert.deepEqual(causes(s.drainEvents()), ['prey']);
});

test('sim: an infected duplicate that withers is a toxic loss', () => {
  const s = makeSim();
  const d = s.spawnExtra(520, 500);
  s['infect'](d);
  const events = runCollect(s, s.config.toxicLifetime ? s.config.toxicLifetime + 5 : 60);
  assert.deepEqual(causes(events), ['toxic']);
});

test('sim: logging changes nothing in play (same seed, same world with or without a listener)', () => {
  const a = makeSim({ hungerRates: [0.05], enemyStartLevel: 0, hunterStartLevel: 0, nutrientDensity: 1 }, 7);
  const b = makeSim({ hungerRates: [0.05], enemyStartLevel: 0, hunterStartLevel: 0, nutrientDensity: 1 }, 7);
  for (let i = 0; i < 4; i++) {
    a.spawnExtra(500 + 30 * i, 520);
    b.spawnExtra(500 + 30 * i, 520);
  }
  const log = new RunLog(META);
  for (let i = 0; i < 60 * 40; i++) {
    a.step(1 / 60, MAIN);
    b.step(1 / 60, MAIN);
    log.step(1 / 60, a.drainEvents(), STATE);
    b.drainEvents();
  }
  assert.equal(a.cells.length, b.cells.length);
  assert.equal(a.enemies.length, b.enemies.length);
  assert.equal(a.main.x, b.main.x);
  assert.ok(log.data.playTime > 39.9);
});
