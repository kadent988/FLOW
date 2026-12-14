// Settings store and menu layout (log entry 105).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, SETTINGS_KEY, SettingsStore, clampSetting, formatSetting, nextStyle, parseSettings, settingAt, settingPosition } from '../dist/ui/Settings.js';
import { alongTrack, boxAt, mainLayout, settingsLayout } from '../dist/ui/MenuLayout.js';

class MemoryStorage {
  constructor(init = {}) {
    this.data = { ...init };
  }
  getItem(k) {
    return k in this.data ? this.data[k] : null;
  }
  setItem(k, v) {
    this.data[k] = String(v);
  }
}

test('defaults when nothing or garbage is saved', () => {
  assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings('not json'), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings('[1,2]'), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings('{"master":"loud","fullscreen":"yes"}'), DEFAULT_SETTINGS);
});

test('saved values are clamped and snapped', () => {
  const s = parseSettings(JSON.stringify({ master: 3, music: -1, sounds: 0.333, resolution: 0.1, mouseSpeed: 1.26, fullscreen: false }));
  assert.equal(s.master, 1);
  assert.equal(s.music, 0);
  assert.equal(s.sounds, 0.35);
  assert.equal(s.resolution, 0.5);
  assert.equal(s.mouseSpeed, 1.25);
  assert.equal(s.fullscreen, false);
});

test('clamp keeps clean numbers and ignores NaN', () => {
  assert.equal(clampSetting('music', 0.3), 0.3);
  assert.equal(clampSetting('resolution', 0.72), 0.7);
  assert.equal(clampSetting('master', Number.NaN), DEFAULT_SETTINGS.master);
});

test('slider position and value round-trip', () => {
  for (const key of ['master', 'music', 'sounds', 'resolution', 'mouseSpeed']) {
    for (const t of [0, 0.25, 0.5, 1]) {
      const v = settingAt(key, t);
      assert.equal(settingAt(key, settingPosition(key, v)), v, `${key} at ${t}`);
    }
    assert.equal(settingPosition(key, settingAt(key, -5)), 0);
    assert.equal(settingPosition(key, settingAt(key, 5)), 1);
  }
});

test('formatting', () => {
  assert.equal(formatSetting('master', 0.8), '80%');
  assert.equal(formatSetting('resolution', 0.75), '75%');
  assert.equal(formatSetting('mouseSpeed', 1.5), '1.50×');
  assert.equal(formatSetting('fullscreen', true), 'On');
  assert.equal(formatSetting('fullscreen', false), 'Off');
});

test('store loads, saves and tells listeners', () => {
  const storage = new MemoryStorage({ [SETTINGS_KEY]: JSON.stringify({ music: 0.4 }) });
  const store = new SettingsStore(storage);
  assert.equal(store.values.music, 0.4);
  const heard = [];
  store.watch((s, changed) => heard.push([changed, s.music]));
  assert.deepEqual(heard, [[null, 0.4]]);
  store.set('music', 0.71);
  assert.deepEqual(heard[1], ['music', 0.7]);
  assert.equal(JSON.parse(storage.data[SETTINGS_KEY]).music, 0.7);
  store.set('music', 0.7); // no change: no call
  assert.equal(heard.length, 2);
  store.set('fullscreen', false);
  assert.equal(new SettingsStore(storage).values.fullscreen, false);
});

test('store survives storage that throws', () => {
  const bad = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  const store = new SettingsStore(bad);
  assert.deepEqual(store.values, DEFAULT_SETTINGS);
  store.set('master', 0.5);
  assert.equal(store.values.master, 0.5);
});

test('menu rows stack under the title and are found by point', () => {
  const lay = mainLayout(5, 1920, 1080);
  assert.equal(lay.rows.length, 5);
  for (let i = 1; i < 5; i++) assert.ok(lay.rows[i].y >= lay.rows[i - 1].y + lay.rows[i - 1].h - 1e-9);
  assert.ok(lay.rows[0].y > lay.titleY);
  assert.ok(lay.rows[4].y + lay.rows[4].h < 1080, 'fits on screen');
  const r = lay.rows[2];
  assert.equal(boxAt(lay.rows, r.x + r.w / 2, r.y + r.h / 2), 2);
  assert.equal(boxAt(lay.rows, 5, 5), -1);
});

test('settings rows fit and tracks map points to 0..1', () => {
  for (const [w, h] of [[1920, 1080], [1280, 720], [800, 600], [2560, 1440]]) {
    const lay = settingsLayout(7, 5, w, h);
    assert.equal(lay.tracks.length, 5);
    assert.ok(lay.rows[6].y + lay.rows[6].h <= h, `${w}x${h} fits`);
    for (const row of lay.rows) assert.ok(row.x >= 0 && row.x + row.w <= w);
  }
  const t = settingsLayout(7, 5, 1920, 1080).tracks[0];
  assert.equal(alongTrack(t, t.x - 50), 0);
  assert.equal(alongTrack(t, t.x + t.w + 50), 1);
  assert.ok(Math.abs(alongTrack(t, t.x + t.w / 2) - 0.5) < 1e-9);
});

test('style (owner 2026-12-08) is Background by default (owner 2026-12-08), one of three, kept when saved, and the old switch carries over', () => {
  assert.equal(DEFAULT_SETTINGS.style, 'background');
  assert.equal(parseSettings(JSON.stringify({ style: 'background' })).style, 'background');
  assert.equal(parseSettings(JSON.stringify({ style: 'sepia' })).style, 'background');
  assert.equal(parseSettings(JSON.stringify({ cyanotype: true })).style, 'cyanotype');
  assert.equal(formatSetting('style', 'cyanotype'), 'Cyanotype');
  assert.equal(nextStyle('normal'), 'background');
  assert.equal(nextStyle('cyanotype'), 'normal');
});

test('keybinds: saved in lower case, broken ones fall back, and shown by name', async () => {
  const { keyName, isKey } = await import('../dist/ui/Settings.js');
  assert.equal(parseSettings(JSON.stringify({ pauseKey: 'P', musicKey: 42 })).pauseKey, 'p');
  assert.equal(parseSettings(JSON.stringify({ musicKey: '' })).musicKey, 'm');
  assert.equal(keyName('escape'), 'Esc');
  assert.equal(keyName(' '), 'Space');
  assert.equal(keyName('k'), 'K');
  assert.ok(isKey({ key: 'M', ctrlKey: false, altKey: false, metaKey: false }, 'm'));
  assert.ok(!isKey({ key: 'm', ctrlKey: true, altKey: false, metaKey: false }, 'm'));
  const store = new SettingsStore(null);
  store.set('musicKey', 'N');
  assert.equal(store.values.musicKey, 'n');
});

test('keybinds: mouse buttons, never the left one', async () => {
  const { keyName, mouseKey } = await import('../dist/ui/Settings.js');
  assert.equal(mouseKey(0), null);
  assert.equal(mouseKey(1), 'mouse1');
  assert.equal(keyName(mouseKey(3)), 'Mouse 4');
  assert.equal(parseSettings(JSON.stringify({ musicKey: 'mouse4' })).musicKey, 'mouse4');
});
