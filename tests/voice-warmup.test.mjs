import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVoiceWarmup } from '../src/lib/voice-warmup.js';

test('wakes the sleeping voice service at most once per gap and only when online', () => {
  const calls = [];
  let clock = 0, online = true;
  const wake = createVoiceWarmup('https://super-content-ap86.onrender.com', {
    fetcher: async url => { calls.push(url); }, now: () => clock, online: () => online,
  });
  assert.equal(wake(), true);
  assert.deepEqual(calls, ['https://super-content-ap86.onrender.com/health']);
  clock = 60 * 1000;
  assert.equal(wake(), false);
  clock = 6 * 60 * 1000;
  online = false;
  assert.equal(wake(), false);
  online = true;
  assert.equal(wake(), true);
  assert.equal(calls.length, 2);
});

test('does not ping services that do not sleep', () => {
  let called = false;
  const wake = createVoiceWarmup('https://voice.example.com', { fetcher: async () => { called = true; }, online: () => true });
  assert.equal(wake(), false);
  assert.equal(called, false);
});
