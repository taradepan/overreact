import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, NONE, isOn, toggled, arranged, matches } from '../src/switches.js';

const stonks = { id: 'stonks', name: 'Stonks', hint: 'Point up with one finger' };
const shrug = { id: 'shrug', name: 'Shrug', hint: 'Both palms up beside your shoulders', defaultOn: false };
const sixSeven = { id: 'six-seven', name: '6-7', hint: 'Seesaw both hands', defaultOn: false };
const dab = { id: 'dab', name: 'Dab', hint: 'Bury your face in one elbow' };
const onIds = (packs, state) => packs.filter((pack) => isOn(pack, state)).map((pack) => pack.id);

test('with nothing stored, a meme follows its own default', () => {
  assert.deepEqual(onIds([stonks, shrug], DEFAULTS), ['stonks']);
  assert.deepEqual(onIds([stonks, shrug], {}), ['stonks']);
});

test('a switch flipped by hand wins over the default, either way', () => {
  const state = toggled(toggled(DEFAULTS, 'stonks', false), 'shrug', true);
  assert.deepEqual(onIds([stonks, shrug], state), ['shrug']);
  assert.deepEqual(onIds([stonks, shrug], toggled(state, 'stonks', true)), ['stonks', 'shrug']);
});

test('after All Off, only memes switched on by hand are on', () => {
  assert.deepEqual(onIds([stonks, shrug, dab], NONE), []);
  const picked = toggled(NONE, 'dab', true);
  assert.deepEqual(onIds([stonks, shrug, dab], picked), ['dab']);
  assert.deepEqual(onIds([stonks, shrug, dab], toggled(picked, 'dab', false)), []);
});

test('after All Off, a meme added by a later update stays off', () => {
  const picked = toggled(NONE, 'dab', true);
  const added = { id: 'brand-new', name: 'Brand New', hint: 'Wave' };   // on by default
  assert.equal(isOn(added, picked), false);
  assert.equal(isOn(added, DEFAULTS), true);
});

test('flipping a switch leaves the state it started from untouched', () => {
  const before = { off: ['dab'], on: [], only: false };
  toggled(before, 'dab', true);
  assert.deepEqual(before, { off: ['dab'], on: [], only: false });
});

test('the list shows memes that are on first, each group by name', () => {
  const state = toggled(DEFAULTS, 'six-seven', true);
  assert.deepEqual(arranged([stonks, shrug, sixSeven, dab], state).map((pack) => pack.name), ['6-7', 'Dab', 'Stonks', 'Shrug']);
});

test('search looks in the name and in the gesture, ignoring case and outer spaces', () => {
  assert.equal(matches(stonks, ' STON '), true);
  assert.equal(matches(dab, 'elbow'), true);
  assert.equal(matches(dab, 'finger'), false);
  assert.equal(matches(dab, '  '), true);
});
