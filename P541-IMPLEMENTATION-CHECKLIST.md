# P541 Implementation Checklist

- [x] Add tenant/quote-unique orchestration state with RLS.
- [x] Sequence return COGS/disposal before replacement-sale journal.
- [x] Persist intermediate COGS checkpoint and resume after failures.
- [x] Add concurrency lease, advisory lock and idempotent recovery.
- [x] Add finance/MFA execution route and status-list API.
- [x] Allow fulfilled exchange quote status in COGS posting.
- [x] Add source regression contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/concurrency, API/build and finance acceptance locally.
