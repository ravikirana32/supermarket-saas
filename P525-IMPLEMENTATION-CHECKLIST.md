# P525 Implementation Checklist

- [x] Add order-customer-scoped quote acceptance endpoint.
- [x] Lock quote and validate order/customer/payment state.
- [x] Expire stale quotes and append expiry event.
- [x] Create idempotent even/payment-due/refund-due settlement intent.
- [x] Add immutable settlement identity, RLS and append-only events.
- [x] Backfill legacy accepted quotes into settlement intents.
- [x] Guard cancellation against settled/in-progress settlement and preserve inspection gate.
- [x] Display settlement intent state/amount in storefront.
- [x] Add source contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/concurrency/API/build/browser acceptance.
- [ ] Implement provider payment collection/refund and settlement reconciliation.
- [ ] Implement replacement stock reservation and fulfilment.
