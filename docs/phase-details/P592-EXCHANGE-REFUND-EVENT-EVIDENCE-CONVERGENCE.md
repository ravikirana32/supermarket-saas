# P592 — Exchange refund event-to-settlement evidence convergence

## Delivered
- Confirmed exchange refund evidence must match the settlement amount and currency exactly.
- Requires a non-null refund payload hash and confirmation timestamp.
- Requires an immutable refund-confirmed event for the same tenant/refund whose provider reference equals the refund record and whose payload hash equals the stored refund payload hash.
- Retains exact correlation to the original confirmed Razorpay payment reference.
- Existing issue code surfaces any mismatch through exchange lifecycle reconciliation and Store Admin.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS/query-plan, API/build/browser, finance and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
