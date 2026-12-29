const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron');
const { join, normalize, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const { holdCursor } = require('./cursor.cjs');

/*
 * The installed game: the same page as on the server, read from the disk. Solo play needs no network. A table with friends is kept by the
 * server, and the match itself may run here, in the worker of the page. No port of this computer is ever opened.
 */
const DIST = join(__dirname, app.isPackaged ? 'dist' : '../dist'), HOME = 'kaptury://game/';
protocol.registerSchemesAsPrivileged([{ scheme: 'kaptury', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
// Laptops with two graphics cards should use the strong one, and a match for friends must not slow down behind another window.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let win = null;
function open() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 800, minHeight: 560, backgroundColor: '#14102a', show: false, icon: join(__dirname, 'icon.png'), webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  win.once('ready-to-show', () => { win.maximize(); win.show(); }); win.on('closed', () => { win = null; });
  // The window never leaves the game. A link to a page opens in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) void shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && (k.key === 'F11' || (k.key === 'Enter' && k.alt))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.session.setPermissionRequestHandler((_, what, answer) => answer(what === 'clipboard-sanitized-write' || what === 'fullscreen' || what === 'pointerLock'));
  holdCursor(win);
  void win.loadURL(HOME);
}

// The game used to be called Kaptury. Progress and saves stay in the folder of that name.
app.setPath('userData', join(app.getPath('appData'), 'Kaptury'));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    protocol.handle('kaptury', (req) => {
      let path; try { path = decodeURIComponent(new URL(req.url).pathname); } catch { return new Response(null, { status: 400 }); }
      const file = normalize(join(DIST, path === '/' ? 'index.html' : path)); if (!file.startsWith(DIST + sep)) return new Response(null, { status: 403 });
      return net.fetch(pathToFileURL(file).href, { headers: req.headers }).catch(() => new Response(null, { status: 404 }));
    });
    Menu.setApplicationMenu(null); open();
    // A new version is fetched in the background and put in place when the game is closed, never during a match.
    if (app.isPackaged) { const { autoUpdater } = require('electron-updater'); autoUpdater.on('error', (e) => console.error('update', e.message)); void autoUpdater.checkForUpdatesAndNotify().catch(() => undefined); }
  });
}
