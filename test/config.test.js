import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, isConfigured } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values over the defaults, trimmed', () => {
  const config = normalizeConfig({
    email: ' me@example.com ',
    password: ' pw ',
    location: ' Home ',
  });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.password, ' pw ', 'a password is never trimmed');
  assert.equal(config.location, 'Home');
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ poll_frequency: '600', offline_minutes: '30' });
  assert.equal(config.poll_frequency, 600);
  assert.equal(config.offline_minutes, 30);
});

test('normalizeConfig keeps the numbers within the manifest bounds', () => {
  const config = normalizeConfig({ poll_frequency: 5, offline_minutes: 99999 });
  assert.equal(config.poll_frequency, 60);
  assert.equal(config.offline_minutes, 1440);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 120);
});

test('isConfigured needs both the email and the password', () => {
  assert.equal(isConfigured(normalizeConfig()), false);
  assert.equal(isConfigured(normalizeConfig({ email: 'a@b.c' })), false);
  assert.equal(isConfigured(normalizeConfig({ email: 'a@b.c', password: 'x' })), true);
});
