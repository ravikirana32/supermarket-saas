# P388 — Consolidated multi-store customer loyalty wallet

## Delivered
- Added a tenant-scoped customer wallet read model that consolidates all active store loyalty programmes for the signed-in customer.
- Returns each store as an independent wallet bucket with available points from unexpired FIFO point lots, points expiring within 30 days, programme redemption policy, lifetime earned/redeemed totals and campaign clawback debt.
- Adds a recent cross-store ledger ordered by event time, including the issuing store name.
- Exposes `GET /commerce/customer/loyalty/wallet` behind customer authentication and the existing customer-profile permission.
- Customer mobile exposes a consolidated wallet view from the cart while retaining the existing selected-store redemption quote and checkout flow.

## Accounting and redemption boundaries
- Points are not pooled, transferred or made fungible. Each balance remains redeemable only under the issuing store's active programme and existing server-side checkout validation.
- Guest checkout continues to use the existing selected-store loyalty capability; the consolidated wallet endpoint is signed-in-customer only.
- The total points figure is a visibility aggregate, not a currency value or a cross-store redemption entitlement.

## Acceptance
- Added `scripts/p388-loyalty-wallet-contract.test.mjs` and root `test:p388-loyalty-wallet-contract` command.
- The source contract is authored but not executed in this environment. Database/RLS, API authorization and mobile-device acceptance remain owner-deferred.
