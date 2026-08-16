// Fullscreen watcher: polls SHQueryUserNotificationState — the same API Windows
// uses to suppress notification toasts during fullscreen video/games/presentations.
// States 2 (fullscreen app), 3 (D3D game), 4 (presentation) => fullscreen active.
// A single persistent PowerShell helper polls every 0.8s; onChange fires only on
// transitions, so the app reacts instantly without doing any work while idle.
const { spawn } = require('child_process');

let helper = null;
let lastFullscreen = null;

function start(onChange) {
  // Windows-only (SHQueryUserNotificationState). On macOS/Linux the pill simply
  // stays visible during fullscreen apps — dictation is unaffected.
  if (process.platform !== 'win32') return;
  const script = `
Add-Type -Namespace Win32 -Name Quns -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'
while ($true) {
  $s = 0
  [void][Win32.Quns]::SHQueryUserNotificationState([ref]$s)
  [Console]::Out.WriteLine($s)
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 800
}`;
  helper = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true
  });
  helper.stdout.on('data', (d) => {
    for (const line of d.toString().split(/\r?\n/)) {
      const state = parseInt(line.trim(), 10);
      if (!Number.isInteger(state)) continue;
      const fullscreen = state === 2 || state === 3 || state === 4;
      if (fullscreen !== lastFullscreen) {
        lastFullscreen = fullscreen;
        onChange(fullscreen);
      }
    }
  });
  helper.on('error', () => { helper = null; }); // watcher dead => pill just stays visible
}

function isFullscreen() {
  return lastFullscreen === true;
}

function stop() {
  if (helper && helper.exitCode === null) helper.kill();
  helper = null;
}

module.exports = { start, stop, isFullscreen };
