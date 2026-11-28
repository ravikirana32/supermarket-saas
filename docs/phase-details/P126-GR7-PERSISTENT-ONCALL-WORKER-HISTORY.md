# P126 — GR-07 Persistent Worker Execution History and Superadmin Monitoring

## Objective
Move P125's process-local on-call worker telemetry into durable PostgreSQL history and expose permission-controlled operational monitoring to Superadmin.

## Delivered
- Durable worker runs with unique run ID, status, timestamps, duration, metrics and execution counters.
- Tenant-scoped worker batch history with outcome, duration and bounded failure metadata.
- Tenant-scoped retry and retry-exhaustion event history.
- Forced RLS on batch and retry-event tables.
- Durable telemetry integration in automatic handover and acknowledgement-timeout/re-escalation workers.
- Stale run and batch recovery to `interrupted` after a two-hour threshold.
- Read API protected by `platform.notifications.delivery.read`.
- Superadmin views for run history, last successful run, selected tenant batches and retry/failure events.

## Verification
- P126 persistence contract 10/10 PASS.
- P126 source integration 9/9 PASS.
- P114–P125 source regressions PASS.
- Static release preflight 94 ordered transactional migrations PASS.

## Acceptance still pending
PostgreSQL migration execution/rollback, forced-RLS and cross-tenant tests, real worker/API database integration, crash recovery, dependency-backed builds, browser E2E and deployed supervisor/log collection acceptance.

## Gap status
GAP-108 remains PARTIAL. No global status promotion; register remains 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).
