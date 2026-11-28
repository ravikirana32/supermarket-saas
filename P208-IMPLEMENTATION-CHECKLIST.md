# P208 Implementation Checklist

- [x] HTTPS-only provider HTTP client, with explicit localhost-only HTTP test override.
- [x] Conditional object creation with immutable version and idempotency headers.
- [x] SHA-256 and content-length metadata verification by version-specific HEAD.
- [x] Version-specific DELETE with digest/size/version, legal-hold and retention rechecks.
- [x] Sandbox conformance suite for conditional PUT, HEAD parity, immutable conflict, retention/hold guards and exact-version delete.
- [x] Append-only tenant-scoped provider certification/check history.
- [x] Tenant-scoped worker heartbeat and health read API.
- [x] Worker updates heartbeat for running, idle, degraded and failed states.
- [x] Explicit sandbox certification runner and durable PostgreSQL result persistence.
- [x] Production enablement remains blocked and false in schema and source.
- [x] Authenticated provider certification and worker-health APIs.
- [x] Contract tests, static verifier, delivery report and runbook.
- [ ] Run certification against the actual configured storage provider sandbox.
- [ ] Apply migration and validate tenant RLS, append-only triggers and DB role permissions.
- [ ] Validate worker heartbeat freshness with live worker restarts and multiple workers.
- [ ] Obtain separate security approval before any production provider enablement.
