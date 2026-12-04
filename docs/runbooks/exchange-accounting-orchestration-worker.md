# Exchange accounting orchestration worker runbook

## Purpose
Continuously process eligible settled ecommerce exchange accounting bundles. The worker posts return COGS/disposal journals first, then the replacement-sale journal using the P541–P544 recoverable orchestration path.

## Configuration
Set these environment variables in the backend API worker environment:

- `EXCHANGE_ACCOUNTING_WORKER_USER_ID`: required UUID for a dedicated service user with an active tenant membership in each target tenant and finance journal creation authority.
- `EXCHANGE_ACCOUNTING_POLL_MS`: optional poll interval, default 30000 ms, clamped to 5000–300000 ms.
- `EXCHANGE_ACCOUNTING_BATCH_SIZE`: optional batch size, default 10, clamped to 1–25.

Do not use a personal employee account as the worker identity. Keep credentials and service-user configuration in the deployment secret manager.

## Start
From `backend/api`:

```sh
npm run commerce:exchange-accounting-worker
```

For a single pass:

```sh
npm run commerce:exchange-accounting-worker -- --once
```

## Monitoring
- Worker stdout reports tenant, candidate, completed and failed counts.
- Worker stderr reports startup/tenant-level errors.
- Inspect `GET /finance/commerce-exchange-accounting-orchestrations` for per-quote step state.
- Inspect `GET /finance/commerce-exchange-reconciliation` for settlement, provider confirmation, COGS journal, replacement-sale journal and delivery-proof discrepancies.
- Failed runs can be resumed by the worker after underlying issues are resolved.

## Safety
- The worker only selects settled quotes in inspection-complete/fulfilled states.
- Batch size and polling cadence are bounded.
- The orchestrator uses tenant/quote identity, advisory locking, a processing lease and idempotent journal sources.
- Do not manually edit posted journal entries or orchestration history.
- Pause the worker and escalate finance discrepancies rather than bypassing source checks.

## Acceptance still required
Execute the worker in a staging environment with PostgreSQL/RLS and provider test data, verify graceful shutdown and restart recovery, inspect journal balances, and obtain finance-owner sign-off before production enablement.
