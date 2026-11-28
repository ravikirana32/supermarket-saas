# P207 Implementation Checklist

- [x] Tenant-scoped integrity schedule and due-work lease schema.
- [x] Database-time schedule claims using `FOR UPDATE SKIP LOCKED`.
- [x] Bounded active-tenant scan with cursor rotation.
- [x] Lease renewal during multi-page chain verification.
- [x] Repeatable-read audit snapshot and keyset pagination.
- [x] Canonical event hash, sequence, previous-hash and persisted-head checks.
- [x] Immutable integrity run and discrepancy persistence.
- [x] Generic worker failure evidence and redacted logs.
- [x] Authenticated platform APIs for integrity history and outbox operations.
- [x] Tenant-scoped aggregate and redacted dead-letter reporting.
- [x] MFA-protected, permission-checked and command-idempotent dead-letter replay with atomic audit append.
- [x] Provider capability handoff evaluator; production remains disabled.
- [x] Contract tests, verifier, artifacts, phase documentation and runbook.
- [ ] Apply/rollback migration and validate forced tenant RLS in PostgreSQL.
- [ ] Run two-worker lease contention, expiry and crash recovery tests.
- [ ] Run API authentication, permission and MFA integration tests.
- [ ] Certify configured provider in sandbox and obtain security approval.
- [ ] Complete production readiness review.
