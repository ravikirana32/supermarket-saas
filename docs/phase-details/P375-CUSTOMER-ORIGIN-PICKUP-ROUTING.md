# P375 — Customer-origin-aware marketplace pickup routing

## Delivered
- Added an optional customer-supplied starting coordinate to the authenticated parent-order pickup-consolidation request.
- API validation enforces latitude/longitude bounds; the origin is included in the idempotency fingerprint so retries cannot change route assumptions.
- When the routing provider and store GPS coordinates are available, the road matrix includes the origin. First-stop travel distance, duration and ETA, plus route totals, include the origin-to-store leg.
- The earliest published pickup window remains the first stop. If the origin cannot reach it within that window, the service falls back to chronological slots with an explicit warning and no invented route metrics.
- The supplied coordinate is used for planning and is not persisted as a separate location record.

## Boundaries
- This is not device GPS acquisition or continuous tracking. Live traffic and post-dispatch dynamic rerouting remain future work.
- Local typecheck/build, focused contract test, PostgreSQL/RLS, provider and mobile/browser acceptance remain owner-deferred.

## Acceptance
- Added a focused P375 source contract; authored but not executed in this environment.
