# P167 Implementation Checklist — GR-07

- [x] Lock provider row in durable revocation transaction.
- [x] Fail closed when provider row is missing.
- [x] Guarantee missing-provider path performs no update, approval deletion or audit append.
- [x] Preserve atomic revocation, approval invalidation and audit event for existing provider.
- [x] Verify sandbox certification prerequisite for approvals.
- [x] Verify distinct actor and distinct platform-role approval requirements.
- [x] Verify production remains disabled after governance approval.
- [x] Add deterministic adapter-backed contract probe.
- [x] Add source verifier and package scripts.
- [x] Update roadmap, delivery and verification records.
- [ ] Execute PostgreSQL concurrent transaction integration suite in disposable DB.
- [ ] Execute authenticated HTTP/MFA/RBAC tests.
- [ ] Execute Superadmin browser workflows.
