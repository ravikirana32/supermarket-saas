# P430 — Driver shift exception and leave calendar

## Delivered
- Added tenant/store-scoped driver shift exception records with active/cancelled lifecycle, idempotency key, request fingerprint, mandatory reason and append-only create/cancel events.
- Store Admin can create, list and cancel driver unavailability windows.
- Overlapping active exceptions are rejected under a driver-scoped advisory lock. Exceptions cannot be created across an already assigned active delivery.
- Recurring shift availability generation skips exception overlaps, and delivery assignment rejects drivers whose scheduled time falls inside an active exception.

## Remaining
- GAP-191 remains PARTIAL for automated driver shift reminders and operational acceptance.
- Migration/RLS, concurrency, API, build and mobile/browser acceptance remain owner-deferred.
