import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchTrigger, measureTrigger, usesFace } from '../src/triggers.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const fx = load('./fixtures/landmarks.json');
const crossed = load('../packs/infinite-void.json').trigger;
const cinema = load('../packs/absolute-cinema.json').trigger;

// Fixtures store [x, y, z(, visibility)] rows; the tracker hands out objects.
const pts = (rows) => rows.map(([x, y, z, visibility]) => ({ x, y, z, visibility }));
const handSignals = (s, map = (p) => p) => ({ aspect: s.aspect, hands: [pts(s.hand).map(map)], pose: null });
const poseSignals = (s, map = (p) => p) => ({ aspect: s.aspect, hands: [], pose: pts(s.pose).map(map) });

test('crossed index and middle finger matches the Infinite Void trigger', () => {
  for (const s of fx.handsCrossed) assert.equal(matchTrigger(handSignals(s), crossed), true, s.src);
});

test('a V sign does not match the crossed-finger trigger', () => {
  for (const s of fx.handsV) assert.equal(matchTrigger(handSignals(s), crossed), false, s.src);
});

test('an open palm does not match the crossed-finger trigger', () => {
  for (const s of fx.handsOpenPalm) assert.equal(matchTrigger(handSignals(s), crossed), false, s.src);
});

test('crossed fingers pointing down do not match, because the sign must be upright', () => {
  const flip = (p) => ({ ...p, y: 1 - p.y });
  for (const s of fx.handsCrossed) assert.equal(matchTrigger(handSignals(s, flip), crossed), false, s.src);
});

test('no hand in frame does not match a hand trigger', () => {
  assert.equal(matchTrigger({ aspect: 1.78, hands: [], pose: null }, crossed), false);
});

test('the Absolute Cinema pose matches its trigger', () => {
  assert.equal(matchTrigger(poseSignals(fx.poseAbsoluteCinema), cinema), true);
});

test('the Absolute Cinema pose still matches when the camera image is mirrored', () => {
  // In a mirrored image the tracker sees the subject's left arm as a right arm, so from landmark 11
  // on (odd = left, even = right) each left/right pair trades places as well as flipping in x.
  const s = fx.poseAbsoluteCinema;
  const partner = (i) => (i < 11 ? i : i % 2 ? i + 1 : i - 1);
  const pose = pts(s.pose).map((_, i, all) => ({ ...all[partner(i)], x: 1 - all[partner(i)].x }));
  assert.equal(matchTrigger({ aspect: s.aspect, hands: [], pose }, cinema), true);
});

test('sitting at a desk does not match the Absolute Cinema trigger', () => {
  for (const s of fx.posesDesk) assert.equal(matchTrigger(poseSignals(s), cinema), false, s.src);
});

test('arms stretched straight up do not match the Absolute Cinema trigger', () => {
  for (const s of fx.posesArmsStraightUp) assert.equal(matchTrigger(poseSignals(s), cinema), false, s.src);
});

test('a pose with a hidden wrist does not match', () => {
  const hideWrist = (p, i) => (i === 15 ? { ...p, visibility: 0.1 } : p);
  const s = fx.poseAbsoluteCinema;
  const signals = { aspect: s.aspect, hands: [], pose: pts(s.pose).map(hideWrist) };
  assert.equal(matchTrigger(signals, cinema), false);
});

test('no body in frame does not match a pose trigger', () => {
  assert.equal(matchTrigger({ aspect: 1.78, hands: [], pose: null }, cinema), false);
});

// Hand-built poses: shoulders level at y 0.5, one arm straight up, the other straight out sideways.
const armPose = ({ lElbow, lWrist, rElbow, rWrist }) => {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  Object.assign(pose[11], { x: 0.6 }); Object.assign(pose[12], { x: 0.4 });
  Object.assign(pose[13], lElbow); Object.assign(pose[15], lWrist);
  Object.assign(pose[14], rElbow); Object.assign(pose[16], rWrist);
  return { aspect: 1, hands: [], pose };
};
const leftUpRightOut = { type: 'pose', limbs: [[0, -1], [0, -1], [-1, 0], [-1, 0]], maxDeg: 20, holdMs: 500 };

test('a one-sided pose matches its template', () => {
  const signals = armPose({ lElbow: { x: 0.6, y: 0.3 }, lWrist: { x: 0.6, y: 0.1 }, rElbow: { x: 0.2, y: 0.5 }, rWrist: { x: 0.0, y: 0.5 } });
  assert.equal(matchTrigger(signals, leftUpRightOut), true);
});

test('a one-sided pose also matches when done with the opposite arms, as a mirrored camera shows it', () => {
  const signals = armPose({ lElbow: { x: 0.8, y: 0.5 }, lWrist: { x: 1.0, y: 0.5 }, rElbow: { x: 0.4, y: 0.3 }, rWrist: { x: 0.4, y: 0.1 } });
  assert.equal(matchTrigger(signals, leftUpRightOut), true);
});

test('a one-sided pose does not match when both arms hang down', () => {
  const signals = armPose({ lElbow: { x: 0.6, y: 0.7 }, lWrist: { x: 0.6, y: 0.9 }, rElbow: { x: 0.4, y: 0.7 }, rWrist: { x: 0.4, y: 0.9 } });
  assert.equal(matchTrigger(signals, leftUpRightOut), false);
});

test('crossed fingers measure a smaller fingertip gap than any V sign', () => {
  const gap = (s) => measureTrigger(handSignals(s), crossed).gap;
  const widestCrossed = Math.max(...fx.handsCrossed.map(gap));
  const narrowestV = Math.min(...fx.handsV.map(gap));
  assert.ok(widestCrossed < 0.5, `crossed gap ${widestCrossed}`);
  assert.ok(narrowestV > 1.5, `V gap ${narrowestV}`);
});

test('a trigger can ask for spread fingertips: V signs match it, crossed fingers do not', () => {
  const spread = { type: 'hand', extended: ['index', 'middle'], folded: ['ring', 'pinky'], minTipGap: 1.5 };
  for (const s of fx.handsV) assert.equal(matchTrigger(handSignals(s), spread), true, s.src);
  for (const s of fx.handsCrossed) assert.equal(matchTrigger(handSignals(s), spread), false, s.src);
});

test('a trigger can ask for straight fingers, which tells a V sign from a pointing hand tracked as two fingers', () => {
  const spread = { type: 'hand', extended: ['index', 'middle'], folded: ['ring', 'pinky'], minTipGap: 1.5 };
  const signals = (s) => ({ aspect: s.aspect, hands: s.hands.map(pts), pose: null });
  // A finger at the lips, a finger gun and a finger at the chin: the hidden middle finger is guessed half bent.
  for (const s of fx.handsBentTwoFingers) {
    assert.equal(matchTrigger(signals(s), spread), true, s.src);
    assert.equal(matchTrigger(signals(s), { ...spread, straight: ['index', 'middle'] }), false, s.src);
  }
  for (const s of [...fx.handsV, ...fx.handsVMore]) assert.equal(matchTrigger(signals(s), { ...spread, straight: ['index', 'middle'] }), true, s.src);
});

test('a pose that is exactly the template measures 0 degrees off', () => {
  const signals = armPose({ lElbow: { x: 0.6, y: 0.3 }, lWrist: { x: 0.6, y: 0.1 }, rElbow: { x: 0.2, y: 0.5 }, rWrist: { x: 0.0, y: 0.5 } });
  assert.ok(measureTrigger(signals, leftUpRightOut).deg < 0.01);
});

test('both arms hanging down measure 135 degrees off an up-and-out template', () => {
  const signals = armPose({ lElbow: { x: 0.6, y: 0.7 }, lWrist: { x: 0.6, y: 0.9 }, rElbow: { x: 0.4, y: 0.7 }, rWrist: { x: 0.4, y: 0.9 } });
  assert.ok(Math.abs(measureTrigger(signals, leftUpRightOut).deg - 135) < 0.01);
});

test('measuring with nothing in frame reports not seen', () => {
  assert.deepEqual(measureTrigger({ aspect: 1, hands: [], pose: null }, crossed), { matched: false, seen: false });
  assert.deepEqual(measureTrigger({ aspect: 1, hands: [], pose: null }, leftUpRightOut), { matched: false, seen: false });
});

// Face triggers read expression numbers worked out from the face model's scores (0 to 1 each).
const faceSignals = (blend) => ({ aspect: 1.78, hands: [], pose: null, face: blend && { blend } });
const calm = { jawOpen: 0.02, eyeLookOutLeft: 0.1, eyeLookInRight: 0.1, eyeLookInLeft: 0.1, eyeLookOutRight: 0.1, browOuterUpLeft: 0.05, browOuterUpRight: 0.05, mouthSmileLeft: 0.1, mouthSmileRight: 0.1 };

test('a face trigger matches once every listed expression reaches its minimum', () => {
  const jawDrop = { type: 'face', min: { jawOpen: 0.55, browUp: 0.3 } };
  assert.equal(matchTrigger(faceSignals({ ...calm, jawOpen: 0.8, browOuterUpLeft: 0.6, browOuterUpRight: 0.5 }), jawDrop), true);
  assert.equal(matchTrigger(faceSignals({ ...calm, jawOpen: 0.8 }), jawDrop), false, 'mouth open, brows down');
  assert.equal(matchTrigger(faceSignals(calm), jawDrop), false);
});

test('a face trigger fails when an expression is above its maximum', () => {
  const jawDrop = { type: 'face', min: { jawOpen: 0.55 }, max: { smile: 0.4 } };
  assert.equal(matchTrigger(faceSignals({ ...calm, jawOpen: 0.8 }), jawDrop), true);
  assert.equal(matchTrigger(faceSignals({ ...calm, jawOpen: 0.8, mouthSmileLeft: 0.9, mouthSmileRight: 0.8 }), jawDrop), false, 'a laugh is not a jaw drop');
});

test('side eye needs both eyes turned the same way', () => {
  const sideEye = { type: 'face', min: { sideEye: 0.7 } };
  assert.equal(matchTrigger(faceSignals({ ...calm, eyeLookOutLeft: 0.9, eyeLookInRight: 0.8 }), sideEye), true);
  assert.equal(matchTrigger(faceSignals({ ...calm, eyeLookInLeft: 0.8, eyeLookOutRight: 0.9 }), sideEye), true, 'the other way');
  assert.equal(matchTrigger(faceSignals({ ...calm, eyeLookOutLeft: 0.9 }), sideEye), false, 'one eye only');
});

test('a face trigger does not match, and reports nothing seen, when no face is tracked', () => {
  const sideEye = { type: 'face', min: { sideEye: 0.7 } };
  for (const signals of [faceSignals(null), { aspect: 1.78, hands: [], pose: null }]) {
    assert.deepEqual(measureTrigger(signals, sideEye), { matched: false, seen: false });
  }
});

test('usesFace tells whether a trigger reads the face, alone or as one of several alternatives', () => {
  assert.equal(usesFace({ type: 'face', min: { jawOpen: 0.5 } }), true);
  assert.equal(usesFace({ any: [{ type: 'hand' }, { type: 'face', min: { jawOpen: 0.5 } }] }), true);
  assert.equal(usesFace({ type: 'hand', extended: ['index'] }), false);
});

test('pursed lips are read from the pucker score', () => {
  const kiss = { type: 'face', min: { pucker: 0.7 } };
  assert.equal(matchTrigger(faceSignals({ ...calm, mouthPucker: 0.9 }), kiss), true);
  assert.equal(matchTrigger(faceSignals({ ...calm, mouthPucker: 0.3 }), kiss), false);
});
