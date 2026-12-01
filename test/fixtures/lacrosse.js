// Fixtures shaped like the LaCrosse View cloud answers, and a fake client
// standing in for src/lacrosse.js in the service tests (no network).

import { parseSensor, parseStatus } from '../../src/lacrosse.js';

export const NOW = Date.parse('2026-12-01T12:00:00Z');
export const nowSeconds = (minutesAgo = 0) => Math.round((NOW - minutesAgo * 60_000) / 1000);

export const LOCATIONS = [
  { id: 'loc-1', name: 'Home' },
  { id: 'loc-2', name: 'Cabin' },
];

// `sensorAssociations` items, as the gateway sends them.
export const ASSOCIATIONS = {
  'loc-1': [
    {
      id: 'dev-station',
      name: 'Garden station',
      sensor: {
        id: 'SN-STATION',
        type: { name: 'LTV-WSDTH04' },
        fields: ['Temperature', 'Humidity', 'BarometricPressure', 'WindSpeed', 'NotSupported'],
        permissions: { read: true },
      },
    },
    {
      id: 'dev-leak',
      name: 'Basement leak probe',
      sensor: {
        id: 'SN-LEAK',
        type: { name: 'LTV-WL1' },
        fields: ['WetDry', 'Mystery'],
        permissions: { read: true },
      },
    },
  ],
  'loc-2': [
    {
      id: 'dev-cabin',
      name: 'Cabin thermometer',
      sensor: {
        id: 'SN-CABIN',
        type: { name: 'LTV-TH3' },
        fields: ['Temperature', 'Humidity'],
        permissions: { read: true },
      },
    },
  ],
};

export const status = (current) => ({ data: { current } });
export const spot = (value, unit, minutesAgo = 1) => ({
  spot: { value, time: nowSeconds(minutesAgo) },
  unit,
});

// `status` answers, keyed by association id.
export function defaultStatuses() {
  return {
    'dev-station': status({
      Temperature: spot('21.37', 'degrees_celsius'),
      Humidity: spot('55', 'relative_humidity'),
      BarometricPressure: spot('1013.2', 'hectopascals'),
      WindSpeed: spot('12.5', 'kilometers_per_hour'),
    }),
    'dev-leak': status({ WetDry: spot('dry', 'wet_dry') }),
    'dev-cabin': status({
      Temperature: spot('68', 'degrees_fahrenheit'),
      Humidity: spot('40', 'relative_humidity'),
    }),
  };
}

/** Fake LaCrosseClient: the cloud answers come from editable maps. */
export function createFakeClient({ statuses = defaultStatuses(), fail = null } = {}) {
  const client = {
    statuses,
    fail,
    calls: [],
    async getLocations() {
      client.calls.push('locations');
      if (client.fail) throw client.fail;
      return LOCATIONS;
    },
    async getSensors(location) {
      client.calls.push(`sensors:${location.id}`);
      if (client.fail) throw client.fail;
      return (ASSOCIATIONS[location.id] ?? []).map((item) => parseSensor(item, location));
    },
    async getReadings(sensor) {
      client.calls.push(`readings:${sensor.deviceId}`);
      if (client.fail) throw client.fail;
      return parseStatus(client.statuses[sensor.deviceId] ?? { error: 'no_readings' });
    },
  };
  return client;
}

export const CONFIG = { email: 'me@example.com', password: 'secret', poll_frequency: 120 };
