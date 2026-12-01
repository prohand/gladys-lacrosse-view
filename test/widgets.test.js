import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { SENSORS_WIDGET, WIDGETS, ageText, summary } from '../src/widgets.js';
import { CONFIG, NOW, createFakeClient, spot, status } from './fixtures/lacrosse.js';

async function setup({ config = CONFIG, client = createFakeClient() } = {}) {
  const gladys = createFakeGladys({ config });
  const clock = { now: NOW };
  registerHandlers(gladys, { createClient: () => client, now: () => clock.now });
  await gladys.connect();
  const getContent = async (settings = {}) => {
    const ack = await gladys.fake.widgetGet(SENSORS_WIDGET, { settings });
    assert.equal(ack.success, true, ack.error);
    return ack.data.content;
  };
  return { gladys, client, clock, getContent };
}

test('the overview lists every sensor, rendered exactly as sent', async () => {
  const { getContent } = await setup();
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  const { items } = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    items.map((item) => [item.label, item.value.en ?? item.value]),
    [
      ['Garden station', '21.4 °C · 55 %'],
      ['Basement leak probe', 'Dry'],
      ['Cabin thermometer', '68.0 °F · 40 %'],
    ],
  );
});

test('an offline sensor and a leak are highlighted', async () => {
  const client = createFakeClient();
  client.statuses['dev-leak'] = status({ WetDry: spot('wet') });
  client.statuses['dev-cabin'] = status({ Temperature: spot('68', 'degrees_fahrenheit', 600) });
  const { getContent } = await setup({ client });
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  const { items } = content.components.find((c) => c.type === 'status');
  assert.equal(items[1].color, WIDGET_COLORS.WARNING);
  assert.equal(items[1].value.en, 'Water detected');
  assert.equal(items[2].color, WIDGET_COLORS.DANGER);
  assert.equal(items[2].value.en, 'Offline');
});

test('with a chosen sensor, the tiles follow its features live', async () => {
  const { gladys, getContent } = await setup();
  const device = gladys.externalIds('sensor', 'SN-STATION').device;
  const content = await getContent({ device });
  assert.deepEqual(validateWidgetContent(content), []);
  const featureIds = new Set(
    gladys.fake.discoveredDevices.flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tiles = content.components.filter((c) => c.type === 'value');
  assert.equal(tiles.length, 4);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
  const { items } = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    items.map((item) => item.label.en),
    ['State', 'Last reading', 'Model', 'Location'],
  );
  assert.equal(items[1].value.en, '1 min ago');
});

test('a sensor no longer on the account says so', async () => {
  const { getContent } = await setup();
  const content = await getContent({ device: 'ext:test-integration:sensor:gone' });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('without an account, the widget asks for one', async () => {
  const { getContent } = await setup({ config: {} });
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[0].text.en, /email and password/);
});

test('the Refresh button reads the sensors and answers a short toast', async () => {
  const { gladys, client, getContent } = await setup();
  const button = (await getContent()).components.find((c) => c.type === 'button');
  const before = client.calls.length;
  const ack = await gladys.fake.widgetAction(
    SENSORS_WIDGET,
    button.action.key,
    {},
    { settings: {} },
  );
  assert.equal(ack.success, true);
  assert.equal(client.calls.length - before, 3, 'one read per sensor');
  for (const text of Object.values(ack.data.message ?? ack.data)) {
    assert.ok(text.length <= 200);
  }
  assert.match((ack.data.message ?? ack.data).en, /3 sensor\(s\) read, 0 offline/);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'a widget action never fires a trigger');
});

test('an unknown widget action fails', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.widgetAction(SENSORS_WIDGET, 'unknown', {}, { settings: {} });
  assert.equal(ack.success, false);
});

test('ageText and summary format the readings', () => {
  assert.equal(ageText(null, NOW).en, 'No data');
  assert.equal(ageText(NOW - 5 * 60_000, NOW).fr, 'il y a 5 min');
  assert.equal(ageText(NOW - 3 * 3600_000, NOW).de, 'vor 3 Std.');
  assert.equal(summary({ temperature: 20, humidity: 49.6 }), '20.0 °C · 50 %');
  assert.equal(summary({}), null);
  assert.ok(WIDGETS[SENSORS_WIDGET].get);
});
