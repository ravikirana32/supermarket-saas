# P608 Implementation Checklist

- [x] Add processing status and lease token/expiry columns.
- [x] Add worker claim index.
- [x] Claim due/expired work atomically under row lock.
- [x] Recheck due time and lease expiry before processing.
- [x] Require lease token for posting transaction.
- [x] Clear lease on success/failure and preserve backoff/dead-letter behavior.
- [x] Recover expired processing claims.
- [x] Add migration/rollback and focused source regression contract.
- [x] Update roadmap, tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute PostgreSQL/RLS, multi-worker concurrency, finance, build and provider acceptance locally.
