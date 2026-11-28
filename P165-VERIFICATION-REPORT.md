# P165 Verification Report — GR-07 API and Superadmin Acceptance

## Executed
- `node --check backend/api/scripts/verify-p165-api-superadmin-acceptance.mjs` — PASS.
- `node backend/api/scripts/verify-p165-api-superadmin-acceptance.mjs` — 21/21 PASS.
- Root and API `package.json` parse — PASS.

## Checks covered
1. Platform router global authentication.
2. Registry and audit persisted read permissions.
3. Recent-MFA and correct persisted permission on dossier, sandbox certification, approval, credential rotation and revoke routes.
4. Dedicated platform actor roles.
5. Duplicate actor/role approval rejection and sandbox certificate prerequisite.
6. Row lock serialization, approval invalidation and fingerprint-only credential rotation history.
7. Revocation and production-disabled API responses.
8. Superadmin workflow presence, endpoint coverage, audit history and secret-value safety.

## Not executed
- PostgreSQL migration/apply and integration tests.
- Live authenticated API requests, token expiry, recent-MFA success/failure and role denial.
- Superadmin browser/E2E workflows.
- Provider sandbox or external secret-manager operations.

These are environment-dependent. Do not treat source assertions as runtime evidence or update gap status based on this report alone.

## Cumulative regression results
- P164 PostgreSQL probe contract: 9/9 PASS.
- P164 migration-ledger contract: 8/8 PASS.
- P163 target-environment source readiness: 13/13 PASS (runtime prerequisites reported unavailable).
- P162 evidence-provider runtime verifier: 15/15 PASS.
- P161 governance operations verifier: 17/17 PASS.
- P160 durable governance source verifier: 12/12 PASS.
- P160 durable repository probe: 8/8 PASS.
- P159 governance contract probe: 13/13 PASS.
- P159 source integration verifier: 14/14 PASS.
- Combined listed contract/source assertions: 130 PASS.
- Static release preflight: PASS — 122 ordered transactional migrations and required release/security files.
- JavaScript syntax, TypeScript integration-test syntax parse and both package JSON parses: PASS.
- Documentation integrity: PASS — 633 non-empty Markdown files.
