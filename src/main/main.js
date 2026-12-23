const { app, BrowserWindow, ipcMain, shell, session, Notification, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');

// One shared data folder for dev and installed builds, and migrate anything
// saved under the app's old name (Kabirflow) so keys/history/stats survive.
// (THUMBFLOW_DATA_DIR points test runs at a throwaway folder.)
const dataDir = process.env.THUMBFLOW_DATA_DIR || path.join(app.getPath('appData'), 'Thumb Flow');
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
const overlay = require('./overlay-window');
const tray = require('./tray');
const permissions = require('./permissions');
const sharing = require('./sharing');
const { debugLog } = require('./log');

// Windows tells Chromium a window is covered while the screen is locked or
// asleep, and Chromium may then never resume drawing the pill afterwards.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (process.platform === 'linux') {
  // X11 (or XWayland): Wayland lets no app place its own window or keep it on top
  app.commandLine.appendSwitch('ozone-platform', 'x11');
  app.commandLine.appendSwitch('enable-transparent-visuals');
}

let settingsWin = null;
let recording = false;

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

function openSettings(tab) {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (typeof tab === 'string') settingsWin.webContents.send('kf', { tab });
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
  settingsWin.loadFile(path.join(__dirname, '..', 'settings', 'settings.html'),
    typeof tab === 'string' ? { hash: tab } : undefined);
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

// ---- dictation state ----
// Longest single dictation. A safety net so the microphone can never stay on
// indefinitely; whatever was said up to then is still transcribed.
const MAX_RECORDING_MS = 5 * 60 * 1000;

let recordingWatchdog = null;
let pending = 0;                 // dictations being transcribed or pasted
let queue = Promise.resolve();   // results are pasted in the order they were spoken

const isBusy = () => recording || pending > 0;

function startRecording() {
  if (recording) return;
  if (!overlay.isReady()) {
    debugLog('record requested while the pill was not ready');
    overlay.refresh('needed for a dictation');
    return;
  }
  recording = true;
  // dummy keypress while Ctrl+Win are held stops Windows from opening the
  // Start menu when the Win key is released after dictating
  paste.sendDummyKey();
  // during fullscreen video the pill is hidden — an explicit Ctrl+Win brings it
  // back as an overlay for this dictation only (it re-hides once idle again)
  overlay.assertVisible();
  overlay.send({ state: 'record-start' });
  clearTimeout(recordingWatchdog);
  recordingWatchdog = setTimeout(stopRecording, MAX_RECORDING_MS);
}

function stopRecording() {
  if (!recording) return;
  recording = false;
  clearTimeout(recordingWatchdog);
  overlay.send({ state: 'record-stop' });
}

function notifyOverlay(msg) {
  overlay.send(msg);
  if (msg.action === 'open-settings') openSettings('general');
}

// Pasting while Ctrl+Win are held for the next dictation would send
// Ctrl+Win+V instead of Ctrl+V, so wait for the keys to come up.
async function keysReleased() {
  const deadline = Date.now() + MAX_RECORDING_MS;
  while (hotkey.isHeld() && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
}

function handleAudio(wav) {
  pending++;
  queue = queue.then(async () => {
    try {
      await pipeline.run(wav, notifyOverlay, { beforePaste: keysReleased });
    } catch (err) {
      console.error('[thumbflow] pipeline error:', err);
      debugLog('pipeline error:', err.message);
      notifyOverlay({ state: 'error', message: 'Something went wrong, please try again' });
    } finally {
      pending--;
    }
  });
}

// ---- sleep, lock and display recovery ----
function goingAway(reason) {
  debugLog('system:', reason);
  hotkey.reset();   // key-ups are invisible to us from here on
  stopRecording();  // covers a dictation started by clicking the pill
}

let recoverTimer = null;
function comeBack(reason) {
  debugLog('system:', reason);
  // resume and unlock usually arrive together: recover once, after the desktop settles
  clearTimeout(recoverTimer);
  recoverTimer = setTimeout(() => {
    if (!recording) hotkey.restart(reason);
    fullscreen.restart();
    // sockets that slept are dead but look open; the next upload would hang on them
    if (!isBusy()) session.defaultSession.closeAllConnections().catch(() => {});
    overlay.refresh(reason);
  }, 1500);
}

function watchPower() {
  powerMonitor.on('suspend', () => goingAway('suspend'));
  powerMonitor.on('lock-screen', () => { overlay.setLocked(true); goingAway('lock'); });
  powerMonitor.on('resume', () => comeBack('resume'));
  powerMonitor.on('unlock-screen', () => { overlay.setLocked(false); comeBack('unlock'); });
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

  overlay.start({
    isBusy,
    isFullscreen: fullscreen.isFullscreen,
    // the window holding the microphone is gone, and the recording with it
    onLost: () => { recording = false; clearTimeout(recordingWatchdog); }
  });
  tray.start({ open: openSettings, hotkeyLabel: HOTKEY_LABEL });
  applyLoginItem();
  paste.warmUp();
  permissions.whenAccessible(() => hotkey.start({ onPress: startRecording, onRelease: stopRecording }));
  watchPower();
  if (process.env.XDG_SESSION_TYPE === 'wayland' && Notification.isSupported()) {
    new Notification({
      title: 'Thumb Flow on Wayland',
      body: 'Wayland blocks global hotkeys. Click the bar at the bottom of the screen to dictate, or log in with an X11 session.'
    }).show();
  }

  // While a fullscreen app runs (video, stream, game, presentation) the pill
  // fades itself out via CSS in the renderer — the WINDOW never hides, so when
  // fullscreen ends the pill is already in place and just fades back in.
  // No compositor-level show/hide = no flash.
  fullscreen.start({
    onFullscreen: (active) => {
      overlay.send({ state: 'fullscreen', active });
      if (!active) overlay.assertVisible();
    },
    onKeys: hotkey.syncPhysical
  });

  sharing.start();
  // BYOK: no key yet -> open the dashboard, which shows the setup banner.
  // It also opens once to ask whether this install may be counted.
  const ask = sharing.firstAsk();
  if (ask || !store.getSettings().groqApiKey) openSettings();
});

// ---- IPC ----
ipcMain.on('audio-captured', (_e, wavArrayBuffer) => handleAudio(Buffer.from(wavArrayBuffer)));
ipcMain.on('audio-error', (_e, message) => {
  // nothing is being recorded: without this the next click would "stop" a
  // dictation that never started
  recording = false;
  clearTimeout(recordingWatchdog);
  debugLog('microphone error:', String(message));
});
ipcMain.on('overlay-pong', (e) => overlay.pong(e.sender));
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
  n.on('click', () => openSettings('general'));
  n.show();
});

ipcMain.on('set-mouse-ignore', (e, ignore) => overlay.setMouseIgnore(e.sender, Boolean(ignore)));

ipcMain.handle('get-settings', () => store.getSettings());
ipcMain.handle('save-settings', (_e, patch) => {
  const next = store.saveSettings(patch);
  if ('launchAtStartup' in patch) applyLoginItem();
  return next;
});
ipcMain.handle('get-history', () => store.getHistory());
ipcMain.handle('clear-history', () => { store.clearHistory(); return []; });
ipcMain.handle('get-usage', () => store.getUsage());
ipcMain.handle('sharing-status', () => sharing.status());
ipcMain.handle('sharing-choose', (_e, yes) => sharing.choose(yes === true));
ipcMain.handle('sign-up', (_e, person) => sharing.signUp(person));
ipcMain.handle('sign-up-remove', () => sharing.removeSignUp());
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

app.on('window-all-closed', () => {}); // tray app: keep running (having a listener prevents the quit)
app.on('before-quit', () => {
  overlay.stop();
  hotkey.stop();
  paste.shutdown();
  fullscreen.stop();
});
