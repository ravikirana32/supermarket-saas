# P150 implementation checklist

- [x] Inspect P149 baseline, P148 manual repair schema/routes and existing evidence-storage adapter.
- [x] Add append-only, idempotent SLA escalation ledger and database scheduler function.
- [x] Add standalone scheduler worker and MFA/permission-protected manual invocation.
- [x] Validate assignee is an active user with the required platform permission.
- [x] Add server-side SHA-256 evidence upload and strict file/storage receipt validation.
- [x] Persist verified object metadata and expose escalation history in the API and Superadmin UI.
- [x] Serialize discrepancy closure on the discrepancy-case row.
- [x] Update runbook, phase detail, roadmap, tracker, gap register and release preflight.
- [ ] Apply/rollback migration against PostgreSQL.
- [ ] Exercise concurrent escalation and task-creation/closure races on PostgreSQL.
- [ ] Validate real storage gateway upload and retrieval with configured credentials.
- [ ] Run live MFA/RBAC/API and browser acceptance.
