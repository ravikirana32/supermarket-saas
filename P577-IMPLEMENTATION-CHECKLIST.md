# P577 Implementation Checklist

- [x] Wire submit to tenant/store/order/customer-mode scoped key.
- [x] Wire restore to the same scoped key.
- [x] Wire success cleanup to the scoped key only.
- [x] Persist full draft before authenticated/guest network request.
- [x] Migrate matching legacy draft without changing idempotency key.
- [x] Add regression contract for all scoped-storage paths.
- [x] Document P576 source-wiring correction.
- [ ] Execute Expo/React Native build and SecureStore device acceptance.
- [ ] Test multiple pending order drafts and guest/authenticated isolation.
