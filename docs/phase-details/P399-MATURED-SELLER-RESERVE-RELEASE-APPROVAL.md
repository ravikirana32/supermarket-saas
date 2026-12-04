# P399 — Matured seller reserve release and maker-checker settlement

## Delivered
- Added a maker-checker release request lifecycle for matured seller reserves. A platform user with recent MFA and marketplace route-management permission can request release with a reason; a different platform user must approve.
- Release requests are allowed only after the reserve hold period has matured, the source marketplace payment is captured, and the seller has no outstanding dispute-recovery receivable for that store.
- Approved releases create a Razorpay Route transfer from the original captured payment to the immutable seller Linked Account snapshot, using a stable provider idempotency key and reserve/request identity notes.
- Provider transfer identity, amount, recipient, currency and source payment are validated. Only a provider-reported `processed` transfer releases the held reserve ledger entry. Pending and ambiguous outcomes remain visible for reconciliation; failed or mismatched outcomes do not release the reserve.
- Added append-only request/approval/transfer event history and Superadmin actions for request, approval and reconciliation.

## Boundaries
- Release is full-balance per reserve entry; partial reserve releases and netting matured reserves against newly arising seller receivables remain follow-up work.
- Provider sandbox/Linked Account acceptance, accounting journal mapping, local migration/RLS/concurrency, build/typecheck/tests and browser acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p399-marketplace-seller-reserve-release-approval-contract.test.mjs` and a root test command. The contract is authored but not executed in this environment.
