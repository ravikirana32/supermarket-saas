# P126 Implementation Checklist — Persistent On-call Worker History

- [x] Add durable worker run schema and indexes.
- [x] Add tenant-scoped worker batch history.
- [x] Add tenant-scoped retry and retry-exhaustion history.
- [x] Force RLS on tenant batch and retry-event tables.
- [x] Persist run start/completion and aggregate metrics.
- [x] Persist tenant batch start/completion/failure and duration.
- [x] Persist bounded retry metadata without raw error messages.
- [x] Mark stale runs and batches interrupted after the two-hour recovery threshold.
- [x] Integrate durable telemetry into both on-call workers.
- [x] Add permission-protected tenant-filtered history API.
- [x] Add Superadmin worker run, batch, retry and last-successful-run views.
- [x] Add contract/source probes and package scripts.
- [x] Preserve P114–P125 source regressions and manual assignment/capacity protections.
- [x] Update delivery history, phase tracker, roadmap and master gap checkpoint.
- [ ] Apply and rollback migration 098 in PostgreSQL.
- [ ] Execute forced-RLS and cross-tenant integration tests against real tenant sessions.
- [ ] Validate real worker telemetry writes, API reads and stale-run recovery.
- [ ] Run dependency-backed API/Superadmin builds and browser/operator E2E.
