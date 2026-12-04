# P576 Implementation Checklist

- [x] Create tenant/store/order/customer-mode scoped exchange draft key.
- [x] Use scoped key for submit, restore and successful cleanup.
- [x] Preserve independent drafts for different orders.
- [x] Migrate matching legacy single-key draft without changing idempotency key.
- [x] Add focused source contract and update Section F docs.
- [ ] Execute Expo/React Native build and SecureStore device acceptance.
- [ ] Test two or more pending order drafts across app restart.
- [ ] Test guest/authenticated and tenant/store isolation.
