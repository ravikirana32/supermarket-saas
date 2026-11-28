# P15 — Billing Engine

## Objective
Deliver the first shared POS checkout and billing flow with authoritative server pricing/tax, immutable posted bill snapshots, tender tracking, signed payment-adapter confirmation, stock issue/reservation and receipt data.

## Delivered
- Billing schema for bill sequence, bills, bill lines, tenders, payment events and promotion redemptions.
- Store-local bill numbering using the configured store timezone.
- Server-side price quote for each variant using P07 price lists and GST rates; the client cannot submit prices, tax, discount amounts or totals.
- Tax-inclusive and tax-exclusive discount recalculation using integer minor-unit arithmetic and BigInt.
- Fixed and percentage promotions (percentage values are basis points), max discount, minimum subtotal, channel, validity window, usage cap and optional product eligibility.
- Promotion usage locking and one redemption per bill.
- Multi-tender checkout with cash confirmed immediately and UPI/card/external tenders pending.
- Exact tender total validation against the server-calculated bill total.
- Idempotent checkout commit and tender keys.
- Posted bills and bill lines become immutable; payment events and stock movement ledger are append-only.
- Cash-paid checkout issues stock atomically with bill posting in one database transaction.
- Pending external payments reserve stock in the same transaction; successful signed adapter confirmation consumes the reservation and posts the bill.
- Pending checkout cancellation releases stock reservations when no tender has been confirmed.
- Generic HMAC-SHA256 payment-adapter callback with exact amount and currency validation, unique provider event ID and payload hash.
- JSON receipt snapshot endpoint containing store, GSTIN, bill lines, tax split and tenders.
- POS desktop cart and cash checkout UI integration, including stable checkout/tender idempotency keys retained across uncertain network retries.

## APIs
- `POST /api/billing/promotions` — create a draft promotion.
- `POST /api/billing/promotions/:promotionId/activate` — activate a promotion.
- `POST /api/billing/checkout` — terminal-bound POS checkout.
- `POST /api/billing/bills/:billId/cancel` — cancel a pending-payment bill with no confirmed tender and release its stock hold.
- `GET /api/billing/bills/:billId/receipt` — read bill/receipt snapshot.
- `POST /api/billing/payment-adapter/confirm` — signed adapter callback; not a public unauthenticated trust path without HMAC.

## Checkout requirements
Headers:
- `Authorization: Bearer <staff-access-token>`
- `x-tenant-slug: <tenant-slug>`
- `x-pos-terminal-id: <registered-terminal-uuid>`
- `x-pos-terminal-secret: <one-time-issued-terminal-secret>`

The store ID is derived from the authenticated terminal. The request supplies warehouse and stock location IDs, which are checked against the terminal's store before stock is reserved or issued.

Request body:
- `warehouseId`, `stockLocationId`, `idempotencyKey`
- `lines[]`: variant ID and decimal quantity
- `tenders[]`: cash/UPI/card/external method, amount in minor units, idempotency key and provider code for non-cash tenders
- optional promotion code and customer reference

The server recalculates each price/tax quote and requires tender amounts to sum exactly to the calculated bill total. It rejects duplicate variant lines in one checkout request.

## Payment adapter
Set `PAYMENT_ADAPTER_SECRET` to a random secret of at least 32 characters. The adapter sends the raw JSON body and `x-payment-signature`, which is lowercase/uppercase hex HMAC-SHA256 over the exact raw request bytes. Payload includes tenant ID, tender ID, provider code, unique provider event ID, provider reference, amount in minor units and currency code.

The adapter callback confirms only a pending tender whose provider, amount and currency exactly match. The bill posts and reserved stock is issued only when all tenders are confirmed. Provider-specific SDKs, webhook signature formats, settlement reconciliation and actual UPI/card integrations are not included.

## Stock behavior
- Cash-only bill: stock balance decrement, stock movement and posted bill are one transaction.
- External pending bill: stock is reserved and a reserve movement is written; stock is not decremented yet.
- Verified payment callback: active bill reservation is consumed, stock is decremented and an issue movement is written in the same transaction as posting.
- Pending bill cancellation: allowed only when no tender has been confirmed; active reservations are released and release movements are recorded.
- No stock balance is directly mutated outside transaction/ledger handling.

## Security and integrity
- Tenant RLS on all billing tables.
- Composite foreign keys enforce tenant/store/warehouse/location/terminal boundaries.
- Bill numbers are allocated transactionally per store/business date.
- Idempotency advisory lock prevents duplicate checkout commits.
- Payment callback HMAC uses constant-time signature comparison.
- Payment event IDs are unique per tenant/provider.
- Tender state transitions are constrained.
- Posted bill and bill line snapshots are immutable.
- Payment events and inventory movement history are append-only.

## Limitations
- Generic signed adapter contract only; no live Razorpay/Paytm/UPI/card acquiring integration.
- No provider failure/refund/chargeback/dispute/settlement reconciliation. Pending bills with confirmed partial tenders cannot be cancelled; they need a refund workflow in P16.
- Pending payment stock holds do not yet have a scheduled expiry worker/alert. Operator cancellation is available when no tender has confirmed.
- POS UI currently demonstrates cash checkout. External payment adapter calls require integration outside the renderer.
- Receipt is structured JSON; thermal print/PDF layouts and e-invoice/e-way bill are future work.
- Cash drawer shifts, opening float, cash drops and reconciliation remain P17.
- Returns, voids, exchanges and partial refunds remain P16.
- Hardware adapters remain P18; offline checkout and synchronization remain P19.
- Database migration, full TypeScript typecheck/build, live API tests and Electron packaging have not been executed in this environment.

## Verification checklist
1. Apply migrations P01–P15 to clean PostgreSQL.
2. Verify GST inclusive/exclusive and intra/interstate calculations with independent examples.
3. Verify promotion limits, product restrictions, rounding and concurrent redemption.
4. Verify duplicate checkout idempotency and duplicate tender key rejection.
5. Verify insufficient stock rejects and leaves no bill/tender/stock mutation.
6. Verify cash checkout posts bill, tender and stock issue atomically.
7. Verify pending external checkout reserves stock but does not issue it.
8. Verify unsigned/invalid HMAC, provider mismatch, amount mismatch, currency mismatch and duplicate callback are rejected.
9. Verify valid callback consumes reservation and posts bill once.
10. Verify pending checkout cancellation releases reservations and is denied after any tender confirms.
11. Verify posted bill/lines and payment/stock ledgers reject mutation.
12. Verify receipt snapshot and tenant isolation.
13. Run API and Electron build/typecheck/integration suites.

## Exit status
P15 source and documentation delivered. Runtime verification pending. Next phase: P16 POS Advanced (returns, voids, exchanges, partial refunds, supervisor overrides and advanced discounts).
