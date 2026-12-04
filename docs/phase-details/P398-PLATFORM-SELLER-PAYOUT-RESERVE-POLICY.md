# P398 — Platform seller payout reserve policy and ledger

## Delivered
- Added a platform-wide INR seller reserve policy controlled by Superadmin with recent-MFA and `platform.marketplace.route.manage` authorization. The policy controls enablement, reserve basis points (0–5000), hold days (1–365), and a monotonically increasing policy version.
- Every policy update records previous/new values and actor in an append-only event ledger. Changes apply to new payout attempts only.
- Marketplace seller payout calculation now applies commission first, then outstanding seller-dispute receivable offsets, then the platform reserve. The resulting reduced transfer amount and reserve policy snapshot are included in the payment attempt allocation snapshot and provider transfer notes.
- Added one immutable reserve entry per child seller payout. It begins as reserved while the provider payment is pending, then becomes held with a hold-until timestamp only after provider capture and seller-transfer reconciliation match. It records gross, commission, recovery offset, reserve rate/amount, seller payout amount and policy version. Ambiguous attempts remain reserved; P397 releases them only after repeated provider-order absence verification. Append-only events preserve each transition.
- Added Superadmin policy controls and a cross-tenant held/released reserve ledger with summaries and per-store details.

## Boundaries
- This phase creates pending reserve entries and finalizes them as held only after a verified capture/transfer match. It does not release matured held balances. Matured reserve release, maker-checker release approval and accounting payout/reconciliation are P399 follow-up work.
- Only new INR marketplace payment attempts are affected. Existing payment attempts retain their original allocation snapshots.
- Local migrations/RLS, Razorpay sandbox, finance accounting, build/typecheck, tests and browser acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p398-marketplace-seller-reserve-policy-contract.test.mjs` and a root test command. The contract is authored but not executed in this environment.
