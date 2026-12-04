# P607 Implementation Checklist

- [x] Add immutable tenant-scoped reference-recovery requests and decisions.
- [x] Require HTTPS evidence reference and operator rationale.
- [x] Require independent reviewer and recent MFA.
- [x] Prevent requester self-approval and duplicate pending/approved requests.
- [x] Revalidate source status, missing reference and reconciliation lease at approval.
- [x] Attach approved provider ID without changing outcome_unknown.
- [x] Add append-only submission lifecycle events.
- [x] Add APIs and Superadmin request/review controls.
- [x] Add migration/rollback and focused source contract.
- [x] Update roadmap, tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, API/build/browser, multi-worker and provider sandbox acceptance locally.
