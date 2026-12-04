# P553 Implementation Checklist

- [x] Add durable carrier booking next-attempt/reconciliation/dead-letter state.
- [x] Add tenant-scoped recovery worker for creating/outcome_unknown exchange shipments.
- [x] Reuse provider lookup-before-retry and stable idempotency.
- [x] Apply capped exponential backoff.
- [x] Move after eight attempts/definitive rejection to manual_review.
- [x] Add bounded polling/batch, one-shot mode and graceful shutdown.
- [x] Add package command, env examples, runbook and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, carrier sandbox/webhook, build and production acceptance.
