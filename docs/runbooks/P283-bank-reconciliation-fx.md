# P283 Bank Reconciliation, FX and Fiscal Close Runbook

1. Apply `database/migrations/202612020223-bank-reconciliation-fx.sql` after P282.
2. Ensure finance functional currency and bank asset accounts are configured. Bank statement imports must use functional currency.
3. Maintain effective-dated rates in Accounting → Exchange rates. Rate direction is foreign/base currency to tenant functional/quote currency. Supplier invoices and payments use the latest rate effective on or before their document/payment dates; missing rates reject posting.
4. Import a bank statement with a unique statementReference, bank account code, date range, currency, opening/closing balances and lines. Each line has lineReference, transactionDate, description, direction, positive amountMinor and optional externalReference. The API checks opening + credits − debits = closing.
5. Auto-match uses exact amounts on the same bank account within five days and matches only a single eligible candidate. Ambiguous/unmatched lines require operator review.
6. Manual matching supports reconciled settlement batches for credits and posted supplier payments for debits. Supplier payment matching uses functional-currency bank debit, not the original invoice currency. Source IDs cannot be matched twice.
7. Foreign supplier invoice journals convert each line to functional currency at invoice-date rate. Payments use payment-date rate; AP carrying value is relieved at invoice functional cost and realized FX gain/loss is posted to 4210/5700.
8. Full fiscal-year close posts revenue/expense account balances to retained earnings (3100), then closes the period. Draft journals block close. Partial periods close without annual transfer.
9. Bank import/matching, FX changes and fiscal close require dedicated finance permissions and recent MFA.

No PostgreSQL or real bank file was exercised here. Perform local reconciliation and accounting acceptance before operational use.
