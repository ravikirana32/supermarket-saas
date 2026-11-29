# P271 Increment — Customer Mobile Loyalty Checkout

## Delivered in this increment
- Customer mobile now loads the selected store's loyalty balance for authenticated customers and verified guest checkout sessions.
- Added a points redemption input and server-backed redemption quote using the authenticated customer endpoint or verified guest capability endpoint.
- Both authenticated and verified-guest single-store checkout submit `loyaltyPointsToRedeem` to the existing commerce checkout API.
- The commerce service remains authoritative: it checks programme min/max, current unexpired point lots, customer identity and cart subtotal; allocates the discount across merchandise; recalculates tax; and consumes FIFO point lots in the same order transaction.
- The mobile app clears the selected redemption after a successful COD order or after opening the online payment flow. A pending online order remains protected by the existing unpaid cancellation/payment-expiry reversal path.
- Multi-store marketplace checkout remains unchanged; loyalty redemption is single-store checkout only.

## Boundaries and remaining P271 scope
- Guest redemption requires a verified guest checkout capability. Unverified visitors cannot query or redeem customer points.
- Customer-facing mobile refund/reversal history remains open; POS bill refund reversal is implemented at the confirmed cash/provider refund lifecycle.
- Campaign configuration/segmentation and full cross-channel acceptance remain open.
- Mobile contract tests are authored and wired but not executed. Expo typecheck/build, API integration, migrations, PostgreSQL/RLS/concurrency and device runtime validation remain pending.
- GitHub Actions remain manually disabled and were not enabled or awaited.
