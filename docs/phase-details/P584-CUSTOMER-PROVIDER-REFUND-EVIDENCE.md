# P584 — Customer-visible provider refund evidence

## Delivered
- Customer return/cancellation history now returns provider refund reference and confirmation timestamp when available.
- It includes the immutable refund event history, provider reference and event occurrence timestamp, using tenant-correlated joins.
- Customer Mobile displays refund method/status/amount, provider reference, confirmation time and provider refund event timeline.
- Pending or failed refunds remain clearly distinct from provider-confirmed refunds.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS/API query, Expo/React Native build, device rendering and provider-event acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
