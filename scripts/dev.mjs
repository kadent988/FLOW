// Dev workflow: TypeScript in watch mode + static server. Refresh the browser after a rebuild.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);
const { writeBuildInfo } = await import('./build-info.mjs');
writeBuildInfo();

let tscBin;
try {
  tscBin = require.resolve('typescript/bin/tsc', { paths: [root] });
} catch {
  console.error('[flow] TypeScript is not installed. Run "npm install" first.');
  process.exit(1);
}

const children = [
  spawn(process.execPath, [tscBin, '-p', 'tsconfig.json', '--watch', '--preserveWatchOutput'], {
    cwd: root,
    stdio: 'inherit',
  }),
  spawn(process.execPath, [path.join(here, 'serve.mjs')], { cwd: root, stdio: 'inherit' }),
];

let exiting = false;
const shutdown = (code = 0) => {
  if (exiting) return;
  exiting = true;
  for (const c of children) c.kill();
  process.exit(code);
};

for (const c of children) c.on('exit', (code) => shutdown(code ?? 0));
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
