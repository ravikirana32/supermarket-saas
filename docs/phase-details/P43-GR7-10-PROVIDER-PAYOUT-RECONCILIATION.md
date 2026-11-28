# P43 — GR7-10 provider payout-to-finance reconciliation

P43 closes the remaining source implementation for provider settlement payout reconciliation.

- Migration 061 extends finance settlement batches with confirmed refund allocation and a net payout formula.
- A single tenant transaction revalidates statement allocations against confirmed POS tenders/refunds, calculates gross/refunds/fees/fee tax/net, checks provider-reported and operator-attested bank deposit amounts, creates finance settlement items, posts the balanced bank/fee/PSP-clearing journal and links both batches.
- Unmatched/ambiguous statement lines can be assigned to an exact confirmed same-provider payment/refund only through a recent-MFA, note-and-evidence-backed append-only resolution. Amount/currency mismatches cannot be overridden.
- Exact replay is supported; changed bank/payout evidence fails closed.

The bank deposit reference and amount are operator-attested, not bank-feed verified. Provider SDK/file retrieval, PostgreSQL migration execution, RLS/rollback/concurrency tests, full semantic typecheck, Vitest and API/E2E acceptance remain release gates. GAP-101 remains PARTIAL until those gates pass.


Static verification: `node scripts/verify-p43.mjs` — 8/8 source/documentation assertions passed. This is not a substitute for database or runtime tests.
