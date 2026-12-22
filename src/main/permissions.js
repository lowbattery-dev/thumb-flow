// macOS only: dictation needs the microphone, plus Accessibility to see the
// hotkey and to press Cmd+V. Neither is granted by default, and without them the
// app would simply look dead, so ask on launch and pick the grant up live.
const { systemPreferences } = require('electron');
const { debugLog } = require('./log');

function whenAccessible(ready) {
  if (process.platform !== 'darwin') { ready(); return; }
  systemPreferences.askForMediaAccess('microphone')
    .then((ok) => { if (!ok) debugLog('macOS: microphone access denied'); })
    .catch(() => {});
  // true = show the system prompt that links to the right settings page
  if (systemPreferences.isTrustedAccessibilityClient(true)) { ready(); return; }
  debugLog('macOS: waiting for Accessibility permission');
  const timer = setInterval(() => {
    if (!systemPreferences.isTrustedAccessibilityClient(false)) return;
    clearInterval(timer);
    ready();
  }, 2000);
}

module.exports = { whenAccessible };
