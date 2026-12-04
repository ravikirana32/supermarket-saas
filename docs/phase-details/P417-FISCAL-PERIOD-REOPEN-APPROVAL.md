# P417 — Fiscal period maker-checker reopening

## Delivered
- Added tenant-scoped reopen request, list and review APIs.
- Requests require recent MFA, a reason and an idempotency key. Review requires recent MFA, a different user and a mandatory decision reason.
- Request/review events are append-only; pending requests are unique per tenant and period.
- Approval reopens ordinary closed periods. If a posted fiscal-year closing journal exists, approval fails closed with `FISCAL_YEAR_CLOSE_JOURNAL_REVERSAL_REQUIRED`; the annual close journal must be reversed before reopening.

## Remaining
- GAP-210 remains PARTIAL for automated annual closing-journal reversal orchestration and runtime acceptance.
- Migration/RLS, concurrency, API, build and browser acceptance remain owner-deferred.
