// Owns the pill window and keeps it alive.
//
// A transparent always-on-top window can end up invisible without ever being
// "closed": its renderer or the GPU process dies, its surface is lost across
// sleep, or Windows drops it from the topmost band. None of that fixes itself,
// so this module watches for each case and swaps in a fresh window when needed.
const { BrowserWindow, app, screen } = require('electron');
const path = require('path');
const { debugLog } = require('./log');

const W = 340;
const H = 132;
const CHECK_MS = 5000;
const MISSED_PONGS = 3;

let win = null;
let building = null;       // replacement window still loading
let missed = 0;
let swapWhenIdle = '';     // reason, when a swap is waiting for a dictation to finish
let lastSwap = 0;
let locked = false;
let stopped = false;
let timers = [];
let hooks = { isBusy: () => false, isFullscreen: () => false, onLost() {} };

const alive = (w) => Boolean(w && !w.isDestroyed() && !w.webContents.isDestroyed());

function wantedBounds() {
  // full screen bounds, not workArea: the pill sits just above the taskbar near
  // the true bottom edge of the display
  const { bounds } = screen.getPrimaryDisplay();
  return {
    x: Math.round(bounds.x + (bounds.width - W) / 2),
    y: Math.round(bounds.y + bounds.height - H),
    width: W,
    height: H
  };
}

function build(reason) {
  if (stopped || building) return;
  if (reason) debugLog('overlay: rebuilding,', reason);
  lastSwap = Date.now();
  missed = 0;
  swapWhenIdle = '';

  const w = new BrowserWindow({
    ...wantedBounds(),
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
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
  building = w;
  w.setAlwaysOnTop(true, 'screen-saver');
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // click-through by default; the renderer un-ignores while the cursor is over the pill
  w.setIgnoreMouseEvents(true, { forward: true });

  const failed = (why) => {
    if (stopped) return;
    if (w === building) building = null;
    else if (w !== win) return; // an already replaced window: nothing to do
    if (w === win) { win = null; hooks.onLost(); }
    if (!w.isDestroyed()) w.destroy();
    setTimeout(() => { if (!win) build(why); }, 1000);
  };
  w.webContents.on('render-process-gone', (_e, d) => failed(`renderer gone (${d.reason})`));
  w.webContents.on('did-fail-load', (_e, code) => failed(`load failed (${code})`));
  w.on('closed', () => failed('window closed'));

  w.webContents.once('did-finish-load', () => {
    if (w !== building || w.isDestroyed()) return;
    building = null;
    const old = win;
    win = w;
    w.webContents.send('kf', { state: 'fullscreen', active: hooks.isFullscreen() });
    w.setBounds(wantedBounds());
    w.showInactive();
    // new pill is up before the old one goes, so there is no visible gap
    if (old && !old.isDestroyed()) old.destroy();
  });
  w.loadFile(path.join(__dirname, '..', 'overlay', 'overlay.html'));
}

// Replace the window, but never in the middle of a dictation.
function refresh(reason) {
  if (!alive(win)) { build(reason); return; }
  if (hooks.isBusy()) { swapWhenIdle = reason; return; }
  build(reason);
}

function place() {
  if (!alive(win)) return;
  const want = wantedBounds();
  const have = win.getBounds();
  if (have.x !== want.x || have.y !== want.y || have.width !== want.width || have.height !== want.height) {
    win.setBounds(want);
  }
}

// Position + visibility + z-order. Safe to call at any time; never takes focus.
function assertVisible() {
  if (!alive(win)) return;
  place();
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.showInactive();
  win.setAlwaysOnTop(true, 'screen-saver');
  win.moveTop();
}

function check() {
  if (stopped || locked) return;
  if (building && Date.now() - lastSwap > 15000) {
    const stuck = building;
    building = null;
    if (!stuck.isDestroyed()) stuck.destroy();
  }
  if (!alive(win)) { if (!building) build('window missing'); return; }
  if (swapWhenIdle && !hooks.isBusy()) { build(swapWhenIdle); return; }
  if (hooks.isFullscreen()) place(); else assertVisible();
  // heartbeat: answered from an animation frame, so it proves the page is still
  // able to DRAW, not merely that its script is running
  if (++missed > MISSED_PONGS && Date.now() - lastSwap > 60000) {
    refresh('not drawing');
    if (building) return;
  }
  win.webContents.send('kf', { state: 'ping' });
}

// Linux cannot forward mouse moves through a click-through window, so the page
// never learns that the cursor reached the pill. Watch the cursor from here.
function watchCursor() {
  let over = false;
  timers.push(setInterval(() => {
    if (!alive(win)) { over = false; return; }
    const b = win.getBounds();
    const p = screen.getCursorScreenPoint();
    const w = hooks.isBusy() ? 280 : 64;
    const h = hooks.isBusy() ? 44 : 22;
    const bottom = b.y + b.height - 50;
    const now = Math.abs(p.x - (b.x + b.width / 2)) <= w / 2 && p.y <= bottom && p.y >= bottom - h
      && !hooks.isFullscreen();
    if (now !== over) { over = now; win.setIgnoreMouseEvents(!now); }
  }, 100));
}

function onDisplayChange() {
  // Windows keeps shuffling windows for a moment after a display change
  for (const ms of [0, 1000, 2500]) setTimeout(assertVisible, ms);
}

function start(h) {
  hooks = { ...hooks, ...h };
  build();
  timers.push(setInterval(check, CHECK_MS));
  if (process.platform === 'linux') watchCursor();
  screen.on('display-metrics-changed', onDisplayChange);
  screen.on('display-added', onDisplayChange);
  screen.on('display-removed', onDisplayChange);
  app.on('child-process-gone', (_e, d) => {
    if (d.type === 'GPU') refresh(`GPU process gone (${d.reason})`);
  });
}

function stop() {
  stopped = true;
  timers.forEach(clearInterval);
  timers = [];
}

function send(msg) {
  if (alive(win)) win.webContents.send('kf', msg);
}

module.exports = {
  start, stop, send, refresh, assertVisible,
  pong: (wc) => { if (alive(win) && wc === win.webContents) missed = 0; },
  isReady: () => alive(win),
  setLocked: (v) => { locked = v; missed = 0; },
  setMouseIgnore: (wc, ignore) => {
    if (process.platform === 'linux') return; // watchCursor() decides there
    if (alive(win) && wc === win.webContents) win.setIgnoreMouseEvents(ignore, { forward: true });
  },
  window: () => win
};
