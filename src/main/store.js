// Simple JSON persistence for settings, dictation history, and usage stats.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const dir = () => app.getPath('userData');
const settingsPath = () => path.join(dir(), 'settings.json');
const historyPath = () => path.join(dir(), 'history.json');
const usagePath = () => path.join(dir(), 'usage.json');
const sharingPath = () => path.join(dir(), 'sharing.json');

const DEFAULTS = {
  groqApiKey: '',
  llmModel: 'openai/gpt-oss-120b',
  // full large-v3 (not turbo): noticeably better on accents and short words
  transcriptionModel: 'whisper-large-v3',
  tone: 'casual', // formal | casual | very casual
  cleanupEnabled: true,
  localFallbackEnabled: true,
  launchAtStartup: false,
  micDeviceId: '', // '' = system default
  language: '', // '' = auto-detect
  // both empty by default: seeded entries caused hallucinated pastes on silence
  snippets: [],
  dictionary: [],
  hotkey: 'ctrl+win'
};

// Shut down by Groq in August 2026. Older versions wrote the default model into
// settings.json, so it has to be replaced on read.
const RETIRED_MODELS = new Set(['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']);

function readJson(p, fallback) {
  // strip a UTF-8 BOM if present — files edited by external tools may carry one,
  // and JSON.parse throws on it (which would silently wipe the user's settings)
  try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch { return fallback; }
}
function writeJson(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  // write-then-rename: a crash or power cut mid-write must not truncate the file
  // (that would lose the user's API key and settings)
  const tmp = p + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  try {
    fs.renameSync(tmp, p);
  } catch {
    // antivirus/indexers can briefly lock the target on Windows
    fs.copyFileSync(tmp, p);
    fs.rmSync(tmp, { force: true });
  }
}

function getSettings() {
  const s = { ...DEFAULTS, ...readJson(settingsPath(), {}) };
  if (RETIRED_MODELS.has(s.llmModel)) s.llmModel = DEFAULTS.llmModel;
  return s;
}
function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  writeJson(settingsPath(), next);
  return next;
}
function hasApiKey() {
  return Boolean(getSettings().groqApiKey);
}

// ---- the user's answer about being counted, and their optional sign-up ----
function getSharing() {
  return { choice: '', id: '', lastSent: '', forget: [], forgetSignups: [], signup: null, asked: false, ...readJson(sharingPath(), {}) };
}
function saveSharing(patch) {
  writeJson(sharingPath(), { ...getSharing(), ...patch });
}

function getHistory() {
  return readJson(historyPath(), []);
}
function addHistory(entry) {
  const items = getHistory();
  items.unshift({ ...entry, at: new Date().toISOString() });
  writeJson(historyPath(), items.slice(0, 500));
}
function clearHistory() {
  writeJson(historyPath(), []);
}

// ---- usage stats (per-day counters + last-seen Groq rate-limit headers) ----
// Days are the user's local days: with UTC keys "today" rolled over mid-morning in Asia.
function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function getUsage() {
  return readJson(usagePath(), { days: {}, limits: {} });
}
function recordUsage({ words, audioSeconds, engine }) {
  const u = getUsage();
  const key = dayKey();
  // all-time totals are kept separately, since only 90 days of detail are stored
  if (!u.total) {
    u.total = { words: 0, dictations: 0 };
    for (const x of Object.values(u.days)) { u.total.words += x.words; u.total.dictations += x.dictations; }
  }
  u.total.words += words;
  u.total.dictations += 1;
  const d = u.days[key] || { dictations: 0, words: 0, audioSeconds: 0, groq: 0, local: 0 };
  d.dictations += 1;
  d.words += words;
  d.audioSeconds += Math.round(audioSeconds);
  if (engine === 'groq') d.groq += 1; else d.local += 1;
  u.days[key] = d;
  // keep the last 90 days only
  const keys = Object.keys(u.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 90))) delete u.days[k];
  writeJson(usagePath(), u);
}
function saveLimits(kind, headers) {
  const u = getUsage();
  u.limits[kind] = { ...headers, at: new Date().toISOString() };
  writeJson(usagePath(), u);
}

module.exports = {
  getSettings, saveSettings, hasApiKey,
  getSharing, saveSharing,
  getHistory, addHistory, clearHistory,
  getUsage, recordUsage, saveLimits, dayKey
};
