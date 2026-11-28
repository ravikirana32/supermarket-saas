# P94 — GR-07 POS settlement finance convergence

## Objective
Complete the financial side of a partially paid POS bill when the final authenticated provider callback confirms the remaining tender. The callback, tender transition, stock issue, bill posting and sales journal must converge atomically.

## Implementation
- Added `postPosBillSalesJournalInTransaction` to the finance service. It accepts the caller's existing Sequelize transaction and does not open or commit a nested transaction.
- The helper shares the `finance-source:pos_bill:<billId>` advisory lock namespace with `postSalesSource`, checks the unique `(tenant_id, source_type, source_id)` journal identity before and after locking, and returns the existing journal on replay.
- The helper reads only a posted bill, confirmed tenders, applied exchange credits and bill-line GST components. It creates the POS sales journal using the existing account map and journal-posting engine.
- Added a pure guard for exact minor-unit equality: confirmed tenders plus exchange credits equal bill total; taxable plus tax equals bill total; GST components equal bill tax; and bill currency equals finance functional currency.
- `confirmPaymentFromAdapter` invokes the helper after final stock issue and bill posting but before its transaction commits. The journal therefore cannot exist without the corresponding completed bill/stock transition, and a journal failure rolls back the settlement transaction.
- Finance-not-initialized tenants are explicitly skipped so legacy checkout is not blocked; the established `POST /finance/source-postings` endpoint can post the same `pos_bill` source after finance initialization.

## Validation performed
- Pure contract probe: 8/8 PASS.
- Source-contract verification: 11/11 PASS.
- P93 decision guardrails regression: 13/13 PASS.
- P92 reconciliation UI regression: 11/11 PASS.
- P91 audit regression: 9/9 PASS.
- TypeScript syntax/transpilation: 4/4 changed TS/TS test files PASS.
- Root/API package JSON parse: PASS.
- Archive CRC, baseline retention and SHA manifests: recorded in P94 verification report.

## Deferred final validation
- PostgreSQL execution of all migrations and the full payment callback transaction.
- Finance-initialized and finance-not-initialized tenant integration scenarios.
- Advisory-lock contention between callback settlement and manual source posting.
- Fiscal-period closed, missing account and rollback behavior under PostgreSQL.
- Provider sandbox, signed callback, RLS, inventory, finance trial balance and full POS E2E.

## Gap status
GAP-108 remains PARTIAL. No gap status promotion is claimed. Global counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED.
