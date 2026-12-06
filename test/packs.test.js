// Every shipped pack against every labelled sample: a sample must fire its own meme and nothing else.
// This is the guard against one gesture setting off another meme as the library grows.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDirector } from '../src/director.js';
import { matchTrigger, measureTrigger } from '../src/triggers.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const fx = load('./fixtures/landmarks.json');
const packs = load('../packs/index.json').map((id) => load(`../packs/${id}.json`));
const pack = (id) => packs.find((p) => p.id === id);

// Fixtures store [x, y, z(, visibility)] rows; the tracker hands out objects.
const pts = (rows) => rows?.map(([x, y, z, visibility]) => ({ x, y, z, visibility })) ?? null;
// A sample carries everything the tracker found in its photo: every hand, the body when there is one,
// and the face model's expression scores for the samples that test a face meme.
const signalsOf = (s) => ({ aspect: s.aspect, hands: s.hands.map(pts), pose: pts(s.pose), face: s.blend ? { blend: s.blend } : null });

// Holds one sample still for three seconds and reports which meme starts, if any.
function fired(sample) {
  const director = createDirector(packs);
  const signals = signalsOf(sample);
  for (let now = 0; now <= 3000; now += 50) {
    const { active } = director.update(signals, now);
    if (active) return active.pack.id;
  }
  return null;
}

// [fixture key, the one meme it must fire (null: none)]
const expected = [
  ['handsCrossed', 'infinite-void'],
  ['handsV', 'say-cheese'],
  ['handsVMore', 'say-cheese'],
  ['handsShrug', 'shrug'],
  ['handsLOnForehead', 'take-the-l'],
  ['poseAbsoluteCinema', 'absolute-cinema'],
  ['posesDesk', null],
  ['posesArmsStraightUp', null],
  ['handsThumbsDown', 'emotional-damage'],
  ['handsFingerGun', 'deal-with-it'],
  ['handsIndexUp', 'erm-actually'],
  ['handsOverFace', 'menacing'],
  ['handsOpenAwayFromFace', null],
  ['handHanging', null],
  ['handRollSafe', 'roll-safe'],
  ['handsHoldUp', 'hold-up'],
  ['handsUpWide', 'absolute-cinema'],
  ['posesHandsOnHead', 'i-cant'],
  ['handsAtFace', 'i-cant'],
  ['handsOkay', 'fairs'],
  ['handsShush', 'mewing'],
  ['handsTalking', null],
  ['handsHeart', 'heart-hands'],
  ['handsWeb', 'web-shooter'],
  ['handsHorns', 'rock-on'],
  ['handsSalute', 'salute'],
  ['handsThumbsUp', 'stonks'],
  ['handsShaka', 'vibe-check'],
  ['handsVulcan', 'live-long'],
  ['posesDab', 'dab'],
  ['posesFlex', 'flex'],
  ['facesKiss', 'chefs-kiss'],
  ['facesJawDrop', 'jaw-drop'],
  ['facesSideEye', 'side-eye'],
  // People photographed while speaking or laughing: no face meme may fire on them.
  ['facesTalking', null],
  ['facesLaughing', null],
  ['handsRelaxed', null],
  // Thumb and finger not quite touching. A badly tracked V sign measures about the same, so neither counts.
  ['handOkayLoose', null],
  // Known limit: this speaker's hand happens to form a finger gun while he talks.
  ['handTalkingFingerGun', 'deal-with-it'],
];

for (const [key, id] of expected) {
  test(`${key} fires ${id ?? 'nothing'}`, () => {
    for (const sample of [fx[key]].flat()) assert.equal(fired(sample), id, sample.src);
  });
}

test('an open palm fires Za Warudo only when it is close to the camera', () => {
  const [near1, near2, near3, far] = fx.handsOpenPalm;
  for (const sample of [near1, near2, near3]) assert.equal(fired(sample), 'za-warudo', sample.src);
  assert.equal(fired(far), null, far.src);
});

test('every pack in the index is fired by at least one sample', () => {
  // 6-7, The Snap, Mind Blown and Hello There are movements, so no still photo can fire them, and no
  // photo of the Wakanda Forever pose was found: they have their own tests below.
  const covered = new Set([...expected.map(([, id]) => id), 'za-warudo', 'six-seven', 'the-snap', 'mind-blown', 'hello-there', 'wakanda-forever']);
  for (const p of packs) assert.ok(covered.has(p.id), `${p.id} has no sample that fires it`);
});

test('a finger at the temple also looks like a raised finger, so Roll Safe must override it', () => {
  const signals = signalsOf(fx.handRollSafe);
  assert.equal(matchTrigger(signals, pack('erm-actually').trigger), true);
  assert.ok(pack('roll-safe').overrides.includes('erm-actually'));
});

test('a hand over the face that is close to the camera fires Menacing, not Za Warudo', () => {
  // No photo covers this, so put a face right behind a close-up palm: nose at the palm centre, ears level.
  const palm = fx.handsOpenPalm[0];
  const centre = [(palm.hand[0][0] + palm.hand[9][0]) / 2, (palm.hand[0][1] + palm.hand[9][1]) / 2];
  const pose = Array.from({ length: 33 }, () => [centre[0], centre[1], 0, 1]);
  pose[7] = [centre[0] + 0.1, centre[1], 0, 1];
  pose[8] = [centre[0] - 0.1, centre[1], 0, 1];
  const sample = { ...palm, pose };
  assert.equal(matchTrigger(signalsOf(sample), pack('za-warudo').trigger), true);
  assert.equal(fired(sample), 'menacing');
});

test('a hand near the face does not count when the face is not tracked', () => {
  const sample = fx.handsOverFace[0];
  const signals = { ...signalsOf(sample), pose: null };
  assert.equal(matchTrigger(signals, pack('menacing').trigger), false);
  const hidden = { ...signalsOf(sample), pose: pts(sample.pose).map((p, i) => (i === 0 ? { ...p, visibility: 0.1 } : p)) };
  assert.equal(matchTrigger(hidden, pack('menacing').trigger), false);
});

test('two hands around a mug at the mouth do not make a heart', () => {
  // The fingertips meet as in a heart, but the palms are too close together.
  for (const sample of [fx.handsCupAtMouth].flat()) assert.equal(matchTrigger(signalsOf(sample), pack('heart-hands').trigger), false, sample.src);
});

test('a raised hand with the elbow out is a flex only when it is a fist at head height', () => {
  // Open palms, OK signs, V signs and a low pointing fist: the arm alone looks like a flex in all of them.
  for (const sample of fx.posesRaisedHand) assert.equal(matchTrigger(signalsOf(sample), pack('flex').trigger), false, sample.src);
});

test('thumbs up does not fire the thumbs-down meme', () => {
  const flip = (p) => ({ ...p, y: 1 - p.y });
  for (const s of fx.handsThumbsDown) {
    const signals = { aspect: s.aspect, hands: [pts(s.hand).map(flip)], pose: null };
    assert.equal(matchTrigger(signals, pack('emotional-damage').trigger), false, s.src);
  }
});

test('the debug numbers report hand size and distance to the face', () => {
  const size = measureTrigger(signalsOf(fx.handsOpenPalm[0]), pack('za-warudo').trigger).size;
  assert.ok(size > 0.4 && size < 0.5, `size ${size}`);
  const near = measureTrigger(signalsOf(fx.handRollSafe), pack('roll-safe').trigger).near;
  assert.ok(near > 0.3 && near < 0.6, `near ${near}`);
});

test('two palms held wide and high are also the Absolute Cinema pose, so it must override Hold Up', () => {
  for (const sample of fx.handsUpWide) assert.equal(matchTrigger(signalsOf(sample), pack('hold-up').trigger), true, sample.src);
  assert.ok(pack('absolute-cinema').overrides.includes('hold-up'));
});

test('two palms away from the face are not hands over the face', () => {
  for (const sample of fx.handsHoldUp) assert.equal(matchTrigger(signalsOf(sample), pack('i-cant').trigger), false, sample.src);
});

test('hands over the face count even when they hide the face from the tracker', () => {
  const hidden = fx.handsAtFace.filter((s) => !s.pose);
  assert.ok(hidden.length >= 2);
  for (const sample of hidden) assert.equal(matchTrigger(signalsOf(sample), pack('i-cant').trigger), true, sample.src);
});

test('a finger on the lips is also near the temple, so Mewing must override Roll Safe', () => {
  const both = fx.handsShush.filter((s) => matchTrigger(signalsOf(s), pack('roll-safe').trigger));
  assert.ok(both.length >= 3, `${both.length} samples`);
  assert.ok(pack('mewing').overrides.includes('roll-safe'));
});

test('a finger at the temple is not a finger on the lips', () => {
  assert.equal(matchTrigger(signalsOf(fx.handRollSafe), pack('mewing').trigger), false);
});

test('an OK sign near the face also looks like a hand over the face, so Fairs must override Menacing', () => {
  const both = fx.handsOkay.filter((s) => matchTrigger(signalsOf(s), pack('menacing').trigger));
  assert.ok(both.length >= 2, `${both.length} samples`);
  assert.ok(pack('fairs').overrides.includes('menacing'));
});

test('an OK sign close to the camera fires Fairs, not Za Warudo', () => {
  // Enlarge a real OK sign about its wrist until it is as big as a close-up palm.
  const sample = fx.handsOkay[0], [wx, wy] = sample.hands[0][0];
  const hands = [sample.hands[0].map(([x, y, z]) => [wx + (x - wx) * 1.4, wy + (y - wy) * 1.4, z])];
  const close = { ...sample, hands, pose: undefined };
  assert.equal(matchTrigger(signalsOf(close), pack('za-warudo').trigger), true);
  assert.equal(fired(close), 'fairs');
});

// 6-7: two hands weighing up and down. Built from a real two-hand photo, moving each hand in turn.
function seesaw({ swing, periodMs, lengthMs }) {
  const sample = fx.handsHoldUp[0];
  const size = Math.hypot(sample.hands[0][9][0] - sample.hands[0][0][0], sample.hands[0][9][1] - sample.hands[0][0][1]);
  const frames = [];
  for (let now = 0; now <= lengthMs; now += 66) {
    const lift = Math.sin((now / periodMs) * 2 * Math.PI) * swing * size / 2;
    const hands = sample.hands.map((hand, i) => hand.map(([x, y, z]) => [x, y + (i ? lift : -lift), z]));
    frames.push([now, signalsOf({ ...sample, hands })]);
  }
  return frames;
}
function firedBy(frames) {
  const director = createDirector([pack('six-seven')]);
  for (const [now, signals] of frames) if (director.update(signals, now).active) return now;
  return null;
}

test('weighing two hands up and down four times fires 6-7', () => {
  const at = firedBy(seesaw({ swing: 1.6, periodMs: 800, lengthMs: 4000 }));
  assert.ok(at !== null && at > 1000 && at < 2500, `fired at ${at}`);
});

test('two hands held still, or barely moving, never fire 6-7', () => {
  assert.equal(firedBy(seesaw({ swing: 0, periodMs: 800, lengthMs: 6000 })), null);
  assert.equal(firedBy(seesaw({ swing: 0.4, periodMs: 800, lengthMs: 6000 })), null);
});

test('one slow lift and drop does not fire 6-7', () => {
  assert.equal(firedBy(seesaw({ swing: 1.6, periodMs: 800, lengthMs: 900 })), null);
  assert.equal(firedBy(seesaw({ swing: 1.6, periodMs: 6000, lengthMs: 12000 })), null);
});

test('one hand moving alone does not fire 6-7', () => {
  const frames = seesaw({ swing: 1.6, periodMs: 800, lengthMs: 4000 }).map(([now, s]) => [now, { ...s, hands: s.hands.slice(0, 1) }]);
  assert.equal(firedBy(frames), null);
});

// The Snap: thumb pressed on the middle fingertip, then the middle finger slaps down onto the palm.
// No photo or clip of a real snap was available, so these frames are built from a real open hand:
// "cocked" puts the thumb tip on the middle fingertip, "released" folds the middle finger onto the palm.
const snapHand = fx.handsOpenPalm[0];
function snapPose(state, shift = 0) {
  const hand = snapHand.hand.map(([x, y, z]) => [x + shift, y, z]);
  const tip = hand[12].slice();
  if (state !== 'open') hand[4] = tip;
  if (state === 'released') {
    // Fingertip and the joint below it land on the palm, between the wrist and the knuckle.
    hand[12] = [(hand[0][0] + hand[9][0]) / 2, (hand[0][1] + hand[9][1]) / 2, 0];
    hand[11] = [(hand[12][0] + hand[10][0]) / 2, (hand[12][1] + hand[10][1]) / 2, 0];
  }
  if (state === 'fist') {
    // The middle finger curls onto the palm with the thumb still pressed on its tip: a closing hand, no snap.
    hand[12] = [(hand[0][0] + hand[9][0]) / 2, (hand[0][1] + hand[9][1]) / 2, 0];
    hand[11] = [(hand[12][0] + hand[10][0]) / 2, (hand[12][1] + hand[10][1]) / 2, 0];
    hand[4] = hand[12].slice();
  }
  return hand;
}
// steps: [[state, how long in ms, sideways shift], ...]; state null means no hand in frame.
function snapFrames(steps, { extraHand = false } = {}) {
  const frames = [];
  let now = 0;
  for (const [state, ms, shift = 0] of steps) {
    for (const end = now + ms; now < end; now += 66) {
      const hands = state ? [snapPose(state, shift)] : [];
      // A second, still hand whose place in the list changes from frame to frame, as the tracker's can.
      if (extraHand) hands[frames.length % 2 ? 'push' : 'unshift'](fx.handsIndexUp[0].hand);
      frames.push([now, { aspect: snapHand.aspect, hands: hands.map(pts), pose: null }]);
    }
  }
  return frames;
}
function snapFiredBy(frames) {
  const director = createDirector([pack('the-snap')]);
  for (const [now, signals] of frames) if (director.update(signals, now).active) return now;
  return null;
}

test('thumb held on the middle fingertip, then the finger snapping down, fires The Snap', () => {
  const at = snapFiredBy(snapFrames([['open', 400], ['cocked', 400], ['released', 600]]));
  assert.ok(at !== null && at >= 800 && at <= 950, `fired at ${at}`);
});

test('closing the hand into a fist with the thumb still on the middle finger is not a snap', () => {
  assert.equal(snapFiredBy(snapFrames([['open', 400], ['cocked', 400], ['fist', 800]])), null);
});

test('The Snap still fires when the tracker loses the hand for two frames during the snap', () => {
  assert.notEqual(snapFiredBy(snapFrames([['cocked', 400], [null, 132], ['released', 600]])), null);
});

test('The Snap follows the snapping hand when a second hand changes places with it in the list', () => {
  assert.notEqual(snapFiredBy(snapFrames([['cocked', 400], ['released', 600]], { extraHand: true })), null);
});

test('fingers held ready to snap, or held as after a snap, never fire The Snap', () => {
  assert.equal(snapFiredBy(snapFrames([['cocked', 5000]])), null);
  assert.equal(snapFiredBy(snapFrames([['released', 5000]])), null);
});

test('a pinch that opens again without the middle finger folding does not fire The Snap', () => {
  assert.equal(snapFiredBy(snapFrames([['cocked', 400], ['open', 600]])), null);
});

test('a pinch that lasts a single frame does not fire The Snap', () => {
  assert.equal(snapFiredBy(snapFrames([['open', 400], ['cocked', 66], ['released', 600]])), null);
});

test('a hand that reappears somewhere else, or much later, does not fire The Snap', () => {
  assert.equal(snapFiredBy(snapFrames([['cocked', 400], ['released', 600, 0.5]])), null);
  assert.equal(snapFiredBy(snapFrames([['cocked', 400], [null, 600], ['released', 600]])), null);
});

test('still pointing and shushing hands, which hold the thumb on the middle finger, never fire The Snap', () => {
  for (const sample of [...fx.handsIndexUp, ...fx.handsShush]) {
    const signals = signalsOf(sample);
    const frames = Array.from({ length: 45 }, (_, i) => [i * 66, signals]);
    assert.equal(snapFiredBy(frames), null, sample.src);
  }
});

test('a pointing hand that the tracker reads as two raised fingers is not a peace sign', () => {
  for (const sample of fx.handsBentTwoFingers) assert.equal(matchTrigger(signalsOf(sample), pack('say-cheese').trigger), false, sample.src);
});

test('crossed fingers are not a peace sign: the fingertips must be apart', () => {
  for (const sample of fx.handsCrossed) assert.equal(matchTrigger(signalsOf(sample), pack('say-cheese').trigger), false, sample.src);
});

test('a peace sign from a small hand far from the camera is not picked up', () => {
  // Each hand shrunk about its wrist to a fifth: somebody at the back of the room, not the person at the desk.
  const far = (hand) => hand.map(([x, y, z]) => [hand[0][0] + (x - hand[0][0]) * 0.2, hand[0][1] + (y - hand[0][1]) * 0.2, z]);
  for (const sample of fx.handsV) assert.equal(matchTrigger(signalsOf({ ...sample, hands: sample.hands.map(far) }), pack('say-cheese').trigger), false, sample.src);
});

test('open hands held low while talking, or close together, are not a shrug', () => {
  for (const sample of [...fx.handsOpenLowWhileTalking, ...fx.handsOpenCloseTogether]) assert.equal(matchTrigger(signalsOf(sample), pack('shrug').trigger), false, sample.src);
});

test('two palms shown to the camera are Hold Up, never a shrug', () => {
  for (const sample of [...fx.handsHoldUp, ...fx.handsUpWide]) assert.equal(matchTrigger(signalsOf(sample), pack('shrug').trigger), false, sample.src);
  assert.ok(pack('hold-up').overrides.includes('shrug'));
});

test('an L held away from the head is not Take the L', () => {
  for (const sample of fx.handsLAwayFromHead) assert.equal(matchTrigger(signalsOf(sample), pack('take-the-l').trigger), false, sample.src);
});

test('a finger at the lips is not Take the L, even with the thumb out: the hand must be up at the forehead', () => {
  for (const sample of fx.handsShush) assert.equal(matchTrigger(signalsOf(sample), pack('take-the-l').trigger), false, sample.src);
});

test('one finger on the forehead with the thumb tucked in is not an L', () => {
  for (const sample of fx.handsLOnForehead) {
    // Fold the thumb of every hand across the palm, onto the index knuckle.
    const hands = sample.hands.map((hand) => hand.map((point, i) => (i === 3 || i === 4 ? hand[5] : point)));
    assert.equal(matchTrigger(signalsOf({ ...sample, hands }), pack('take-the-l').trigger), false, sample.src);
  }
});

// Wakanda Forever: forearms crossed on the chest, fists at the opposite shoulders. No photo of it was
// found, so the pose is built on a real desk photo: arm points are placed from the middle of the
// shoulders, in shoulder widths (x toward the subject's left, y down).
function withArms(sample, arms) {
  const pose = sample.pose.map((row) => row.slice());
  const [l, r] = [pose[11], pose[12]];
  const centre = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], width = Math.hypot((l[0] - r[0]) * sample.aspect, l[1] - r[1]), side = Math.sign(l[0] - r[0]);
  for (const [index, [x, y]] of Object.entries(arms)) pose[index] = [centre[0] + side * x * width / sample.aspect, centre[1] + y * width, 0, 1];
  return { ...sample, hands: [], pose };
}
const L_ELBOW = 13, R_ELBOW = 14, L_WRIST = 15, R_WRIST = 16;
const crossedOnChest = { [L_ELBOW]: [0.55, 0.75], [R_ELBOW]: [-0.55, 0.75], [L_WRIST]: [-0.4, 0.05], [R_WRIST]: [0.4, 0.05] };

test('forearms crossed on the chest with fists at the shoulders fire Wakanda Forever', () => {
  // One desk photo is taken from the side, shoulders one above the other: the built pose needs them level.
  const facingCamera = fx.posesDesk.filter((s) => Math.abs(s.pose[11][1] - s.pose[12][1]) < Math.abs(s.pose[11][0] - s.pose[12][0]) * s.aspect);
  assert.equal(facingCamera.length, 5);
  for (const desk of facingCamera) assert.equal(fired(withArms(desk, crossedOnChest)), 'wakanda-forever', desk.src);
});

test('folded arms are not Wakanda Forever: the wrists stay down at the elbows', () => {
  for (const sample of fx.posesFoldedArms) assert.equal(matchTrigger(signalsOf(sample), pack('wakanda-forever').trigger), false, sample.src);
  const folded = { [L_ELBOW]: [0.6, 0.8], [R_ELBOW]: [-0.6, 0.8], [L_WRIST]: [-0.3, 0.75], [R_WRIST]: [0.3, 0.7] };
  assert.equal(matchTrigger(signalsOf(withArms(fx.posesDesk[0], folded)), pack('wakanda-forever').trigger), false);
});

test('fists at the shoulders without crossing, or one hidden wrist, are not Wakanda Forever', () => {
  const uncrossed = { ...crossedOnChest, [L_WRIST]: [0.4, 0.05], [R_WRIST]: [-0.4, 0.05] };
  assert.equal(matchTrigger(signalsOf(withArms(fx.posesDesk[0], uncrossed)), pack('wakanda-forever').trigger), false);
  const hidden = withArms(fx.posesDesk[0], crossedOnChest);
  hidden.pose[L_WRIST][3] = 0.1;
  assert.equal(matchTrigger(signalsOf(hidden), pack('wakanda-forever').trigger), false);
});

// Mind Blown: both hands at the head for a moment, then thrown outward. No clip of the movement was
// available, so it is built from real photos of its two ends: hands on the head, then either a photo of
// arms raised wide, or the same person with each wrist moved to "across" face widths to the side of
// the nose and "drop" face widths below it (the default is a little above it).
function thrownWide(sample, across, drop = -0.3) {
  const pose = sample.pose.map((row) => row.slice());
  const [nose, earL, earR] = [pose[0], pose[7], pose[8]], faceWidth = Math.hypot((earL[0] - earR[0]) * sample.aspect, earL[1] - earR[1]);
  for (const [wrist, side] of [[15, Math.sign(earL[0] - earR[0])], [16, -Math.sign(earL[0] - earR[0])]]) {
    pose[wrist] = [nose[0] + side * across * faceWidth / sample.aspect, nose[1] + drop * faceWidth, 0, 1];
  }
  return { ...sample, hands: [], pose };
}
// The same person with each wrist put at its own [across, drop] in face widths from the nose.
function wristsAt(sample, left, right) {
  const pose = sample.pose.map((row) => row.slice());
  const [nose, earL, earR] = [pose[0], pose[7], pose[8]], faceWidth = Math.hypot((earL[0] - earR[0]) * sample.aspect, earL[1] - earR[1]);
  const outward = Math.sign(earL[0] - earR[0]);
  for (const [wrist, side, [across, drop]] of [[15, outward, left], [16, -outward, right]]) {
    pose[wrist] = [nose[0] + side * across * faceWidth / sample.aspect, nose[1] + drop * faceWidth, 0, 1];
  }
  return { ...sample, hands: [], pose };
}
// Steps (for poseFrames) that move both wrists in a straight line from one place to another over "ms",
// one frame at a time, so a rule sees the in-between frames a real arm passes through.
function glide(sample, from, to, ms) {
  const steps = [], count = Math.round(ms / 66);
  for (let i = 1; i <= count; i++) {
    const at = (k) => [from[k][0] + (to[k][0] - from[k][0]) * i / count, from[k][1] + (to[k][1] - from[k][1]) * i / count];
    steps.push([wristsAt(sample, at(0), at(1)), 66]);
  }
  return steps;
}
// steps: [[sample or null (nobody in view), how long in ms], ...] -> [[now, signals], ...]
function poseFrames(steps) {
  const frames = [];
  let now = 0;
  for (const [sample, ms] of steps) {
    for (const end = now + ms; now < end; now += 66) frames.push([now, sample ? signalsOf(sample) : { aspect: 1.5, hands: [], pose: null, face: null }]);
  }
  return frames;
}
function firedIn(frames, ids) {
  const director = createDirector(ids ? ids.map(pack) : packs);
  for (const [now, signals] of frames) {
    const { active } = director.update(signals, now);
    if (active) return [active.pack.id, now];
  }
  return [null, null];
}
const atHead = fx.posesHandsOnHead, wide = fx.poseAbsoluteCinema, desk = fx.posesDesk[0];

test('hands at the head, then thrown wide, fire Mind Blown at the burst, ahead of every other meme', () => {
  for (const head of atHead) {
    for (const out of [wide, thrownWide(head, 3)]) {
      const [id, at] = firedIn(poseFrames([[desk, 300], [head, 330], [out, 1000]]));
      assert.equal(id, 'mind-blown', `${head.src} then ${out.src}`);
      assert.ok(at >= 600 && at <= 800, `fired at ${at}`);
    }
  }
});

test('Mind Blown still fires when the body is lost for two frames during the burst', () => {
  assert.equal(firedIn(poseFrames([[atHead[0], 330], [null, 132], [wide, 600]]), ['mind-blown'])[0], 'mind-blown');
});

test('hands moving from the head to palms held up by the shoulders are not Mind Blown: the arms must go wide', () => {
  for (const head of atHead) {
    for (const up of fx.handsUpWide) assert.equal(firedIn(poseFrames([[head, 330], [up, 1000]]), ['mind-blown'])[0], null, `${head.src} then ${up.src}`);
    assert.equal(firedIn(poseFrames([[head, 330], [thrownWide(head, 2.2), 1000]]), ['mind-blown'])[0], null, head.src);
  }
});

test('hands on the head and then lowered are not Mind Blown', () => {
  for (const head of atHead) assert.equal(firedIn(poseFrames([[head, 330], [desk, 1000]]), ['mind-blown'])[0], null, head.src);
  for (const face of fx.handsAtFace.filter((s) => s.pose)) assert.equal(firedIn(poseFrames([[face, 330], [desk, 1000]]), ['mind-blown'])[0], null, face.src);
});

test('hands that start beside the head, at the chin, or already half way out are not Mind Blown', () => {
  const head = atHead[0];
  // Raised but well clear of the head, then wider still.
  assert.equal(firedIn(poseFrames([[thrownWide(head, 2.3), 330], [thrownWide(head, 3.3), 1000]]), ['mind-blown'])[0], null);
  // Together below the chin, as when thinking or praying, then thrown wide.
  assert.equal(firedIn(poseFrames([[thrownWide(head, 0.5, 1.2), 330], [thrownWide(head, 3), 1000]]), ['mind-blown'])[0], null);
  // At the edge of the head, then only a little farther out.
  assert.equal(firedIn(poseFrames([[thrownWide(head, 2.0), 330], [thrownWide(head, 2.5), 1000]]), ['mind-blown'])[0], null);
  // The same three starts do fire once the hands begin at the head and travel far enough.
  assert.equal(firedIn(poseFrames([[thrownWide(head, 1.2), 330], [thrownWide(head, 3), 1000]]), ['mind-blown'])[0], 'mind-blown');
});

// A burst as a person at a desk does it (measured from a recording of one, then rounded): open hands
// beside the temples, wrists about cheek height, then both swept out to the sides. One arm stays about
// shoulder height, the other swings lower and wider.
const TEMPLES = [[1.8, 0.7], [1.7, 0.5]];

test('hands beside the temples, then swept out to the sides at shoulder height, fire Mind Blown ahead of every other meme', () => {
  for (const head of atHead) {
    const frames = poseFrames([[desk, 300], [wristsAt(head, ...TEMPLES), 330], ...glide(head, TEMPLES, [[3.4, 1.1], [5.2, 3.0]], 400), [wristsAt(head, [3.4, 1.1], [5.2, 3.0]), 600]]);
    assert.equal(firedIn(frames)[0], 'mind-blown', head.src);
  }
});

test('ordinary ways for both hands to leave the head are not Mind Blown', () => {
  const head = atHead[0], both = (across, drop) => [[across, drop], [across, drop]], rest = both(2.5, 4.5);
  const held = (place) => [wristsAt(head, ...place), 330];
  const paths = {
    'dropped straight to the desk': [held(TEMPLES), ...glide(head, TEMPLES, rest, 500)],
    'a headset lifted off and put down': [held(both(1.2, 0.2)), ...glide(head, both(1.2, 0.2), both(2.0, 0.4), 260), ...glide(head, both(2.0, 0.4), both(2.2, 3.0), 400), ...glide(head, both(2.2, 3.0), rest, 260)],
    'run back through the hair and down': [held(both(1.0, -0.8)), ...glide(head, both(1.0, -0.8), both(1.3, 0.6), 400), ...glide(head, both(1.3, 0.6), rest, 500)],
    'lowered in a wide arc, elbows out': [held(TEMPLES), ...glide(head, TEMPLES, both(3.0, 2.2), 330), ...glide(head, both(3.0, 2.2), rest, 330)],
  };
  for (const [name, steps] of Object.entries(paths)) assert.equal(firedIn(poseFrames([...steps, [desk, 600]]), ['mind-blown'])[0], null, name);
});

test('a burst that happened a second ago no longer counts as Mind Blown', () => {
  // The burst can fall inside another meme's run. It must not fire late, once the arms are down again.
  const director = createDirector([]), trigger = pack('mind-blown').trigger;
  const matched = poseFrames([[atHead[0], 330], [wide, 200], [desk, 1000]]).map(([now, signals]) => {
    director.update(signals, now);
    return measureTrigger(signals, trigger, director.recent).matched;
  });
  assert.ok(matched.slice(0, 9).includes(true), 'the burst itself matched');
  assert.equal(matched.at(-1), false);
});

test('arms raised wide without the hands going to the head first are not Mind Blown', () => {
  assert.equal(firedIn(poseFrames([[desk, 400], [wide, 1500]]), ['mind-blown'])[0], null);
  for (const up of fx.handsHoldUp) assert.equal(firedIn(poseFrames([[desk, 400], [up, 800], [desk, 800]]), ['mind-blown'])[0], null, up.src);
});

test('hands only brushing the head, or leaving it long before the arms go wide, are not Mind Blown', () => {
  assert.equal(firedIn(poseFrames([[desk, 300], [atHead[0], 66], [wide, 1000]]), ['mind-blown'])[0], null);
  assert.equal(firedIn(poseFrames([[atHead[0], 330], [desk, 900], [wide, 1000]]), ['mind-blown'])[0], null);
  assert.equal(firedIn(poseFrames([[atHead[0], 2500]]), ['mind-blown'])[0], null);
});

// Hello There: an open hand waved from side to side. Built from a real open hand held away from the
// face, moved sideways by "swing" palm lengths either way, "perSecond" full waves a second.
const waveHand = fx.handsOpenAwayFromFace[0];
// "hidden" is a [from, to] stretch in ms with the hand out of view; "scale" shrinks the hand about its wrist.
function waveFrames({ swing, perSecond, lengthMs, sample = waveHand, others = [], hidden = [0, 0], scale = 1 }) {
  const [wx, wy] = sample.hands[0][0];
  const hand = sample.hands[0].map(([x, y, z]) => [wx + (x - wx) * scale, wy + (y - wy) * scale, z]);
  const palm = Math.hypot((hand[9][0] - hand[0][0]) * sample.aspect, hand[9][1] - hand[0][1]);
  const frames = [];
  for (let now = 0; now <= lengthMs; now += 50) {
    const shift = swing * palm / sample.aspect * Math.sin(2 * Math.PI * perSecond * now / 1000);
    const hands = now >= hidden[0] && now < hidden[1] ? [...others] : [hand.map(([x, y, z]) => [x + shift, y, z]), ...others];
    // The tracker lists hands in no fixed order.
    if (frames.length % 2) hands.reverse();
    frames.push([now, { aspect: sample.aspect, hands: hands.map(pts), pose: pts(sample.pose), face: null }]);
  }
  return frames;
}

test('an open hand waved side to side fires Hello There, ahead of every other meme', () => {
  const [id, at] = firedIn(waveFrames({ swing: 0.6, perSecond: 2, lengthMs: 3000 }));
  assert.equal(id, 'hello-there');
  assert.ok(at >= 500 && at <= 1300, `fired at ${at}`);
});

test('a waving hand is followed when another hand is in view and the tracker swaps their order', () => {
  const other = fx.handsIndexUp[0].hands[0];
  assert.equal(firedIn(waveFrames({ swing: 0.6, perSecond: 2, lengthMs: 3000, others: [other] }), ['hello-there'])[0], 'hello-there');
});

test('an open hand held still, trembling, or moved across once is not a wave', () => {
  assert.equal(firedIn(waveFrames({ swing: 0, perSecond: 2, lengthMs: 4000 }), ['hello-there'])[0], null);
  assert.equal(firedIn(waveFrames({ swing: 0.15, perSecond: 4, lengthMs: 4000 }), ['hello-there'])[0], null);
  assert.equal(firedIn(waveFrames({ swing: 2, perSecond: 0.25, lengthMs: 2000 }), ['hello-there'])[0], null);
  assert.equal(firedIn(waveFrames({ swing: 0.6, perSecond: 0.4, lengthMs: 6000 }), ['hello-there'])[0], null);
  assert.equal(firedIn(waveFrames({ swing: 0.6, perSecond: 0.6, lengthMs: 6000 }), ['hello-there'])[0], null);
});

test('two short waves with the hand out of view in between do not add up to one wave', () => {
  assert.equal(firedIn(waveFrames({ swing: 0.6, perSecond: 2, lengthMs: 1300, hidden: [400, 900] }), ['hello-there'])[0], null);
});

test('a small hand far from the camera waving is not picked up', () => {
  assert.equal(firedIn(waveFrames({ swing: 0.6, perSecond: 2, lengthMs: 3000, scale: 0.5 }), ['hello-there'])[0], null);
});

test('two open palms held still are not a wave, however the tracker orders them', () => {
  for (const sample of fx.handsHoldUp) {
    const frames = waveFrames({ swing: 0, perSecond: 1, lengthMs: 3000, sample, others: [sample.hands[1]] });
    assert.equal(firedIn(frames, ['hello-there'])[0], null, sample.src);
  }
});

test('a pointing finger moved side to side is not a wave: the hand must be open', () => {
  assert.equal(firedIn(waveFrames({ swing: 0.6, perSecond: 2, lengthMs: 3000, sample: fx.handsIndexUp[0] }), ['hello-there'])[0], null);
});
