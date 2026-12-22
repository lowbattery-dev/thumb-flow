// Runs the e2e groups side by side; each has its own process and data folder.
const { spawn } = require('child_process');
const path = require('path');
const electron = require('electron');

const groups = process.argv.slice(2);
if (!groups.length) groups.push('load-1', 'load-2', 'overlap', 'sleep', 'crash', 'windows', 'network');
let failed = 0;
Promise.all(groups.map(g => new Promise((resolve) => {
  const t = Date.now();
  let out = '';
  const p = spawn(electron, [path.join(__dirname, 'main.js'), g]);
  p.stdout.on('data', d => { out += d; });
  p.stderr.on('data', d => { out += d; });
  const timer = setTimeout(() => { out += 'FAIL  group timed out\n'; p.kill(); }, 170000);
  p.on('exit', (code) => {
    clearTimeout(timer);
    if (code !== 0) failed++;
    console.log(`\n== ${g}: ${code === 0 ? 'ok' : 'FAILED'} (${Math.round((Date.now() - t) / 1000)}s)\n${out.trim()}`);
    resolve();
  });
}))).then(() => process.exit(failed ? 1 : 0));
