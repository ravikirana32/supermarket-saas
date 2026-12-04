# P545 — Exchange accounting orchestration worker

## Delivered
- Added a long-running TypeScript worker that polls active tenants and invokes the bounded P544 exchange accounting backlog processor.
- Worker requires an explicitly configured service-user UUID and only processes tenants where that user has an active tenant membership.
- Poll interval is bounded to 5 seconds–5 minutes; batch size is bounded to 1–25.
- Supports one-shot execution, graceful SIGINT/SIGTERM shutdown, structured progress/error output and database connection cleanup.
- Added package command `npm run commerce:exchange-accounting-worker` and environment examples.

## Operations
- Configure `EXCHANGE_ACCOUNTING_WORKER_USER_ID` as a dedicated active tenant service user with finance journal creation authority for every target tenant.
- Optional settings: `EXCHANGE_ACCOUNTING_POLL_MS` (default 30000) and `EXCHANGE_ACCOUNTING_BATCH_SIZE` (default 10).
- Run from backend/api with the package command; use `-- --once` for a single bounded pass.
- Monitor logs and the `GET /finance/commerce-exchange-accounting-orchestrations` and `GET /finance/commerce-exchange-reconciliation` endpoints.

## Validation
- Worker contract authored, not executed.
- Worker deployment, TypeScript build, PostgreSQL/RLS, concurrency and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
