# P565 — Customer mobile exchange difference payment actions

## Delivered
- Customer Mobile now offers a Pay exchange difference action for customer_due settlements in payment_due state.
- Authenticated and guest paths use the existing exchange payment-session endpoints and provider checkout session service.
- Checkout URL is parsed and must be HTTPS with no embedded credentials or fragment before Linking.openURL.
- For payment_pending/outcome_unknown states, the app offers Check exchange payment, calling the existing provider reconciliation endpoint before refreshing order/quote status.
- Added the actions for regular orders and marketplace child orders.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, payment provider sandbox, deep-link/return, authenticated/guest API and mobile device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
