# P580 — Customer return and cancellation request history

## Delivered
- Customer Mobile order detail now loads cancellation/return request history for authenticated and guest customers.
- Displays request type, current status, customer reason, selected return quantities, store resolution note and linked refund status/amount.
- Return line history now includes product name, SKU and line number from tenant-correlated original order-line records.
- Customer can distinguish request review from a confirmed provider refund; the UI displays the actual refund state when a refund record exists.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS/API serialization, Expo/React Native build, device rendering and authenticated/guest acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
