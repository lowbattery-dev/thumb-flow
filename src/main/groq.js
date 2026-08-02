// Groq cloud backend: Whisper transcription + LLM text cleanup.
// IMPORTANT: uses Electron's net.fetch (Chromium network stack). Node's built-in
// fetch fails TLS in Electron's main process, which made the app look "offline".
const { net } = require('electron');
const store = require('./store');
const { normalizeLanguage } = require('./lang');

const API_BASE = 'https://api.groq.com/openai/v1';

// Snapshot the x-ratelimit-* headers Groq sends with every response, so the
// dashboard can show live "remaining today" numbers per user key.
function captureLimits(kind, res) {
  try {
    const h = {};
    res.headers.forEach((v, k) => { if (k.startsWith('x-ratelimit')) h[k] = v; });
    if (Object.keys(h).length) store.saveLimits(kind, h);
  } catch { /* stats only, never block the pipeline */ }
}

// Cheap key validation for the settings screen.
async function testKey(apiKey) {
  try {
    const res = await fetchWithTimeout(`${API_BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` }
    }, 10000);
    if (res.ok) return { ok: true };
    if (res.status === 401 || res.status === 403) return { ok: false, reason: 'Key rejected by Groq — check for typos or create a new key' };
    return { ok: false, reason: `Groq responded with HTTP ${res.status}` };
  } catch {
    return { ok: false, reason: 'Could not reach Groq — are you online?' };
  }
}

// Retry transient failures (network blips, Wi-Fi waking, 5xx) before giving up —
// a single failed request must not surface as "offline" to the user.
async function withRetry(makeAttempt, attempts = 3) {
  let lastErr;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await makeAttempt();
    } catch (err) {
      lastErr = err;
      const retriable = !err.status || err.status >= 500;
      if (!retriable || attempt === attempts - 1) throw err;
      await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function transcribe(wavBuffer, settings) {
  // long recordings = large uploads: retry once, not twice, so a genuinely slow
  // link fails fast enough to fall back instead of "buffering forever"
  return withRetry(() => transcribeOnce(wavBuffer, settings), 2);
}

async function transcribeOnce(wavBuffer, settings) {
  const form = new FormData();
  form.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'audio.wav');
  form.append('model', settings.transcriptionModel || 'whisper-large-v3-turbo');
  // verbose_json exposes per-segment no-speech confidence, used to drop
  // hallucinated segments (Whisper invents phrases like "Thank you." on silence)
  form.append('response_format', 'verbose_json');
  form.append('temperature', '0');
  const lang = normalizeLanguage(settings.language);
  if (lang) form.append('language', lang);
  // Hint the model with the user's custom dictionary so unusual names/terms come out right.
  if (settings.dictionary && settings.dictionary.length) {
    form.append('prompt', 'Vocabulary: ' + settings.dictionary.join(', '));
  }

  // timeout scales with recording length: a flat 30s meant long dictations
  // could never finish uploading on slower connections and read as "offline"
  const audioSeconds = wavBuffer.length / 32000; // 16kHz mono 16-bit
  const timeoutMs = Math.min(180000, 30000 + Math.ceil(audioSeconds * 1500));

  const res = await fetchWithTimeout(`${API_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.groqApiKey}` },
    body: form
  }, timeoutMs);

  captureLimits('audio', res);
  if (!res.ok) {
    const err = new Error(`Groq transcription failed (${res.status}): ${await safeText(res)}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  if (Array.isArray(data.segments) && data.segments.length) {
    // Drop only near-certain hallucinated segments. Anything stricter deletes
    // real (quiet/accented) speech — silence never reaches the API anyway,
    // because loudness gates in the overlay and pipeline block it client-side.
    const kept = data.segments.filter(s =>
      !((s.no_speech_prob ?? 0) > 0.95 && (s.avg_logprob ?? 0) < -1)
    );
    return kept.map(s => s.text).join(' ').replace(/\s+/g, ' ').trim();
  }
  return (data.text || '').trim();
}

async function chat(messages, settings, model) {
  return withRetry(() => chatOnce(messages, settings, model));
}

async function chatOnce(messages, settings, model) {
  // size max_tokens to the input: Groq counts requested max_tokens against the
  // per-minute token quota, so a fixed big number burns the free tier for nothing
  const inputChars = messages.reduce((n, m) => n + (m.content || '').length, 0);
  const maxTokens = Math.min(8000, Math.max(400, Math.ceil(inputChars / 3) * 2));

  const res = await fetchWithTimeout(`${API_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.groqApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: model || settings.llmModel || 'llama-3.3-70b-versatile',
      messages,
      temperature: 0,
      max_tokens: maxTokens
    })
  }, 30000);

  captureLimits('chat', res);
  if (!res.ok) {
    const err = new Error(`Groq chat failed (${res.status}): ${await safeText(res)}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || '').trim();
}

async function fetchWithTimeout(url, opts, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await net.fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function safeText(res) {
  try { return await res.text(); } catch { return '<no body>'; }
}

module.exports = { transcribe, chat, testKey };
