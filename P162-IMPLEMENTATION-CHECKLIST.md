# P162 Implementation Checklist

- [x] Correct durable repository approval transition to `production_approved` only after two distinct roles and actors.
- [x] Snapshot the prior approval set before inserting the current approval (avoids mutable adapter-result aliasing).
- [x] Canonicalize nested audit event JSON recursively before hashing.
- [x] Add PostgreSQL integration coverage for concurrent distinct-role approvals.
- [x] Add PostgreSQL integration coverage for same-role concurrency rejection.
- [x] Verify audit hash-chain continuity and database append-only enforcement.
- [x] Seed dedicated `platform_security` and `platform_operations` identity roles before granting governance permissions.
- [x] Align API provider-code validation with the durable schema and repository constraints.
- [x] Add P162 verifier and test commands.
- [ ] Execute PostgreSQL integration tests against a migrated, non-superuser test database.
- [ ] Execute TypeScript build/typecheck and Superadmin production build.
- [ ] Execute authenticated HTTP and browser E2E tests with provisioned role assignments and MFA sessions.
- [ ] Validate real provider sandbox evidence and secret-manager lifecycle.
