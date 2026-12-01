# LaCrosse View

Bring your LaCrosse View weather sensors and stations into Gladys: temperature, humidity, barometric pressure, wind, rain and water leak probes, read from the LaCrosse cloud.

## Before you start

- Your sensors must already be set up in the **LaCrosse View** mobile app, with a LaCrosse gateway or a connected station that sends their readings to the cloud.
- You need the email and password of your LaCrosse View account. There is no local API: Gladys needs an Internet connection to read the sensors.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **LaCrosse View** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **Email** and **Password**: those of the LaCrosse View app.
- **Location** (optional): the name of the LaCrosse View location to import, e.g. `Home`. Leave it empty to import the sensors of every location.
- **Refresh interval (s)**: how often each sensor is read from the cloud (120 s by default, 60 s minimum). The LaCrosse sensors themselves send a new reading every few minutes.
- **Offline after (min)**: a sensor without a new reading for this long is reported offline (60 min by default).

Save, then click **Test the connection**: the message says how many sensors were found, or why the login failed.

## Devices

Open the **Discover** tab and add the sensors you want. Each sensor becomes one device with one feature per measurement it supports:

| LaCrosse measurement                            | Gladys feature                  |
| ----------------------------------------------- | ------------------------------- |
| Temperature, heat index, feels like, wind chill | Temperature (°C or °F)          |
| Humidity                                        | Humidity (%)                    |
| Barometric pressure                             | Pressure (hPa)                  |
| Wind speed / wind direction                     | Speed (km/h or mph) / angle (°) |
| Rain                                            | Precipitation (mm or in)        |
| Wet/Dry probe                                   | Water leak (binary)             |

The units are those chosen in the LaCrosse View app when the device is added. A reading older than the offline delay is not published, so an old value never looks new.

## Scenes and dashboards

**Scene triggers**

- **LaCrosse sensor offline**: a sensor sent no new reading for the configured time (flat battery, out of range...). Filter on a sensor or leave empty for any. Variables: sensor name, minutes without reading.
- **LaCrosse sensor back online**: an offline sensor sends readings again. Variable: sensor name.
- **LaCrosse View cloud connection lost**: the account can no longer be read. Filter on the reason (login refused, cloud unreachable). Variables: reason, error message.

To react to a value (too hot, water detected...), use the standard "device state" trigger on the feature.

**Scene action**

- **Refresh LaCrosse sensors**: reads one sensor, or all of them, now. Outputs: sensors read, online and offline.

**Dashboard widget**

- **LaCrosse View sensors**: without a chosen sensor, one row per sensor with its temperature and humidity (or "Offline", or the leak state); with a chosen sensor, live tiles of its measurements, its state, the age of its last reading, its model and location. The **Refresh** button reads the sensors now.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-lacrosse-view/issues).
