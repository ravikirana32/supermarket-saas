# P549 — Exchange customer refund reconciliation worker

## Delivered
- Added a dedicated background worker for customer-refund exchange settlements.
- Worker selects only tenant-scoped `refund_due` / `refund_pending` settlements with no refund record or a `pending_dispatch`, `submitted` or `outcome_unknown` refund.
- Uses the existing `dispatchOrderExchangeSettlementRefund` service, which performs provider lookup before redispatch for submitted/unknown attempts and uses the existing Razorpay/P212 provider governance and webhook confirmation path.
- Requires explicit `RAZORPAY_REFUNDS_ENABLED=true` and a configured service-user UUID with active membership in target tenants.
- Poll interval is conservative and bounded (default 60 seconds, minimum 30 seconds); batch size is bounded to 1–50 and rows have a 60-second cooldown.
- Supports one-shot mode, graceful shutdown, structured per-quote output and package command.

## Operations
- Configure `EXCHANGE_REFUND_WORKER_USER_ID`, `EXCHANGE_REFUND_POLL_MS` and `EXCHANGE_REFUND_BATCH_SIZE`.
- Enable only after finance/provider sandbox acceptance and refund credentials/webhook configuration.
- Start with `npm run commerce:exchange-refund-worker`; use `-- --once` for a single pass.
- `failed` and `manual_review` refund records are intentionally excluded for operator review.

## Validation
- Worker contract authored, not executed.
- Provider sandbox, webhook, PostgreSQL/RLS, TypeScript/build and production operations remain owner-deferred.
- GAP-211 remains PARTIAL.
