# P229 Delivery Report — Deployment Automation and Promotion Controls

**Phase:** P229  
**Baseline:** P228 merged — `d706b7def48ac59a6d551d3a755c635eaff052f2`

## Delivered
- Added a production Compose stack for API, storefront, superadmin and NGINX ingress, using externally managed PostgreSQL and Redis.
- API and web containers are not directly published; only NGINX exposes 80/443. Services use read-only filesystems, dropped Linux capabilities, no-new-privileges and bounded tmpfs.
- Added TLS NGINX virtual hosts for storefront/admin/API, HTTP-to-HTTPS redirect, security headers, request ID forwarding and metrics endpoint denial at ingress.
- Added deployment preflight enforcing immutable image digests, HTTPS origins, PostgreSQL/Redis URLs, unique 32+ character JWT secrets, production DB non-loopback, TLS cert directory and AI disabled.
- Added tests for valid config and negative deployment cases.
- Added a manual, environment-protected deployment preflight workflow that renders Compose configuration and uploads a sanitized deployment bundle; it does not deploy to an unconfigured host.
- Added staging/production promotion, rollback and secret-handling runbook.

## Verification status
- Deployment configuration and preflight tests are authored; CI execution is blocked by GitHub runner allocation.
- No production host, DNS, certificate, registry or secret values are configured in this repository. No actual remote deployment is claimed.
- Images must be supplied as immutable registry digests. Reproducible image build/publish remains blocked until P222's generated pnpm lockfile is reviewed and committed.
- Production deployment requires GitHub Environment protection reviewers, infrastructure secrets and owner approval.

## Gap accounting
No gap is promoted. Baseline remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.

## Exit status
**P229 deployment controls:** delivered. **Remote staging/production deployment:** BLOCKED pending infrastructure configuration, approved lockfile and owner approval. **Next:** P230 — final release evidence and acceptance gate.
