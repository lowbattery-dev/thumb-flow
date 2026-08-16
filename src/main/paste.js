// Injects final text into whatever app has focus: clipboard swap + paste keystroke.
// Per-OS: Windows uses a persistent PowerShell helper (avoids ~500ms spawn latency),
// macOS sends Cmd+V via AppleScript, Linux tries xdotool (X11) then wtype (Wayland).
const { clipboard } = require('electron');
const { spawn, execFile } = require('child_process');

const PLATFORM = process.platform;
let helper = null;

function ensureHelper() {
  if (helper && helper.exitCode === null) return helper;
  const script = `
$ws = New-Object -ComObject WScript.Shell
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if ($line -eq 'paste') { $ws.SendKeys('^v'); [Console]::Out.WriteLine('ok'); [Console]::Out.Flush() }
  elseif ($line -eq 'dummy') { $ws.SendKeys('{F16}') }
}`;
  helper = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true
  });
  helper.on('error', () => { helper = null; });
  return helper;
}

function sendPasteKeystroke() {
  if (PLATFORM === 'darwin') {
    return new Promise((resolve) => {
      execFile('osascript',
        ['-e', 'tell application "System Events" to keystroke "v" using command down'],
        { timeout: 5000 }, (err) => resolve(!err));
    });
  }
  if (PLATFORM === 'linux') {
    return new Promise((resolve) => {
      execFile('xdotool', ['key', '--clearmodifiers', 'ctrl+v'], { timeout: 5000 }, (err) => {
        if (!err) return resolve(true);
        // Wayland fallback
        execFile('wtype', ['-M', 'ctrl', 'v', '-m', 'ctrl'], { timeout: 5000 }, (err2) => resolve(!err2));
      });
    });
  }
  return new Promise((resolve) => {
    const h = ensureHelper();
    if (!h) return resolve(false);
    const onData = (d) => {
      if (d.toString().includes('ok')) {
        h.stdout.off('data', onData);
        resolve(true);
      }
    };
    h.stdout.on('data', onData);
    h.stdin.write('paste\n');
    setTimeout(() => { h.stdout.off('data', onData); resolve(false); }, 3000);
  });
}

async function pasteText(text) {
  const previous = clipboard.readText();
  clipboard.writeText(text);
  // tiny delay so the clipboard write settles before the keystroke
  await new Promise(r => setTimeout(r, 60));
  const pasted = await sendPasteKeystroke();
  if (pasted) {
    // restore the user's old clipboard after the paste has been consumed
    setTimeout(() => {
      if (clipboard.readText() === text) clipboard.writeText(previous);
    }, 1500);
  }
  // on failure, leave the dictated text on the clipboard so nothing is lost
  return pasted;
}

// Tap a harmless key (F16) while Ctrl+Win are held. Windows only opens the
// Start menu on a Win-key release if no other key went DOWN during the hold —
// this dummy press guarantees one, so push-to-talk never triggers Start.
// Windows-only concern: macOS/Linux have no equivalent behavior.
function sendDummyKey() {
  if (PLATFORM !== 'win32') return;
  const h = ensureHelper();
  if (h) { try { h.stdin.write('dummy\n'); } catch { /* helper died, harmless */ } }
}

function shutdown() {
  if (helper && helper.exitCode === null) helper.kill();
  helper = null;
}

module.exports = { pasteText, sendDummyKey, shutdown };
