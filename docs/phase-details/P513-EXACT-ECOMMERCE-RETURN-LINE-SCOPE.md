# P513 — Exact per-line ecommerce return scope

## Delivered
- Added immutable tenant-scoped requested return line table with exact requested quantity and RLS.
- Customer request API accepts optional orderLineId/quantity entries. Existing storefront payloads without the field default to all order lines at full ordered quantity.
- Request fingerprint includes the normalized line scope, so idempotency keys cannot be replayed with a different return quantity/scope. Active return requests reserve their quantities across requests, preventing overlapping returns from exceeding the original ordered quantity.
- Store inspection list displays only requested lines and requested/remaining quantities.
- Inspection rejects lines outside the approved scope and uses exact milli-quantity arithmetic to prevent exceeding approved quantity.
- Completion gate now requires every requested line to have final restocked/disposed inspection records whose total exactly equals requested quantity.
- Store cancellation request list and Superadmin show requested return scope.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, API, TypeScript/build and browser acceptance remain owner-deferred.
- Storefront UI still defaults to full-order returns; partial selection is available to API clients but a customer-facing line picker remains a follow-up.
- GAP-211 remains PARTIAL.
