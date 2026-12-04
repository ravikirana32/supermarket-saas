# P506 — Exchange settlement status convergence

## Delivered
- Even exchanges are settled only when the replacement bill is posted; draft/open bills remain pending and cancelled/voided bills fail.
- Customer-due exchanges require at least one tender and every tender must be confirmed before settled status.
- Failed/cancelled tenders produce failed status; open payment reconciliation remains reconciliation-required.
- A confirmed customer refund is settled only when the replacement bill is posted. A confirmed refund paired with an unposted replacement bill is flagged reconciliation-required.
- Ambiguous refund/provider retry states continue to require reconciliation.

## Validation
- Focused exchange settlement contract tests extended, not executed.
- API/TypeScript/build, PostgreSQL and POS/browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for broader COGS, disposal loss, price-difference settlement and return lifecycle convergence.
