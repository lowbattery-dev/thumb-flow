// Tray icon and its menu. Windows gets a branded panel; macOS and Linux keep the
// native menu, which is what those desktops expect (and all Linux trays support).
const { BrowserWindow, Menu, Tray, app, ipcMain, nativeImage, screen, shell } = require('electron');
const path = require('path');
const store = require('./store');

const WIDTH = 288;
const LINKS = { key: 'https://console.groq.com/keys', website: 'https://thumb-flow.vercel.app' };

let tray = null;
let panel = null;
let closedAt = 0;
let open = () => {};
let hotkeyLabel = '';

function act(name) {
  closePanel();
  if (name === 'dashboard' || name === 'settings') open(name);
  else if (LINKS[name]) shell.openExternal(LINKS[name]);
  else if (name === 'quit') app.quit();
}

function closePanel() {
  const p = panel;
  panel = null;
  if (p && !p.isDestroyed()) { closedAt = Date.now(); p.destroy(); }
}

function openPanel() {
  // the click that dismissed the panel must not immediately reopen it
  if (panel || Date.now() - closedAt < 250) { closePanel(); return; }
  const p = panel = new BrowserWindow({
    width: WIDTH, height: 340, show: false, frame: false, transparent: true, resizable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false, title: 'Thumb Flow menu',
    webPreferences: { preload: path.join(__dirname, '..', 'overlay', 'preload.js') }
  });
  p.setAlwaysOnTop(true, 'pop-up-menu');
  p.on('blur', () => { if (panel === p) closePanel(); });
  p.on('closed', () => { if (panel === p) panel = null; });
  p.loadFile(path.join(__dirname, '..', 'tray', 'tray.html'));
}

// the page has measured itself: size the window to fit and place it by the icon
function place(height) {
  if (!panel || panel.isDestroyed()) return;
  const icon = tray.getBounds();
  const { workArea: a } = screen.getDisplayNearestPoint({ x: icon.x, y: icon.y });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const h = clamp(Math.round(height), 100, a.height);
  const x = clamp(Math.round(icon.x + icon.width / 2 - WIDTH / 2), a.x, a.x + a.width - WIDTH);
  const above = icon.y - h;
  const y = clamp(above >= a.y ? above : icon.y + icon.height, a.y, a.y + a.height - h);
  panel.setBounds({ x, y, width: WIDTH, height: h });
  panel.show();
  panel.focus();
}

function wordsToday() {
  const day = store.getUsage().days[store.dayKey()];
  return day ? day.words : 0;
}

function start(opts) {
  open = opts.open;
  hotkeyLabel = opts.hotkeyLabel;
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', '..', 'assets', 'icon.png'));
  const size = process.platform === 'linux' ? 22 : 16;
  tray = new Tray(icon.resize({ width: size, height: size, quality: 'best' }));
  tray.setToolTip(`Thumb Flow: hold ${hotkeyLabel} to dictate`);
  if (process.platform === 'win32') {
    tray.on('click', openPanel);
    tray.on('right-click', openPanel);
    tray.on('double-click', () => act('dashboard'));
    return;
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Thumb Flow ${app.getVersion()}`, enabled: false },
    { type: 'separator' },
    { label: 'Open dashboard', click: () => act('dashboard') },
    { label: 'Settings', click: () => act('settings') },
    { label: 'Get a free Groq key', click: () => act('key') },
    { label: 'Visit website', click: () => act('website') },
    { type: 'separator' },
    { label: 'Quit Thumb Flow', click: () => act('quit') }
  ]));
}

ipcMain.handle('tray-info', () => ({
  version: app.getVersion(),
  hotkeyLabel,
  hasKey: Boolean(store.getSettings().groqApiKey),
  wordsToday: wordsToday()
}));
ipcMain.on('tray-ready', (_e, height) => place(Number(height) || 340));
ipcMain.on('tray-action', (_e, name) => act(name));

module.exports = { start };
