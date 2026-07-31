// Tiny append-only debug log at %APPDATA%/Thumb Flow/debug.log — records what
// each dictation actually did (audio level, engine, transcript size, errors) so
// failures can be diagnosed from the file instead of guesswork.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

function debugLog(...parts) {
  try {
    const p = path.join(app.getPath('userData'), 'debug.log');
    try { if (fs.statSync(p).size > 2 * 1024 * 1024) fs.unlinkSync(p); } catch { /* fresh file */ }
    fs.appendFileSync(p, `[${new Date().toISOString()}] ${parts.join(' ')}\n`);
  } catch { /* logging must never break dictation */ }
}

module.exports = { debugLog };
