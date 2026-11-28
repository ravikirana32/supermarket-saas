# P206 Implementation Checklist

- [x] Tenant audit integrity run evaluator with HEALTHY/DEGRADED/FAILED/NOT_OBSERVED states.
- [x] Due-time scheduler planner with disabled, wait and active-lease outcomes.
- [x] Schema for tenant schedule, leases, immutable integrity runs and discrepancy history.
- [x] Tenant-scoped outbox aggregate dashboard model and redacted dead-letter summaries.
- [x] Dead-letter requeue authorization contract with MFA, recent step-up, reason and command idempotency.
- [x] Timeout-before-write and timeout-after-write deterministic provider simulator.
- [x] Digest/size/version-aware recovery and mismatch quarantine.
- [x] Three-party cleanup governance contract with expiry and execution-time retention/legal-hold rechecks.
- [x] Cleanup permit explicitly does not delete provider objects.
- [x] Forced tenant RLS and immutable operational-evidence triggers in migration.
- [x] Operational artifacts, schema, contract tests, verifier and runbook.
- [ ] Apply and rollback migration in PostgreSQL; validate forced RLS and triggers.
- [ ] Run schedule concurrency, expired lease, multi-worker outbox and transactional audit tests.
- [ ] Connect real provider and execute network fault injection in its sandbox.
- [ ] Validate real dead-letter requeue and provider receipt handling.
- [ ] Execute dual-control cleanup in a disposable provider environment.
- [ ] Obtain security/operations owner approval and production acceptance evidence.
