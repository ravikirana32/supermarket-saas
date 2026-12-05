# P614 Implementation Checklist

- [x] Add tenant-scoped reconciliation lease token and expiry.
- [x] Fence provider lookup result writes by lease owner.
- [x] Persist reconciliation attempts, last-run time/error and next due time.
- [x] Add capped backoff and ten-attempt automatic ceiling.
- [x] Add bounded active-tenant provider evidence reconciliation worker.
- [x] Add API/root package commands and one-shot mode.
- [x] Add migration/rollback, source contract and operational runbook.
- [x] Update roadmap, phase tracker, Section F kickoff, continuation state and master gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, multi-worker, provider sandbox, build and browser acceptance locally.
