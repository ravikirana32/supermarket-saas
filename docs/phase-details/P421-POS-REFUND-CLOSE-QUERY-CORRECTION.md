# P421 — POS refund close-gate SQL correction

## Delivered
- Corrected the POS cash refund mismatch subquery to apply its per-row conditions in `WHERE`; the subquery is not an aggregate query and must not use `HAVING`.
- Preserves missing/unposted journal, cash line count and exact account-1000 credit checks.
- Added a regression contract for the SQL clause shape.

## Validation
- Contract authored but not executed. PostgreSQL execution, query-plan and fiscal-close API acceptance remain owner-deferred.
