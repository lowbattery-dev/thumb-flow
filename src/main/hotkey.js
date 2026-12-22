// Hold-to-talk global hotkey via low-level keyboard hook (uiohook-napi).
// Default combo: Ctrl + Win — recording runs while BOTH are held, stops when either is released.
//
// Windows can hide key events from the hook (lock screen, UAC prompt, sleep) and
// can silently remove the hook altogether. So key state is never trusted for
// long, the hook is restarted after sleep/unlock, and syncPhysical() compares
// against the real keyboard state sampled by the system watcher.
const { uIOhook, UiohookKey } = require('uiohook-napi');
const { debugLog } = require('./log');

const CTRL_KEYS = new Set([UiohookKey.Ctrl, UiohookKey.CtrlRight]);
const META_KEYS = new Set([UiohookKey.Meta, UiohookKey.MetaRight]);

// A held key auto-repeats, so a "held" key that has been silent for longer than
// the slowest repeat delay (1s) was really released while we weren't being told.
const HELD_FRESH_MS = 1500;

let ctrlAt = 0; // 0 = up, otherwise time of the last keydown
let metaAt = 0;
let active = false;
let started = false;
let heldSamples = 0;
let upSamples = 0;
let handlers = { onPress() {}, onRelease() {} };

function press() {
  if (active) return;
  active = true;
  handlers.onPress();
}
function release() {
  if (!active) return;
  active = false;
  handlers.onRelease();
}

function onKeydown(e) {
  const now = Date.now();
  const isCtrl = CTRL_KEYS.has(e.keycode);
  const isMeta = META_KEYS.has(e.keycode);
  if (!isCtrl && !isMeta) return;
  if (isCtrl) ctrlAt = now;
  if (isMeta) metaAt = now;
  if (active || !ctrlAt || !metaAt) return;
  const other = isCtrl ? metaAt : ctrlAt;
  if (now - other > HELD_FRESH_MS) {
    // stale: its keyup was swallowed (e.g. Win+L) — forget it
    if (isCtrl) metaAt = 0; else ctrlAt = 0;
    return;
  }
  press();
}

function onKeyup(e) {
  if (CTRL_KEYS.has(e.keycode)) ctrlAt = 0;
  if (META_KEYS.has(e.keycode)) metaAt = 0;
  if (active && (!ctrlAt || !metaAt)) release();
}

function startHook() {
  try {
    uIOhook.start();
    started = true;
  } catch (err) {
    started = false;
    debugLog('hotkey hook failed to start:', err.message);
  }
}

function start(h) {
  handlers = h;
  uIOhook.on('keydown', onKeydown);
  uIOhook.on('keyup', onKeyup);
  startHook();
}

function reset() {
  ctrlAt = 0;
  metaAt = 0;
  heldSamples = 0;
  upSamples = 0;
  release();
}

function restart(reason) {
  if (!started) return; // e.g. macOS permission not granted yet
  debugLog('hotkey hook restart:', reason);
  reset();
  stop();
  startHook();
}

// Called ~every 0.8s with the physical state of Ctrl+Win. Two samples in a row
// must disagree with the hook before acting, so normal timing never trips it.
function syncPhysical(held) {
  heldSamples = held ? heldSamples + 1 : 0;
  upSamples = held ? 0 : upSamples + 1;
  if (active && upSamples >= 2) {
    debugLog('hotkey: missed key release, recovered');
    reset();
  } else if (!active && heldSamples === 2) {
    // both keys are down but the hook never reported it: the hook is dead
    restart('hook stopped reporting keys');
    ctrlAt = metaAt = Date.now();
    press();
  }
}

const isHeld = () => Boolean(active || ctrlAt && Date.now() - ctrlAt < HELD_FRESH_MS
  || metaAt && Date.now() - metaAt < HELD_FRESH_MS);

function stop() {
  if (!started) return;
  started = false;
  try { uIOhook.stop(); } catch { /* already stopped */ }
}

module.exports = { start, stop, reset, restart, syncPhysical, isHeld };
