# P271 — POS/Mobile Loyalty, Partial Refund Allocation and Campaign Analytics

## Delivery status
IN PROGRESS — incremental implementation. This is not a completed P271.

## Delivered
- Store-scoped campaign analytics API with permission checks, bounded date ranges and aggregate-only metrics.
- Customer mobile profile now displays the selected store's loyalty balance, lifetime earned/redeemed totals and recent points ledger.
- Customer mobile displays the store referral code when referral rewards are enabled.
- Customer mobile requests a server-calculated redemption estimate; it does not calculate balances or mutate loyalty points locally.
- Mobile access is authenticated and scoped to the currently selected store. A customer with no active loyalty program receives a safe empty-state message.
- Added a source contract test and quality-gate wiring.

## Delivered — partial refund foundation
- Return approval accepts a partial amount, validates against order total and outstanding/confirmed refunds, and keeps cancellation refunds full-only.
- Confirmed provider/manual refunds calculate cumulative proportional point restoration with integer arithmetic and unique per-refund reversal records. Unexpired lots are restored; expired allocations receive a fresh 30-day lot.
- Order/payment status remains paid until cumulative confirmed refunds reach the order total.

## Remaining P271 scope
- POS customer lookup and loyalty redemption at the register, including transaction-safe association to the POS sale.
- Apply loyalty redemption to customer mobile checkout (quote is available, but redemption is not yet attached to checkout).
- Apply loyalty redemption to POS billing checkout (POS lookup and quote are available, but redemption is not yet attached to the bill).
- Multi-refund edge-case regression, customer-facing partial refund status display and runtime validation.
- Campaign configuration/segmentation and analytics filters/exports.
- Cross-channel contract, regression, database and E2E acceptance.

## Validation
Contract tests are authored and wired into quality gates. GitHub Actions are manually disabled; no workflow, TypeScript build, database migration, emulator or runtime test is claimed as executed.
