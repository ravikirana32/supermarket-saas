# P601 — Exchange refund manual-review maker-checker

## Delivered
- Replaced direct manual-review refund reopening with a durable review request.
- Added immutable tenant-scoped request and decision tables, FORCE RLS policies, append-only mutation guards and one decision per request.
- Request creation is serialized against settlement/refund and blocks a second pending or already-approved request.
- Independent reviewer approval/rejection requires finance permission and recent MFA; requester self-approval is forbidden.
- Approval revalidates that both refund and settlement remain in manual_review and dispatch-attempt count is unchanged from request creation.
- Only approved requests append the existing review event and return the refund to outcome_unknown for provider reconciliation; no provider dispatch occurs during approval.
- Store Admin displays pending requests and approve/reject controls.

## Validation
- Focused source regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, API, TypeScript/build, browser, finance and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
