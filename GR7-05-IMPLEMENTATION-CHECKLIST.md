# GR7-05 Implementation Checklist

- [x] Add configurable pending POS reservation TTL.
- [x] Apply TTL to batch-tracked and non-batch bill reservations.
- [x] Prevent generic inventory expiry from orphaning POS bill/tender state.
- [x] Add tenant-aware POS pending-payment expiry worker.
- [x] Cancel only fully unpaid expired bills through atomic cancellation service.
- [x] Preserve expired partially-paid bills for operator recovery.
- [x] Route provider payment callbacks after reservation expiry into payment reconciliation.
- [x] Add forced-RLS pending-payment recovery table.
- [x] Add list/filter and MFA-protected resolve/reject APIs.
- [x] Update GAP-095 and GAP-108 descriptions and remediation history.
- [ ] Execute migration and worker against PostgreSQL.
- [ ] Run semantic typecheck, Vitest and concurrency/API tests.
- [ ] Add provider-driven refund/settlement recovery and customer notifications.
