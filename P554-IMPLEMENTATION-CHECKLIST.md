# P554 Implementation Checklist

- [x] Add lease owner/expiry columns and paired-nullability constraint.
- [x] Claim due poll rows atomically with FOR UPDATE SKIP LOCKED.
- [x] Increment attempts at claim time.
- [x] Fence success/failure updates by lease owner.
- [x] Clear lease on success/failure and allow expired lease reclaim.
- [x] Add claim index, rollback and focused source contract.
- [x] Update roadmap, phase tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/multi-worker concurrency, TypeScript/build and carrier sandbox acceptance locally.
