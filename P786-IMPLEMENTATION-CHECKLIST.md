# P786 Implementation Checklist

- [x] Confirm cart quote invokes authoritative delivery quote.
- [x] Confirm final checkout recomputes server delivery fee/tax/serviceability.
- [x] Confirm checkout does not trust client quote totals.
- [x] Confirm slot capacity increment is conditional and inside order transaction.
- [x] Add cross-service regression source contracts and package script.
- [x] Reconcile GAP-170 to RESOLVED in source with supporting evidence.
- [x] Keep GAP-172 OPEN and runtime acceptance deferred.
- [ ] Execute PostgreSQL/RLS/concurrency/API/build/browser/mobile acceptance.
