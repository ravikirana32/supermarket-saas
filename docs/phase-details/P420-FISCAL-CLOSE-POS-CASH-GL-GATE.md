# P420 — Fiscal close POS cash source-to-GL gate

## Delivered
- Fiscal period close now checks confirmed cash POS bills in the period against their posted `pos_bill` journal and exact account-1000 cash debit.
- It checks confirmed cash refunds against their posted `pos_refund` journal and exact account-1000 cash credit.
- Missing journals, non-posted journals, missing/duplicate cash lines or amount mismatches block closure with separate POS cash sales/refund blocker counts.
- All P416 bank, PSP, cash shift, cash movement, safe-custody and cash deposit blockers remain in force.

## Remaining
- GAP-210 remains PARTIAL for automated bank feeds and local finance acceptance.
- PostgreSQL/query-plan, RLS, API, build and browser acceptance remain owner-deferred.
