# P531 — Exchange return restock inventory effects

## Delivered
- Inspection completion now creates one durable inventory-effect record per inspected line: restock receipt or disposal accounting.
- Added a bounded, MFA-protected store operation to process restock effects after the inspection attestation is complete.
- Restock receipts use the inventory service with exact warehouse/location/batch, variant and quantity, plus stable inspection-line idempotency.
- Posted movement identity and append-only exchange event evidence are persisted; failed effects remain retryable and legacy restock lines without destination move to manual review.
- Disposal effects remain separately pending for the accounting phase; they are not silently received into saleable inventory.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, inventory concurrency, TypeScript/build and store acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; disposal COGS, exchange customer due/refund collection and replacement fulfilment remain open.
