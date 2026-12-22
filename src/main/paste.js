// Injects final text into whatever app has focus: clipboard swap + paste keystroke.
// Per-OS: Windows uses a persistent PowerShell helper (avoids ~500ms spawn latency),
// macOS sends Cmd+V via AppleScript, Linux uses xdotool on X11 and wtype on Wayland.
const { clipboard } = require('electron');
const { spawn, execFile } = require('child_process');

const PLATFORM = process.platform;
let helper = null;

function ensureHelper() {
  if (helper && helper.exitCode === null) return helper;
  const script = `
$ErrorActionPreference = 'Stop'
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
  const h = helper;
  const gone = () => { if (helper === h) helper = null; };
  h.on('error', gone);
  h.on('exit', gone);
  // writing to a helper that just died emits 'error' on stdin; unhandled, that
  // would take the whole app down
  h.stdin.on('error', gone);
  return h;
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
    // Under Wayland xdotool reports success but native windows never see the key,
    // so it must not be trusted there: a false "pasted" would also restore the old
    // clipboard and lose the dictated text.
    if (process.env.XDG_SESSION_TYPE === 'wayland') {
      return new Promise((resolve) => {
        execFile('wtype', ['-M', 'ctrl', 'v', '-m', 'ctrl'], { timeout: 5000 }, (err) => resolve(!err));
      });
    }
    return new Promise((resolve) => {
      execFile('xdotool', ['key', '--clearmodifiers', 'ctrl+v'], { timeout: 5000 }, (err) => resolve(!err));
    });
  }
  return new Promise((resolve) => {
    const h = ensureHelper();
    if (!h) return resolve(false);
    const finish = (ok) => {
      clearTimeout(timer);
      h.stdout.off('data', onData);
      h.off('exit', onExit);
      resolve(ok);
    };
    const onData = (d) => { if (d.toString().includes('ok')) finish(true); };
    const onExit = () => finish(false);
    // a helper that stopped answering would fail every later paste too: replace it
    const timer = setTimeout(() => { h.kill(); finish(false); }, 5000);
    h.stdout.on('data', onData);
    h.on('exit', onExit);
    h.stdin.write('paste\n');
  });
}

// Everything Electron can put back: text, rich text and images. Returns null when
// there is nothing restorable (empty, or copied files).
function snapshotClipboard() {
  const data = {};
  const text = clipboard.readText();
  const html = clipboard.readHTML();
  const rtf = clipboard.readRTF();
  const image = clipboard.readImage();
  if (text) data.text = text;
  if (html) data.html = html;
  if (rtf) data.rtf = rtf;
  if (!image.isEmpty()) data.image = image;
  return Object.keys(data).length ? data : null;
}

async function pasteText(text) {
  const previous = snapshotClipboard();
  clipboard.writeText(text);
  // tiny delay so the clipboard write settles before the keystroke
  await new Promise(r => setTimeout(r, 60));
  const pasted = await sendPasteKeystroke();
  if (pasted) {
    // restore the user's old clipboard after the paste has been consumed
    setTimeout(() => {
      if (previous && clipboard.readText() === text) clipboard.write(previous);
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

// Start the helper ahead of the first dictation (PowerShell takes ~0.5s to boot).
function warmUp() {
  if (PLATFORM === 'win32') ensureHelper();
}

function shutdown() {
  if (helper && helper.exitCode === null) helper.kill();
  helper = null;
}

module.exports = { pasteText, sendDummyKey, warmUp, shutdown };
