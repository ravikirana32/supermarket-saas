# P161 Implementation Checklist

- [x] Authenticated governance registry and audit-history API endpoints.
- [x] Persisted platform permission checks for reads and writes.
- [x] Recent-MFA step-up on all sensitive mutations.
- [x] Dedicated platform security/operations actor-role validation.
- [x] Transactional approval and rejection with duplicate actor/role rejection.
- [x] Sandbox certificate recording endpoint.
- [x] Credential rotation endpoint with opaque secret references, fingerprint history and approval invalidation.
- [x] Emergency revocation endpoint and append-only hash-linked event recording.
- [x] Superadmin provider governance panel with registry, audit, approval, rotation and revocation operations.
- [x] Add permission catalog entries and role grants for dedicated platform security/operations roles.
- [x] Add source verifier and runbook.
- [ ] Apply P161 migration to PostgreSQL and validate grants/rollback.
- [ ] Run authenticated API tests with seeded dedicated roles and recent MFA.
- [ ] Run Superadmin browser E2E and concurrency tests.
- [ ] Validate provider certificate evidence against an actual selected provider.
