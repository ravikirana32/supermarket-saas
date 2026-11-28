# P164 — GR-07 PostgreSQL Runtime Validation Guardrails

## Objective
Make the GR-07 target-environment acceptance executable and safer, without claiming runtime success when no disposable PostgreSQL target is configured.

## Implementation
1. `backend/api/scripts/verify-p164-evidence-provider-postgres.mjs` performs a read-only live probe of P124–P126 migration records, governance tables, audit immutability trigger, credential-rotation index, dedicated platform roles and all required permission grants.
2. The live probe only permits database names with a delimited `test`, `testing`, `integration`, `disposable`, `sandbox` or `ci` marker. It emits check names and pass/fail only; no URL, password or query values are logged.
3. `scripts/db-verify.mjs` now derives the expected migration set from `database/migrations`, compares every applied filename and SHA-256, and reports missing, unknown or modified migrations. The former fixed count of 25 was stale for this repository's 122 migrations and has been removed.
4. Contract probes cover the database-name safety guard, read-only query behavior, required GR-07 checks and exact migration-ledger validation.

## Verification
- P164 PostgreSQL probe contract: 9/9 PASS.
- P164 migration-ledger contract: 8/8 PASS.
- P163 source verifier: 13/13 PASS.
- P162 runtime verifier: 15/15 PASS.
- P161 governance verifier: 17/17 PASS.
- P160 durable governance verifier/probe: 12/12 and 8/8 PASS.
- P159 governance contract: 13/13 PASS.
- P162 integration test TypeScript syntax parse: PASS.
- Docs check and release preflight: PASS; 122 ordered transactional migrations.

## Limitations and gap treatment
No `DATABASE_URL`, `psql`, pnpm, Docker or installed API/Superadmin dependencies were available. Migrations and the live PostgreSQL integration suite were not executed; API/MFA/RBAC and browser acceptance remain pending. No gap status promotion is made. Existing totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL. Production activation remains disabled.

## Next phase
P165 — run authenticated API and Superadmin acceptance on the validated disposable database, fix reproducible runtime issues, and attach evidence before changing gap statuses.
