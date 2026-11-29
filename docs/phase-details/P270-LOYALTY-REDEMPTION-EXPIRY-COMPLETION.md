# P270 — Loyalty Redemption, Expiry and Lifecycle Completion

## Delivered
- Added redemption conversion configuration (minor currency units per point) and configurable point expiry days.
- Added tenant/store-scoped point lots with original/remaining balances and expiry timestamps. Existing positive earn/referral/adjustment ledger entries are backfilled into lots during migration 150.
- Added loyalty redemption and FIFO allocation tables. Customer checkout can quote points, and authenticated/verified-guest checkout passes the requested points into the authoritative commerce checkout service.
- Checkout validates the active programme, minimum/maximum redemption, available unexpired points, conversion rate and cart subtotal. It allocates the discount across merchandise lines, recalculates tax, then atomically consumes FIFO point lots, writes allocations, inserts an immutable negative ledger entry and records the order redemption.
- Redemption points are restored through compensating ledger entries when an unpaid order is cancelled, an online payment expires, or a full provider/manual refund is confirmed. Unexpired points return to their original lots; points whose source lot expired while the refund was pending receive a 30-day restoration lot.
- Added a batch expiry worker. It locks accounts before lots (same lock order as redemption), uses SKIP LOCKED for multi-worker safety, writes immutable expiry entries and updates account balances.
- Storefront supports authenticated and guest redemption quotes and checkout redemption.
- Added migration 150/rollback, worker/package script, contract tests, CI wiring, final phase scorecard and documentation.

## Financial and lifecycle boundaries
- Redemption is a merchandise discount; delivery fees/tax are recalculated by the existing server pricing/tax path. Browser estimates are never authoritative.
- Full order refund and unpaid cancellation restore redemption points. Partial refund allocation is not supported by the current commerce refund contract and remains deferred.
- Expired points are not redeemable even if the expiry worker has not yet updated the denormalized account balance; quote and checkout calculate availability from unexpired point lots.
- Expiry worker is an operational scheduled process. Run once with pnpm --dir backend/api commerce:loyalty-points-expiry-worker -- --once or run continuously under the process supervisor. Set LOYALTY_EXPIRY_POLL_MS and LOYALTY_EXPIRY_BATCH_SIZE as needed.
- Program defaults: 1 minor unit per point and 365-day expiry. Store managers may set expiry to null for non-expiring points.
- No TypeScript build, database migration, PostgreSQL concurrency/RLS test, payment/refund E2E or browser checkout was executed because GitHub Actions is manually disabled.

## Verification
Contract tests are wired into quality-gates but are not executed. The cycle is source-complete for supported loyalty redemption/expiry/refund paths, not production-accepted.
