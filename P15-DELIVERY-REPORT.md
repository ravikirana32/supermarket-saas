# P15 Delivery Report — Billing Engine

**Project:** SUPERMARKET-SAAS-001  
**Baseline:** P14 cumulative  
**Delivered phase:** P15  
**Next phase:** P16 — POS Advanced  
**Delivery policy:** cumulative archive only

## Delivered source
- Billing migration with transactional store-local bill sequences, bill headers/lines, tenders, signed payment events and promotion redemptions.
- Tenant RLS and composite tenant/store/warehouse/location/terminal/promotion foreign keys.
- Posted bill and bill-line immutability, append-only payment event ledger and tender transition guard.
- Server-side line pricing through P07 price/tax quote engine; no client-supplied price/tax totals.
- BigInt minor-unit calculations for tax-inclusive/exclusive discounts and intra/interstate tax split.
- Fixed and percentage promotions with product restrictions, minimums, caps, usage limits and redemption locking.
- Idempotent POS checkout and exact tender total validation.
- Cash tender confirmation and atomic bill + stock issue.
- External tender pending state, stock reservation, HMAC-SHA256 payment-adapter confirmation with amount/currency/provider/event validation, reservation consumption and bill posting.
- Pending checkout cancellation when no tender has been confirmed, including reservation release.
- Structured receipt snapshot endpoint.
- POS renderer cart and cash checkout.
- Pure calculation contract tests for proportional discount allocation and inclusive/exclusive GST; standalone Node assertions passed for four representative calculation cases.
- TypeScript/TSX syntax transpilation and documentation integrity checks passed; phase docs, P16 handoff and updated gap register.

## APIs
- `POST /api/billing/promotions`
- `POST /api/billing/promotions/:promotionId/activate`
- `POST /api/billing/checkout`
- `POST /api/billing/bills/:billId/cancel`
- `GET /api/billing/bills/:billId/receipt`
- `POST /api/billing/payment-adapter/confirm` (HMAC signed)

## Payment safety
Cash tenders are confirmed at checkout. UPI/card/external tenders remain pending until a trusted adapter callback is HMAC-verified and the tender's provider, reference, amount and currency match. A client-side success flag cannot post a bill. Pending external tenders reserve stock; successful confirmation consumes the reservation and posts bill and stock movements atomically.

## Verification
- TypeScript/TSX syntax transpilation and documentation checks are performed during packaging.
- Full TypeScript typecheck/build, PostgreSQL migration execution, database concurrency/RLS integration, Vitest execution, live payment adapter tests and Electron packaging have not been run.
- No provider-specific live payment integration or production GST certification is claimed.

## Known gaps
See GAP-093 through GAP-100. Earlier gap history is retained.

## Phase result
P15 source and documentation delivered. Next phase: P16 POS Advanced.
