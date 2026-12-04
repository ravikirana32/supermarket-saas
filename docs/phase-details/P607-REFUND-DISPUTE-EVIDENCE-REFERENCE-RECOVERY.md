# P607 — Provider evidence submission reference recovery

## Delivered
- Added immutable tenant-scoped reference-recovery request and decision tables with FORCE RLS, append-only triggers and one decision per request.
- Operators can propose a provider submission ID only with an HTTPS provider dashboard/support evidence reference and rationale.
- Independent reviewer approval/rejection requires the reconciliation permission and recent MFA; requester self-approval is blocked.
- Approval revalidates that the submission remains outcome_unknown, still has no provider reference and has no active reconciliation lease.
- Approved reference is attached while status remains outcome_unknown. Provider status lookup is still required; no provider acceptance or financial outcome is inferred.
- Added append-only lifecycle events, APIs and Superadmin request/review controls.

## Validation
- Focused source regression contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, API, TypeScript/build, browser, multi-worker and provider sandbox acceptance remain owner-deferred.
- GAP-102 remains PARTIAL.
