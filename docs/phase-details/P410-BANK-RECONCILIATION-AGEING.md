# P410 — Bank reconciliation ageing work queue

## Delivered
- Added `GET /finance/bank-reconciliation/ageing`, protected by the tenant finance journal-read permission.
- Unmatched bank statement lines are grouped into 0–2, 3–7, 8–30 and over-30-day ageing buckets using database current date.
- Summary includes line counts and gross, credit and debit exposure in integer minor units.
- Review items include statement reference, bank account, line reference, date, description, direction, amount, external reference and age in days.
- Oldest unmatched lines appear first; callers can select an age bucket and request at most 500 rows.
- All queries remain tenant-scoped and use the existing bank statement reconciliation records.

## Remaining
- Cash drawer-to-GL matching and automated bank feeds remain open portions of GAP-216.
- Local PostgreSQL/RLS, API integration, build, contract execution and browser acceptance remain owner-deferred.

## Acceptance
- Added a source contract test for ageing buckets, exposure totals, tenant permission and bounded oldest-first results. It has not been executed in this environment.
