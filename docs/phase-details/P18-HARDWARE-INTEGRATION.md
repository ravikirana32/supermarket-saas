# P18 — Hardware Integration

## Delivered source

### Electron hardware boundary
- Hardware-related operations are exposed through a narrow preload API using named IPC methods.
- Context isolation, sandboxing and disabled renderer Node integration remain enabled.
- Hardware IPC and credential IPC reject frames outside the packaged `file://` application or the fixed development origin `http://127.0.0.1:5173/`.
- No arbitrary command execution, shell arguments, filesystem paths or raw device handles are accepted from the renderer.
- Device configuration is stored in the POS user-data directory with restrictive file permissions; terminal credentials continue to use Electron `safeStorage`.

### Device discovery and configuration
- Linux USB discovery uses `lsusb`.
- macOS USB discovery uses `system_profiler SPUSBDataType`.
- Windows device discovery uses PowerShell `Get-PnpDevice` with a fixed command and no user-supplied arguments.
- Discovery is best-effort, time-limited and bounded in output size. The result is diagnostic information and does not automatically claim that a device is a supported POS peripheral.
- Local device registry supports barcode scanner, receipt printer, cash drawer, weighing scale and payment terminal types with USB, serial, network, keyboard-wedge and OS-printer connection labels.
- Duplicate device IDs, invalid device types, invalid connections and oversized configuration entries are rejected.

### Barcode scanning
- Keyboard-wedge scanner input can be captured in the POS barcode field; Enter submits the scanned code through the authenticated POS catalogue search endpoint.
- This supports scanners that emulate keyboard input without a vendor SDK.

### Receipt printing
- Receipt print requests are rendered as escaped HTML in a sandboxed hidden BrowserWindow.
- The OS print dialog is used, allowing the cashier to select an installed printer.
- The POS receipt view exposes a print action.
- This is an OS print-dialog integration, not a raw ESC/POS implementation or guaranteed thermal-width/layout driver.

### Scale and payment terminal boundary
- POS includes a manual weight field and local device configuration entry for weighing scales. It does not yet read serial/USB scale frames or apply calibrated weight automatically to a quote.
- Payment terminal device metadata can be configured, but there is no provider-specific payment SDK/protocol. The existing P15 signed server adapter remains the authority for payment confirmation.
- Cash drawer device metadata can be configured; physical drawer kick pulse is not implemented until a supported printer/serial adapter is selected.

## API / IPC surface
- `posBridge.discoverHardware()` — bounded OS device discovery.
- `posBridge.listHardware()` — read local device registry.
- `posBridge.saveHardware(devices)` — validate and persist local device registry.
- `posBridge.printReceipt(receipt)` — invoke OS print dialog for escaped receipt content.
- Existing `runtimeInfo`, terminal credential save/read/clear are now also restricted to trusted IPC senders.

## Security notes
- The renderer cannot execute OS commands or open device paths.
- OS discovery command and arguments are fixed in the Electron main process.
- Receipt content is HTML-escaped before rendering.
- Local hardware configuration contains no terminal secrets or payment card data.
- Payment card data must never be stored in POS local configuration; provider terminals must handle sensitive cardholder data.

## Limitations / next steps
- No direct serial-port package/adapter is installed or executed.
- No ESC/POS raw printing, printer status polling, paper-out/jam diagnostics or cutter control.
- No cash drawer pulse command.
- No scale serial protocol, calibration, unit conversion, tare or weight-stability checks.
- No payment terminal provider SDK, pairing, transaction initiation or provider reconciliation.
- USB discovery output is diagnostic only and requires manual device assignment.
- Hardware configuration sync across terminals/cloud and device health telemetry are not implemented.
- Full Electron build, hardware tests on Windows/macOS/Linux, and physical device tests remain release gates.
