# GR-04 to GR-05 Transition Decision

**Date:** 2026-11-25  
**Baseline:** P30 + GR4-14 cumulative

## Decision
Proceed to GR-05. GAP-046 and GAP-057 are explicitly deferred to a later PostgreSQL runtime-validation window. They are not resolved.

## Deferred gaps
- **GAP-046:** Inventory forced-RLS and cross-tenant/composite-foreign-key acceptance against a migrated PostgreSQL database.
- **GAP-057:** Warehouse concurrency, duplicate-transition, cross-tenant and outbox failure-recovery acceptance against PostgreSQL.

## Why deferred
The current execution environment does not provide a running PostgreSQL service, migration execution capability or the configured two-tenant integration fixtures. Source changes and tests exist, but claiming runtime success would be inaccurate.

## Register impact
- OPEN: 102
- PARTIAL: 101
- DEFERRED: 2
- RESOLVED: 30
- Total unique gaps: 235
- Outstanding: 205 (OPEN + PARTIAL + DEFERRED)

## Reopen criteria
Reopen GAP-046 and GAP-057 when a dedicated migrated PostgreSQL test database is available. Execute the integration suite with two distinct tenant UUIDs and record the complete test output, migration result and any fixes. Promote to RESOLVED only after the acceptance criteria pass.

## GR-05 guardrail
GR-05 must first reconcile already delivered P10/GR-04 batch and expiry functionality. Focus on genuinely remaining recall, traceability and inventory valuation gaps; do not duplicate completed functionality.
