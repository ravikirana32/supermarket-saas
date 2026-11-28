# Evidence Provider P164 PostgreSQL Runtime Runbook

Use a dedicated disposable PostgreSQL database only. Its database name must include a delimited `test`, `testing`, `integration`, `disposable`, `sandbox` or `ci` marker. The P164 probe rejects ambiguous names.

1. Install project dependencies using the pinned package manager and ensure `psql` is on PATH.
2. Set `DATABASE_URL` in a secret manager or local shell; never commit it or paste it into logs.
3. Apply migrations with `DATABASE_URL="$DATABASE_URL" pnpm db:migrate`.
4. Verify the complete migration filename/checksum ledger with `DATABASE_URL="$DATABASE_URL" pnpm db:verify`.
5. Run the read-only GR-07 probe with `DATABASE_URL="$DATABASE_URL" pnpm --dir backend/api verify:p164-postgres-runtime`.
6. Run `DATABASE_URL="$DATABASE_URL" P162_EVIDENCE_PROVIDER_PG_INTEGRATION=1 pnpm --dir backend/api test:p162-evidence-provider-postgres`. This writes test fixtures and immutable audit records; never point it at production.
7. Run API typecheck/build and Superadmin build, then execute the authenticated MFA/RBAC and browser acceptance matrix from `P164-TARGET-ENVIRONMENT-RUNBOOK.md`.

Do not mark runtime gaps resolved without retained database/API/browser evidence. Keep GAP-108 PARTIAL until a real provider, official API documentation, external secret-manager integration and sandbox certification are complete. Production activation remains disabled.
