# P419 — POS cash tender and refund GL reconciliation

## Delivered
- Extended `GET /cash/shifts/:shiftId/gl-reconciliation` with direct POS source-to-GL reconciliation.
- Confirmed cash tenders are grouped by POS bill and compared with the corresponding posted `pos_bill` journal's account-1000 debit line.
- Confirmed cash refunds are compared with the corresponding posted `pos_refund` journal's account-1000 credit line.
- Each summary reports source count/amount, posted journal count, exact matched count, missing journal count, amount/line mismatch count and posted GL debit/credit totals.
- Existing cash movement manual matching and immutable evidence remain unchanged.

## Remaining
- GAP-216 remains PARTIAL for automated bank feeds and runtime reconciliation acceptance.
- PostgreSQL/RLS, query plans, API, build and browser acceptance remain owner-deferred.
