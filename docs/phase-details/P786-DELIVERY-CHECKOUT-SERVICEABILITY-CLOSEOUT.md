# P786 — GAP-170 authoritative delivery checkout source closeout

## Delivered / verified from source
- Cart quote path (`quoteCartDelivery`) invokes server-side `quoteDelivery` using the cart's store, destination address, subtotal, COD choice and requested slot.
- Final checkout independently recomputes the delivery quote; it does not accept client-supplied delivery fee/tax/zone totals.
- Delivery quote enforces tenant/store profile, enabled service zones, address validation, zone/radius/polygon and maximum-distance rules, COD policy, slot availability, calendar exclusions and delivery tax calculation.
- Final order creation calls `reserveDeliveryInTransaction` within the same tenant transaction as order, stock and payment setup. Slot capacity uses a conditional increment guarded by `reserved_count<capacity`; a failure aborts the checkout transaction.
- Added cross-service source-contract coverage for these invariants.

## Validation and gap status
- GAP-170 is RESOLVED in source based on the existing implementation plus P785 validation and P786 cross-service contract coverage.
- P786 contract authored, not executed. PostgreSQL/RLS, multi-request concurrency, API, TypeScript/build and browser/mobile acceptance remain owner-deferred.
- GAP-172 remains OPEN for geocoding, customer location permission and verified distance accuracy.
