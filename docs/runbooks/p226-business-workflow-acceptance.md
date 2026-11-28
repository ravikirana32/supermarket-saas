# P226 Business Workflow Acceptance Runbook

## Preconditions
- Disposable PostgreSQL and Redis services.
- Full migration chain applied and schema ledger verified.
- Two isolated tenants, one store per tenant, owner/manager/cashier/customer/driver identities.
- Seeded products, variants, warehouses, stock, supplier, delivery zone and slot.
- Payment adapter in sandbox mode with webhook secret only in CI secrets.

## Execute
1. Browse public storefront and query product/category catalogue.
2. Create customer cart, add lines, quote delivery, checkout and verify order state.
3. Repeat checkout with same idempotency key; verify no duplicate order/payment.
4. Register POS terminal, resolve catalogue, quote and complete POS bill.
5. Receive stock, reserve, fulfil and compare stock movement ledger.
6. Create purchase order, submit/approve/receive and reconcile inventory.
7. Generate replenishment run, approve and convert to procurement order.
8. Assign delivery driver, transition delivery to delivered and verify customer order.
9. Verify finance source posting, journal posting and trial-balance totals.
10. Attempt cross-tenant access and duplicate callbacks; verify rejection/idempotency.

## Evidence
Record environment commit, migration checksum, tenant IDs (synthetic only), scenario IDs, request correlation IDs, result, timestamps and sanitized logs. Never store credentials, payment secrets or customer PII in artifacts.

## Release rule
Any missing workflow, failed invariant, duplicate financial effect, cross-tenant leak or unbalanced journal blocks release.
