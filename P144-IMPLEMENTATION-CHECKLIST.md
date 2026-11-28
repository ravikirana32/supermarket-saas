# P144 Implementation Checklist — GR-07 Cycle Reconciliation Approval Governance

- [x] Add policy version, two-person approval setting and approval expiry.
- [x] Persist dry-run-bound approval requests and immutable evidence.
- [x] Add guarded approval state transitions and append-only audit events.
- [x] Add MFA/permission-protected policy update and approval APIs.
- [x] Require successful dry-run and non-zero expected repair count.
- [x] Require distinct approver by default; retain explicit optional policy setting.
- [x] Invalidate approvals after policy changes or findings drift.
- [x] Gate scheduler apply by policy, environment, approval, expiry and fingerprint.
- [x] Require an approval ID and environment gate in the P142 worker itself; direct `--apply` invocation without approval is rejected.
- [x] Lock approval and policy rows in the repair transaction and recheck expiry, policy pointer, fingerprint and repair count before commit.
- [x] Add Superadmin policy and approval controls.
- [x] Add P144 contract probe, verifier, runbook and phase detail.
- [ ] Apply/rollback migration 115 against PostgreSQL.
- [ ] Exercise live API MFA/permissions and approval state transitions.
- [ ] Exercise scheduler approval consumption and stale-fingerprint rollback.
- [ ] Run full dependency-backed builds and browser E2E.
