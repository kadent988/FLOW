// FLOW desktop shell (Electron). Serves the game's files from inside the app through the app:// protocol
// (the page uses absolute paths like /dist/main.js, which file:// cannot resolve), in its own window.
// F11 toggles fullscreen. Used by `npm run desktop` (from the repo) and the packaged FLOW.exe.
const { app, BrowserWindow, protocol, net, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

// The game's files: the app folder when packaged, the repository when run with `npm run desktop`.
const root = app.isPackaged ? path.join(__dirname, 'game') : path.join(__dirname, '..');

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const url = new URL(req.url);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    backgroundColor: '#05070d',
    title: 'FLOW',
    show: false,
    webPreferences: { backgroundThrottling: false },
  });
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
  win.loadURL('app://flow/index.html');
});

app.on('window-all-closed', () => app.quit());
