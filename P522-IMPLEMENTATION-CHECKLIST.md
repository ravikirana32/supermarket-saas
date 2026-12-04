# P522 Implementation Checklist

- [x] Add tenant-scoped immutable ecommerce exchange quote and line evidence tables.
- [x] Add RLS and append-only quote events/line snapshots.
- [x] Validate completed paid order ownership and return line scope.
- [x] Calculate returned value from original line totals with cumulative rounding.
- [x] Quote replacement variants using ecommerce price/tax engine and store GST jurisdiction.
- [x] Calculate even/customer-due/customer-refund difference.
- [x] Add 15-minute quote expiry and idempotency conflict handling.
- [x] Share return/exchange line advisory locks and reservation accounting.
- [x] Add customer quote endpoint, contract and roadmap updates.
- [ ] Execute migration/rollback, PostgreSQL/RLS/concurrency/pricing/API/build/browser acceptance.
- [ ] Implement payment collection/refund, inspection, replacement stock reservation and fulfilment.
