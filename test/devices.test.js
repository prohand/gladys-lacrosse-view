import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { parseSensor, parseStatus } from '../src/lacrosse.js';
import {
  FIELDS,
  buildSensorDevice,
  createPoller,
  readingsToStates,
  sensorIds,
} from '../src/devices/index.js';
import { featureUnit, readingToState } from '../src/devices/fields.js';
import { normalizeConfig } from '../src/config.js';
import { ASSOCIATIONS, LOCATIONS, defaultStatuses, spot, status } from './fixtures/lacrosse.js';

const gladys = createFakeGladys();
const station = parseSensor(ASSOCIATIONS['loc-1'][0], LOCATIONS[0]);
const leak = parseSensor(ASSOCIATIONS['loc-1'][1], LOCATIONS[0]);
const cabin = parseSensor(ASSOCIATIONS['loc-2'][0], LOCATIONS[1]);
const statuses = defaultStatuses();
const readingsOf = (sensor) => parseStatus(statuses[sensor.deviceId]);

const allDevices = (g = gladys) =>
  [station, leak, cabin].map((sensor) => buildSensorDevice(g, sensor, readingsOf(sensor)));

test('Gladys accepts the discovery payload of every sensor', async () => {
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(allDevices(fresh));
  assert.equal(fresh.fake.discoveredDevices.length, 3);
});

test('every feature carries the columns Gladys needs to create it', () => {
  // Gladys stores them NOT NULL: a missing one fails when the user clicks "Add".
  for (const device of allDevices()) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(feature.read_only, true, `${where}: read_only`);
      assert.equal(feature.has_feedback, false, `${where}: has_feedback`);
    }
  }
});

test('every field description builds a valid feature', async () => {
  const sensor = { ...station, fields: Object.keys(FIELDS) };
  const fresh = createFakeGladys();
  const device = buildSensorDevice(fresh, sensor);
  assert.equal(device.features.length, Object.keys(FIELDS).length);
  await fresh.publishDiscoveredDevices([device]);
});

test('sensors are polled every minute, the user interval is applied by the poller', () => {
  for (const device of allDevices()) {
    assert.equal(device.should_poll, true);
    assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  }
});

test('external ids are keyed on the LaCrosse sensor id, never the name', () => {
  const device = buildSensorDevice(gladys, station);
  assert.equal(device.external_id, gladys.externalIds('sensor', 'SN-STATION').device);
  const renamed = buildSensorDevice(gladys, { ...station, name: 'Renamed' });
  assert.equal(renamed.external_id, device.external_id);
  assert.equal(
    device.features[0].external_id,
    gladys.externalIds('sensor', 'SN-STATION').feature('temperature'),
  );
});

test('unknown and unsupported fields are skipped', () => {
  const device = buildSensorDevice(gladys, leak);
  assert.deepEqual(
    device.features.map((f) => f.category),
    [DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR],
  );
});

test('features take the unit the cloud reports', () => {
  const cabinDevice = buildSensorDevice(gladys, cabin, readingsOf(cabin));
  assert.equal(cabinDevice.features[0].unit, DEVICE_FEATURE_UNITS.FAHRENHEIT);
  assert.equal(cabinDevice.features[0].max, 160);
  const withoutReadings = buildSensorDevice(gladys, cabin);
  assert.equal(withoutReadings.features[0].unit, DEVICE_FEATURE_UNITS.CELSIUS);
  assert.equal(
    featureUnit(FIELDS.BarometricPressure, 'inches_of_mercury'),
    DEVICE_FEATURE_UNITS.HECTO_PASCAL,
  );
  // A unit that does not fit the quantity is ignored.
  assert.equal(featureUnit(FIELDS.Temperature, 'millimeters'), DEVICE_FEATURE_UNITS.CELSIUS);
});

test('readings become states in the unit of the feature', () => {
  const states = readingsToStates(gladys, station, readingsOf(station));
  const ids = sensorIds(gladys, station);
  assert.deepEqual(states, [
    { device_feature_external_id: ids.feature('temperature'), state: 21.37 },
    { device_feature_external_id: ids.feature('humidity'), state: 55 },
    { device_feature_external_id: ids.feature('pressure'), state: 1013.2 },
    { device_feature_external_id: ids.feature('wind-speed'), state: 12.5 },
  ]);
});

test('a created feature keeps its unit: the readings are converted to it', () => {
  // The user switched the app to °F after creating the device in °C.
  const fresh = createFakeGladys();
  const device = buildSensorDevice(fresh, cabin);
  fresh.devices = [device];
  const [temperature] = readingsToStates(fresh, cabin, readingsOf(cabin));
  assert.equal(temperature.state, 20);
});

test('readingToState converts units and reads the leak probe and text fields', () => {
  const { CELSIUS, FAHRENHEIT, HECTO_PASCAL, INCH, MILE_PER_HOUR } = DEVICE_FEATURE_UNITS;
  const reading = (value, unit) => ({ value, unit, time: null });
  assert.deepEqual(
    readingToState(FIELDS.Temperature, reading('100', 'degrees_celsius'), FAHRENHEIT),
    {
      state: 212,
    },
  );
  assert.deepEqual(readingToState(FIELDS.HeatIndex, reading(212, null), CELSIUS), { state: 100 });
  assert.deepEqual(readingToState(FIELDS.Rain, reading('25.4', 'millimeters'), INCH), { state: 1 });
  assert.deepEqual(
    readingToState(FIELDS.WindSpeed, reading('16.09344', 'kilometers_per_hour'), MILE_PER_HOUR),
    { state: 10 },
  );
  assert.deepEqual(
    readingToState(FIELDS.BarometricPressure, reading('29.92', 'inches_of_mercury'), HECTO_PASCAL),
    { state: 1013.21 },
  );
  assert.deepEqual(readingToState(FIELDS.WetDry, reading('wet'), null), { state: 1 });
  assert.deepEqual(readingToState(FIELDS.WetDry, reading('Dry'), null), { state: 0 });
  assert.equal(readingToState(FIELDS.WetDry, reading('maybe'), null), null);
  assert.deepEqual(readingToState(FIELDS.Flex, reading(42), null), { text: '42' });
  assert.equal(readingToState(FIELDS.Temperature, reading('n/a'), CELSIUS), null);
  assert.equal(readingToState(FIELDS.Temperature, reading(''), CELSIUS), null);
});

test('the leak state is published as a binary', () => {
  const states = readingsToStates(gladys, leak, parseStatus(status({ WetDry: spot('wet') })));
  assert.deepEqual(states, [
    { device_feature_external_id: sensorIds(gladys, leak).feature('wet-dry'), state: 1 },
  ]);
});

test('the poller reads a device at the refresh interval of the config', async () => {
  let now = 0;
  const reads = [];
  const poll = createPoller(
    async (device) => reads.push(device.external_id),
    () => now,
  );
  const device = { external_id: 'ext:x:sensor:1' };
  const config = normalizeConfig({ poll_frequency: 300 });
  assert.equal(await poll(device, config), true);
  for (let minute = 1; minute < 5; minute += 1) {
    now += 60_000;
    assert.equal(await poll(device, config), false, `skipped at ${minute} min`);
  }
  now += 60_000 - 50;
  assert.equal(await poll(device, config), true, 'read again at 5 min');
  assert.equal(reads.length, 2);
});

test('the poller retries a failed read at the next poll', async () => {
  let now = 0;
  let fail = true;
  const poll = createPoller(
    async () => {
      if (fail) throw new Error('cloud down');
    },
    () => now,
  );
  const device = { external_id: 'ext:x:sensor:1' };
  const config = normalizeConfig();
  await assert.rejects(poll(device, config), /cloud down/);
  fail = false;
  now += 60_000;
  assert.equal(await poll(device, config), true);
});
