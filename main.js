const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const TEST = process.env.SLIME_TEST;
if (!TEST && !app.requestSingleInstanceLock()) app.quit();
// starting it a second time brings the hidden or lost slime back
app.on('second-instance', () => { if (win) { win.showInactive(); fit(); send('go', 'bottom'); } });
let win, tray, size = 70, hunt = true;

// Start with Windows. The portable exe unpacks itself into a temporary folder,
// so the entry must point at the file the user actually launched.
const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function settings() { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) || {}; } catch { return {}; } }
function autostart(on) {
  app.setLoginItemSettings({ openAtLogin: on, path: exe });
  try { fs.writeFileSync(settingsFile(), JSON.stringify({ autostart: on, exe })); } catch (e) { console.error(e.message); }
}
// the exe was moved or replaced by a newer one: point the entry at it
// (only then, so that switching it off in Task Manager stays respected)
function refreshAutostart() { const s = settings(); if (s.autostart && s.exe !== exe) autostart(true); }

function fit() { win.setBounds(screen.getPrimaryDisplay().workArea); }
const send = (name, data) => win && !win.isDestroyed() && win.webContents.send(name, data);

function menu() {
  const go = (label, where) => ({ label, click: () => send('go', where) });
  tray.setContextMenu(Menu.buildFromTemplate([
    go('На пол', 'bottom'), go('На левую стенку', 'left'), go('На потолок', 'top'), go('На правую стенку', 'right'),
    { type: 'separator' },
    { label: 'Размер', submenu: [['Маленький', 50], ['Средний', 70], ['Крупный', 100]].map(([label, v]) =>
      ({ label, type: 'radio', checked: size === v, click: () => { size = v; send('size', v); } })) },
    { label: 'Охота за курсором', type: 'checkbox', checked: hunt, click: i => { hunt = i.checked; send('hunt', hunt); } },
    { label: 'Запускать вместе с Windows', type: 'checkbox', checked: !!settings().autostart, click: i => autostart(i.checked) },
    { label: 'Спрятать / показать', click: () => win.isVisible() ? win.hide() : win.showInactive() },
    { label: 'Версия 8', enabled: false },
    { type: 'separator' }, { label: 'Выход', click: () => app.quit() }
  ]));
}

app.whenReady().then(async () => {
  win = new BrowserWindow({
    ...screen.getPrimaryDisplay().workArea, transparent: true, frame: false, resizable: false, movable: false,
    skipTaskbar: true, focusable: false, hasShadow: false, show: false, alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  ipcMain.on('hit', (e, over) => win.setIgnoreMouseEvents(!over, { forward: true }));
  // if the drawing process crashes, start it again instead of leaving an empty screen
  win.webContents.on('render-process-gone', () => setTimeout(() => { win.setIgnoreMouseEvents(true, { forward: true }); win.reload(); }, 1000));
  win.webContents.on('did-finish-load', () => { send('size', size); send('hunt', hunt); });
  await win.loadFile('index.html');
  win.showInactive(); fit();
  screen.on('display-metrics-changed', fit);
  // the taskbar and other windows can push it underneath; put it back on top
  const top = setInterval(() => { if (!win.isDestroyed() && win.isVisible()) win.setAlwaysOnTop(true, 'screen-saver'); }, 3000);
  const follow = setInterval(() => {
    if (win.isDestroyed() || !win.isVisible()) return;
    const p = screen.getCursorScreenPoint(), b = win.getContentBounds();
    send('cursor', { x: p.x - b.x, y: p.y - b.y });
  }, 33);
  // stop the timers on exit, otherwise they touch the closed window and Windows shows an error
  win.on('closed', () => { clearInterval(top); clearInterval(follow); });
  if (TEST) return require('./test-shots')(win, TEST, app);
  refreshAutostart();
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')));
  tray.setToolTip('Слайм'); menu();
});
app.on('window-all-closed', () => app.quit());
