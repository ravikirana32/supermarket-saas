# P550 — Exchange customer payment reconciliation worker

## Delivered
- Added a dedicated background worker for customer-due exchange payment-link reconciliation.
- Selects tenant-scoped `payment_pending`/`payment_due` settlements with latest `unknown`, `requesting` or `ready` payment-link attempts.
- Uses the existing `reconcileOrderExchangeSettlementPayment` service, which performs exact-reference provider reconciliation and P212-governed reads before any status transition.
- Requires a configured tenant service-user UUID with active membership in each target tenant.
- Poll interval and batch size are bounded; a 60-second attempt cooldown avoids repeatedly polling fresh attempts.
- Supports one-shot execution, graceful shutdown, structured per-quote output and package command.

## Operations
- Configure `EXCHANGE_PAYMENT_RECONCILIATION_WORKER_USER_ID`, `EXCHANGE_PAYMENT_RECONCILIATION_POLL_MS` and `EXCHANGE_PAYMENT_RECONCILIATION_BATCH_SIZE`.
- Start with `npm run commerce:exchange-payment-reconciliation-worker`; use `-- --once` for a single pass.
- Existing signed provider callback/webhook and exact amount/currency checks remain the settlement confirmation authority.

## Validation
- Worker contract authored, not executed.
- Provider sandbox, PostgreSQL/RLS, TypeScript/build and production acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
