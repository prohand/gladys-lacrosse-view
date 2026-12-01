// -----------------------------------------------------------------------------
// LaCrosse View cloud client.
//
// LaCrosse Technology publishes no official API: these are the endpoints the
// LaCrosse View mobile app uses, the same ones the `lacrosse_view` Python
// library behind the Home Assistant integration calls:
//   1. a Firebase (Google Identity Toolkit) login with the account email and
//      password, which returns an `idToken` valid for one hour;
//   2. the account locations, then the sensors associated with a location;
//   3. the latest reading of each sensor (`status`).
// -----------------------------------------------------------------------------

const LOGIN_URL =
  'https://www.googleapis.com/identitytoolkit/v3/relyingparty/verifyPassword' +
  '?key=AIzaSyD-Uo0hkRIeDYJhyyIg-TvAv8HhExARIO4';
const GATEWAY_URL = 'https://lax-gateway.appspot.com/_ah/api/lacrosseClient/v1.1/active-user';
const INGEST_URL =
  'https://ingv2.lacrossetechnology.com/api/v1.1/active-user/device-association/ref.user-device.';

// The cloud only answers clients that look like the mobile app.
const USER_AGENT = 'okhttp/5.0.0-alpha.11';

// The idToken lives one hour: renew it a little before, so a request never
// races its expiry.
const TOKEN_LIFETIME_MS = 55 * 60 * 1000;

const REQUEST_TIMEOUT_MS = 15_000;

/** The account refused the credentials: retrying will not help. */
export class LaCrosseAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LaCrosseAuthError';
  }
}

/** The cloud answered an error, or could not be reached. */
export class LaCrosseApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'LaCrosseApiError';
    this.status = status;
  }
}

/**
 * Flatten a `sensorAssociations` item into what the integration needs.
 * `sensorId` identifies the physical sensor (stable: Home Assistant keys its
 * entities on it), `deviceId` is the association used to read its data.
 */
export function parseSensor(item, location) {
  const sensor = item?.sensor ?? {};
  return {
    deviceId: String(item?.id ?? ''),
    sensorId: String(sensor.id ?? ''),
    name: item?.name || sensor.type?.name || 'LaCrosse sensor',
    model: sensor.type?.name ?? '',
    fields: (sensor.fields ?? []).filter(
      (field) => typeof field === 'string' && field.toLowerCase() !== 'notsupported',
    ),
    canRead: sensor.permissions?.read !== false,
    location: { id: String(location.id), name: location.name },
  };
}

/**
 * Turn a `status` answer into `{ Field: { value, unit, time } }` (time in ms,
 * or null when the cloud gives none). A sensor that never reported answers
 * `{ error: 'no_readings' }`: no readings, not a failure.
 */
export function parseStatus(body) {
  if (body?.error === 'no_readings') {
    return {};
  }
  if (body?.error) {
    throw new LaCrosseApiError(`Sensor status error: ${body.error}`);
  }
  const readings = {};
  for (const [field, data] of Object.entries(body?.data?.current ?? {})) {
    const spot = data?.spot;
    if (!spot || spot.value === undefined || spot.value === null) {
      continue;
    }
    const time = Number(spot.time);
    readings[field] = {
      value: spot.value,
      unit: data.unit ?? null,
      time: Number.isFinite(time) ? time * 1000 : null,
    };
  }
  return readings;
}

export class LaCrosseClient {
  /**
   * @param {{ email: string, password: string, fetch?: typeof fetch, now?: () => number, timeZone?: string }} options
   */
  constructor({ email, password, fetch = globalThis.fetch, now = Date.now, timeZone } = {}) {
    this.email = email;
    this.password = password;
    this.fetch = fetch;
    this.now = now;
    // Only used by the cloud to bucket its aggregates: the latest reading is
    // the same in every time zone.
    this.timeZone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
    this.token = null;
    this.tokenTime = 0;
  }

  async request(url, { method = 'GET', body, headers = {} } = {}) {
    let response;
    try {
      response = await this.fetch(url, {
        method,
        headers: {
          'User-Agent': USER_AGENT,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new LaCrosseApiError(`LaCrosse View cloud unreachable: ${err.message}`);
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      // Some errors come without a JSON body: the status says enough.
    }
    return { status: response.status, ok: response.ok, data };
  }

  async login() {
    if (!this.email || !this.password) {
      throw new LaCrosseAuthError('Email and password are required');
    }
    const { ok, status, data } = await this.request(LOGIN_URL, {
      method: 'POST',
      body: { email: this.email, password: this.password, returnSecureToken: true },
    });
    if (!ok || !data?.idToken) {
      // Firebase answers 400 with a reason (INVALID_PASSWORD, EMAIL_NOT_FOUND,
      // INVALID_LOGIN_CREDENTIALS, USER_DISABLED...): never the password.
      const reason = data?.error?.message ?? `HTTP ${status}`;
      if (status === 400 || status === 401 || status === 403) {
        throw new LaCrosseAuthError(`LaCrosse View login refused: ${reason}`);
      }
      throw new LaCrosseApiError(`LaCrosse View login failed: ${reason}`, status);
    }
    this.token = data.idToken;
    this.tokenTime = this.now();
  }

  async ensureToken() {
    if (!this.token || this.now() - this.tokenTime > TOKEN_LIFETIME_MS) {
      await this.login();
    }
  }

  // Authenticated GET; a 401 means the token expired early: log in again once.
  async authorizedGet(url) {
    await this.ensureToken();
    const answer = await this.request(url, { headers: { Authorization: `Bearer ${this.token}` } });
    if (answer.status !== 401) {
      return answer;
    }
    await this.login();
    return this.request(url, { headers: { Authorization: `Bearer ${this.token}` } });
  }

  async get(url, what) {
    const answer = await this.authorizedGet(url);
    if (!answer.ok) {
      throw new LaCrosseApiError(`Failed to get ${what}: HTTP ${answer.status}`, answer.status);
    }
    return answer.data ?? {};
  }

  /** @returns {Promise<Array<{ id: string, name: string }>>} */
  async getLocations() {
    const data = await this.get(`${GATEWAY_URL}/locations`, 'locations');
    return (data.items ?? []).map((item) => ({ id: String(item.id), name: item.name ?? '' }));
  }

  async getSensors(location) {
    const url = `${GATEWAY_URL}/location/${encodeURIComponent(location.id)}/sensorAssociations?prettyPrint=false`;
    const data = await this.get(url, 'sensors');
    return (data.items ?? [])
      .map((item) => parseSensor(item, location))
      .filter((sensor) => sensor.deviceId && sensor.sensorId);
  }

  /** Latest readings of one sensor, see parseStatus. */
  async getReadings(sensor) {
    const url = `${INGEST_URL}${encodeURIComponent(sensor.deviceId)}/status?tz=${encodeURIComponent(this.timeZone)}`;
    const answer = await this.authorizedGet(url);
    // A sensor without readings may answer an error status with the
    // `no_readings` body: that is an empty sensor, not a failure.
    if (!answer.ok && answer.data?.error !== 'no_readings') {
      throw new LaCrosseApiError(
        `Failed to read sensor ${sensor.name}: HTTP ${answer.status}`,
        answer.status,
      );
    }
    return parseStatus(answer.data);
  }
}
