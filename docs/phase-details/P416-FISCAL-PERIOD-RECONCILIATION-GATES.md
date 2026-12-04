# P416 — Fiscal period reconciliation close gates

## Delivered
- Fiscal period close now refuses to close a period while it contains unmatched bank statement lines or unreconciled PSP settlement batches.
- It also blocks open cash shifts, cash movements without an immutable cash-on-hand GL match, pending safe-custody drops and recorded-but-unmatched cash bank deposits.
- The API error includes a structured list of blocker codes and counts so finance users can resolve each category.
- Existing draft-journal gate, closed-period posting protection and annual retained-earnings closing journal are preserved.

## Remaining
- GAP-210 remains PARTIAL for controlled fiscal-period reopen workflow and local runtime acceptance.
- PostgreSQL/RLS, close-race/concurrency, finance API, build and browser acceptance remain owner-deferred.
