// FLOW desktop shell (Electron). Serves the game's files from inside the app through the app:// protocol
// (the page uses absolute paths like /dist/main.js, which file:// cannot resolve), in its own window.
// It opens fullscreen; the page's settings (F11 or the menu) switch it, and its Quit closes the window. Used by `npm run desktop` (from the repo) and the packaged FLOW.exe.
const { app, BrowserWindow, protocol, net, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

// The game's files: the app folder when packaged, the repository when run with `npm run desktop`.
const root = app.isPackaged ? path.join(__dirname, 'game') : path.join(__dirname, '..');

// The quiet run log (log entry 98): the page PUTs each ORIGIN run to /runs/<id>.json. Saved in a "runs"
// folder next to FLOW.exe (or the repository's runs folder with `npm run desktop`); if that folder cannot
// be written (for example under Program Files), in the user data folder instead.
const RUN_NAME = /^run-[0-9A-Za-z_-]{1,80}\.json$/;
const runDirs = [
  app.isPackaged ? path.join(path.dirname(process.execPath), 'runs') : path.join(__dirname, '..', 'runs'),
  path.join(app.getPath('userData'), 'runs'),
];
async function saveRun(name, req) {
  if (!RUN_NAME.test(name)) return new Response('Bad name', { status: 400 });
  const body = await req.text();
  if (body.length > 4_000_000) return new Response('Too big', { status: 413 });
  for (const dir of runDirs) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), body);
      return new Response(null, { status: 204 });
    } catch {
      // Try the next folder.
    }
  }
  return new Response('Could not save', { status: 500 });
}

let win = null;
function setFullScreen(on) {
  if (!win || win.isFullScreen() === on) return;
  // Leaving fullscreen: fill the screen as a normal (maximized) window.
  if (!on) win.once('leave-full-screen', () => win?.maximize());
  win.setFullScreen(on);
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const url = new URL(req.url);
    if (req.method === 'PUT' && url.pathname.startsWith('/runs/')) return saveRun(url.pathname.slice(6), req);
    // The menu's fullscreen setting and Quit (log entry 105).
    if (req.method === 'POST' && url.pathname === '/__window/fullscreen') {
      setFullScreen(url.searchParams.get('on') === '1');
      return new Response(null, { status: 204 });
    }
    // The page asks for the mouse to be captured again (owner 2026-12-08: it slipped onto a second monitor);
    // run as a user gesture, which the browser's pointer lock needs.
    if (req.method === 'POST' && url.pathname === '/__window/capture') {
      win?.webContents.executeJavaScript('window.flowCapture && window.flowCapture()', true).catch(() => null);
      return new Response(null, { status: 204 });
    }
    if (req.method === 'POST' && url.pathname === '/__window/quit') {
      setTimeout(() => win?.close(), 0);
      return new Response(null, { status: 204 });
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1600,
    height: 900,
    backgroundColor: '#05070d',
    title: 'FLOW',
    show: false,
    fullscreen: true,
    webPreferences: { backgroundThrottling: false },
  });
  win.once('ready-to-show', () => win.show());
  // Back in the window: take the mouse again if the game is being played.
  win.on('focus', () => win.webContents.executeJavaScript('window.flowCapture && window.flowCapture()', true).catch(() => null));
  // Closing: let the page save the run it is logging first (at most 1.5 s), then close.
  let closing = false;
  win.on('close', (e) => {
    if (closing) return;
    closing = true;
    e.preventDefault();
    const give = new Promise((r) => setTimeout(r, 1500));
    const saved = win.webContents.executeJavaScript('window.flowBeforeClose ? window.flowBeforeClose() : null', true).catch(() => null);
    Promise.race([saved, give]).finally(() => win.destroy());
  });
  win.loadURL('app://flow/index.html');
});

app.on('window-all-closed', () => app.quit());
