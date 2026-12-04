# P604 — Provider dispute snapshot freshness

## Delivered
- Added a timestamp freshness predicate for provider dispute snapshots.
- Existing dispute snapshots older than the last applied provider event are stored as provider events with an explicit ignored note.
- Stale snapshots do not change dispute status, evidence deadline or last-provider-event timestamp.
- Stale snapshots do not enqueue chargeback reserve/release/write-off postings, customer notifications, marketplace parent-dispute synchronization or seller-transfer recovery.
- Exact provider-event replay and payload conflict protections remain in place.

## Validation
- Added unit tests for older, equal and invalid timestamp behavior.
- Added focused source regression contract.
- Tests authored, not executed. PostgreSQL/webhook concurrency, provider integration, API, build and browser acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
