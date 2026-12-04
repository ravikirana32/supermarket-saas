# P497 — Superadmin chargeback posting execution control

## Delivered
- Added a Superadmin action to execute the existing bounded chargeback posting reconciliation endpoint.
- Worker run is capped at 100 due entries and remains protected by finance journal-management permission and recent MFA at the API.
- Displays examined, posted, blocked and failed totals, then reloads the posting queue.
- This is internal ledger posting only; no external PSP dispute/chargeback API call is made.

## Validation
- Regression contract authored, not executed.
- API, TypeScript/build, browser, PostgreSQL and finance acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
