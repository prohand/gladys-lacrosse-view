// End-to-end: the handlers of src/app.js on the SDK's fake Gladys, with a fake
// LaCrosse cloud (test/fixtures/lacrosse.js). No network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { LaCrosseApiError, LaCrosseAuthError } from '../src/lacrosse.js';
import { SCENE_TRIGGERS } from '../src/service.js';
import { CONFIG, NOW, createFakeClient, spot, status } from './fixtures/lacrosse.js';

async function setup({ config = CONFIG, client = createFakeClient() } = {}) {
  const gladys = createFakeGladys({ config });
  const clock = { now: NOW };
  const service = registerHandlers(gladys, { createClient: () => client, now: () => clock.now });
  await gladys.connect();
  const deviceId = (sensorId) => gladys.externalIds('sensor', sensorId).device;
  const featureId = (sensorId, key) => gladys.externalIds('sensor', sensorId).feature(key);
  return { gladys, service, client, clock, deviceId, featureId };
}

test('on connection, the sensors of every location are published and the status is OK', async () => {
  const { gladys } = await setup();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.name),
    ['Garden station', 'Basement leak probe', 'Cabin thermometer'],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('the location setting imports only the matching location', async () => {
  const { gladys } = await setup({ config: { ...CONFIG, location: 'cabin' } });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.name),
    ['Cabin thermometer'],
  );
});

test('an unknown location is reported with the available ones', async () => {
  const { gladys } = await setup({ config: { ...CONFIG, location: 'Office' } });
  const { connected, message } = gladys.fake.connectionStatus;
  assert.equal(connected, false);
  assert.match(message.en, /Office.*Home, Cabin/);
  assert.ok(message.fr && message.de && message.es);
});

test('without credentials, nothing is requested and the user is told what to fill in', async () => {
  const client = createFakeClient();
  const { gladys } = await setup({ config: {}, client });
  assert.equal(client.calls.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /email and password/);
});

test('refused credentials show a login error', async () => {
  const client = createFakeClient({ fail: new LaCrosseAuthError('INVALID_PASSWORD') });
  const { gladys } = await setup({ client });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /refused/);
});

test('a poll publishes the values of the polled sensor', async () => {
  const { gladys, deviceId, featureId } = await setup();
  const ack = await gladys.fake.poll({ external_id: deviceId('SN-STATION') });
  assert.deepEqual(ack, { success: true });
  assert.equal(gladys.fake.lastState(featureId('SN-STATION', 'temperature')), 21.37);
  assert.equal(gladys.fake.lastState(featureId('SN-STATION', 'humidity')), 55);
  assert.equal(gladys.fake.lastState(featureId('SN-STATION', 'pressure')), 1013.2);
  assert.equal(gladys.fake.lastState(featureId('SN-LEAK', 'wet-dry')), undefined, 'not polled');
});

test('polls follow the refresh interval of the config', async () => {
  const { gladys, client, clock, deviceId } = await setup();
  const device = { external_id: deviceId('SN-CABIN') };
  const reads = () => client.calls.filter((c) => c === 'readings:dev-cabin').length;
  const before = reads();
  await gladys.fake.poll(device);
  clock.now += 60_000;
  await gladys.fake.poll(device);
  assert.equal(reads() - before, 1, 'skipped one minute later');
  clock.now += 60_000;
  await gladys.fake.poll(device);
  assert.equal(reads() - before, 2, 'read again after 120 s');
});

test('a stale reading is not published as a new value', async () => {
  const client = createFakeClient();
  client.statuses['dev-cabin'] = status({
    Temperature: spot('68', 'degrees_fahrenheit', 90),
    Humidity: spot('40', 'relative_humidity', 1),
  });
  const { gladys, deviceId, featureId } = await setup({ client });
  await gladys.fake.poll({ external_id: deviceId('SN-CABIN') });
  assert.equal(gladys.fake.lastState(featureId('SN-CABIN', 'temperature')), undefined);
  assert.equal(gladys.fake.lastState(featureId('SN-CABIN', 'humidity')), 40);
});

test('a sensor going silent fires sensor_offline, then sensor_online when it is back', async () => {
  const { gladys, client, clock, deviceId } = await setup();
  const device = { external_id: deviceId('SN-STATION') };
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read is only a baseline');

  // 61 minutes without a new reading.
  clock.now += 61 * 60_000;
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  const [offline] = gladys.fake.sceneEvents;
  assert.equal(offline.key, SCENE_TRIGGERS.SENSOR_OFFLINE);
  assert.deepEqual(offline.data, {
    device: device.external_id,
    sensor_name: 'Garden station',
    minutes_without_reading: 62,
  });

  // Still offline: no second event.
  clock.now += 3 * 60_000;
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 1);

  client.statuses['dev-station'] = status({
    Temperature: {
      spot: { value: '19', time: Math.round(clock.now / 1000) },
      unit: 'degrees_celsius',
    },
  });
  clock.now += 3 * 60_000;
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 2);
  assert.equal(gladys.fake.sceneEvents[1].key, SCENE_TRIGGERS.SENSOR_ONLINE);
  assert.deepEqual(gladys.fake.sceneEvents[1].data, {
    device: device.external_id,
    sensor_name: 'Garden station',
  });
});

test('a broken cloud connection fires cloud_connection_lost once, and recovers', async () => {
  const { gladys, client, clock, deviceId } = await setup();
  const device = { external_id: deviceId('SN-STATION') };
  await gladys.fake.poll(device);

  client.fail = new LaCrosseApiError('LaCrosse View cloud unreachable: ETIMEDOUT');
  clock.now += 2 * 60_000;
  const ack = await gladys.fake.poll(device);
  assert.equal(ack.success, false);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.equal(gladys.fake.sceneEvents[0].key, SCENE_TRIGGERS.CLOUD_CONNECTION_LOST);
  assert.equal(gladys.fake.sceneEvents[0].data.reason, 'unreachable');

  clock.now += 2 * 60_000;
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'one event per transition');

  client.fail = null;
  clock.now += 2 * 60_000;
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('a refused password fires cloud_connection_lost with the auth reason', async () => {
  const { gladys, client, clock, deviceId } = await setup();
  await gladys.fake.poll({ external_id: deviceId('SN-CABIN') });
  client.fail = new LaCrosseAuthError('INVALID_PASSWORD');
  clock.now += 2 * 60_000;
  await gladys.fake.poll({ external_id: deviceId('SN-CABIN') });
  assert.equal(gladys.fake.sceneEvents[0].data.reason, 'auth');
});

test('the scan request re-reads the account', async () => {
  const { gladys, client } = await setup({ config: { ...CONFIG, location: 'Home' } });
  const before = client.calls.length;
  assert.deepEqual(await gladys.fake.scanRequest(), undefined);
  assert.ok(client.calls.length > before);
  assert.equal(gladys.fake.discoveredDevices.length, 2);
});

test('a config update reconnects with the new account', async () => {
  const created = [];
  const gladys = createFakeGladys({ config: CONFIG });
  registerHandlers(gladys, {
    createClient: (config) => {
      created.push(config.email);
      return createFakeClient();
    },
    now: () => NOW,
  });
  await gladys.connect();
  await gladys.fake.configUpdated({ ...CONFIG, email: 'other@example.com' });
  assert.deepEqual(created, ['me@example.com', 'other@example.com']);
  assert.ok(gladys.fake.widgetRefreshes.length > 0, 'the widget is nudged');
});

test('the test_connection action counts the sensors', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /3 sensor\(s\) found/);
  assert.ok(ack.data.message.fr && ack.data.message.de && ack.data.message.es);
});

test('the test_connection action explains a missing configuration', async () => {
  const { gladys } = await setup({ config: {} });
  const ack = await gladys.fake.action('test_connection', {});
  assert.match(ack.data.message.en, /email and password/);
});

test('side-by-side polls before the first load share one account listing', async () => {
  const client = createFakeClient({ fail: new LaCrosseApiError('down') });
  const { gladys, deviceId } = await setup({ client });
  client.fail = null;
  const before = client.calls.filter((c) => c === 'locations').length;
  await Promise.all(
    ['SN-STATION', 'SN-CABIN', 'SN-LEAK'].map((id) =>
      gladys.fake.poll({ external_id: deviceId(id) }),
    ),
  );
  assert.equal(client.calls.filter((c) => c === 'locations').length - before, 1);
});
