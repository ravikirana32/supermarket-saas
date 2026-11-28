# P88 — GR-07 Partial-payment expiry customer alerts

## Scope
Add durable, idempotent customer alert queueing for partially-paid POS bills whose stock reservations expired and which have already been placed into the operator recovery queue.

## Delivered
- Migration `202611260075-gr07-partial-payment-expiry-alerts.sql` adds `alert_queued_at` and a partial lookup index on open, unalerted recovery cases.
- `pos-partial-payment-expiry-alert-worker.ts` scans active tenants, claims bounded batches with `FOR UPDATE SKIP LOCKED`, resolves only active tenant-linked customer identities, prefers email and falls back to SMS, and queues `commerce.pos_partial_payment.expired` into the shared notification outbox.
- The outbox idempotency key is deterministic per recovery case. The alert timestamp and outbox insertion share a tenant transaction.
- Walk-in/unlinked customers and inactive identities are not messaged. The worker does not release reservations, cancel bills, settle tenders, or send directly to providers.

## Operational configuration
- `POS_PARTIAL_PAYMENT_ALERT_POLL_MS` (default 30000, bounded 5000–300000)
- `POS_PARTIAL_PAYMENT_ALERT_BATCH_SIZE` (default 50, bounded 1–200)
- Start with `pnpm pos:partial-payment-expiry-alert-worker` after applying migration 075. Keep the existing shared `notifications:worker` configured for actual provider delivery.

## Deliberate limitation
Payment-provider timeout status polling is not implemented in P88. Existing tenders have no native read-only provider status adapter contract comparable to the refund adapter. The system must not infer success/failure from elapsed time. Unknown outcomes remain pending and require the existing signed callback or operator reconciliation process.

## Validation
Dependency-free source-contract probe and TypeScript syntax/transpilation checks are recorded in the P88 verification report. PostgreSQL migration/RLS/concurrency tests, provider delivery, full API/mobile E2E and deployed worker supervision remain final local/runtime validation gates.
