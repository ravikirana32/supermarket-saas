# P285 — POS Payment and Hardware Integrations

## Source delivery
- Server-side Razorpay order creation with server-held credentials, fixed HTTPS provider origin and a bounded timeout.
- Tenant/store/terminal/bill-scoped idempotent payment attempts; reused keys with a changed amount are rejected.
- Razorpay order/payment signature verification records authorization evidence only. It does not itself mark a bill paid; existing signed settlement authority remains responsible for tender posting.
- Tenant-RLS hardware profile persistence for printers, scanners, cash drawers, weighing scales and payment terminals, with device-specific configuration allowlists and private IPv4 printer validation.
- Migration, rollback and source contract tests included.

## API
- POST /api/pos/payments/razorpay/order
- POST /api/pos/payments/razorpay/confirm
- GET /api/pos/payments/bills/:billId/attempts
- GET /api/pos/hardware/profiles
- PUT /api/pos/hardware/profiles

## Configuration and limitations
Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in the API secret manager. Do not expose the secret to clients. Terminal SDK pairing, provider capture/status reconciliation, vendor-specific printer health/HID and physical device qualification remain open.

## Validation
Typecheck/build, migration/rollback execution, PostgreSQL RLS, Razorpay sandbox, concurrency, payment settlement E2E and physical hardware tests were not run. GitHub Actions remain manually disabled.
