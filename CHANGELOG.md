# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-10

### Added

- Playwright reporter `@pathlyhq/playwright/reporter`: local summary of the run and of the declared checkout journeys, with a link to the free Pathly audit.
- `journey()` builder, `runJourney(page, journey)` and `monitorJourney(test.info(), journey)`.
- With `PATHLY_API_KEY` and `PATHLY_CREATE_SCENARIOS=1`, passing journeys that do not exist yet are created as browser scenarios through the public `POST /v1/scenarios` endpoint.
- Docker image `ghcr.io/pathlyhq/pathly-playwright` based on the official Playwright image.

[Unreleased]: https://github.com/Pathlyhq/pathly-playwright/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Pathlyhq/pathly-playwright/releases/tag/v0.1.0
