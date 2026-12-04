# P578 — Customer-selected return line and quantity requests

## Delivered
- Completed, paid orders now open a return workflow in Customer Mobile instead of immediately requesting a return for every order line.
- Customer selects the returnable order lines and quantities individually.
- The UI uses server-computed remaining quantities, hides exhausted lines and validates selected quantities before submission.
- Authenticated and guest requests submit only the selected order-line IDs and quantities through existing validated APIs.
- Non-completed eligible orders retain the cancellation request path.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, authenticated/guest API, return concurrency, SecureStore and device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
