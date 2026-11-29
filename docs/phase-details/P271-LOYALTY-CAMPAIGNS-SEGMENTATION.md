# P271 Increment — Loyalty Campaigns and Segmentation

## Delivered
- Added tenant/store-isolated campaign configuration and award tables with forced row-level security, store foreign keys and a unique campaign/source award key.
- Campaign configuration supports draft, active, paused and ended states; start/end windows; minimum transaction amount; minimum lifetime spend; audience segment; points multiplier; fixed bonus points; priority; total award cap and per-customer award cap.
- Added store-management APIs to list, create and update campaigns. Mutations require the existing store permission and recent MFA.
- Added aggregate audience preview without customer PII for all customers, new customers, repeat customers, dormant customers and high-value customers.
- Campaign evaluation runs in the same transaction as paid completed ecommerce-order accrual and fully paid posted POS-bill accrual. It evaluates previous paid activity across commerce orders and POS bills, applies time/amount/segment/cap constraints, and creates an idempotent ledger award plus expiry lot.
- Campaign awards are separately attributed to campaign, customer and source transaction. Retries cannot duplicate an award.
- Loyalty campaign analytics now includes award count, points issued and customers reached.
- Added guarded rollback, contract tests and quality-gate wiring.

## Important boundaries
- Campaign management APIs, backend reward execution and a dedicated Store Admin campaign workspace are implemented. Aggregate operations reporting includes awards, gross/net points, reversals, recovered points and clawback debt.
- Audience preview is an aggregate estimate at request time. Eligibility is re-evaluated at the actual paid transaction.
- Segment rules are explicit and bounded: all, new customer (no prior paid transactions), repeat customer (at least two prior paid transactions), dormant customer (prior activity outside the configured inactivity window), and high-value customer (prior spend at or above the configured threshold).
- Campaign rewards are additive to the base loyalty award and are subject to configured campaign caps. Referral rewards remain a separate program. Campaign-award clawback after later partial/full refunds is integrated for ecommerce provider/manual and POS provider/cash refunds; local runtime and database acceptance remains pending.
- The new migration and rollback have not been applied. Contract tests are authored and wired but not executed. TypeScript compilation, PostgreSQL/RLS/concurrency, API runtime, and POS/mobile/Ecommerce E2E remain unverified.
- GitHub Actions remain manually disabled and were not enabled or awaited.

## P271 source integrity correction
During campaign integration, source review found an existing malformed completed-order accrual block and an undefined debit-result guard in order redemption. The paid-order/referral accrual function was rewritten with idempotent two-sided referral rewards, and the order redemption balance update now checks its returned row before succeeding. These are source-level corrections; runtime validation remains pending.


## P271 campaign refund accounting and store operations
- Campaign-award refund reversals are cumulative, proportional and idempotent per award/refund across ecommerce provider/manual refunds and POS provider/cash refunds.
- Unspent points are removed from the original campaign award lot. Spent points become an account liability without a negative point balance; points that expired before the refund are waived rather than charged back. Earnings already offset against debt are accounted for so they are not clawed back twice. Redemption is blocked until future eligible earnings offset the liability through append-only adjustment entries.
- Added a separate Store Admin app for MFA-authenticated campaign authoring/editing, audience preview and aggregate campaign operations analytics.
- Customer refund history now includes ecommerce order refunds in addition to POS and late-capture records, with loyalty restoration, campaign points reversed and outstanding adjustment amounts shown in the customer mobile app.
- Source contract coverage is authored; runtime/typecheck/database/provider acceptance remains pending local validation.
