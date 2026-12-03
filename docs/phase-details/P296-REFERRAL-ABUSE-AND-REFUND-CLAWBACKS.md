# P296 — Referral Integrity and Refund-Safe Rewards

## Source implementation
- Added configurable per-store referral invitation caps, per-referrer reward caps and a minimum qualifying order amount.
- Referral application rejects self-referral by customer/user identity and shared normalized email or phone identities, and enforces the invitation cap before attribution.
- Reward issuance enforces the reward cap and records each recipient's reward provenance against its immutable ledger entry and point lot.
- Added proportional, idempotent reward clawback for confirmed partial/full ecommerce refunds. Available points are recovered from the original reward lot; points already spent become loyalty clawback debt.
- Both provider-confirmed and manually evidenced ecommerce refunds call the same transaction-scoped reversal workflow.
- Referral aggregates include pending, rejected, partially reversed and fully reversed counts plus issued/reversed point totals.

## Boundaries and deferred acceptance
- Device fingerprinting and multi-level referral trees are not claimed. Device-level scoring requires a privacy-reviewed device identity, consent and retention model.
- Typecheck/build, automated tests, migration/rollback, PostgreSQL RLS/locking/concurrency and browser/mobile acceptance remain deferred to the user's local validation window.
- P295 follow-up fixes included in this commit: store trigger resolution now handles the store.stores.id key, and public impression metrics are grouped by tenant before recording.
