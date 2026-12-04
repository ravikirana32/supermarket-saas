# P413 — Cash movement-to-GL reconciliation

## Delivered
- Added `GET /cash/shifts/:shiftId/gl-reconciliation` with every cash movement, match status, linked journal metadata and matched/unmatched signed totals.
- Added MFA-protected `POST /cash/movements/:movementId/gl-match` for finance supervisors.
- A match requires a posted journal entry with exactly one account-1000 cash-on-hand line, exact movement amount and debit/credit direction, matching currency and a journal date within the shift calendar window.
- A cash movement and journal entry can each be matched only once. A reason is mandatory; evidence is append-only and tenant RLS protected.

## Remaining
- GAP-216 remains PARTIAL for automated bank feeds and direct POS tender/refund-to-GL matching.
- Migration/RLS, concurrency, API, build and browser acceptance remain owner-deferred; source contract tests are authored but not executed.
