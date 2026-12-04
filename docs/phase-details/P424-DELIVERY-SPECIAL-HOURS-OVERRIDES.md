# P424 — Date-specific delivery special-hours overrides

## Delivered
- Added Store Admin APIs to list, upsert and delete per-date delivery special hours.
- A date can be marked closed, or configured with a custom local opening/closing window and optional capacity override.
- A special-hours row replaces the weekly schedule for that date; a closed override suppresses recurring slot generation.
- Manual slot creation, available-slot listing and checkout quote validation enforce the override using the store timezone.

## Remaining
- GAP-197 remains PARTIAL for recurring exception templates and external holiday-provider feeds.
- Migration/RLS, DST/timezone, concurrency, API, build and browser acceptance remain owner-deferred.
