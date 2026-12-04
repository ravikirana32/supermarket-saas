# P534 — Exchange Razorpay payment-link reconciliation

## Delivered
- Added a customer-authenticated reconciliation endpoint for exchange settlement payment attempts.
- Unknown/requesting attempts are resolved by exact Razorpay reference ID and tenant/settlement/quote notes; no blind second payment link is created.
- Provider reads are routed through P212 provider-operation governance.
- Reconciliation verifies provider link identity, amount and currency, then verifies the captured payment through the existing Razorpay reconciliation helper.
- Pending links remain available; expired/cancelled links move the attempt to expired and return the settlement to `payment_due`.
- Captured payments reuse the P533 confirmation path and append-only event identity.

## Validation
- Focused source contract authored, not executed.
- Razorpay sandbox, P212 runtime audit, webhook replay, PostgreSQL/RLS, build and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL; refund collection and replacement fulfilment remain open.
