# P121 Implementation Checklist

- [x] Add opt-in PostgreSQL fault-injection probe using dedicated test DB URL.
- [x] Require explicit environment opt-in before connecting.
- [x] Exercise real advisory-lock contention and PostgreSQL `55P03` lock timeout.
- [x] Verify shared worker retry succeeds after lock release.
- [x] Keep probe isolated from application business tables.
- [x] Add dependency-free contract and regression verifiers.
- [x] Add root/API package scripts and phase documentation.
- [x] Preserve P114–P120 regression chain and gap history.
- [ ] Run live probe against a dedicated PostgreSQL test database.
- [ ] Run real deadlock, connection termination, multi-worker, forced-RLS and cross-tenant acceptance.
- [ ] Run process-supervisor restart and full browser/operator E2E.
