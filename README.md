# Universal AutoCheck
Personal, read-only OBD-II scanner and hybrid log workbench. Experimental. No hardware validation yet.

## Scanner workspace (v0.21)

The server opens one scanner at /, /index.html and /obd.html. The same tab remembers the training model, scenario, options and last virtual report. Changing model clears the previous evidence. Only RAV4 supports the extra two training reads. Other models use generic engine responses. Practice exercises use their own examples. /usb.html never restores training results. USB captures stay in memory, so export before navigating away.

The versioned JSON interface and Windows / Android development instructions are in [API.md](API.md).

## Run with one command

Install Node.js 22 or 24 and Python 3.11 or 3.12 with pip and venv. From the repository root:

```sh
npm start
```

The first launch creates a project-local .venv and installs simulator/requirements.txt (internet required on first install). Subsequent launches check the installed versions and reuse them. No activation, npm install or COM pair is required. On Windows the launcher opens your default browser. You can also double-click Start.cmd. Ctrl+C stops the server.

- Simulator: http://127.0.0.1:8777/obd.html — check the orange banner and click Run virtual scan.
- Hardware: choose Open USB scanner or open http://127.0.0.1:8777/usb.html in desktop Chrome or Edge. This page uses Web Serial. No automatic connection.
- USB only without Python: npm run usb. Stop any other server first.
- Fault simulation: npm start -- --scenario=fault. Other choices are normal, missing and broken-vin.
- Tests: npm test and npm run test:sim.

## Without a car
In Advanced measurements, select dist/example.csv. This is synthetic data from three fictional blocks. Click a block for its trace. Jump to row 3 for the 0.42 V spread. Row 4 contains missing data. The original illustrative exercises live under /practice.html. They share the training model but use separate example measurements.

## With a vehicle
Use only with permission while parked. Use an ELM327-compatible USB serial adapter, its correct baud rate and the documented ISO 15765-4 CAN profile. Select Connect & scan, then the adapter port. Do not guess the protocol. Keep UDS off unless the controller is documented at 7E0/7E8, 11-bit 500 kbit/s. The scan uses service 01, 02 frame zero, 03, 07, 0A, 09 and 06 where supported. Optional UDS reads five identification fields. No ECU programming, clearing codes or actuations. Export before closing the tab. Keep VIN-bearing logs private.
 
## Toyota RAV4 Hybrid workflow
Use a compatible manufacturer diagnostic tool to record synchronised battery data. Convert to a single header CSV as in dist/example.csv, preserving actual block numbering, measurements and units. Use one row per sample, blanks for missing values. Supported headers include Block 1 (V), Battery Current (A), Battery Temperature 1 (C), SOC (%). Never substitute cells for blocks. The tool compares the provided columns only. Confirm all expected channels and acquisition times independently. Generic CSV and VCDS logs are also supported for charting. There is no direct Toyota battery ECU driver yet. No validated state-of-health estimate, component failure prediction, safety certification or mileage authentication.

Run tests with npm test before submitting changes. Never commit vehicle recordings or credentials.

## v0.12 — Coverage and recording
Under Vehicle capture choose one scan or up to 10 additional sweeps. These repeat advertised Mode 01 data sequentially, with a reply timestamp per request. Review Recorded readings after disconnecting. JSON includes the first pass in events, the extra sweeps in samples and the first-pass per-responder summary in coverage. Missing means an expected reply was absent or unmatched. A controller that never advertised anything cannot be inventoried this way. A received reply may still be raw.

The optional 7E0 identification path also asks for UDS DTC status (19 02 FF) after identification completes. It stops on denial. Only enable this on the documented address/profile described above. Hex UDS identifiers require matching manufacturer documentation. Mode 06 test values and limits remain raw hex until the scale is known. Incomplete emissions readiness does not establish a vehicle fault. No new OEM battery, TPMS or mileage access is implied.

## v0.13 — local protocol backend
Run npm start. Open http://127.0.0.1:8777/protocols.html for editable recording examples, or /usb.html for USB acquisition. Web Serial still owns the port. On localhost the OBD scan posts ELM replies to the Node decoder. Optional UDS identification is still parsed in the browser. The server binds to loopback and has no remote vehicle command endpoint. The static demo alone cannot run the Node API.

- GET /api/protocols lists live profiles, recording formats and unimplemented paths.
- POST /api/decode accepts application/json up to 256 KiB. For example, {"protocol":"obd","data":"41 0C 1A F8"} returns 1726 rpm. Values come from supplied bytes. The API does not save records.
- USB ELM profiles 1–5 use headers off for J1850 PWM/VPW, ISO 9141-2 and ISO 14230-4 slow/fast initialisation. These require matching electrical hardware. Legacy scope is services 01/02/03/07. No per-ECU identity, cross-controller correlation or complete KWP coverage. CAN profiles 6–9 retain headers. All physical paths remain hardware-unverified.
- Offline can and can-fd validate payload lengths and IDs. iso-tp accepts one ordered normal-address response without flow control frames, up to 4095 bytes, with fd:true for CAN FD. It does not transmit flow control. uds handles selected identification, status and refusal replies. Unmapped bytes remain raw.
- Offline doip expects one complete protocol version 2/3 packet. someip reads one base header and payload. Neither establishes sessions. j1939 extracts 29-bit ID fields only. lin checks protected identifier and checksum from an already captured frame. These paths require an external source of recordings.
- No TPMS radio, OEM battery/mileage definitions, vehicle Ethernet driver, FlexRay, MOST, direct sensor-bus or calibration access is included. These are explicitly unavailable in the capability list.

## v0.14 — Python virtual CAN lab (no vehicle required)
Open http://127.0.0.1:8777/obd.html after npm start and verify the orange SIMULATION label. Select 2 sweeps and Run virtual scan. First RPM is 1726, then 1776 and 1826. Try UDS identification on the simulated profile. Full virtual scans use independent simulator processes.

Stop with Ctrl+C and run npm run sim -- --scenario=fault for P0123, missing for a silent 7E9 RPM reply or broken-vin for a sequence error. Set $env:UAC_TRACE="1" in PowerShell before launching to print the virtual CAN frames, including ISO-TP flow control. No COM drivers or real serial access in this mode.

### Test the browser serial transport
Use an existing paired virtual null-modem connection, e.g. COM5 ↔ COM6. Never select a physical device. Stop the sim server. Start the emulator on one end:
```powershell
.venv\Scripts\python.exe simulator\elm.py --port COM5 --scenario fault
```
In another terminal run npm run usb, reload /usb.html in Chrome/Edge, select 38400 and 11-bit 500 kbit/s, then Connect & scan on COM6. The simulation banner appears after ATZ identifies UAC-SIM. COM names are examples. A pair must exist and both endpoints must be accessible. No third-party ELM emulator is needed.

The Python process contains two python-can virtual bus endpoints, one adapter and one vehicle modelling two responder IDs. It implements only the scanner's own ELM command subset, fixed synthetic fixtures and simplified ISO-TP. This tests scanner logic, not real bus timing, electrical behaviour, USB drivers or Toyota-specific coverage.

## EGR training exercise
Run npm start and select EGR · reference drive, then Run virtual scan. Repeat with EGR · progressive restriction. Keep five extra sweeps. Each full scan starts an isolated emulator. CLI defaults are --scenario=egr-reference or --scenario=egr-restricted.

Each 0101 status poll advances the exercise by one step at fixed engine and road speeds. The virtual ECU derives fresh air and EGR error from a simplified flow balance. Its pending P0401 monitor uses three consecutive errors at or below −35%. The scanner separately checks same-ECU RPM, commanded EGR, error and fresh airflow and reads pending codes again after the sweeps. The report is included in JSON exports. Thresholds are synthetic training assumptions. This exercise has no OEM calibration or physical validation and is disabled for USB scans.

## Offline diagnostic library (v0.17)
Open Diagnostic library on the scanner page. Select a provider, enter a unique vehicle profile (include year, powertrain and ECU variant) and a source reference with revision. Preview a local JSON file, review the counts, then save. Imports are stored separately in this browser's localStorage for this origin. There is no remote sync. Keep original files as backups. Remove deletes one batch. Only load authorised files. The 4 MB input limit and browser quota apply.

- Manufacturer documentation uses manually transcribed version 1 JSON. PDF extraction is not included.
- In-house definitions use the same format. Optional tests must cover every rule and pass before the batch is labelled fixture checked. This label does not validate a vehicle.
- Scanner recordings accept exported simulation and Web Serial scans. Only selected 01 and 22 payloads are retained, excluding 22F1xx, 09 and error events. No automatic anonymisation guarantee. Use non-identifying profile names and references.
- Optional plugins are discovered under dist/plugins/<name>/import.js. Install only trusted code. To uninstall OBDb delete dist/plugins/obdb and reload the library. No package change, restart or network access required. Delete existing OBDb batches separately if desired. Normalised rules and attribution still work after removal.

Try dist/example-rpm.json with an exported normal virtual scan. Select the same vehicle profile for both imports. Expand the RPM rule to inspect matching observations. The unsigned, MSB-first bit offset starts after the echoed service and PID/DID. Scaling is raw × mul / div + add. Definitions match exact profile, responding ECU and command only. They never add live requests or change native scan results. Results are offline comparisons, not diagnoses. Conflicting batches remain separate.

OBDb accepts local signalsets/v3 JSON files, not entire repositories. Supply the source URL and revision as reference. Supports a subset of explicit 11-bit responses, unsigned numeric Mode 01 and 22 signals up to 32 bits. Also supports signed two's complement and simple integer lookup tables. Excludes filtered commands, special addressing and sentinel formats. Debug filters are displayed as metadata, not evaluated. Check applicability, units and scaling independently. Some scans won't contain matching commands. No OBDb dataset is bundled. See https://github.com/OBDb for attribution and licence terms on imported data.

## RAV4 training profile (v0.18)
Run npm start, keep the RAV4 training option checked and run a virtual scan. This adds two fixed UDS reads to the synthetic bench. They use request 700 and response 708. Normal returns 122508 km and 13.90 V. The throttle fault exercise uses a separate miles and lower-voltage fixture, with no assumed causal relationship. The missing-reply exercise omits voltage. These examples do not represent a specific production ECU, model year or real vehicle. USB requests are unchanged.

Export a scan and load it in Diagnostic library with the same profile label as your local RAV4 signalset. Use a new reference when reimporting old definitions to pick up lookup tables and signed fields. Imported definitions never authorise transmissions.

Training field layout and scaling for 220103 and 221002 adapted from [OBDb Toyota RAV4 contributors](https://github.com/OBDb/Toyota-RAV4/blob/main/signalsets/v3/default.json) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Adapted field definitions retain that licence. Example measurements are synthetic.

## Learning guide (v0.20)
Tap a request code or its Explain row in the capture log. Faults in a multi-code response have individual explanations. Select a component to explore the typical signal path. Try 0105 for a thermistor voltage divider or P0123 in the throttle fault scenario for a position sensor. Sliders change teaching examples only. The examples are conceptual and do not provide vehicle pinouts or test specifications.

Select a saved definition batch under Learning guide to display matching controller and command definitions alongside the lesson. Check the vehicle variant yourself. OBDb descriptions are shown where supplied. Reimport older batches with a new revision to preserve descriptions. Built-in lessons live independently of plugins. No requests or exported measurements change.

Background reading from HELLA Tech World
- [Coolant temperature sensor](https://www.hella.com/techworld/uk/technical/sensors-and-actuators/test-coolant-temperature-sensor/)
- [Throttle potentiometer](https://www.hella.com/techworld/en/technical/sensors-and-actuators/throttle-potentiometer/)
- [EGR](https://www.hella.com/techworld/en/technical/car-electronics-and-electrics/exhaust-gas-recirculation/)
