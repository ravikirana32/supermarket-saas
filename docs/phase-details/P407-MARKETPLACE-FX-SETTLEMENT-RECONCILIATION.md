# P407 — Marketplace multi-currency FX settlement reconciliation

## Delivered
- Added a per-child marketplace FX/settlement reconciliation record for captured parent payments.
- Reconciles the original parent payment amount/currency against the sum of child settlement gross amounts; recomputes settlement gross from local gross and the immutable child FX rate; verifies commission, recovery offset, reserve and expected seller-transfer arithmetic; and compares the expected transfer with the actual provider transfer row.
- Reconciliation status distinguishes balanced, balanced-but-transfer-pending, transfer-pending, transfer-failed, transfer-reversed, variance and missing-FX cases.
- The same idempotent reconciliation function runs after capture, the marketplace reconciliation worker and transfer status webhooks. Fingerprints and append-only events preserve each state change.
- Added a cross-tenant Superadmin report with settlement currency, FX variance, allocation variance and provider transfer status.

## Boundaries
- This reconciles marketplace parent/child allocation and seller-transfer evidence; PSP bank-settlement batch matching, FX provider operational monitoring and finance sign-off remain separate.
- Local PostgreSQL/RLS/concurrency, Razorpay sandbox, build/typecheck/tests and browser acceptance remain owner-deferred.

## Acceptance
- Added scripts/p407-marketplace-fx-settlement-reconciliation-contract.test.mjs and a root test command. The contract is authored but not executed in this environment.
