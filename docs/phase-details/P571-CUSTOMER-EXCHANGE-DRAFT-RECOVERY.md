# P571 — Customer exchange draft recovery across app restarts

## Delivered
- Customer Mobile now stores the complete exchange quote draft alongside its idempotency key before submitting to the server.
- The persisted draft includes return lines and quantities, replacement variants and quantities, reason, tenant, store, order and guest/authenticated mode.
- Opening the same order restores a pending draft only when tenant, store, order and customer mode all match.
- Restored requests retain the original idempotency key, allowing safe retry after app termination or network interruption.
- Successful quote submission still clears the persisted draft and request key.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, SecureStore lifecycle/device acceptance, authenticated/guest API and app-kill/network-interruption tests remain owner-deferred.
- GAP-211 remains PARTIAL.
