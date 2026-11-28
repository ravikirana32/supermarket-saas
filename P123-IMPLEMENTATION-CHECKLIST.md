# P123 Implementation Checklist

- [x] Require explicit opt-in and a dedicated disposable `P123_TEST_DATABASE_URL`.
- [x] Refuse superuser and `BYPASSRLS` database roles.
- [x] Create uniquely named disposable schema and FORCE RLS fixture with tenant-scoped USING/WITH CHECK policies.
- [x] Verify cross-tenant reads are invisible and cross-tenant writes are rejected.
- [x] Verify concurrent workers serialize on the exact production tenant/team advisory-lock key.
- [x] Verify fixture capacity is not exceeded by concurrent assignment attempts.
- [x] Verify distinct tenant lock scopes remain independent.
- [x] Verify interrupted worker transaction rollback.
- [x] Verify automatic assignment does not overwrite manual assignment.
- [x] Add source contract and P114–P122 regression verifier.
- [x] Add root/API package scripts and update phase/gap documentation.
- [x] Preserve P122 cumulative archive paths and prior implementation.
- [ ] Execute against a dedicated non-superuser PostgreSQL test database without BYPASSRLS.
- [ ] Run seeded application-schema multi-worker assignment stress.
- [ ] Run process-supervisor restart/shutdown and full browser/operator E2E acceptance.
