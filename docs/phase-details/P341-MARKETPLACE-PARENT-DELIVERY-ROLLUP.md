# P341 — Marketplace parent-order delivery visibility rollup

## Goal
Give a marketplace customer one truthful delivery overview for a multi-store parent order while retaining each store's existing delivery ownership and tenant boundary.

## Delivered
- Parent-level delivery status derived from child delivery legs.
- Counts for configured and missing legs, queued legs, active legs, delivered legs and attention-required legs.
- Per-store leg identity, child order identity, tracking code, created timestamp and delivered timestamp.
- Explicit `consolidationStatus: not_consolidated` and false flags for shared courier, route and ETA availability.

## Boundaries
This phase does not assign one courier across tenants, merge delivery records, change store dispatch permissions, calculate cross-store delivery fees/serviceability, or infer an ETA. Child delivery details continue to be loaded through their existing tenant-scoped customer-order service.

## Gap status
GAP-183 advances to PARTIAL; GAP-198 remains OPEN. P341 is a customer-visibility prerequisite, not courier consolidation completion.

## Deferred acceptance
Typecheck, builds, automated tests, migrations (none added), PostgreSQL/RLS runtime, browser/mobile E2E and production acceptance are deferred for local execution.
