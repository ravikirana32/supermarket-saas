# P310 — Return inspection and inventory disposition

## Scope
- Add tenant-isolated, append-only return inspection records tied to approved completed-order return requests and immutable order-line snapshots.
- Enforce per-line remaining returnable quantity under row locks and idempotency-key/fingerprint conflict detection.
- Support inspected disposition as either saleable restock into a selected active warehouse/location (and batch where required) or disposal without increasing saleable stock.
- Delegate restock to the existing inventory receipt service with a stable return-line-derived idempotency key. A retry after a process interruption replays the same stock movement instead of receiving stock twice.
- Expose Store Admin inspection history and inspection action; require recent MFA for inspection.
- Preserve refund processing as a separate lifecycle; inspection does not confirm, dispatch or settle a refund.

## Acceptance and deferred validation
- Contract probe is authored. User-run typecheck/build, automated suite execution, migration/rollback, PostgreSQL/RLS/concurrency, inventory batch/expiry, and browser acceptance remain deferred and are not claimed as passed.

## Remaining Section F work
- Provider settlement/payment reconciliation and multi-store capture.
- Legacy marketplace saga recovery.
- Driver onboarding/shift templates, polygon editing/topology and traffic-aware routing.
- Delivery notifications, slot reminders/imports/exceptions/DST.
- Refund/return/exchange finance reconciliation and supplier credits.
