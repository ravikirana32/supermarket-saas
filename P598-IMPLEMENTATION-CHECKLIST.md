# P598 Implementation Checklist

- [x] Add tenant-scoped lease token and expiry migration.
- [x] Claim reconciliation lease under row lock.
- [x] Reject concurrent active lease claims.
- [x] Require lease ownership to persist provider reconciliation outcomes.
- [x] Release leases on success and provider lookup failure.
- [x] Exclude active leases from stale reconciliation queue.
- [x] Add focused source regression contract and rollback migration.
- [x] Update roadmap, tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, multi-worker concurrency, provider sandbox, API/build/browser acceptance locally.
