// Persistent pill overlay: idle marks always visible at bottom center; click (or
// hold Ctrl+Win) to dictate. The microphone is opened ONLY while recording and
// fully released the moment recording stops.

const pill = document.getElementById('pill');
const label = document.getElementById('label');
const barsEl = document.getElementById('bars');

const BAR_COUNT = 16;
for (let i = 0; i < BAR_COUNT; i++) barsEl.appendChild(document.createElement('span'));
const bars = [...barsEl.children];

let mic = null; // { stream, ctx, proc, analyser } while the microphone is open
let chunks = [];
let capturing = false;
let rafId = null;
let idleTimer = null;

let fsActive = false;
let current = 'idle';
let processingTimer = null;

function setState(state) {
  // cloaked = a fullscreen app is running AND the pill is idle. Recording /
  // processing / done states always show (Ctrl+Win during a video), then the
  // return to idle fades the pill back out under the fullscreen app.
  current = state;
  const cloaked = fsActive && state === 'idle';
  pill.className = state + (cloaked ? ' cloaked' : '');
}
function backToIdle(afterMs) {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => setState('idle'), afterMs);
}

// hotkey hint speaks the platform's language (Ctrl+Win / Cmd+Control / Ctrl+Super)
window.thumbflow.getAppInfo().then((info) => {
  const tip = document.getElementById('tip');
  if (tip && info.hotkeyLabel) tip.textContent = `Press ${info.hotkeyLabel.replace(/\+/g, ' + ')} to dictate`;
}).catch(() => { /* fallback text stays */ });

// The window is click-through except when the cursor is over the pill itself.
pill.addEventListener('mouseenter', () => window.thumbflow.setMouseIgnore(false));
pill.addEventListener('mouseleave', () => window.thumbflow.setMouseIgnore(true));
pill.addEventListener('click', () => window.thumbflow.toggleRecord());

// "System default" as a pseudo-device routes differently in Chromium than opening
// the same hardware explicitly (and can yield broken capture). Resolve the default
// to the concrete device id behind it and always open an explicit device.
async function resolveDeviceId(preferred) {
  try {
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
    if (preferred && inputs.some(d => d.deviceId === preferred)) return preferred;
    const def = inputs.find(d => d.deviceId === 'default');
    if (def && def.groupId) {
      const real = inputs.find(d =>
        d.deviceId !== 'default' && d.deviceId !== 'communications' && d.groupId === def.groupId);
      if (real) return real.deviceId;
    }
    const first = inputs.find(d => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
    return first ? first.deviceId : '';
  } catch {
    return preferred || '';
  }
}

async function openMic() {
  // NS/EC off: browser noise suppression can eat quiet speech entirely; Whisper
  // handles ambient noise far better than it handles missing audio. AGC stays on.
  const base = { echoCancellation: false, noiseSuppression: false, autoGainControl: true };
  let preferred = '';
  try { preferred = (await window.thumbflow.getSettings()).micDeviceId || ''; } catch { /* default */ }
  const deviceId = await resolveDeviceId(preferred);
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base
    });
  } catch (err) {
    if (!deviceId) throw err;
    // resolved device unavailable — last resort: plain default
    stream = await navigator.mediaDevices.getUserMedia({ audio: base });
  }
  // returned, not stored globally: two quick presses can have two opens in
  // flight, and each must only ever close its own
  const opened = { stream };
  try {
    const ctx = opened.ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    opened.analyser = ctx.createAnalyser();
    opened.analyser.fftSize = 64;
    const proc = opened.proc = ctx.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = (e) => {
      if (capturing && mic === opened) chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    };
    source.connect(opened.analyser);
    source.connect(proc);
    proc.connect(ctx.destination); // required for ScriptProcessor to fire
    return opened;
  } catch (err) {
    releaseMic(opened);
    throw err;
  }
}

// release the microphone completely: OS mic indicator turns off
function releaseMic(m) {
  if (!m) return;
  try { if (m.proc) m.proc.disconnect(); } catch {}
  try { m.stream.getTracks().forEach(t => t.stop()); } catch {}
  try { if (m.ctx) m.ctx.close().catch(() => {}); } catch {}
}
function closeMic() {
  releaseMic(mic);
  mic = null;
}

function drawBars() {
  if (!mic) return;
  const { analyser } = mic;
  const data = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(data);
  for (let i = 0; i < BAR_COUNT; i++) {
    const v = data[Math.floor(i * data.length / BAR_COUNT)] / 255;
    bars[i].style.height = Math.max(4, v * 28) + 'px';
  }
  rafId = requestAnimationFrame(drawBars);
}

function stopBars() {
  cancelAnimationFrame(rafId);
  bars.forEach(b => b.style.height = '8px');
}

// Opening the mic takes a few hundred ms. If the hotkey is released during that
// window, the stop must still win — otherwise the freshly opened stream is
// orphaned and the OS mic indicator stays on forever (the "mic stays on" bug).
let opening = false;
let captureStartedAt = 0;
let session = 0;
const MIC_OPEN_MS = 8000;

async function startCapture() {
  clearTimeout(idleTimer);
  const mySession = ++session;
  opening = true;
  try {
    setState('recording');
    chunks = [];
    const opened = await openMicWithDeadline();
    if (mySession !== session) {
      // released before the mic finished opening — close it, don't record.
      // The pill's look now belongs to whatever happened since.
      releaseMic(opened);
      return;
    }
    closeMic();
    mic = opened;
    capturing = true;
    captureStartedAt = Date.now();
    drawBars();
  } catch (err) {
    if (mySession !== session) return;
    closeMic();
    setState('error');
    label.textContent = 'mic access failed';
    window.thumbflow.audioError('Mic access failed: ' + err.message);
    backToIdle(3000);
  } finally {
    if (mySession === session) opening = false;
  }
}

// After sleep an audio driver can leave getUserMedia pending forever.
function openMicWithDeadline() {
  const attempt = openMic();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      attempt.then(releaseMic, () => {}); // if it ever does open, let go of it
      reject(new Error('the microphone did not respond'));
    }, MIC_OPEN_MS);
    attempt.then((m) => { clearTimeout(t); resolve(m); }, (e) => { clearTimeout(t); reject(e); });
  });
}

function stopCapture() {
  session++; // invalidates any startCapture still waiting on openMic
  opening = false;
  if (!capturing) {
    closeMic();
    // leave an error message (e.g. mic access failed) up for its full time
    if (current !== 'error') setState('idle');
    return;
  }
  capturing = false;
  stopBars();

  const inputRate = mic ? mic.ctx.sampleRate : 48000;
  closeMic(); // mic OFF immediately on release

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const all = new Float32Array(total);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.length; }
  chunks = [];

  if (total < inputRate * 0.25) {
    if (Date.now() - captureStartedAt < 1500) { // accidental tap, ignore
      setState('idle');
      return;
    }
    // held long enough to speak, but the device delivered nothing: say so
    // instead of silently dropping the dictation
    setState('error');
    label.textContent = 'no audio from mic — check Settings';
    backToIdle(3500);
    return;
  }

  // silence gate: never send audio with no speech in it — the speech model
  // hallucinates words when given silence
  let sumSq = 0, peak = 0;
  for (let i = 0; i < all.length; i++) {
    const a = Math.abs(all[i]);
    sumSq += all[i] * all[i];
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sumSq / all.length);
  if (rms < 0.0005 && peak < 0.003) {
    // dead signal: the device recorded pure digital zero — wrong mic selected
    setState('error');
    label.textContent = 'no audio from mic — check Settings';
    backToIdle(3500);
    return;
  }
  if (rms < 0.0015 && peak < 0.015) {
    setState('idle');
    return;
  }

  // normalize quiet recordings so the speech model gets a strong signal
  if (peak > 0 && peak < 0.5) {
    const gain = Math.min(0.95 / peak, 25);
    for (let i = 0; i < all.length; i++) all[i] *= gain;
  }

  setState('processing');
  label.textContent = 'transcribing…';
  // the main process always reports back; if it somehow never does, don't sit
  // on "transcribing…" forever
  clearTimeout(processingTimer);
  processingTimer = setTimeout(() => {
    if (current !== 'processing') return;
    setState('error');
    label.textContent = 'timed out, please try again';
    backToIdle(4000);
  }, 8 * 60 * 1000);
  const wav = encodeWav16k(all, inputRate);
  window.thumbflow.sendAudio(wav);
}

function encodeWav16k(samples, inputRate) {
  const targetRate = 16000;
  const ratio = inputRate / targetRate;
  const outLen = Math.floor(samples.length / ratio);
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j];
    const v = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  const buffer = new ArrayBuffer(44 + out.length * 2);
  const view = new DataView(buffer);
  const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + out.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);        // PCM
  view.setUint16(22, 1, true);        // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, out.length * 2, true);
  new Int16Array(buffer, 44).set(out);
  return buffer;
}

// New-microphone detection: snapshot the audio inputs, and when the device set
// changes, report only ADDED mics to the main process (which shows the toast).
// Debounced — one physical plug-in fires several devicechange events.
let knownMicIds = null;
let micScanTimer = 0;

async function snapshotMics() {
  const inputs = (await navigator.mediaDevices.enumerateDevices())
    .filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
  return new Map(inputs.map(d => [d.deviceId, d.label || 'Microphone']));
}

snapshotMics().then(m => { knownMicIds = m; }).catch(() => {});

navigator.mediaDevices.addEventListener('devicechange', () => {
  clearTimeout(micScanTimer);
  micScanTimer = setTimeout(async () => {
    try {
      const now = await snapshotMics();
      if (knownMicIds) {
        const added = [...now.entries()].filter(([id]) => !knownMicIds.has(id)).map(([, label]) => label);
        if (added.length) window.thumbflow.micAdded(added);
      }
      knownMicIds = now;
    } catch { /* enumeration hiccup — next devicechange retries */ }
  }, 600);
});

// Janitor: whatever else ever goes wrong, an open mic with no dictation in
// progress gets force-released within 5 seconds.
setInterval(() => {
  if (!capturing && !opening && mic) closeMic();
}, 5000);

const isDictating = () => capturing || opening;

window.thumbflow.onMessage((msg) => {
  // the previous dictation finishing must not replace the pill of the one being
  // spoken now
  if (isDictating() && (msg.state === 'done' || msg.state === 'error')) return;
  switch (msg.state) {
    case 'fullscreen':
      fsActive = Boolean(msg.active);
      // re-apply the current visual state so the cloak fades in/out smoothly
      setState(current);
      break;
    case 'ping': requestAnimationFrame(() => window.thumbflow.pong()); break;
    case 'record-start': startCapture(); break;
    case 'record-stop': stopCapture(); break;
    case 'processing':
      // an earlier dictation just finished and showed "pasted"; this one is still going
      if (!isDictating()) {
        clearTimeout(idleTimer);
        setState('processing');
        label.textContent = 'transcribing…';
      }
      break;
    case 'done':
      setState('done');
      label.textContent = msg.note ? `pasted ✓ ${msg.note}` : 'pasted ✓';
      backToIdle(msg.note ? 1800 : 1000);
      break;
    case 'error':
      setState('error');
      label.textContent = msg.message || 'something went wrong';
      backToIdle(4000);
      break;
  }
});
