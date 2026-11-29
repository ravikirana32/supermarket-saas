# P256 — Offline POS and Synchronization Foundation

## Delivered
- Encrypted append-only local event journal using Electron OS secure storage.
- Each event/ack record is encrypted before write and fsync-backed before returning success.
- Pending-event cap, journal byte quota, atomic compaction, monotonic sequence preservation and legacy plaintext-journal migration.
- Encrypted atomic local catalogue/price snapshot storage with expiry validation.
- Tenant/store/warehouse/location-bound offline snapshot API with up to 100 active stocked variants, one-unit server price/tax quote, four-hour expiry and SHA-256 snapshot version.
- POS UI can search cached items when the API is unavailable, queue a provisional cash-only offline sale event, print a clearly marked provisional receipt, and automatically retry sync on network restoration and every 30 seconds.
- Added compact/summary controls and contract tests/CI wiring.

## Important business boundary
The offline sale is a provisional local cash-sale intent, not a posted POS bill, official tax invoice, inventory issue or financial journal. Current P19 sync push stores uploaded events for review; P257 will add server-side re-quote, stock validation, safe cash-sale posting and operator conflict resolution. Offline card/UPI/payment-terminal authorization remains unsupported.

## Remaining
- SQLite transactional local database is not added; the durable encrypted JSONL journal remains.
- Full incremental catalogue/price/tax/stock delta synchronization, store-edge stock authority and multi-terminal conflict resolution remain.
- Backoff is currently a fixed 30-second retry plus browser online event, not exponential jittered scheduling.
- PostgreSQL/API/Electron offline fault-injection, crash recovery and device E2E are not executed.
- GAP-122 and GAP-126 advance to PARTIAL; GAP-123/GAP-127/GAP-128/GAP-129 remain OPEN; GAP-124/GAP-125 remain PARTIAL.
