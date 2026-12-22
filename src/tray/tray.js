const $ = (id) => document.getElementById(id);
const items = [...document.querySelectorAll('button')];

async function fill() {
  const { version, hotkeyLabel, hasKey, wordsToday } = await window.thumbflow.trayInfo();
  $('version').textContent = 'v' + version;
  $('status').classList.toggle('off', !hasKey);
  $('status').textContent = hasKey ? `Ready. Hold ${hotkeyLabel.replace('+', ' + ')}` : 'Add your Groq key to start';
  $('words').textContent = wordsToday ? `${wordsToday.toLocaleString()} words today` : '';
  $('key').style.display = hasKey ? 'none' : '';
  window.thumbflow.trayReady(document.getElementById('panel').offsetHeight + 24);
}

for (const b of items) {
  b.addEventListener('mousemove', () => b.focus());
  b.addEventListener('mouseleave', () => b.blur());
  b.addEventListener('click', () => window.thumbflow.trayAction(b.dataset.do));
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.thumbflow.trayAction('close');
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const shown = items.filter(b => b.style.display !== 'none');
  const at = shown.indexOf(document.activeElement);
  const next = e.key === 'ArrowDown' ? at + 1 : (at < 0 ? shown.length : at) - 1;
  shown[(next + shown.length) % shown.length].focus();
});
fill();
