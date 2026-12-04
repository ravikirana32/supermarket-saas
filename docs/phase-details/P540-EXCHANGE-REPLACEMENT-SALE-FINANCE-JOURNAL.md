# P540 — Exchange replacement sale finance journal

## Delivered
- Added a finance-controlled, MFA-protected posting operation for the replacement sale side of an ecommerce exchange.
- Requires inspection completion and a settled exchange difference.
- Debits customer exchange credit payable (2300) for the returned-goods value.
- Debits payment clearing (1020) for customer-due collections or credits it for customer refunds.
- Credits replacement merchandise revenue (4000) and output GST components (2110–2140) from immutable replacement quote-line tax snapshots.
- Verifies replacement value, taxable/tax totals, settlement direction and balanced journal totals.
- Uses an idempotent source identity and persists the journal reference on the exchange settlement.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL migration, chart-of-accounts compatibility, journal integration, finance acceptance, build and runtime validation remain owner-deferred.
- Posting is finance-triggered; automatic orchestration after settlement/inspection remains follow-up work. GAP-211 remains PARTIAL.
