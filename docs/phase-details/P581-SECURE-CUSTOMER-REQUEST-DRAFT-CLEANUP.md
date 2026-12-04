# P581 — Secure cleanup of per-order customer request drafts

## Delivered
- Added SecureStore indexes for scoped exchange and return/cancellation request records.
- Register each per-order draft when persisted or restored; remove its index entry when the request succeeds or stale/duplicate state is cleared.
- Logout enumerates both indexes and deletes every per-order draft before clearing base keys and customer credentials.
- Prevents pending request details and idempotency keys from remaining on a shared device after logout.
- Existing request idempotency and per-order tenant/store/customer-mode isolation remain intact.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, SecureStore device lifecycle, multi-order cleanup and logout acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
