# P97 — GR-07 Signed Late-Capture Refund Confirmation & Finance Accounting

## Scope
Close the P95/P96 late-capture refund lifecycle using dedicated signed callbacks, immutable provider evidence and transactionally posted finance journals.

## Delivered
- Added dedicated `/billing/late-capture-refunds/payment-adapter/confirm` and `/fail` endpoints. Both verify HMAC-SHA256 against the exact raw request body with timing-safe comparison and `PAYMENT_ADAPTER_SECRET`.
- Callback payloads bind tenant, obligation, provider code, provider event ID, provider refund reference, exact amount and currency. The service locks the dispatch and obligation rows and rejects provider, reference, amount or currency mismatches.
- Added tenant-scoped, append-only callback event evidence with unique tenant/provider/event identity. Exact event replays are idempotent; event-ID reuse with changed evidence and contradictory terminal outcomes fail closed.
- New obligations recognize the captured-funds/refund-payable liability at obligation creation when tenant finance is initialized. Signed confirmation moves the dispatch to `confirmed`, marks the obligation `refund_confirmed`, and posts a separate balanced settlement journal in the same transaction. The callback creates a missing recognition journal for a legacy obligation when finance is initialized.
- Signed failure moves the dispatch to `failed`, marks the obligation `refund_failed`, ensures liability recognition exists and leaves the payable balance outstanding for operator recovery.
- Customer refund-status notification is queued transactionally with a deterministic idempotency key.
- POS operator cards distinguish refund due, confirmed and failed states. Provider acceptance remains non-final.
- Corrected composite tenant foreign-key uniqueness in the P95/P96 obligation/dispatch migrations and repaired the P96 dynamic tenant-RLS policy SQL discovered during migration review.

## Finance boundary
- Uses system accounts `1020` (payment processor clearing) and `2300` (customer refunds payable).
- Finance must be initialized, functional currency must match callback currency, and the current fiscal period must be open. A failed precondition rolls back callback evidence and status changes.
- Historical P95/P96 obligations created before P97 are not automatically backfilled into finance journals. They require controlled reconciliation/backfill before historical balances can be treated as complete.

## Validation
- P97 callback contract probe: 12/12 PASS.
- P97 source verification: 12/12 PASS.
- Changed TypeScript/TSX syntax transpilation: 6/6 PASS.
- P96 source verification: 11/11 PASS.
- P96 dispatch contract: 10/10 PASS.
- P95 source verification: 8/8 PASS; P95 contract: 9/9 PASS.
- PostgreSQL migration execution, live RLS isolation, dependency-backed TypeScript builds, provider HMAC sandbox, notification delivery and full refund/finance E2E remain deferred to final local validation.

## Gap status
GAP-108 remains PARTIAL pending historical liability journal backfill, database/provider runtime acceptance and end-to-end financial verification. No global gap status promotion is claimed.
