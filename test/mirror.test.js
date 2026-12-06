import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mirrorSignals } from '../src/mirror.js';

const pose = Array.from({ length: 33 }, (_, i) => ({ x: i / 100, y: 0.5, z: 0, visibility: 1 }));
const signals = {
  aspect: 16 / 9,
  hands: [[{ x: 0.2, y: 0.3, z: 0.1 }, { x: 0.25, y: 0.35, z: 0 }]],
  pose,
  face: { blend: { eyeLookOutLeft: 0.9, eyeLookOutRight: 0.1, jawOpen: 0.4 } },
};

test('a mirrored picture has every point at the other side', () => {
  const m = mirrorSignals(signals);
  assert.deepEqual(m.hands[0][0], { x: 0.8, y: 0.3, z: 0.1 });
  assert.equal(m.aspect, signals.aspect);
});

test('in a mirror the left eye, ear, shoulder and so on are the right ones', () => {
  const m = mirrorSignals(signals);
  assert.equal(m.pose[0].x, 1 - pose[0].x);        // nose: no pair
  assert.equal(m.pose[2].x, 1 - pose[5].x);        // left eye <- right eye
  assert.equal(m.pose[5].x, 1 - pose[2].x);
  assert.equal(m.pose[7].x, 1 - pose[8].x);        // ears
  assert.equal(m.pose[12].x, 1 - pose[11].x);      // shoulders
  assert.equal(m.pose[31].x, 1 - pose[32].x);      // the last pair
  assert.deepEqual(m.face.blend, { eyeLookOutRight: 0.9, eyeLookOutLeft: 0.1, jawOpen: 0.4 });
});

test('mirroring twice gives the picture back', () => {
  const twice = mirrorSignals(mirrorSignals(signals));
  assert.deepEqual(twice.face, signals.face);
  assert.deepEqual(twice.hands[0][0].y, signals.hands[0][0].y);
  for (let i = 0; i < 33; i++) assert.ok(Math.abs(twice.pose[i].x - pose[i].x) < 1e-12, `point ${i}`);
});

test('nothing tracked stays nothing', () => {
  assert.deepEqual(mirrorSignals({ aspect: 1, hands: [], pose: null, face: null }), { aspect: 1, hands: [], pose: null, face: null });
});
