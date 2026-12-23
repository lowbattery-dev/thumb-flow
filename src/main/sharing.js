// Counting users, only for people who said yes.
// Once a day it sends exactly payload(): a random id, the app version and the
// system name. The server adds the country. Nothing about dictations is sent.
// Until the question in Settings is answered, nothing is sent at all.
const { app, net } = require('electron');
const { randomUUID } = require('crypto');
const os = require('os');
const store = require('./store');
const { debugLog } = require('./log');

const API = process.env.THUMBFLOW_STATS_API || 'https://thumb-flow.vercel.app/api';
// development runs must not show up as users
const live = () => app.isPackaged || Boolean(process.env.THUMBFLOW_STATS_API);
const DEV_ONLY = 'Not available in a development build.';

function systemName() {
  if (process.platform === 'win32') return Number(os.release().split('.')[2]) >= 22000 ? 'Windows 11' : 'Windows 10';
  if (process.platform === 'darwin') return `macOS ${process.getSystemVersion().split('.')[0]}`;
  return 'Linux';
}
const payload = (id) => ({ id, version: app.getVersion(), os: systemName() });

async function call(method, path, body) {
  const res = await net.fetch(`${API}/${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  if (res.ok) return;
  let reason = '';
  try { reason = (await res.json()).error; } catch { /* not our server's answer */ }
  const err = new Error(reason || `server answered ${res.status}`);
  err.refused = res.status < 500; // the server understood it and stored nothing
  throw err;
}

// One at a time, so a removal can never overtake the message it should undo.
let queue = Promise.resolve();
function sync() {
  queue = queue.then(async () => {
    if (!live()) return;
    for (const id of store.getSharing().forget) {
      await call('DELETE', 'ping', { id });
      store.saveSharing({ forget: store.getSharing().forget.filter((x) => x !== id) });
    }
    for (const token of store.getSharing().forgetSignups) {
      await call('DELETE', 'signup', { token });
      store.saveSharing({ forgetSignups: store.getSharing().forgetSignups.filter((x) => x !== token) });
    }
    const s = store.getSharing();
    const day = new Date().toISOString().slice(0, 10);
    if (s.choice !== 'yes' || s.lastSent === day) return;
    await call('POST', 'ping', payload(s.id));
    if (store.getSharing().id === s.id) store.saveSharing({ lastSent: day });
  }).catch((err) => debugLog('sharing: will retry:', err.message));
  return queue;
}

function status() {
  const s = store.getSharing();
  return { choice: s.choice, sent: s.choice === 'yes' ? payload(s.id) : null, email: s.signup ? s.signup.email : '' };
}

function choose(yes) {
  const s = store.getSharing();
  if (yes && s.choice !== 'yes') {
    store.saveSharing({ choice: 'yes', id: randomUUID(), lastSent: '' });
  } else if (!yes) {
    store.saveSharing({ choice: 'no', id: '', lastSent: '', forget: s.id ? [...s.forget, s.id] : s.forget });
  }
  sync();
  return status();
}

async function signUp({ name, email }) {
  if (!live()) return { ok: false, reason: DEV_ONLY };
  const token = randomUUID(); // lets this computer, and nobody else, remove the entry
  try {
    await call('POST', 'signup', { token, name, email });
  } catch (err) {
    // the answer may have been lost after the server saved it: have it deleted later
    if (!err.refused) store.saveSharing({ forgetSignups: [...store.getSharing().forgetSignups, token] });
    return { ok: false, reason: err.message.startsWith('net::') ? 'No connection. Try again later.' : err.message };
  }
  store.saveSharing({ signup: { token, email: String(email).trim() } });
  return { ok: true };
}

async function removeSignUp() {
  const { signup } = store.getSharing();
  if (!signup) return { ok: true };
  try {
    await call('DELETE', 'signup', { token: signup.token });
  } catch {
    return { ok: false, reason: 'Could not reach the server. Try again later.' };
  }
  store.saveSharing({ signup: null });
  return { ok: true };
}

// true once ever: the moment to bring up the window that asks
function firstAsk() {
  const s = store.getSharing();
  if (s.choice || s.asked) return false;
  store.saveSharing({ asked: true });
  return true;
}

function start() {
  setTimeout(sync, 20000).unref();
  setInterval(sync, 60 * 60 * 1000).unref();
}

module.exports = { start, sync, status, choose, signUp, removeSignUp, firstAsk };
