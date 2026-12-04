# P406 — Seller receivable resolution after reserve netting

## Delivered
- Corrected matured-reserve netting so a seller-dispute receivable transitions to resolved when the applied offset clears its full shortfall.
- Partial offsets retain seller_receivable status and the remaining shortfall; provider-rejected transfers still release only the temporary reserved amount without reducing the debt.
- Recovery event metadata now records the remaining shortfall and resulting status for an auditable state transition.

## Boundaries
- No historical receivable is automatically written off; only a confirmed reserve offset can resolve a shortfall.
- Local PostgreSQL/RLS/concurrency, build/typecheck, contract execution and finance acceptance remain owner-deferred.

## Acceptance
- Added scripts/p406-seller-receivable-netting-resolution-contract.test.mjs and a root test command. The contract is authored but not executed in this environment.
