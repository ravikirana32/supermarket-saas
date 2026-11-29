# P277 — Subscription Refund Failure Recovery and Webhook Integrity

**Status:** Source implementation delivered; provider/runtime validation pending  
**Gap:** GAP-225 (PARTIAL)  
**Base:** P276 / `92fe0e01eba74a6c5bb3bcb2849b4ce4f7abffab`

## Delivered

- Added signed provider refund-failure callback at `POST /api/platform/subscription-refunds/fail`, using the configured payment adapter secret and raw request-body HMAC verification.
- Provider failure codes are normalized to a strict uppercase machine-code format; free-form provider messages are rejected to avoid leaking PII or secrets into audit/log records.
- Refund attempts now retain failure code, failed timestamp, last provider event ID and payload hash. Provider webhook events can be linked to a specific refund attempt entity.
- Success/failure callback replay protection checks provider event ID, payload hash and refund attempt. Exact duplicate delivery is idempotent. Reusing an event ID with different payload/entity is rejected.
- A settled refund cannot be reversed by a later failure callback. A failed attempt cannot later be confirmed; create a new attempt with a new idempotency key after correcting the provider-side issue.
- Failed attempts do not reserve refundable credit-note capacity. Pending and succeeded attempts continue to reserve it.
- Platform finance invoice details now include refund provider, reference, status, amount, failure code, created/confirmed/failed timestamps and last provider event ID. Superadmin displays attempt status and failure detail alongside credit notes.

## Source files

- `backend/api/src/platform/commercialization-service.ts`
- `backend/api/src/platform/commercialization-routes.ts`
- `backend/api/src/platform/finance-ledger-service.ts`
- `backend/api/src/platform/subscription-refund-recovery-contract.test.ts`
- `apps/superadmin/src/main.tsx`
- `database/migrations/202611290219-subscription-refund-recovery.sql`
- `database/migrations/rollback/202611290219-subscription-refund-recovery.rollback.sql`

## Operations

- Create refund attempt: `POST /api/platform/credit-notes/:creditNoteId/refund-attempts` (platform subscription management permission).
- Confirm success: signed `POST /api/platform/subscription-refunds/confirm`.
- Report provider failure: signed `POST /api/platform/subscription-refunds/fail`.
- Inspect provider/refund details in Superadmin → Platform finance → Subscription invoices, GST snapshots, credit notes and refund status.
- Retry a failed refund by creating a new attempt with a new idempotency key; do not reuse the failed attempt's key.

## Remaining

- Provider sandbox/live delivery, retry policy, settlement timing and reconciliation acceptance require configured provider credentials and runtime testing.
- Typecheck/build, migration/rollback, concurrent webhook replay/collision tests, retry acceptance and browser validation were not run. GitHub Actions remain manually disabled.

## Current register

197 classified gap IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-225 remains PARTIAL; GAP-226 remains OPEN pending validation.
