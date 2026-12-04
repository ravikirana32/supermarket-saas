# P564 — Customer exchange settlement status visibility

## Delivered
- Added the authenticated customer exchange settlement-status route, matching the existing guest settlement-status endpoint.
- Reuses tenant/order/quote/customer-user-correlated settlement lookup.
- Returns settlement type, amount, currency, status, settled timestamp, latest payment-attempt status/expiry and refund status/amount/confirmation timestamp.
- Customer Mobile now loads settlement status for each exchange quote on regular orders and marketplace child orders.
- Displays customer-due/refund/even settlement state and payment/refund progress alongside fulfilment and POD status.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, authenticated/guest API, PostgreSQL/RLS and mobile browser/device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
