# P268 Implementation Checklist

- [x] Tenant/store loyalty programme configuration API.
- [x] Customer account and append-only points ledger schema.
- [x] Forced tenant RLS for programme, account and ledger tables.
- [x] Database trigger blocks ledger UPDATE/DELETE.
- [x] Transactional idempotent earn on paid completed ecommerce orders.
- [x] COD accrual waits for completed fulfilment transition and paid status.
- [x] Customer balance and recent ledger APIs.
- [x] Verified guest balance API scoped to tenant and store.
- [x] Store manager manual adjustment with recent MFA and mandatory note.
- [x] Storefront rewards balance/ledger summary.
- [x] Migration rollback, source contract tests and CI wiring.
- [ ] Points redemption at checkout (P269).
- [ ] Expiry and refund/return reversals (P269/P270).
- [ ] POS loyalty accrual and group-wide wallet (later).
- [ ] PostgreSQL, RLS, TypeScript and browser E2E execution (blocked by disabled Actions).
