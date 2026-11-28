# P142 Implementation Checklist

- [x] Append-only reconciliation audit schema and indexes
- [x] Per-finding advisory-lock coordination with event projection
- [x] Dry-run-by-default reconciliation worker
- [x] Explicit apply mode for deterministic repairs
- [x] Missing and drifted projection detection and repair
- [x] Orphan projection detection without deletion
- [x] Cycle UUID collision detection without unsafe repair
- [x] Before/expected snapshots and append-only repair history
- [x] Read-only integrity API and Superadmin dashboard
- [x] Contract and source integration probes
- [ ] PostgreSQL migration apply/rollback
- [ ] Seeded repair fixture tests and concurrent event-insert tests
- [ ] Full dependency-backed build and browser E2E
