# P226 — Core Business Workflow Acceptance

## Automated route contract matrix
1. Customer commerce: storefront discovery, cart creation, line mutation, delivery quote, checkout, payment confirmation and customer order history.
2. Public storefront: tenant/store slug resolution, categories, product list and product detail.
3. POS: terminal resolution, catalogue lookup, price quote, billing quote, checkout and receipt.
4. Inventory: receipt, reservation, reservation fulfilment/release, stocktake and finalization.
5. Procurement: supplier, purchase order, submission and supplier return.
6. Replenishment: policy, run creation, approval and conversion.
7. Delivery: zones, slots, driver assignment and delivery status lifecycle.
8. Finance: journals, post/reverse, source postings and trial balance.

## Security and correctness expectations
- Authenticated routes retain authentication, tenant/store context and explicit permissions.
- Money/stock mutation paths retain idempotency keys.
- Payment adapter callbacks retain signature verification and deduplication.
- Cross-tenant reads/writes must remain isolated by RLS and repository tenant scope.
- Negative tests must include unauthorized role, wrong tenant, duplicate idempotency key, invalid state transition and failed provider callback.

## Runtime evidence still required
Static route contracts are not browser E2E. A disposable test environment must exercise complete user journeys with seeded tenant/store/user/product/stock data, sandbox payment callbacks, inventory reconciliation, order fulfilment and journal posting. No production credentials or real payments may be used.
