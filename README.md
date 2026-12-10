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

## Local Files — v0.2.0

Yes, now you can give Muse access to files on your PC — with one honest limit.

Muse runs in Meta's cloud, so no wrapper can give that cloud VM direct, silent access to your whole PC. The official Mac app does that through Meta's own paired-device protocol, which can't be replicated here. What v0.2.0 does instead:

1. **File > Local Files…** (or Ctrl+Shift+L) opens the Local Files window.
2. Click **Share files…** or **Share a folder…** and pick in the Windows picker. Sharing a file shares only that file, not the folder it is in; sharing a folder shares that folder and everything inside it.
3. Browse, preview text files, then click **Send to Muse** — it copies the file's text to the clipboard and focuses the chat, then you paste with Ctrl+V. For images, PDFs and other files, drag the file into the Muse chat yourself.
4. Revoke anytime in the same window. Grants are kept in memory only — never written to disk — and are forgotten when you quit Muse from the tray (closing the window only hides it). Since v0.2.1, the `allowed-folders.json` file v0.2.0 left in the app's user data is deleted at startup.

Security model (`local-files.js`, `preload-local-files.js`, `main.js`):
- Only the app's own Local Files window can use Local Files. The muse.ai windows (main window, Quick Chat and their popups) load `preload.js`, which has no file functions, and the main process refuses Local Files requests from any window but the Local Files window.
- Every path is resolved to its real location (symlinks and junctions followed) and must be a shared file or sit inside a shared folder — anything else is blocked.
- Text reads are capped at 1 MB; binary files are never read as text.
- No network server, no background watcher, no auto-sync, no upload on its own. A file reaches Muse only when you explicitly send or drag it.

## What it still can't do

- No silent whole-PC access for the cloud Muse, and no push notifications when the app is fully quit — same as the Mac app, it notifies only while running.

## Download

Go to **Releases** on GitHub and download `Muse-Setup-0.2.0-x64.exe` (Windows 10/11, x64). Run it, sign in at muse.ai, done.

Note: the workflow file must live at `.github/workflows/build-windows.yml` for Actions to run — if you uploaded it to the repo root by hand, move it there in the GitHub web UI.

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
npm test           # Local Files access-rule tests
npm run dist:win   # build Muse-Setup-<version>-x64.exe into dist/
```

Releases are also built automatically by GitHub Actions on every version tag — see `.github/workflows/build-windows.yml`.

## Contribute

PRs welcome. Keep it small and boring: this is a wrapper, not a second Muse.

- `main.js` — window, tray, global shortcut, navigation guard, Local Files window
- `local-files.js` — main-process file access: allowed roots, list/read/save, all checks in one place
- `local-files.html` / `local-files-renderer.js` — the Local Files window UI
- `preload.js` — the bridge for the muse.ai windows (`window.museApp`: window actions only, no file access, no Node APIs)
- `preload-local-files.js` — the Local Files bridge, loaded only by the Local Files window
- `test/` — Node tests for the Local Files access rules (`npm test`)
- `quick.html` — quick-chat placeholder
- `assets/` — icons (generated by `scripts/generate-icon.py`, not stored in git)

Please don't add credential handling, token storage, or unofficial API calls. If a feature needs Muse to change, it belongs in a feature request to Meta, not here.

## License

MIT — see [LICENSE](LICENSE).
