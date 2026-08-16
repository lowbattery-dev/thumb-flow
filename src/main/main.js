const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, shell, session, Notification } = require('electron');
const path = require('path');
const fs = require('fs');

// One shared data folder for dev and installed builds, and migrate anything
// saved under the app's old name (Kabirflow) so keys/history/stats survive.
const dataDir = path.join(app.getPath('appData'), 'Thumb Flow');
app.setPath('userData', dataDir);
try {
  const oldDir = path.join(app.getPath('appData'), 'Kabirflow');
  if (!fs.existsSync(path.join(dataDir, 'settings.json')) && fs.existsSync(oldDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
    for (const f of ['settings.json', 'history.json', 'usage.json']) {
      const src = path.join(oldDir, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dataDir, f));
    }
    const oldLocal = path.join(oldDir, 'local');
    if (fs.existsSync(oldLocal)) fs.cpSync(oldLocal, path.join(dataDir, 'local'), { recursive: true });
  }
} catch (err) {
  console.error('[thumbflow] data migration failed:', err.message);
}

const store = require('./store');
const hotkey = require('./hotkey');
const pipeline = require('./pipeline');
const paste = require('./paste');
const local = require('./local');
const downloadLocal = require('./download-local');
const groq = require('./groq');
const fullscreen = require('./fullscreen');

let overlayWin = null;
let settingsWin = null;
let tray = null;
let recording = false;

const OVERLAY_W = 340;
const OVERLAY_H = 132;

// same physical chord everywhere — the label just speaks each platform's language
// (the hook watches Ctrl+Meta; Meta is Win on Windows, Cmd on Mac, Super on Linux)
const HOTKEY_LABEL = process.platform === 'darwin' ? 'Cmd+Control'
  : process.platform === 'linux' ? 'Ctrl+Super'
  : 'Ctrl+Win';

app.setAppUserModelId('com.reza.thumbflow'); // proper name/icon on Windows notifications

// --selftest <wav-path>: run the real pipeline (transcribe + cleanup, no paste)
// against a WAV file and exit. Used to verify the app end-to-end without a mic.
// It opens no windows, so it may run beside a live instance (skip the lock).
const selftestIdx = process.argv.indexOf('--selftest');

if (selftestIdx === -1) {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
  } else {
    // launching Thumb Flow again (e.g. from the Start menu while it's in the tray) opens the dashboard
    app.on('second-instance', () => openSettings());
  }
}

function createOverlay() {
  overlayWin = new BrowserWindow({
    width: OVERLAY_W,
    height: OVERLAY_H,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'overlay', 'preload.js'),
      backgroundThrottling: false
    }
  });
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // click-through by default; the renderer un-ignores while the cursor is over the pill
  overlayWin.setIgnoreMouseEvents(true, { forward: true });
  positionOverlay();
  overlayWin.loadFile(path.join(__dirname, '..', 'overlay', 'overlay.html'));
  overlayWin.webContents.once('did-finish-load', () => {
    overlayWin.showInactive();
    // sync fullscreen state in case the app launched while a video was already fullscreen
    overlayWin.webContents.send('kf', { state: 'fullscreen', active: fullscreen.isFullscreen() });
  });
  // Reposition on ANY display change (laptop<->monitor switches fire added/removed,
  // not just metrics-changed), and re-assert after Windows finishes its own async
  // window shuffling during the transition — otherwise the pill drifts upward
  // until the next dictation.
  const onDisplayChange = () => {
    positionOverlay();
    setTimeout(positionOverlay, 1000);
    setTimeout(positionOverlay, 2500);
  };
  screen.on('display-metrics-changed', onDisplayChange);
  screen.on('display-added', onDisplayChange);
  screen.on('display-removed', onDisplayChange);
}

function expectedOverlayBounds() {
  // full screen bounds, not workArea: the pill sits over the taskbar near the
  // true bottom edge of the display, like Wispr Flow's pill
  const { bounds } = screen.getPrimaryDisplay();
  return {
    x: Math.round(bounds.x + (bounds.width - OVERLAY_W) / 2),
    y: Math.round(bounds.y + bounds.height - OVERLAY_H),
    width: OVERLAY_W,
    height: OVERLAY_H
  };
}

function positionOverlay() {
  if (!overlayWin) return;
  overlayWin.setBounds(expectedOverlayBounds());
}

// Position guard: if anything ever moves the pill (display switch edge cases,
// sleep/resume, driver events), restore it within seconds. A pure comparison
// when nothing moved — does no work in the normal case.
setInterval(() => {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const want = expectedOverlayBounds();
  const have = overlayWin.getBounds();
  if (have.x !== want.x || have.y !== want.y || have.width !== want.width || have.height !== want.height) {
    overlayWin.setBounds(want);
  }
}, 5000);

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized()) settingsWin.restore();
    settingsWin.focus();
    return;
  }
  settingsWin = new BrowserWindow({
    width: 860,
    height: 680,
    title: 'Thumb Flow',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'overlay', 'preload.js')
    }
  });
  settingsWin.loadFile(path.join(__dirname, '..', 'settings', 'settings.html'));
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', '..', 'assets', 'icon.png'));
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip(`Thumb Flow — hold ${HOTKEY_LABEL} or click the pill to dictate`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Thumb Flow v${app.getVersion()}`, enabled: false },
    { label: 'Developed by Rezwan Kabir', enabled: false },
    { type: 'separator' },
    { label: 'Dashboard & Settings', click: openSettings },
    { label: 'Get a free Groq API key', click: () => shell.openExternal('https://console.groq.com/keys') },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]));
  tray.on('double-click', openSettings);
}

function applyLoginItem() {
  const wanted = Boolean(store.getSettings().launchAtStartup);
  if (process.platform === 'linux') {
    // Linux has no login-item API — use the freedesktop autostart convention
    try {
      const dir = path.join(app.getPath('home'), '.config', 'autostart');
      const desktopFile = path.join(dir, 'thumbflow.desktop');
      if (wanted) {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(desktopFile,
          `[Desktop Entry]\nType=Application\nName=Thumb Flow\nExec="${process.execPath}"\nX-GNOME-Autostart-enabled=true\n`);
      } else {
        fs.rmSync(desktopFile, { force: true });
      }
    } catch (err) {
      console.error('[thumbflow] autostart update failed:', err.message);
    }
    return;
  }
  app.setLoginItemSettings({ openAtLogin: wanted });
}

let recordingWatchdog = null;

function startRecording() {
  if (recording || !overlayWin) return;
  recording = true;
  // dummy keypress while Ctrl+Win are held stops Windows from opening the
  // Start menu when the Win key is released after dictating
  paste.sendDummyKey();
  positionOverlay();
  // during fullscreen video the pill is hidden — an explicit Ctrl+Win brings it
  // back as an overlay for this dictation only (it re-hides once idle again)
  overlayWin.showInactive();
  overlayWin.webContents.send('kf', { state: 'record-start' });
  // watchdog: if a key-release event is ever missed by the global hook, stop
  // after 2 minutes so the microphone can never stay on indefinitely
  clearTimeout(recordingWatchdog);
  recordingWatchdog = setTimeout(() => {
    if (recording) stopRecording();
  }, 120000);
}

function stopRecording() {
  if (!recording || !overlayWin) return;
  recording = false;
  clearTimeout(recordingWatchdog);
  overlayWin.webContents.send('kf', { state: 'record-stop' });
}

function notifyOverlay(msg) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('kf', msg);
  if (msg.action === 'open-settings') openSettings();
}

app.whenReady().then(async () => {
  if (selftestIdx > -1) {
    const wavPath = process.argv[selftestIdx + 1];
    try {
      const wav = fs.readFileSync(wavPath);
      const text = await pipeline.run(wav, (m) => console.log('[selftest notify]', JSON.stringify(m)), { doPaste: false });
      console.log('[selftest result]', JSON.stringify(text));
      process.exit(text ? 0 : 1);
    } catch (err) {
      console.error('[selftest crash]', err);
      process.exit(2);
    }
    return;
  }

  // auto-grant mic permission to our own overlay window
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(permission === 'media');
  });

  createOverlay();
  createTray();
  applyLoginItem();
  hotkey.start({ onPress: startRecording, onRelease: stopRecording });

  // While a fullscreen app runs (video, stream, game, presentation) the pill
  // fades itself out via CSS in the renderer — the WINDOW never hides, so when
  // fullscreen ends the pill is already in place and just fades back in.
  // No compositor-level show/hide = no flash.
  fullscreen.start((isFs) => {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.webContents.send('kf', { state: 'fullscreen', active: isFs });
    }
  });

  // BYOK: no key yet -> open the dashboard, which shows the setup banner
  if (!store.getSettings().groqApiKey) openSettings();
});

// ---- IPC ----
ipcMain.on('audio-captured', async (_e, wavArrayBuffer) => {
  try {
    await pipeline.run(Buffer.from(wavArrayBuffer), notifyOverlay);
  } catch (err) {
    console.error('[thumbflow] pipeline error:', err);
    notifyOverlay({ state: 'error', message: err.message });
  }
});
ipcMain.on('audio-error', (_e, message) => {
  notifyOverlay({ state: 'error', message: message || 'Microphone error' });
});
ipcMain.on('toggle-record', () => {
  if (recording) stopRecording(); else startRecording();
});
// a new audio input was plugged in — toast from the notification corner;
// clicking it opens Settings where the new device is already listed
let lastMicToast = 0;
ipcMain.on('mic-added', (_e, labels) => {
  if (!Array.isArray(labels) || !labels.length || !Notification.isSupported()) return;
  if (Date.now() - lastMicToast < 5000) return; // one plug-in, one toast
  lastMicToast = Date.now();
  const n = new Notification({
    title: 'New microphone detected',
    body: `${labels.join(', ')} is now available. Click to open Settings and switch to it.`
  });
  n.on('click', openSettings);
  n.show();
});

ipcMain.on('set-mouse-ignore', (_e, ignore) => {
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
  }
});

ipcMain.handle('get-settings', () => store.getSettings());
ipcMain.handle('save-settings', (_e, patch) => {
  const next = store.saveSettings(patch);
  if ('launchAtStartup' in patch) applyLoginItem();
  return next;
});
ipcMain.handle('get-history', () => store.getHistory());
ipcMain.handle('clear-history', () => { store.clearHistory(); return []; });
ipcMain.handle('get-usage', () => store.getUsage());
ipcMain.handle('local-status', () => local.isAvailable());
ipcMain.handle('test-key', (_e, key) => groq.testKey(key));
ipcMain.handle('install-local', async (e) => {
  const progress = (msg) => { try { e.sender.send('local-progress', msg); } catch { /* window closed */ } };
  return downloadLocal.install(progress);
});
ipcMain.handle('get-app-info', () => ({
  name: 'Thumb Flow',
  version: app.getVersion(),
  author: 'Rezwan Kabir',
  platform: process.platform,
  hotkeyLabel: HOTKEY_LABEL
}));
ipcMain.handle('open-external', (_e, url) => {
  if (/^https:\/\//.test(url)) shell.openExternal(url);
});

app.on('window-all-closed', (e) => e.preventDefault()); // tray app: keep running
app.on('before-quit', () => {
  hotkey.stop();
  paste.shutdown();
  fullscreen.stop();
});
