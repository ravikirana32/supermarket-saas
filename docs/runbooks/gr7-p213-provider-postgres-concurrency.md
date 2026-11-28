# P213 PostgreSQL Concurrency Runbook

Use a disposable database only; the suite rejects database names without test, p213 or ci and rejects superuser/BYPASSRLS roles. The test creates and drops only a unique p213 schema.

```bash
P213_DATABASE_URL='postgres://p213_test_user:***@localhost:5432/supermarket_p213_test' pnpm --dir backend/api exec node --test scripts/p213-provider-governance-postgres.test.mjs
node scripts/p213-provider-adapter-inventory.mjs
node scripts/verify-p213-provider-concurrency.mjs
```

A skipped test means no database URL was supplied; it is not a pass. The lock tests prove PostgreSQL row-lock conflict behavior in an isolated fixture, not the full application repository. Treat each inventory row as a manual review task; a gate reference elsewhere in a file is not sufficient. Record migration, test, provider sandbox and independent security evidence before enabling any production provider.