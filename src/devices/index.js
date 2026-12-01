// -----------------------------------------------------------------------------
// Device helpers.
//
// LaCrosse View has a single device type, the sensor (./sensor.js), built
// from the fields each sensor reports (./fields.js). This module re-exports it
// and holds the poll dispatcher.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';

export {
  DEVICE_TYPE,
  buildSensorDevice,
  readingsToStates,
  lastReadingTime,
  sensorIds,
  unitOf,
} from './sensor.js';
export { FIELDS } from './fields.js';

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 120 s interval does not slip to 180 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher: run `read(device)` at the refresh interval
 * the user chose (`poll_frequency` config, in seconds).
 *
 * Gladys polls a device at a fixed pace, at most once a minute
 * (DEVICE_POLL_FREQUENCIES): the slower interval of the config is applied by
 * skipping the polls in between. Resolves `true` when the device was read,
 * `false` when the poll was skipped. A read that throws is retried at the
 * next poll.
 */
export function createPoller(read, now = Date.now) {
  const lastReads = new Map();
  return async function pollDevice(device, config) {
    const time = now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      time - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await read(device);
    lastReads.set(device.external_id, time);
    return true;
  };
}
