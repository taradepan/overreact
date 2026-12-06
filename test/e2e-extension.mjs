// Extension check: loads the built extension into Chromium, opens a stand-in Meet page served with
// Meet's real Content-Security-Policy headers, and feeds a clip made from a fixture photo in as the camera.
//
//   node test/e2e-extension.mjs <photos-dir> <work-dir>
//
// It cannot sign in to Google, so the real Meet page is not covered here.

import { createServer } from 'node:http';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright-core';

const [photosDir, workDir] = process.argv.slice(2);
if (!photosDir || !workDir) { console.error('usage: node test/e2e-extension.mjs <photos-dir> <work-dir>'); process.exit(2); }
const root = fileURLToPath(new URL('..', import.meta.url));
const fx = JSON.parse(readFileSync(join(root, 'test/fixtures/landmarks.json')));
mkdirSync(workDir, { recursive: true });

// Meet's enforced policies, as served by https://meet.google.com/new on 2026-12-05.
const meetPolicies = (nonce) => [
  `script-src 'report-sample' 'nonce-${nonce}' 'unsafe-inline' 'unsafe-eval' 'strict-dynamic' https: http:;object-src 'none';base-uri 'self'`,
  "script-src 'unsafe-inline' 'unsafe-eval' blob: data: 'self' https://apis.google.com https://ssl.gstatic.com https://www.google.com https://www.gstatic.com",
  "require-trusted-types-for 'script'",
];
const page = readFileSync(join(root, 'test/fake-meet/index.html'), 'utf8');
const server = createServer((req, res) => {
  const nonce = randomBytes(16).toString('base64');
  res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': meetPolicies(nonce) }).end(page.replace('__NONCE__', nonce));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

const extension = join(workDir, 'extension');
const built = spawnSync('node', [join(root, 'scripts/build-extension.mjs'), `--out=${extension}`, '--match=http://127.0.0.1/*'], { encoding: 'utf8' });
if (built.status !== 0) { console.error(built.stderr); process.exit(1); }

function clip(name, photo) {
  const file = join(workDir, `${name}.y4m`);
  const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', join(photosDir, photo), '-t', '1', '-r', '10',
    '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2', '-pix_fmt', 'yuv420p', file]);
  if (made.status !== 0) throw new Error('ffmpeg is needed to make the fake camera clip');
  return file;
}

// A clip that cuts the photo down the middle and slides the halves up and down in turn, 0.8 s a cycle,
// so the hand in each half moves the way the 6-7 gesture does.
function seesawClip(name, photo) {
  const file = join(workDir, `${name}.y4m`);
  const fit = 'scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2';
  const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', join(photosDir, photo), '-f', 'lavfi', '-i', 'color=black:s=640x360', '-t', '3.2', '-r', '15', '-filter_complex',
    `[0]${fit},split[a][b];[a]crop=320:360:0:0[l];[b]crop=320:360:320:0[r];[1][l]overlay=0:'45*sin(2*PI*t/0.8)'[x];[x][r]overlay=320:'-45*sin(2*PI*t/0.8)',format=yuv420p`, file]);
  if (made.status !== 0) throw new Error('ffmpeg is needed to make the fake camera clip');
  return file;
}

let profile = 0;
async function open(clipFile) {
  const profileDir = join(workDir, `profile-${++profile}`);
  rmSync(profileDir, { recursive: true, force: true });   // settings from an earlier run must not leak in
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium', headless: true, viewport: { width: 1400, height: 800 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${clipFile}`],
  });
  const requests = [];
  context.on('request', (request) => requests.push(request.url()));
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(url);
  return { context, tab, errors, requests };
}

let failed = 0;
const check = (ok, label, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`); };
const hook = (tab) => tab.evaluate(() => ({ ...window.__memecam }));
// Stop is enabled only while an effect runs: do not hang on it when a step before it failed.
const stopEffect = (popup) => popup.locator('#stop').click({ timeout: 3000 }).catch(() => {});
const until = (tab, fn, arg, timeout = 20000) => tab.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
// A patch of the fixture photo's plain white background; the void effect paints it dark.
const background = (tab, which) => tab.evaluate((w) => window.fake.probe(w, 0.4, 0.04, 0.06, 0.06), which);

// --- A gesture clip: the effect must reach what a remote viewer receives, then hand back the raw camera.
{
  const { context, tab, errors } = await open(clip('crossed', fx.handsCrossed[1].src));
  check((await hook(tab)).hooked === true, 'hook is installed in the page under Meet\'s policies');
  await tab.evaluate(() => window.fake.camOn());
  const info = await tab.evaluate(() => window.fake.info());
  check(info.video === 1 && info.audio === 1, 'stream keeps one video and one audio track', JSON.stringify(info));
  check(info.label.length > 0 && info.width > 0, 'track still reports the camera label and settings');

  check(await until(tab, () => window.__memecam.engine === 'ready'), 'engine frame loads its models and answers');
  check(await until(tab, () => window.__memecam.active === 'infinite-void'), 'crossed fingers fire Infinite Void through the extension');
  // The raw background is white (about 254). Whatever the effect draws there, it is not that.
  let darkest = 255;
  for (let i = 0; i < 12; i++) {
    await tab.waitForTimeout(250);
    darkest = Math.min(darkest, (await background(tab, 'remote')).brightness ?? 255);
    if (i === 5) await tab.screenshot({ path: join(workDir, 'extension-effect.png') });
  }
  const mid = await hook(tab);
  check(darkest < 200 && mid.composed > 0, 'remote viewer receives the composited frame', `background brightness down to ${darkest.toFixed(0)} from 254, ${mid.composed} composed, ${mid.timeouts} timeouts`);

  check(await until(tab, () => window.__memecam.active === null, null, 12000), 'effect ends by itself');
  await tab.waitForTimeout(700);
  const after = await background(tab, 'remote');
  check(after.brightness > 180, 'raw camera returns after the effect', `background brightness ${after.brightness?.toFixed(0)}`);

  // Camera off and on, twice: the real camera must be released each time.
  for (const round of [1, 2]) {
    await tab.evaluate(() => window.fake.camOff());
    check((await hook(tab)).liveCameras === 0, `camera off releases the real camera (round ${round})`);
    await tab.evaluate(() => window.fake.camOn());
    const before = (await hook(tab)).frames;
    await tab.waitForTimeout(1000);
    const now = await hook(tab);
    check(now.liveCameras === 1 && now.frames > before, `camera on again delivers frames (round ${round})`, `${now.frames - before} frames in 1 s`);
  }

  // Hidden tab: another tab takes the foreground; frames must keep flowing.
  const cdp = await context.newCDPSession(tab);
  const { windowId } = await cdp.send('Browser.getWindowForTarget');
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
  await tab.waitForTimeout(500);
  const hiddenStart = (await hook(tab)).frames;
  await tab.waitForTimeout(3000);
  const hidden = await tab.evaluate(() => ({ frames: window.__memecam.frames, visibility: document.visibilityState }));
  // A headless browser never reports a tab as hidden, so this can only be judged where the window really hides.
  if (hidden.visibility === 'hidden') check(hidden.frames - hiddenStart >= 15, 'frames keep flowing while the tab is hidden', `${hidden.frames - hiddenStart} frames in 3 s`);
  else console.log('skip frames keep flowing while the tab is hidden  (this browser cannot hide a tab; check it in a real call)');
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });

  // Popup: status reflects the live pipeline, and Preview starts an effect without a gesture.
  const engineUrl = await tab.evaluate(() => document.getElementById('memecam-engine').src);
  const popup = await context.newPage();
  await popup.goto(new URL('popup.html', engineUrl).href);
  check(await until(popup, () => document.getElementById('status').textContent.includes('Working'), null, 5000), 'popup reports the pipeline as working', await popup.locator('#status').textContent());
  await popup.locator('li', { hasText: 'Absolute Cinema' }).getByRole('button', { name: 'Preview' }).click();
  check(await until(tab, () => window.__memecam.active === 'absolute-cinema', null, 5000), 'popup Preview starts an effect');
  // The self-view stays mirrored, as the page shows it; a canvas over it carries the effect drawn for a mirror image.
  await until(tab, () => window.fake.cover('local')?.painted, null, 3000);
  const selfView = await tab.evaluate(() => ({ mirrored: window.fake.mirrored('local'), cover: window.fake.cover('local'), remote: window.fake.cover('remote') }));
  check(selfView.mirrored && selfView.cover?.painted && selfView.cover.sameBox && !selfView.cover.mirrored && !selfView.remote,
    'effect running: the self-view stays mirrored under a canvas that reads the right way, other videos are left alone', JSON.stringify(selfView.cover));
  await tab.screenshot({ path: join(workDir, 'extension-self-view.png') });
  await stopEffect(popup);
  check(await until(tab, () => window.__memecam.active === null, null, 3000), 'popup Stop ends the effect');
  check(await tab.evaluate(() => window.fake.mirrored('local') && !window.fake.cover('local')), 'effect over: the canvas is gone and the self-view is as the page set it');

  // Every meme, including one that is switched off by default, must draw inside the extension without an error.
  // It must also keep the picture moving from its first run: the camera plays about 10 frames a second here,
  // and a meme that prepares something slow the first time (Stonks once did) would freeze the call.
  const packIds = JSON.parse(readFileSync(join(root, 'packs/index.json')));
  for (const id of packIds) {
    const name = JSON.parse(readFileSync(join(root, `packs/${id}.json`))).name;
    const before = (await hook(tab)).composed;
    await popup.locator('li', { hasText: name }).getByRole('button', { name: 'Preview' }).click();
    const started = await until(tab, (want) => window.__memecam.active === want, id, 5000);
    await tab.waitForTimeout(2500);
    const drawn = (await hook(tab)).composed - before;
    const covered = await tab.evaluate(() => window.fake.cover('local'));   // the second picture, for the mirrored self-view
    const engineError = (await popup.evaluate(() => chrome.runtime.sendMessage({ memecam: 'status' }))).lastError;
    await stopEffect(popup);
    await until(tab, () => window.__memecam.active === null, null, 3000);
    check(started && drawn >= 20 && engineError === null && covered?.painted && covered.sameBox && !covered.mirrored, `${name} draws inside the extension, for the call and for the self-view`,
      `${drawn} frames, self-view ${JSON.stringify(covered)}${engineError ? `, error: ${engineError}` : ''}`);
  }

  // Master switch off: no effect even on Preview-free gesture clips, frames still flow.
  await popup.locator('#enabled').uncheck();
  const offStart = (await hook(tab)).frames;
  await popup.waitForTimeout(1500);
  const off = await hook(tab);
  check(off.active === null && off.frames > offStart, 'switched off: camera passes through untouched');

  const violations = await tab.evaluate(() => window.fake.violations);
  check(violations.length === 0, 'no Content-Security-Policy violations on the page', violations.join('; '));
  check(errors.length === 0, 'no page errors', errors.join('; '));
  check((await hook(tab)).lastError === null, 'hook recorded no errors', String((await hook(tab)).lastError));
  await context.close();
}

// --- The camera handled the way the real Meet page handles it (see test/fake-meet): Meet's own background
// effect is applied in a worker, after the extension's track, and must not paint over the meme.
{
  const { context, tab, errors } = await open(clip('crossed', fx.handsCrossed[1].src));
  const patches = async () => ({ remote: (await background(tab, 'remote')).brightness ?? 255, local: (await background(tab, 'local')).brightness ?? 255 });
  const darkestFor = async (ms) => {
    const low = { remote: 255, local: 255 };
    for (let i = 0; i < ms / 250; i++) {
      await tab.waitForTimeout(250);
      const now = await patches();
      low.remote = Math.min(low.remote, now.remote);
      low.local = Math.min(low.local, now.local);
    }
    return low;
  };
  const near = (value, want) => Math.abs(value - want) < 12;

  // The background effect is already on at join, as it is for someone who always uses it. It paints the patch grey (200).
  await tab.evaluate(() => window.fake.camOnLikeMeet(true));
  check(await until(tab, () => window.__memecam.active === 'infinite-void', null, 40000), 'Meet-like page, background effect on at join: crossed fingers fire Infinite Void');
  const composedBefore = (await hook(tab)).composed;
  let low = await darkestFor(3000);
  await tab.screenshot({ path: join(workDir, 'extension-effect-after-meet.png') });
  let now = await hook(tab);
  const covered = await tab.evaluate(() => window.fake.cover('local'));
  check(covered?.painted && covered.sameBox, "Meet-like page: the self-view is covered while the meme runs", JSON.stringify(covered));
  check(low.remote < 150 && low.local < 150 && now.composed > composedBefore, "the meme is drawn on top of the page's background effect, for the call and in the preview",
    `background brightness down to ${low.remote.toFixed(0)} in the call and ${low.local.toFixed(0)} in the preview; painted over it would be 200`);
  check(now.pageTracks === 1 && now.cameraPageTracks === 1, "the page's own outgoing track is recognised as carrying the camera", `${now.unmatchedFrames} frames seen before that`);
  check(await until(tab, () => window.__memecam.active === null, null, 12000), 'that meme ends by itself');
  await tab.waitForTimeout(700);
  let view = await patches();
  check(near(view.remote, 200) && near(view.local, 200), "after the meme the page's own background effect shows again", `brightness ${view.remote.toFixed(0)} and ${view.local.toFixed(0)}`);
  // The pose is still held. The page's effect cuts into the hand, which must not read as the pose being let go and made again.
  check(!(await until(tab, () => window.__memecam.active !== null, null, 6000)), 'the pose still held after the meme does not fire it again');
  await tab.evaluate(() => window.fake.backgroundEffect(false));
  await tab.waitForTimeout(700);
  view = await patches();
  check(view.remote > 240 && view.local > 240, 'background effect switched off: the raw camera reaches the call and the preview', `brightness ${view.remote.toFixed(0)} and ${view.local.toFixed(0)}`);

  // The everyday case: no background effect. The meme still crosses the page's worker on its way to the call.
  const popup = await context.newPage();
  await popup.goto(new URL('popup.html', await tab.evaluate(() => document.getElementById('memecam-engine').src)).href);
  const preview = popup.locator('li', { hasText: 'Infinite Void' }).getByRole('button', { name: 'Preview' });
  await preview.click();
  check(await until(tab, () => window.__memecam.active === 'infinite-void', null, 5000), 'Meet-like page, no background effect: Preview starts a meme');
  low = await darkestFor(2000);
  check(low.remote < 200 && low.local < 200, 'without a background effect the meme reaches the call and the preview', `background brightness down to ${low.remote.toFixed(0)} and ${low.local.toFixed(0)} from 254`);
  await stopEffect(popup);
  await until(tab, () => window.__memecam.active === null, null, 3000);

  // A track the page makes that is not the camera (a shared screen would be one) must never get a meme.
  await tab.evaluate(() => window.fake.otherTrackOn());
  await tab.waitForTimeout(1000);
  await preview.click();
  await until(tab, () => window.__memecam.active === 'infinite-void', null, 5000);
  let otherMoved = false;
  for (let i = 0; i < 8; i++) {
    await tab.waitForTimeout(250);
    otherMoved ||= !near((await background(tab, 'other')).brightness ?? 0, 120);
  }
  now = await hook(tab);
  check(!otherMoved && now.active === 'infinite-void' && now.cameraPageTracks === 1 && now.pageTracks === 2, 'a page-made track that is not the camera is left alone while a meme runs',
    `${now.pageTracks} page tracks, ${now.cameraPageTracks} with the camera`);
  await stopEffect(popup);
  await until(tab, () => window.__memecam.active === null, null, 3000);

  // Seen in a real call after the camera went off and on with no background effect: the page's worker
  // still runs, but what is sent is a copy of the camera track itself.
  await tab.evaluate(() => window.fake.camOff());
  await tab.evaluate(() => window.fake.camOnLikeMeet(false, true));
  await tab.waitForTimeout(1500);
  await preview.click();
  check(await until(tab, () => window.__memecam.active === 'infinite-void', null, 5000), 'Meet-like page sending the camera track itself: Preview starts a meme');
  low = await darkestFor(2000);
  check(low.remote < 200 && low.local < 200, 'Meet-like page sending the camera track itself: the meme reaches the call and the preview', `background brightness down to ${low.remote.toFixed(0)} and ${low.local.toFixed(0)} from 254`);
  await stopEffect(popup);
  now = await hook(tab);
  check(errors.length === 0 && now.lastError === null, 'Meet-like page: no page errors, no hook errors', [...errors, now.lastError ?? ''].join('; '));
  const violations = await tab.evaluate(() => window.fake.violations);
  check(violations.length === 0, 'Meet-like page: no Content-Security-Policy violations', violations.join('; '));
  await context.close();
}

// --- Meet-like page: mute, the engine vanishing mid-effect, and the camera going off and on.
{
  const { context, tab, errors } = await open(clip('crossed', fx.handsCrossed[1].src));
  await tab.evaluate(() => window.fake.camOnLikeMeet(true));
  await tab.evaluate(() => window.fake.setVideoEnabled(false));
  await until(tab, () => window.__memecam.engine === 'ready');
  await tab.waitForTimeout(3000);
  check((await hook(tab)).active === null, 'Meet-like page, camera muted: the gesture in front of it fires nothing');
  await tab.evaluate(() => window.fake.setVideoEnabled(true));
  check(await until(tab, () => window.__memecam.active === 'infinite-void', null, 8000), 'Meet-like page, camera unmuted: gestures work again');

  const coveredFirst = await until(tab, () => window.fake.cover('local')?.painted, null, 3000);   // so that "nothing is left" below means it was taken away
  await tab.evaluate(() => document.getElementById('memecam-engine').remove());
  check(await until(tab, () => window.__memecam.active === null, null, 3000), 'Meet-like page, engine removed mid-effect: effect is dropped');
  check(coveredFirst && await tab.evaluate(() => !window.fake.cover('local')), 'Meet-like page, engine removed mid-effect: nothing is left over the self-view');
  await tab.waitForTimeout(800);
  const clock = (await background(tab, 'remote')).time;
  await tab.waitForTimeout(1000);
  const view = await background(tab, 'remote');
  check(Math.abs(view.brightness - 200) < 12 && view.time > clock, "Meet-like page, engine removed mid-effect: the page's own picture keeps flowing", `background brightness ${view.brightness?.toFixed(0)}`);

  // Only the camera's tracks are stopped: the page's worker must see the camera's frames end, as it would without the extension.
  await tab.evaluate(() => window.fake.stopViaPrototype());
  check(await until(tab, () => window.fake.workerSawCameraEnd(), null, 3000) && (await hook(tab)).liveCameras === 0, "Meet-like page, camera stopped: the real camera is released and the page's worker sees its frames end");
  await tab.evaluate(() => window.fake.camOff());
  for (const round of [1, 2]) {
    await tab.evaluate(() => window.fake.camOnLikeMeet(false));
    await tab.waitForTimeout(1500);
    const clockBefore = (await background(tab, 'remote')).time;
    await tab.waitForTimeout(1000);
    const live = await hook(tab);
    const seen = await background(tab, 'remote');
    check(live.liveCameras === 1 && seen.time > clockBefore && seen.brightness > 240, `Meet-like page, camera on again: the call receives the camera (round ${round})`, `brightness ${seen.brightness?.toFixed(0)}`);
    await tab.evaluate(() => window.fake.stopViaPrototype());
    check(await until(tab, () => window.fake.workerSawCameraEnd(), null, 3000) && (await hook(tab)).liveCameras === 0, `Meet-like page, camera off again: released, and the worker sees the end (round ${round})`);
    await tab.evaluate(() => window.fake.camOff());
  }
  check(errors.length === 0 && (await hook(tab)).lastError === null, 'Meet-like page, these paths: no page errors, no hook errors', [...errors, (await hook(tab)).lastError ?? ''].join('; '));
  await context.close();
}

// --- A meme that is off by default: its gesture does nothing until the popup switches it on.
{
  const { context, tab } = await open(seesawClip('seesaw', fx.handsTalking[0].src));
  await tab.evaluate(() => window.fake.camOn());
  await until(tab, () => window.__memecam.engine === 'ready');
  const framesBefore = (await hook(tab)).frames;
  const firedWhileOff = await until(tab, () => window.__memecam.active !== null, null, 6000);
  check(!firedWhileOff && (await hook(tab)).frames > framesBefore, '6-7 is off by default: the gesture fires nothing', `active ${(await hook(tab)).active}`);
  const engineUrl = await tab.evaluate(() => document.getElementById('memecam-engine').src);
  const popup = await context.newPage();
  await popup.goto(new URL('popup.html', engineUrl).href);
  const box = popup.getByRole('switch', { name: '6-7', exact: true });
  check(!(await box.isChecked()), '6-7 shows as off in the popup');
  await box.check();
  check(await until(tab, () => window.__memecam.active === 'six-seven', null, 8000), '6-7 switched on in the popup: the gesture fires it');
  await context.close();
}

// --- A face meme: off by default; switching it on loads the face model inside the extension and the face fires it.
{
  const { context, tab, errors, requests } = await open(clip('kiss', fx.facesKiss[2].src));
  await tab.evaluate(() => window.fake.camOn());
  await until(tab, () => window.__memecam.engine === 'ready');
  const firedWhileOff = await until(tab, () => window.__memecam.active !== null, null, 5000);
  check(!firedWhileOff, "Chef's Kiss is off by default: the face fires nothing", `active ${(await hook(tab)).active}`);
  const engineUrl = await tab.evaluate(() => document.getElementById('memecam-engine').src);
  const popup = await context.newPage();
  await popup.goto(new URL('popup.html', engineUrl).href);
  await popup.getByRole('switch', { name: "Chef's Kiss", exact: true }).check();
  check(await until(tab, () => window.__memecam.active === 'chefs-kiss', null, 15000), "Chef's Kiss switched on in the popup: the face fires it");
  const stop = popup.locator('#stop');
  await popup.setViewportSize({ width: 380, height: 600 });   // the popup's own size; Chrome allows a popup no more than 600 high
  check(await stop.isVisible() && (await stop.boundingBox()).y < 600, 'popup keeps Stop in view with every meme listed');
  await popup.screenshot({ path: join(workDir, 'popup.png') });
  const violations = await tab.evaluate(() => window.fake.violations);
  const outside = requests.filter((r) => !r.startsWith(url) && !r.startsWith('chrome-extension://'));
  check(violations.length === 0 && errors.length === 0, 'face model: no policy violations or page errors', [...violations, ...errors].join('; '));
  check(outside.length === 0, 'face model: no request leaves the machine', outside.join(', '));
  await context.close();
}

// --- All Off in the popup: a gesture that fired a moment ago fires nothing, until Undo brings the switches back.
{
  const { context, tab } = await open(clip('crossed', fx.handsCrossed[1].src));
  await tab.evaluate(() => window.fake.camOn());
  check(await until(tab, () => window.__memecam.active === 'infinite-void'), 'before All Off: crossed fingers fire Infinite Void');
  const popupUrl = new URL('popup.html', await tab.evaluate(() => document.getElementById('memecam-engine').src)).href;
  const popup = await context.newPage();
  await popup.goto(popupUrl);
  await popup.getByRole('switch', { name: '6-7', exact: true }).check();   // a switch set by hand, for Undo to bring back
  await popup.getByRole('button', { name: 'All Off' }).click();
  await popup.getByRole('button', { name: 'All Off' }).click();            // a double press must not replace what Undo goes back to
  const count = await popup.locator('#count').textContent();
  check(/^0 of \d+ on$/.test(count) && await popup.getByRole('switch', { checked: true }).count() === 1, 'All Off: every meme switch is off, the master switch stays on', count);
  check(await until(tab, () => window.__memecam.active === null, null, 3000), 'All Off: the running effect ends');
  const framesBefore = (await hook(tab)).frames;
  const firedWhileOff = await until(tab, () => window.__memecam.active !== null, null, 6000);
  check(!firedWhileOff && (await hook(tab)).frames > framesBefore, 'All Off: the gesture fires nothing, the camera keeps flowing', `active ${(await hook(tab)).active}`);
  // The popup closes on any click outside it, so Undo must still be there when it opens again.
  await popup.close();
  const again = await context.newPage();
  await again.goto(popupUrl);
  await again.getByRole('button', { name: 'Undo' }).click();
  check(await again.getByRole('switch', { name: '6-7', exact: true }).isChecked(), 'Undo in a reopened popup: the switch set by hand is on again');
  check(await until(tab, () => window.__memecam.active === 'infinite-void', null, 8000), 'Undo in a reopened popup: the gesture fires again');
  await context.close();
}

// --- Engine frame vanishing mid-effect: the raw camera must come back on its own.
{
  const { context, tab } = await open(clip('crossed', fx.handsCrossed[1].src));
  await tab.evaluate(() => window.fake.camOn());
  await until(tab, () => window.__memecam.active === 'infinite-void');
  const coveredFirst = await until(tab, () => window.fake.cover('local')?.painted, null, 3000);   // so that "nothing is left" below means it was taken away
  await tab.evaluate(() => document.getElementById('memecam-engine').remove());
  check(await until(tab, () => window.__memecam.active === null, null, 3000), 'engine removed mid-effect: effect is dropped');
  check(coveredFirst && await tab.evaluate(() => !window.fake.cover('local')), 'engine removed mid-effect: nothing is left over the self-view');
  await tab.waitForTimeout(800);
  const before = (await hook(tab)).frames;
  const view = await background(tab, 'remote');
  await tab.waitForTimeout(1000);
  check(view.brightness > 180 && (await hook(tab)).frames > before, 'engine removed mid-effect: raw camera keeps flowing', `background brightness ${view.brightness?.toFixed(0)}`);
  await context.close();
}

// --- Other ways a page can mute, hold and drop the camera.
{
  const { context, tab } = await open(clip('crossed', fx.handsCrossed[1].src));
  await tab.evaluate(() => window.fake.camOn());
  await tab.evaluate(() => window.fake.setVideoEnabled(false));
  await until(tab, () => window.__memecam.engine === 'ready');
  await tab.waitForTimeout(3000);
  check((await hook(tab)).active === null, 'camera muted by the page: the gesture in front of it fires nothing');
  await tab.evaluate(() => window.fake.setVideoEnabled(true));
  check(await until(tab, () => window.__memecam.active === 'infinite-void', null, 8000), 'camera unmuted: gestures work again');

  const stillPlaying = await tab.evaluate(() => window.fake.cloneThenStopOriginal());
  check(stillPlaying && (await hook(tab)).liveCameras === 1, 'stream cloned, original stopped: the clone keeps playing');
  await tab.evaluate(() => window.fake.stopClone());
  check((await hook(tab)).liveCameras === 0, 'clone stopped too: the real camera is released');

  await tab.evaluate(() => window.fake.camOn());
  await tab.evaluate(() => window.fake.stopViaPrototype());
  check((await hook(tab)).liveCameras === 0, 'tracks stopped through the prototype: the real camera is released');

  await tab.evaluate(() => window.fake.camOn());
  await tab.waitForTimeout(500);
  const copyBrightness = await tab.evaluate(() => window.fake.muteOriginalKeepCopy());
  check(copyBrightness > 30, 'one copy of the camera muted: another copy keeps its picture', `brightness ${copyBrightness?.toFixed(0)}`);
  await tab.evaluate(() => { window.fake.stopClone(); window.fake.stopViaPrototype(); });
  check((await hook(tab)).liveCameras === 0, 'both copies stopped: the real camera is released');
  check((await hook(tab)).lastError === null, 'hook recorded no errors in these paths', String((await hook(tab)).lastError));
  await context.close();
}

// --- No gesture: nothing fires and frames flow.
{
  const { context, tab, requests } = await open(clip('desk', fx.posesDesk[0].src));
  // Chrome lists an extension's warnings and errors on its Errors page: the models' start-up and the upload attempt must add none.
  const noise = [];
  tab.on('console', (message) => { if (['warning', 'error'].includes(message.type())) noise.push(message.text().slice(0, 120)); });
  await tab.evaluate(() => window.fake.camOn());
  await until(tab, () => window.__memecam.engine === 'ready');
  await tab.waitForTimeout(3000);
  const state = await hook(tab);
  check(state.active === null && state.frames > 20, 'a desk scene fires nothing', `${state.frames} frames`);

  // MediaPipe tries to upload usage metrics to Google every 60 s. The engine must refuse it, and
  // the extension's policy must stop a request the engine's own check never sees.
  await tab.waitForTimeout(65000);
  const popup = await context.newPage();
  await popup.goto(new URL('popup.html', await tab.evaluate(() => document.getElementById('memecam-engine').src)).href);
  const engine = await popup.evaluate(() => chrome.runtime.sendMessage({ memecam: 'status' }));
  const outside = requests.filter((r) => !r.startsWith(url) && !r.startsWith('chrome-extension://'));
  check(engine.blockedRequests >= 1, 'the metrics upload is attempted and refused in the engine', `${engine.blockedRequests} refused`);
  check(noise.length === 0, 'start-up and the refused upload write no warning or error', noise.join(' | '));
  // The popup has the same policy and no check of its own. ".invalid" never resolves, so nothing can leave even if this fails.
  const policy = await popup.evaluate(() => new Promise((resolve) => {
    addEventListener('securitypolicyviolation', (event) => resolve(event.violatedDirective), { once: true });
    fetch('https://overreact.invalid/').catch(() => setTimeout(() => resolve('no policy'), 500));
  }));
  check(policy.startsWith('connect-src'), 'the extension policy blocks a request by itself', policy);
  check(outside.length === 0, 'no request leaves the machine', outside.length ? outside.join(', ') : `${requests.length} requests, all local`);

  // Any script in the Meet page can post to the engine frame. A message that is not a real frame must
  // be dropped without a fault, and error text from the page is cut short before the popup shows it.
  const faults = [];
  tab.on('pageerror', (error) => faults.push(error.message));
  const frameCount = async () => (await hook(tab)).frames;
  await tab.evaluate(async () => {
    const engine = document.getElementById('memecam-engine').contentWindow;
    engine.postMessage({ memecam: 'frame', id: -1, bitmap: 'not a picture', pageError: 'junk' }, '*');
    const picture = await createImageBitmap(new ImageData(2, 2));
    engine.postMessage({ memecam: 'frame', id: -2, bitmap: picture, pageError: 'x'.repeat(5000) }, '*', [picture]);
  });
  const before = await frameCount();
  await tab.waitForTimeout(1500);
  const after = await popup.evaluate(() => chrome.runtime.sendMessage({ memecam: 'status' }));
  check(faults.length === 0 && noise.length === 0, 'a message that is not a frame causes no fault', [...faults, ...noise].join(' | '));
  check(after.lastError?.startsWith('page: x') && after.lastError.length <= 210, 'error text from the page is cut short', `${after.lastError?.length} characters`);
  check(await frameCount() > before, 'frames still flow after the bad messages');

  // The camera goes off in the middle of an effect: a reply still on its way must not start it again.
  await popup.locator('li', { hasText: 'Stonks' }).getByRole('button', { name: 'Preview' }).click();
  await until(tab, () => window.__memecam.active === 'stonks', null, 5000);
  await tab.evaluate(() => window.fake.camOff());
  await tab.waitForTimeout(800);
  const off = await tab.evaluate(() => ({ active: window.__memecam.active, cover: window.fake.cover('local') ?? null }));
  check(off.active === null && !off.cover, 'camera off mid-effect: the effect ends and no canvas is left', JSON.stringify(off));
  await context.close();
}

server.close();
console.log(failed ? `${failed} check(s) failed` : 'all extension checks passed');
process.exit(failed ? 1 : 0);
