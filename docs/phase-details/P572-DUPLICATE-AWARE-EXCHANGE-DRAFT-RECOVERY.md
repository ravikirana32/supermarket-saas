# P572 — Prevent duplicate exchange draft restoration

## Delivered
- When reopening an order, Customer Mobile compares a persisted ambiguous exchange draft with server-loaded exchange quotes before restoring it.
- Matching requires the same reason plus the complete return-line and replacement-line identity/quantity sets.
- If the server already created the quote, the stale local draft and idempotency key are cleared and the customer is directed to review the existing quote.
- Draft restoration remains tenant/store/order and guest/authentication scoped.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, SecureStore device behavior and authenticated/guest API recovery acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
