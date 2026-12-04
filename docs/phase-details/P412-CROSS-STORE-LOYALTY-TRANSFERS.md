# P412 — Cross-store loyalty point transfers

## Delivered
- Added customer self-service `POST /commerce/customer/loyalty/transfers` with source store, target store, points and idempotency key.
- Both stores must be active in the same tenant and have active loyalty programmes with identical currency and redemption value per point. Customer campaign-clawback debt must be cleared.
- Source points must be unexpired and available. FIFO source point lots are consumed by expiry date and recreated in the target store with their original expiry timestamps.
- Writes immutable `transfer_out` and `transfer_in` ledger entries tied to an immutable transfer record. Both account balances and all lot/ledger writes commit atomically in the tenant transaction.
- Replays return the original transfer; reusing the idempotency key with different request parameters is rejected.

## Remaining
- GAP-237 remains PARTIAL for direct fungible cross-store redemption without an explicit transfer and local runtime/database/cross-channel acceptance.
- Migration/rollback, RLS, concurrency, API, build and mobile/browser acceptance remain owner-deferred.
