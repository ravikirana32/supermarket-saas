# P120 Implementation Checklist — GR-07 Worker Recovery and Operational Resilience

- [x] Add a shared tenant transaction wrapper for both automatic on-call workers.
- [x] Retry bounded transient PostgreSQL failures: serialization failure, deadlock, lock timeout and transient connection shutdown/errors.
- [x] Use a fresh connection and transaction for every retry attempt.
- [x] Roll back failed attempts before retry and always release acquired connections.
- [x] Bound lock wait, statement execution and idle-in-transaction time.
- [x] Restore in-memory worker counters after failed attempts so retries do not inflate reported results.
- [x] Keep tenant context explicitly established before worker writes.
- [x] Preserve P119 tenant/team advisory lock, row locks, SKIP LOCKED, idempotency and manual assignment protections.
- [x] Add dependency-free retry contract and source integration verifiers.
- [x] Add root/API package scripts and synchronized phase documentation.
- [ ] Execute both workers against live PostgreSQL with induced deadlocks/lock timeouts and seeded multi-tenant data.
- [ ] Run forced-RLS/cross-tenant, worker-supervisor restart, full API/Superadmin build and browser/operator E2E acceptance.
