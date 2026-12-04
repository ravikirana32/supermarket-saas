# P402 — Matured seller reserve recovery netting

## Delivered
- Matured seller reserve release now considers outstanding seller-dispute receivables for the same store instead of blocking release whenever a receivable exists.
- During maker-checker approval, the service locks outstanding receivables and allocates the matured reserve only against the unreserved portion of each shortfall, oldest first. Those allocations are temporarily reserved to prevent concurrent future-payout recovery from consuming the same debt.
- If the reserve fully covers the receivable, the approval can complete as a net-only release without creating a provider transfer. If a balance remains, only that cash remainder is transferred to the seller's original Linked Account.
- Recovery offsets are applied to the receivable and the reserve is released only after the cash transfer is provider-confirmed as processed, or immediately for an all-netted release. Deterministic provider transfer failures release the temporary receivable reservations without changing the debt.
- Release requests now preserve the full reserve amount, recovery offset and residual cash transfer separately; Superadmin can see the netting/transfer breakdown.

## Boundaries
- Release remains full-balance per reserve entry; partial reserve release requests and finance journal mapping remain follow-up work.
- Provider sandbox, local migration/RLS/concurrency, build/typecheck/tests and browser acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p402-marketplace-matured-reserve-recovery-netting-contract.test.mjs` and a root test command. The contract is authored but not executed in this environment.
