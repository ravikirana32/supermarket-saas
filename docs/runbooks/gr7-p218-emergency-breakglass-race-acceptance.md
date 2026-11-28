# P218 Emergency Control and Break-Glass Race Runbook

Use an empty disposable PostgreSQL database only. Set P218_DATABASE_URL to a database name containing test, p218 or ci. The test refuses superuser/BYPASSRLS roles and refuses to run if identity or tenant schemas already exist.

```bash
P218_DATABASE_URL='postgres://p218_test_user:***@localhost:5432/supermarket_p218_test' pnpm --dir backend/api exec node --test scripts/p218-provider-emergency-concurrency.integration.test.mjs
node scripts/verify-p218-provider-emergency-concurrency.mjs
```

The suite creates and drops the identity and tenant schemas; never point it at a shared or production database. It validates actual P212 repository behavior and PostgreSQL row-lock ordering using a minimal forced-RLS fixture. Full application migrations, P210 API approval workflow and production role validation remain separate acceptance gates.
