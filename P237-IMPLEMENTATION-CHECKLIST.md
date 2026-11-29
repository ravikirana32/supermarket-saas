# P237 Implementation Checklist

- [x] Inspect existing P222 migration inventory behavior.
- [x] Add strict forward migration filename and sequence validation.
- [x] Add per-migration and aggregate SHA-256 inventory fingerprints.
- [x] Validate regular files, non-empty SQL and transaction boundaries.
- [x] Reconcile rollback references and orphan rollback scripts.
- [x] Add isolated Node contract tests.
- [x] Wire audit and tests into GitHub Actions.
- [ ] Execute P237 tests and strict audit on an available runner.
- [ ] Apply all migrations to disposable PostgreSQL and verify the migration ledger.
- [ ] Execute rollback/restore, RLS and concurrency acceptance.

Unchecked items remain release gates.
