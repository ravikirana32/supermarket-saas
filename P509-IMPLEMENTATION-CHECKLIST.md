# P509 Implementation Checklist

- [x] Add guard for earlier processed return without confirmed refund.
- [x] Include earlier confirmed quantities even when rounded journal delta was zero.
- [x] Aggregate prior cost from restock and disposal journal credits to COGS.
- [x] Preserve order/variant/processed-time chronology and source identity.
- [x] Add focused regression contract and update GAP-211/roadmap.
- [ ] Execute PostgreSQL locking/query-plan, finance/API/build/POS/browser acceptance locally.
