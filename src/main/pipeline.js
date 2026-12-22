// Full dictation pipeline: WAV buffer -> transcript (Groq, falling back to local) -> cleanup -> paste.
// Every failure mode maps to a specific bubble message; actionable ones (bad key,
// rate limit) also fire a Windows desktop notification so they can't be missed.
const { Notification } = require('electron');
const groq = require('./groq');
const local = require('./local');
const cleanup = require('./cleanup');
const paste = require('./paste');
const store = require('./store');
const { debugLog } = require('./log');

function describeGroqError(err) {
  if (err.name === 'AbortError' || /abort/i.test(err.message)) {
    return { kind: 'timeout', short: 'upload timed out', detail: 'The recording took too long to upload: slow connection or very long dictation.' };
  }
  if (err.status === 401 || err.status === 403) {
    return { kind: 'auth', short: 'API key invalid', detail: 'Your Groq API key was rejected. Open Settings (tray icon) and check it.' };
  }
  if (err.status === 429) {
    return { kind: 'ratelimit', short: 'Groq rate limit hit', detail: 'You reached your Groq free-tier limit. Capacity comes back gradually through the day; the offline model takes over if installed.' };
  }
  if (err.status >= 400 && err.status < 500) {
    // Groq rejected the request itself (e.g. bad language code) — surface its real message
    const m = /"message"\s*:\s*"([^"]{1,140})/.exec(err.message);
    const apiMsg = m ? m[1].split('\\n')[0] : `Groq rejected the request (HTTP ${err.status})`;
    return { kind: 'badrequest', short: apiMsg, detail: apiMsg + '. Check Settings.' };
  }
  if (err.status >= 500) {
    return { kind: 'outage', short: 'Groq is down', detail: 'Groq service error. Offline model takes over if installed.' };
  }
  return { kind: 'network', short: 'offline', detail: 'Could not reach Groq (no internet?).' };
}

// Desktop-notify at most once per issue per 10 minutes, so back-to-back
// dictations during an outage don't spam the notification center.
const lastNotified = new Map();
function desktopNotify(kind, title, body) {
  const now = Date.now();
  if (now - (lastNotified.get(kind) || 0) < 10 * 60 * 1000) return;
  lastNotified.set(kind, now);
  if (Notification.isSupported()) new Notification({ title, body }).show();
}

// 16-bit mono WAV loudness stats; silence must never reach the speech model
// (Whisper hallucinates phrases like "Thank you." on silent audio, and Groq's
// no_speech_prob is always 0 so it can't be caught server-side).
function audioStats(wav) {
  const n = Math.max(0, (wav.length - 44) >> 1);
  let sumSq = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const v = wav.readInt16LE(44 + 2 * i) / 32768;
    sumSq += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  return { rms: Math.sqrt(sumSq / Math.max(1, n)), peak };
}

// opts.doPaste=false runs transcription+cleanup only (used by --selftest): no
// keystrokes are sent and no history/usage is recorded.
async function run(wavBuffer, notify, opts = {}) {
  const doPaste = opts.doPaste !== false;
  const settings = store.getSettings();

  const { rms, peak } = audioStats(wavBuffer);
  debugLog('dictation start', `bytes=${wavBuffer.length}`, `rms=${rms.toFixed(5)}`, `peak=${peak.toFixed(4)}`);
  if (rms < 0.0005 && peak < 0.003) {
    debugLog('gate: dead signal');
    notify({ state: 'error', message: 'No audio from mic. Pick yours in Settings' });
    return null;
  }
  if (rms < 0.0015 && peak < 0.015) {
    debugLog('gate: too quiet, treated as silence');
    notify({ state: 'error', message: 'Heard nothing' });
    return null;
  }
  let raw = '';
  let engine = '';
  let online = false;
  let groqIssue = null;

  notify({ state: 'processing' });

  if (settings.groqApiKey) {
    try {
      raw = await groq.transcribe(wavBuffer, settings);
      engine = 'groq';
      online = true;
    } catch (err) {
      groqIssue = describeGroqError(err);
      console.error('[thumbflow] groq transcription failed:', err.message);
      debugLog('groq error:', err.message.slice(0, 300));
      if (['auth', 'ratelimit', 'badrequest'].includes(groqIssue.kind)) {
        desktopNotify(groqIssue.kind, `Thumb Flow: ${groqIssue.short}`, groqIssue.detail);
      }
    }
  }

  const localReady = settings.localFallbackEnabled && local.isAvailable();
  if (!raw && localReady) {
    try {
      raw = await local.transcribe(wavBuffer, settings);
      engine = 'local';
    } catch (err) {
      console.error('[thumbflow] local transcription failed:', err.message);
    }
  }

  // punctuation-only / no-word transcripts (silence hallucinations) = heard nothing
  if (raw && !/[\p{L}\p{N}]/u.test(raw)) raw = '';

  // Whisper's classic silence hallucinations ("Thanks for watching" et al, learned
  // from YouTube). Only dropped when the audio was near-silent — spoken at normal
  // volume these phrases transcribe fine.
  const HALLUCINATIONS = /^(thank(s| you)( so much| very much)?( for watching| for listening)?|please subscribe|subscribe( to (the|my) channel)?|bye(-| )?bye|bye|you|so|see you( next time| later)?)[.!,\s]*$/i;
  if (raw && rms < 0.008 && HALLUCINATIONS.test(raw.trim())) {
    debugLog('dropped silence hallucination:', raw);
    raw = '';
  }
  debugLog('transcribed', `engine=${engine || 'none'}`, `chars=${raw.length}`, raw ? '' : '(EMPTY)');

  if (!raw) {
    if (engine || online) {
      // a transcriber DID run and found no speech — not an error condition
      notify({ state: 'error', message: 'Heard nothing' });
      return null;
    }
    let message;
    if (!settings.groqApiKey) {
      // BYOK gate: the app is unusable until the user brings their own key.
      notify({ state: 'error', message: 'Add your Groq API key to start dictating', action: 'open-settings' });
      return null;
    } else if (groqIssue) {
      message = localReady
        ? `${groqIssue.short}, offline model also failed`
        : groqIssue.short;
      if (!localReady) {
        desktopNotify('no-fallback-' + groqIssue.kind, `Thumb Flow: ${groqIssue.short}`,
          groqIssue.detail + (process.platform === 'win32' ? ' To dictate without Groq, install the offline model in Settings.' : ''));
      }
    } else {
      message = 'Transcription failed, please try again';
    }
    notify({ state: 'error', message });
    return null;
  }

  const { text: finalText, usedLLM, llmError } = await cleanup.clean(raw, settings, { online });

  if (llmError) {
    console.error('[thumbflow] LLM cleanup failed:', llmError.message);
    debugLog('cleanup error:', llmError.message.slice(0, 300));
    if (llmError.status === 429) {
      desktopNotify('llm-ratelimit', 'Thumb Flow: cleanup limit reached',
        'Transcription still works, but AI cleanup is paused until your Groq limit recovers.');
    } else if (llmError.status >= 400 && llmError.status < 500) {
      // not a blip: cleanup will keep failing, so say it out loud
      desktopNotify('llm-broken', 'Thumb Flow: AI cleanup is not working',
        'Your words are still transcribed, but fillers and corrections are not being cleaned up. Check for a Thumb Flow update.');
    }
  }

  debugLog('final', `usedLLM=${usedLLM}`, `chars=${finalText.length}`);
  if (finalText) {
    if (!doPaste) {
      notify({ state: 'done', note: '(selftest)' });
      return finalText;
    }
    if (opts.beforePaste) await opts.beforePaste();
    const pasted = await paste.pasteText(finalText);
    store.addHistory({ raw, text: finalText, engine });
    store.recordUsage({
      words: finalText.split(/\s+/).filter(Boolean).length,
      audioSeconds: wavBuffer.length / 32000, // 16kHz mono 16-bit
      engine
    });
    if (!pasted) {
      notify({ state: 'error', message: `Copied. Press ${process.platform === 'darwin' ? 'Cmd' : 'Ctrl'}+V to paste` });
      return finalText;
    }
    let note = '';
    if (engine === 'local') note = groqIssue ? `(offline: ${groqIssue.short})` : '(offline)';
    else if (settings.cleanupEnabled && !usedLLM) note = '(no AI cleanup)';
    notify({ state: 'done', note });
  } else {
    notify({ state: 'error', message: 'Heard nothing' });
  }
  return finalText;
}

module.exports = { run };
