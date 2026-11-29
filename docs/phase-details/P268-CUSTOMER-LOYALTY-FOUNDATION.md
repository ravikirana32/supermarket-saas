# P268 — Customer Loyalty and Retention Foundation

## Delivered
- Added tenant/store-scoped loyalty programme configuration with points-per-spend-unit earning rules, minimum/maximum redemption policy fields and activation switch.
- Added per-store customer loyalty accounts with points balance, lifetime earned and lifetime redeemed counters.
- Added append-only points ledger with tenant/store/customer/account foreign keys, unique idempotency keys and forced row-level security.
- Earn points only when an ecommerce order reaches completed and paid state. COD orders become eligible only when the existing store fulfilment transition marks them completed/paid; online orders require provider-confirmed payment and later completion.
- Accrual is calculated from final order-line totals, floors to complete configured spend units, is transactionally tied to order completion and idempotent per order.
- Store managers can configure the programme and perform bounded manual point adjustments only with recent MFA and a required audit note.
- Authenticated customers and verified guest sessions can read store-specific balances and the latest ledger entries. Storefront displays reward balance and ledger history.
- Added migration/rollback, contract tests, CI wiring and phase documentation.

## Controls and limits
- Programme is disabled until an authorized store manager configures and activates it.
- Ledger rows are immutable; corrections use compensating adjustment entries.
- Points are not yet redeemable at checkout. P269 will add redemption quote/hold/commit/refund paths and referral campaign rules.
- Expiry, return/refund reversal, cross-store group wallets, POS accrual, campaign segmentation and referral fraud controls remain.
- Points are awarded only after paid order completion, never on an order merely placed or a payment redirect return.
- Database migrations, TypeScript build, PostgreSQL RLS/trigger tests and storefront E2E are not executed here because GitHub Actions is manually disabled.

## Verification
Source contract tests are added to quality-gates but have not run. No runtime or production acceptance is claimed.
