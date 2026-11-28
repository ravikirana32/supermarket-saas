# P05 — SaaS Administration Foundation

## Objective
Establish a persisted and auditable SaaS control plane for platform operators, tenant lifecycle, subscriptions and tenant organization administration.

## Delivered
- Platform role assignments and `requirePlatformPermission` middleware using persisted `platform.platform_roles` -> `identity.roles` -> `identity.role_permissions` -> `identity.permissions`.
- Removed the temporary `x-platform-admin` header as an authorization mechanism from tenant provisioning.
- Subscription plans with configurable INR minor-unit pricing, billing interval and JSONB entitlements.
- Tenant subscription history with status and billing period.
- Atomic tenant provisioning foundation: tenant, owner membership, organization, organization membership and first subscription. The provisioning transaction sets transaction-local tenant scope before inserting RLS-protected membership/organization records.
- Tenant listing, lifecycle status changes and subscription plan changes.
- Organization create/update APIs scoped to a resolved tenant and tenant permission codes.
- Platform audit event table and audit writer; tenant provisioning also writes an identity audit event.
- Request correlation ID middleware and authentication route rate limiter bootstrap.
- Migration runner advisory lock and checksum drift detection.
- P05 migration seeds starter plan and permission codes; no real price or payment processor is assumed.

## Platform APIs
- `GET /api/platform/tenants` — `platform.tenants.read`
- `POST /api/platform/tenants` — `platform.tenants.create`
- `PATCH /api/platform/tenants/:tenantId/status` — `platform.tenants.manage`
- `POST /api/platform/tenants/:tenantId/subscription` — `platform.subscriptions.manage`

## Tenant organization APIs
- `POST /api/tenant/:tenantSlug/organizations` — `organization.create`
- `PATCH /api/tenant/:tenantSlug/organizations/:organizationId` — `organization.update`

## Security
- Platform permission is checked from the database on each guarded request.
- `x-platform-admin` is no longer accepted as proof of platform privilege.
- Tenant organization operations require authenticated membership, tenant permission and transaction-local RLS context.
- Request IDs are validated or generated server-side.
- Auth limiter is process-local bootstrap only; multi-instance production must use Redis.
- Audit records exclude passwords, tokens and other credentials.

## Migration
`202611240004-saas-administration.sql` follows prior migration scripts.

## Acceptance checklist
- [ ] Apply all migrations to a clean PostgreSQL database.
- [ ] Grant a platform role to an operator through a controlled database/bootstrap procedure.
- [ ] Verify a non-platform user receives 403 even if they send `x-platform-admin: true`.
- [ ] Provision a tenant and verify owner membership, organization and subscription are committed atomically.
- [ ] Verify tenant suspension blocks tenant context resolution.
- [ ] Verify subscription changes preserve history.
- [ ] Verify organization create/update cannot cross tenant boundaries.
- [ ] Verify audit events include actor, tenant, request ID and event metadata.
- [ ] Verify migration advisory lock and checksum drift behavior.
- [ ] Run TypeScript build, API tests and PostgreSQL integration tests.

## Known limitations
- Platform-role assignment UI/API and secure bootstrap operator provisioning remain to be built; permission rows are seeded but no user is automatically granted them.
- Tenant suspension is reflected in tenant context resolution, but active refresh sessions are not yet bulk-revoked and all token/session invalidation paths need P06 security follow-up.
- Subscription payment collection, invoicing, proration, renewals, dunning and webhook verification are not implemented.
- Plan entitlement enforcement middleware is not yet applied to feature routes.
- Rate limiter is in-memory and not safe across multiple API instances; Redis-backed implementation is required before production.
- Organization archive/delete and organization-member invitation/removal workflows remain incomplete.
- Audit outbox, tamper-evident retention and export controls remain future hardening.
