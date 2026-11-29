# P255 Implementation Checklist

- [x] Add ESC/POS byte encoder with 32/42-column receipt layouts and cut command.
- [x] Add private-LAN TCP printer transport.
- [x] Add allowlisted Linux/macOS serial printer transport.
- [x] Add cash drawer pulse through configured receipt printer.
- [x] Add generic serial line-decimal scale reader.
- [x] Add scale stability, kg/g conversion, calibration and tare offset.
- [x] Validate device host, serial path, baud rate and config keys.
- [x] Expose IPC methods and renderer controls.
- [x] Add contract tests, CI wiring and phase documentation.
- [ ] Run Electron build and package on macOS/Windows/Linux.
- [ ] Qualify supported physical printers, drawers and scale models.
- [ ] Implement vendor-specific scanner/payment terminal protocols and printer status diagnostics.
