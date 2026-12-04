# P609 — Chargeback retry budget accuracy

## Delivered
- Fixed chargeback posting worker behavior when a terminal posting is blocked because its reserve journal has not yet posted.
- The blocked item releases its lease, schedules a 30-second retry and reverses the claim-only attempt increment.
- Retry budget remains reserved for actual journal-posting failures and abandoned worker claims; temporary prerequisite ordering cannot dead-letter a valid terminal posting.

## Validation
- Focused source regression contract authored, not executed.
- PostgreSQL, concurrent workers, finance, TypeScript/build and provider acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
