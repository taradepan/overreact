// Browser check: loads the demo page in headless Chrome with a still photo standing in for the
// camera, and checks which effect the real tracker fires. Screenshots go to the output folder.
//
//   node test/e2e.mjs <photos-dir> <screenshots-dir> [GPU|CPU]
//
// <photos-dir> holds the photos named by the "src" fields in test/fixtures/landmarks.json.
// The photos are not part of this project (only their landmarks are).

import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const [photosDir, shotsDir, delegate = 'GPU'] = process.argv.slice(2);
if (!photosDir || !shotsDir) { console.error('usage: node test/e2e.mjs <photos-dir> <screenshots-dir> [GPU|CPU]'); process.exit(2); }

const root = fileURLToPath(new URL('..', import.meta.url));
const fx = JSON.parse(readFileSync(join(root, 'test/fixtures/landmarks.json')));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = path.startsWith('/__photos/') ? join(photosDir, path.slice(10)) : join(root, path === '/demo/' ? 'demo/index.html' : path);
  const body = await readFile(file).catch(() => null);
  if (body === null) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
}).listen(0);
const base = `http://localhost:${server.address().port}`;

// [name, photo, effect expected to fire by itself, effect to force for a look (optional)]
const cases = [
  ['crossed-fingers', fx.handsCrossed[1].src, 'infinite-void'],
  ['crossed-fingers-2', fx.handsCrossed[0].src, 'infinite-void'],
  ['absolute-cinema-pose', fx.poseAbsoluteCinema.src, 'absolute-cinema'],
  ['v-sign', fx.handsV[0].src, 'say-cheese'],
  ['open-palm-close', fx.handsOpenPalm[0].src, 'za-warudo'],
  ['open-palm-far', fx.handsOpenAwayFromFace[1].src, null],
  ['thumbs-down', fx.handsThumbsDown[1].src, 'emotional-damage'],
  ['thumbs-down-2', fx.handsThumbsDown[0].src, 'emotional-damage'],
  ['finger-gun', fx.handsFingerGun[3].src, 'deal-with-it'],
  ['finger-gun-2', fx.handsFingerGun[0].src, 'deal-with-it'],
  ['index-up', fx.handsIndexUp[0].src, 'erm-actually'],
  ['hand-over-face', fx.handsOverFace[0].src, 'menacing'],
  ['hand-over-face-2', fx.handsOverFace[3].src, 'menacing'],
  ['finger-at-temple', fx.handRollSafe.src, 'roll-safe'],
  ['desk', fx.posesDesk[0].src, null],
  ['two-palms', fx.handsHoldUp[0].src, 'hold-up'],
  ['two-palms-close', fx.handsHoldUp[1].src, 'hold-up'],
  ['hands-up-wide', fx.handsUpWide[2].src, 'absolute-cinema'],
  ['hands-on-head', fx.posesHandsOnHead[2].src, 'i-cant'],
  ['hands-over-face', fx.handsAtFace[0].src, 'i-cant'],
  ['ok-sign', fx.handsOkay[0].src, 'fairs'],
  ['ok-sign-2', fx.handsOkay[7].src, 'fairs'],
  ['finger-on-lips', fx.handsShush[1].src, 'mewing'],
  ['finger-on-lips-2', fx.handsShush[3].src, 'mewing'],
  ['talking-hands', fx.handsTalking[0].src, null],
  ['heart-hands', fx.handsHeart[0].src, 'heart-hands'],
  ['web-shooter', fx.handsWeb[1].src, 'web-shooter'],
  ['rock-on', fx.handsHorns[0].src, 'rock-on'],   // not sample 5: both arms are up in it, which is also Absolute Cinema's pose
  ['salute', fx.handsSalute[5].src, 'salute'],
  ['thumbs-up', fx.handsThumbsUp[4].src, 'stonks'],
  ['shaka', fx.handsShaka[0].src, 'vibe-check'],
  ['split-fingers', fx.handsVulcan[5].src, 'live-long'],
  ['dab', fx.posesDab[2].src, 'dab'],
  ['flex', fx.posesFlex[1].src, 'flex'],
  ['kiss-face', fx.facesKiss[2].src, 'chefs-kiss'],
  ['jaw-drop', fx.facesJawDrop[1].src, 'jaw-drop'],
  ['side-eye', fx.facesSideEye[0].src, 'side-eye'],
  ['v-sign-2', fx.handsVMore[3].src, 'say-cheese'],
  ['shrug', fx.handsShrug[0].src, 'shrug'],
  ['l-on-forehead', fx.handsLOnForehead[0].src, 'take-the-l'],
  ['folded-arms', fx.posesFoldedArms[0].src, null],
  ['talking-face', fx.facesTalking[2].src, null],
  ['void-on-person', fx.poseAbsoluteCinema.src, 'absolute-cinema', 'infinite-void'],
];

await mkdir(shotsDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let failed = 0;
// E2E_ONLY=<pattern> runs just the checks whose name matches, for a quick look at one area.
const only = process.env.E2E_ONLY ? new RegExp(process.env.E2E_ONLY) : null;
const wanted = (name) => !only || only.test(name);
for (const [name, photo, expected, force] of cases) {
  if (!wanted(name)) continue;
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/demo/?delegate=${delegate}&on=all&src=${encodeURIComponent(`/__photos/${photo}`)}`);
  await page.waitForFunction(() => window.__memecam, null, { timeout: 30000 });
  let active = null;
  if (force) {
    await page.waitForFunction((id) => window.__memecam.active === id, expected, { timeout: 8000 }).catch(() => {});
    await page.keyboard.press('Escape');
    await page.keyboard.press(String(JSON.parse(readFileSync(join(root, 'packs/index.json'))).indexOf(force) + 1));
    await page.waitForTimeout(1800);
    active = (await page.evaluate(() => window.__memecam)).active;
  } else {
    // Long enough for any hold time; then sit 1.5 s into the effect so captions are up.
    await page.waitForFunction(() => window.__memecam.active, null, { timeout: 4000 }).catch(() => {});
    active = (await page.evaluate(() => window.__memecam)).active;
    if (active) await page.waitForTimeout(1500);
  }
  const state = await page.evaluate(() => window.__memecam);
  await page.locator('#out').screenshot({ path: join(shotsDir, `${name}.png`) });
  const want = force ?? expected;
  const ok = active === want && errors.length === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: fired=${active} expected=${want} fps=${state.fps} hands=${state.hands} pose=${state.pose}${state.error ? ` error=${state.error}` : ''}${errors.length ? ` pageerrors=${errors.join(' | ')}` : ''}`);
  await page.close();
}

// A meme that is off by default: its gesture fires nothing until its box is ticked, and the choice is kept.
if (wanted('switches')) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  const url = `${base}/demo/?delegate=${delegate}&src=${encodeURIComponent(`/__photos/${fx.handsIndexUp[0].src}`)}`;
  await page.goto(url);
  await page.waitForFunction(() => window.__memecam, null, { timeout: 30000 });
  const box = page.getByRole('checkbox', { name: 'Erm, Actually on' });
  const firedWhileOff = await page.waitForFunction(() => window.__memecam.active, null, { timeout: 4000 }).then(() => true, () => false);
  const startedOff = !(await box.isChecked()) && !firedWhileOff;
  await box.check();
  const firedWhenOn = await page.waitForFunction(() => window.__memecam.active === 'erm-actually', null, { timeout: 6000 }).then(() => true, () => false);
  await page.reload();
  await page.waitForFunction(() => window.__memecam, null, { timeout: 30000 });
  const kept = await page.getByRole('checkbox', { name: 'Erm, Actually on' }).isChecked();
  const ok = startedOff && firedWhenOn && kept;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} switches: off by default and silent=${startedOff}, fires once ticked=${firedWhenOn}, kept after reload=${kept}`);
  await page.close();
}

// The R key: after a countdown, a few seconds of tracked points are saved as a file, and nothing else.
if (wanted('recording')) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  await page.goto(`${base}/demo/?delegate=${delegate}&src=${encodeURIComponent(`/__photos/${fx.handsV[0].src}`)}`);
  await page.waitForFunction(() => window.__memecam, null, { timeout: 30000 });
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.keyboard.press('r')]);
  const recording = JSON.parse(readFileSync(await download.path()));
  const numbersOnly = (value) => (Array.isArray(value) ? value.every(numbersOnly) : typeof value === 'number');
  const frames = recording.frames ?? [];
  const ok = frames.length > 20 && frames.at(-1).t >= 6000 && frames.some((f) => f.hands.length) && /^overreact-recording-.*\.json$/.test(download.suggestedFilename())
    && frames.every((f) => numbersOnly(f.hands) && (f.pose === null || numbersOnly(f.pose)) && Object.keys(f).sort().join() === 'blend,hands,pose,t');
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} recording: ${frames.length} frames over ${frames.at(-1)?.t} ms saved as ${download.suggestedFilename()}`);
  await page.close();
}

// Layout: with the meme list scrolled to its end, the camera picture is still fully on screen.
for (const [width, height] of wanted('layout') ? [[1400, 800], [1700, 600]] : []) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${base}/demo/?delegate=${delegate}&src=${encodeURIComponent(`/__photos/${fx.posesDesk[0].src}`)}`);
  await page.waitForFunction(() => window.__memecam, null, { timeout: 30000 });
  const m = await page.evaluate(() => {
    document.querySelector('#packs li:last-child').scrollIntoView({ block: 'end' });
    const picture = document.getElementById('out').getBoundingClientRect();
    return { scrolled: Math.round(scrollY), top: Math.round(picture.top), bottom: Math.round(picture.bottom), height: innerHeight };
  });
  const ok = m.scrolled > 0 && m.top >= 0 && m.bottom <= m.height;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} layout ${width}x${height}: list scrolled ${m.scrolled}px, picture at ${m.top}..${m.bottom} of ${m.height}`);
  await page.close();
}
await browser.close();

// Camera path: Chrome plays a clip as its fake camera, so getUserMedia -> video -> tracker runs for real.
// A still clip holds a photo. A seesaw clip cuts the photo down the middle and slides the halves up and
// down in turn, 0.8 s a cycle, so the hand in each half moves the way the 6-7 gesture does.
const FIT = 'scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2';
const still = (photo, clip) => ['-loop', '1', '-i', join(photosDir, photo), '-t', '1', '-r', '10', '-vf', FIT.replaceAll('640', '1280').replaceAll('360', '720'), '-pix_fmt', 'yuv420p', clip];
const seesaw = (photo, clip) => ['-loop', '1', '-i', join(photosDir, photo), '-f', 'lavfi', '-i', 'color=black:s=640x360', '-t', '3.2', '-r', '15', '-filter_complex',
  `[0]${FIT},split[a][b];[a]crop=320:360:0:0[l];[b]crop=320:360:320:0[r];[1][l]overlay=0:'45*sin(2*PI*t/0.8)'[x];[x][r]overlay=320:'-45*sin(2*PI*t/0.8)',format=yuv420p`, clip];
for (const [name, photo, expected, make = still] of [['camera-crossed-fingers', fx.handsCrossed[1].src, 'infinite-void'], ['camera-absolute-cinema', fx.poseAbsoluteCinema.src, 'absolute-cinema'],
  ['camera-six-seven', fx.handsTalking[0].src, 'six-seven', seesaw], ['camera-desk', fx.posesDesk[0].src, null]]) {
  if (!wanted(name)) continue;
  const clip = join(shotsDir, `${name}.y4m`);
  const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...make(photo, clip)]);
  if (made.status !== 0) { console.log(`skip ${name}: ffmpeg not available`); continue; }
  const cam = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${clip}`] });
  const page = await cam.newPage({ viewport: { width: 1400, height: 800 } });
  const outside = [];
  page.on('request', (request) => { if (!request.url().startsWith(base)) outside.push(request.url()); });
  await page.addInitScript(() => { window.__blocked = []; addEventListener('securitypolicyviolation', (e) => window.__blocked.push(e.blockedURI)); });
  await page.goto(`${base}/demo/?delegate=${delegate}&on=all&debug=1`);
  await page.waitForFunction(() => window.__memecam, null, { timeout: 30000 });
  await page.waitForFunction(() => window.__memecam.active, null, { timeout: 5000 }).catch(() => {});
  const state = await page.evaluate(() => window.__memecam);
  if (state.active) await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shotsDir, `${name}.png`) });
  const ok = (state.active ?? null) === expected && !state.error;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: fired=${state.active} expected=${expected} fps=${state.fps}${state.error ? ` error=${state.error}` : ''}`);
  if (name === 'camera-desk') {
    // MediaPipe tries to upload usage metrics to Google every 60 s. The page's policy must stop it.
    await page.waitForTimeout(65000);
    const blocked = await page.evaluate(() => window.__blocked);
    const sealed = blocked.length >= 1 && outside.length === 0;
    if (!sealed) failed++;
    console.log(`${sealed ? 'ok  ' : 'FAIL'} network: ${blocked.length} upload(s) blocked by the page policy (${[...new Set(blocked)].join(', ')}), ${outside.length} request(s) left the machine${outside.length ? `: ${outside.join(', ')}` : ''}`);
  }
  await cam.close();
}
server.close();
process.exit(failed ? 1 : 0);
