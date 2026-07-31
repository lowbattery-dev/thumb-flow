// Whisper wants ISO-639-1 codes ("en"), but people naturally type "English".
// Normalize either form; anything unrecognized falls back to auto-detect.
const NAME_TO_CODE = {
  english: 'en', spanish: 'es', french: 'fr', german: 'de', italian: 'it',
  portuguese: 'pt', dutch: 'nl', russian: 'ru', ukrainian: 'uk', polish: 'pl',
  turkish: 'tr', arabic: 'ar', hebrew: 'he', farsi: 'fa', persian: 'fa',
  urdu: 'ur', hindi: 'hi', bengali: 'bn', tamil: 'ta', telugu: 'te',
  chinese: 'zh', mandarin: 'zh', japanese: 'ja', korean: 'ko', vietnamese: 'vi',
  thai: 'th', indonesian: 'id', malay: 'ms', swahili: 'sw', greek: 'el',
  swedish: 'sv', norwegian: 'no', danish: 'da', finnish: 'fi', czech: 'cs',
  romanian: 'ro', hungarian: 'hu', bulgarian: 'bg', serbian: 'sr', croatian: 'hr'
};

function normalizeLanguage(input) {
  if (!input) return '';
  const v = String(input).trim().toLowerCase();
  if (/^[a-z]{2,3}$/.test(v)) return v; // already a code
  return NAME_TO_CODE[v] || ''; // unknown name -> auto-detect
}

module.exports = { normalizeLanguage };
