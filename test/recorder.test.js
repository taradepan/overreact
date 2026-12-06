import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRecorder, framesOf } from '../demo/recorder.js';
import { createDirector } from '../src/director.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/landmarks.json', import.meta.url)));
const pack = (id) => JSON.parse(readFileSync(new URL(`../packs/${id}.json`, import.meta.url)));
const pts = (rows) => rows.map(([x, y, z, visibility]) => ({ x, y, z, visibility }));
const crossed = { aspect: fx.handsCrossed[0].aspect, hands: [pts(fx.handsCrossed[0].hand)], pose: null, face: null };
const empty = { aspect: crossed.aspect, hands: [], pose: null, face: null };

// Feeds frames 50 ms apart, starting at "from", until the recorder hands back a finished recording.
function record(recorder, from, signalsAt) {
  recorder.start(from);
  for (let now = from; ; now += 50) {
    const step = recorder.add(now, signalsAt(now - from));
    if (step.done) return step.done;
  }
}

test('a recorder that was not started takes no frames', () => {
  assert.equal(createRecorder().add(0, crossed), null);
});

test('a recording stops by itself and reports the time left until then', () => {
  const recorder = createRecorder({ lengthMs: 1000 });
  recorder.start(5000);
  assert.deepEqual(recorder.add(5000, empty), { left: 1000 });
  assert.deepEqual(recorder.add(5400, empty), { left: 600 });
  const { done } = recorder.add(6000, empty);
  assert.equal(done.frames.length, 3);
  assert.equal(recorder.add(6050, empty), null);
});

test('every frame is kept with its own time, including frames with nothing in view', () => {
  const recording = record(createRecorder({ lengthMs: 400 }), 9000, (t) => (t === 100 ? crossed : empty));
  assert.deepEqual(recording.frames.map((f) => f.t), [0, 50, 100, 150, 200, 250, 300, 350, 400]);
  assert.deepEqual(recording.frames.map((f) => f.hands.length), [0, 0, 1, 0, 0, 0, 0, 0, 0]);
  assert.equal(recording.frames[0].pose, null);
});

test('a recording holds numbers only and survives being saved as text', () => {
  const pose = fx.poseAbsoluteCinema;
  const signals = { aspect: pose.aspect, hands: [], pose: pts(pose.pose), face: { blend: { jawOpen: 0.123456 } } };
  const recording = JSON.parse(JSON.stringify(record(createRecorder({ lengthMs: 100 }), 0, () => signals)));
  const [, replayed] = framesOf(recording)[0];
  assert.equal(replayed.aspect, pose.aspect);
  assert.equal(replayed.pose.length, 33);
  assert.ok(Math.abs(replayed.pose[15].x - pose.pose[15][0]) < 1e-4);
  assert.ok(Math.abs(replayed.pose[15].visibility - pose.pose[15][3]) < 1e-4);
  assert.ok(Math.abs(replayed.face.blend.jawOpen - 0.1235) < 1e-9);
});

test('a replayed recording fires the same meme at the same moment as the live frames did', () => {
  const live = createDirector([pack('infinite-void')]);
  let firedLive = null;
  const recording = record(createRecorder({ lengthMs: 2000 }), 3000, (t) => {
    const signals = t >= 400 ? crossed : empty;
    if (firedLive === null && live.update(signals, t).active) firedLive = t;
    return signals;
  });
  const replay = createDirector([pack('infinite-void')]);
  const firedReplay = framesOf(JSON.parse(JSON.stringify(recording))).find(([now, signals]) => replay.update(signals, now).active)?.[0];
  assert.equal(firedLive, 900);
  assert.equal(firedReplay, firedLive);
});
