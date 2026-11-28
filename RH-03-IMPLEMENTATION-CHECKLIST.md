# RH-03 implementation checklist

- [x] Add deterministic ordered migration runner.
- [x] Record migration checksums atomically with each migration.
- [x] Reject historical migration drift.
- [x] Add structural database verifier.
- [x] Add PostgreSQL/PostGIS and Redis CI services.
- [x] Add clean migration apply and rerun/idempotency CI steps.
- [ ] Execute CI against a live runner and remediate actual SQL/runtime failures.
- [ ] Add tenant RLS cross-access, forced-RLS, immutable-ledger, rollback, and concurrency integration tests.
- [ ] Validate upgrade path from an existing P30 database using an approved baseline procedure.
