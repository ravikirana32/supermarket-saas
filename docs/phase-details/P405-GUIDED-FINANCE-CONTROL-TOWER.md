# P405 — Guided tenant finance control tower

## Delivered
- Added a tenant-scoped finance overview endpoint for a selected report window.
- The overview consolidates supplier invoice exposure and overdue counts, maker-checker payment approvals, provider settlement batches, draft journals, unmatched bank statement lines, finance posting outbox pending/dead-letter counts, inventory valuation coverage exceptions, trial-balance debit/credit totals, financial statement and GST summary.
- Generates prioritized next actions only when the corresponding operational count is non-zero.
- Store Admin Accounting workspace now loads and displays the control tower, key metrics and recommended next actions above the detailed accounting workbenches.

## Boundaries
- The dashboard is an operational summary, not an automated journal poster or statutory filing result. Detailed workbenches remain the source of record.
- Counts use bounded operational lists and the selected report window; historical drill-down remains available through the existing finance APIs.
- Local build/typecheck, API integration, PostgreSQL/RLS, accessibility and browser acceptance remain owner-deferred.

## Acceptance
- Added scripts/p405-guided-finance-control-tower-contract.test.mjs and a root test command. The contract is authored but not executed in this environment.
