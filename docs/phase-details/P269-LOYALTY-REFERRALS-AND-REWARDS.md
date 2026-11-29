# P269 — Loyalty Referrals and Reward Qualification

## Delivered
- Added per-store referral programme controls to loyalty configuration: active flag and bounded bonus points.
- Customers can obtain a stable store-specific referral code. Codes are generated with cryptographic randomness, stored tenant/store-scoped and cannot be reassigned across customers.
- Authenticated and verified guest customers can apply a referral code before placing their first non-cancelled order at that store.
- Self-referrals, inactive codes/programmes, duplicate referrals and customers with an existing store order are rejected.
- Referral attribution is stored as pending and is not rewarded at code entry.
- When the referred customer's order is both paid and completed, the order-completion transaction awards the configured bonus to both referrer and referred customer, writes idempotent append-only referral ledger entries and marks the referral rewarded.
- Added customer/guest referral APIs and storefront invite/apply UI, migration 149/rollback, contract tests, CI wiring and phase documentation.

## Controls and limits
- Referral rewards are store-scoped, one referral per referred customer per store, and are awarded only on the first eligible paid completed order.
- Referral code use does not discount the checkout and cannot be used to self-refer.
- Points redemption, expiry and refund/return reward reversal are P270 scope.
- Campaign analytics, multi-level referrals, abuse scoring/device fingerprinting and cross-store programme pooling remain future enhancements.
- No database, TypeScript or browser E2E was executed because GitHub Actions is manually disabled.

## Verification
Source contract tests are wired into quality-gates but not executed. No live reward posting is claimed as verified.
