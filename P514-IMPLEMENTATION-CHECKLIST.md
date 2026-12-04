# P514 Implementation Checklist

- [x] Add authenticated customer returnable-line lookup.
- [x] Enforce remaining quantity after active/closed return reservations.
- [x] Add storefront partial line/quantity selector for authenticated customers.
- [x] Preserve safe full-order default for guest storefront requests.
- [x] Backfill legacy P512 return scope and preserve immutable scope.
- [x] Update reservation semantics so only rejected requests release quantity.
- [x] Add migration rollback and source contract.
- [ ] Execute migration/rollback, PostgreSQL/RLS/API/build/browser acceptance.
- [ ] Add guest returnable-line lookup and guest partial-return selector.
- [ ] Add line-value refund calculation and POD linkage.
