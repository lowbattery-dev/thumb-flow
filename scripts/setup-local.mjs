// Installs the offline fallback: whisper.cpp Windows binary + ggml-small model into ./local
// Usage: npm run setup-local  [--model tiny|base|small|medium]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const localDir = path.join(root, 'local');
fs.mkdirSync(localDir, { recursive: true });

const modelArgIdx = process.argv.indexOf('--model');
const modelSize = modelArgIdx > -1 ? process.argv[modelArgIdx + 1] : 'small';
const modelFile = `ggml-${modelSize}.bin`;
const modelUrl = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${modelFile}`;

async function download(url, dest, label) {
  console.log(`Downloading ${label}...\n  ${url}`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`  saved ${(buf.length / 1024 / 1024).toFixed(1)} MB -> ${dest}`);
}

async function latestBinAsset() {
  const res = await fetch('https://api.github.com/repos/ggerganov/whisper.cpp/releases/latest', {
    headers: { 'User-Agent': 'Thumb Flow-setup' }
  });
  if (!res.ok) throw new Error(`GitHub API: HTTP ${res.status}`);
  const rel = await res.json();
  const asset = rel.assets.find(a => /bin.*x64.*\.zip$/i.test(a.name) && !/cuda|cublas|arm/i.test(a.name))
    || rel.assets.find(a => /x64.*\.zip$/i.test(a.name) && !/cuda|cublas|arm/i.test(a.name));
  if (!asset) throw new Error('Could not find a Windows x64 zip in the latest whisper.cpp release. Assets: ' + rel.assets.map(a => a.name).join(', '));
  return { url: asset.browser_download_url, name: asset.name, tag: rel.tag_name };
}

try {
  // 1) whisper.cpp binary
  const asset = await latestBinAsset();
  const zipPath = path.join(localDir, asset.name);
  await download(asset.url, zipPath, `whisper.cpp ${asset.tag} (${asset.name})`);
  console.log('Extracting...');
  execFileSync('powershell.exe', ['-NoProfile', '-Command',
    `Expand-Archive -LiteralPath "${zipPath}" -DestinationPath "${localDir}" -Force`]);
  fs.rmSync(zipPath, { force: true });

  // 2) model
  const modelDest = path.join(localDir, modelFile);
  if (fs.existsSync(modelDest)) {
    console.log(`${modelFile} already present, skipping.`);
  } else {
    await download(modelUrl, modelDest, `Whisper ${modelSize} model`);
  }

  console.log('\nOffline fallback installed. Thumb Flow will use it automatically when Groq is unreachable.');
} catch (err) {
  console.error('\nSetup failed:', err.message);
  process.exit(1);
}
