# P567 — Customer mobile exchange quote request

## Delivered
- Customer order detail now exposes order-line and variant identifiers required for a safe exchange request.
- Customer Mobile shows an exchange request builder for completed, paid orders.
- Customer selects one returned order line and quantity, an available replacement variant from the current store catalogue, replacement quantity and reason.
- Submits a bounded idempotent exchange quote request through existing authenticated or guest APIs.
- After submission, the order detail refreshes and the new quote appears with existing accept/decline, payment and fulfilment status actions.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, authenticated/guest API, quantity/reservation race behavior and mobile device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
