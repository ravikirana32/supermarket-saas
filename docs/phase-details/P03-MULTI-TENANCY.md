# P03 — Multi-Tenancy

## Objective
Establish tenant isolation across identity, organizations, membership, role assignments, API context, and PostgreSQL.

## Delivered source
- Tenant and organization Sequelize model definitions.
- Authentication middleware is applied to tenancy routes. Tenant context middleware; selector is validated against the authenticated user's active membership.
- Tenant role permission resolver using persisted role/permission joins.
- Tenant onboarding API foundation restricted to a platform-admin integration guard.
- `withTenantTransaction` helper sets transaction-local `app.tenant_id`.
- PostgreSQL schemas `tenant` and `organization`, membership tables, tenant role assignments, and RLS policies.
- P02 identity migration/model schema alignment.
- Ordered SQL migration runner and tenant isolation test contract.

## Security decisions
1. A tenant slug/header is a selector only; it is never proof of access.
2. Membership is checked using authenticated `userId` and active membership.
3. Permission codes are loaded from persisted tenant-role assignments.
4. RLS uses transaction-local `set_config(..., true)` to prevent tenant context leaking through pooled connections.
5. Global identity users are not tenant-RLS constrained; tenant-owned records are.
6. Do not use Sequelize `sync()` in production. Run reviewed SQL migrations with a dedicated migration role.

## API contracts
- `POST /api/tenants` — provisioning foundation; currently expects authenticated platform-admin context.
- `GET /api/tenants/:tenantSlug/context` — resolves membership and returns tenant context.
- Tenant-scoped route handlers must run authentication, `resolveTenantContext`, then `requireTenantPermission(...)`.
- Tenant-scoped database operations must use `withTenantTransaction(tenantId, callback)`.

## Migration order
1. `202611240001-identity-security.sql`
2. `202611240002-multi-tenancy.sql`

## Acceptance / verification checklist
- [ ] Apply both migrations on a clean PostgreSQL database.
- [ ] Verify a user with no membership receives 403 for another tenant.
- [ ] Verify a suspended membership cannot resolve tenant context.
- [ ] Verify permission absent from tenant role mapping receives 403.
- [ ] Verify tenant A cannot select/insert/update tenant B rows under RLS.
- [ ] Verify pooled connections do not retain a previous tenant setting.
- [ ] Verify migrations are idempotently skipped after ledger insertion.
- [ ] Run API typecheck and test suite after dependency installation.

## Known limitations
- Platform-admin authorization is a temporary integration contract (`x-platform-admin`) and MUST be replaced by the P05 platform-admin permission guard before production.
- The test file currently contains contract-level checks, not a live PostgreSQL isolation integration suite.
- Organization provisioning and store creation workflows are intentionally expanded in P04.
- Audit event writes and outbox propagation are not yet wired.
- Migration runner is a bootstrap runner; production rollout still needs advisory locking, checksum drift detection, and operational rollback policy.
