// Builds the full game as a Windows desktop program: build/FLOW-win32-x64/FLOW.exe (plus its files; ship
// the whole folder). Usage: npm run build:desktop
// 1. Compiles the game. 2. Copies only what the game needs (page, compiled code, PixiJS, assets) next to
// the Electron shell (desktop/main.cjs). 3. Packs it with @electron/packager.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { writeBuildInfo } from './build-info.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stage = path.join(root, 'build', 'desktop-app');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

console.log('[desktop] compiling…');
execFileSync(process.execPath, [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'], { cwd: root, stdio: 'inherit' });
writeBuildInfo();

console.log('[desktop] collecting files…');
fs.rmSync(stage, { recursive: true, force: true });
const game = path.join(stage, 'game');
const copy = (rel) => fs.cpSync(path.join(root, rel), path.join(game, rel), { recursive: true });
copy('index.html');
copy('dist');
copy('assets');
copy('node_modules/pixi.js/dist/pixi.min.mjs');
// three.js for the tree demo (owner 2026-12-09); loaded only when the demo opens.
copy('node_modules/three/build/three.module.js');
copy('node_modules/three/build/three.core.js');
fs.copyFileSync(path.join(root, 'desktop', 'main.cjs'), path.join(stage, 'main.cjs'));
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: 'flow', productName: 'FLOW', version: pkg.version, main: 'main.cjs' }, null, 2));

// Packing replaces the whole output folder: keep the run logs (runs/, log entry 98) that playtests left there.
const runs = path.join(root, 'build', 'FLOW-win32-x64', 'runs');
const keptRuns = path.join(root, 'build', 'runs-kept-during-desktop-build');
if (fs.existsSync(runs)) fs.cpSync(runs, keptRuns, { recursive: true });

console.log('[desktop] packing…');
const [out] = await packager({
  dir: stage,
  out: path.join(root, 'build'),
  name: 'FLOW',
  platform: 'win32',
  arch: 'x64',
  overwrite: true,
  asar: true,
  prune: false,
  appVersion: pkg.version,
  win32metadata: { ProductName: 'FLOW', FileDescription: 'FLOW' },
});
fs.rmSync(stage, { recursive: true, force: true });
if (fs.existsSync(keptRuns)) {
  fs.cpSync(keptRuns, path.join(out, 'runs'), { recursive: true });
  fs.rmSync(keptRuns, { recursive: true, force: true });
  console.log('[desktop] kept the runs folder');
}
console.log(`[desktop] done: ${path.join(out, 'FLOW.exe')}`);
