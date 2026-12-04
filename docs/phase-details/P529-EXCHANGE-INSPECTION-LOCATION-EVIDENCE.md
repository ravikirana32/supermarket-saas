# P529 — Exchange return inspection location evidence

## Delivered
- Exchange return inspection records now capture warehouse, stock location and optional batch for restock dispositions.
- Restock inspection requires explicit warehouse and location; disposal records cannot carry stock-location or batch data.
- Location/batch fields are included in the idempotency fingerprint so replay with changed inventory destination is rejected.
- Tenant-correlated foreign keys protect warehouse, location and batch references.
- Legacy inspection rows with no recorded location remain readable; the database constraint permits those legacy rows while new API writes require location evidence.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, stock-location validation, build and store acceptance remain owner-deferred.
- This phase records destination evidence only; actual restock movements and disposal accounting are subsequent work. GAP-211 remains PARTIAL.
