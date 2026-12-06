# Contributing to Overreact

Most contributions are a new meme or a fix to an existing one, so most of this page is about that.
For how the extension works and where things live, read "How it works" and "Project layout" in the
[README](README.md) first. Everyone taking part is expected to follow the
[code of conduct](CODE_OF_CONDUCT.md).

## The short version

1. Fork the repository and make a branch for your change.
2. Run `bun install`, then `bun run test`, to see that everything passes before you start.
3. Make the change. Most are a new meme: follow "Add a meme" below.
4. Run `bun run test` again. For a change under `extension/`, also run the browser checks (see
   "Changes to the extension itself").
5. For a new or changed effect, record a short video of it (see "Record a video").
6. Open a pull request, fill in its checklist, and attach the video.

Keep a pull request to one change: one meme, or one fix. Not sure an idea fits? Open a "Meme idea"
issue first and ask.

## Set up

Requires [Bun](https://bun.sh) to install the packages and run the scripts, Node 22 or newer (the
tests and the build run on Node), Google Chrome, and Python 3 for `bun run dev` (any other static file
server pointed at the project folder works too).

```sh
bun install
bun run test      # unit tests, no browser (not `bun test`, which is Bun's own runner)
bun run dev       # demo page at http://127.0.0.1:5173/demo/, with your own camera
```

The demo page is the fastest way to work: it runs the same tracking, matching and drawing code as
the extension, with no Meet call. `D` shows the tracked points and the numbers behind each gesture.

## Add a meme

A meme is two things: a **pack** (data: which gesture, which effect, how long) and an **effect**
(code that draws it). A new meme can reuse an existing effect.

1. **Pack.** Add `packs/<id>.json` and list the id in `packs/index.json`.

   ```json
   {
     "id": "stonks",
     "name": "Stonks",
     "hint": "Give a thumbs up",
     "trigger": {
       "type": "hand",
       "extended": ["thumb"],
       "folded": ["index", "middle", "ring", "pinky"],
       "points": { "thumb": "up" },
       "minSize": 0.075,
       "holdMs": 600
     },
     "effect": "stonks",
     "durationMs": 4500
   }
   ```

   - `hint` is what the popup shows: tell the user what to do with their hands, in one line.
   - `trigger` types are `hand`, `hands`, `pose`, `face`, and the movements `seesaw`, `snap`,
     `burst` and `wave`. `src/triggers.js` documents each one; the existing packs are the examples.
   - `overrides` lists packs whose gesture is contained in yours (a finger at the temple is also a
     raised finger), so that yours wins.
   - `"defaultOn": false` ships the meme switched off. Use it for a gesture people make by accident.

2. **Effect.** Add `src/effects/<name>.js` and register it in `src/effects.js`. An effect is one
   function, called for every frame while the meme runs:

   ```js
   export default function myEffect(c, f) { /* draw on c, a 2D canvas context */ }
   ```

   `f` is described at the top of `src/effects.js`. `src/effects/toolkit.js` has the shared helpers
   (meme lettering, the person cut-out as a silhouette, where the face and hands are).

   A meme that only plays a picture or video needs no drawing code: put the file in `packs/media/`
   and set `"effect": "clip"` and `"media": { "file": "<file name>" }` in the pack. It plays behind
   you; add `"over": true` inside `media` to play it over the whole frame. Use only media you made
   or have the right to share.

3. **Sample.** Add tracked points that fire your gesture to `test/fixtures/landmarks.json` and list
   them in `test/packs.test.js`. The tests hold every sample against every pack: yours must fire
   your meme and no other, and no existing sample may fire yours. To get the points, press `R` on
   the demo page while you hold the gesture, and copy one frame of the recording (`hands`, `pose`,
   and `blend` for a face meme, plus the recording's `aspect` and a `src` label saying where the
   sample came from). A recording holds numbers only, never a picture.

4. Run `bun run test`.

5. Record a video of it for the pull request (see "Record a video").

### Rules for an effect

- **Draw relative to the frame.** Sizes come from `f.w` and `f.h`, never fixed pixel values. Cameras
  differ.
- **Remember things in `f.state`,** which is empty at the start of every run. Module-level variables
  are for artwork that never changes (a sprite drawn once), not for anything about the current run.
- **Use `f.chance` for random choices** such as which caption to show, and `rand(i)` from the toolkit
  for particles. The effect is drawn twice, once for the call and once for your own mirrored preview,
  and both must make the same choices. `Math.random()` breaks that.
- **Do not assume left and right.** The preview copy is drawn on the mirror image of the frame. Use
  the tracked points (`faceOf`, `handsOf`) to place things.
- **Stay fast.** Tracking uses most of each frame's 33 ms. Keep the average draw under 8 ms at
  1280×720; the storyboard tool below prints it.
- **Draw with code.** No image, video, font or sound files taken from films, shows or games. That
  goes for a `clip` pack's media too.
- **No network.** Nothing in this project may fetch, send or load anything at run time.

### Look at your effect

```sh
node test/storyboard.mjs <pack id> <photo file> <out.png> [times in ms] [mirror]
```

This plays the effect over a still photo and saves snapshots, with the draw time. Add `mirror` to
see the copy drawn for the mirrored preview: text must still read the right way and sit in the right
place. Use a photo you have the right to use, and do not commit it.

### Record a video

A pull request that adds or changes an effect must include a short video of it. A still picture
cannot show timing, and the person reviewing may not get your gesture to fire.

- Show the gesture, then the whole effect, from start to end. 5 to 15 seconds is enough.
- Record the demo page (`bun run dev`) with your system's screen recorder, or a Meet call with
  nobody else in the picture.
- Drag the file into the pull request's description; GitHub uploads it there. Do not add it to the
  repository.
- The pull request is public, and so is the video. Show only yourself, and no meeting code or
  anything else on your screen you would not publish.

### Tune a gesture

Press `R` on the demo page to record six seconds of tracked points, then replay them through the
matching code:

```sh
node scripts/replay.mjs <recording.json> [pack id ...]
```

Naming a pack prints the numbers behind its trigger for every frame, which shows why a gesture did
or did not match.

## Changes to the extension itself

`extension/hook.js` runs inside the Meet page and carries the camera. Its first rule is in its
header: never break the camera; every failure path hands Meet the plain picture. For a change there
or in `extension/engine.js`:

```sh
node test/e2e-extension.mjs <photos-dir> <work-dir>   # the extension on a stand-in Meet page
node test/e2e.mjs <photos-dir> <screenshots-dir>      # the demo page
```

See "Browser checks" in the README for what these need. They cannot sign in to Google, so also try
your change in a real Meet call: camera off and on, Meet's background blur on, presenting a tab.

Found a security problem? Do not open an issue: see [SECURITY.md](SECURITY.md).

## What will not be merged

- Anything that sends, stores or uploads camera pictures or tracked points, or adds analytics.
- A new permission or a new site in `manifest.json` without a very good reason.
- A new dependency for something a few lines of code can do.
- Voice or sound triggers. Overreact reacts to gestures only.

The build checks two of these for you: it fails if the manifest's `connect-src 'self'` policy is
missing, or if a model file does not match `models/SHA256SUMS`.

## Style

Plain JavaScript modules, no build step for the source and no framework. Match the code around you.
Comments are short and say why, not what. Commit messages follow `fix:`, `feat:`, `refactor:`.

## Forking under another name

The product name appears in:

- `manifest.json`: `name` (the store title, `<Brand>: Gesture Meme Effects for Google Meet™`), `short_name`,
  `action.default_title`, and the wording of `description`
- `package.json` and `bun.lock`: `name`
- `extension/popup.html` (`<title>`, `<h1>`, the font family name), `extension/engine.html` (`<title>`),
  `extension/engine.js` (the message of a refused request), `extension/fonts/` (file name)
- `demo/index.html` (`<title>`, `<h1>`), `demo/main.js` (recording file name), `test/e2e.mjs` (checks that name)
- `test/storyboard.html` (`<title>`)
- `README.md`, `PRIVACY.md`, `CHROMEWEBSTORE.md`, `THIRD_PARTY_NOTICES.md`, `SECURITY.md`, `AGENTS.md`,
  `LICENSE` (copyright line), `.github/ISSUE_TEMPLATE/bug_report.yml`
- `package.json`: `homepage`; and the website under `site/`

The code's internal identifier is `memecam` (message names, the engine frame's id). It is not shown
to users and can stay.

## Licence

By contributing you agree that your contribution is released under the [MIT licence](LICENSE).
