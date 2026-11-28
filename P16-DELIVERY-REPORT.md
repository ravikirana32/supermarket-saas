# P16 Delivery Report — POS Advanced

**Baseline:** P15 cumulative source  
**Delivered:** P16 source/documentation package  
**Next:** P17 — Cash Management

## Implemented
P16 introduces supervisor-approved bill void/return/exchange adjustment documents, immutable adjustment lines, idempotency and row/advisory locking, original-bill quantity checks, return dispositions, inventory receipt ledger postings, refund intents and explicit cash/provider refund confirmation. Original posted bills and their bill lines are not mutated.

## Files
- `database/migrations/202611240015-pos-advanced.sql`
- `backend/api/src/billing/advanced-service.ts`
- `backend/api/src/billing/advanced-routes.ts`
- `backend/api/src/billing/advanced-contract.test.ts`
- Updated `backend/api/src/server.ts`
- `docs/phase-details/P16-POS-ADVANCED.md`
- `P16-IMPLEMENTATION-CHECKLIST.md`
- Updated master roadmap, phase tracker and open-gap register

## Verification performed
- Static source inspection and API/server wiring review.
- Contract-level test cases authored for quantity syntax, integer minor-unit proration, return quantity ceiling and refund cap.
- JSON and Markdown files checked for parse/non-empty content.
- Archive CRC and SHA-256 checked after packaging.

## Not executed
No dependency installation, TypeScript typecheck, full Jest run, PostgreSQL migration, RLS test, API integration test, concurrency test, payment-provider test or Electron runtime/package test was executed. Treat this as source delivered, runtime pending.

## Known limitations
- Exchange is return-side only; replacement checkout is not atomically linked.
- Refund cap is adjustment-level, not tender-level.
- Provider-specific refunds, failure/retry/reconciliation, chargebacks and disputes remain.
- Batch-tracked return quantities do not restore batch balances.
- Advanced promotions and cart/customer/receipt UX remain.
- P15 pending external reservation reconciliation remains open.
