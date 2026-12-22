// In-app installer for the offline fallback (whisper.cpp binary + ggml model),
// so installed users can set it up with one click in Settings — no npm needed.
// Downloads into %APPDATA%/Thumb Flow/local.
const { app, net } = require('electron');
const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');

let installing = false;

async function download(url, dest, label, progress) {
  progress(`Downloading ${label}…`);
  const res = await net.fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const chunks = [];
  let got = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
    got += value.length;
    if (total) progress(`Downloading ${label}… ${Math.round(got / total * 100)}% of ${(total / 1048576).toFixed(0)} MB`);
  }
  // a dropped connection must not leave a truncated model that looks installed
  if (total && got < total) throw new Error(`${label}: download was interrupted, please try again`);
  fs.writeFileSync(dest + '.part', Buffer.concat(chunks));
  fs.renameSync(dest + '.part', dest);
}

async function latestBinAsset() {
  const res = await net.fetch('https://api.github.com/repos/ggerganov/whisper.cpp/releases/latest', {
    headers: { 'User-Agent': 'thumbflow' }
  });
  if (!res.ok) throw new Error(`GitHub API: HTTP ${res.status}`);
  const rel = await res.json();
  const asset = rel.assets.find(a => /bin.*x64.*\.zip$/i.test(a.name) && !/cuda|cublas|arm/i.test(a.name))
    || rel.assets.find(a => /x64.*\.zip$/i.test(a.name) && !/cuda|cublas|arm/i.test(a.name));
  if (!asset) throw new Error('No Windows x64 build found in the latest whisper.cpp release');
  return asset;
}

async function install(progress, modelSize = 'small') {
  if (process.platform !== 'win32') {
    progress('The offline model is currently Windows-only.');
    return { ok: false, reason: 'Offline model is currently Windows-only' };
  }
  if (installing) return { ok: false, reason: 'Install already running' };
  installing = true;
  try {
    const localDir = path.join(app.getPath('userData'), 'local');
    fs.mkdirSync(localDir, { recursive: true });

    const asset = await latestBinAsset();
    const zipPath = path.join(localDir, asset.name);
    await download(asset.browser_download_url, zipPath, 'speech engine', progress);
    progress('Extracting speech engine…');
    // never block the main process: it owns the low-level mouse hook behind the
    // pill's hover, so blocking it freezes the pointer for the whole system
    await promisify(execFile)('powershell.exe', ['-NoProfile', '-Command',
      `Expand-Archive -LiteralPath "${zipPath}" -DestinationPath "${localDir}" -Force`], { windowsHide: true });
    fs.rmSync(zipPath, { force: true });

    const modelFile = `ggml-${modelSize}.bin`;
    const modelDest = path.join(localDir, modelFile);
    if (!fs.existsSync(modelDest)) {
      await download(
        `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${modelFile}`,
        modelDest, `offline model (${modelSize})`, progress
      );
    }
    progress('Offline model installed ✓');
    return { ok: true };
  } catch (err) {
    progress('Install failed: ' + err.message);
    return { ok: false, reason: err.message };
  } finally {
    installing = false;
  }
}

module.exports = { install };
