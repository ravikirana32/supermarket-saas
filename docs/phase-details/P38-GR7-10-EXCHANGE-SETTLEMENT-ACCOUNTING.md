# P38 — GR7-10 Exchange Settlement and Accounting

## Transaction flow

1. Check parent exchange idempotency and request fingerprint.
2. Calculate a fresh server quote from the original bill and replacement catalogue prices.
3. Open one tenant-scoped transaction and acquire the exchange advisory lock.
4. Post the return adjustment and stock/serial return movements.
5. Compare the adjustment total to the server quote; post the balanced exchange-return journal.
6. Calculate applied exchange credit as `min(returned value, replacement value)`.
7. Create the replacement bill in the same transaction. Its tender total must equal `replacement value - applied exchange credit`; the exchange credit is persisted in `billing.exchange_bill_credits`.
8. For a positive customer refund, create a pending refund intent for exactly the residual amount, tied to a confirmed original tender. For due/even exchanges, a refund intent is rejected.
9. Persist the parent exchange aggregate and link the applied credit row to it. Any failure rolls back the complete database transaction.

## Settlement equations

- `exchangeCredit = min(returnedMinor, replacementMinor)`
- `customerDue = max(replacementMinor - returnedMinor, 0)`
- `customerRefund = max(returnedMinor - replacementMinor, 0)`
- `customerDue + exchangeCredit = replacementMinor`
- `customerRefund + exchangeCredit = returnedMinor`

All monetary values are integer minor units. A cash customer-due tender is confirmed under the existing open-cash-shift control. Non-cash tenders remain pending until provider confirmation; the confirmation path adds exchange credit to confirmed tender value before posting the bill.

## Journal flow

- Exchange return journal (`source_type=pos_exchange_return`, `source_id=adjustment_id`): Dr 4200 sales returns, Dr 2100 output GST reversal, Cr 2300 customer refunds payable.
- Replacement POS bill journal (`source_type=pos_bill`, `source_id=replacement_bill_id`): Dr confirmed tender clearing/cash and Dr 2300 for applied exchange credit; Cr sales revenue and applicable output tax accounts.
- Confirmed residual refund journal (`source_type=pos_refund`, `source_id=refund_intent_id`): Dr 2300 customer refunds payable, Cr cash or payment clearing.

These source-linked entries balance individually and can be traced from the exchange receipt. The replacement bill journal follows the existing finance posting workflow; pending provider payments do not get prematurely posted.

## API

- `POST /billing/exchanges/quote` — preview only.
- `POST /billing/exchanges` — atomic return/replacement posting and parent aggregate creation.
- `GET /billing/exchanges/:exchangeId/receipt` — linked original/replacement receipts, return details, refund states, exchange credit and journal references.

## Explicit constraints

Promotions and zero-value exchanges are rejected. External payment/refund actions remain asynchronous and require existing adapter/cash confirmation. Migrations and runtime integration must be executed before production acceptance.
