# P577 — Complete per-order exchange draft storage integration

## Delivered
- Corrected the Customer Mobile integration so submit, restore and cleanup consistently use the same tenant/store/order/guest-mode scoped SecureStore key.
- Each order retains its own in-progress exchange draft and idempotency key.
- Matching legacy single-key drafts migrate to the scoped key without changing the idempotency key.
- Full draft data is persisted before the authenticated or guest network request.
- Successful submission clears only the current order's scoped draft.

## Why this phase exists
- P576 introduced the scoped-storage helper and documentation, but the first committed UI source did not wire all submit/restore paths to it. P577 completes that integration and adds explicit regression coverage.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, SecureStore device behavior and multi-order authenticated/guest recovery acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
