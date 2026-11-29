# P255 — POS Hardware Runtime Adapters

## Delivered
- ESC/POS receipt byte generation with configurable 32/42-column thermal layouts, alignment, line items, footer and paper cut command.
- Direct network printing to an explicitly configured private IPv4 printer (TCP, default port 9100) and serial printing through a fixed OS serial configuration command with allowlisted device paths and baud rates.
- Cash drawer pulse command (ESC/POS kick) routed through the configured receipt printer; pulse pin and timing are bounded.
- Generic serial line-decimal weighing-scale reader with bounded serial device paths, supported baud rates, configurable kg/g conversion, calibration factor, offset/tare offset, stable sample count and tolerance.
- Hardware config validation prevents arbitrary network hosts, serial device paths, unknown config keys and oversized values.
- Added narrow preload IPC methods and POS UI configuration/test controls for ESC/POS, drawer pulse and scale reading.

## Hardware protocol boundaries
- Scale support is a generic line-decimal serial protocol, not certification for CAS, Toledo or other vendor-specific protocols. A scale must emit parseable numeric line samples.
- Network ESC/POS reports bytes accepted by the TCP socket; it does not prove physical paper output or printer health.
- Serial support is enabled on Linux/macOS device paths. Windows COM serial runtime remains unimplemented in this phase.
- USB scanner remains keyboard-wedge. Vendor-specific barcode protocols and payment terminal SDK/pairing/reconciliation remain open.
- Printer cutter/status/paper-out/jam polling and direct USB HID remain open.

## Validation
Source contract tests and UI controls are CI-wired but not executed in this authoring environment. Full Electron build/package and physical device qualification on macOS, Windows and Linux remain pending. GAP-091 and GAP-117 advance to PARTIAL; GAP-116 remains PARTIAL; GAP-118 and GAP-120 remain OPEN.
