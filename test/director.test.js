import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDirector } from '../src/director.js';

// A trigger that reads a plain flag, so these tests cover timing only.
const pack = (id, holdMs = 500, durationMs = 3000) => ({ id, trigger: { type: 'flag', flag: id, holdMs }, durationMs });
const match = (signals, trigger) => Boolean(signals[trigger.flag]);
const make = () => createDirector([pack('a'), pack('b')], { match, cooldownMs: 1000 });

test('an effect starts only after the gesture is held for the full hold time', () => {
  const d = make();
  assert.equal(d.update({ a: true }, 0).active, null);
  assert.equal(d.update({ a: true }, 499).active, null);
  assert.equal(d.update({ a: true }, 500).active.pack.id, 'a');
});

test('a gesture that breaks before the hold time starts counting again from zero', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({}, 300);
  d.update({ a: true }, 400);
  assert.equal(d.update({ a: true }, 800).active, null);
  assert.equal(d.update({ a: true }, 900).active.pack.id, 'a');
});

test('hold progress is reported between 0 and 1', () => {
  const d = make();
  d.update({ a: true }, 0);
  assert.equal(d.update({ a: true }, 250).progress.a, 0.5);
  assert.equal(d.update({ a: true }, 250).progress.b, 0);
});

test('an effect ends after its duration and reports elapsed time while active', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({ a: true }, 500);
  assert.equal(d.update({}, 2000).active.elapsed, 1500);
  assert.equal(d.update({}, 3500).active, null);
});

test('a second gesture cannot interrupt a running effect', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({ a: true }, 500);
  d.update({ b: true }, 600);
  assert.equal(d.update({ b: true }, 1200).active.pack.id, 'a');
});

test('still holding the gesture when the effect ends does not fire it again', () => {
  const d = make();
  for (let t = 0; t <= 10000; t += 100) d.update({ a: true }, t);
  assert.equal(d.update({ a: true }, 10100).active, null);
});

test('after releasing and waiting out the cooldown the gesture fires again', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({ a: true }, 500);
  d.update({}, 3500);            // effect over, cooldown until 4500
  d.update({ a: true }, 3600);
  assert.equal(d.update({ a: true }, 4200).active, null);   // held 600 ms, but still cooling down
  d.update({}, 4600);
  d.update({ a: true }, 4700);
  assert.equal(d.update({ a: true }, 5200).active.pack.id, 'a');
});

test('stop ends the running effect at once', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({ a: true }, 500);
  d.stop(600);
  assert.equal(d.update({}, 601).active, null);
});

test('force starts an effect without any gesture', () => {
  const d = make();
  d.force('b', 100);
  assert.equal(d.update({}, 150).active.pack.id, 'b');
});

test('a single dropped tracking frame does not reset the hold', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({ a: true }, 200);
  d.update({}, 233);                       // tracker lost the hand for one frame
  d.update({ a: true }, 266);
  assert.equal(d.update({ a: true }, 500).active.pack.id, 'a');
});

test('a dropped frame while the gesture is still held after an effect does not count as a release', () => {
  const d = make();
  const fired = [];
  for (let t = 0; t <= 12000; t += 100) {
    const { active } = d.update(t === 5000 ? {} : { a: true }, t);
    if (active && t > 3500) fired.push(t);
  }
  assert.deepEqual(fired, []);
});

test('a preview can start a pack that is not in the director\'s list, such as one switched off', () => {
  const d = make();
  d.force(pack('off'), 0);
  assert.equal(d.update({}, 100).active.pack.id, 'off');
});

test('a pack that overrides another keeps the other from counting while both gestures match', () => {
  const d = createDirector([pack('a', 300), { ...pack('b', 600), overrides: ['a'] }], { match, cooldownMs: 1000 });
  d.update({ a: true, b: true }, 0);
  const mid = d.update({ a: true, b: true }, 400);
  assert.equal(mid.active, null);
  assert.equal(mid.progress.a, 0);
  assert.equal(d.update({ a: true, b: true }, 600).active.pack.id, 'b');
});

test('an overridden pack still fires by itself', () => {
  const d = createDirector([pack('a', 300), { ...pack('b', 600), overrides: ['a'] }], { match, cooldownMs: 1000 });
  d.update({ a: true }, 0);
  assert.equal(d.update({ a: true }, 300).active.pack.id, 'a');
});

test('a trigger with no hold time fires on its first matching frame and reports whole progress', () => {
  const d = createDirector([pack('a', 0)], { match });
  assert.equal(d.update({}, 0).progress.a, 0);
  const first = d.update({ a: true }, 100);
  assert.equal(first.active.pack.id, 'a');
  assert.equal(first.progress.a, 1);
});

test('the matcher is handed the recent frames, newest last, for triggers that are movements', () => {
  let seen = null;
  const d = createDirector([pack('a')], { match: (signals, trigger, recent) => { seen = recent; return false; } });
  d.update({ n: 1 }, 0);
  d.update({ n: 2 }, 1000);
  assert.deepEqual(seen.map((frame) => [frame.now, frame.signals.n]), [[0, 1], [1000, 2]]);
  d.update({ n: 3 }, 10000);
  assert.deepEqual(seen.map((frame) => frame.signals.n), [3]);
});

test('asking for the running effect is not a look at the gesture: a held gesture does not fire again afterwards', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({ a: true }, 500);
  // Frames drawn on a picture where the gesture cannot be seen ask only what is running.
  for (let now = 600; now < 3500; now += 100) assert.equal(d.current(now).pack.id, 'a');
  assert.equal(d.current(3200).elapsed, 2700);
  assert.equal(d.current(3500), null);
  for (let now = 3600; now < 9000; now += 100) assert.equal(d.update({ a: true }, now).active, null);
});

test('stop starts the cooldown, so a gesture held through it does not fire until the cooldown is over', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.force('b', 400);
  d.stop(450);                              // cooldown until 1450; the gesture was never released
  d.update({ a: true }, 500);
  assert.equal(d.update({ a: true }, 1400).active, null);   // held 900 ms, but still cooling down
  assert.equal(d.update({ a: true }, 1450).active.pack.id, 'a');
});

test('force while another effect runs replaces it', () => {
  const d = make();
  d.update({ a: true }, 0);
  d.update({ a: true }, 500);
  d.force('b', 700);
  assert.equal(d.update({}, 800).active.pack.id, 'b');
  assert.equal(d.update({}, 800).active.elapsed, 100);
});

test('force with nothing to show does nothing and does not throw', () => {
  const d = make();
  assert.doesNotThrow(() => d.force(undefined, 0));
  assert.equal(d.update({}, 10).active, null);
  d.force('a', 20);
  d.force(undefined, 30);
  assert.equal(d.update({}, 40).active.pack.id, 'a');
});
