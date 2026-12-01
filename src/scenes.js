// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, SDK v0.14+, Gladys 5.1+).
//
// `fields` arrive RESOLVED (scene variables substituted, defaults applied); a
// `"source": "devices"` field is the chosen device external_id. The handler
// resolves the declared `outputs`; throwing fails this action only.
//
// The scene TRIGGERS (sensor offline / online, cloud connection lost) are
// fired by src/service.js on the transitions it observes while polling.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read now one sensor, or every sensor when `device` is empty: the values
  // are in Gladys for the next actions of the scene. Never fires a scene
  // trigger (src/service.js `emitEvents: false`): a scene bound to "sensor
  // offline" must not loop through this action.
  async refresh_sensors(service, { fields }) {
    logger.info(`Scene action refresh_sensors <- ${fields.device || 'all sensors'}`);
    return service.refresh(fields.device || undefined);
  },
};
