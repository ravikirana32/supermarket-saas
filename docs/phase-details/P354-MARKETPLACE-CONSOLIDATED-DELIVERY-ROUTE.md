# P354 — Marketplace parent-order consolidated delivery route planning

## Delivered
- Added a customer-owned parent delivery run and per-store pickup-leg snapshots across the child tenants.
- Run creation verifies every child delivery exists, remains queued/unassigned, has a registered/shipping pickup address, and preserves the parent order's customer destination.
- Revalidates all-or-none slot selection and overlapping windows before creating a consolidated run.
- Uses the configured road-routing provider for a multi-pickup-to-customer route preview and ETA when every pickup/drop-off has valid GPS coordinates; otherwise records a truthful slot-sequence plan without inventing route metrics.
- Added idempotent parent-run creation, customer-scoped read APIs, tenant/user RLS, append-only event evidence and rollback migration.

## Boundaries
- P354 creates a consolidated route/dispatch plan, not a live courier booking. No child delivery is marked assigned or dispatched by this phase.
- Single-carrier multi-pickup booking, provider tracking callbacks and cross-tenant delivery-state convergence remain P355+ work.
- Local PostgreSQL/RLS/concurrency, provider routing, build/typecheck/test and browser acceptance remain owner-deferred.
