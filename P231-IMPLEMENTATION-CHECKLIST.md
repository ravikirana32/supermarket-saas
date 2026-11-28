# P231 Implementation Checklist

- [x] Await pg_dump process completion and encrypted output pipeline together.
- [x] Preserve existing backup files on exclusive-create collision.
- [x] Clean up partial output from failed backup attempts.
- [x] Exercise fake-tool encrypted backup/restore round-trip.
- [x] Reject checksum-tampered backup before restore.
- [x] Wire P231 tests into CI.
- [ ] Execute tests on an allocated CI runner.
- [ ] Execute real disposable PostgreSQL backup/restore round-trip.
