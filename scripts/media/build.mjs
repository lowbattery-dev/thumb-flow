// Renders the README media into thumbflow-site/media.
// Usage: node scripts/media/build.mjs [scene ...]     (needs ffmpeg on PATH)
// Frames and downloaded fonts go to $MEDIA_TMP (default: <os tmp>/thumbflow-media).
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const out = path.join(root, 'thumbflow-site', 'media');
const tmp = process.env.MEDIA_TMP || path.join(os.tmpdir(), 'thumbflow-media');
const fontDir = path.join(tmp, 'fonts');
const all = ['hero', 'demo', 'cleanup', 'pipeline'];
const scenes = process.argv.slice(2).length ? process.argv.slice(2) : all;

// Poppins and IBM Plex Mono, both SIL Open Font License, from the Google Fonts repo
const FONTS = [
  'poppins/Poppins-Medium.ttf', 'poppins/Poppins-SemiBold.ttf', 'poppins/Poppins-Bold.ttf',
  'ibmplexmono/IBMPlexMono-Regular.ttf', 'ibmplexmono/IBMPlexMono-Medium.ttf'
];
fs.mkdirSync(fontDir, { recursive: true });
fs.mkdirSync(out, { recursive: true });
for (const f of FONTS) {
  const dest = path.join(fontDir, path.basename(f));
  if (fs.existsSync(dest)) continue;
  const res = await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${f}`);
  if (!res.ok) throw new Error(`font ${f}: HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

const electron = path.join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
for (const scene of scenes) {
  const frames = path.join(tmp, scene);
  fs.rmSync(frames, { recursive: true, force: true });
  fs.mkdirSync(frames, { recursive: true });
  execFileSync(electron, [path.join(here, 'render.js'), scene, frames, fontDir, path.join(tmp, 'userdata')], { stdio: 'inherit' });
  const { fps } = JSON.parse(fs.readFileSync(path.join(frames, 'meta.json'), 'utf8'));
  const gif = path.join(out, `${scene}.gif`);
  // flat artwork: no dithering, so type stays crisp and unchanged areas compress to nothing
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(frames, '%04d.png'),
    '-filter_complex', '[0:v]split[a][b];[a]palettegen=max_colors=192:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    '-loop', '0', gif], { stdio: 'inherit' });
  console.log(`${scene}.gif  ${(fs.statSync(gif).size / 1048576).toFixed(2)} MB`);
}
