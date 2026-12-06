// Storyboard page: plays one effect over a still photo, frame by frame at 30 fps, and lays out
// snapshots at the requested times. Driven by test/storyboard.mjs.
//
//   storyboard.html?pack=<pack id>&src=<photo url>&times=200,800,1500,3000
//   storyboard.html?packFile=<url of a pack json>&src=...   for a pack that is not in packs/index.json
//   &mirror=1   draws what the extension shows in your own mirrored preview: the effect on the mirror image

import { createTracker } from '../src/tracker.js';
import { createRenderer, preloadMedia, EFFECTS } from '../src/effects.js';
import { loadPacks } from '../src/packs.js';
import { mirrorSignals } from '../src/mirror.js';

const W = 1280, H = 720;
const params = new URLSearchParams(location.search);

try {
  const pack = params.has('packFile')
    ? await (await fetch(params.get('packFile'))).json()
    : (await loadPacks(EFFECTS)).find((p) => p.id === params.get('pack'));
  if (!pack) throw new Error(`no pack "${params.get('pack')}"`);
  await preloadMedia([pack]);
  const times = (params.get('times') ?? '').split(',').filter(Boolean).map(Number).sort((a, b) => a - b);
  if (!times.length) for (let i = 0; i < 6; i++) times.push(Math.round(pack.durationMs * (0.04 + i * 0.18)));

  // Fit the photo into a camera-shaped frame, padded with black.
  const photo = new Image();
  photo.src = params.get('src');
  await photo.decode();
  const frame = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const scale = Math.min(W / photo.naturalWidth, H / photo.naturalHeight);
  const g = frame.getContext('2d');
  g.fillRect(0, 0, W, H);
  g.drawImage(photo, (W - photo.naturalWidth * scale) / 2, (H - photo.naturalHeight * scale) / 2, photo.naturalWidth * scale, photo.naturalHeight * scale);

  const tracker = await createTracker({ delegate: params.get('delegate') ?? 'GPU' });
  const out = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const renderer = createRenderer(out);
  let signals = tracker.detect(frame, W, H, performance.now());
  const mirror = params.has('mirror');
  const plain = mirror ? createRenderer(document.createElement('canvas')) : renderer;   // holds the mask as tracked
  tracker.segment(frame, performance.now(), (data, w, h) => plain.setMask(data, w, h));
  if (mirror) {
    renderer.setMirroredMask(plain);
    signals = mirrorSignals(signals);
    const copy = await createImageBitmap(frame);
    g.setTransform(-1, 0, 0, 1, W, 0);
    g.drawImage(copy, 0, 0);
  }

  const cost = [];
  let next = 0;
  for (let t = 0; next < times.length; t += 1000 / 30) {
    const started = performance.now();
    renderer.draw(frame, W, H, { pack, elapsed: t }, signals);
    out.getContext('2d').getImageData(0, 0, 1, 1);   // make the browser finish drawing before the clock stops
    cost.push(performance.now() - started);
    while (next < times.length && t >= times[next]) {
      const figure = document.createElement('figure');
      const cell = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
      cell.getContext('2d').drawImage(out, 0, 0, 640, 360);
      const label = document.createElement('figcaption');
      label.textContent = `${pack.id} · ${(times[next] / 1000).toFixed(2)} s`;
      figure.append(cell, label);
      document.getElementById('sheet').append(figure);
      next++;
    }
  }
  const steady = cost.slice(5);   // the first frames pay for one-off setup
  window.__storyboard = {
    done: true, frames: cost.length, hands: signals.hands.length, body: signals.pose !== null,
    avgMs: steady.reduce((a, b) => a + b, 0) / steady.length, maxMs: Math.max(...steady),
  };
} catch (error) {
  console.error(error);
  window.__storyboard = { done: true, error: String(error) };
}
