// Tiny dependency-free static file server for FLOW.
// Usage: node scripts/serve.mjs   (PORT env var overrides the default 5173)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const file = path.resolve(root, rel);
    // Block path traversal and anything outside the allowed folders.
    const allowed = ['index.html', 'dist', 'assets'];
    // The one dependency the game loads (see the import map in index.html).
    const library = rel === 'node_modules/pixi.js/dist/pixi.min.mjs';
    const inRoot = file === root || file.startsWith(root + path.sep);
    const top = path.relative(root, file).split(path.sep)[0];
    if (!inRoot || (!library && !allowed.includes(top ?? ''))) {
      res.writeHead(404).end('Not found');
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[flow] Port ${port} is already in use. Set another with PORT=1234.`);
  } else {
    console.error('[flow] Server error:', err);
  }
  process.exit(1);
});

server.listen(port, () => {
  console.log(`[flow] Serving http://localhost:${port}`);
});
