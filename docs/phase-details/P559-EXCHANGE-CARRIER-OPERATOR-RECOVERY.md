# P559 — Operator recovery for manual-review exchange carrier bookings

## Delivered
- Added a quote/store/tenant-correlated exchange carrier shipment reconciliation service.
- Allows explicit operator reconciliation of shipments in manual_review, without blindly creating another shipment.
- Reuses existing provider lookup identity checks and safe response handling.
- Added a recent-MFA, commerce order-management protected Store Admin API route.
- Exchange fulfilment read now returns linked carrier shipment identity/status; Store Admin displays a reconciliation action for creating, outcome_unknown and manual_review shipments.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, PostgreSQL/RLS/concurrency, carrier sandbox/webhook and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
