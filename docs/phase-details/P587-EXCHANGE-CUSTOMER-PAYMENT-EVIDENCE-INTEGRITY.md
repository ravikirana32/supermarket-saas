# P587 — Exchange customer payment evidence integrity

## Delivered
- Extended exchange lifecycle reconciliation to inspect confirmed customer-due payment attempts.
- Requires exact settlement amount and currency, non-empty provider reference, payment-link identity and payload hash.
- Requires settlement provider reference to match the confirmed payment attempt.
- Requires a matching immutable payment-confirmed event with the same tenant, settlement, provider reference and payload hash.
- Flags incomplete provider evidence and customer-due amount mismatch.
- Store Admin displays confirmed payment amount, provider reference, payment link, confirmation timestamp and evidence issue count.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS/query-plan, TypeScript/build, Store Admin browser, finance and Razorpay sandbox acceptance remain owner-deferred.
- Diagnostics are read-only and do not call Razorpay.
- GAP-211 remains PARTIAL.
