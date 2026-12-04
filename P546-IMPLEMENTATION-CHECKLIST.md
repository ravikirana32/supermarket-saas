# P546 Implementation Checklist

- [x] Add next-attempt and dead-letter fields.
- [x] Apply capped exponential retry backoff.
- [x] Dead-letter after eight failed attempts.
- [x] Restrict worker/backlog processing to due retries.
- [x] Add finance/MFA-protected manual retry.
- [x] Add migration/rollback and source regression contract.
- [x] Update worker runbook and roadmap.
- [ ] Execute migration/rollback, PostgreSQL/RLS, worker concurrency, build and finance acceptance.
