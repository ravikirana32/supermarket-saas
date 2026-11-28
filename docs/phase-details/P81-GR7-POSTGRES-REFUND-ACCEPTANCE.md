# P81 — GR-07 PostgreSQL refund/dispute acceptance harness

## Objective

Provide a repeatable, isolated PostgreSQL integration environment for the GR-07 refund/dispute evidence lifecycle. The suite exercises the actual migrated `billing` tables with a non-superuser, non-`BYPASSRLS` application role. It does not substitute mock HTTP tests for database acceptance.

## Included

- Disposable PostgreSQL 16/PostGIS service on `127.0.0.1:55432`, with no persistent data volume.
- Separate `postgres` migration/admin connection and `supermarket_app` integration connection.
- Database integration suite covering forced RLS on refund retry, dispatch-event, dispute, dispute-event, evidence-file, evidence-submission and evidence-submission-event tables.
- Cross-tenant read and write isolation, composite tenant/dispute foreign-key enforcement, append-only submission event history, transaction rollback, concurrent evidence-fingerprint idempotency and the persisted 10-attempt evidence submission ceiling.
- Test fixtures use unique IDs and remain in the disposable test database because append-only event records must not be deleted for cleanup. `docker compose ... down` removes the database and all fixtures.

## Run locally

From the repository root:

```bash
docker compose -f docker-compose.refund-test.yml up -d --wait
cd backend/api
npm install
```

Apply the complete ordered migration set using the isolated migration/admin role:

```bash
NODE_ENV=test \
DATABASE_URL='postgresql://postgres:p81_local_postgres_only@127.0.0.1:55432/supermarket_refund_test' \
JWT_ACCESS_SECRET='p81-test-access-secret-change-this-32-chars' \
JWT_REFRESH_SECRET='p81-test-refresh-secret-change-this-32-chars' \
npm run db:migrate
```

Grant the application role access to the migrated objects. Run from repository root:

```bash
docker exec supermarket-refund-test-postgres psql -U postgres -d supermarket_refund_test -v ON_ERROR_STOP=1 -c \
  "GRANT USAGE ON SCHEMA public,identity,tenant,organization,store,catalogue,pricing,inventory,inventory_reporting,procurement,replenishment,warehouse_ops,cash,billing,finance,commerce,delivery,marketplace,platform,pos,sync TO supermarket_app; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public,identity,tenant,organization,store,catalogue,pricing,inventory,inventory_reporting,procurement,replenishment,warehouse_ops,cash,billing,finance,commerce,delivery,marketplace,platform,pos,sync TO supermarket_app; GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public,identity,tenant,organization,store,catalogue,pricing,inventory,inventory_reporting,procurement,replenishment,warehouse_ops,cash,billing,finance,commerce,delivery,marketplace,platform,pos,sync TO supermarket_app;"
```

Seed two isolated tenant rows:

```bash
docker exec supermarket-refund-test-postgres psql -U postgres -d supermarket_refund_test -Atc \
  "INSERT INTO tenant.tenants(slug,name) VALUES ('p81-a','P81 Tenant A'),('p81-b','P81 Tenant B') RETURNING id,slug;"
```

Use the returned UUIDs below. Run the integration suite with the application role (not `postgres`):

```bash
cd backend/api
NODE_ENV=test \
DATABASE_URL='postgresql://supermarket_app:p81_local_app_only@127.0.0.1:55432/supermarket_refund_test' \
JWT_ACCESS_SECRET='p81-test-access-secret-change-this-32-chars' \
JWT_REFRESH_SECRET='p81-test-refresh-secret-change-this-32-chars' \
REFUND_TEST_TENANT_A='<tenant-a-uuid>' \
REFUND_TEST_TENANT_B='<tenant-b-uuid>' \
npm run test:refund-dispute-postgres-integration
```

Stop and discard the isolated database:

```bash
docker compose -f docker-compose.refund-test.yml down
```

## Acceptance boundaries

The suite must fail if the integration connection is a PostgreSQL superuser or has `BYPASSRLS`, because such a connection would invalidate tenant-isolation evidence. Migrations must be applied before test execution. The tests validate schema-level PostgreSQL behaviour and concurrency of the unique evidence fingerprint; they do not claim full refund worker/callback race certification, provider sandbox acceptance, production storage-gateway acceptance or complete refund journal E2E.

## P81 execution status in this delivery

The integration harness and isolated database recipe are implemented. The current authoring environment has no Docker daemon, PostgreSQL client/server, or installed API dependencies, so the live database suite was not executed here. It remains an explicit external acceptance gate and GAP-102 is not promoted to RESOLVED.
