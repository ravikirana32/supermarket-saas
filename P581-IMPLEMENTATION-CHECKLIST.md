# P581 Implementation Checklist

- [x] Add SecureStore indexes for exchange and return request drafts.
- [x] Register scoped draft keys on save and restore.
- [x] Unregister keys on successful request and stale/duplicate cleanup.
- [x] Delete all indexed per-order records during logout.
- [x] Preserve per-order idempotency and tenant/store/customer-mode scope.
- [x] Add focused source contract and update Section F docs.
- [ ] Execute Expo/React Native build and SecureStore device acceptance.
- [ ] Verify multiple drafts are cleared on logout across guest/authenticated modes.
