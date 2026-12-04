# P552 Implementation Checklist

- [x] Add durable carrier tracking poll schedule and counters.
- [x] Add exchange-only carrier tracking worker.
- [x] Apply provider events through existing immutable carrier webhook flow.
- [x] Schedule successful polls and reset consecutive failures.
- [x] Apply capped exponential backoff and disable after twelve failures.
- [x] Add bounded poll/batch, one-shot mode and graceful shutdown.
- [x] Add migration/rollback, package command, env example and contract.
- [x] Update roadmap and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, carrier sandbox/webhook, build and production acceptance.
