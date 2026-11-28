# P32 Implementation Checklist — GR7-10

- [x] Preserve existing standalone adjustment transaction behavior.
- [x] Add optional caller-owned Sequelize transaction to `createAdjustment`.
- [x] Route all adjustment-side SQL and serial/inventory operations through the selected transaction.
- [x] Keep exchange-type rejection until the complete atomic workflow exists.
- [ ] Make checkout posting transaction-aware without nested commits.
- [ ] Build one exchange orchestrator for return + replacement sale + settlement.
- [ ] Integrate original tender allocation, refund/due collection, balanced journal and linked receipt.
- [ ] Add idempotent replay and concurrent exchange protections.
- [ ] Run TypeScript, Vitest, PostgreSQL rollback, RLS and concurrency tests.

Status: PARTIAL FOUNDATION ONLY. GAP-101 remains PARTIAL.

## P33 continuation — checkout transaction composition
- [x] Add optional caller-owned Sequelize transaction to `createCheckout`.
- [x] Preserve standalone checkout transaction ownership for existing API callers.
- [x] Keep all posting mutations inside the supplied transaction when present.
- [ ] Add combined exchange orchestrator, settlement, journal and linked receipt.
- [ ] Validate rollback, concurrency, idempotency and tenant RLS in PostgreSQL.
