# P265 Implementation Checklist

- [x] Add serialized hosted-payment session attempt claim.
- [x] Reuse active session; renew expired session with monotonic attempt number.
- [x] Add provider idempotency key per attempt.
- [x] Add 30-second request lease and 15-second retry cooldown.
- [x] Persist attempt lifecycle and bounded error codes.
- [x] Expose attempt/retry diagnostics in authenticated and guest payment status.
- [x] Add expired online-order worker with tenant isolation and row-level skip locking.
- [x] Release stock reservations and notify customer on payment expiry.
- [x] Mark late signed success after expiry for refund review without reopening the order.
- [x] Add web and Expo expired-session renewal action.
- [x] Add migration/rollback, contract tests, worker, docs and CI wiring.
- [ ] Execute migration/rollback against PostgreSQL with forced-RLS role.
- [ ] Execute worker crash/restart, multi-worker concurrency and reservation integrity tests.
- [ ] Execute provider duplicate/late callback and concurrent session creation tests.
- [ ] Execute browser, iOS and Android payment recovery E2E.
- [ ] Implement automated late-capture refund execution and named PSP certification.
