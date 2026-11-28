# P165 Implementation Checklist — GR-07 API and Superadmin Acceptance

- [x] Add API/Superadmin source acceptance verifier.
- [x] Verify platform router authentication guard.
- [x] Verify persisted read permissions for registry and audit.
- [x] Verify recent-MFA and permission gates on all sensitive writes.
- [x] Verify distinct actor and role approval constraints and sandbox gate.
- [x] Verify credential rotation invalidates approvals and records fingerprints.
- [x] Verify revocation and production-disabled response invariants.
- [x] Verify Superadmin exposes all governance operations and avoids raw secrets.
- [x] Add API and root package scripts.
- [x] Add disposable environment acceptance runbook.
- [ ] Execute live HTTP/API/MFA/RBAC tests (requires local target environment).
- [ ] Execute Superadmin browser acceptance (requires local target environment).
- [ ] Execute PostgreSQL concurrency suite (requires disposable database).
