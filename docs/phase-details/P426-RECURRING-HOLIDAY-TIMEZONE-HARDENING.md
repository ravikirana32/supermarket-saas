# P426 — Recurring holiday timezone scope correction

## Delivered
- Corrected recurring-holiday date matching in manual slot generation to use an explicitly scoped store row/timezone.
- Available-slot listing and checkout quote queries now join the store record and use its timezone in the recurring-holiday predicate, rather than referencing an alias scoped inside a sibling subquery.
- Added a source regression contract for alias scope.

## Validation
- Contract authored but not executed. PostgreSQL query execution, timezone/DST, API and browser acceptance remain owner-deferred.
