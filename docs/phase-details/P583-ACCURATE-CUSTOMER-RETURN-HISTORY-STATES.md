# P583 — Accurate return history loading states

## Delivered
- Customer Mobile now distinguishes a successfully loaded empty return/cancellation history from a failed history request.
- The history response is represented as nullable until the authenticated or guest API successfully returns.
- Empty-state text appears only after a successful empty response.
- Failed/unavailable responses show a retry-oriented message instead of incorrectly telling customers that no requests exist.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, authenticated/guest API failure handling and device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
