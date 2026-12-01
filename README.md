# LaCrosse View

LaCrosse View weather sensors and stations via the cloud: temperature, humidity, pressure

_Capteurs et stations météo LaCrosse View dans Gladys Assistant, via le cloud._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-lacrosse-view/issues).

## What it does

- Imports every sensor of a LaCrosse View account (or of one location): temperature, humidity,
  barometric pressure, heat index, feels like, wind chill, wind speed and direction, rain and
  water leak probes. Units follow the LaCrosse View app.
- Reads each sensor from the cloud at a configurable interval (2 minutes by default).
- Scene triggers: sensor offline, sensor back online, cloud connection lost. Scene action:
  refresh the sensors. Dashboard widget: all sensors at a glance, or the detail of one.

It uses the endpoints of the LaCrosse View mobile app, like the
[Home Assistant integration](https://www.home-assistant.io/integrations/lacrosse_view/): there is
no local API, the sensors are read from the LaCrosse cloud.

## Install

From Gladys: **Integrations** → external integrations store → **LaCrosse View** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-lacrosse-view · Open in a codespace: https://codespaces.new/prohand/gladys-lacrosse-view

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-lacrosse-view:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
