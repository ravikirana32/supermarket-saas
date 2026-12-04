# P560 Implementation Checklist

- [x] Add recovery lease owner/expiry columns and paired-nullability constraint.
- [x] Claim due exchange booking rows atomically with FOR UPDATE SKIP LOCKED.
- [x] Use a unique two-minute lease per worker batch.
- [x] Fence completion/failure updates by lease owner.
- [x] Clear lease after completion/failure and allow expired lease reclaim.
- [x] Add claim index, rollback and focused source contract.
- [x] Update runbook, roadmap, phase tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/multi-worker concurrency, TypeScript/build and carrier sandbox acceptance locally.
