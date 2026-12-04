# P586 — Exchange refund evidence integrity diagnostics

## Delivered
- Exchange lifecycle reconciliation now validates confirmed refund amount against the exchange settlement amount.
- Validates provider refund reference, confirmation timestamp, immutable provider confirmation event and original confirmed Razorpay payment identity.
- Returns provider refund status/reference, confirmed amount, evidence issue count, dispatch attempts and last provider error.
- Store Admin Accounting workbench displays provider refund state and remediation diagnostics alongside settlement issues.
- No provider refund is dispatched by this diagnostic; P585 remains the explicit finance/MFA-gated remediation action.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS/query plan, TypeScript/build, finance acceptance, Razorpay sandbox and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
