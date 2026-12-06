# Overreact

Meme effects on your Google Meet camera, triggered by gestures. Give a thumbs up, cross your
fingers or throw a peace sign, and everyone in the call sees the effect on your video.

- 32 effects, each with its own hand gesture, pose or facial expression
- You stay in the picture: effects are drawn around and behind you
- Works with Meet's own blur and backgrounds
- Runs entirely on your device: no account, no server, no analytics

## Install from a release

Until Overreact is in the Chrome Web Store, you can load a released build by hand:

1. Download `overreact-<version>.zip` from the
   [latest release](https://github.com/taradepan/overreact/releases/latest) and unzip it.
2. Open `chrome://extensions`, switch on **Developer mode**, choose **Load unpacked** and pick the
   unzipped folder.
3. Reload any Meet tab that was already open.

A build loaded this way does not update itself: repeat the steps for a newer release.

## Install from source

Requires [Bun](https://bun.sh) and Node 22 or newer. The extension runs in Chrome 116 or newer.

```sh
bun install
bun run build
```

Then open `chrome://extensions`, switch on **Developer mode**, choose **Load unpacked** and pick
`dist/extension`. Reload any Meet tab that was already open.

In a call, hold a gesture for about a second. The toolbar popup lists every gesture, lets you
switch effects on or off, and previews them. `Alt+Shift+X` in Meet ends a running effect.

## How it works

```
Meet page                                   Extension origin
┌──────────────────────────────┐            ┌─────────────────────────────┐
│ extension/hook.js            │  frames    │ extension/engine.js         │
│ wraps getUserMedia; passes   │ ─────────▶ │ tracks hands, face and pose │
│ camera frames through, and   │ ◀───────── │ picks the effect, draws it  │
│ swaps in drawn frames while  │  results   │ (hidden iframe)             │
│ an effect runs               │            └─────────────────────────────┘
└──────────────────────────────┘            extension/popup.js: switches, status
```

- `hook.js` runs in the page so that Meet receives a camera track it controls. Frames pass through
  untouched unless an effect is running. Every failure path hands Meet the plain camera.
- Meet applies its own blur in a worker and sends a track it makes itself. When that is running,
  effects are drawn after Meet's step, so they are not blurred with the background.
- `engine.js` runs in a hidden iframe on the extension's origin. It detects gestures with MediaPipe
  (bundled, on-device), decides which effect is on (`src/director.js`) and draws it (`src/effects/`).
- Meet shows you your own picture mirrored. During an effect the engine draws a second picture for
  that preview, on the mirror image of the frame, and `hook.js` lays it over the mirrored video: you
  look as you always do there and the effect's text still reads the right way.
- A meme is data: `packs/<id>.json` names a gesture (`trigger`), an effect and its timing. A pack can
  also play a picture or video of your own from `packs/media/` with the `clip` effect.

## Project layout

```
manifest.json     Extension manifest. At the root because extension pages import ../src.
extension/        Entry points: page hook, content script, engine frame, popup, icons, the popup's font.
src/              Shared modules. Everything here ships.
  director.js       which effect is on screen, and when
  triggers.js       gesture matching
  tracker.js        MediaPipe wrapper
  effects.js        renderer; effects/ holds one file per effect plus toolkit.js
  mirror.js         the mirror image of the tracked points, for your own mirrored preview
  packs.js          loads packs/
  switches.js       which memes are on (popup and engine share it)
  status.js         the popup's status line
  origin.js         which pages may talk to the engine
packs/            One JSON file per meme, listed in index.json. media/ is for a pack's own picture or video.
models/           MediaPipe models, pinned by SHA256SUMS.
demo/             Local demo page. Not shipped.
scripts/          Build, icon drawing, recording replay.
test/             Unit tests, browser checks, fixtures.
site/             The website (overreact.meme). A separate project with its own package.json.
```

## Development

| Command | What it does |
|---|---|
| `bun run test` | Unit tests (`node:test`). No browser needed. |
| `bun run dev` | Serves the project (needs Python 3); the demo page is at `http://127.0.0.1:5173/demo/`. |
| `bun run build` | Builds `dist/extension` for **Load unpacked**. |
| `bun run zip` | Builds, then writes `dist/extension.zip` for the Chrome Web Store. |

The build stops if a model file does not match `models/SHA256SUMS`, or if the manifest's
`connect-src 'self'` policy is missing.

### Browser checks

```sh
node test/e2e.mjs <photos-dir> <screenshots-dir>             # demo page
node test/e2e-extension.mjs <photos-dir> <work-dir>          # extension on a stand-in Meet page
```

These need Google Chrome (or Chromium for the extension check), `ffmpeg`, and the photos named by
the `src` fields in `test/fixtures/landmarks.json`. The photos come from Wikimedia Commons (two
samples come from imgflip meme templates, see the fixture's `note`) and are not part of this
repository; the unit tests do not need them. The checks cannot sign in to Google,
so always try a real Meet call before a release.

### Tuning a gesture

On the demo page, `D` shows the tracked points and the numbers behind each gesture. `R` records six
seconds of tracked points (numbers only, no picture) to a file; replay it with
`node scripts/replay.mjs <recording.json> [pack id ...]`.

### Adding a meme

1. Add `packs/<id>.json` with `id`, `name`, `hint`, `trigger`, `effect` and `durationMs`, and list
   the id in `packs/index.json`.
2. Reuse an effect, or add `src/effects/<name>.js` and register it in `src/effects.js`.
3. Add a landmark sample that fires it to `test/fixtures/landmarks.json` and list it in
   `test/packs.test.js` (the tests require one per pack), then run `bun run test`.

[CONTRIBUTING.md](CONTRIBUTING.md) has the details: the rules an effect must follow, how to get a
sample, and how to look at an effect without a camera.

## Contributing

New memes and fixes are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) lists the steps, from fork to
pull request. A new or changed effect needs a short video attached to its pull request.

## Privacy

Camera frames are examined in memory on your device and never stored or sent. They are examined in
a frame on the extension's own origin, whose content security policy allows connections only to the
extension's own files. The two scripts that run in the Meet page (`extension/hook.js` and
`extension/bridge.js`) are bound by Meet's policy instead; they contain no network code. The only
stored data is your settings, in local extension storage. See [PRIVACY.md](PRIVACY.md).

Found a security problem? Please report it privately: see [SECURITY.md](SECURITY.md).

## Publishing

[CHROMEWEBSTORE.md](CHROMEWEBSTORE.md) holds the store listing text, permission justifications,
data disclosures and a pre-publish checklist. "Releasing an update" there describes the tag-driven
release workflow.

## Licence

[MIT](LICENSE). Third-party components and their licences are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Google Meet is a trademark of Google LLC. Use of this trademark is subject to Google Permissions.
This project is not affiliated with or endorsed by Google.
