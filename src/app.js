// -----------------------------------------------------------------------------
// SDK wiring: every handler of the integration, registered on a Gladys client
// BEFORE connect(). index.js calls it with the real client, the tests with the
// SDK's fake Gladys.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { LaCrosseService, MESSAGES, failureMessage } from './service.js';
import { createPoller } from './devices/index.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {ConstructorParameters<typeof LaCrosseService>[1]} [serviceOptions]
 */
export function registerHandlers(gladys, serviceOptions = {}) {
  const service = new LaCrosseService(gladys, {
    onChange: () => refreshWidgets(gladys),
    ...serviceOptions,
  });

  // Load the sensors, publish them, and report the account state.
  async function start() {
    if (!service.configured) {
      await gladys.publishDiscoveredDevices([]);
      await gladys.setConnectionStatus(false, MESSAGES.notConfigured);
      return;
    }
    try {
      await service.discover();
      await service.setCloudStatus(true);
    } catch (err) {
      await service.setCloudStatus(false, err);
    }
  }

  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> loading the LaCrosse View sensors');
    try {
      await service.discover();
      await service.setCloudStatus(true);
    } catch (err) {
      await service.setCloudStatus(false, err);
      throw err;
    }
  });

  // Gladys polls every created sensor once a minute; the poller reads it at
  // the interval of the config.
  const poll = createPoller(
    (device) => service.pollDevice(device),
    () => service.now(),
  );
  gladys.onPoll(async (device) => {
    await poll(device, service.config);
  });

  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(service, { fields }));
  }

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(service, { fields }));
  }

  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(service, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings } = {}) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }

  gladys.onConfigUpdated(async (config) => {
    logger.info('onConfigUpdated -> new configuration received');
    service.configure(config);
    await start();
    refreshWidgets(gladys);
  });

  gladys.on('connected', async () => {
    try {
      service.configure(await gladys.getConfig());
      await start();
      // Nudges sent while the socket was down were dropped.
      refreshWidgets(gladys);
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys.setConnectionStatus(false, failureMessage(err)).catch(() => {});
    }
  });

  return service;
}
