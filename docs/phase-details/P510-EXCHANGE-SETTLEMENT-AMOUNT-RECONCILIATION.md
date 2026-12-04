# P510 — Exchange settlement amount reconciliation

## Delivered
- Extended exchange settlement status derivation to compare exact expected customer due/refund minor units against confirmed tender/refund totals.
- Customer-due exchange remains pending when confirmed tenders are partial, settles only at exact expected amount with posted replacement bill and confirmed tender states, and becomes reconciliation-required if overpaid.
- Customer-refund exchange remains pending when refund amount is partial, settles only at exact expected amount with posted replacement bill, and requires reconciliation for over-refund or ambiguous provider outcomes.
- A fully refunded amount with another pending refund remains pending rather than being marked settled.
- Exchange receipt exposes expected due/refund, confirmed and pending tender/refund totals, and signed outstanding variances.

## Validation
- Focused exchange settlement contract tests extended, not executed.
- API/TypeScript/build, PostgreSQL and POS/browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for broader exchange price-difference and return lifecycle convergence.
