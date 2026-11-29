# P271 Increment — POS Loyalty Checkout

## Delivered in this increment
- Added a bill-linked redemption source to the existing loyalty redemption record. Commerce order redemptions remain order-linked; POS redemptions are bill-linked, and a database check requires exactly one source.
- Added a composite tenant-safe foreign key to the POS bill and a unique per-tenant bill redemption index.
- Added an atomic POS bill redemption service using the existing loyalty account lock, programme limits, FIFO unexpired point lots, allocation history, immutable negative ledger entry and balance/lifetime-redeemed update.
- POS quote and checkout accept a points amount. The authoritative billing service resolves the customer reference, revalidates programme limits and balance, allocates the loyalty discount across merchandise after promotions, and recalculates tax using the existing billing tax calculation.
- The redemption is recorded in the same tenant transaction as the bill, tender and stock workflow. The bill idempotency fingerprint includes the requested points.
- Paid POS bills now accrue configured store loyalty points to the resolved customer. Cash/store-credit bills award points in the bill transaction; provider-paid bills award only after the authenticated callback posts the fully paid bill. Ledger idempotency and point-lot creation prevent duplicate rewards on retries.
- To avoid consuming points for a payment that may never settle, POS loyalty redemption is restricted to confirmed cash/store-credit tender combinations; pending UPI/card/external tenders are rejected for a loyalty redemption checkout.
- POS UI passes the selected points to both server quote and checkout, uses the server total for tender validation and clears the redemption selection after a successful sale.
- Added guarded rollback, source contract tests and quality-gate wiring.
- Added a tenant-isolated bill refund reversal migration and hooked it into both cash-refund confirmation and authenticated provider refund callbacks.

## Boundaries and remaining P271 scope
- POS redemption is supported for paid/posted bills. Pending provider-tender checkout cannot combine with loyalty redemption.
- Confirmed cash/provider POS refunds now restore bill-linked redeemed points cumulatively and proportionally, using an idempotent refund-intent event table. Partial refunds restore only the cumulative earned-back portion; full refunds restore the full redeemed amount. Expired source lots receive the existing 30-day restoration grace lot.
- Customer mobile checkout redemption, campaign configuration/segmentation, expanded campaign operations and full cross-channel acceptance remain open.
- The new migration has not been applied. Contract tests have been authored and wired but not executed. TypeScript compilation, PostgreSQL FK/RLS/concurrency tests, Electron checkout, tax/tender reconciliation and runtime acceptance remain unverified.
- GitHub Actions remain manually disabled and were not enabled or awaited.
