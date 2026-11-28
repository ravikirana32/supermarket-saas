# P146 Implementation Checklist — GR-07 Follow-up Repair Lifecycle

- [x] Add durable follow-up queue linked to P145 apply outcome and operator review.
- [x] Enforce one active follow-up per apply run with a partial unique index.
- [x] Model queued, processing, completed and failed lifecycle states.
- [x] Consume queued work through the existing advisory-locked scheduler.
- [x] Correlate queue execution to scheduler run ID and append audit events.\n- [x] Recover stranded processing queue items from terminal scheduler-run state on scheduler restart.
- [x] Keep follow-up execution on the existing dry-run path; no apply authorization.
- [x] Open discrepancy cases for residual missing, drifted, orphaned and identity-collision counts.
- [x] Add MFA/permission-protected evidence-based discrepancy closure.
- [x] Add append-only discrepancy closure history and platform audit.
- [x] Add Superadmin queue, case and closure-history monitoring.
- [x] Add P146 contract probe and source integration verifier.
- [x] Update master roadmap, phase tracker, runbook and master gap register.
- [ ] PostgreSQL migration 117 apply/rollback and constraint/trigger integration.
- [ ] Live scheduler queue consumption, failure and process-restart acceptance.
- [ ] Live API MFA/permission/audit integration and duplicate-request race test.
- [ ] Full dependency-backed API/Superadmin build and browser E2E.
