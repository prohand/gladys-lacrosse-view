// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, SDK v0.14+, Gladys 5.1+).
//
// `lacrosse_sensors` shows the LaCrosse View sensors at a glance:
//   - without a chosen sensor: one status row per sensor (temperature and
//     humidity, or "offline");
//   - with a chosen sensor (widget setting `device`): live tiles of its
//     measurements, its state and the age of its last reading.
// A "Refresh" button reads the sensors now.
//
// Contents are checked in the tests with the SDK's `validateWidgetContent`.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_UNITS,
  WIDGET_COLORS,
} from '@gladysassistant/integration-sdk';
import { MESSAGES } from './service.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field (forever).
export const SENSORS_WIDGET = 'lacrosse_sensors';

// Keys of the `button` actions the content declares.
const WIDGET_ACTIONS = { REFRESH: 'refresh' };

const MAX_STATUS_ITEMS = 10;
const MAX_TILES = 6;

const TEXT = {
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  wet: { en: 'Water detected', fr: 'Eau détectée', de: 'Wasser erkannt', es: 'Agua detectada' },
  dry: { en: 'Dry', fr: 'Sec', de: 'Trocken', es: 'Seco' },
  noData: { en: 'No data', fr: 'Pas de donnée', de: 'Keine Daten', es: 'Sin datos' },
  state: { en: 'State', fr: 'État', de: 'Status', es: 'Estado' },
  lastReading: {
    en: 'Last reading',
    fr: 'Dernière mesure',
    de: 'Letzte Messung',
    es: 'Última lectura',
  },
  model: { en: 'Model', fr: 'Modèle', de: 'Modell', es: 'Modelo' },
  location: { en: 'Location', fr: 'Emplacement', de: 'Standort', es: 'Ubicación' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  noSensor: {
    en: 'No LaCrosse View sensor found on the account.',
    fr: 'Aucun capteur LaCrosse View trouvé sur le compte.',
    de: 'Kein LaCrosse View-Sensor im Konto gefunden.',
    es: 'No se encontró ningún sensor LaCrosse View en la cuenta.',
  },
  unknownSensor: {
    en: 'This sensor is no longer on the LaCrosse View account.',
    fr: 'Ce capteur n’est plus sur le compte LaCrosse View.',
    de: 'Dieser Sensor ist nicht mehr im LaCrosse View-Konto.',
    es: 'Este sensor ya no está en la cuenta LaCrosse View.',
  },
};

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** "5 min ago", in the four languages. */
export function ageText(lastReading, now) {
  if (lastReading === null || lastReading === undefined) {
    return TEXT.noData;
  }
  const minutes = Math.max(0, Math.round((now - lastReading) / 60_000));
  if (minutes >= 120) {
    const hours = Math.round(minutes / 60);
    return {
      en: `${hours} h ago`,
      fr: `il y a ${hours} h`,
      de: `vor ${hours} Std.`,
      es: `hace ${hours} h`,
    };
  }
  return {
    en: `${minutes} min ago`,
    fr: `il y a ${minutes} min`,
    de: `vor ${minutes} Min.`,
    es: `hace ${minutes} min`,
  };
}

/** "21.4 °C · 55 %": the main readings of a sensor, or null. */
export function summary(sensor) {
  const parts = [];
  if (Number.isFinite(sensor.temperature)) {
    const symbol = sensor.temperatureUnit === DEVICE_FEATURE_UNITS.FAHRENHEIT ? '°F' : '°C';
    parts.push(`${sensor.temperature.toFixed(1)} ${symbol}`);
  }
  if (Number.isFinite(sensor.humidity)) {
    parts.push(`${Math.round(sensor.humidity)} %`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function refreshButton() {
  return {
    type: 'button',
    label: TEXT.refresh,
    icon: 'refresh-cw',
    style: 'secondary',
    action: { key: WIDGET_ACTIONS.REFRESH },
  };
}

function overview(sensors) {
  if (sensors.length === 0) {
    return [{ type: 'text', text: TEXT.noSensor }, refreshButton()];
  }
  return [
    {
      type: 'status',
      items: sensors.slice(0, MAX_STATUS_ITEMS).map((sensor) => {
        if (!sensor.online) {
          return {
            label: truncate(sensor.name, 40),
            icon: 'thermometer',
            value: TEXT.offline,
            color: WIDGET_COLORS.DANGER,
          };
        }
        if (sensor.leak !== undefined && sensor.temperature === undefined) {
          return {
            label: truncate(sensor.name, 40),
            icon: 'droplet',
            value: sensor.leak === 1 ? TEXT.wet : TEXT.dry,
            color: sensor.leak === 1 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
          };
        }
        return {
          label: truncate(sensor.name, 40),
          icon: 'thermometer',
          value: summary(sensor) ?? TEXT.online,
          color: WIDGET_COLORS.SUCCESS,
        };
      }),
    },
    refreshButton(),
  ];
}

// Feather icon of a tile, per feature category.
const ICONS = {
  [DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR]: 'thermometer',
  [DEVICE_FEATURE_CATEGORIES.HUMIDITY_SENSOR]: 'droplet',
  [DEVICE_FEATURE_CATEGORIES.PRESSURE_SENSOR]: 'activity',
  [DEVICE_FEATURE_CATEGORIES.SPEED_SENSOR]: 'wind',
  [DEVICE_FEATURE_CATEGORIES.ANGLE_SENSOR]: 'navigation',
  [DEVICE_FEATURE_CATEGORIES.PRECIPITATION_SENSOR]: 'cloud-rain',
  [DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR]: 'alert-triangle',
};

function sensorDetail(sensor, now) {
  // Live tiles: they follow the published states, no refresh needed.
  const tiles = sensor.device.features
    .filter((feature) => feature.category !== DEVICE_FEATURE_CATEGORIES.TEXT)
    .slice(0, MAX_TILES)
    .map((feature) => ({
      type: 'value',
      label: truncate(feature.name, 24),
      icon: ICONS[feature.category] ?? 'activity',
      device_feature: feature.external_id,
    }));
  const items = [
    {
      label: TEXT.state,
      icon: 'wifi',
      value: sensor.online ? TEXT.online : TEXT.offline,
      color: sensor.online ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    },
    {
      label: TEXT.lastReading,
      icon: 'clock',
      value: ageText(sensor.lastReading, now),
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  if (sensor.model) {
    items.push({
      label: TEXT.model,
      icon: 'cpu',
      value: truncate(sensor.model, 40),
      color: WIDGET_COLORS.NEUTRAL,
    });
  }
  if (sensor.location) {
    items.push({
      label: TEXT.location,
      icon: 'map-pin',
      value: truncate(sensor.location, 40),
      color: WIDGET_COLORS.NEUTRAL,
    });
  }
  return [...tiles, { type: 'status', items }, refreshButton()];
}

export const WIDGETS = {
  [SENSORS_WIDGET]: {
    async get(service, { settings = {} } = {}) {
      logger.debug(`onWidgetGet <- ${SENSORS_WIDGET}`);
      if (!service.configured) {
        return { ttl_seconds: 300, components: [{ type: 'text', text: MESSAGES.notConfigured }] };
      }
      await service.ensureLoaded();
      const sensors = service.snapshot();
      let components;
      if (settings.device) {
        const sensor = sensors.find((s) => s.externalId === settings.device);
        components = sensor
          ? sensorDetail(sensor, service.now())
          : [{ type: 'text', text: TEXT.unknownSensor }];
      } else {
        components = overview(sensors);
      }
      // The values move with the polls (the service nudges the widget on
      // every online/offline change); the TTL refreshes the "x min ago" text.
      return { ttl_seconds: 120, components };
    },

    // A tapped button: resolve a toast (≤ 200 characters).
    async action(service, { actionKey, settings = {} }) {
      logger.info(`onWidgetAction <- ${SENSORS_WIDGET}.${actionKey}`);
      if (actionKey !== WIDGET_ACTIONS.REFRESH) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const { sensors_read: read, sensors_offline: offline } = await service.refresh(
        settings.device || undefined,
      );
      return {
        en: `${read} sensor(s) read, ${offline} offline.`,
        fr: `${read} capteur(s) lu(s), ${offline} hors ligne.`,
        de: `${read} Sensor(en) gelesen, ${offline} offline.`,
        es: `${read} sensor(es) leído(s), ${offline} sin conexión.`,
      };
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now. Fire-and-forget,
 * rate-limited core-side, dropped while disconnected.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
