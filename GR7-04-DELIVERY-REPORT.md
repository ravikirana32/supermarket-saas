# GR7-04 Delivery Report — Refund Accounting and Late Payment Recovery

## Baseline
Cumulative P30 + GR7-01 + GR7-02 + GR7-03.

## Delivered
- Refund confirmation for cash and trusted provider callbacks now posts a balanced, idempotent POS refund journal inside the same tenant transaction.
- Journal source identity is `pos_refund` plus refund intent ID. Partial refunds allocate net revenue and output-tax reversal in integer minor units; the original tender method selects cash or bank-clearing credit.
- Provider payment captures arriving after a bill/tender is no longer pending are captured as reconciliation cases rather than being silently accepted.
- Reconciliation cases have tenant forced RLS, unique provider event identity, list/filter API and MFA-protected resolve/reject API with actor, note and provider reference.

## Gap changes
- GAP-107 OPEN → PARTIAL: accounting journal posting delivered; customer credit-note/account balance integration remains.
- GAP-108 OPEN → PARTIAL: late capture reconciliation delivered; scheduled expiry and complete reservation reconciliation remain.
- No other status changes.

## Validation
- TypeScript syntax transpilation: PASS for six changed TypeScript files.
- Documentation check: PASS (see verification report).
- Static release preflight: PASS (see verification report).
- Migration 052 transaction wrapper and structural checks: PASS.
- PostgreSQL migration execution, RLS behavior, finance account/fiscal-period integration, semantic typecheck, Vitest and API/E2E: NOT RUN in this environment.

## Remaining GR-07 boundaries
Atomic exchange replacement-sale checkout, provider-specific refund initiation/retry and dispute APIs, customer credit-note balances, scheduled pending-payment expiry, blind cash close/safe custody and live runtime acceptance remain open/partial. This increment does not close GR-07.
