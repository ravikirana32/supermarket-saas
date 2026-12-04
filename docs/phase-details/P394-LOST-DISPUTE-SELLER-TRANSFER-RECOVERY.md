# P394 — Lost-dispute seller transfer recovery

## Delivered
- A child dispute webhook that resolves to a marketplace parent dispute with status `lost` now invokes seller transfer recovery.
- Recovery locates the child seller's existing marketplace transfer rows and validates each Razorpay transfer's source payment, seller account, amount, currency and parent/child metadata before attempting reversal.
- Reversals use a stable idempotency key per parent dispute and transfer row. Existing provider reversal history is checked first; cumulative transfer `amount_reversed` is verified before the local transfer ledger is advanced.
- Pending and ambiguous outcomes are persisted as `pending`/`outcome_unknown` and reserve the allocated amount against duplicate recovery attempts. Deterministic failure or unavailable seller transfer capacity is recorded as a durable `seller_receivable` shortfall.
- Added tenant/customer-scoped recovery records, append-only event history, RLS, indexes and rollback migration.

## Boundaries
- This phase recovers the seller transfer where funds remain reversible and records shortfalls where they do not. It does not yet net seller receivables against future payouts, create a platform-wide reserve, or provide the Superadmin recovery monitoring UI.
- Provider credentials/sandbox, asynchronous reconciliation under real webhooks, database/RLS, migration rollback and runtime accounting acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p394-marketplace-dispute-transfer-recovery.test.mjs` and root `test:p394-marketplace-dispute-transfer-recovery` command.
- Source contract is authored but not executed in this environment.
