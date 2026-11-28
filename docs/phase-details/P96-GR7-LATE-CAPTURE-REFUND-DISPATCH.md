# P96 — GR-07 Late Capture Refund Dispatch

## Scope
Governed provider dispatch for the late-capture refund liabilities created in P95.

## Delivered
- Added `billing.late_capture_refund_dispatches`, unique per tenant/obligation with a deterministic idempotency key, bounded attempts, lease and normalized dispatch state.
- Added append-only `billing.late_capture_refund_dispatch_events` and forced tenant RLS for both tables.
- Added a worker using the existing refund provider adapter and `REFUND_PROVIDER_ADAPTERS_JSON`.
- A provider 2xx response becomes `submitted`, never `confirmed`; explicit rejection becomes `rejected`; timeout/ambiguous response becomes `outcome_unknown`.
- Expired worker leases become `outcome_unknown`; the worker never automatically resends a previously attempted dispatch.
- Late-capture operator API now includes dispatch status, provider refund reference, attempt count and safe error code.
- Added deterministic contract probes, package scripts and migration documentation.

## Safety boundary
This phase does not treat provider acceptance as refund settlement. It does not mark the P95 liability paid, alter the original tender or bill, post finance journals, or issue inventory. P97 now supplies dedicated signed confirmation/failure callbacks and transactional liability/settlement journal handling. Historical obligations still require controlled finance journal backfill and final runtime acceptance.

## Validation
- P96 contract probe: 10/10 PASS.
- P96 source verification: 10/10 PASS.
- Existing P95 late-capture contract and source verification: rerun separately.
- PostgreSQL migration/RLS, provider sandbox and end-to-end acceptance are deferred to final local validation.

## Gap status
GAP-108 remains PARTIAL. No global gap status promotion is claimed.
