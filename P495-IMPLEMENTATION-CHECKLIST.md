# P495 Implementation Checklist

- [x] Add durable retry scheduling and retry-policy metadata.
- [x] Apply capped exponential backoff to pending posting outbox.
- [x] Dead-letter after ten failures.
- [x] Add guarded manual retry with finance permission and recent MFA.
- [x] Add Superadmin posting queue and retry control.
- [x] Add regression contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, worker concurrency, build and browser acceptance.
