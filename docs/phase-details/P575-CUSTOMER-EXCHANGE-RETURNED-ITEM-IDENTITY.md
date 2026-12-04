# P575 — Customer exchange returned-item identity

## Delivered
- Exchange quote listing now enriches returned lines with product name, SKU and order line number using tenant-correlated joins to the original order line.
- Returned-line aggregation is deterministically ordered by order line number and ID.
- Customer Mobile displays the product name or SKU, falling back to the line ID only when source metadata is unavailable.
- Existing return quantities, values, replacement lines and settlement breakdown are preserved.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL query plan/RLS, API serialization, Expo/React Native build and authenticated/guest device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
