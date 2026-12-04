# P512 — Inspection-gated ecommerce return refunds

## Delivered
- Paid return approval stores the approved refund amount and keeps the request in approved state without creating or dispatching a refund.
- Added immutable tenant-scoped inspection completion evidence with line count, inspected quantity, actor, timestamp and operator attestation.
- Completion is allowed only for completed orders and approved return requests with at least one inspection line and every recorded line in restocked/disposed terminal state.
- Refund intent is created only after completion; provider dispatch reuses the existing governed refund dispatcher and manual refunds remain subject to manual evidence confirmation.
- Added recent-MFA store endpoint, Superadmin completion action and completion status in the store request list.
- Other approved return refund amounts are included in the order's reserved-refund cap to prevent overlapping approved returns exceeding order total.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, provider dispatch, API, TypeScript/build and browser acceptance remain owner-deferred.
- Completion note is an operator attestation that all goods in the return scope have been inspected. Customer-declared per-line quantities/value and complete POD correlation remain open.
- GAP-211 remains PARTIAL.
