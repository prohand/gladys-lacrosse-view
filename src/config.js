// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. The SDK fetches it (`getConfig()`) and
// notifies every change (`onConfigUpdated()`). This module provides the
// defaults and normalizes the received object.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  email: '',
  password: '',
  // Name or id of the LaCrosse View location to import; empty: all of them.
  location: '',
  // Seconds between two reads of a sensor. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls (createPoller).
  poll_frequency: 120,
  // A sensor without a new reading for this many minutes is offline.
  offline_minutes: 60,
};

const clamp = (value, min, max, fallback) =>
  Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    location: String(raw.location ?? '').trim(),
    // Forms may send numbers as strings.
    poll_frequency: clamp(
      Number(raw.poll_frequency ?? NaN),
      60,
      3600,
      DEFAULT_CONFIG.poll_frequency,
    ),
    offline_minutes: clamp(
      Number(raw.offline_minutes ?? NaN),
      15,
      1440,
      DEFAULT_CONFIG.offline_minutes,
    ),
  };
}

/** True when the account credentials are filled in. */
export function isConfigured(config) {
  return Boolean(config.email && config.password);
}
