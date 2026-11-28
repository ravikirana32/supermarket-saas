# P229 — Deployment and Environment Promotion Acceptance

## Runtime topology
- API, storefront and superadmin remain private on an internal Docker network.
- NGINX is the only published ingress and terminates TLS.
- PostgreSQL and Redis are externally managed; no database ports are published by the application stack.
- API health checks gate ingress startup on readiness.

## Promotion controls
- Images must use immutable SHA-256 registry digests; mutable tags are rejected.
- Production requires HTTPS public URL and CORS origins, unique JWT secrets, TLS-enabled non-loopback PostgreSQL and explicit AI disablement.
- Metrics remain disabled by default; when enabled a strong bearer token is mandatory.
- Production promotion uses a protected GitHub Environment with required reviewers.
- Deployment preflight validates compose and NGINX configuration and emits a sanitized manifest. It does not remotely deploy without configured infrastructure-specific deployment execution.
- No secrets are included in the manifest or artifact.

## Migration and rollback
- Apply forward migrations as a separately approved one-off job before application promotion.
- Take encrypted backup and verify checksum before destructive schema operations.
- Roll back application images by immutable digest. Database changes use forward-fix or tested restore; do not assume every migration is reversible.
- Verify /health/live, /health/ready, authentication, tenant isolation and core checkout before promotion.

## Current blockers
No registry images, hosts, DNS, TLS certificates, deployment secrets or approved pnpm lockfile are configured. This phase supplies controls and manifests; it does not claim a remote environment was deployed.
