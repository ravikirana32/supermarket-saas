# P571 Implementation Checklist

- [x] Persist complete exchange draft with idempotency key.
- [x] Persist tenant/store/order/customer-mode scope.
- [x] Restore only on matching order and customer context.
- [x] Retain original key after restoration for idempotent retry.
- [x] Clear persisted draft after successful submission.
- [x] Add focused source contract and update Section F docs.
- [ ] Execute Expo/React Native build and SecureStore device acceptance.
- [ ] Test app termination and recovery during ambiguous network response.
- [ ] Test authenticated and guest API flows.
