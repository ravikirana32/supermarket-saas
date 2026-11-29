# P271 — POS/Mobile Loyalty, Partial Refund Allocation and Campaign Analytics

## Delivery status
IN PROGRESS — first source increment committed. This is not a completed P271.

## Delivered in this increment
- Store-scoped campaign analytics API at `GET /api/stores/:storeId/loyalty/analytics?from=...&to=...`.
- Requires authentication, tenant/store context and the existing `storefront.manage` store permission.
- Rejects invalid, non-positive or greater-than-366-day ranges.
- Verifies the active store inside a tenant transaction.
- Returns aggregate ledger activity, redemption totals/discounts/reversals, referral qualification counts and expired-point totals. No customer PII is returned.
- Added source contract tests.

## Remaining P271 scope
- POS customer loyalty lookup, redemption quote and atomic redemption during bill checkout.
- Customer mobile loyalty balance, ledger history and redemption at checkout.
- Partial refund allocation against original redemption lots, with idempotent proportional reversal and exact residual handling.
- Campaign configuration/segmentation and useful analytics filters/exports.
- Cross-channel contract, regression, database and E2E acceptance.

## Validation
The source contract test is authored but not executed in this environment. TypeScript, migrations, PostgreSQL/RLS/concurrency, POS Electron, Expo device and refund E2E are not claimed. GitHub Actions remain manually disabled.
