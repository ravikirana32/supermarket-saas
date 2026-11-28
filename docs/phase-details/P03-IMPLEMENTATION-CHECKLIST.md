# P03 Implementation Checklist

- [x] Define tenant, organization, membership, and tenant-role models.
- [x] Resolve tenant context from authenticated membership.
- [x] Resolve tenant permission from persisted role assignments.
- [x] Add transaction-scoped RLS context helper.
- [x] Add tenant and organization schema migration with RLS.
- [x] Align P02 identity model schema/table names with SQL migration.
- [x] Add ordered migration runner foundation.
- [x] Add tenant context/onboarding route foundation.
- [x] Add tenant isolation test contract.
- [ ] Run migrations against PostgreSQL.
- [ ] Run TypeScript build and tests in installed workspace.
- [ ] Replace temporary platform-admin header contract with P05 guard.
- [ ] Add full database-backed cross-tenant CRUD integration suite.
