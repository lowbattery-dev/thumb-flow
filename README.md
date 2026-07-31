# Thumb Flow

Wispr Flow-style voice dictation for Windows, running on your own machine with your own (free) API key.

**Hold `Ctrl + Win` anywhere → speak → release → clean text is pasted into whatever app has focus.**

A status bubble appears at the bottom-center of the screen while you talk (live waveform), then shows
transcribing / pasted states — same interaction model as Wispr Flow.

## How it works

Same two-stage pipeline Wispr Flow uses in their cloud:

1. **Transcription** — audio is sent to Groq's free API running `whisper-large-v3-turbo`
   (the same model class Wispr Flow builds on). If you're offline, it automatically falls
   back to a local whisper.cpp model.
2. **AI cleanup** — a fast LLM (also free on Groq) applies your mid-sentence corrections
   ("...at 3:30, actually scratch that, 4pm" → "at 4pm"), removes filler words, fixes
   punctuation, applies your chosen tone, and expands your snippets.

## Features

- Hold-to-talk global hotkey (`Ctrl + Win`), works over any app
- Bottom-center overlay bubble with live waveform
- Self-correction handling ("no wait", "scratch that", "sorry I meant")
- Filler-word removal (um, uh, ...)
- **Snippets**: say "intro myself" → your saved intro text (with links) is inserted
- **Dictionary**: custom names/words fed to the speech model as vocabulary hints
- **History**: every dictation saved locally, click to copy
- **Tones**: formal / casual / very casual
- Offline fallback (whisper.cpp) when there's no internet
- Everything stored locally; audio goes only to Groq (or nowhere, in offline mode)

## Bring your own key (BYOK)

Thumb Flow ships with **no key inside**. Every user — you or a teammate you share the
installer with — must create their own free Groq API key at https://console.groq.com/keys
(no credit card) and paste it into **Settings → Your Groq API key → Save**.
Until a key is added, dictation is locked: the bubble says "Add your Groq API key"
and the dashboard opens with setup instructions. The key never leaves the user's computer.

## Install (recommended)

Share or run `dist/Thumb Flow Setup 1.0.0.exe` — a normal per-user Windows installer.
After installing, **Thumb Flow appears in the Start menu search** like any other app,
with a desktop shortcut too. In Settings you can enable "Launch when Windows starts".

To rebuild the installer after code changes: `npm run dist`.

## Dashboard

The main window (tray icon → Dashboard & Settings, or launch Thumb Flow again from Start)
shows, per user key: words and dictations today / all time, estimated typing time saved,
today's usage against the Groq free-tier limits (2,000 transcriptions and 480 audio
minutes per day) with live remaining-quota numbers reported by Groq itself, a 7-day
words chart, and recent transcriptions.

## Run from source (dev)

1. `npm install`
2. `npm start` — paste your Groq key in Settings, Save
3. Optional offline fallback (~600 MB): `npm run setup-local`, or use the
   "Install offline model" button in Settings (works in the installed app too)

Then focus any text field, hold `Ctrl + Win`, talk, release.

## Notes

- The tray icon (purple mic) has Settings and Quit.
- Short taps (<0.25s of audio) are ignored so accidental hotkey presses don't fire.
- Your clipboard is preserved: text is pasted via a clipboard swap and your previous
  clipboard content is restored ~1.5s later.
- Offline mode on this machine (i5-8250U) takes a few seconds per utterance with the
  `small` model and skips the LLM cleanup (basic filler removal only).
