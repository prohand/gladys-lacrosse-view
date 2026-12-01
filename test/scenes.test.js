import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { CONFIG, NOW, createFakeClient, spot, status } from './fixtures/lacrosse.js';

async function setup(client = createFakeClient()) {
  const gladys = createFakeGladys({ config: CONFIG });
  const clock = { now: NOW };
  registerHandlers(gladys, { createClient: () => client, now: () => clock.now });
  await gladys.connect();
  return { gladys, client, clock };
}

test('refresh_sensors reads every sensor and publishes the values', async () => {
  const client = createFakeClient();
  client.statuses['dev-cabin'] = status({ Temperature: spot('68', 'degrees_fahrenheit', 600) });
  const { gladys } = await setup(client);
  const ack = await gladys.fake.sceneAction('refresh_sensors', {});
  assert.deepEqual(ack, {
    success: true,
    data: { outputs: { sensors_read: 3, sensors_online: 2, sensors_offline: 1 } },
  });
  const temperature = gladys.externalIds('sensor', 'SN-STATION').feature('temperature');
  assert.equal(gladys.fake.lastState(temperature), 21.37);
});

test('refresh_sensors can target one sensor', async () => {
  const { gladys, client } = await setup();
  const device = gladys.externalIds('sensor', 'SN-CABIN').device;
  const before = client.calls.length;
  const ack = await gladys.fake.sceneAction('refresh_sensors', { device });
  assert.deepEqual(ack.data.outputs, { sensors_read: 1, sensors_online: 1, sensors_offline: 0 });
  assert.deepEqual(client.calls.slice(before), ['readings:dev-cabin']);
});

test('refresh_sensors fails on an unknown sensor', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.sceneAction('refresh_sensors', {
    device: 'ext:test-integration:sensor:gone',
  });
  assert.equal(ack.success, false);
});

test('refresh_sensors never fires a scene trigger, the next poll does', async () => {
  const { gladys, client, clock } = await setup();
  const device = { external_id: gladys.externalIds('sensor', 'SN-STATION').device };
  await gladys.fake.poll(device);
  client.statuses['dev-station'] = status({ Temperature: spot('20', 'degrees_celsius', 200) });
  await gladys.fake.sceneAction('refresh_sensors', {});
  assert.equal(gladys.fake.sceneEvents.length, 0, 'no loop through a scene');
  clock.now += 2 * 60_000;
  await gladys.fake.poll(device);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    ['sensor_offline'],
  );
});
