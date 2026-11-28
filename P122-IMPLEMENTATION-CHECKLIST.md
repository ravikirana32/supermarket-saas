# P122 Implementation Checklist

- [x] Require explicit opt-in and a dedicated disposable PostgreSQL URL.
- [x] Add real two-session advisory-lock deadlock injection (`40P01`).
- [x] Add serializable write-skew fixture and assert `40001`.
- [x] Add worker backend termination and fresh-backend retry check.
- [x] Clean up the uniquely named test schema in `finally`.
- [x] Add source contract and P114–P121 regression verifier.
- [x] Add root/API package scripts and phase documentation.
- [x] Preserve previous cumulative archive contents and gap history.
- [ ] Execute against a dedicated PostgreSQL test database.
- [ ] Run seeded multi-worker application assignment stress.
- [ ] Run forced-RLS/cross-tenant negative tests and process-supervisor restart acceptance.
- [ ] Run full browser/operator E2E.
