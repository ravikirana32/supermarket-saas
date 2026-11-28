# GR7-09 delivery report — safe custody dual-control intake

## Delivered
Safe-drop cash movements now create a linked safe custody intake record atomically. A different authorized user must acknowledge receipt or rejection. Acceptance is permitted only when the physically received amount equals the dropped amount. Decision events are append-only and the Z report exposes safe custody status.

## API
`POST /api/cash/safe-custody-drops/:dropId/acknowledge`

Body: `{ "decision": "accepted" | "rejected", "receivedAmountMinor": "12345", "note": "..." }`.

The endpoint requires `cash.variance.approve`. The dropper cannot acknowledge their own drop.

## Migration
`database/migrations/202611250056-gr07-safe-custody-dual-control.sql`.

## Gap status
GAP-112 remains PARTIAL. This is source-level implementation; live PostgreSQL/RLS, API and cashier/receiver E2E acceptance are outstanding. No gap status was promoted.

## Validation
See `GR7-09-VERIFICATION-REPORT.md` for the exact checks performed and outstanding checks.
