# P320 — Supplier return receipt and discrepancy evidence

## Scope
- Add immutable supplier receipt evidence for dispatched supplier returns, with supplier reference, received timestamp, overall outcome and notes.
- Require the receipt to account for every dispatched return line exactly once; accepted plus rejected quantity must equal dispatched quantity.
- Require discrepancy reasons for rejected quantities and classify receipt as accepted, partially accepted or rejected.
- Add idempotency fingerprinting, line-level accepted/rejected snapshots, Store Admin receipt read/write endpoints and tenant RLS.
- Advance the supplier return lifecycle to `received_by_supplier` only after complete evidence is recorded.

## Deferred acceptance and next finance scope
- Migration/rollback, PostgreSQL/RLS/concurrency and API/browser validation remain deferred.
- Supplier credit-note creation/application and AP ledger reconciliation remain a separate follow-up; this phase does not post finance journals.
