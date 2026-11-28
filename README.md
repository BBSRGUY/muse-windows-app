# Muse for Windows

Unofficial open-source Windows desktop app for **Muse** — Meta's personal AI agent.

Muse is officially available on iOS, Android, Mac, and the web at [muse.ai](https://muse.ai). Microsoft announced on 7 October 2026 that a native Windows app is coming, with no release date yet. This project fills the gap until then: it wraps muse.ai in a native Windows window, with the desktop conveniences the Mac app already has.

> **Unofficial.** Not affiliated with, endorsed by, or sponsored by Meta. Muse itself runs in Meta's cloud — this app does not re-implement Muse, store your credentials, or talk to any private API. It only gives the web app a desktop home. Sign in with your own Meta account in the app, exactly as you would at muse.ai.

## What you get

- **Native window** for muse.ai — pinned to the taskbar, remembers its size/position
- **Quick Chat** — press **Alt+Space** anywhere to toggle a small always-on-top chat window (the Windows equivalent of the Mac app's Option-Space)
- **System tray** — closing the window hides Muse to the tray instead of quitting; right-click for Open / Quick Chat / Run at startup / Quit
- **Single instance** — launching again just focuses the window you already have
- **Safe links** — Muse / Meta pages stay in the app, everything else opens in your default browser
- **No data collection** — no telemetry, no account, no server. Window size is the only thing saved, locally on your PC.

## What it can't do (yet)

- No local file access like the Mac app's File system access — Muse runs in the cloud, not on your PC, so the wrapper can't grant it local files. The official native Windows app is expected to close this gap.
- No push notifications when the app is fully quit — same as the Mac app, it notifies only while running.

## Download

Go to **Releases** on GitHub and download `Muse-Setup-0.1.0-x64.exe` (Windows 10/11, x64). Run it, sign in at muse.ai, done.

Don't download a "Muse for Windows" installer from any other site — there is no official download yet, and fakes are the likeliest scam of this announcement cycle.

## Build from source

Requires Node.js 22+.

```powershell
git clone https://github.com/BBSRguy/muse-windows-app.git
cd muse-windows-app
pip install pillow
npm run icons      # generate assets/icon.png / icon.ico (not stored in git)
npm install
npm start          # run it
npm run dist:win   # build Muse-Setup-0.1.0-x64.exe into dist/
```

Releases are also built automatically by GitHub Actions on every version tag — see `.github/workflows/build-windows.yml`.

## Contribute

PRs welcome. Keep it small and boring: this is a wrapper, not a second Muse.

- `main.js` — window, tray, global shortcut, navigation guard
- `preload.js` — the only bridge to the page (`window.museApp`, two safe actions, no Node APIs exposed)
- `quick.html` — quick-chat placeholder
- `assets/` — icons

Please don't add credential handling, token storage, or unofficial API calls. If a feature needs Muse to change, it belongs in a feature request to Meta, not here.

## License

MIT — see [LICENSE](LICENSE).
