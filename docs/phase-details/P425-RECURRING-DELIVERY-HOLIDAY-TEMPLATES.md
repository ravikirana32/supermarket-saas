# P425 — Recurring delivery holiday templates

## Delivered
- Added tenant/store-scoped recurring holiday templates supporting annual fixed month/day dates and nth-weekday rules (first through fifth or last weekday of a month).
- Store Admin can list, upsert and delete recurring rules.
- Rules suppress weekly and special-hours recurring slot generation on matching store-local dates. Manual slot creation, availability listing and checkout also enforce the same rules.
- Rule identity is unique per tenant/store and recurrence definition; templates can be paused without deleting them.

## Remaining
- GAP-197 remains PARTIAL for external holiday-provider feeds.
- Migration/RLS, leap-year, timezone/DST, concurrency, API, build and browser acceptance remain owner-deferred.
