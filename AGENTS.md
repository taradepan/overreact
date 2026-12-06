# Instructions for coding agents

Overreact is a Chrome extension (Manifest V3). In Google Meet, a held gesture triggers a meme effect
that is drawn into the camera video the user sends. Read "How it works" and "Project layout" in
[README.md](README.md) before changing code, and [CONTRIBUTING.md](CONTRIBUTING.md) before adding a meme.

## Commands

```sh
bun install
bun run test                                          # unit tests (node:test), no browser, under a second. Not `bun test`: that is Bun's own runner
bun run dev                                           # serves the project; demo page at http://127.0.0.1:5173/demo/ (needs Python 3)
bun run build                                         # builds dist/extension for "Load unpacked"
bun run zip                                           # builds, then writes dist/extension.zip for the store
node test/e2e-extension.mjs <photos-dir> <work-dir>   # the extension on a stand-in Meet page
node test/e2e.mjs <photos-dir> <screenshots-dir>      # the demo page
node test/storyboard.mjs <pack id> <photo> <out.png> [times in ms] [mirror]   # snapshots of one effect, with its draw time
node scripts/replay.mjs <recording.json> [pack id ...]                        # replays recorded points through the matching code
```

The two browser checks need Google Chrome or Chromium, `ffmpeg`, and photos that are not in the
repository (the `src` fields in `test/fixtures/landmarks.json` name them). Each starts a real browser
and takes minutes: run one at a time. They cannot sign in to Google, so a change to the camera path
also needs a try in a real Meet call.

## Where things are

- `extension/hook.js`: runs in the Meet page (`"world": "MAIN"`). Wraps `getUserMedia` and carries the camera.
- `extension/bridge.js`: content script. Adds the hidden engine frame to the page.
- `extension/engine.js`: runs in that frame, on the extension's origin. Tracking, choice of effect, drawing.
- `extension/popup.html`, `popup.js`: switches, search, preview, status line.
- `src/`: shared modules; all of it ships. `src/effects/` has one file per effect plus `toolkit.js`.
- `packs/`: one JSON file per meme, listed in `packs/index.json`.
- `models/`: MediaPipe model files, pinned by `models/SHA256SUMS`.
- `demo/`, `test/`, `scripts/`: not shipped.
- `site/`: the website. A separate project with its own `package.json` and tests. It uses bun, the
  extension uses bun too: run `bun install`, `bun run build`, `bun run test` from `site/`. At build time it reads `packs/*.json`, `manifest.json` and `PRIVACY.md`.

## Rules that must hold

1. **Never break the camera.** Every failure path in `hook.js` hands Meet the plain camera picture.
   A canvas laid over the self-view must never outlive its effect.
2. **No network.** Nothing may fetch, send or load anything at run time. `hook.js` and `bridge.js`
   contain no network code. The engine refuses requests to other origins, and the manifest keeps
   `connect-src 'self'`. Do not weaken either.
3. **No new permission and no new site** in `manifest.json`. It has `storage` and `meet.google.com` only.
4. **Nothing about the user is stored or sent.** Only the popup's switches are saved, in `chrome.storage.local`.
5. **Gestures only.** No voice or sound triggers.
6. **Artwork is drawn by code.** No image, video, font or sound file taken from a film, show or game.
7. **Messages from the page are untrusted.** The engine checks their origin and shape; text from the
   page is shown as text only, never as HTML.
8. **No new dependency** for something a few lines can do. The only runtime dependency is `@mediapipe/tasks-vision`.

## Things that are easy to get wrong

- An effect is drawn twice per frame: once for the call, once on the mirror image for the user's own
  mirrored preview. Both must make the same choices. Use `f.chance` and `rand(i)` from the toolkit,
  never `Math.random()`. Do not assume left and right; place things from the tracked points.
- An effect keeps what it must remember in `f.state`. Sizes come from `f.w` and `f.h`. Keep the
  average draw under 8 ms at 1280×720.
- `extension/hook.js` holds the line `// test build: window.__memecam = state;`. The build replaces
  exactly that text for test builds and stops if it is missing. Leave it as it is.
- A test build (`--match`) must be given `--out`. It must never land in `dist/extension`.
- The build stops if a model file does not match `models/SHA256SUMS` or if the manifest loses `connect-src 'self'`.
- `test/build.test.js` fails if a file under `src/` ships that nothing imports, and if a development
  file ends up in the build.
- Every pack needs a sample in `test/fixtures/landmarks.json`, listed in `test/packs.test.js`. Its
  sample must fire that pack and no other.
- `memecam` is the code's internal identifier (message names, the engine frame's id). Users never see
  it. Do not rename it.
- The minimum Chrome version is 116 (`manifest.json`). Check a newer web feature against it before use.

## Keep in step

- **Version:** `manifest.json` and `package.json` carry the same version (a test checks it). A release
  also adds a row to "Version History" in `CHROMEWEBSTORE.md`. A tag `v<version>` starts the release
  workflow, which stops if the tag and the manifest disagree: see "Releasing an update" there.
- **Permissions, stored data, network behaviour:** a change here also changes `PRIVACY.md` and the
  matching sections of `CHROMEWEBSTORE.md`. The website shows `PRIVACY.md` at `/privacy`.
- **Number of effects:** `README.md` and `CHROMEWEBSTORE.md` state it (32).
- **Licences:** a new bundled file from someone else gets an entry in `THIRD_PARTY_NOTICES.md`,
  which ships inside the extension package together with `LICENSE`.
- **Store listing:** name gestures, not films or shows, in the title, description and screenshots.

## Before you say a change is done

- `bun run test` passes.
- For a change under `extension/` or `src/`: `node test/e2e-extension.mjs` passes. Also `node test/e2e.mjs`
  when an effect or the demo page changed.
- For a change to `hook.js` or `engine.js`: say plainly that a real Meet call is still needed (camera
  off and on, Meet's blur on, presenting a tab). The automated checks cannot do that.

## Style

Plain JavaScript modules: no framework, no build step for the source. Match the code around you.
Comments are short and say why, not what. Prose uses British spelling (colour, licence). Two-space
indent, LF line ends (`.editorconfig`). Commit messages start with `fix:`, `feat:` or `refactor:`.
