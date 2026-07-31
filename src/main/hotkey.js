// Hold-to-talk global hotkey via low-level keyboard hook (uiohook-napi).
// Default combo: Ctrl + Win — recording runs while BOTH are held, stops when either is released.
const { uIOhook, UiohookKey } = require('uiohook-napi');

const CTRL_KEYS = new Set([UiohookKey.Ctrl, UiohookKey.CtrlRight]);
const META_KEYS = new Set([UiohookKey.Meta, UiohookKey.MetaRight]);

function start({ onPress, onRelease }) {
  let ctrlDown = false;
  let metaDown = false;
  let active = false;

  uIOhook.on('keydown', (e) => {
    if (CTRL_KEYS.has(e.keycode)) ctrlDown = true;
    if (META_KEYS.has(e.keycode)) metaDown = true;
    if (ctrlDown && metaDown && !active) {
      active = true;
      onPress();
    } else if (active && !CTRL_KEYS.has(e.keycode) && !META_KEYS.has(e.keycode)) {
      // any other key while dictating (e.g. user typing) — cancel hold
    }
  });

  uIOhook.on('keyup', (e) => {
    if (CTRL_KEYS.has(e.keycode)) ctrlDown = false;
    if (META_KEYS.has(e.keycode)) metaDown = false;
    if (active && (!ctrlDown || !metaDown)) {
      active = false;
      onRelease();
    }
  });

  uIOhook.start();
}

function stop() {
  try { uIOhook.stop(); } catch { /* already stopped */ }
}

module.exports = { start, stop };
