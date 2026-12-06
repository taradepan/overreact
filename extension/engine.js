// The engine frame: hidden in the Meet page, but running on the extension's origin. The page hook
// sends camera frames in; this replies with which effect is on and, while one runs, the drawn frame.

import { createTracker } from '../src/tracker.js';
import { createDirector } from '../src/director.js';
import { usesFace } from '../src/triggers.js';
import { createRenderer, preloadMedia, EFFECTS } from '../src/effects.js';
import { mirrorSignals } from '../src/mirror.js';
import { loadPacks } from '../src/packs.js';
import { isOn } from '../src/switches.js';
import { fromSite } from '../src/origin.js';

const canvas = new OffscreenCanvas(1280, 720);
const renderer = createRenderer(canvas);
// Meet shows you your own picture mirrored, which would mirror an effect's text. For that preview
// the effect is drawn a second time, on the mirror image of the frame: shown mirrored again by the
// page, you look as you always do there and the text reads right.
const selfCanvas = new OffscreenCanvas(1280, 720);
const selfRenderer = createRenderer(selfCanvas);
const flipped = new OffscreenCanvas(1280, 720);
const NOT_READY_PAUSE_MS = 500;   // loading or switched off: the hook checks back this often
const SWITCHES = ['enabled', 'off', 'on', 'only'];
const status = { engine: 'idle', hookSeen: false, lastFrameAt: 0, active: null, lastError: null, blockedRequests: 0 };

// The tracking library (MediaPipe) tries to upload usage figures to Google once a minute. A request to
// anywhere but the extension's own files is refused here, before it starts. The manifest's policy is
// the second lock: it stops whatever does not pass through fetch. Both count what they stop.
const ownFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  if (new URL(input instanceof Request ? input.url : input, location.href).origin === location.origin) return ownFetch(input, init);
  status.blockedRequests++;
  return Promise.reject(new TypeError('Overreact does not connect to other sites'));
};
addEventListener('securitypolicyviolation', (event) => { if (event.violatedDirective.startsWith('connect-src')) status.blockedRequests++; });

// MediaPipe writes its start-up notes as warnings and errors. Chrome lists every one on the
// extension's Errors page, where they would bury a real fault. These three are dropped; all else is kept.
const NOTES = /OpenGL error checking is disabled|Using NORM_RECT without IMAGE_DIMENSIONS|Created TensorFlow Lite XNNPACK delegate/;
for (const level of ['warn', 'error']) {
  const write = console[level].bind(console);
  console[level] = (...args) => { if (typeof args[0] !== 'string' || !NOTES.test(args[0])) write(...args); };
}

let settings = { enabled: true };   // plus the popup's switches: see src/switches.js
let allPacks = [], director = null, tracker = null, loading = null;

const rebuild = () => {
  const on = allPacks.filter((pack) => isOn(pack, settings));
  director = createDirector(on);
  tracker.useFace(on.some((pack) => usesFace(pack.trigger)));
};

// Models are only loaded once a camera is actually in use.
function load() {
  loading ??= (async () => {
    status.engine = 'loading';
    const stored = await chrome.storage.local.get(SWITCHES);
    settings = { ...settings, ...stored };
    [allPacks, tracker] = await Promise.all([loadPacks(EFFECTS), createTracker()]);
    rebuild();
    preloadMedia(allPacks);
    // First use of a model compiles its GPU program: do it now, so the first real effect does not stall.
    const blank = new OffscreenCanvas(640, 360);
    blank.getContext('2d').fillRect(0, 0, 640, 360);
    tracker.detect(blank, 640, 360, performance.now());
    tracker.segment(blank, performance.now(), () => {});
    status.engine = 'ready';
  })().catch((error) => { status.engine = 'failed'; status.lastError = String(error); throw error; });
  return loading;
}

chrome.storage.onChanged.addListener((changes) => {
  const changed = SWITCHES.filter((key) => changes[key]);
  for (const key of changed) settings[key] = changes[key].newValue;
  if (director && changed.length) rebuild();   // a rebuild ends the running effect, so not for unrelated keys
});

function onFrame(message, reply) {
  const { id, bitmap, compose, gestures } = message;
  const now = performance.now();
  Object.assign(status, { hookSeen: true, lastFrameAt: Date.now() });
  if (message.pageError) status.lastError = `page: ${String(message.pageError).slice(0, 200)}`;   // the page wrote this text: keep it short

  if (status.engine !== 'ready' || !settings.enabled) {
    bitmap.close();
    status.active = null;
    return reply({ memecam: 'result', id, active: null, pauseMs: NOT_READY_PAUSE_MS });
  }
  const { width, height } = bitmap;
  const signals = tracker.detect(bitmap, width, height, now);
  // A frame Meet has already processed may hide the hand: it is drawn on, but is not a gesture check.
  const active = gestures ? director.update(signals, now).active : director.current(now);
  status.active = active?.pack.id ?? null;
  if (!compose || !active) {
    bitmap.close();
    return reply({ memecam: 'result', id, active: status.active });
  }
  tracker.segment(bitmap, now, (data, w, h) => renderer.setMask(data, w, h));
  renderer.draw(bitmap, width, height, active, signals);
  const composed = canvas.transferToImageBitmap();
  reply({ memecam: 'result', id, active: status.active, bitmap: composed }, [composed]);
  // The call's frame has gone out: the preview's picture must not hold it up.
  if (message.selfView) reply(...selfView(bitmap, width, height, active, signals));
  bitmap.close();
}

// -> the message for the page, and what to hand over with it. The picture is null when it could not
// be drawn, so the page stops waiting for one.
function selfView(bitmap, width, height, active, signals) {
  try {
    if (flipped.width !== width || flipped.height !== height) { flipped.width = width; flipped.height = height; }
    const f = flipped.getContext('2d');
    f.setTransform(-1, 0, 0, 1, width, 0);
    f.drawImage(bitmap, 0, 0, width, height);
    selfRenderer.setMirroredMask(renderer);
    selfRenderer.draw(flipped, width, height, active, mirrorSignals(signals));
    const picture = selfCanvas.transferToImageBitmap();
    return [{ memecam: 'selfView', bitmap: picture }, [picture]];
  } catch (error) {
    status.lastError = String(error);
    return [{ memecam: 'selfView', bitmap: null }];
  }
}

// Only the pages this extension runs on may talk to the engine. Read from the manifest, so a test
// build that also runs on a local page stays in step.
const SITES = chrome.runtime.getManifest().web_accessible_resources[0].matches;

addEventListener('message', (event) => {
  if (event.source !== parent || !event.data?.memecam || !fromSite(event.origin, SITES)) return;
  const reply = (message, transfer = []) => parent.postMessage(message, event.origin, transfer);
  const message = event.data;
  try {
    if (message.memecam === 'hello') {
      status.hookSeen = true;
      load().then(() => reply({ memecam: 'ready' }), () => {});
    } else if (message.memecam === 'frame') {
      if (message.bitmap instanceof ImageBitmap) onFrame(message, reply);   // anything else did not come from the hook
    } else if (message.memecam === 'stop') {
      director?.stop(performance.now());
    }
  } catch (error) {
    status.lastError = String(error);
    message.bitmap?.close();
    if (message.memecam === 'frame') reply({ memecam: 'result', id: message.id, active: null });
  }
});

// The popup talks to the engine directly. Its messages reach every open Meet tab, so a preview
// plays only in the tab the user is looking at.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.memecam === 'status') respond({ ...status, enabled: settings.enabled });
  else if (message?.memecam === 'force' && document.visibilityState === 'visible') director?.force(allPacks.find((pack) => pack.id === message.id), performance.now());
  else if (message?.memecam === 'stop') director?.stop(performance.now());
});
