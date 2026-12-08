# P783 — Shiprocket warehouse pickup batch recovery

## Delivered
- Added a tenant/store-scoped batch recovery operation for unresolved Shiprocket pickup requests.
- Selects at most 50 Shiprocket shipment rows with `pickup_request_started` or `pickup_request_outcome_unknown`, no persisted pickup timestamp and complete provider order/shipment IDs.
- Reuses the existing provider identity-checked single-shipment reconciler sequentially; per-shipment errors are isolated.
- Returns scanned, confirmed, unresolved and error counts and adds a conditional Store Admin batch recovery action.
- Recovery is evidence-only and never submits or retries a pickup request.

## Validation
- Focused source-contract suite authored, not executed.
- TypeScript/build, API integration, PostgreSQL/RLS, concurrency, browser and live Shiprocket acceptance remain owner-deferred. No gap status promotion.
