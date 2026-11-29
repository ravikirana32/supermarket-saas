# P270 Implementation Checklist

- [x] Configure redemption value per point and optional expiry days.
- [x] Add point lots and backfill existing positive ledger awards.
- [x] Add redemption records and FIFO lot allocation history.
- [x] Add authenticated and guest redemption quote APIs.
- [x] Apply loyalty discount to merchandise lines before authoritative tax recomputation.
- [x] Atomically debit points, write immutable ledger entry and bind redemption to order.
- [x] Exclude expired lots from quote and checkout even before worker catch-up.
- [x] Restore redeemed points on unpaid cancellation and online payment expiry.
- [x] Restore redeemed points on confirmed full provider/manual refunds.
- [x] Restore unexpired points to original lots and expired allocations with a 30-day grace lot.
- [x] Add account-first SKIP LOCKED expiry worker and package script.
- [x] Add storefront redemption UX for authenticated and verified guest checkout.
- [x] Add migration/rollback, contract tests, CI wiring and docs.
- [ ] Partial refund point allocation and POS/mobile redemption.
- [ ] Execute TypeScript, migration, PostgreSQL/RLS/concurrency, payment/refund and browser E2E acceptance.
