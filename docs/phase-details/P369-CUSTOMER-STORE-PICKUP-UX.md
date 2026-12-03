# P369 — Customer and Store Admin pickup experience

## Delivered
- Store Admin can publish dated pickup windows, view reserved/capacity counts and cancel unused windows.
- Customer mobile marketplace order detail loads per-store pickup availability and an existing pickup plan.
- Customers select one published slot per child store, confirm a coordinated plan, view per-store pickup codes/COD due and cancel a plan before store preparation.
- Pickup plan creation uses a retained idempotency key for safe request retries; changing a slot resets the key.
- Pickup availability is returned only for parent orders whose fulfilment method is pickup.

## Boundaries
- Route-time optimization and automated stop sequencing based on actual road travel remain.
- Local Android/iOS, Store Admin browser, migration/RLS, concurrent capacity, payment and build/typecheck/tests remain owner-deferred.
