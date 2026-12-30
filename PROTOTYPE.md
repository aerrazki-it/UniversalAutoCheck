# Universal AutoCheck (prototype working name)
A browser-based, simulation-only UX and diagnostic rules proof of concept. Open dist/index.html through a static web server.
No OBD hardware, vehicle access, machine learning model, OEM procedures, or live prices. The profile inventory and thresholds are intentionally synthetic.
The simulation fixture, rules, explanation library and UI are separate functions inside dist/app.js for this initial build; a future native implementation should split these into independent tested modules and adapters (e.g., .NET models and services).

## v0.3 diagnostic reading foundation

- `dist/acquisition.js`: normalized adapter frames, engineering-unit validation, missing/invalid data flags, source/fixture isolation, monotonically increasing frame sequence, bounded captured session and export.
- `dist/lab.js`: independent synthetic engine and battery models, observation-based evidence rules, simple trend extrapolation.
- `dist/lab-ui.js`: real-time synthetic stream, pause/step/replay, signal inspector, fault experiments, visual battery topology.
- Run `node tests/acquisition.test.cjs` to verify the configured models, quality controls and provenance.

No physical data transport, CAN/UDS decoding, validated PID maps, or OEM specifications. A native implementation should use a separate adapter boundary and bench validation. The simulated cell test is separate from block readings and cannot diagnose a real battery.

Illustration: generated conceptual cutaway. Logo assets: Simple Icons CDN; Mercedes-Benz, Cupra and Lexus from Wikimedia Commons (Mercedes-Benz Star 2022.svg, Cupra symbol.svg, Lexus Logo.svg). Brand marks identify manufacturers; no affiliation is implied.

## v0.4 Sensor Explorer
The registry (`dist/sensor-registry.js`) defines candidate channels by vehicle system, ECU source, engineering unit, signal kind and demonstration applicability. The explorer provides a searchable, filterable live catalogue and signal inspector, with per-profile normalized sessions, pins, trace export and missing-reading injection. Run `node tests/sensor-registry.test.cjs`. These are not universal OEM PID maps and cannot establish actual support for any vehicle; optional and unconfigured channels intentionally have no values. Physical measurements, derived data, commands, counters and status flags are distinguished.

## v0.5 responsive interface
The mobile layout retains thumb-accessible navigation and adapts to a full-width desktop/tablet workspace. Component inspector separates evidence, system operation and repair planning with links to scoped sensor views and standalone simulations. Sensor list pagination and a sticky desktop inspector keep the live stream running during selection; missing observations are not joined across graph gaps. All component and signal coverage remains illustrative, not manufacturer validated.

## v0.7 Single-scan inspection
`inspection.js` captures a separate normalized full-vehicle trace (six frames) and evaluates deterministic demonstration checks. Its analysis consumes readings, never the selected fault-scenario label. Eleven categories surface received/unconfigured/missing signals, check status, possible causes, impacts, follow-up tests and limitations. The profile-specific direct pressure and independent distance test fixtures are explicit scan sources, separate from the live catalogue's unconfigured OEM access. Scan findings/trace are stored in exported reports. Passing a check is not certification of component health; no real OEM diagnostic thresholds, DTC reads, or hardware communication are implemented.

Run `node tests/inspection.test.cjs` for profile/scenario and missing-data coverage alongside the existing tests.
