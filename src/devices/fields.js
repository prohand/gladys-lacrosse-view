// -----------------------------------------------------------------------------
// The measurements a LaCrosse View sensor can report.
//
// Each sensor lists the field names it supports (`Temperature`, `Humidity`,
// `BarometricPressure`...): the same list the Home Assistant integration maps
// to its entities. Every known field becomes one Gladys feature; an unknown
// one is skipped (and logged), so a new sensor model never breaks discovery.
//
// `key` is the feature key in the external_id: forever, never rename it.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

const { CELSIUS, FAHRENHEIT, PERCENT, HECTO_PASCAL, MM, INCH, KILOMETER_PER_HOUR, MILE_PER_HOUR } =
  DEVICE_FEATURE_UNITS;

// Unit strings of the LaCrosse cloud -> Gladys unit.
const API_UNITS = {
  degrees_celsius: CELSIUS,
  degrees_fahrenheit: FAHRENHEIT,
  relative_humidity: PERCENT,
  percent: PERCENT,
  millimeters: MM,
  inches: INCH,
  kilometers_per_hour: KILOMETER_PER_HOUR,
  miles_per_hour: MILE_PER_HOUR,
  hectopascals: HECTO_PASCAL,
  millibars: HECTO_PASCAL,
};

// Pressure in inches of mercury has no Gladys unit: it is converted to hPa.
const INCHES_OF_MERCURY = ['inches_of_mercury', 'inhg', 'inches_mercury'];
const HPA_PER_INHG = 33.8639;

const temperature = (key, name, defaultUnit) => ({
  key,
  name,
  category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
  type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
  quantity: 'temperature',
  defaultUnit,
  // Wide enough for both units (-40 is the same in both).
  range: { [CELSIUS]: [-40, 70], [FAHRENHEIT]: [-40, 160] },
});

// LaCrosse field name -> feature description. The default units are those of
// Home Assistant, used when the cloud does not say.
export const FIELDS = {
  Temperature: temperature('temperature', 'Temperature', CELSIUS),
  Humidity: {
    key: 'humidity',
    name: 'Humidity',
    category: DEVICE_FEATURE_CATEGORIES.HUMIDITY_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    quantity: 'humidity',
    defaultUnit: PERCENT,
    range: { [PERCENT]: [0, 100] },
  },
  BarometricPressure: {
    key: 'pressure',
    name: 'Barometric pressure',
    category: DEVICE_FEATURE_CATEGORIES.PRESSURE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    quantity: 'pressure',
    defaultUnit: HECTO_PASCAL,
    range: { [HECTO_PASCAL]: [800, 1100] },
  },
  HeatIndex: temperature('heat-index', 'Heat index', FAHRENHEIT),
  FeelsLike: temperature('feels-like', 'Feels like', FAHRENHEIT),
  WindChill: temperature('wind-chill', 'Wind chill', FAHRENHEIT),
  WindSpeed: {
    key: 'wind-speed',
    name: 'Wind speed',
    category: DEVICE_FEATURE_CATEGORIES.SPEED_SENSOR,
    type: DEVICE_FEATURE_TYPES.SPEED_SENSOR.DECIMAL,
    quantity: 'speed',
    defaultUnit: KILOMETER_PER_HOUR,
    range: { [KILOMETER_PER_HOUR]: [0, 300], [MILE_PER_HOUR]: [0, 190] },
  },
  WindHeading: {
    key: 'wind-heading',
    name: 'Wind direction',
    category: DEVICE_FEATURE_CATEGORIES.ANGLE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    quantity: 'angle',
    defaultUnit: DEVICE_FEATURE_UNITS.DEGREE,
    range: { [DEVICE_FEATURE_UNITS.DEGREE]: [0, 360] },
  },
  Rain: {
    key: 'rain',
    name: 'Rain',
    category: DEVICE_FEATURE_CATEGORIES.PRECIPITATION_SENSOR,
    type: DEVICE_FEATURE_TYPES.PRECIPITATION_SENSOR.DECIMAL,
    quantity: 'length',
    defaultUnit: MM,
    range: { [MM]: [0, 1000], [INCH]: [0, 40] },
  },
  // Water leak probe: "wet" / "dry". A binary state, so scenes can react to it.
  WetDry: {
    key: 'wet-dry',
    name: 'Water leak',
    category: DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
    quantity: 'binary',
    defaultUnit: null,
    range: { null: [0, 1] },
  },
  // Generic probe whose meaning depends on the model: kept as text, as Home
  // Assistant does.
  Flex: {
    key: 'flex',
    name: 'Flex probe',
    category: DEVICE_FEATURE_CATEGORIES.TEXT,
    type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
    quantity: 'text',
    defaultUnit: null,
    range: { null: [0, 0] },
  },
};

/** Gladys unit of a cloud unit string, or null when unknown. */
export function gladysUnit(apiUnit) {
  if (typeof apiUnit !== 'string') {
    return null;
  }
  const normalized = apiUnit.toLowerCase();
  if (INCHES_OF_MERCURY.includes(normalized)) {
    return HECTO_PASCAL;
  }
  return API_UNITS[normalized] ?? null;
}

/**
 * Unit a feature is published with: the one the cloud reports for the field
 * (the user picks °C/°F, mm/in... in the LaCrosse View app) when it fits the
 * quantity, the field default otherwise.
 */
export function featureUnit(field, apiUnit) {
  const unit = gladysUnit(apiUnit);
  return unit && field.range[unit] ? unit : field.defaultUnit;
}

const CONVERSIONS = {
  [`${CELSIUS}>${FAHRENHEIT}`]: (v) => (v * 9) / 5 + 32,
  [`${FAHRENHEIT}>${CELSIUS}`]: (v) => ((v - 32) * 5) / 9,
  [`${MM}>${INCH}`]: (v) => v / 25.4,
  [`${INCH}>${MM}`]: (v) => v * 25.4,
  [`${KILOMETER_PER_HOUR}>${MILE_PER_HOUR}`]: (v) => v / 1.609344,
  [`${MILE_PER_HOUR}>${KILOMETER_PER_HOUR}`]: (v) => v * 1.609344,
};

const round = (value) => Math.round(value * 100) / 100;

/**
 * Convert a cloud reading into the value of a feature published in
 * `targetUnit`. Resolves `{ state }` for a numeric feature, `{ text }` for a
 * text one, or null when the value cannot be read.
 */
export function readingToState(field, reading, targetUnit) {
  const raw = reading.value;
  if (field.quantity === 'text') {
    return { text: String(raw).slice(0, 255) };
  }
  if (field.quantity === 'binary') {
    const text = String(raw).trim().toLowerCase();
    if (['wet', '1', 'true', 'on'].includes(text)) return { state: 1 };
    if (['dry', '0', 'false', 'off'].includes(text)) return { state: 0 };
    return null;
  }
  let value = Number(raw);
  if (raw === '' || !Number.isFinite(value)) {
    return null;
  }
  const apiUnit = typeof reading.unit === 'string' ? reading.unit.toLowerCase() : null;
  let from = gladysUnit(apiUnit) ?? field.defaultUnit;
  if (INCHES_OF_MERCURY.includes(apiUnit)) {
    value *= HPA_PER_INHG;
    from = HECTO_PASCAL;
  }
  if (targetUnit && from && from !== targetUnit) {
    const convert = CONVERSIONS[`${from}>${targetUnit}`];
    if (convert) {
      value = convert(value);
    }
  }
  return { state: round(value) };
}
