# P08 Implementation Checklist

- [x] Stock locations linked to existing warehouses.
- [x] Tenant-scoped stock balance table and quantity buckets.
- [x] Immutable stock movement ledger.
- [x] Receipt, issue and adjustment operations.
- [x] Damage and quarantine classifications.
- [x] Atomic location-to-location transfer.
- [x] Reservation and release foundation.
- [x] Idempotency key support.
- [x] Row-locking for stock mutation concurrency.
- [x] Tenant RLS and composite tenant foreign keys.
- [x] Stock and movement read APIs.
- [x] P08 docs, tracker, roadmap and gap register updates.
- [ ] PostgreSQL migration execution.
- [ ] TypeScript build and automated test execution.
- [ ] Live concurrency, tenant-isolation and idempotency integration tests.
- [ ] Reservation fulfillment/expiry and order integration.
- [ ] Stocktake, batch/expiry, serial tracking and inventory valuation.
