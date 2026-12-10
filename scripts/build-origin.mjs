// Builds FLOW: ORIGIN, a shareable Windows test build with only ORIGIN (endless, no developer tools).
// Usage: npm run build:origin
//
// 1. Compiles the game, then copies only the files the ORIGIN edition imports (src/editions/origin.ts)
//    into build/origin/ (no HUNT, BREATHE, designers or test modes).
// 2. Packs those files into one Windows program, build/FLOW-ORIGIN.exe, using Node's built-in
//    "single executable application" support (no extra dependencies). The program serves the game
//    on this computer only (127.0.0.1) and opens it in a browser window; see scripts/origin-launcher.cjs.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeBuildInfo } from './build-info.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'build', 'origin');
const exe = path.join(root, 'build', 'FLOW-ORIGIN.exe');

console.log('[origin] compiling…');
execFileSync(process.execPath, [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'], { cwd: root, stdio: 'inherit' });
writeBuildInfo();

// Follow static imports from the edition's entry point. Dynamic import() is not followed on purpose:
// ORIGIN loads HUNT's fish painter that way only for its ending, which the endless edition never reaches.
const entry = 'dist/editions/origin.js';
const files = new Set();
const queue = [entry];
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/g;
while (queue.length) {
  const rel = queue.pop();
  if (files.has(rel)) continue;
  files.add(rel);
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  for (const m of src.matchAll(IMPORT)) {
    const dep = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
    queue.push(dep);
  }
}
// PixiJS: one ready-made file, found through the page's import map.
files.add('node_modules/pixi.js/dist/pixi.min.mjs');
// three.js for the tree demo in the lab (loaded only when the demo opens).
files.add('node_modules/three/build/three.module.js');
files.add('node_modules/three/build/three.core.js');
// Which build this is, for the run log (fetched, not imported).
files.add('dist/build-info.json');
const banned = [...files].filter((f) => /stages\/(hunt|breathe|painter|sandbox)\//.test(f));
if (banned.length) throw new Error('The ORIGIN edition would include other stages: ' + banned.join(', '));

fs.rmSync(out, { recursive: true, force: true });
for (const f of files) {
  const to = path.join(out, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(root, f), to);
}
// The page: the normal one, pointed at the edition, plus two tiny calls that let the program know
// when the game window is open and when it closes (so it can quit by itself).
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace('<title>FLOW</title>', '<title>FLOW — ORIGIN</title>');
html = html.replace('src="/dist/main.js"', `src="/${entry}"`);
html = html.replace(
  '</body>',
  `  <script>
      setInterval(() => fetch('/alive', { method: 'POST' }).catch(() => {}), 5000);
      addEventListener('pagehide', () => navigator.sendBeacon('/bye'));
    </script>
  </body>`,
);
fs.writeFileSync(path.join(out, 'index.html'), html);
files.add('index.html');
console.log(`[origin] ${files.size} files in build/origin`);

// The single executable: the launcher plus every file as an embedded asset.
const assets = {};
for (const f of files) assets[f] = path.join(out, f);
const seaDir = path.join(root, 'build', 'sea');
fs.rmSync(seaDir, { recursive: true, force: true });
fs.mkdirSync(seaDir, { recursive: true });
fs.copyFileSync(path.join(root, 'scripts', 'origin-launcher.cjs'), path.join(seaDir, 'launcher.cjs'));
const config = {
  main: path.join(seaDir, 'launcher.cjs'),
  output: exe,
  disableExperimentalSEAWarning: true,
  assets,
};
fs.writeFileSync(path.join(seaDir, 'sea-config.json'), JSON.stringify(config, null, 2));
fs.rmSync(exe, { force: true });
console.log('[origin] packing the program…');
execFileSync(process.execPath, ['--build-sea', path.join(seaDir, 'sea-config.json')], { cwd: root, stdio: 'inherit' });
const mb = (fs.statSync(exe).size / 1e6).toFixed(0);
console.log(`[origin] done: build/FLOW-ORIGIN.exe (${mb} MB)`);
