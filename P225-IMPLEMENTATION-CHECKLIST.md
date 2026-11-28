# P225 Implementation Checklist

- [x] Inspect authentication, request context, rate-limit and tenant RBAC enforcement.
- [x] Add HTTP security headers and disable X-Powered-By.
- [x] Restrict HSTS to production HTTPS requests.
- [x] Add HTTP security-header tests.
- [x] Add tenant_id table RLS/forced-RLS/policy coverage audit.
- [x] Refuse privileged database roles in the security audit.
- [x] Add forced-RLS cross-tenant read/write isolation fixture.
- [x] Add auth/RBAC middleware contract tests.
- [x] Add disposable PostgreSQL security-audit CI job.
- [ ] Execute full tenant-table RLS audit in PostgreSQL.
- [ ] Execute cross-tenant RLS isolation fixture.
- [ ] Execute HTTP security header and auth/RBAC tests.
- [ ] Remediate any uncovered tenant tables or permission gaps.
- [ ] Obtain independent security review before production approval.
