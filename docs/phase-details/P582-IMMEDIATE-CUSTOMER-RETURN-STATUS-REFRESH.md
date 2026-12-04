# P582 — Immediate customer return request status refresh

## Delivered
- After a selected return request succeeds from the order detail workflow, Customer Mobile refreshes the order list and reloads that same order detail.
- The refreshed detail fetches the newly created return/cancellation request history, current returnable quantities and exchange quote state.
- In-progress cancellation requests submitted from the order list retain their existing navigation behavior.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, authenticated/guest API and device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
