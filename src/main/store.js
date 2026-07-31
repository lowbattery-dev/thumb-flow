// Simple JSON persistence for settings, dictation history, and usage stats.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const dir = () => app.getPath('userData');
const settingsPath = () => path.join(dir(), 'settings.json');
const historyPath = () => path.join(dir(), 'history.json');
const usagePath = () => path.join(dir(), 'usage.json');

const DEFAULTS = {
  groqApiKey: '',
  llmModel: 'llama-3.3-70b-versatile',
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

function readJson(p, fallback) {
  // strip a UTF-8 BOM if present — files edited by external tools may carry one,
  // and JSON.parse throws on it (which would silently wipe the user's settings)
  try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch { return fallback; }
}
function writeJson(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
}

function getSettings() {
  return { ...DEFAULTS, ...readJson(settingsPath(), {}) };
}
function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  writeJson(settingsPath(), next);
  return next;
}
function hasApiKey() {
  return Boolean(getSettings().groqApiKey);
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
function getUsage() {
  return readJson(usagePath(), { days: {}, limits: {} });
}
function recordUsage({ words, audioSeconds, engine }) {
  const u = getUsage();
  const key = new Date().toISOString().slice(0, 10);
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
  getHistory, addHistory, clearHistory,
  getUsage, recordUsage, saveLimits
};
