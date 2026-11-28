# P154 Implementation Checklist

- [x] Inspect P153 baseline, P150 upload adapter, P152 retrieval/deletion contract and P153 lifecycle API.
- [x] Define provider configuration and health/retrieve/delete adapter contract.
- [x] Validate HTTPS endpoints and external secret references.
- [x] Add provider metadata and append-only health-history migration.
- [x] Add protected provider configuration and readiness APIs.
- [x] Add Superadmin provider configuration/readiness tab.
- [x] Add provider contract matrix and tests (14/14 contract assertions; 20/20 source integration checks).
- [ ] Apply/rollback migration in PostgreSQL and verify RLS/permissions.
- [ ] Integrate approved secret manager and provider adapter.
- [ ] Run live provider health, retrieval and deletion tests.
- [ ] Browser E2E and full semantic TypeScript/build.
