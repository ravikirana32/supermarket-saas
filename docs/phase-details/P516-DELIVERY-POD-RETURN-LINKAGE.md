# P516 — Delivery POD linkage for ecommerce returns

## Delivered
- Delivery-based return requests now require an OTP-verified recipient proof record for the delivered order before the return request is created.
- Added immutable tenant-scoped order-return-to-POD link records containing delivery ID, proof ID, driver and proof timestamp.
- Composite foreign key binds the link to the exact proof/delivery/tenant tuple; link rows are RLS protected and append-only.
- Inspection completion rechecks the linked delivery remains delivered and the referenced proof record still exists for the exact delivery.
- Legacy delivery return requests with an existing proof are backfilled; returns without verifiable POD remain blocked from completion until evidence is reconciled.
- Superadmin store request list displays verified POD proof identity.

## Validation
- Focused source contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, API/build/browser and delivery finance acceptance remain owner-deferred.
- GAP-211 remains PARTIAL for guest lifecycle, carrier/marketplace convergence and remaining refund/return edge cases.
