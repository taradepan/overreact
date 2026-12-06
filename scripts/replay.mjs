// Replays a recording made with the R key on the demo page through the same matching code the camera
// uses, and prints which meme fires when. Name pack ids to also print the numbers behind their triggers
// for every frame, to see why a gesture did or did not match.
//
//   node scripts/replay.mjs <recording.json> [pack id ...]
//
// Every pack takes part, including the ones that are switched off by default.

import { readFileSync } from 'node:fs';
import { createDirector } from '../src/director.js';
import { measureTrigger } from '../src/triggers.js';
import { framesOf } from '../demo/recorder.js';

const [file, ...ids] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/replay.mjs <recording.json> [pack id ...]'); process.exit(2); }

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const packs = load('../packs/index.json').map((id) => load(`../packs/${id}.json`));
const unknown = ids.filter((id) => !packs.some((pack) => pack.id === id));
if (unknown.length) { console.error(`no such pack: ${unknown.join(', ')}`); process.exit(2); }

const frames = framesOf(JSON.parse(readFileSync(file)));
const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
const share = (count) => `${Math.round(100 * count / frames.length)}%`;
const lengthMs = frames.at(-1)[0];
console.log(`${frames.length} frames over ${seconds(lengthMs)} (${Math.round(frames.length / (lengthMs / 1000))} fps)`
  + ` · a hand in ${share(frames.filter(([, s]) => s.hands.length).length)} of frames, two hands in ${share(frames.filter(([, s]) => s.hands.length > 1).length)},`
  + ` body in ${share(frames.filter(([, s]) => s.pose).length)}, face scores in ${share(frames.filter(([, s]) => s.face).length)}`);

// Numbers are shortened, and lists of numbers dropped, so one frame fits on one line.
const brief = (m) => Object.entries(m).filter(([key, value]) => key !== 'of' && (typeof value !== 'object' || value === null || key === 'values'))
  .map(([key, value]) => `${key}=${typeof value === 'number' ? value.toFixed(2) : key === 'values' ? JSON.stringify(value) : value}`).join(' ');

const director = createDirector(packs);
let showing = null, fired = 0;
for (const [now, signals] of frames) {
  const { active } = director.update(signals, now);
  const id = active?.pack.id ?? null;
  if (id && id !== showing) { console.log(`${seconds(now)}  FIRES ${id}`); fired++; }
  showing = id;
  for (const pack of packs.filter((p) => ids.includes(p.id))) console.log(`${seconds(now)}  ${pack.id}: ${brief(measureTrigger(signals, pack.trigger, director.recent))}`);
}
if (!fired) console.log('nothing fired');
