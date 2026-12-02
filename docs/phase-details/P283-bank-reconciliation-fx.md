# P283 — Bank Reconciliation, FX and Fiscal Close

**Status:** Source implementation delivered; local runtime/accounting acceptance pending

## Delivered
- Tenant-scoped bank statement import with idempotent statement references, unique line references, strict date/amount checks and opening + credits − debits = closing validation.
- Conservative automatic matching: exact amount, same bank account, five-day date tolerance and a single eligible source. Credits match reconciled PSP settlement batches; debits match posted supplier payments using their functional-currency bank amount. Ambiguous and unmatched lines remain open for operator review. Manual matching validates the same source invariants.
- Effective-dated foreign-to-functional currency rates and conversion preview. Supplier invoices preserve source-currency values and functional-currency carrying values. Supplier payments use payment-date rates and recognize realized FX gains/losses into dedicated GL accounts.
- Annual fiscal-year close posts revenue/expense balances into retained earnings before closing the period; open drafts block closure. Partial-period close retains existing behavior.
- Adds RLS-protected migration/rollback, finance permissions, APIs, Store Admin workflows, source contract, runbook and roadmap/gap updates.

## Deferred
Real bank-file/statement provider formats, bank-feed connections, PostgreSQL concurrency, accounting/tax review, typecheck/build and browser/runtime acceptance remain deferred.
