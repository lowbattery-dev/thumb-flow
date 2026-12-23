// End-to-end test: boots the real app and breaks it on purpose.
//   npm run test:e2e            all groups, in parallel (test/e2e/run.js)
//   electron test/e2e/main.js load   one group
// Uses a fake microphone, a fake Groq and a throwaway data folder, and never
// pastes. It does open windows, go fullscreen and install global hooks, so it runs
// in CI (.github/workflows/build.yml), not on a desktop someone is using.
// HIDDEN keeps every window invisible and installs no hooks, so it disturbs nobody;
// it covers everything except what Windows itself does with a visible window.
const HIDDEN = Boolean(process.env.THUMBFLOW_E2E_HIDDEN);
if (!process.env.CI && !process.env.THUMBFLOW_E2E_HERE && !HIDDEN) {
  console.log('Refusing to run on a desktop in use. Set THUMBFLOW_E2E_HERE=1 to run it anyway.');
  process.exit(2);
}
const { app, net, powerMonitor, webContents, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const Module = require('module');

const GROUP = process.argv[process.argv.length - 1];
if (HIDDEN) {
  if (GROUP === 'windows' || GROUP === 'keys') { console.log('needs a visible desktop'); process.exit(2); }
  const P = BrowserWindow.prototype;
  for (const m of ['show', 'showInactive', 'focus', 'moveTop', 'setAlwaysOnTop', 'setIgnoreMouseEvents', 'setVisibleOnAllWorkspaces']) P[m] = () => {};
  P.isVisible = () => true;
}
// never raise Electron's error dialog
process.on('uncaughtException', (e) => { console.log('FAIL  crashed:', e.stack); process.exit(1); });
const ROUNDS = Number(process.env.ROUNDS || 60);
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbflow-e2e-'));
process.env.THUMBFLOW_DATA_DIR = data;
fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ groqApiKey: 'test', launchAtStartup: false }));
fs.writeFileSync(path.join(data, 'sharing.json'), JSON.stringify(GROUP === 'sharing' ? {} : { choice: 'no' }));
process.env.THUMBFLOW_STATS_API = 'https://stats.invalid/api';
const shared = [];
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('use-file-for-fake-audio-capture', path.join(__dirname, '..', 'fixtures', 'tone.wav'));
app.setLoginItemSettings = () => {}; // never touch the real startup entry

const src = path.join(__dirname, '..', '..', 'src', 'main');
const { uIOhook, UiohookKey: K } = require('uiohook-napi');
const realStart = uIOhook.start.bind(uIOhook), realStop = uIOhook.stop.bind(uIOhook);
if (GROUP !== 'keys') { uIOhook.start = () => {}; uIOhook.stop = () => {}; }
// no permission prompts on CI Macs
require(path.join(src, 'permissions.js')).whenAccessible = (ready) => ready();
const paste = require(path.join(src, 'paste.js'));
const pasted = [];
const realPaste = paste.pasteText;
paste.pasteText = async (t) => { pasted.push(t); return true; };
paste.sendDummyKey = () => {};

let groqMode = 'ok', n = 0;
net.fetch = async (url, opts = {}) => {
  if (url.includes('stats.invalid')) { shared.push([opts.method, JSON.parse(opts.body)]); return new Response('{}'); }
  if (groqMode === 'hang') {
    return { ok: true, status: 200, headers: new Headers(),
      text: () => new Promise((_r, rej) => opts.signal.addEventListener('abort', () => rej(new Error('aborted')))) };
  }
  if (groqMode === 'offline') throw new Error('net::ERR_INTERNET_DISCONNECTED');
  if (url.includes('transcriptions')) {
    const id = ++n;
    await sleep(groqMode === 'slow' ? 900 : 15);
    return new Response(JSON.stringify({ text: `sentence number ${id}` }), { status: 200 });
  }
  const said = /<transcript>([\s\S]*)<\/transcript>/.exec(JSON.parse(opts.body).messages[1].content)[1];
  return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: said } }] }), { status: 200 });
};

// key events here are synthetic, so the real keyboard would (rightly) contradict them
require(path.join(src, 'hotkey.js')).syncPhysical = () => {};
// only the "windows" group opens a fullscreen window; the others must not react to it
if (GROUP !== 'windows') require(path.join(src, 'fullscreen.js')).start = () => {};

// no second tray icon next to the user's own Thumb Flow
const electron = require('electron');
const trayOn = {};
class NoTray {
  setToolTip() {} setContextMenu() {}
  on(name, fn) { trayOn[name] = fn; }
  getBounds() { return { x: 1500, y: 1050, width: 24, height: 24 }; }
}
class HiddenWindow extends BrowserWindow { constructor(o) { super({ ...o, show: false }); } }
// Electron's getAllWindows() recognises windows by this class name
Object.defineProperty(HiddenWindow, 'name', { value: 'BrowserWindow' });
const swap = HIDDEN ? { Tray: NoTray, BrowserWindow: HiddenWindow } : { Tray: NoTray };
const load = Module._load;
Module._load = function (name, ...rest) {
  return name === 'electron' ? new Proxy(electron, { get: (t, k) => swap[k] || t[k] }) : load.call(this, name, ...rest);
};
require(path.join(src, 'main.js'));
const overlay = require(path.join(src, 'overlay-window.js'));
const fullscreen = require(path.join(src, 'fullscreen.js'));

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const js = (code) => overlay.window().webContents.executeJavaScript(code);
const state = () => js('pill.className');
const key = (dir, k) => uIOhook.emit(dir, { keycode: k });
const hold = () => { key('keydown', K.Ctrl); key('keydown', K.Meta); };
const letGo = () => { key('keyup', K.Meta); key('keyup', K.Ctrl); };
async function until(what, fn, ms = 10000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e.message; }
    await sleep(40);
  }
  throw new Error(`timed out waiting for: ${what} (last: ${last})`);
}
const onScreen = () => overlay.isReady() && overlay.window().isVisible();
// ~0.5s of real audio has arrived (under load the first capture starts slowly)
const heard = () => until('audio', () => js('capturing && chunks.length >= 6'));
async function dictate(ms = 0) {
  const before = pasted.length;
  hold();
  await until('recording', async () => (await state()) === 'recording');
  await heard();
  await sleep(ms);
  letGo();
  await until('paste', () => pasted.length > before);
}
async function healthy() {
  await until('pill on screen', onScreen);
  await until('idle', async () => (await state()) === 'idle');
  await dictate();
  await until('idle after paste', async () => (await state()) === 'idle');
  if (await js('Boolean(mic)')) throw new Error('microphone left open');
  const pills = BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().endsWith('overlay.html'));
  if (pills.length !== 1) throw new Error(`${pills.length} pill windows`);
}
// async on purpose: a blocked main process cannot answer the window messages these
// scripts cause, and stalls the system-wide mouse hook
const ps = async (script) => (await promisify(execFile)('powershell.exe',
  ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from('$ProgressPreference="SilentlyContinue"\n' + script, 'utf16le').toString('base64')],
  { windowsHide: true, timeout: 30000 })).stdout.trim();
// what Windows itself says about the pill (Electron only reports its own cached view)
function native(op) {
  const h = overlay.window().getNativeWindowHandle().readBigUInt64LE().toString();
  return ps(`
Add-Type -Namespace T -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i); [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);'
$h=[IntPtr]${h}
${op === 'untop' ? '[void][T.W]::SetWindowPos($h,[IntPtr](-2),0,0,0,0,0x13)' : ''}
${op === 'hide' ? '[void][T.W]::ShowWindow($h,0)' : ''}
$top=([T.W]::GetWindowLong($h,-20) -band 8) -ne 0
"$([T.W]::IsWindowVisible($h)) $top"`);
}

const results = [];
async function check(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(true); console.log(`PASS  ${name}  (${Date.now() - t}ms)`); }
  catch (e) { results.push(false); console.log(`FAIL  ${name}: ${String(e.stderr || e.message).slice(0, 600)}`); }
}

app.whenReady().then(async () => {
  await sleep(1500);
  await check('starts and dictates', healthy);
  if (GROUP.startsWith('load')) {
  await check(`${ROUNDS} dictations in a row, in order`, async () => {
    const from = pasted.length;
    for (let i = 0; i < ROUNDS; i++) await dictate((i % 5) * 40);
    const ids = pasted.slice(from).map(t => Number(t.split(' ').pop()));
    if (ids.length !== ROUNDS || ids.some((v, i) => i && v <= ids[i - 1])) throw new Error('lost or out of order');
  });
  }
  if (GROUP === 'overlap') {
  await check(`${ROUNDS} accidental taps leave nothing stuck`, async () => {
    for (let i = 0; i < ROUNDS; i++) { hold(); await sleep(i % 60); letGo(); await sleep(i % 7); }
    await healthy();
  });
  await check('next dictation starts while the last is still transcribing', async () => {
    groqMode = 'slow';
    const from = pasted.length;
    hold(); await heard(); letGo();
    await sleep(100);
    hold(); await until('mic', () => js('capturing')); await sleep(1500);
    if ((await state()) !== 'recording') throw new Error('pill lost its recording state');
    if (pasted.length !== from) throw new Error('pasted while the hotkey was held');
    letGo();
    await until('both pasted', () => pasted.length === from + 2);
    groqMode = 'ok';
    await healthy();
  });
  }
  if (GROUP === 'sleep') {
  await check('50 sleep/wake + lock/unlock cycles', async () => {
    for (let i = 0; i < 50; i++) {
      powerMonitor.emit('suspend'); powerMonitor.emit('lock-screen');
      await sleep(20);
      powerMonitor.emit('resume'); powerMonitor.emit('unlock-screen');
      await sleep(i % 10 ? 100 : 2500);
    }
    await sleep(2500);
    await healthy();
  });
  await check('sleep in the middle of a dictation', async () => {
    hold(); await heard();
    const before = pasted.length;
    powerMonitor.emit('suspend');
    await until('speech kept', () => pasted.length > before);
    powerMonitor.emit('resume');
    await sleep(2500);
    await healthy();
  });
  }
  if (GROUP === 'crash') {
  await check('pill renderer crash', async () => {
    overlay.window().webContents.forcefullyCrashRenderer();
    await sleep(300);
    await healthy();
  });
  await check('pill renderer crash while recording', async () => {
    hold(); await until('mic', () => js('capturing'));
    overlay.window().webContents.forcefullyCrashRenderer();
    await sleep(300); letGo();
    await healthy();
  });
  await check('pill window destroyed', async () => {
    overlay.window().destroy();
    await healthy();
  });
  await check('GPU process killed', async () => {
    const gpu = app.getAppMetrics().find(p => p.type === 'GPU');
    process.kill(gpu.pid);
    await sleep(2500);
    await healthy();
  });
  }
  if (GROUP === 'windows' && process.platform === 'win32') {
    await check('knocked out of the topmost band by Windows', async () => {
      if ((await native('untop')) !== 'True False') throw new Error('could not set up');
      await until('topmost again', async () => (await native()) === 'True True', 20000);
    });
    await check('hidden behind the app\'s back', async () => {
      await native('hide');
      await until('visible again', async () => (await native()) === 'True True', 20000);
    });
    await check('system watcher killed 3 times', async () => {
      const kids = async () => (await ps(
        `(Get-CimInstance Win32_Process -Filter "ParentProcessId=${process.pid} AND Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'EncodedCommand' -and $_.ProcessId -ne $PID }).ProcessId`))
        .split(/\s+/).filter(Boolean).map(Number);
      for (let i = 0; i < 3; i++) {
        const [pid] = await until('watcher running', async () => { const k = await kids(); return k.length === 1 && k; }, 20000);
        process.kill(pid);
        await sleep(400);
      }
      await until('watcher back', async () => (await kids()).length === 1, 20000);
      if (fullscreen.isFullscreen()) throw new Error('stuck in fullscreen');
      await healthy();
    });
    await check('real fullscreen window hides the pill, closing it brings it back', async () => {
      const w = new BrowserWindow({ fullscreen: true, backgroundColor: '#141218', autoHideMenuBar: true });
      await until('cloaked', async () => (await state()) === 'idle cloaked', 15000);
      w.destroy();
      await until('uncloaked', async () => (await state()) === 'idle', 15000);
    });
    await check('keyboard hook survives 30 restarts', async () => {
      let seen = 0;
      uIOhook.on('keydown', (e) => { if (e.keycode === K.F16) seen++; });
      for (let i = 0; i < 30; i++) {
        realStart(); await sleep(60);
        uIOhook.keyTap(K.F16); await sleep(60);
        realStop(); await sleep(20);
      }
      if (seen < 30) throw new Error(`saw ${seen}/30`);
    });
  }
  if (GROUP === 'keys') {
    await check('real Ctrl+Super from the keyboard, real paste into another window', async () => {
      const run = (...a) => promisify(execFile)('xdotool', a);
      paste.pasteText = async (t) => { const ok = await realPaste(t); pasted.push(t); return ok; };
      const w = new BrowserWindow({ width: 400, height: 200, x: 0, y: 0 });
      await w.loadURL('data:text/html,<textarea autofocus></textarea>');
      w.focus();
      for (let i = 0; i < 10; i++) {
        const from = pasted.length;
        await run('keydown', 'Control_L'); await run('keydown', 'Super_L');
        await until('recording', async () => (await state()) === 'recording');
        await heard();
        await run('keyup', 'Super_L'); await run('keyup', 'Control_L');
        await until('paste', () => pasted.length > from);
        await until('text in the other window', async () =>
          (await w.webContents.executeJavaScript('document.querySelector("textarea").value')).includes(pasted[from]));
        await sleep(300);
      }
      w.destroy();
    });
    await check('clicking the pill starts and stops a dictation', async () => {
      const b = overlay.window().getBounds();
      const from = pasted.length;
      await promisify(execFile)('xdotool', ['mousemove', String(b.x + b.width / 2), String(b.y + b.height - 61)]);
      await sleep(400);
      await promisify(execFile)('xdotool', ['click', '1']);
      await heard();
      await promisify(execFile)('xdotool', ['click', '1']);
      await until('paste', () => pasted.length > from);
    });
  }
  if (GROUP === 'tray') {
    const find = (f) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes(f));
    await check('tray menu opens, fits its content, and opens Settings', async () => {
      for (let i = 0; i < 5; i++) {
        trayOn['right-click']();
        const w = await until('menu', () => find('tray.html'));
        const run = (c) => w.webContents.executeJavaScript(c);
        await until('filled', () => run('document.getElementById("version").textContent.length > 1'));
        const need = await run('document.getElementById("panel").offsetHeight + 24');
        await until('sized', () => Math.abs(w.getBounds().height - need) <= 1);
        run('document.querySelector("[data-do=settings]").click(); 0').catch(() => {});
        await until('menu closed', () => !find('tray.html'));
        const s = await until('settings', () => find('settings.html'));
        await until('settings tab', () => s.webContents.executeJavaScript('document.getElementById("tab-general").classList.contains("active")'));
        s.destroy();
        await sleep(300);
      }
    });
    await check('still dictates afterwards', healthy);
  }
  if (GROUP === 'sharing') {
    const find = () => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('settings.html'));
    await check('asks on first launch, sends only after a yes, and undoes it', async () => {
      const w = await until('settings opened by itself', find);
      const run = (c) => w.webContents.executeJavaScript(c);
      const shows = (id) => run(`getComputedStyle(document.getElementById('${id}')).display !== 'none'`);
      const click = (id) => run(`document.getElementById('${id}').click(); 0`);
      await until('question', () => shows('askBanner'));
      if (shared.length) throw new Error('sent before the answer');
      await click('askYes');
      await until('sent', () => shared.length === 1);
      if (await shows('askBanner')) throw new Error('still asking');
      const [method, body] = shared[0];
      if (method !== 'POST' || Object.keys(body).join() !== 'id,version,os') throw new Error(JSON.stringify(shared));
      if (!(await run('document.getElementById("sentNow").textContent')).includes(body.id)) throw new Error('Settings does not show what is sent');
      await click('countMe');
      await until('deleted', () => shared.length === 2 && shared[1][0] === 'DELETE' && shared[1][1].id === body.id);
      await run('document.getElementById("signName").value = "A"; document.getElementById("signEmail").value = "a@example.com"; 0');
      await click('signUp');
      await until('signed up', () => shows('signedUp'));
      await click('signRemove');
      await until('removed', () => shows('signForm'));
      if (shared.length !== 4 || shared[3][1].token !== shared[2][1].token) throw new Error(JSON.stringify(shared));
      w.destroy();
    });
    await check('still dictates afterwards', healthy);
  }
  if (GROUP === 'network') {
  await check('mic that delivers nothing says so', async () => {
    hold(); await until('mic', () => js('capturing'));
    await js('mic.proc.onaudioprocess = null; chunks = []; captureStartedAt -= 2000; 0');
    letGo();
    await until('error', async () => (await state()) === 'error');
    await until('idle', async () => (await state()) === 'idle');
  });
  await check('mic failure shows an error, then recovers', async () => {
    await js('window.__gum = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error("no mic")); 0');
    hold(); await until('error', async () => (await state()) === 'error'); letGo();
    await sleep(100);
    if ((await state()) !== 'error') throw new Error('error vanished at once');
    await js('navigator.mediaDevices.getUserMedia = window.__gum; 0');
    await sleep(3200);
    await healthy();
  });
  await check('offline shows an error, then recovers', async () => {
    groqMode = 'offline';
    hold(); await heard(); letGo();
    await until('error', async () => (await state()) === 'error');
    groqMode = 'ok';
    await until('idle', async () => (await state()) === 'idle');
    await healthy();
  });
  await check('connection that dies mid-reply does not hang the pill', async () => {
    groqMode = 'hang';
    hold(); await heard(); letGo();
    await until('error', async () => (await state()) === 'error', 90000);
    groqMode = 'ok';
    await until('idle', async () => (await state()) === 'idle');
    await healthy();
  });
  }

  const bad = results.filter(r => !r).length;
  console.log(`${results.length - bad}/${results.length} passed`);
  try { console.log(fs.readFileSync(path.join(data, 'debug.log'), 'utf8').split('\n').filter(l => /overlay:|hotkey|error/.test(l)).slice(-12).join('\n')); } catch {}
  overlay.stop(); paste.shutdown(); fullscreen.stop();
  app.exit(bad ? 1 : 0);
});
