// Writes dist/build-info.json (version, git commit, whether there were uncommitted changes, build time) so
// the quiet run log (log entry 98) can say which build a run was played on. Run by the build scripts.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function writeBuildInfo() {
  const git = (...args) => {
    try {
      return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return null;
    }
  };
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const status = git('status', '--porcelain', '--untracked-files=no');
  const info = { version: pkg.version, commit: git('rev-parse', '--short', 'HEAD'), dirty: status === null ? null : status.length > 0, builtAt: new Date().toISOString() };
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', 'build-info.json'), JSON.stringify(info, null, 2));
  return info;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) writeBuildInfo();
