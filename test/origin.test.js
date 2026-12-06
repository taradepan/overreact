import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromSite } from '../src/origin.js';

const MEET = ['https://meet.google.com/*'];

test('the Meet page may talk to the engine', () => {
  assert.equal(fromSite('https://meet.google.com', MEET), true);
});

test('other sites, look-alike hosts and plain http may not', () => {
  for (const origin of ['https://example.com', 'https://meet.google.com.evil.example', 'https://evil-meet.google.com',
    'https://google.com', 'http://meet.google.com', 'chrome-extension://abcdefghijklmnop']) {
    assert.equal(fromSite(origin, MEET), false, origin);
  }
});

test('an opaque or malformed origin is refused', () => {
  for (const origin of ['null', '', undefined, 'not a url']) assert.equal(fromSite(origin, MEET), false, String(origin));
});

test('a test build may add a local page, on any port', () => {
  const sites = [...MEET, 'http://localhost/*'];
  assert.equal(fromSite('http://localhost:53124', sites), true);
  assert.equal(fromSite('http://127.0.0.1:53124', sites), false);
});
