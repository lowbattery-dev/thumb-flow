<p align="center">
  <img src="https://thumb-flow.vercel.app/media/hero.gif" width="100%" alt="Thumb Flow. Hold, speak, release: spoken words with a self-correction become the clean sentence 'Let's meet at 4pm.'">
</p>

<h3 align="center">Hold two keys, say it, let go. Clean text lands in whatever app you were typing in.</h3>

<p align="center">
  Free and open source (MIT) voice dictation that runs on your own Groq API key. No Thumb Flow account, no subscription.
</p>

<p align="center">
  <a href="https://github.com/lowbattery-dev/thumb-flow/releases/latest"><img src="https://img.shields.io/badge/DOWNLOAD_FOR_WINDOWS-6D5EF2?style=for-the-badge" alt="Download for Windows"></a>
  &nbsp;
  <a href="https://thumb-flow.vercel.app"><img src="https://img.shields.io/badge/VISIT_THE_WEBSITE-3A3550?style=for-the-badge" alt="Visit the website"></a>
</p>

<br>

## The whole loop

<img src="https://thumb-flow.vercel.app/media/demo.gif" width="100%" alt="Illustration: Ctrl and Win are held, the pill opens with a red dot and live white bars, the keys are released, the pill shows transcribing then pasted, and clean text appears in a text editor.">

<p align="center"><sub>An illustration of the app, with the pill shown larger than life.</sub></p>

## How it works

**1. Hold `Ctrl` + `Win`** in any app. The small pill at the bottom center of your screen opens, shows a red dot and live bars, and the microphone switches on. Prefer the mouse? Click the pill to start and click it again to stop.

**2. Speak the way you normally do.** Stumble, say "um", change your mind halfway. A single dictation can run for up to five minutes.

**3. Release.** The microphone closes, your words are transcribed and cleaned, and the text is pasted where your cursor is. Your previous clipboard is put back afterwards.

### What the cleanup does, and what it leaves alone

<img src="https://thumb-flow.vercel.app/media/cleanup.gif" width="100%" alt="The words um and uh are struck out, then '3:30, scratch that' is struck out, leaving 'Let's meet at 4pm, and I'll bring the deck.'">

The cleanup pass removes filler sounds, applies corrections you speak ("scratch that", "no wait", "sorry, I meant"), fixes punctuation and capitals, and expands your snippets. It is instructed never to summarize, reword, reorder, or answer what you dictate. If its output drifts too far from what you actually said, it is thrown away and you get your own words with only basic cleanup.

### Under the hood

<img src="https://thumb-flow.vercel.app/media/pipeline.gif" width="100%" alt="Pipeline: microphone, then Whisper large-v3 on Groq, then LLM cleanup on Groq, then paste. If Groq transcription fails, an optional on-device path runs whisper.cpp and basic cleanup instead.">

## Quick start

**1. Install.**

- **Windows:** run [Thumb-Flow-Setup.exe](https://github.com/lowbattery-dev/thumb-flow/releases/latest/download/Thumb-Flow-Setup.exe). It is not code-signed, so SmartScreen may warn you: choose **More info**, then **Run anyway**.
- **Mac and Linux (experimental):** one command builds and installs it from source. Needs git and Node.js 20 or newer. Not yet tested on real machines, so please [report what breaks](https://github.com/lowbattery-dev/thumb-flow/issues).

```bash
# Mac
git clone https://github.com/lowbattery-dev/thumb-flow.git && cd thumb-flow && ./scripts/install-mac.sh

# Linux
git clone https://github.com/lowbattery-dev/thumb-flow.git && cd thumb-flow && ./scripts/install-linux.sh
```

**2. Get a free Groq API key.** Sign in at [console.groq.com/keys](https://console.groq.com/keys), choose **Create API Key**, and copy it (it starts with `gsk_`). The free tier needs no credit card.

**3. Paste it in.** Thumb Flow opens its settings on first launch. Paste the key, press **Test key**, then **Save**. Click into any text field, hold `Ctrl` + `Win`, and talk.

## Features

| Feature | What you get |
|---|---|
| **Push to talk, anywhere** | A global hotkey, or a click on the pill. |
| **Self-corrections** | Change your mind mid-sentence and only the final version is typed. |
| **Snippets** | Say a trigger phrase such as "intro myself" and your saved text is inserted. |
| **Writing tone** | Formal, casual or very casual. Changes punctuation and capitals, not words. |
| **Languages** | Auto-detect, or pick one of 18 in Settings. |
| **Offline fallback** | Optional one-click install (about 600 MB, Windows) that transcribes on your PC when Groq cannot. |
| **Dashboard** | Words today and all time, estimated typing time saved, a 7-day chart and your Groq usage. |
| **History** | Your last 500 dictations, stored on your computer. Click one to copy it. |
| **Microphone picker** | Choose a mic, test its level, and get notified when a new one is plugged in. |
| **Stays out of the way** | Lives in the tray, fades out under fullscreen video and games, can start with Windows. |

<!-- PRIVACY:START -->
## Privacy

**Your words never reach the developer.** There are no accounts, and nothing is sent to the developer unless you say yes.

On first launch, Thumb Flow asks whether it may count you as a user. The code is in [sharing.js](src/main/sharing.js) and [api](thumbflow-site/api).

| If you | The developer receives |
|---|---|
| Say no, or do not answer | Nothing. |
| Say yes | At most one message a day while the app runs: a random ID, the app version and your system (for example Windows 11). The server adds your country, worked out from your connection. The app's database does not store your IP address. |
| Sign up for news in Settings (optional) | The name and email you type in. They are not linked to the random ID. |

You can change either one in **Settings** at any time. Turning counting off deletes your record from the server, and **Remove me** deletes your name and email. The day totals that remain cannot be traced back to you. The server runs on Vercel and the database on Upstash, who process this data for the developer; like any web host, Vercel sees your IP address when a message arrives.

What dictation sends, and where it goes:

| Data | Sent to | When |
|---|---|---|
| Your recording | Groq, using your key | After each dictation, to be transcribed. |
| The transcript, plus your saved snippets | Groq, using your key | For the AI cleanup step. Turn "AI cleanup" off to skip it. |
| Your API key | Groq | To authenticate those requests. |
| A download request | GitHub and Hugging Face | Only if you install the offline model. |

Groq handles that data under [its own terms and privacy policy](https://groq.com/privacy-policy/).

What stays on your computer, in `%APPDATA%\Thumb Flow`: your settings and API key, dictation history, usage counts, your answer about being counted and a small diagnostic log. These are ordinary unencrypted files, and uninstalling the app leaves them in place. Delete the folder to remove everything.

The microphone is opened only while you are dictating, or for a few seconds when you press **Test mic**.
<!-- PRIVACY:END -->

## Platforms

| Platform | Status | Hotkey | Notes |
|---|---|---|---|
| Windows 10 and 11 | **Supported** | `Ctrl` + `Win` | The primary, tested platform. |
| macOS | Experimental | `Cmd` + `Control` | Apple chip and Intel, built from source. Needs Microphone and Accessibility permission. After an update macOS may ask for Accessibility again. No offline fallback. |
| Linux (X11) | Experimental | `Ctrl` + `Super` | Pastes with `xdotool`. No offline fallback. |
| Linux (Wayland) | Limited | None | Wayland blocks global hotkeys: click the pill to dictate. Pasting needs `wtype` and a desktop that supports it (GNOME does not); otherwise the text is left on your clipboard. |

## Build from source

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/lowbattery-dev/thumb-flow.git
cd thumb-flow
npm install
npm start               # run the app
npm run dist            # build the Windows installer into dist/
npm run dist:mac        # on macOS
npm run dist:linux      # on Linux
```

The animations in this README are generated from code. With `ffmpeg` installed, `node scripts/media/build.mjs` renders them again.

## Troubleshooting

| What you see | What to do |
|---|---|
| "Add your Groq API key to start dictating" | Paste your key in Settings and press **Save**. |
| "No audio from mic" | Pick the right microphone in Settings and use **Test mic**. Check that Windows allows apps to use the microphone. |
| "pasted (no AI cleanup)" | The cleanup request failed, often a rate limit. You still got your words. |
| A rate limit message | Groq's free tier has per-minute and daily limits. See [your limits](https://console.groq.com/settings/limits), or install the offline fallback. |
| Nothing is pasted into one particular app | Windows blocks pasting into apps running as administrator. Your text is still in **History**. Some terminals also use a different paste shortcut than `Ctrl` + `V`. |
| The pill is not visible | It sits at the bottom center of the primary display and hides during fullscreen apps. If it is still missing, quit from the tray icon and launch Thumb Flow again. |
| A very short press does nothing | Recordings under a quarter of a second are ignored on purpose. |

Still stuck? [Open an issue](https://github.com/lowbattery-dev/thumb-flow/issues). Remove anything private before attaching a log.

## License

MIT. Copyright (c) 2026 Rezwan Kabir.

<p align="center"><a href="https://thumb-flow.vercel.app">Website</a> &nbsp;·&nbsp; <a href="https://github.com/lowbattery-dev/thumb-flow/releases/latest">Download</a></p>
