# P566 — Customer mobile exchange quote decisions

## Delivered
- Customer Mobile now displays quote expiry and offers Accept exchange / Decline actions for quotes in quoted state.
- Authenticated and guest paths reuse existing order/quote accept and cancel endpoints.
- Acceptance/cancellation refreshes the order and quote state before rendering the next status.
- Supported for regular customer orders and marketplace child orders.
- Decline uses a bounded explanatory note; no quote or settlement rows are mutated directly by the app.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, authenticated/guest API, expiry/race behavior and mobile device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
