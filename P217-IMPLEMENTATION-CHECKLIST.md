# P217 Checklist

- [x] Add tenant/provider circuit state and immutable events.
- [x] Implement CLOSED/OPEN/HALF_OPEN state transitions.
- [x] Add failure window, threshold and cooldown.
- [x] Serialize half-open probe ownership.
- [x] Integrate circuit checks into P214 executor.
- [x] Count unknown/5xx provider outcomes as transient failures.
- [x] Persist circuit suppressions as P215 DENIED evidence.
- [x] Add migration/rollback, tests and verifier.
- [ ] Apply migration and execute PostgreSQL concurrency tests.
- [ ] Run multi-worker sandbox fault injection and validate cooldown behavior.
