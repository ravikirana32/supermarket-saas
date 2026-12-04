# P515 — Value-based partial return refund calculation

## Delivered
- Added an exact BigInt cumulative return value allocator using original order-line total and milli-quantity.
- Paid return approval now derives its default refund from the approved return line scope instead of defaulting to the full order total.
- Cumulative rounding allocates each partial return as the difference between cumulative rounded value before and after the new quantity, ensuring all partial returns sum exactly to the original line total.
- Prior non-rejected return quantities are included in cumulative allocation; concurrent open return requests for the same line are blocked to avoid ambiguous ordering.
- Explicit supervisor refund overrides may reduce the calculated return value but cannot exceed it.
- Store request list displays the expected return value before approval and the approved amount after approval.

## Validation
- Focused Vitest and source contract authored, not executed.
- PostgreSQL/API/build/browser and finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for POD correlation and end-to-end return lifecycle convergence.
