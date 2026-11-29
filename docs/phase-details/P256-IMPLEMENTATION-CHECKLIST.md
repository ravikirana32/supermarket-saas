# P256 Implementation Checklist

- [x] Encrypt local sync events and acknowledgements with OS secure storage.
- [x] Fsync each journal append before acknowledging local enqueue.
- [x] Add pending-event and byte quotas.
- [x] Add atomic compaction and monotonic sequence preservation.
- [x] Migrate legacy plaintext journal during secure compaction.
- [x] Add encrypted atomic offline catalogue/price snapshot with expiry.
- [x] Add tenant/store/location-bound snapshot API and version digest.
- [x] Add cached offline search and provisional cash-sale queue.
- [x] Mark local receipt as not a tax invoice / pending reconciliation.
- [x] Add online-event and periodic automatic sync retry.
- [x] Add contract tests and CI wiring.
- [ ] Add SQLite transactional store and incremental delta publishers.
- [ ] Add server-side offline sale reconciliation and stock conflict resolution (P257).
- [ ] Add exponential jitter/backoff and multi-terminal sequencing acceptance.
- [ ] Execute offline crash/fault-injection and full Electron runtime tests.
