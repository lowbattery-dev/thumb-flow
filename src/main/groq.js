// Groq cloud backend: Whisper transcription + LLM text cleanup.
// IMPORTANT: uses Electron's net.fetch (Chromium network stack). Node's built-in
// fetch fails TLS in Electron's main process, which made the app look "offline".
const { net } = require('electron');
const store = require('./store');
const { normalizeLanguage } = require('./lang');
const { debugLog } = require('./log');

const API_BASE = 'https://api.groq.com/openai/v1';

// Groq retires models with a few weeks' notice, and free-tier quotas are counted
// per model. So each stage has an ordered list: when one model is retired or out
// of quota the next takes over, instead of the feature silently switching off.
const CLEANUP_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
const TRANSCRIBE_MODELS = ['whisper-large-v3', 'whisper-large-v3-turbo'];

// model -> timestamp until which it should be skipped
const benched = new Map();
const isModelGone = (err) => err.status === 404
  || (err.status === 400 && /model_(not_found|decommissioned)|decommissioned/i.test(err.message));
const canTryNextModel = (err) => isModelGone(err) || err.status === 429 || err.status === 413;

function bench(model, err) {
  const ms = isModelGone(err) ? 6 * 3600e3
    : err.status === 429 ? Math.min(3600e3, Math.max(5, err.retryAfter || 20) * 1000)
    : 0; // 413 = this request was too large for this model; the next one may fit
  if (ms) benched.set(model, Date.now() + ms);
}

async function withModels(models, attempt) {
  const unique = [...new Set(models.filter(Boolean))];
  const ready = unique.filter(m => (benched.get(m) || 0) < Date.now());
  let lastErr;
  for (const model of ready.length ? ready : unique) {
    try {
      return await attempt(model);
    } catch (err) {
      lastErr = err;
      if (!canTryNextModel(err)) throw err;
      bench(model, err);
      debugLog('groq: model unavailable', model, String(err.status));
    }
  }
  throw lastErr;
}

// Last resort when every known cleanup model has been retired: ask Groq what this
// key can use today and pick a general chat model.
async function discoverChatModels(apiKey) {
  const res = await request(`${API_BASE}/models`, { headers: { Authorization: `Bearer ${apiKey}` } }, 8000);
  if (!res.ok) return [];
  return (JSON.parse(res.body).data || []).map(m => m.id)
    .filter(id => !/whisper|guard|orpheus|tts|allam|compound|embed/i.test(id))
    .slice(0, 3);
}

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
    const res = await request(`${API_BASE}/models`, {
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
  return withModels([settings.transcriptionModel, ...TRANSCRIBE_MODELS],
    (model) => withRetry(() => transcribeOnce(wavBuffer, settings, model), 2));
}

async function transcribeOnce(wavBuffer, settings, model) {
  const form = new FormData();
  form.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'audio.wav');
  form.append('model', model);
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

  const res = await request(`${API_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.groqApiKey}` },
    body: form
  }, timeoutMs);

  captureLimits('audio', res);
  if (!res.ok) {
    throw httpError('transcription', res);
  }
  const data = JSON.parse(res.body);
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

// textLength = characters of transcript, used to size the reply budget.
async function chat(messages, settings, textLength) {
  const attempt = (model) => withRetry(() => chatOnce(messages, settings, model, textLength), 2);
  try {
    return await withModels([settings.llmModel, ...CLEANUP_MODELS], attempt);
  } catch (err) {
    if (!isModelGone(err)) throw err;
    const found = await discoverChatModels(settings.groqApiKey);
    if (!found.length) throw err;
    return withModels(found, attempt);
  }
}

async function chatOnce(messages, settings, model, textLength) {
  // Size the reply budget to the dictation: Groq counts it against the
  // per-minute token quota. The output is about as long as the input (scripts
  // like Bengali need ~1 token per character), plus room for brief reasoning.
  const maxTokens = Math.min(6000, 700 + Math.ceil(textLength * (textLength > 1500 ? 0.6 : 1)));

  const res = await request(`${API_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.groqApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0,
      max_completion_tokens: maxTokens,
      // these are reasoning models; light cleanup needs almost none of it
      ...(/gpt-oss|qwen3/.test(model) ? { reasoning_effort: 'low', reasoning_format: 'hidden' } : {})
    })
  }, 15000);

  captureLimits('chat', res);
  if (!res.ok) {
    throw httpError('chat', res);
  }
  const choice = JSON.parse(res.body).choices?.[0];
  // a reply cut off by the token limit would silently lose the end of the dictation
  if (choice?.finish_reason === 'length') throw new Error('cleanup reply was truncated');
  return (choice?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

// Fetch + read the whole body under ONE deadline. Timing only the headers let a
// connection that died mid-reply (typically across sleep) hang the dictation,
// and the pill, on "transcribing…" forever.
async function request(url, opts, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await net.fetch(url, { ...opts, signal: ctrl.signal });
    const body = await res.text();
    return { ok: res.ok, status: res.status, headers: res.headers, body };
  } finally {
    clearTimeout(t);
  }
}

function httpError(stage, res) {
  const err = new Error(`Groq ${stage} failed (${res.status}): ${res.body}`);
  err.status = res.status;
  err.retryAfter = Number(res.headers.get('retry-after')) || 0;
  return err;
}

module.exports = { transcribe, chat, testKey };
