// Persistent pill overlay: idle marks always visible at bottom center; click (or
// hold Ctrl+Win) to dictate. The microphone is opened ONLY while recording and
// fully released the moment recording stops.

const pill = document.getElementById('pill');
const label = document.getElementById('label');
const barsEl = document.getElementById('bars');

const BAR_COUNT = 16;
for (let i = 0; i < BAR_COUNT; i++) barsEl.appendChild(document.createElement('span'));
const bars = [...barsEl.children];

let mediaStream = null;
let audioCtx = null;
let procNode = null;
let analyser = null;
let chunks = [];
let capturing = false;
let rafId = null;
let idleTimer = null;

let fsActive = false;

function setState(state) {
  // cloaked = a fullscreen app is running AND the pill is idle. Recording /
  // processing / done states always show (Ctrl+Win during a video), then the
  // return to idle fades the pill back out under the fullscreen app.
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
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base
    });
  } catch (err) {
    if (!deviceId) throw err;
    // resolved device unavailable — last resort: plain default
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: base });
  }
  audioCtx = new AudioContext();
  const source = audioCtx.createMediaStreamSource(mediaStream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  procNode = audioCtx.createScriptProcessor(4096, 1, 1);
  procNode.onaudioprocess = (e) => {
    if (capturing) chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  };
  source.connect(analyser);
  source.connect(procNode);
  procNode.connect(audioCtx.destination); // required for ScriptProcessor to fire
}

function closeMic() {
  // release the microphone completely: OS mic indicator turns off
  try { if (procNode) procNode.disconnect(); } catch {}
  try { if (mediaStream) mediaStream.getTracks().forEach(t => t.stop()); } catch {}
  try { if (audioCtx) audioCtx.close(); } catch {}
  mediaStream = null; audioCtx = null; procNode = null; analyser = null;
}

function drawBars() {
  if (!analyser) return;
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
let session = 0;

async function startCapture() {
  clearTimeout(idleTimer);
  const mySession = ++session;
  opening = true;
  try {
    setState('recording');
    chunks = [];
    await openMic();
    if (mySession !== session) {
      // released before the mic finished opening — close it, don't record
      closeMic();
      setState('idle');
      return;
    }
    capturing = true;
    drawBars();
  } catch (err) {
    closeMic();
    setState('error');
    label.textContent = 'mic access failed';
    window.thumbflow.audioError('Mic access failed: ' + err.message);
    backToIdle(3000);
  } finally {
    opening = false;
  }
}

function stopCapture() {
  session++; // invalidates any startCapture still waiting on openMic
  if (!capturing) { closeMic(); setState('idle'); return; }
  capturing = false;
  stopBars();

  const inputRate = audioCtx ? audioCtx.sampleRate : 48000;
  closeMic(); // mic OFF immediately on release

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const all = new Float32Array(total);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.length; }
  chunks = [];

  if (total < inputRate * 0.25) { // <250ms of audio: accidental tap, ignore
    setState('idle');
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
  if (!capturing && !opening && mediaStream) closeMic();
}, 5000);

window.thumbflow.onMessage((msg) => {
  switch (msg.state) {
    case 'fullscreen':
      fsActive = Boolean(msg.active);
      // re-apply the current visual state so the cloak fades in/out smoothly
      setState(pill.className.replace(' cloaked', '') || 'idle');
      break;
    case 'record-start': startCapture(); break;
    case 'record-stop': stopCapture(); break;
    case 'processing': break; // already showing it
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
