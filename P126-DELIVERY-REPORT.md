# P126 Delivery Report — GR-07 Persistent Worker Execution History and Superadmin Monitoring

## Baseline
- Cumulative source baseline: P125 (`supermarket-saas-P125-GR7-cumulative.zip`).
- P114–P125 source, migrations, tests, reports and historical archive paths are retained.

## Delivered
- Added migration `202611260098-gr07-notification-oncall-worker-history.sql`.
- Added durable worker-run records with run ID, worker name, status, start/finish timestamps, duration, aggregate metrics and execution counters.
- Added tenant-scoped batch history with running/succeeded/failed/interrupted states, durations and bounded error metadata.
- Added tenant-scoped retry/retry-exhaustion events with attempt, maximum attempts, SQLSTATE and error class; raw messages and SQL are never persisted.
- Enabled and forced RLS on tenant batch and retry-event tables using `app.tenant_id`.
- Connected both automatic handover and acknowledgement-timeout/re-escalation workers to durable telemetry. Persistence is best-effort so an observability storage failure does not stop alert ownership processing; failures emit a sanitized persistence warning.
- Added stale-run reconciliation: a same-worker run left running for more than two hours is marked interrupted at the next start. Stale tenant batches are marked interrupted when that tenant is next processed.
- Added permission-protected `GET /platform/notifications/on-call-worker-history` API. Run summaries are operational metadata; batch and retry details are tenant-filtered under RLS.
- Added Superadmin persistent worker monitoring with run summaries, last successful execution, tenant batch history and retry/failure events.
- Added P126 persistence contract/source integration probes and package scripts.

## Verification
- P126 persistence contract: 10/10 PASS.
- P126 source integration: 9/9 PASS.
- P125 observability contract: 16/16 PASS.
- P125 source integration: 9/9 PASS.
- P115 source integration: 18/18 PASS.
- P116 source integration: 20/20 PASS.
- P114 and P117–P124 source integration regressions: PASS (see verification report).
- Changed Node syntax checks: PASS.
- Changed TypeScript/TSX syntax transpilation (platform routes and Superadmin main): 2/2 PASS.
- Root/API package JSON parsing: PASS.
- Static release preflight: 94 ordered transactional migrations PASS.

## Limitations / final local validation
- Migration 098 has not been applied to PostgreSQL in this environment.
- Worker database writes, RLS policies, monitoring API queries, stale-run reconciliation and Superadmin browser behavior have not been exercised against a live database/deployed app.
- Full dependency-backed TypeScript typecheck/build and browser/operator E2E remain pending; the available typecheck is blocked by missing installed React/react type dependencies in this environment.
- Telemetry persistence is best-effort and intentionally does not fail the on-call worker's core workflow if the history store is unavailable. Deployments must apply migration 098 before expecting durable history.
- Process supervisor/log collector integration and production alert thresholds remain operational deployment work.

## Cumulative package integrity
- Archive: `supermarket-saas-P126-GR7-cumulative.zip`
- ZIP size: approximately **1.745 MB** (1.664 MiB).
- Archive entries: **1,006** (936 files and 70 directory entries).
- P125 baseline entries retained: **998/998**; no previous archive paths removed.
- Root manifest: **935/935** files verified.
- GR-07 manifest: **799/799** files verified.
- ZIP CRC: PASS; external SHA-256 sidecar: PASS.

## Gap status
- No master gap status promotion. GAP-108 remains PARTIAL.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
