# P125 Implementation Checklist

- [x] Unique worker run IDs.
- [x] Structured run start/completion events.
- [x] Tenant-batch start/success/failure events and duration.
- [x] Retry and retry-exhaustion telemetry.
- [x] Aggregate counters and process-local health projection.
- [x] Privacy-safe event payloads (no tenant/operator IDs, SQL or raw error text).
- [x] Integrate both on-call workers and shared retry helper.
- [x] Add contract and source-integration probes.
- [x] Add runbook and package commands.
- [x] Preserve P114–P124 regressions and cumulative archive.
- [ ] Deployed log collector/supervisor acceptance.
- [ ] Durable monitoring history and Superadmin monitoring API/dashboard (follow-up phase).
- [ ] Live PostgreSQL and full browser/operator E2E (final local validation).
