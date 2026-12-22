// Electron main script: steps stage.html through time and saves one PNG per frame.
// Runs with its own throwaway userData dir so it never touches the real app.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const [scene, frameDir, fontDir, userData] = process.argv.slice(2);
app.setPath('userData', userData);
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.on('window-all-closed', () => {});

async function open(width, height) {
  const win = new BrowserWindow({ show: false, width, height, useContentSize: true, frame: false,
    enableLargerThanScreen: true, webPreferences: { offscreen: true } });
  await win.loadFile(path.join(__dirname, 'stage.html'), { query: { scene, fonts: pathToFileURL(fontDir).href } });
  const meta = await win.webContents.executeJavaScript('window.ready');
  return { win, meta };
}

app.whenReady().then(async () => {
  try {
    // first pass learns the scene size; the offscreen surface must be created at that size
    const probe = await open(800, 600);
    probe.win.destroy();
    const { win, meta } = await open(probe.meta.width, probe.meta.height);
    await new Promise(r => setTimeout(r, 500));
    const n = Math.round(meta.duration * meta.fps);
    for (let i = 0; i < n; i++) {
      await win.webContents.executeJavaScript(
        `seek(${i / meta.fps}); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
      const img = await win.webContents.capturePage();
      const size = img.getSize();
      if (size.width !== meta.width || size.height !== meta.height) {
        throw new Error(`captured ${size.width}x${size.height}, wanted ${meta.width}x${meta.height}`);
      }
      fs.writeFileSync(path.join(frameDir, String(i).padStart(4, '0') + '.png'), img.toPNG());
    }
    fs.writeFileSync(path.join(frameDir, 'meta.json'), JSON.stringify(meta));
    console.log(`${scene}: ${n} frames at ${meta.width}x${meta.height}`);
    app.exit(0);
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
