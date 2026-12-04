# P503 — Superadmin chargeback integrity diagnostics surface

## Delivered
- Added the Superadmin action to load the P502 tenant-scoped chargeback ledger integrity endpoint.
- Displays issue count and flagged outbox IDs/issue codes alongside posting queue execution and retry controls.
- Keeps diagnostics read-only; no accounting entry is repaired or posted.
- Added a focused UI/API source contract.

## Validation
- Regression contract authored, not executed.
- Browser, TypeScript/build, API, PostgreSQL/RLS and finance acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
