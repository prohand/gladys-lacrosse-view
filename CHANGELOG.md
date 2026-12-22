# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-01

### Added

- First version of the LaCrosse View integration, created from the Gladys JavaScript template.
- LaCrosse View cloud account (email, password, optional location): every sensor is imported with
  its temperature, humidity, barometric pressure, heat index, feels like, wind chill, wind speed and
  direction, rain and water leak measurements, in the units chosen in the LaCrosse View app.
- Configurable refresh interval and offline delay; stale readings are never published as new.
- "Test the connection" button in the Configuration screen.
- Scene triggers: sensor offline, sensor back online, cloud connection lost.
- Scene action: refresh the LaCrosse sensors (one or all).
- Dashboard widget: all sensors at a glance, or the detail of one sensor.
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1, already the template's).

### Removed

- The template's demo devices, Open-Meteo weather example, actions, scene entries and widget.

[Unreleased]: https://github.com/prohand/gladys-lacrosse-view/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-lacrosse-view/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-lacrosse-view/releases/tag/v1.1.0
