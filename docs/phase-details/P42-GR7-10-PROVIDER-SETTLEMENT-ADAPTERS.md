# P42 Delivery Report — GR7-10 Provider statement adapters and payout preview

## Baseline

P42 continues from the P41 cumulative archive. Migration 060 and the existing statement batch/entry persistence remain unchanged. The finance service already contains a separate settlement workflow that validates gross allocations, processing fees, fee tax and net bank payout and posts a balanced settlement journal; P42 does not bypass that workflow or auto-post imports.

## Delivered

- Added `provider-settlement-adapters.ts` with a strict normalized-minor-unit CSV adapter and a Stripe balance-transaction CSV adapter.
- Added CSV parsing with quoted-field handling, mandatory header validation, duplicate line rejection, one-currency-per-statement validation and bounded integer minor-unit validation.
- Stripe rows support charge/payment and refund types only. Row net must equal signed amount less the row fee; unsupported transaction types fail closed.
- Both adapters produce a deterministic preview with gross credits, gross debits, fees, fee tax, calculated net payout, optional reported payout variance and a SHA-256 fingerprint.
- Added `POST /billing/provider-settlement-statements/preview`, protected by the existing settlement-import permission. Preview does not persist, import, reconcile or post journals.
- Added adapter contract tests for normalized CSV, quoted descriptions, payout/fee calculations, mixed currencies, duplicate line numbers, Stripe refunds, unsupported transaction types and row-net mismatch.

## Boundaries / outstanding

- P42 does not create a finance settlement batch, post a journal, mutate tenders/refunds, or mark a statement reconciled.
- Stripe payout-level net is calculated from the supplied balance transaction rows; it is not asserted to equal a bank payout without a payout statement/identifier. Stripe adjustments and unsupported transaction types are rejected rather than guessed.
- The normalized CSV contract expects all monetary values in integer minor units. Provider-native export versions may differ and require fixtures from the actual merchant account before production enablement.
- No provider API credentials or live provider calls are used.
- GAP-101 remains PARTIAL. No gap status or historical gap counts are promoted.

## Validation

- TypeScript transpile diagnostics: 0 across the adapter, adapter contract test and route module.
- Adapter runtime assertions: 6/6 passed (normalized CSV, quoted fields, fees/tax/net, mixed-currency rejection, duplicate-line rejection, Stripe charge/refund calculation, unsupported-type rejection and row-net mismatch rejection).
- Documentation check: 76 non-empty Markdown files passed.
- Full semantic typecheck and Vitest: not run; dependencies are absent from the supplied archive.
- PostgreSQL migration/RLS/rollback, finance journal posting, live provider fixtures and E2E: not run.
