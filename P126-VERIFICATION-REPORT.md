# P126 Verification Report — GR-07 Persistent Worker Execution History

## Source / contract checks
- P126 persistence contract: **10/10 PASS**.
- P126 source integration: **9/9 PASS**.
- P125 observability contract: **16/16 PASS**.
- P125 source integration: **9/9 PASS**.
- P115 acknowledgement regression: **18/18 PASS**.
- P116 analytics regression: **20/20 PASS**.
- P114 handover regression: **15/15 PASS**.
- P117 capacity routing regression: **13/13 PASS**.
- P118 capacity selection regression: **9/9 PASS**.
- P119 concurrency regression: **10/10 PASS**.
- P120 transaction recovery regression: **9/9 PASS**.
- P121 fault-injection source integration: **5/5 PASS**.
- P122 PostgreSQL recovery source integration: **5/5 PASS**.
- P123 multi-worker/RLS source integration: **8/8 PASS**.
- P124 lifecycle source integration: **7/7 PASS**.
- Changed Node syntax checks: **PASS**.
- Changed TypeScript/TSX syntax transpilation (platform routes and Superadmin main): **2/2 PASS**.
- Root/API package JSON parsing: **PASS**.
- Static release preflight: **94 ordered transactional migrations PASS**.

## What these checks establish
- Durable run insert/update statements are connected to both on-call workers.
- Tenant batch and retry-event writes set `app.tenant_id` in a transaction.
- Migration source enables and forces RLS for tenant batch and retry-event tables.
- Worker retry telemetry is awaited and includes tenant scope for persistence.
- API route requires `platform.notifications.delivery.read`; tenant batch/event reads run after tenant context is set.
- Superadmin includes persistent run, batch, retry and last-successful-run views.
- Stale runs and tenant batches have an interrupted-state recovery path.
- Structured logs continue to exclude tenant identifiers, raw errors and SQL text.

## Not run — final local validation
- Apply/rollback migration 098 against PostgreSQL.
- Forced-RLS positive/negative tests using real tenant sessions.
- Worker writes and API query execution against PostgreSQL.
- Real process crash followed by stale run/batch reconciliation.
- Dependency-backed API/Superadmin TypeScript typecheck/build and browser E2E (typecheck is blocked by missing installed React/react type dependencies in this environment).
- Production scheduler, supervisor, log aggregation and alert acceptance.

No database, runtime, deployed dashboard or production success is claimed by source probes and syntax checks.

## Archive integrity
- P125 cumulative archive retained entry-for-entry.
- Root and GR-07 SHA-256 manifests regenerated and verified against the extracted source tree.
- ZIP CRC and external SHA-256 sidecar verified after packaging.
- Exact archive size, entries, retained paths and digest are recorded in the P126 delivery output.

## Verified cumulative package measurements
- ZIP size: approximately **1.745 MB** (1.664 MiB).
- Archive entries: **1,006** (936 files and 70 directory entries).
- P125 archive paths retained: **998/998**; 8 new files added.
- Root manifest: **935/935**; GR-07 manifest: **799/799**.
- ZIP CRC: PASS; external SHA-256 sidecar matches the packaged archive.

## Gap status
- No master gap status promotion. GAP-108 remains PARTIAL.
- Global register: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
