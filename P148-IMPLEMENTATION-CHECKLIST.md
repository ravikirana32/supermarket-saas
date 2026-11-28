# P148 Implementation Checklist

- [x] Add transactional migration 119 for manual repair tasks, event history and evidence metadata.
- [x] Enforce one active task per discrepancy case.
- [x] Add assignment, SLA, priority and independent reviewer fields.
- [x] Add append-only event/evidence protections.
- [x] Add domain contract for duplicate prevention, transitions, evidence validation and overdue calculation.
- [x] Add MFA/permission-protected queue, create, assign, transition and evidence APIs.
- [x] Add contract probe and source integration verifier.
- [x] Add root/API scripts and release-preflight requirement.
- [x] Document API and operator workflow.
- [ ] Superadmin dashboard UI for repair queue, owner assignment, evidence and review (P149).
- [ ] PostgreSQL migration apply/rollback and concurrent duplicate-task test.
- [ ] Live MFA/RBAC API tests and browser E2E.
- [ ] Binary evidence storage integration and server-side content hashing.
- [ ] Automated overdue escalation delivery.
