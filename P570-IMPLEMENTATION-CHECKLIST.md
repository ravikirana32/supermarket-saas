# P570 Implementation Checklist

- [x] Persist exchange quote idempotency key before submission.
- [x] Reuse key for an unchanged draft after ambiguous network failure.
- [x] Scope fingerprint to tenant/store/order/guest mode and all selected lines/quantities/reason.
- [x] Generate a new key when draft contents change.
- [x] Clear key only after successful response.
- [x] Preserve authenticated and guest flows.
- [x] Add focused source contract and update Section F documentation.
- [ ] Execute Expo/React Native build and device SecureStore/network-interruption acceptance.
- [ ] Execute authenticated and guest API acceptance.
