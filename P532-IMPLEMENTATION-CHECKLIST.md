# P532 Implementation Checklist

- [x] Add durable accounting status and journal reference to inspection effects.
- [x] Require completed inspection and settled exchange difference.
- [x] Post restocked returns to inventory asset and disposed returns to shrinkage.
- [x] Credit original COGS using ecommerce inventory issue cost.
- [x] Allocate cumulative cost across earlier confirmed returns/exchanges.
- [x] Add same-order/variant chronology guard.
- [x] Protect finance posting endpoint with journal permission and recent MFA.
- [x] Add source contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, finance journal and build acceptance.
