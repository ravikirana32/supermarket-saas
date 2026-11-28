# P163 Target Environment Validation Runbook

## Safety boundary
Use a dedicated disposable PostgreSQL database, never production. The P162 integration suite creates provider-governance fixtures and append-only audit records. Use credentials with migration/test privileges only for that disposable database. Do not paste secrets into logs or reports.

## 1. Install and prepare
- Install the repository-pinned pnpm version and dependencies using the project's lockfile.
- Provision PostgreSQL matching the project's supported version and create a disposable database.
- Set `DATABASE_URL` in the local shell/secret manager; do not commit it.
- Keep the production provider adapter unregistered and production activation disabled.

## 2. Inspect readiness
```bash
pnpm --dir backend/api verify:p163-target-environment-readiness
```
The verifier is read-only and does not connect to PostgreSQL.

## 3. Apply migrations
From the repository root, run the standard migration runner against the disposable database only:
```bash
DATABASE_URL="$DATABASE_URL" pnpm db:migrate
pnpm db:verify
```
Confirm P124, P125 and P126 are applied in order and the `platform_security` and `platform_operations` role rows and grants exist. Record migration IDs and sanitized output.

## 4. Execute database integration
```bash
P162_EVIDENCE_PROVIDER_PG_INTEGRATION=1 pnpm --dir backend/api test:p162-evidence-provider-postgres
```
Expected: distinct security+operations approvals serialize to `production_approved`; same-role concurrent approvals reject one operation; approval rows persist; audit events form an ordered hash chain; direct audit mutation is rejected. The test closes its Sequelize connection.

## 5. API and Superadmin acceptance
- Build/typecheck API and Superadmin using the repository scripts.
- Create two distinct test identities assigned persisted `platform_security` and `platform_operations` roles.
- Confirm read operations require persisted governance-read permission.
- Confirm dossier submission, sandbox certification, approval, credential rotation and revocation reject missing/expired recent MFA.
- Confirm duplicate actor/role approvals are rejected and rotation invalidates prior approvals.
- Confirm audit history is readable but immutable; no secret value appears in API responses, UI, logs or audit details.
- In Superadmin, exercise registry, dossier, certification, approval, rotation, revocation and audit-history workflows; capture sanitized screenshots/test evidence.

## 6. Exit criteria
Only mark runtime-related gaps resolved after reproducible DB/API/browser evidence is attached. Keep GAP-108 PARTIAL until real provider selection, official API documentation, external secret-manager integration and sandbox certification are complete. Production activation remains disabled until all independent security/operations approvals and production readiness gates are satisfied.
