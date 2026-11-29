# P238 Implementation Checklist

- [x] Define a versioned source/CI provenance manifest schema.
- [x] Record commit and workflow metadata without environment secrets.
- [x] Hash sorted evidence files and aggregate manifest payload.
- [x] Verify path containment, regular files, byte counts and checksums.
- [x] Reject traversal, symlinks, duplicates and invalid commit provenance.
- [x] Add isolated Node contract tests.
- [x] Wire manifest generation, verification and artifact upload into CI.
- [ ] Execute tests and verify the uploaded artifact on an available runner.
- [ ] Attach actual build/test/PostgreSQL/HTTP/RLS/backup evidence from completed workflow jobs.
- [ ] Complete P230 independent security, staging, rollback and gap-review gates.

Unchecked items remain release acceptance gates; source provenance is not runtime proof.
