# P222 Implementation Checklist

- [x] Inspect ordered migration runner and exact checksum ledger verifier.
- [x] Inventory all numbered SQL migrations and rollback companion coverage.
- [x] Add SHA-256 migration inventory, sequence and transaction-boundary validation.
- [x] Add tests for ordering, checksums, malformed wrappers, rollback coverage and duplicate prefixes.
- [x] Add disposable PostgreSQL migration-apply CI job.
- [x] Verify exact migration ledger and schema structure in CI.
- [x] Re-run migration command to verify idempotent no-op behavior.
- [x] Add CI lockfile generation, frozen-install verification and artifact handoff.
- [ ] Execute P222 inventory tests in GitHub Actions.
- [ ] Apply all migrations on disposable PostgreSQL and capture result.
- [ ] Review and commit the generated pnpm lockfile.
- [ ] Validate rollback procedures for all migrations that require reversibility.
