# P422 — Partial-day delivery blackout windows

## Delivered
- Added optional local-time `startsAtLocal`/`endsAtLocal` to Store Admin blackout-date creation. Omitting both retains a full-day holiday closure.
- Added DB constraints and separate uniqueness rules for full-day dates and exact partial windows. Overlapping partial windows and full-day/partial conflicts are rejected under a store-row lock.
- Existing bulk holiday import remains full-day and backward-compatible.
- Manual slot creation, recurring slot generation, available-slot listing and checkout quote validation all exclude slots overlapping a blackout using the store timezone.
- Existing booked slots are not silently cancelled; closures prevent new availability/checkout quotes for overlapping slots.

## Remaining
- GAP-197 remains PARTIAL for special-hours overrides, recurring exception templates and external holiday-provider feeds.
- Migration/RLS, DST/timezone, concurrency, API, build and browser acceptance remain owner-deferred.
