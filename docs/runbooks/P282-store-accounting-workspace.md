# P282 Store Accounting Workspace Runbook

1. Sign in as a tenant user with finance account, journal, period, invoice and settlement permissions.
2. Open Store Admin → Accounting. Initialize the finance chart and current fiscal period once, using the configured functional currency (currently INR in the workspace action).
3. Review chart of accounts. Add accounts using unique codes and valid account type/normal balance combinations.
4. Create fiscal periods that do not overlap. Do not close a period until all draft journals in its date range are posted or otherwise resolved.
5. Create manual journals using JSON with entryDate, description, currencyCode and at least two lines. Each line contains accountCode, debitMinor and creditMinor; total debit must equal total credit.
6. Post only reviewed draft journals. Posted journals are immutable; use Reverse with a documented reason for corrections. Posting, reversal and period close require recent MFA.
7. Create supplier invoices with supplierId and line-level account codes and amounts. Record payments against a valid cash/bank account code; payments are idempotent and require recent MFA.
8. Create settlement batches using source item IDs, gross/refund/fee/tax values and a bank account code. Reconcile only after confirming provider statement totals; reconciliation posts the ledger journal and requires recent MFA.
9. Select a reporting period and refresh Trial Balance, Profit and Loss/Balance Sheet and GST Summary.
10. Confirm tenant finance permissions are least-privilege; never share finance API tokens.

The UI deliberately exposes API-shaped JSON for invoice/settlement detail while preserving server-side schema, tenant scoping and accounting invariants. Local PostgreSQL, permission/MFA and browser acceptance remain required.
