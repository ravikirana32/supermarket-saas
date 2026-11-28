# Runtime Hardening Plan — RH-01

This work follows P30 and does not introduce a new commercial feature phase. The target is evidence-backed release readiness.

## Priority order

1. Reproducible dependencies: commit the pnpm lockfile and pin the same pnpm major in CI.
2. Database execution: provision PostgreSQL 16 + PostGIS and Redis 7; apply every migration in filename order; verify constraints, indexes, RLS, triggers and rollback.
3. Backend correctness: install locked dependencies; run semantic TypeScript typecheck, build and Vitest.
4. Security: test auth/session revocation, platform-vs-tenant role boundaries, tenant RLS cross-access, payment callback HMAC/replay/amount/currency checks, quota concurrency and webhook rate limiting.
5. Commerce and finance: verify POS offline cash, inventory reservation/issue, ecommerce order, delivery GST, finance journal balance/idempotency, supplier AP, PSP settlement and marketplace commission.
6. Operational readiness: configure secrets, backup/restore, migration rollback, observability, alerts, scheduler, email/SMS, domain/TLS and incident runbooks.
7. Production gates: execute browser/mobile/device E2E, performance/load, security review, GST/accounting professional review and pilot acceptance.

## RH-01 source corrections

- Added `scripts/release-preflight.mjs` and `pnpm release:preflight`.
- CI now uses pnpm 10 to match `packageManager`, runs API typecheck/tests, documentation checks and release preflight.
- P30 migration now carries forward existing platform tenant-read and subscription-management role grants to the new plan read/manage permissions.
- `.env.example` now presents `PAYMENT_ADAPTER_SECRET` as normal commented lines rather than literal escaped newline text.

## Current environment blockers

This execution environment has no Docker, Docker Compose, PostgreSQL client/server, Redis CLI, pnpm, project `node_modules`, or pnpm lockfile. The API semantic typecheck was attempted and stopped because `@types/node` is not installed. PostgreSQL and Redis health checks were attempted and both endpoints were unreachable. These are recorded as blocked, not passed.

## Acceptance criteria

- All migrations apply cleanly in order to a clean PostgreSQL database and to a representative upgraded database.
- Tenant RLS and append-only controls pass positive and negative integration tests.
- API typecheck/build and all Vitest tests pass.
- API and UI/mobile critical journeys pass in automated test environments.
- Security, backup/restore, performance and operational reviews are signed off.
