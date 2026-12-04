# P403 — Consolidated platform marketplace commission ledger

## Delivered
- Added an immutable platform commission ledger entry for each marketplace child-store allocation after the parent payment is captured and seller-transfer reconciliation matches.
- Each entry records provider payment, parent order, child store/tenant, local and settlement currencies, local and settlement gross, commission in both currencies, recovery offset, reserve, seller transfer, FX rate/source and a deterministic fingerprint.
- Local-currency commission is derived from the immutable child FX rate snapshot using integer minor-unit conversion and half-up rounding.
- Capture webhook and reconciliation paths share the same idempotent ledger-posting function. Duplicate events verify the existing fingerprint instead of duplicating revenue.
- Added append-only commission accrual events and a cross-tenant Superadmin report with settlement/local currency summaries and per-store details.

## Boundaries
- This is a platform-side commission subledger and reporting layer; statutory GL posting, finance close approval and bank/PSP settlement statement matching remain separate finance work.
- Local migrations/RLS, PostgreSQL concurrency, Razorpay sandbox, build/typecheck/tests and browser acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p403-marketplace-platform-commission-ledger-contract.test.mjs` and a root test command. The contract is authored but not executed in this environment.
