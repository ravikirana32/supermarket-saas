# P33 Implementation Checklist — GR7-10 Transaction-Composable Checkout

- [x] Preserve P32 return-adjustment caller-owned transaction support.
- [x] Add optional caller-owned Sequelize transaction to `createCheckout`.
- [x] Keep bill header and bill-line writes on the selected transaction.
- [x] Keep tender and promotion-redemption writes on the selected transaction.
- [x] Keep stock issue/reservation and bill status writes on the selected transaction.
- [x] Preserve existing three-argument checkout call sites and standalone transaction behavior.
- [x] Document that preflight price/assortment reads remain separate tenant-scoped reads.
- [ ] Implement combined exchange orchestrator using one shared transaction for both legs.
- [ ] Implement original-tender settlement and customer due/refund collection.
- [ ] Implement balanced exchange journal and linked exchange receipt.
- [ ] Add PostgreSQL rollback, concurrency, idempotency and RLS integration tests.

Status: PARTIAL FOUNDATION ONLY. GAP-101 remains PARTIAL; no gap status changed.
