# P524 — Ecommerce exchange inspection gate

## Delivered
- Added tenant-scoped store queue for accepted exchange quotes and return-line inspection.
- Store staff can record exact inspected quantities with restock/dispose disposition, note and idempotency key.
- Cumulative inspected quantity cannot exceed the quote's requested quantity.
- Completion requires exact inspected quantity for every return line and stores an immutable attestation hash.
- Quote status advances to inspection_complete; accepted quotes can no longer be cancelled after inspection starts.
- Added RLS-protected append-only inspection records/completion evidence, MFA-protected store APIs and Superadmin inspection controls.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS/concurrency, API/build/browser and inventory/payment acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; inventory movement, customer-due/refund settlement and replacement fulfilment remain open.
