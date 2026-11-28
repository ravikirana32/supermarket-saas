# P164 Implementation Checklist — GR-07 PostgreSQL Runtime Validation

- [x] Add a read-only PostgreSQL governance runtime probe.
- [x] Require a clearly test-scoped database name; block ambiguous/production database names.
- [x] Verify P124–P126 migration ledger entries, governance tables, audit immutability trigger, rotation history index, dedicated roles and all eight role/permission grants.
- [x] Add contract probe for safety and coverage of the runtime verifier.
- [x] Replace the stale hard-coded migration count in `scripts/db-verify.mjs` with an exact repository-to-database migration ledger and checksum comparison.
- [x] Add root/API package scripts and target-environment runbook.
- [ ] Apply P124–P126 on disposable PostgreSQL (blocked: no `DATABASE_URL`/`psql`).
- [ ] Run P162 PostgreSQL integration suite (blocked: no disposable PostgreSQL, dependencies or explicit opt-in).
- [ ] Run authenticated API/MFA/RBAC and Superadmin browser acceptance (blocked: dependencies and target environment unavailable).
- [ ] Close runtime gaps only after retained target-environment evidence.
