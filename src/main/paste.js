// Injects final text into whatever app has focus: clipboard swap + Ctrl+V.
// A persistent PowerShell helper avoids ~500ms process-spawn latency on every paste.
const { clipboard } = require('electron');
const { spawn } = require('child_process');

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
function sendDummyKey() {
  const h = ensureHelper();
  if (h) { try { h.stdin.write('dummy\n'); } catch { /* helper died, harmless */ } }
}

function shutdown() {
  if (helper && helper.exitCode === null) helper.kill();
  helper = null;
}

module.exports = { pasteText, sendDummyKey, shutdown };
