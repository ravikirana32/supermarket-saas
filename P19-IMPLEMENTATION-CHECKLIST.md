# P19 Implementation Checklist

- [x] Tenant-scoped terminal inbox, cursor and conflict schema
- [x] RLS and store/terminal referential binding
- [x] Strict versioned sync event envelope
- [x] Authenticated sync status/push/pull API
- [x] Idempotent event replay and payload mismatch detection
- [x] Stale terminal sequence rejection
- [x] Durable local append-only JSONL journal via trusted Electron IPC
- [x] Local queue status and manual push UI
- [x] Local records retained on failed sync
- [x] Contract tests and phase documentation
- [ ] SQLite-backed transaction journal and crash-safe durability qualification
- [ ] Offline cart/bill/cash tender posting
- [ ] Catalogue, price, tax and inventory delta publication/download
- [ ] Store-edge authority and multi-terminal conflict resolver
- [ ] Background retry with exponential backoff/jitter and network monitor
- [ ] Domain event processors and safe billing/stock atomic posting
- [ ] Runtime PostgreSQL/RLS/API/Electron/network partition tests
