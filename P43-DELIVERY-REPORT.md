# P43 Delivery Report — GR7-10 completion increment

**Date:** 2026-11-25  
**Baseline:** P42 cumulative archive  
**Scope:** GR7-10 exchange settlement, provider callback reconciliation, provider statement matching, payout reconciliation and finance posting.

## Outcome

P43 completes the remaining GR7-10 source implementation for statement-to-finance settlement. Provider statement entries can now be matched to confirmed POS payment tenders and confirmed refunds, reviewed through an evidence-backed allocation-resolution workflow where safe, reconciled to provider and bank payout amounts, and posted to finance in one tenant-scoped transaction.

The full GR7-10 source path carried forward from earlier phases is now present:

1. Atomic exchange parent aggregate, quote-to-post validation, exchange credit, due/even/refund classification, accounting and linked receipt (P38).
2. Exact payment/refund callback replay identity and durable late callback review queue (P39–P40).
3. Tenant-isolated provider settlement statement import, line matching and mismatch classification (P41).
4. Normalized CSV and Stripe balance CSV adapters with integer-minor-unit payout preview (P42).
5. Controlled unmatched/ambiguous allocation resolution, exact payout verification and atomic finance settlement posting (P43).

## P43 implementation

### Migration 061

`database/migrations/202611250061-gr07-provider-payout-finance-bridge.sql`:

- Adds `refund_minor` to finance settlement batches and changes net payout arithmetic to gross confirmed captures minus confirmed refunds, processing fees and fee tax.
- Extends finance settlement allocations to include confirmed provider refund intents.
- Updates the settlement immutability guard to verify gross and refund allocation totals independently and verify the net formula before reconciliation.
- Adds provider statement reconciliation metadata, bank account/deposit reference, payout evidence, finance batch linkage and reconciled-by/time.
- Adds append-only, forced-RLS allocation-resolution evidence for unmatched/ambiguous statement lines.
- Adds dedicated reconciliation and allocation-resolution permissions.

### Allocation resolution

`POST /billing/provider-settlement-statements/:batchId/entries/:lineNumber/resolve` requires recent MFA and `billing.provider.settlement.resolve`. It can resolve only unmatched or ambiguous lines to a confirmed same-provider payment/refund with exact amount, currency and direction. The operator must supply a note and evidence reference. The original statement entry remains immutable. Amount and currency mismatches are deliberately not overrideable.

### Atomic payout reconciliation

`POST /billing/provider-settlement-statements/:batchId/reconcile` requires recent MFA and `billing.provider.settlement.reconcile`. The service:

- Locks the provider statement batch in one tenant transaction.
- Requires every line to be matched or covered by an immutable allocation resolution.
- Revalidates each source payment/refund is still confirmed and its amount, currency, provider and reference still agree (except a documented reference discrepancy covered by resolution evidence).
- Calculates gross captures, refunds, fees, fee tax and net payout using integer minor units.
- Requires provider-reported payout and operator-attested bank deposit amount to equal the calculated net exactly.
- Requires the finance functional currency, active bank asset account, and open fiscal period.
- Creates finance settlement allocation rows and posts a balanced journal: debit bank for net payout, debit provider fee and fee-tax accounts, credit PSP clearing net of refunds.
- Links the provider statement batch to the finance settlement batch and records immutable reconciliation evidence in the same transaction.
- Uses tenant-scoped advisory locking and exact replay checks. Changed payout/bank evidence fails closed.

## Verification

| Check | Result |
|---|---|
| TypeScript transpilation of 5 changed TS files | 0 diagnostics |
| Documentation check | 76 non-empty Markdown files passed |
| Static implementation assertions (`scripts/verify-p43.mjs`) | 8/8 passed |
| ZIP integrity | Passed |
| Full semantic TypeScript typecheck | Not run — dependencies are not installed in this environment |
| Vitest | Not run — dependencies are not installed in this environment |
| PostgreSQL migration execution | Not run — PostgreSQL tooling/runtime unavailable |
| PostgreSQL RLS, rollback and concurrency tests | Not run |
| Provider SDK / bank-feed integration | Not implemented; bank deposit reference and amount are operator-attested evidence |
| Full API/E2E | Not run |

## Gap status

GAP-101 remains **PARTIAL**. The GR7-10 source workflow is complete for the planned exchange/provider statement-to-finance flow, but it is not eligible for RESOLVED until migration 061 and the cumulative migrations are executed and validated against PostgreSQL, full semantic typecheck/Vitest pass, RLS/rollback/concurrency and API/E2E acceptance pass, and provider-native plus bank-feed integrations are verified. The bank evidence in this increment is operator-attested, not independently retrieved from a bank.

No gap status or summary count is promoted in P43. Historical register snapshots are preserved; no unsupported count reconciliation is claimed.

## Cumulative artifact

P43 includes the complete P42 cumulative source plus this increment and all prior phase documentation. Only a cumulative ZIP is delivered.
