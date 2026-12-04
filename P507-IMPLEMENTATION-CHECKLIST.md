# P507 Implementation Checklist

- [x] Include disposed return lines in confirmed refund COGS processing.
- [x] Preserve original weighted issue-cost allocation.
- [x] Debit inventory 1200 only for restocked returns.
- [x] Debit inventory shrinkage 5400 for disposed returns.
- [x] Credit original COGS 5000 for both classifications.
- [x] Preserve per-return-line journal idempotency and no saleable stock mutation.
- [x] Add focused regression contract and update GAP-211/roadmap.
- [ ] Execute PostgreSQL/RLS/concurrency/finance/API/build/POS/browser acceptance locally.
