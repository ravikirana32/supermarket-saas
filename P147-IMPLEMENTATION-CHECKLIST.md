# P147 Implementation Checklist — GR-07 Verification Hardening

- [x] Add durable verification attempt ledger linked to apply, approval and scheduler runs.
- [x] Enforce monotonically increasing attempt numbers per apply run.
- [x] Enforce at most one running verification attempt per apply run.
- [x] Add append-only verification attempt event history.
- [x] Validate verification counters as non-negative safe integers.
- [x] Persist verification findings fingerprint and SHA-256 evidence digest.
- [x] Mark attempts interrupted when their scheduler run becomes stale.
- [x] Add MFA/permission-protected operator retry request for failed/interrupted attempts.
- [x] Have scheduler consume retry requests and create new attempt records.
- [x] Ensure retry execution uses read-only dry-run only.
- [x] Preserve existing immutable P145 repair outcomes; fill missing outcome only when none exists.
- [x] Expose attempt history, evidence and retry controls in Superadmin.
- [x] Add P147 contract probe and source integration verifier.
- [x] Update roadmap, phase tracker, master gap register and runbook.
- [ ] PostgreSQL migration 118 apply/rollback, FK/index/trigger/privilege validation.
- [ ] Live process-interruption and scheduler retry acceptance.
- [ ] Concurrent retry race, API MFA/permission/audit integration and database uniqueness tests.
- [ ] Full dependency-backed API/Superadmin builds and browser E2E.
