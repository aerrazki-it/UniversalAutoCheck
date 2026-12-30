# Universal AutoCheck
Personal, read-only OBD-II scanner and hybrid log workbench. Experimental. No hardware validation yet.

## Run
Use Node.js 22 or 24. No npm dependencies are required. Run `npm test` and `npm start` in the extracted project. Open http://127.0.0.1:8777/obd.html in desktop Chrome or Edge. Windows users can double-click Start.cmd after installing Node.

## Without a car
In Advanced measurements, select dist/example.csv. This is synthetic data from three fictional blocks. Click a block for its trace. Jump to row 3 for the 0.42 V spread. Row 4 contains missing data. The simulation in /index.html is entirely separate. PROTOTYPE.md describes only that demo.

## With a vehicle
Use only with permission while parked. Use an ELM327-compatible USB serial adapter, its correct baud rate and the documented ISO 15765-4 CAN profile. Select Connect & scan, then the adapter port. Do not guess the protocol. Keep UDS off unless the controller is documented at 7E0/7E8, 11-bit 500 kbit/s. The scan uses service 01, 02 frame zero, 03, 07, 0A, 09 and 06 where supported. Optional UDS reads five identification fields. No ECU programming, clearing codes or actuations. Export before closing the tab. Keep VIN-bearing logs private.
 
## Toyota RAV4 Hybrid workflow
Use a compatible manufacturer diagnostic tool to record synchronised battery data. Convert to a single header CSV as in dist/example.csv, preserving actual block numbering, measurements and units. Use one row per sample, blanks for missing values. Supported headers include Block 1 (V), Battery Current (A), Battery Temperature 1 (C), SOC (%). Never substitute cells for blocks. The tool compares the provided columns only. Confirm all expected channels and acquisition times independently. Generic CSV and VCDS logs are also supported for charting. There is no direct Toyota battery ECU driver yet. No validated state-of-health estimate, component failure prediction, safety certification or mileage authentication.

Run tests with npm test before submitting changes. Never commit vehicle recordings or credentials.
