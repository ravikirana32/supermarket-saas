# P282 — Store Accounting Workspace

**Status:** Source implementation delivered; local runtime acceptance pending

## Delivered
- Integrates the existing tenant-scoped finance APIs into Store Admin: initialization, chart of accounts, fiscal periods, draft/manual journals, posting/reversal, supplier invoices/payments, settlement batches and reconciliation.
- Adds trial balance, financial statements and GST summary reporting with date range controls.
- Adds structured JSON entry forms for extensible accounting line items, account creation, fiscal periods, supplier invoices and provider settlement batches.
- Strengthens recent-MFA enforcement for journal posting/reversal, fiscal period close, supplier payment and settlement reconciliation.
- Adds contract tests, operator runbook and roadmap/gap register updates. No new schema migration was required; P01/P29 integrated finance schema and service layer are reused.

## Deferred
PostgreSQL migration/runtime, permission/MFA acceptance, typecheck/build, browser and accounting reconciliation acceptance remain for local validation.
