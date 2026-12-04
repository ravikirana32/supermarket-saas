# P556 Implementation Checklist

- [x] Restore full worker source rather than literal blob SHA text.
- [x] Preserve atomic leased row claims and lease-owner fencing.
- [x] Strengthen source contract against short/hash-only file corruption.
- [x] Update roadmap, phase tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute contract, migration/rollback, PostgreSQL/RLS/multi-worker concurrency, TypeScript/build and carrier sandbox acceptance locally.
