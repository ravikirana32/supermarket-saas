# P16 — POS Advanced

## Delivered scope
- Supervisor-authorized bill adjustment API for full void, partial/full return and exchange-labelled adjustment.
- Append-only adjustment header and line records; the original posted bill and its lines are never edited.
- Original bill and bill-line validation, idempotent adjustment keys, row/advisory locking, and return quantity ceiling against previous posted adjustments.
- Required reason code and explanation, supervisor identity and approval audit record.
- Return dispositions: sellable, damaged, quarantine and no-restock.
- Sellable/damaged/quarantine dispositions update the inventory balance and append a corresponding stock movement.
- Refund intents linked to adjustments, with cumulative pending/confirmed refund amount bounded by adjustment value.
- Cash refund confirmation requires `billing.refund.confirm`.
- External refund confirmation requires HMAC-SHA256 over the exact raw JSON request body using `PAYMENT_ADAPTER_SECRET`, with provider/event/reference recorded in an append-only event ledger.
- Tenant RLS for all new billing tables.

## API
- `POST /api/billing/adjustments`
  - Body: `billId`, `storeId`, `type` (`void|return|exchange`), `reasonCode`, `reason`, `idempotencyKey`, and `lines` (`billLineId`, `quantity`, `disposition`).
  - Caller must hold `billing.adjustment.create` and `pos.supervisor.approve`; authenticated supervisor is recorded as approver. A void must include every original line at its full sold quantity.
- `POST /api/billing/refunds`
  - Body: `adjustmentId`, `method`, `amountMinor`, `currencyCode`, `idempotencyKey`, optional `providerCode` and `tenderId`.
- `POST /api/billing/refunds/cash-confirm`
  - Body: `refundIntentId`; requires `billing.refund.confirm`.
- `POST /api/billing/refunds/payment-adapter/confirm`
  - Signed callback body includes `tenantId`, `refundIntentId`, `providerCode`, `providerEventId`, `providerReference`.

## Important accounting and inventory behavior
- Posted bills, bill lines, original tenders and original payment events remain immutable.
- Returns and voids are separate negative-value adjustment documents. This phase does not mutate original bill status.
- A refund intent is not a successful refund until a cash disbursement is explicitly confirmed or a provider callback is HMAC-verified.
- Inventory return movements are positive receipts into the bill's original stock location. Damaged and quarantine quantities are reflected in their corresponding balance buckets.
- No-restock disposition does not change inventory.
- Return quantity is bounded by original quantity less prior posted adjustment quantities.

## Limitations / follow-up
- `exchange` currently creates the return-side adjustment only; the replacement sale is a separate checkout and is not atomically linked.
- Refund caps are per adjustment, not yet allocated to the original tender ledger. Provider-specific refund SDKs, failure callbacks, retries and settlement reconciliation are missing.
- Batch-tracked return stock does not restore `batch_stock_balances`; dedicated damaged/quarantine locations and batch/FEFO handling remain.
- Advanced buy-X-get-Y, coupon stacking/combinability and customer loyalty are not implemented.
- No cash shifts/drawer reconciliation (P17), device hardware (P18), offline sync (P19), or accounting credit-note/journal integration (P29).
- Runtime migration, API, RLS, concurrency and Electron tests have not been executed.

## Migration
`database/migrations/202611240015-pos-advanced.sql`

## Permissions
- `pos.supervisor.approve`
- `billing.adjustment.create`
- `billing.refund.manage`
- `billing.refund.confirm`
