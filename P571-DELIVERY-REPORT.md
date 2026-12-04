# P571 Delivery Report

Delivered Customer Mobile exchange draft recovery across app restarts. The complete draft and idempotency key are persisted before submission and restored only for the matching tenant/store/order and guest/authenticated context. Retrying a restored draft reuses the original key.

Focused source contract authored, not executed. Expo build, device SecureStore, app-kill/network-interruption and authenticated/guest API acceptance remain owner-deferred. GAP-211 remains PARTIAL.
