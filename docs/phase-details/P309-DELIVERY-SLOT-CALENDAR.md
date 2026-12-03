# P309 — Recurring Delivery Slot Calendar and Holiday Closures

## Source implementation
- Added per-store weekly slot schedules (weekday, enabled, opening/closing store-local time), configurable booking cutoff and generation horizon.
- Added tenant/store-scoped holiday and closure dates with RLS, create/list/delete APIs and Store Admin controls.
- Added recurring slot generation using the store timezone, configured duration and default capacity. Generation skips closed dates, slots inside the booking cutoff and duplicate slot start times.
- Available-slot listing, checkout quote and manual generation respect configured cutoff/blackout dates.

## Acceptance boundaries
- GAP-197 advances OPEN → PARTIAL. Automated push/SMS reminders, holiday imports and advanced recurring exceptions remain.
- Migration/rollback, timezone/DST edge cases, PostgreSQL, build/test and browser acceptance remain owner-deferred.
