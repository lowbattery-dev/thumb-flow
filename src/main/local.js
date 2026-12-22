// Offline fallback: whisper.cpp binary + local ggml model.
// Looked up in two places: ./local in the project (dev) and %APPDATA%/Thumb Flow/local
// (installed app — populated by the in-app "Install offline model" button or setup-local).
const { app } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function searchDirs() {
  const dirs = [path.join(__dirname, '..', '..', 'local')];
  try { dirs.push(path.join(app.getPath('userData'), 'local')); } catch { /* app not ready */ }
  return dirs.filter(d => fs.existsSync(d));
}

function findBinary() {
  const candidates = ['whisper-cli.exe', 'main.exe'];
  const stack = searchDirs();
  while (stack.length) {
    const d = stack.pop();
    for (const name of fs.readdirSync(d)) {
      const p = path.join(d, name);
      if (fs.statSync(p).isDirectory()) stack.push(p);
      else if (candidates.includes(name.toLowerCase())) return p;
    }
  }
  return null;
}

function findModel() {
  for (const d of searchDirs()) {
    const models = fs.readdirSync(d).filter(f => f.startsWith('ggml-') && f.endsWith('.bin'));
    if (models.length) return path.join(d, models[0]);
  }
  return null;
}

function isAvailable() {
  // offline fallback ships Windows binaries only for now
  if (process.platform !== 'win32') return false;
  return Boolean(findBinary() && findModel());
}

function transcribe(wavBuffer, settings) {
  return new Promise((resolve, reject) => {
    const bin = findBinary();
    const model = findModel();
    if (!bin || !model) {
      return reject(new Error('Local model not installed'));
    }
    const tmp = path.join(os.tmpdir(), `thumbflow-${Date.now()}.wav`);
    fs.writeFileSync(tmp, wavBuffer);

    const args = ['-m', model, '-f', tmp, '-nt', '-np', '-t', String(Math.max(1, os.cpus().length - 1))];
    const { normalizeLanguage } = require('./lang');
    const lang = normalizeLanguage(settings.language);
    args.push('-l', lang || 'auto'); // whisper.cpp assumes English unless told to detect

    execFile(bin, args, { timeout: 120000, maxBuffer: 10 * 1024 * 1024 }, (err, stdout) => {
      fs.rm(tmp, { force: true }, () => {});
      if (err) return reject(new Error(`whisper.cpp failed: ${err.message}`));
      resolve(stdout.replace(/\r/g, ' ').replace(/\n/g, ' ').replace(/\s+/g, ' ').trim());
    });
  });
}

module.exports = { transcribe, isAvailable };
