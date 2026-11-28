# P222 — Database Migration and Schema Validation

## Migration inventory
The P221 baseline contains 133 numbered SQL migration files. The inventory utility reports stable SHA-256 checksums, lexical application order, duplicate 12-digit sequence prefixes, transaction wrappers, temporary files and rollback companion availability.

## Disposable migration acceptance
CI creates a fresh PostgreSQL 16 database and uses the repository's existing scripts/db-migrate.mjs and scripts/db-verify.mjs. Acceptance requires:
1. Every numbered migration is transaction-wrapped.
2. Every migration applies in lexical filename order.
3. The migration ledger stores exact SHA-256 checksums.
4. The structural verifier reports no missing, unknown or changed migration.
5. A second migration run applies zero additional migrations.
6. The entire process uses a disposable CI database, never a developer or production database.

## Rollback policy
Rollback scripts are not assumed to exist for every historical migration. The inventory records coverage; destructive reverse execution is not attempted automatically. Each irreversible migration must be explicitly documented and covered by forward-recovery/restore procedures.

## Dependency provenance
The repository has no committed pnpm-lock.yaml. CI now generates a lockfile candidate, runs a frozen install against that generated lock and uploads the candidate for human review. A generated artifact is not treated as an approved source-controlled lockfile until reviewed and committed.

## Acceptance status
Implementation and CI wiring are delivered. Actual execution is blocked by GitHub Actions not allocating a runner. No runtime pass or production readiness claim is made.
