# GR7-06 Delivery Report — Provider Refund Failure Recovery

## Delivered
- Added migration `202611250054-gr07-refund-provider-failure-recovery.sql` to persist provider failure reason/time and index failed intents for recovery review.
- Added `POST /billing/refunds/payment-adapter/fail`. It requires the configured payment adapter secret and verifies the HMAC against the exact raw request body before accepting the callback.
- Added transactional provider failure handling. The provider code must match the refund intent; the event identity is immutable and unique; exact event replays are idempotent; cross-intent, changed-payload and event-type reuse are rejected.
- Failed intents remain failed evidence. A retry is a new refund intent with a new idempotency key; the implementation does not silently reopen an old intent.
- Added contract tests for failed-intent retry semantics and provider event replay identity.
- Updated GR-07 plan, master gap register and remediation history.

## Gap position
- GAP-102 remains PARTIAL. Provider-specific refund SDKs, automated retry/backoff, chargebacks and disputes are still open.
- No master gap status was promoted in this increment.
- The authoritative `GAP-###` rows in the master register remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). These counts are unchanged by GR7-06.

## Validation
- PASS: documentation check (69 non-empty Markdown files).
- PASS: static release preflight (49 ordered transactional SQL migrations and required release/security files).
- PASS: TypeScript syntax transpilation for `advanced-service.ts`, `advanced-routes.ts`, and `billing-contract.test.ts`.
- NOT RUN: semantic TypeScript typecheck/build, Vitest execution, PostgreSQL migration execution, tenant-RLS integration, provider webhook runtime, retry/reconciliation E2E and desktop E2E. These require the project dependency/runtime environment.

## Operational boundary
This is a generic signed provider callback contract, not a Razorpay/UPI/card provider SDK. It records a provider-reported failure; it does not initiate an external refund, retry automatically, or guarantee settlement.
