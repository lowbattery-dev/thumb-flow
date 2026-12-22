// System watcher (Windows): one persistent PowerShell helper prints a line every
// 0.8s with (a) whether a fullscreen app covers the primary display, and (b)
// whether Ctrl+Win are physically held down right now.
//
// (a) drives the pill's fullscreen cloak. SHQueryUserNotificationState alone is
//     not enough: it also reports "busy" for invisible fullscreen helper windows
//     and for apps on OTHER monitors, which used to hide the pill for no visible
//     reason. The topmost real window on the primary display must agree.
// (b) lets the hotkey module notice missed key events and a dead keyboard hook.
const { spawn } = require('child_process');

const STALE_MS = 15000;

let helper = null;
let stopped = true;
let lastFullscreen = false;
let lastSample = 0;
let restartDelay = 1000;
let restartTimer = null;
let staleTimer = null;
let onFullscreen = () => {};
let onKeys = () => {};

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class TfWatch {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  static bool Down(int k) { return (GetAsyncKeyState(k) & 0x8000) != 0; }
  public static void Init() { SetProcessDPIAware(); }
  public static int Keys() {
    return (Down(0x11) && (Down(0x5B) || Down(0x5C))) ? 1 : 0;
  }
  public static int Fullscreen() {
    int s;
    if (SHQueryUserNotificationState(out s) != 0) return 0;
    if (s == 3 || s == 4) return 1;
    if (s != 2) return 0;
    int w = GetSystemMetrics(0), ht = GetSystemMetrics(1), found = 0;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x08000000) != 0 || (ex & 0x20) != 0 || (ex & 0x80) != 0) return true;
      int cloaked = 0;
      DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (cloaked != 0) return true;
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      if (r.L > w / 2 || r.R < w / 2 || r.T > ht / 2 || r.B < ht / 2) return true;
      StringBuilder c = new StringBuilder(64);
      GetClassName(h, c, 64);
      string n = c.ToString();
      bool desktop = n == "Progman" || n == "WorkerW";
      if (!desktop && r.L <= 0 && r.T <= 0 && r.R >= w && r.B >= ht) found = 1;
      return false;
    }, IntPtr.Zero);
    return found;
  }
}
'@
[TfWatch]::Init()
$parent = Get-Process -Id PARENT_PID
while (-not $parent.HasExited) {
  [Console]::Out.WriteLine(('{0} {1}' -f [TfWatch]::Fullscreen(), [TfWatch]::Keys()))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 800
}`;

function setFullscreen(value) {
  if (value === lastFullscreen) return;
  lastFullscreen = value;
  onFullscreen(value);
}

function launch() {
  if (stopped) return;
  const script = SCRIPT.replace('PARENT_PID', String(process.pid));
  // -EncodedCommand: the script contains quotes that plain -Command would mangle
  const child = spawn('powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  helper = child;
  lastSample = Date.now();
  let buf = '';
  child.stdout.on('data', (d) => {
    if (child !== helper) return;
    buf += d.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop();
    for (const line of lines) {
      const m = /^([01]) ([01])$/.exec(line.trim());
      if (!m) continue;
      lastSample = Date.now();
      restartDelay = 1000;
      setFullscreen(m[1] === '1');
      onKeys(m[2] === '1');
    }
  });
  let gone = false;
  const onGone = () => {
    if (gone || child !== helper) return;
    gone = true;
    helper = null;
    // never leave the pill hidden on the word of a watcher that is no longer running
    setFullscreen(false);
    if (stopped) return;
    clearTimeout(restartTimer);
    restartTimer = setTimeout(launch, restartDelay);
    restartDelay = Math.min(restartDelay * 2, 60000);
  };
  child.on('error', onGone);
  child.on('exit', onGone);
}

function restart() {
  if (stopped) return;
  const old = helper;
  helper = null;
  if (old && old.exitCode === null) old.kill();
  setFullscreen(false);
  clearTimeout(restartTimer);
  launch();
}

function start(handlers) {
  // Windows-only. On macOS/Linux the pill simply stays visible during fullscreen apps.
  if (process.platform !== 'win32') return;
  onFullscreen = handlers.onFullscreen || onFullscreen;
  onKeys = handlers.onKeys || onKeys;
  stopped = false;
  launch();
  staleTimer = setInterval(() => {
    if (helper && Date.now() - lastSample > STALE_MS) restart();
  }, 5000);
}

function isFullscreen() {
  return lastFullscreen;
}

function stop() {
  stopped = true;
  clearTimeout(restartTimer);
  clearInterval(staleTimer);
  if (helper && helper.exitCode === null) helper.kill();
  helper = null;
}

module.exports = { start, stop, restart, isFullscreen };
