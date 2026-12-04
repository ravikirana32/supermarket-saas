# P395 — Seller-receivable future-payout netting

## Delivered
- Marketplace split-payout preparation now finds outstanding `seller_receivable` shortfalls for the same seller store and INR settlement currency, ordered oldest first.
- The eligible shortfall is reserved against the seller's net proceeds after commission. Razorpay split instructions send the reduced amount and include the recovery offset in transfer notes; the allocation snapshot stores the exact recovery rows and amounts.
- Reservations are not treated as recovered when an order is merely created. After payment capture and successful transfer reconciliation, the same transaction reduces the receivable and reservation and writes an immutable `future_payout_offset` event. This prevents duplicate allocation across concurrent payout attempts and ambiguous provider outcomes.
- Added `reserved_amount_minor` to seller recovery rows and `recovery_offset_minor` to parent payment transfer rows, plus an indexed seller-receivable lookup and rollback migration.

## Boundaries
- Failed/ambiguous attempts retain reservations until reconciled; expiry-driven reservation release and a Superadmin recovery monitoring/adjustment workspace remain follow-up work.
- Platform-wide reserve policy, provider sandbox, PostgreSQL/RLS, concurrency and accounting acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p395-marketplace-seller-recovery-netting.test.mjs` and root `test:p395-marketplace-seller-recovery-netting` command.
- Source contract is authored but not executed in this environment.
