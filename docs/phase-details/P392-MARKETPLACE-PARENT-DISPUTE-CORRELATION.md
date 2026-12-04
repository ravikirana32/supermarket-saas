# P392 — Marketplace parent-order dispute correlation

## Delivered
- Added a customer-owned parent marketplace dispute projection for child-store PSP disputes.
- Child dispute webhook processing correlates the tenant-scoped dispute to its marketplace parent child using the customer-owned mapping. Provider webhook retries re-run the correlation path safely even when the tenant dispute event itself is already recorded.
- Persists the original child dispute amount/currency, provider dispute reference, store/order identity, evidence deadline, child FX rate snapshot and integer minor-unit settlement-currency impact.
- Adds a provider-event-keyed append-only parent dispute history with payload identity checks and user-scoped RLS.
- Adds `GET /marketplace/orders/:parentOrderId/disputes` and exposes cross-store dispute status, local amount, settlement impact, FX and evidence deadline in customer mobile marketplace order details.

## Boundaries
- This phase correlates dispute exposure; it does not reverse a completed seller transfer, reserve future seller payouts, or complete platform-level chargeback recovery. Those remain GAP-182 work.
- Existing tenant chargeback journals/outbox remain authoritative for tenant accounting. Parent projection is a separate cross-store visibility/allocation snapshot.

## Acceptance
- Added `scripts/p392-marketplace-dispute-convergence.test.mjs` and root `test:p392-marketplace-dispute-convergence` command.
- Contract is authored but not executed here. PostgreSQL/RLS, provider webhook replay, API authorization and mobile acceptance remain owner-deferred.
