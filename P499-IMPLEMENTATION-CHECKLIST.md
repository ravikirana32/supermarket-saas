# P499 Implementation Checklist

- [x] Add durable next/last attempt and dead-letter timestamps.
- [x] Apply capped exponential backoff to definitive provider rejection.
- [x] Dead-letter after ten attempts.
- [x] Enforce due-time and attempt-limit conditions when claiming retry.
- [x] Keep pre-dispatch failures immediately retryable.
- [x] Keep ambiguous/in-progress outcomes reconciliation-only.
- [x] Expose next retry time in submission list/UI.
- [x] Add migration/rollback and regression contract.
- [x] Update roadmap and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/concurrency, provider sandbox, API/build/browser acceptance locally.
