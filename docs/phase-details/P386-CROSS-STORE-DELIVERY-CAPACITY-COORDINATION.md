# P386 — Cross-store delivery slot reservation and carrier dispatch coordination

## Delivered
- Consolidated delivery creation verifies each child delivery's store slot still has a positive reserved count within capacity and persists the slot ID plus reservation state on the parent leg.
- Before contacting a carrier, one PostgreSQL transaction locks every child delivery and its selected slot across tenant contexts, verifies queued/unassigned state and reservation integrity, then atomically claims every child delivery for the same parent carrier run.
- Store Admin cannot independently assign a driver to a delivery claimed by a marketplace carrier. Child cancellation is blocked while the external carrier owns the delivery.
- A deterministic carrier rejection releases the child dispatch claims so a store can resume local fulfilment. Ambiguous network/provider outcomes keep the claims to prevent duplicate dispatch.
- Native recipient proof changes a reserved slot state to consumed. Parent capacity snapshots distinguish reserved, not-required, consumed and released states.

## Boundaries
- Store-level delivery slot capacity remains configured by each store; this phase coordinates the existing reservations across one parent run rather than inventing a platform-wide courier fleet capacity.
- Cross-provider global fleet quotas, automated carrier cancellation and exceptional release approval remain outstanding.
- Local PostgreSQL concurrency/RLS, migrations, TypeScript/build, provider sandbox and browser acceptance remain owner-deferred.

## Acceptance
- Added focused P386 source contract tests; authored but not executed here.
