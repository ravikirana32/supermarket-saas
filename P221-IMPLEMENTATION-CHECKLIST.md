# P221 Implementation Checklist

- [x] Inspect repository package scripts and P220 runtime blockers.
- [x] Add PR and main-branch GitHub Actions quality workflow.
- [x] Cover backend typecheck, build and automated test suite.
- [x] Cover storefront, superadmin, POS desktop and customer-mobile validation.
- [x] Run P220 provider governance structural gate in CI.
- [x] Add disposable PostgreSQL 16 service for provider RLS/concurrency tests.
- [x] Use isolated P213/P218 databases and a non-superuser, non-BYPASSRLS role.
- [x] Add CI configuration contract tests.
- [x] Keep production credentials, production database and deployment permissions out of CI.
- [ ] Observe successful GitHub Actions run after merge.
- [ ] Remediate failures surfaced by actual CI execution.
- [ ] Generate and commit provenance-backed pnpm lockfile in P222.
- [ ] Complete migration and rollback execution in P222.
