import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LaCrosseApiError,
  LaCrosseAuthError,
  LaCrosseClient,
  parseSensor,
  parseStatus,
} from '../src/lacrosse.js';
import { ASSOCIATIONS, LOCATIONS, status, spot, NOW } from './fixtures/lacrosse.js';

// A fetch stand-in: routes by URL, records every request. No network.
function fakeFetch(routes) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, ...options });
    for (const [pattern, handler] of routes) {
      if (url.includes(pattern)) {
        const { status: code = 200, body } = await handler(url, options, calls);
        return { ok: code >= 200 && code < 300, status: code, json: async () => body };
      }
    }
    throw new Error(`unexpected request ${url}`);
  };
  fetch.calls = calls;
  return fetch;
}

const login = () => ({ body: { idToken: 'token-1', expiresIn: '3600' } });

test('login posts the credentials to Firebase and keeps the token', async () => {
  const fetch = fakeFetch([['verifyPassword', login]]);
  const client = new LaCrosseClient({ email: 'me@example.com', password: 'pw', fetch });
  await client.login();
  assert.equal(client.token, 'token-1');
  const [call] = fetch.calls;
  assert.equal(call.method, 'POST');
  assert.deepEqual(JSON.parse(call.body), {
    email: 'me@example.com',
    password: 'pw',
    returnSecureToken: true,
  });
  assert.equal(call.headers['User-Agent'], 'okhttp/5.0.0-alpha.11');
});

test('a refused login is an auth error that never contains the password', async () => {
  const fetch = fakeFetch([
    ['verifyPassword', () => ({ status: 400, body: { error: { message: 'INVALID_PASSWORD' } } })],
  ]);
  const client = new LaCrosseClient({ email: 'me@example.com', password: 'hunter2', fetch });
  await assert.rejects(client.login(), (err) => {
    assert.ok(err instanceof LaCrosseAuthError);
    assert.match(err.message, /INVALID_PASSWORD/);
    assert.doesNotMatch(err.message, /hunter2/);
    return true;
  });
});

test('missing credentials fail without any request', async () => {
  const fetch = fakeFetch([]);
  const client = new LaCrosseClient({ email: '', password: '', fetch });
  await assert.rejects(client.getLocations(), LaCrosseAuthError);
  assert.equal(fetch.calls.length, 0);
});

test('a network failure is an API error', async () => {
  const client = new LaCrosseClient({
    email: 'a',
    password: 'b',
    fetch: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  await assert.rejects(client.login(), LaCrosseApiError);
});

test('locations and sensors are read with the bearer token', async () => {
  const fetch = fakeFetch([
    ['verifyPassword', login],
    ['/locations', () => ({ body: { items: LOCATIONS } })],
    ['/sensorAssociations', () => ({ body: { items: ASSOCIATIONS['loc-1'] } })],
  ]);
  const client = new LaCrosseClient({ email: 'a', password: 'b', fetch });
  const locations = await client.getLocations();
  assert.deepEqual(locations, LOCATIONS);
  const sensors = await client.getSensors(locations[0]);
  assert.equal(sensors.length, 2);
  assert.deepEqual(sensors[0].fields, [
    'Temperature',
    'Humidity',
    'BarometricPressure',
    'WindSpeed',
  ]);
  const authorized = fetch.calls.filter((call) => call.headers.Authorization);
  assert.equal(authorized.length, 2);
  assert.ok(authorized.every((call) => call.headers.Authorization === 'Bearer token-1'));
  assert.ok(authorized[1].url.includes('/location/loc-1/sensorAssociations'));
  // One login for both requests.
  assert.equal(fetch.calls.filter((call) => call.url.includes('verifyPassword')).length, 1);
});

test('the token is renewed after 55 minutes, and once on a 401', async () => {
  let now = NOW;
  let tokens = 0;
  let refuseNext = false;
  const fetch = fakeFetch([
    ['verifyPassword', () => ({ body: { idToken: `token-${++tokens}` } })],
    [
      '/locations',
      () => {
        if (refuseNext) {
          refuseNext = false;
          return { status: 401, body: {} };
        }
        return { body: { items: [] } };
      },
    ],
  ]);
  const client = new LaCrosseClient({ email: 'a', password: 'b', fetch, now: () => now });
  await client.getLocations();
  now += 30 * 60_000;
  await client.getLocations();
  assert.equal(tokens, 1, 'still valid after 30 min');
  now += 26 * 60_000;
  await client.getLocations();
  assert.equal(tokens, 2, 'renewed after 56 min');
  refuseNext = true;
  await client.getLocations();
  assert.equal(tokens, 3, 'renewed on a 401');
});

test('getReadings reads the status of the association', async () => {
  const fetch = fakeFetch([
    ['verifyPassword', login],
    [
      'ref.user-device.dev-1/status',
      () => ({ body: status({ Temperature: spot('21.5', 'degrees_celsius', 2) }) }),
    ],
  ]);
  const client = new LaCrosseClient({ email: 'a', password: 'b', fetch, timeZone: 'Europe/Paris' });
  const readings = await client.getReadings({ deviceId: 'dev-1', name: 'x' });
  assert.equal(readings.Temperature.value, '21.5');
  assert.equal(readings.Temperature.unit, 'degrees_celsius');
  assert.equal(readings.Temperature.time, NOW - 2 * 60_000);
  assert.ok(fetch.calls[1].url.endsWith('tz=Europe%2FParis'));
});

test('a sensor without readings is empty, another error status throws', async () => {
  let answer = { status: 404, body: { error: 'no_readings' } };
  const fetch = fakeFetch([
    ['verifyPassword', login],
    ['/status', () => answer],
  ]);
  const client = new LaCrosseClient({ email: 'a', password: 'b', fetch });
  assert.deepEqual(await client.getReadings({ deviceId: 'd', name: 'x' }), {});
  answer = { status: 500, body: {} };
  await assert.rejects(client.getReadings({ deviceId: 'd', name: 'x' }), LaCrosseApiError);
});

test('parseStatus keeps the fields that carry a value', () => {
  assert.deepEqual(parseStatus({ error: 'no_readings' }), {});
  assert.throws(() => parseStatus({ error: 'boom' }), LaCrosseApiError);
  const readings = parseStatus(
    status({
      Temperature: { spot: { value: 2 }, unit: 'degrees_celsius' },
      Humidity: null,
      Rain: { spot: null },
    }),
  );
  assert.deepEqual(readings, { Temperature: { value: 2, unit: 'degrees_celsius', time: null } });
});

test('parseSensor keeps the stable ids, the model and the read permission', () => {
  const sensor = parseSensor(ASSOCIATIONS['loc-1'][0], LOCATIONS[0]);
  assert.equal(sensor.deviceId, 'dev-station');
  assert.equal(sensor.sensorId, 'SN-STATION');
  assert.equal(sensor.model, 'LTV-WSDTH04');
  assert.equal(sensor.canRead, true);
  assert.deepEqual(sensor.location, { id: 'loc-1', name: 'Home' });
  const denied = parseSensor(
    { id: 'x', name: 'n', sensor: { id: 'y', permissions: { read: false } } },
    LOCATIONS[0],
  );
  assert.equal(denied.canRead, false);
  assert.deepEqual(denied.fields, []);
});
