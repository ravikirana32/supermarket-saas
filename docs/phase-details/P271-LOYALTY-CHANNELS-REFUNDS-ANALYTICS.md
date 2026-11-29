# P271 — POS/Mobile Loyalty, Partial Refund Allocation and Campaign Analytics

## Delivery status
SOURCE IMPLEMENTATION DELIVERED — local runtime, database and provider validation pending. P271 is not production-validated.

## Delivered
- Store-scoped campaign analytics API with permission checks, bounded date ranges and aggregate-only metrics.
- Customer mobile loyalty balance, ledger, referral code and single-store checkout redemption using server-authoritative quotes and consumption.
- POS customer loyalty lookup, quote, tax-aware bill redemption, FIFO point consumption and idempotent accrual on fully paid posted bills.
- Ecommerce and POS partial-refund point restoration with cumulative proportional calculations and per-refund idempotency.
- Campaign CRUD, audience preview, five segments, award accrual, campaign caps and aggregate campaign analytics.
- Campaign-award clawback on confirmed ecommerce provider/manual and POS provider/cash refunds. Unspent points are recovered from original campaign lots; spent points become an account liability, while already-expired points are waived. Previously offset earnings are recognized to prevent duplicate clawback. Redemption is blocked while debt remains and future eligible earnings offset it.
- Store Admin campaign authoring/editing, audience preview and aggregate operations reporting.
- Customer refund history unifies POS, late-capture and ecommerce refunds and exposes loyalty restoration/campaign clawback details in the mobile app.

## Remaining acceptance work
- Run source contract tests, TypeScript checks and app builds locally.
- Apply migration and rollback against PostgreSQL with forced-RLS tenant isolation, concurrent refund, replay, multi-refund rounding and debt-offset tests.
- Verify provider callback and cash-refund paths, customer ownership filtering and MFA enforcement in a running environment.
- Complete cross-channel POS/ecommerce/mobile browser/device acceptance and reconcile campaign analytics against transaction fixtures.
- Multi-store wallet consolidation remains out of scope.

## Validation boundary
GitHub Actions remain manually disabled. No tests, builds, migrations, runtime, provider certification or production validation are claimed as executed.
