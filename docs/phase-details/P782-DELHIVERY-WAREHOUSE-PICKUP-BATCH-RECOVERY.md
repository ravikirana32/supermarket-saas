# P782 — Delhivery warehouse pickup batch recovery

## Delivered
- Added a store-scoped batch recovery operation for unresolved Delhivery pickup requests.
- Selects at most 50 shipment rows for the current tenant/store with `pickup_request_started` or `pickup_request_outcome_unknown`, no persisted pickup ID/time, and a tracking code.
- Reuses the existing single-shipment waybill-evidence reconciler sequentially; each shipment failure is isolated so later candidates continue.
- Returns scanned, confirmed, unresolved and error counts with per-shipment outcomes.
- Added a Store Admin action shown only when unresolved Delhivery pickup requests exist.
- Recovery is evidence-only: it never calls the pickup creation API or retries an unknown request.

## Validation
- Focused source-contract suite authored, not executed.
- TypeScript/build, API integration, PostgreSQL/RLS, concurrency, browser and live Delhivery acceptance remain owner-deferred.
- No master gap status is promoted from source-only evidence.
