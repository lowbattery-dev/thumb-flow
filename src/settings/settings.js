const kf = window.thumbflow;
let settings = null;

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString();

// tabs
function showTab(name) {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('main section').forEach(s => s.classList.toggle('active', s.id === 'tab-' + name));
  if (name === 'history') renderHistory();
  if (name === 'dashboard') renderDashboard();
  // mic is opened ONLY via the explicit Test mic button, never automatically
  if (name === 'general') listMics(); else stopMeter();
}
document.querySelectorAll('nav button').forEach(btn =>
  btn.addEventListener('click', () => showTab(btn.dataset.tab)));

// external links
document.querySelectorAll('a.link[data-url]').forEach(a =>
  a.addEventListener('click', (e) => { e.preventDefault(); kf.openExternal(a.dataset.url); }));
$('bannerToSettings').addEventListener('click', (e) => { e.preventDefault(); showTab('general'); });

async function load() {
  settings = await kf.getSettings();
  try {
    const info = await kf.getAppInfo();
    $('appVersion').textContent = 'v' + info.version;
    if (info.platform !== 'win32') $('offlineRow').style.display = 'none'; // Windows-only engine
    if (info.hotkeyLabel) $('hotkeyLabel').textContent = info.hotkeyLabel.replace(/\+/g, ' + ');
  } catch { /* header keeps defaults */ }
  $('apiKey').value = settings.groqApiKey || '';
  $('tone').value = settings.tone || 'casual';
  // stored value may be an old free-text entry ("English"); fall back to auto-detect
  const langSel = $('language');
  langSel.value = settings.language || '';
  if (langSel.value !== (settings.language || '')) langSel.value = '';
  $('cleanupEnabled').checked = settings.cleanupEnabled !== false;
  $('localFallbackEnabled').checked = settings.localFallbackEnabled !== false;
  $('launchAtStartup').checked = Boolean(settings.launchAtStartup);
  $('keyBanner').classList.toggle('show', !settings.groqApiKey);
  refreshLocalPill();
  renderSharing(await kf.sharingStatus());
  renderSnippets();
  renderDashboard();
  listMics();
  const wanted = location.hash.slice(1);
  if (!settings.groqApiKey) showTab('general');
  else if (wanted) openTab(wanted);
}
// the tray says "settings"; the tab is called "general"
const openTab = (name) => showTab(name === 'settings' ? 'general' : name);
kf.onMessage((msg) => { if (msg.tab) openTab(msg.tab); });

async function refreshLocalPill() {
  const localOk = await kf.localStatus();
  $('localPill').className = 'pill ' + (localOk ? 'ok' : 'no');
  $('localPill').textContent = localOk ? 'installed' : 'not installed';
  $('installLocal').style.display = localOk ? 'none' : '';
}

async function persist(patch) {
  settings = await kf.saveSettings(patch);
  $('keyBanner').classList.toggle('show', !settings.groqApiKey);
  const s = $('saved');
  s.classList.add('show');
  setTimeout(() => s.classList.remove('show'), 1200);
}

$('save').addEventListener('click', () => persist({
  groqApiKey: $('apiKey').value.trim(),
  micDeviceId: $('micDevice').value,
  tone: $('tone').value,
  language: $('language').value.trim(),
  cleanupEnabled: $('cleanupEnabled').checked,
  localFallbackEnabled: $('localFallbackEnabled').checked,
  launchAtStartup: $('launchAtStartup').checked
}));

// --- being counted, and the optional sign-up (both apply at once, without Save) ---
function renderSharing(s) {
  $('askBanner').classList.toggle('show', !s.choice);
  $('countMe').checked = s.choice === 'yes';
  $('sentNow').textContent = s.sent ? 'Sent once a day: ' + JSON.stringify(s.sent) : 'Nothing is being sent.';
  $('signForm').style.display = s.email ? 'none' : '';
  $('signedUp').style.display = s.email ? '' : 'none';
  $('signedEmail').textContent = s.email;
}
const choose = async (yes) => renderSharing(await kf.sharingChoose(yes));
$('askYes').addEventListener('click', () => choose(true));
$('askNo').addEventListener('click', () => choose(false));
$('countMe').addEventListener('change', () => choose($('countMe').checked));

async function signAction(button, run) {
  button.disabled = true;
  $('signStatus').textContent = '';
  const res = await run();
  button.disabled = false;
  if (!res.ok) $('signStatus').textContent = res.reason;
  renderSharing(await kf.sharingStatus());
}
$('signUp').addEventListener('click', () => signAction($('signUp'), () =>
  kf.signUp({ name: $('signName').value, email: $('signEmail').value })));
$('signRemove').addEventListener('click', () => signAction($('signRemove'), () => kf.removeSignUp()));

$('testKey').addEventListener('click', async () => {
  const st = $('keyStatus');
  st.className = '';
  st.textContent = 'checking…';
  const res = await kf.testKey($('apiKey').value.trim());
  st.className = res.ok ? 'ok' : 'bad';
  st.textContent = res.ok ? 'key works ✓' : res.reason;
});

$('installLocal').addEventListener('click', async () => {
  $('installLocal').disabled = true;
  const res = await kf.installLocal();
  $('installLocal').disabled = false;
  if (res.ok) refreshLocalPill();
});
kf.onLocalProgress((msg) => { $('localProgress').textContent = msg; });

// --- dashboard ---
// Fallbacks until Groq reports this key's real limits with the first dictation
// (Groq free tier, December 2026).
const FREE_REQ_PER_DAY = 100;
const FREE_AUDIO_SEC_PER_DAY = 7200;

// same local-day key the main process writes
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function setMeter(fillEl, labelEl, used, max, labelText) {
  const pct = Math.min(100, (used / max) * 100);
  fillEl.style.width = pct + '%';
  fillEl.className = 'fill' + (pct >= 100 ? ' full' : pct >= 80 ? ' warn' : '');
  labelEl.textContent = labelText;
}

async function renderDashboard() {
  const usage = await kf.getUsage();
  const history = await kf.getHistory();
  const todayKey = dayKey(new Date());
  const today = usage.days[todayKey] || { dictations: 0, words: 0, audioSeconds: 0, groq: 0, local: 0 };

  let allWords = 0;
  if (usage.total) allWords = usage.total.words;
  else for (const d of Object.values(usage.days)) allWords += d.words;

  $('stWordsToday').textContent = fmt(today.words);
  $('stDictToday').textContent = fmt(today.dictations);
  $('stWordsAll').textContent = fmt(allWords);
  // speaking ~150 wpm vs typing ~40 wpm
  const savedMin = Math.max(0, Math.round(allWords / 40 - allWords / 150));
  $('stTimeSaved').textContent = savedMin >= 60 ? (savedMin / 60).toFixed(1) + ' h' : savedMin + ' min';

  const lim = usage.limits && usage.limits.audio;
  const reqPerDay = Number(lim && lim['x-ratelimit-limit-requests']) || FREE_REQ_PER_DAY;
  setMeter($('mReqFill'), $('mReqLabel'), today.groq, reqPerDay,
    `${fmt(today.groq)} / ${fmt(reqPerDay)} per day, per model`);
  setMeter($('mAudFill'), $('mAudLabel'), today.audioSeconds, FREE_AUDIO_SEC_PER_DAY,
    `${(today.audioSeconds / 60).toFixed(1)} / ${FREE_AUDIO_SEC_PER_DAY / 60} min per day, per model`);

  // live remaining numbers from Groq's own rate-limit headers
  if (lim) {
    const parts = [];
    if (lim['x-ratelimit-remaining-requests']) parts.push(`${fmt(Number(lim['x-ratelimit-remaining-requests']))} requests left`);
    const remSec = lim['x-ratelimit-remaining-audio-seconds'] || lim['x-ratelimit-remaining-seconds'];
    if (remSec) parts.push(`${Math.round(Number(remSec) / 60)} audio minutes left this hour`);
    if (parts.length) {
      $('liveLimits').textContent = `Groq reports: ${parts.join(' · ')} (as of ${new Date(lim.at).toLocaleTimeString()})`;
    }
  }

  // 7-day chart
  const chart = $('chart');
  chart.innerHTML = '';
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = dayKey(d);
    days.push({ label: d.toLocaleDateString(undefined, { weekday: 'short' }), words: (usage.days[key] || {}).words || 0 });
  }
  const maxWords = Math.max(1, ...days.map(d => d.words));
  for (const d of days) {
    const col = document.createElement('div'); col.className = 'col';
    const bar = document.createElement('div'); bar.className = 'colbar';
    bar.style.height = Math.max(2, Math.round(d.words / maxWords * 70)) + 'px';
    bar.title = fmt(d.words) + ' words';
    const lab = document.createElement('div'); lab.className = 'collab'; lab.textContent = d.label;
    col.append(bar, lab);
    chart.appendChild(col);
  }

  // recent transcriptions
  const recent = $('recentList');
  recent.innerHTML = '';
  if (!history.length) {
    recent.innerHTML = '<div class="hint">Nothing yet. Hold Ctrl+Win and speak.</div>';
  } else {
    for (const it of history.slice(0, 5)) {
      const div = document.createElement('div');
      div.className = 'recent';
      const meta = document.createElement('div'); meta.className = 'meta';
      const words = it.text.split(/\s+/).filter(Boolean).length;
      meta.textContent = `${new Date(it.at).toLocaleString()} · ${words} words · ${it.engine === 'groq' ? 'cloud' : 'offline'}`;
      const text = document.createElement('div'); text.className = 'text';
      text.textContent = it.text.length > 220 ? it.text.slice(0, 220) + '…' : it.text;
      div.append(meta, text);
      recent.appendChild(div);
    }
  }
}
// refresh dashboard while it's visible so a dictation shows up right away
setInterval(() => {
  if (document.getElementById('tab-dashboard').classList.contains('active')) renderDashboard();
}, 5000);

// --- snippets ---
function renderSnippets() {
  const tbody = $('snippetRows');
  tbody.innerHTML = '';
  (settings.snippets || []).forEach((s, i) => {
    const tr = document.createElement('tr');
    const t1 = document.createElement('td'); t1.textContent = s.trigger;
    const t2 = document.createElement('td'); t2.textContent = s.expansion;
    const t3 = document.createElement('td');
    const del = document.createElement('button'); del.textContent = 'remove';
    del.addEventListener('click', async () => {
      const next = settings.snippets.slice(); next.splice(i, 1);
      await persist({ snippets: next }); renderSnippets();
    });
    t3.appendChild(del);
    tr.append(t1, t2, t3);
    tbody.appendChild(tr);
  });
}
$('addSnippet').addEventListener('click', async () => {
  const trigger = $('snipTrigger').value.trim();
  const expansion = $('snipExpansion').value.trim();
  if (!trigger || !expansion) return;
  await persist({ snippets: [...(settings.snippets || []), { trigger, expansion }] });
  $('snipTrigger').value = ''; $('snipExpansion').value = '';
  renderSnippets();
});

// --- microphone picker + live level meter ---
let micStream = null, micCtx = null, micRaf = 0;

async function listMics() {
  const sel = $('micDevice');
  // keep whatever the user last chose in this window, falling back to the saved setting
  const keep = sel.dataset.chosen !== undefined ? sel.dataset.chosen : (settings.micDeviceId || '');
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
  sel.innerHTML = '<option value="">System default</option>';
  for (const d of devices) {
    if (!d.deviceId || d.deviceId === 'default' || d.deviceId === 'communications') continue;
    const opt = document.createElement('option');
    opt.value = d.deviceId;
    opt.textContent = d.label || 'Microphone';
    sel.appendChild(opt);
  }
  sel.value = keep;
  if (sel.value !== keep) sel.value = '';
}

let meterTimer = 0;
async function startMeter() {
  stopMeter();
  // auto-release the mic after 10s — the meter must never hold it open
  meterTimer = setTimeout(stopMeter, 10000);
  const btn = document.getElementById('testMic');
  if (btn) btn.textContent = 'Testing… speak now';
  try {
    const id = $('micDevice').value;
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: id ? { deviceId: { exact: id } } : true
    });
    micCtx = new AudioContext();
    const src = micCtx.createMediaStreamSource(micStream);
    const an = micCtx.createAnalyser();
    an.fftSize = 256;
    src.connect(an);
    const data = new Uint8Array(an.frequencyBinCount);
    const tick = () => {
      an.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;
      $('micLevel').style.width = Math.min(100, avg * 1.5) + '%';
      micRaf = requestAnimationFrame(tick);
    };
    tick();
    listMics(); // labels become available once permission is active
  } catch {
    stopMeter();
  }
}

function stopMeter() {
  clearTimeout(meterTimer);
  cancelAnimationFrame(micRaf);
  try { if (micStream) micStream.getTracks().forEach(t => t.stop()); } catch {}
  try { if (micCtx) micCtx.close(); } catch {}
  micStream = null; micCtx = null;
  const lvl = document.getElementById('micLevel');
  if (lvl) lvl.style.width = '0%';
  const btn = document.getElementById('testMic');
  if (btn) btn.textContent = 'Test mic';
}

$('micDevice').addEventListener('change', async () => {
  const sel = $('micDevice');
  sel.dataset.chosen = sel.value;
  await persist({ micDeviceId: sel.value }); // saved immediately — no Save click needed
  startMeter(); // brief test so the user sees the new device respond; auto-stops in 10s
});
$('testMic').addEventListener('click', () => { if (micStream) stopMeter(); else startMeter(); });
$('refreshMics').addEventListener('click', () => listMics());
// plugged-in / removed devices show up in the dropdown automatically
navigator.mediaDevices.addEventListener('devicechange', () => listMics());
window.addEventListener('beforeunload', stopMeter);

// --- history ---
async function renderHistory() {
  const items = await kf.getHistory();
  const list = $('historyList');
  list.innerHTML = '';
  if (!items.length) {
    list.innerHTML = '<div class="hint">No dictations yet. Hold Ctrl+Win and speak.</div>';
    return;
  }
  for (const it of items) {
    const div = document.createElement('div');
    div.className = 'history-item';
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `${new Date(it.at).toLocaleString()} · ${it.engine === 'groq' ? 'cloud' : 'offline'} · click to copy`;
    const text = document.createElement('div');
    text.className = 'text';
    text.textContent = it.text;
    div.append(meta, text);
    div.addEventListener('click', () => navigator.clipboard.writeText(it.text));
    list.appendChild(div);
  }
}
$('clearHistory').addEventListener('click', async () => {
  await kf.clearHistory();
  renderHistory();
});

load();
