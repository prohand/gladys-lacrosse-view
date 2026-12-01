// -----------------------------------------------------------------------------
// Device type: LACROSSE VIEW SENSOR
//
// One Gladys device per sensor of the account (thermo-hygrometer, weather
// station, wind or rain gauge, leak probe...), with one read-only feature per
// measurement the sensor supports (see ./fields.js). The values come from the
// cloud: the devices are polled (see createPoller in ./index.js).
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { FIELDS, featureUnit, readingToState } from './fields.js';

export const DEVICE_TYPE = 'sensor';

const logger = createLogger({ name: DEVICE_TYPE });

// Field names already reported as unsupported, so the log is not repeated at
// every discovery.
const reportedUnknownFields = new Set();

/** External ids of a sensor, keyed on the LaCrosse sensor id (never a label). */
export function sensorIds(gladys, sensor) {
  return gladys.externalIds(DEVICE_TYPE, sensor.sensorId);
}

/** The known fields of a sensor, in the order the cloud lists them. */
export function supportedFields(sensor) {
  return sensor.fields.filter((name) => {
    if (FIELDS[name]) {
      return true;
    }
    if (!reportedUnknownFields.has(name)) {
      reportedUnknownFields.add(name);
      logger.warn(`Unsupported LaCrosse field "${name}" (model ${sensor.model}): skipped`);
    }
    return false;
  });
}

/**
 * Discovery payload of a sensor. `readings` (optional, see parseStatus) give
 * the units the user chose in the LaCrosse View app.
 */
export function buildSensorDevice(gladys, sensor, readings = {}) {
  const ids = sensorIds(gladys, sensor);
  return {
    name: sensor.name,
    external_id: ids.device,
    // Gladys polls at most once a minute; the user's refresh interval is
    // applied by the poll dispatcher (createPoller), so it can change without
    // re-creating the devices.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    params: [
      { name: 'model', value: sensor.model || 'unknown' },
      { name: 'location', value: sensor.location.name || sensor.location.id },
    ],
    features: supportedFields(sensor).map((name) => {
      const field = FIELDS[name];
      const unit = featureUnit(field, readings[name]?.unit);
      const [min, max] = field.range[unit] ?? Object.values(field.range)[0];
      return {
        name: field.name,
        external_id: ids.feature(field.key),
        category: field.category,
        type: field.type,
        ...(unit ? { unit } : {}),
        min,
        max,
        read_only: true,
        has_feedback: false,
        keep_history: field.quantity !== 'text',
      };
    }),
  };
}

/**
 * Unit of a feature as Gladys knows it: the created device wins (its unit was
 * fixed when the user added it), the discovery payload otherwise.
 */
export function unitOf(gladys, featureExternalId, discoveredUnit) {
  for (const device of gladys.devices ?? []) {
    const feature = device.features?.find((f) => f.external_id === featureExternalId);
    if (feature) {
      return feature.unit ?? null;
    }
  }
  return discoveredUnit ?? null;
}

/**
 * States to publish for a set of readings: one per supported field that has
 * a readable value, converted to the unit of the feature.
 */
export function readingsToStates(gladys, sensor, readings) {
  const ids = sensorIds(gladys, sensor);
  const states = [];
  for (const name of supportedFields(sensor)) {
    const reading = readings[name];
    if (!reading) {
      continue;
    }
    const field = FIELDS[name];
    const featureId = ids.feature(field.key);
    const target = unitOf(gladys, featureId, featureUnit(field, reading.unit));
    const state = readingToState(field, reading, target);
    if (state) {
      states.push({ device_feature_external_id: featureId, ...state });
    }
  }
  return states;
}

/** Time (ms) of the most recent reading of a sensor, or null. */
export function lastReadingTime(readings) {
  const times = Object.values(readings)
    .map((reading) => reading.time)
    .filter((time) => Number.isFinite(time));
  return times.length > 0 ? Math.max(...times) : null;
}
