// FLOW: ORIGIN launcher, packed into FLOW-ORIGIN.exe by scripts/build-origin.mjs.
// It serves the game's files (embedded in the program) to this computer only, opens the game in a
// browser window (Microsoft Edge's app window when it is installed, otherwise the default browser),
// and quits by itself a little after the game window is closed.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, exec } = require('node:child_process');
const sea = require('node:sea');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

let lastSeen = Date.now();
let everSeen = false;

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/alive') {
    lastSeen = Date.now();
    everSeen = true;
    res.writeHead(204).end();
    return;
  }
  if (url.pathname === '/bye') {
    res.writeHead(204).end();
    // A reload also sends this; quit only if no page comes back.
    lastSeen = Date.now() - 50_000;
    return;
  }
  const key = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  let body;
  try {
    body = Buffer.from(sea.getAsset(key));
  } catch {
    res.writeHead(404).end('Not found');
    return;
  }
  if (key === 'index.html') {
    lastSeen = Date.now();
    everSeen = true;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(key)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
});

function open(url) {
  const edge = [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ].find((p) => fs.existsSync(p));
  if (edge) {
    spawn(edge, [`--app=${url}`, '--start-maximized'], { detached: true, stdio: 'ignore' }).unref();
  } else {
    exec(`start "" "${url}"`);
  }
}

function listen(port) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && port !== 0) listen(0);
    else {
      console.error('FLOW could not start:', err.message);
      setTimeout(() => process.exit(1), 8000);
    }
  });
  // A fixed port when free, so settings saved by the game are kept between runs.
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    console.log('FLOW: ORIGIN is running in its own window.');
    console.log('Close the game window to quit (this window closes by itself), or close this window.');
    console.log(`If no window opened, visit ${url} in a browser.`);
    if (!process.env.FLOW_NO_OPEN) open(url); // FLOW_NO_OPEN=1: for automated tests
  });
}

// Quit a minute after the game window stops checking in (it checks in every 5 seconds).
setInterval(() => {
  const quiet = Date.now() - lastSeen;
  if ((everSeen && quiet > 60_000) || (!everSeen && quiet > 180_000)) process.exit(0);
}, 2000);

listen(47613);
