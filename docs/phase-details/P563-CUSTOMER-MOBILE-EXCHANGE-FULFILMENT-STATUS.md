# P563 — Customer mobile exchange replacement fulfilment status

## Delivered
- Restored the P558 customer exchange fulfilment status service that had been overwritten during later Store Admin source updates.
- Service enforces tenant, order, quote and customer-user correlation and returns carrier/tracking state, provider shipment status, replacement inventory issue counts and verified POD summary only.
- Added the authenticated customer order/quote fulfilment-status route using commerce.order.read.
- Preserved the existing guest-checkout fulfilment-status route.
- Customer Mobile now loads exchange quotes and fulfilment status for regular orders and marketplace child orders, displaying replacement status, carrier, tracking, issued replacement lines and POD verification.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, authenticated/guest API, PostgreSQL/RLS and mobile browser/device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
