# P490 — Seller reserve exception disposition monitoring

## Delivered
- Added a platform-read permission-gated, tenant-filterable disposition summary API.
- Summary states are derived from immutable source exception, latest request and latest reviewer decision records.
- Added Superadmin counts beside the detailed exception queue.
- Kept escalated and accepted-with-rationale states distinct from corrected; the summary does not claim journal posting or finance sign-off.

## Validation
- Regression contract authored, not executed.
- API, PostgreSQL/RLS, TypeScript/build and browser validation remain owner-deferred.
- GAP-182 remains PARTIAL.
