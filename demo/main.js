// Demo page: camera in, effect out. Same tracker, director and renderer as the extension.
//
// URL options (for testing): ?src=<image url> uses a still image instead of the camera,
// ?delegate=CPU runs the models without the GPU, ?debug=1 shows tracked points, ?on=all (or ?on=<id>,<id>)
// switches on memes that are off by default.
//
// The R key records a few seconds of tracked points to a file, for tuning a gesture (see recorder.js).

import { createTracker } from '../src/tracker.js';
import { createDirector } from '../src/director.js';
import { measureTrigger, usesFace } from '../src/triggers.js';
import { createRenderer, preloadMedia, EFFECTS } from '../src/effects.js';
import { loadPacks } from '../src/packs.js';
import { createRecorder } from './recorder.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const status = (text) => { $('status').textContent = text; };

async function openSource() {
  if (params.has('src')) {
    const image = new Image();
    image.src = params.get('src');
    await image.decode();
    return { element: image, width: image.naturalWidth, height: image.naturalHeight };
  }
  const video = document.createElement('video');
  video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return { element: video, width: video.videoWidth, height: video.videoHeight };
}

// Time to get into position between pressing R and the recording starting.
const RECORD_COUNTDOWN_MS = 3000;

// Saves a finished recording as a file on this machine. Nothing is uploaded.
function saveRecording(recording) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(recording)], { type: 'application/json' }));
  link.download = `overreact-recording-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// One line of live numbers for the debug view, so a gesture that will not fire can be diagnosed.
function describe(m, trigger) {
  if (trigger.any) trigger = m.of;
  if (!m.seen) return { hand: 'no hand in frame', hands: 'two hands not in frame', seesaw: 'two hands not in frame', snap: 'no hand in frame', wave: 'no hand in frame', face: 'no face in frame' }[trigger.type] ?? 'no body in frame';
  const yn = (ok) => (ok ? 'yes' : 'no');
  const toFace = () => (m.near === null ? 'face not tracked' : `${m.near.toFixed(2)} from ${trigger.near.target} (max ${trigger.near.max})`);
  if (trigger.type === 'seesaw') return `${m.flips} of ${trigger.flips} swings`;
  if (trigger.type === 'snap') return `fingers ready ${yn(m.cocked)} · thumb to middle fingertip ${m.pinch.toFixed(2)} (max ${trigger.cocked})`;
  if (trigger.type === 'burst') return `hands at head ${yn(m.atHead)} · farther wrist ${m.reach.toFixed(1)} face widths from nose (start within ${trigger.near}, end beyond ${trigger.far})`;
  if (trigger.type === 'wave') return `${m.turns} of ${trigger.flips} turns`;
  if (trigger.type === 'face') return Object.entries(m.values).map(([name, value]) => `${name} ${value.toFixed(2)} (${name in (trigger.min ?? {}) ? `min ${trigger.min[name]}` : `max ${trigger.max[name]}`})`).join(' · ');
  if (trigger.type === 'hands') {
    const parts = [`both hands ${yn(m.formed)}`];
    if (trigger.maxApart !== undefined) parts.push(`apart ${m.apart.toFixed(1)} (max ${trigger.maxApart})`);
    if (trigger.maxOffset !== undefined) parts.push(`level ${m.offset.toFixed(1)} (max ${trigger.maxOffset})`);
    if (trigger.minLean !== undefined) parts.push(`fingers lean out ${m.leans.map((deg) => `${deg.toFixed(0)}°`).join(' and ')} (${trigger.minLean}° to ${trigger.maxLean}°)`);
    if (trigger.near) parts.push(toFace());
    return parts.join(' · ');
  }
  if (trigger.type === 'hand') {
    const parts = [`fingers ${yn(m.shape)}`];
    if (trigger.straight) parts.push(`straight ${yn(m.straight)}`);
    if (trigger.upright) parts.push(`upright ${yn(m.upright)}`);
    if (trigger.points) parts.push(`pointing ${yn(m.pointing)}`);
    if (trigger.maxTipGap !== undefined) parts.push(`tip gap ${m.gap.toFixed(2)} (max ${trigger.maxTipGap})`);
    if (trigger.minTipGap !== undefined) parts.push(`tip gap ${m.gap.toFixed(2)} (min ${trigger.minTipGap})`);
    if (trigger.minSize !== undefined) parts.push(`size ${m.size.toFixed(2)} (min ${trigger.minSize})`);
    if (trigger.maxPinch !== undefined) parts.push(`pinch ${m.pinch.toFixed(2)} (max ${trigger.maxPinch})`);
    if (trigger.near) parts.push(toFace());
    return parts.join(' · ');
  }
  if (trigger.wristsAtOppositeShoulders !== undefined) return `arms visible ${yn(m.visible)} · wrists at opposite shoulders ${yn(m.crossed)}`;
  const parts = [`arms visible ${yn(m.visible)}`, `wrists up ${yn(m.wristsUp)}`];
  if (trigger.minWristGap !== undefined) parts.push(`wrist gap ${m.wristGap.toFixed(1)} (min ${trigger.minWristGap})`);
  if (m.deg !== null) parts.push(`${m.deg.toFixed(0)}° off (max ${trigger.maxDeg}°)`);
  if (trigger.wristsAboveEars) parts.push(m.wristRise === null ? 'face not tracked' : `wrists ${m.wristRise.toFixed(1)} above ears · ${m.wristReach.toFixed(1)} from nose (max ${trigger.maxWristReach})`);
  return parts.join(' · ');
}

// Which memes are switched on: each pack's own default, then the choices saved in this browser.
function createSwitches() {
  const saved = JSON.parse(localStorage.getItem('memecam.switches') ?? '{}');
  const forced = (params.get('on') ?? '').split(',');
  const isOn = (pack) => forced.includes('all') || forced.includes(pack.id) || (saved[pack.id] ?? pack.defaultOn !== false);
  return { isOn, set(pack, on) { saved[pack.id] = on; localStorage.setItem('memecam.switches', JSON.stringify(saved)); } };
}

// preview(pack) plays a meme now, switched on or not. changed() is called after a switch is flipped.
function buildPanel(packs, switches, preview, changed) {
  for (const [i, pack] of packs.entries()) {
    const row = document.createElement('li');
    row.innerHTML = `<label class="name"><input type="checkbox"><span></span></label><div class="hint"></div><div class="bar"><i></i></div><div class="debug"></div><button type="button"></button>`;
    row.querySelector('.name span').textContent = pack.name;
    row.querySelector('.hint').textContent = pack.hint;
    const box = row.querySelector('input');
    box.checked = switches.isOn(pack);
    box.setAttribute('aria-label', `${pack.name} on`);
    box.onchange = () => { switches.set(pack, box.checked); row.classList.toggle('off', !box.checked); changed(); };
    row.classList.toggle('off', !box.checked);
    // Only the first nine have a number key.
    row.querySelector('button').textContent = i < 9 ? `Preview (key ${i + 1})` : 'Preview';
    row.querySelector('button').onclick = () => preview(pack);
    row.dataset.id = pack.id;
    $('packs').append(row);
  }
}

async function start() {
  status('Loading models…');
  const [packs, tracker] = await Promise.all([loadPacks(EFFECTS), createTracker({ delegate: params.get('delegate') ?? 'GPU' })]);
  const switches = createSwitches();
  let director;
  const applySwitches = () => {
    const on = packs.filter(switches.isOn);
    director = createDirector(on);
    tracker.useFace(on.some((pack) => usesFace(pack.trigger)));
  };
  applySwitches();
  preloadMedia(packs);
  const renderer = createRenderer($('out'));
  buildPanel(packs, switches, (pack) => director.force(pack, performance.now()), applySwitches);

  status('Waiting for camera…');
  const source = await openSource();
  let debug = params.has('debug');
  const recorder = createRecorder();
  let recordAt = null, recording = false;

  addEventListener('keydown', (e) => {
    const now = performance.now();
    if (e.key === 'Escape') director.stop(now);
    else if (e.key === 'd') debug = !debug;
    else if (e.key === 'r' && !e.metaKey && !e.ctrlKey) { if (recordAt === null && !recording) recordAt = now + RECORD_COUNTDOWN_MS; }
    else if (packs[Number(e.key) - 1]) director.force(packs[Number(e.key) - 1], now);
  });
  $('stop').onclick = () => director.stop(performance.now());

  let frames = 0, fpsSince = performance.now(), fps = 0;
  function frame() {
    const now = performance.now();
    const signals = tracker.detect(source.element, source.width, source.height, now);
    const { active, progress } = director.update(signals, now);
    if (recordAt !== null && now >= recordAt) { recorder.start(now); recordAt = null; }
    const recorded = recorder.add(now, signals);
    recording = recorded?.left !== undefined;
    if (recorded?.done) saveRecording(recorded.done);
    if (active) tracker.segment(source.element, now, (data, w, h) => renderer.setMask(data, w, h));
    renderer.draw(source.element, source.width, source.height, active, signals);
    if (debug) renderer.drawLandmarks(signals);

    for (const [i, row] of [...$('packs').children].entries()) {
      row.querySelector('i').style.width = `${(progress[row.dataset.id] ?? 0) * 100}%`;
      row.classList.toggle('on', active?.pack.id === row.dataset.id);
      row.querySelector('.debug').textContent = debug ? describe(measureTrigger(signals, packs[i].trigger, director.recent), packs[i].trigger) : '';
    }
    if (++frames === 30) { fps = Math.round(30000 / (now - fpsSince)); frames = 0; fpsSince = now; }
    const recordNote = recordAt !== null ? `Recording starts in ${Math.ceil((recordAt - now) / 1000)}…`
      : recording ? `● Recording tracked points: ${(recorded.left / 1000).toFixed(1)} s left` : null;
    status(recordNote ?? `${active ? active.pack.name : 'Watching for gestures'} · ${fps || '–'} fps`);
    window.__memecam = { active: active?.pack.id ?? null, progress, fps, hands: signals.hands.length, pose: signals.pose !== null };
    requestAnimationFrame(frame);
  }
  frame();
}

start().catch((error) => {
  console.error(error);
  status(error.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it for this page and reload.' : `Could not start: ${error.message}`);
  window.__memecam = { error: String(error) };
});
