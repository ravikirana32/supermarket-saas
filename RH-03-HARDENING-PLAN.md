# RH-03 — Database execution and migration integrity

## Objective
Make clean-database setup repeatable and ensure the CI pipeline actually applies the complete migration chain against PostgreSQL 16/PostGIS, rather than relying only on SQL text inspection.

## Delivered source changes
- Added `scripts/db-migrate.mjs`, a dependency-free Node runner that applies ordered migrations through `psql`, records SHA-256 checksums in `public.schema_migrations`, rejects edited historical migrations, and commits each migration and ledger row atomically.
- Added `scripts/db-verify.mjs` for migration count, application schema, UUID function, RLS counts, and optional PostGIS reporting.
- Added root scripts `db:migrate` and `db:verify`.
- Added a dedicated CI database job using PostgreSQL 16/PostGIS 3.4 and Redis 7. It applies migrations, verifies the schema, and reruns the migration runner to test idempotency.

## Operational constraints
- Migration runner is intended for a clean database with no previously applied unmanaged migrations. Existing installations need a reviewed baseline/import procedure; do not run it against an existing schema with no migration ledger.
- Historical migration checksum changes are rejected. Fixes must be forward-only migrations.
- A successful structural smoke test does not prove tenant isolation. RLS behavior, append-only triggers, role bypass, concurrency, rollback, and application query compatibility require dedicated integration tests.
- PostGIS is present in the CI service image, but current migrations do not create spatial columns. The verifier reports extension availability without treating its absence as a migration failure.
- Local runner requires Node.js 22, PostgreSQL client (`psql`), and a reachable database in `DATABASE_URL`.
