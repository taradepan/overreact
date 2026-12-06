import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeStatus } from '../src/status.js';

const now = 100000;
const names = { 'chefs-kiss': "Chef's Kiss" };
const nameOf = (id) => names[id];
const ready = { engine: 'ready', hookSeen: true, lastFrameAt: now - 500, active: null, lastError: null, enabled: true };
const describe = (status, onCount = 3) => describeStatus(status, now, onCount, nameOf);

test('no engine answering: not running in Meet yet', () => {
  assert.deepEqual(describe(undefined), ['Not running in Meet yet.', '', 'Open Google Meet, or reload a Meet tab that was open before installing.']);
});

test('hook not seen: waiting for the camera', () => {
  const [headline, tone] = describe({ ...ready, hookSeen: false });
  assert.equal(headline, 'Waiting for the camera.');
  assert.equal(tone, 'warn');
});

test('engine failed: bad tone, with the error', () => {
  const [headline, tone, , error] = describe({ ...ready, engine: 'failed', lastError: 'no WebGL' });
  assert.equal(headline, 'Engine failed to start.');
  assert.equal(tone, 'bad');
  assert.equal(error, 'no WebGL');
});

test('engine loading: loading models', () => {
  assert.deepEqual(describe({ ...ready, engine: 'loading' }).slice(0, 2), ['Loading models…', 'warn']);
  assert.equal(describe({ ...ready, engine: 'idle' })[0], 'Loading models…');
});

test('no frame for over 2 s: camera is off', () => {
  const [headline, tone, detail] = describe({ ...ready, lastFrameAt: now - 2001 });
  assert.equal(headline, 'Camera is off.');
  assert.equal(tone, '');
  assert.match(detail, /Meet tab/);
});

test('master switch off: paused, neutral tone', () => {
  assert.deepEqual(describe({ ...ready, enabled: false }), ['Paused.', '', 'Effects are switched off.', null]);
});

test('a meme running is shown by its name, not its id', () => {
  const [headline, tone, detail] = describe({ ...ready, active: 'chefs-kiss' });
  assert.equal(headline, 'Working.');
  assert.equal(tone, 'ok');
  assert.equal(detail, "Showing Chef's Kiss.");
});

test('a meme without a known name falls back to its id', () => {
  assert.equal(describe({ ...ready, active: 'brand-new' })[2], 'Showing brand-new.');
});

test('ready with memes on: watching for gestures', () => {
  assert.deepEqual(describe(ready), ['Working.', 'ok', 'Watching for gestures.', null]);
});

test('ready with no memes on: says so', () => {
  assert.deepEqual(describe(ready, 0).slice(0, 3), ['Working.', 'ok', 'No memes are on. Switch some on below.']);
});

test('lastError is passed through', () => {
  assert.equal(describe({ ...ready, lastError: 'boom' })[3], 'boom');
  assert.equal(describe({ ...ready, enabled: false, lastError: 'boom' })[3], 'boom');
  assert.equal(describe({ ...ready, lastFrameAt: 0, lastError: 'boom' })[3], 'boom');
});
