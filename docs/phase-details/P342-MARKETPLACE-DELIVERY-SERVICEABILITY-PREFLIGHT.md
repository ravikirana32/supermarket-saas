# P342 — Marketplace multi-store delivery serviceability preflight

## Delivered
- Marketplace checkout validates each child cart's delivery quote before creating the parent-order saga or any child order.
- Quote uses marketplace pricing channel and checks store delivery enablement, service zones, maximum distance, COD eligibility, required/selected slot, slot cutoff/preparation timing, delivery tax configuration and fee arithmetic.
- Cart resolution now preserves the requested per-store delivery slot for preflight and child checkout.
- Child checkout repeats the quote and remains authoritative for slot capacity reservation, preventing preflight from being treated as a reservation.

## Safety boundaries
- Preflight does not reserve capacity. Concurrent checkouts can still race; the existing transactional slot reservation at checkout decides the winner.
- Fees remain independently quoted per store. No shared courier, cross-store dispatch, common route or ETA is inferred.

## Gap status
GAP-183 is PARTIAL; GAP-198 remains OPEN.

## Deferred acceptance
Typecheck/build, automated tests, PostgreSQL/RLS, concurrent slot reservation, browser/mobile and production acceptance are deferred for local execution.
