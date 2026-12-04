# P494 — Exact correction journal account validation at approval

## Delivered
- Corrected disposition approval now verifies the source reserve release remains confirmed.
- Requires exact debit to 1010-PAYMENT-CLEARING and credit to 1020-MARKETPLACE-SELLER-CASH-CLEARING for the release amount.
- Requires total debits and credits to balance and rejects unexpected debit/credit account balances.
- Validation occurs at independent approval time under the P493 request lock.

## Validation
- Regression contract extended, not executed.
- PostgreSQL/RLS/concurrency, API, build and browser acceptance remain owner-deferred.
- GAP-182 remains PARTIAL.
