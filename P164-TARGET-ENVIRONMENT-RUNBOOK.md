# P164 Target Environment Runtime Runbook

## Safety
Use a dedicated disposable PostgreSQL database whose name includes one of: `test`, `testing`, `integration`, `disposable`, `sandbox` or `ci` as a delimited token. The P164 live probe refuses ambiguous names. Never use production. Do not paste credentials into logs or reports.

## 1. Prepare dependencies and database
- Install dependencies from the repository lockfile with the pinned pnpm version.
- Provision a disposable PostgreSQL instance and create a clearly test-scoped database, e.g. `supermarket_gr7_integration`.
- Set `DATABASE_URL` in the local shell or secret manager; do not commit it.
- Confirm `psql` is installed and available on PATH.

## 2. Apply and verify migrations
```bash
DATABASE_URL="$DATABASE_URL" pnpm db:migrate
DATABASE_URL="$DATABASE_URL" pnpm db:verify
```
`db:verify` compares the full migration filename/checksum ledger against the current repository migration set. Resolve any missing, unknown or changed migration before continuing; never edit an already-applied migration.

## 3. Verify GR-07 governance schema and role grants
```bash
DATABASE_URL="$DATABASE_URL" pnpm --dir backend/api verify:p164-postgres-runtime
```
Expected: all P124–P126 records, four governance tables, append-only audit trigger, rotation index, both dedicated platform roles, all four permissions and all eight role/permission grants pass. The probe is read-only.

## 4. Execute the opt-in repository integration suite
```bash
DATABASE_URL="$DATABASE_URL" P162_EVIDENCE_PROVIDER_PG_INTEGRATION=1 pnpm --dir backend/api test:p162-evidence-provider-postgres
```
Expected: persisted dossier/certification, serialized distinct-role dual approval, same-role concurrent rejection, ordered hash-linked audit and append-only enforcement. The test writes fixture rows and immutable audit records into the disposable database; do not point it at production.

## 5. API and Superadmin acceptance
- Run API typecheck/build and Superadmin build.
- Create two distinct test identities mapped to the dedicated persisted roles.
- Exercise read/manage/approve/reject/rotation/revoke operations with valid, missing and expired recent-MFA contexts.
- Confirm duplicate actor/role approval rejection and approval invalidation on credential rotation.
- Confirm audit history is readable and immutable; secret values never appear in API/UI/log/audit payloads.
- Exercise registry, dossier, certification, approval, rotation, revocation and audit-history Superadmin workflows; retain sanitized evidence.

## Exit criteria
No runtime-related gap may be resolved without reproducible DB/API/browser evidence. Keep GAP-108 PARTIAL until a real provider, official API documentation, external secret-manager integration and sandbox certification are completed. Production activation remains disabled.
