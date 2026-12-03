# P345 — Marketplace delivery slot-window coordination

## Delivered
- Delivery quote output now includes the selected slot's start and end timestamps.
- Marketplace multi-store delivery preflight collects all child-store quote windows before creating the parent-order saga.
- If any store selects a slot, every participating store must select one. Selected windows must have a non-empty time intersection; otherwise checkout is rejected before any child order is created.
- Child checkout continues to perform the authoritative transactional capacity reservation for each store.

## Boundaries
This does not create a shared capacity pool or atomically reserve all store slots in one cross-tenant transaction. A race may still cause a later child checkout to fail its own reservation; the existing marketplace saga/compensation path handles that outcome. No shared courier, route or ETA is implemented.

## Gap status
GAP-183 remains PARTIAL. GAP-198 remains OPEN.

## Deferred acceptance
Typecheck/build, automated tests, PostgreSQL/RLS, concurrent slot reservation, migration execution (no migration added), browser/mobile and production acceptance are deferred for local execution.
