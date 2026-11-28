# P225 — Tenant Isolation, RBAC and Security Acceptance

## HTTP security controls
- Disable X-Powered-By.
- Add nosniff, frame denial, no-referrer, restrictive permissions policy, restrictive API CSP and no-store.
- Emit HSTS only for production requests received over HTTPS.
- Keep request IDs and auth rate limiting enabled.

## Database tenant isolation
- Enumerate every ordinary table with a tenant_id column outside system schemas.
- Require RLS enabled, FORCE ROW LEVEL SECURITY and at least one policy.
- Run as a dedicated non-superuser, non-BYPASSRLS role.
- Create a disposable forced-RLS fixture, insert under tenant A, prove tenant B cannot read it, and prove tenant B cannot write a tenant A row.
- Fail the audit when any tenant-owned table is missing RLS, FORCE RLS or policy coverage.

## Authentication and RBAC
- Validate login/refresh/logout request schemas.
- Protect identity/session endpoints with requireAuth.
- Require tenant context and tenant permission checks for role administration.
- Require recent MFA for privileged role mutations.
- Require persisted platform permission for tenant provisioning.

## Acceptance status
Source, tests and disposable CI wiring are delivered. Actual PostgreSQL/API execution and independent security review remain pending. Production remains disabled.
