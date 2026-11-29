# P257 — Offline Cash Sale Reconciliation and POS Billing Convergence

## Delivered
- Server-side offline cash sale reconciliation for P256 provisional sale intents.
- Validates event payload schema, terminal/store ownership, snapshot time window, unit × quantity line totals, snapshot/cash total equality and original active cashier cash shift.
- Re-quotes the cart on the server and rejects changed price, tax or currency.
- Billing checkout now accepts expected total/currency guards, included in the idempotency fingerprint and checked before bill/tender/stock posting.
- Successful reconciliation posts a normal cash POS bill through the authoritative billing service, including cash shift assignment and inventory issue; retries use deterministic bill and tender idempotency keys.
- Failed stock, price, shift or payload checks create durable terminal conflicts with processing attempts and result details.
- Added MFA-protected conflict dismissal with an audit reason; dismissed conflicts do not remain in the pending inbox state.
- POS sync now discovers server-stored offline sale intents after upload, reconciles them automatically and displays conflicts for review.
- Migration 141/rollback, contract tests, CI wiring and phase documentation.

## Important limits
- Only cash-only offline sale intents are reconciled. Card/UPI/payment terminal flows remain online-only.
- The original cashier shift must still be open at reconciliation. A closed/missing shift creates a conflict for supervisor review.
- A price/tax change or insufficient stock does not silently change the offline sale amount; it creates a conflict. The operator must resolve it through a new online sale or audited dismissal.
- This phase does not implement vendor-specific PSP refunds, full advanced exchange/tender allocation, or cash custody/deposit reconciliation.
- Database/API/stock/finance E2E is not executed in this authoring environment.
