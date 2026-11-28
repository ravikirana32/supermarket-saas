# P88 Delivery Report — GR-07 Partial-payment expiry customer alerts

## Baseline and delivery
- Baseline: verified P87 cumulative archive (`supermarket-saas-P87-GR7-cumulative.zip`), 670 files.
- Delivery: cumulative P88 archive preserving the complete P87 baseline and adding one-time customer notification queueing for expired partial-payment recovery cases.
- Scope intentionally does not claim automated payment-provider timeout polling: payment tenders currently lack a provider-native read-only status adapter contract.

## Implementation
- Added migration `database/migrations/202611260075-gr07-partial-payment-expiry-alerts.sql` with `alert_queued_at` and a partial pending-alert index.
- Added `backend/api/scripts/pos-partial-payment-expiry-alert-worker.ts`.
- Added API/root package scripts to run the worker and source-contract probe.
- Added `backend/api/scripts/verify-p88-partial-payment-alerts.mjs`.
- Added `docs/phase-details/P88-GR7-PARTIAL-PAYMENT-EXPIRY-ALERTS.md`.
- Updated `database/migrations/README.md`, `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`, and cumulative SHA manifests.

## Safety and behavior
- Worker processes active tenants with bounded polling and batch size, uses `FOR UPDATE SKIP LOCKED`, and queues notification intent in the shared outbox.
- Recipient must be an active commerce customer linked to the bill within the same tenant, with an active identity user and a usable email or phone. Email is preferred; SMS is fallback.
- Deterministic `pos-partial-payment-expired:<recovery-case-id>` idempotency prevents duplicate messages. Alert timestamp and outbox write share one transaction.
- Walk-in/unlinked customers are not messaged. Worker does not cancel bills, release stock, settle tenders, or send directly to providers.
- Actual email/SMS delivery still requires the shared notification worker and configured provider credentials.

## Gap status
- GAP-095 remains PARTIAL; partial-payment expiry customer alert queueing is now implemented, while automatic payment-provider timeout reconciliation and runtime delivery acceptance remain.
- GAP-108 remains PARTIAL; provider status polling and partial-tender settlement recovery remain outstanding.
- No status promotions. Register totals remain 194 unique IDs: OPEN 79, PARTIAL 82, RESOLVED 31, DEFERRED 2.
