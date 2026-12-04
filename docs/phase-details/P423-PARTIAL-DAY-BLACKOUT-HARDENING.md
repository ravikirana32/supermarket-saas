# P423 — Partial-day blackout timezone and import hardening

## Delivered
- Carries the store timezone directly into the recurring-slot window CTE and uses it for each candidate slot's local-time overlap test.
- Bulk full-day holiday imports now reject dates that already contain partial-day closures instead of creating contradictory full-day/partial records.
- Blackout listing orders full-day closures before partial windows on the same date.
- Added regression contracts for timezone binding and import conflict handling.

## Validation
- Tests authored but not executed. PostgreSQL/DST, migration/RLS, concurrency and API acceptance remain owner-deferred.
