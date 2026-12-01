// -----------------------------------------------------------------------------
// LaCrosse View service: the account, its sensors and their latest readings.
//
// It loads the sensors of the configured location(s), reads them when Gladys
// polls, publishes the values, tells online from offline sensors and fires the
// scene triggers of the manifest on every transition.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { LaCrosseAuthError, LaCrosseClient } from './lacrosse.js';
import { isConfigured, normalizeConfig } from './config.js';
import {
  buildSensorDevice,
  lastReadingTime,
  readingsToStates,
  sensorIds,
  unitOf,
} from './devices/index.js';
import { FIELDS, featureUnit } from './devices/fields.js';

const logger = createLogger({ name: 'lacrosse' });

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
// Keys are forever: scenes store them.
export const SCENE_TRIGGERS = {
  SENSOR_OFFLINE: 'sensor_offline',
  SENSOR_ONLINE: 'sensor_online',
  CLOUD_CONNECTION_LOST: 'cloud_connection_lost',
};

// Why the cloud connection failed: the options of the trigger's filter.
export const FAILURE_REASONS = { AUTH: 'auth', UNREACHABLE: 'unreachable' };

// Re-send an unchanged value every 30 minutes so a stable temperature stays
// recently dated in Gladys.
const HEARTBEAT_MS = 30 * 60 * 1000;

export const MESSAGES = {
  notConfigured: {
    en: 'Enter the email and password of your LaCrosse View account.',
    fr: 'Saisissez l’e-mail et le mot de passe de votre compte LaCrosse View.',
    de: 'Geben Sie die E-Mail und das Passwort Ihres LaCrosse View-Kontos ein.',
    es: 'Introduzca el correo y la contraseña de su cuenta LaCrosse View.',
  },
  authFailed: {
    en: 'LaCrosse View refused the email or password.',
    fr: 'LaCrosse View a refusé l’e-mail ou le mot de passe.',
    de: 'LaCrosse View hat die E-Mail oder das Passwort abgelehnt.',
    es: 'LaCrosse View ha rechazado el correo o la contraseña.',
  },
  unreachable: {
    en: 'The LaCrosse View cloud cannot be reached, retrying.',
    fr: 'Le cloud LaCrosse View est injoignable, nouvel essai en cours.',
    de: 'Die LaCrosse View-Cloud ist nicht erreichbar, neuer Versuch läuft.',
    es: 'No se puede acceder a la nube de LaCrosse View, reintentando.',
  },
  locationNotFound: (location, available) => ({
    en: `Location "${location}" not found. Available: ${available}.`,
    fr: `Emplacement « ${location} » introuvable. Disponibles : ${available}.`,
    de: `Standort „${location}“ nicht gefunden. Verfügbar: ${available}.`,
    es: `Ubicación «${location}» no encontrada. Disponibles: ${available}.`,
  }),
};

/** Thrown when the configured location does not exist on the account. */
export class LocationNotFoundError extends Error {
  constructor(location, available) {
    super(`Location "${location}" not found`);
    this.name = 'LocationNotFoundError';
    this.userMessage = MESSAGES.locationNotFound(location, available.join(', ') || '-');
  }
}

/** Multi-language message shown to the user for a failure. */
export function failureMessage(err) {
  if (err instanceof LocationNotFoundError) return err.userMessage;
  if (err instanceof LaCrosseAuthError) return MESSAGES.authFailed;
  return MESSAGES.unreachable;
}

export class LaCrosseService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {{ createClient?: (config: object) => LaCrosseClient, now?: () => number, onChange?: () => void }} [options]
   */
  constructor(gladys, { createClient, now = Date.now, onChange = () => {} } = {}) {
    this.gladys = gladys;
    this.createClient =
      createClient ??
      ((config) => new LaCrosseClient({ email: config.email, password: config.password }));
    this.now = now;
    this.onChange = onChange;
    this.config = normalizeConfig();
    this.client = null;
    // Device external_id -> { sensor, readings, lastReading, online }.
    this.entries = new Map();
    this.loaded = false;
    this.loading = null;
    // null until the first cloud request, then true/false.
    this.cloudOk = null;
  }

  configure(rawConfig) {
    const config = normalizeConfig(rawConfig);
    const credentialsChanged =
      config.email !== this.config.email || config.password !== this.config.password;
    const locationChanged = config.location !== this.config.location;
    this.config = config;
    if (credentialsChanged) {
      this.client = null;
      this.cloudOk = null;
    }
    if (credentialsChanged || locationChanged) {
      this.entries.clear();
      this.loaded = false;
    }
  }

  get configured() {
    return isConfigured(this.config);
  }

  getClient() {
    if (!this.client) {
      this.client = this.createClient(this.config);
    }
    return this.client;
  }

  /** The locations to import, filtered by the `location` config. */
  async selectedLocations() {
    const locations = await this.getClient().getLocations();
    const wanted = this.config.location.toLowerCase();
    if (!wanted) {
      return locations;
    }
    const selected = locations.filter(
      (location) => location.id.toLowerCase() === wanted || location.name.toLowerCase() === wanted,
    );
    if (selected.length === 0) {
      throw new LocationNotFoundError(
        this.config.location,
        locations.map((location) => location.name),
      );
    }
    return selected;
  }

  /**
   * Fetch the sensors of the account and one reading of each (it gives the
   * units chosen in the LaCrosse View app), then remember them.
   */
  async loadSensors() {
    const client = this.getClient();
    const entries = new Map();
    for (const location of await this.selectedLocations()) {
      for (const sensor of await client.getSensors(location)) {
        if (!sensor.canRead) {
          logger.warn(`No permission to read sensor ${sensor.name}: skipped`);
          continue;
        }
        const externalId = sensorIds(this.gladys, sensor).device;
        const previous = this.entries.get(externalId);
        let readings = previous?.readings ?? {};
        try {
          readings = await client.getReadings(sensor);
        } catch (err) {
          // One faulty sensor must not hide the others.
          logger.warn(`First reading of ${sensor.name} failed: ${err.message}`);
        }
        entries.set(externalId, {
          sensor,
          readings,
          lastReading: lastReadingTime(readings) ?? previous?.lastReading ?? null,
          online: previous?.online ?? null,
        });
      }
    }
    this.entries = entries;
    this.loaded = true;
    logger.info(`${entries.size} LaCrosse View sensor(s) loaded`);
    this.onChange();
    return entries;
  }

  /** Discovery payload of the loaded sensors. */
  buildDevices() {
    return [...this.entries.values()].map(({ sensor, readings }) =>
      buildSensorDevice(this.gladys, sensor, readings),
    );
  }

  /** Load the sensors (when needed) and publish them to the Discovery tab. */
  async discover() {
    if (!this.configured) {
      await this.gladys.publishDiscoveredDevices([]);
      return [];
    }
    await this.loadSensors();
    const devices = this.buildDevices();
    await this.gladys.publishDiscoveredDevices(devices);
    return devices;
  }

  isOnline(entry, readings = entry.readings) {
    if (Object.keys(readings).length === 0) {
      return false;
    }
    const last = lastReadingTime(readings);
    // A cloud that gives values without a time: trust them.
    return last === null || this.now() - last <= this.config.offline_minutes * 60_000;
  }

  // Readings recent enough to be published: an old value must not look new
  // (Home Assistant drops them the same way).
  freshReadings(readings) {
    const limit = this.config.offline_minutes * 60_000;
    return Object.fromEntries(
      Object.entries(readings).filter(
        ([, reading]) => reading.time === null || this.now() - reading.time <= limit,
      ),
    );
  }

  /**
   * Read one sensor and publish its values. With `emitEvents` (the regular
   * polls), an online/offline transition fires its scene trigger; a read
   * requested by a scene action never fires one (no loops), the next poll
   * reports the transition.
   */
  async readEntry(entry, { emitEvents = true } = {}) {
    const readings = await this.getClient().getReadings(entry.sensor);
    entry.readings = readings;
    entry.lastReading = lastReadingTime(readings) ?? entry.lastReading;
    const states = readingsToStates(this.gladys, entry.sensor, this.freshReadings(readings));
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    }
    const online = this.isOnline(entry, readings);
    if (emitEvents) {
      const previous = entry.online;
      entry.online = online;
      // The first read sets the baseline: a restart is not a transition.
      if (previous !== null && previous !== online) {
        await this.fireSensorEvent(entry, online);
        this.onChange();
      }
    }
    return online;
  }

  async fireSensorEvent(entry, online) {
    const device = sensorIds(this.gladys, entry.sensor).device;
    if (online) {
      logger.info(`Sensor ${entry.sensor.name} is back online`);
      await this.gladys.publishSceneEvent(SCENE_TRIGGERS.SENSOR_ONLINE, {
        device,
        sensor_name: entry.sensor.name,
      });
      return;
    }
    const minutes =
      entry.lastReading === null ? null : Math.round((this.now() - entry.lastReading) / 60_000);
    logger.warn(`Sensor ${entry.sensor.name} is offline (${minutes ?? '?'} min without reading)`);
    await this.gladys.publishSceneEvent(SCENE_TRIGGERS.SENSOR_OFFLINE, {
      device,
      sensor_name: entry.sensor.name,
      minutes_without_reading: minutes,
    });
  }

  /** Find the entry of a device, loading the sensors on the first poll. */
  async entryOf(externalId) {
    await this.ensureLoaded();
    return this.entries.get(externalId) ?? null;
  }

  // Gladys polls the created sensors side by side: they share one load
  // instead of each listing the whole account.
  async ensureLoaded() {
    if (this.loaded) {
      return;
    }
    this.loading ??= this.loadSensors().finally(() => {
      this.loading = null;
    });
    await this.loading;
  }

  /** onPoll: read the polled sensor, and track the cloud health. */
  async pollDevice(device) {
    if (!this.configured) {
      return;
    }
    try {
      const entry = await this.entryOf(device.external_id);
      if (!entry) {
        logger.debug(`No LaCrosse sensor for ${device.external_id} (removed from the account?)`);
        await this.setCloudStatus(true);
        return;
      }
      await this.readEntry(entry);
      await this.setCloudStatus(true);
    } catch (err) {
      await this.setCloudStatus(false, err);
      throw err;
    }
  }

  /**
   * Report the cloud health in the Configuration screen, and fire the
   * `cloud_connection_lost` trigger when a working connection breaks.
   */
  async setCloudStatus(ok, err) {
    const previous = this.cloudOk;
    this.cloudOk = ok;
    if (ok) {
      if (previous !== true) {
        await this.gladys.setConnectionStatus(true);
        this.onChange();
      }
      return;
    }
    logger.error(`LaCrosse View cloud error: ${err?.message}`);
    if (previous === false) {
      return;
    }
    await this.gladys.setConnectionStatus(false, failureMessage(err));
    this.onChange();
    if (previous === true) {
      await this.gladys.publishSceneEvent(SCENE_TRIGGERS.CLOUD_CONNECTION_LOST, {
        reason:
          err instanceof LaCrosseAuthError ? FAILURE_REASONS.AUTH : FAILURE_REASONS.UNREACHABLE,
        message: String(err?.message ?? '').slice(0, 300),
      });
    }
  }

  /**
   * Read now one sensor (`deviceExternalId`) or all of them, outside the
   * poll schedule. Resolves the counts the scene action returns.
   */
  async refresh(deviceExternalId) {
    if (!this.configured) {
      throw new Error('LaCrosse View account not configured');
    }
    await this.ensureLoaded();
    let entries = [...this.entries.values()];
    if (deviceExternalId) {
      const entry = this.entries.get(deviceExternalId);
      if (!entry) {
        throw new Error(`Unknown LaCrosse View sensor: ${deviceExternalId}`);
      }
      entries = [entry];
    }
    let online = 0;
    for (const entry of entries) {
      if (await this.readEntry(entry, { emitEvents: false })) {
        online += 1;
      }
    }
    this.onChange();
    return {
      sensors_read: entries.length,
      sensors_online: online,
      sensors_offline: entries.length - online,
    };
  }

  /** Handler of the `test_connection` manifest action. */
  async testConnection() {
    if (!this.configured) {
      return MESSAGES.notConfigured;
    }
    try {
      // A fresh client: test the credentials currently saved, not a cached token.
      this.client = null;
      const entries = await this.loadSensors();
      await this.setCloudStatus(true);
      const count = entries.size;
      return {
        en: `Connected to LaCrosse View: ${count} sensor(s) found.`,
        fr: `Connecté à LaCrosse View : ${count} capteur(s) trouvé(s).`,
        de: `Mit LaCrosse View verbunden: ${count} Sensor(en) gefunden.`,
        es: `Conectado a LaCrosse View: ${count} sensor(es) encontrado(s).`,
      };
    } catch (err) {
      await this.setCloudStatus(false, err);
      return failureMessage(err);
    }
  }

  /** What the dashboard widget shows, per sensor. */
  snapshot() {
    return [...this.entries.entries()].map(([externalId, entry]) => {
      const states = readingsToStates(this.gladys, entry.sensor, entry.readings);
      const ids = sensorIds(this.gladys, entry.sensor);
      const stateOf = (fieldName) =>
        states.find((s) => s.device_feature_external_id === ids.feature(FIELDS[fieldName].key))
          ?.state;
      return {
        externalId,
        name: entry.sensor.name,
        model: entry.sensor.model,
        location: entry.sensor.location.name,
        online: entry.online ?? this.isOnline(entry),
        lastReading: entry.lastReading,
        temperature: stateOf('Temperature'),
        temperatureUnit: unitOf(
          this.gladys,
          ids.feature(FIELDS.Temperature.key),
          featureUnit(FIELDS.Temperature, entry.readings.Temperature?.unit),
        ),
        humidity: stateOf('Humidity'),
        leak: stateOf('WetDry'),
        device: buildSensorDevice(this.gladys, entry.sensor, entry.readings),
      };
    });
  }
}
