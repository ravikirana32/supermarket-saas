# P272 — Finance Posting Outbox and Source Reconciliation

## Delivery status
SOURCE IMPLEMENTATION DELIVERED — local validation, PostgreSQL execution and production worker acceptance pending.

## Delivered
- Added tenant/store-scoped `finance.posting_outbox` with stable source identity, idempotency key, request fingerprint, JSON payload, lease state, retry schedule, attempt budget and dead-letter status.
- Added immutable outbox identity and status-transition protection, delete protection, forced tenant RLS and append-only `finance.posting_outbox_attempts`.
- Source transactions enqueue journal work for completed/paid ecommerce orders, POS bill posting, confirmed ecommerce refunds and confirmed POS refunds. Existing synchronous POS journal posting remains supported; the worker converges on the same unique source journal.
- Added a multi-tenant worker using `FOR UPDATE SKIP LOCKED`, fenced leases, stale lease recovery, bounded exponential backoff, dead-letter handling and manual MFA-protected requeue with a required operator reason.
- Added a tenant-scoped outbox operations API: status summary, pending/stale/dead-letter visibility, recent attempt history, source-to-ledger reconciliation and MFA-protected dead-letter retry.
- Added a Finance Outbox tab to the Store Admin workspace. Authorized finance users can refresh status, inspect recent attempts and stale/dead-letter items, run date-bounded reconciliation and requeue a dead letter with a required reason.
- Added ecommerce refund journal posting with cumulative proportional GST-component allocation. Refund journals serialize on the source order and allocate against already-posted refunds, so multiple partial refunds reconcile to original tax components independent of worker ordering.
- POS sales/refund journal creation uses a savepoint so a finance-posting configuration failure does not roll back the originating POS payment/refund; the durable outbox retains the work for retry.
- Added package commands:
  - `pnpm --dir backend/api worker:finance-posting-outbox`
  - `pnpm finance:posting-outbox-worker`
  - `pnpm test:p272-finance-outbox-contract`

## Source event lifecycle
1. The source transaction inserts the outbox event with a deterministic source key and commits it atomically with the order/bill/refund transition.
2. The worker claims one eligible event using `SKIP LOCKED`, increments attempts and records an immutable started-attempt row.
3. The worker invokes the existing idempotent POS/ecommerce sales or refund journal service.
4. A successful journal post completes the outbox item under a lease fence. A failure records an immutable retry/dead-letter attempt and schedules bounded exponential backoff.
5. An operator can inspect pending, stale and dead-letter items, retry a dead letter with recent MFA and a reason, or run date-bounded source-to-ledger reconciliation to enqueue missing journal events.

## API
- `GET /finance/posting-outbox` — tenant-scoped counts, pending items, stale leases, dead letters and recent attempts.
- `POST /finance/posting-outbox/reconcile` — recent-MFA protected, date-bounded missing-source scan and idempotent enqueue.
- `POST /finance/posting-outbox/:outboxId/retry` — recent-MFA protected dead-letter requeue; body requires a 5–500 character operator reason.

## Remaining acceptance
- Run P272 source contract tests, TypeScript checks and API build locally.
- Apply/rollback the migration on PostgreSQL and verify forced-RLS isolation across tenants.
- Exercise concurrent workers, stale lease takeover, worker process restart, retry exhaustion, operator requeue and duplicate source callbacks.
- Verify all source event types against real POS/ecommerce sales/refund fixtures and confirm every posted journal balances and matches source currency/tax.
- Validate provider-confirmed and manual refund flows, missing-journal reconciliation, and operational alerting/monitoring in a running environment.
- Chargebacks, supplier credit notes and broader return/exchange journal coverage remain outside this phase.

## Validation boundary
GitHub Actions remain manually disabled. No tests, builds, migrations, runtime, provider certification or production validation are claimed as executed.
